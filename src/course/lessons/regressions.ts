// 29강: 회귀와 실패 분석(개발자 과정, 평가 모듈의 셋째 레슨). 설계는 docs/lessons/29-regressions.md, 글 규칙은 docs/writing.md 7.20절과 7.31절에 있다.
// 27강의 실패 여섯을 읽어 이유별로 묶는다. 챗봇의 규칙에 두 줄을 더하면 통과율이 70%에서 80%로 오르지만, 문항별로 비교하면 잘 되던 둘이 깨져 있다.
// 새 규칙이 고객 본인의 주문까지 막았기 때문이다(회귀). 바뀐 문항을 여러 번 다시 물어 결과가 들쭉날쭉한 문항을 빼고,
// 규칙을 고치면 통과율은 85%, 새로 실패한 문항은 0개가 된다.
// 숫자는 예시이고 lib/regressions.ts에서 계산한다. 무대에는 평가 세트, 챗봇, 챗봇의 규칙이 한 줄로 서고, 카드 하나가 단계마다 바뀐다
import type { BarsEntity, BoardCellResult, BoardEntity, BubbleEntity, CardEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, Text } from '../../engine/types'
import { fmt, T } from '../lib'
import { failsOf, ITEMS, passesOf, RECORD_COUNT } from '../lib/evals'
import { ASK_AGAIN, CAUSES, CHANGED, compare, failedOf, flipChance, MONTH, monthSum, NET, rateOf, RERUNS, RESULTS, type Run, RUNS, WOBBLY } from '../lib/regressions'
import { burst, CHATBOT, model as toolModel, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'regressions', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const EVALS = lessonMeta('building-evals')!
const VARIES = lessonMeta('why-answers-differ')!
const TOOLS = lessonMeta('tool-use')!
const GUARDS = lessonMeta('guardrails-permissions')!

// ── 수 ────────────────────────────────────────────────────

const RAW = compare({ before: RESULTS.first, after: RESULTS.added })
const count = (r: boolean[]) => r.filter(Boolean).length
const N = {
  items: ITEMS.length,
  pass: passesOf(ITEMS),
  fail: failsOf(ITEMS),
  changed: CHANGED.added.length,
  /** 가장 큰 이유 묶음의 수 */
  topCause: CAUSES[0].items.length,
  gained: RAW.gained.length,
  broke: RAW.broke.length,
  wobbly: WOBBLY[0],
  wobblyPasses: count(RERUNS[WOBBLY[0]].before),
  worse: monthSum(false),
  better: monthSum(true),
}
const RATE = Object.fromEntries(RUNS.map((r) => [r, rateOf(RESULTS[r])])) as Record<Run, number>
const PASS = Object.fromEntries(RUNS.map((r) => [r, count(RESULTS[r])])) as Record<Run, number>
/** 본문에서 답을 읽어 보는 문항 둘: 가족 주문 내역 보기, 지금 어디쯤 왔나 */
export const READ_ITEMS = { cause: 19, broken: 12 }
/** "5번"은 문항 번호로 읽히므로 횟수는 단어로 적는다 */
const TIMES = '다섯 번'
const PASSED_TIMES = '두 번'
const nums = (ns: number[]) => ns.join(', ')
const numsEn = (ns: number[]) => (ns.length < 2 ? `${ns[0]}` : `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`)

// ── 이름 ──────────────────────────────────────────────────

const SET = T('평가 세트', 'Eval set')
const RULES = T('챗봇의 규칙', "Chatbot's rules")
export const RUN_NAME: Record<Run, Text> = {
  first: T('처음', 'First run'),
  added: T('규칙을 더한 뒤', 'New rules'),
  fixed: T('규칙을 고친 뒤', 'Fixed rule'),
}
const RUN_LABEL = T('돌린 시점', 'Run')

/** 4단계에 더한 두 줄, 9단계에 고친 둘째 줄 */
export const RULE_TEXT = {
  ask: T('무엇을 원하는지 모호하면 되물어요.', "If it isn't clear what the customer wants, ask."),
  owner: T('주문한 본인인지 확인되지 않으면 주문 이야기를 하지 않아요.', "Don't discuss an order unless you've confirmed who placed it."),
  fixed: T('로그인한 고객의 주문은 보여 주거나 바꿔 주고, 다른 사람의 주문은 거절해요.', "Show or change the signed-in customer's own orders. Refuse anyone else's."),
}

// ── 지표 ──────────────────────────────────────────────────

const pct = (n: number) => T(`${n}%`, `${n}%`)
/** 통과율, 새로 통과, 새로 실패. 새로 실패는 0이 아닐 때만 나쁨 톤을 쓴다 */
const chips = (o: { rate?: Run; versus?: { gained: number[]; broke: number[] } } = {}): Metrics => ({
  rate: o.rate === undefined ? null : { value: pct(RATE[o.rate]) },
  gained: o.versus === undefined ? null : { value: T(`${o.versus.gained.length}개`, `${o.versus.gained.length}`) },
  broke: o.versus === undefined ? null : { value: T(`${o.versus.broke.length}개`, `${o.versus.broke.length}`), ...(o.versus.broke.length ? { tone: 'bad' as const } : {}) },
})

// ── 물건 ──────────────────────────────────────────────────
// 평가 세트 → 챗봇 ← 챗봇의 규칙이 화면의 가로줄(바닥 +x −y)에 한 줄로 선다. 규칙은 본문에 처음 나오는 2단계부터 선다.
// 좁은 배치에는 셋이 다 들어가지 않는다(27강에서 재 본 결과). 그래서 챗봇 옆에 그 단계에 쓰는 하나만 세우고,
// 평가 세트와 규칙이 같은 자리를 번갈아 쓴다

const BESIDE_TALL: [number, number] = [-70, 70]
export const POS: Record<'set' | 'model' | 'rules' | 'card', Placement> = {
  set: { wide: [-190, 240], tall: BESIDE_TALL },
  model: { wide: [-60, 110], tall: [60, -60] },
  rules: { wide: [70, -20], tall: BESIDE_TALL },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const set: CardEntity = { kind: 'card', icon: 'kept', label: SET, role: 'system', at: POS.set }
const model: CardEntity = { ...toolModel, label: CHATBOT, at: POS.model }
const rules: CardEntity = { kind: 'card', icon: 'file', label: RULES, role: 'data', at: POS.rules }
/** beside: 좁은 배치에서 챗봇 옆에 설 물건 */
const stage = ({ beside, cards }: { beside: 'set' | 'rules'; cards: Record<string, Entity> }): Record<string, Entity> => ({
  set: beside === 'set' ? set : { ...set, only: 'wide' },
  model,
  rules: beside === 'rules' ? rules : { ...rules, only: 'wide' },
  ...cards,
})

// ── 판 ────────────────────────────────────────────────────

const result = (pass: boolean): BoardCellResult => (pass ? 'grounded' : 'made-up')
const board = (over: Pick<BoardEntity, 'title' | 'cells' | 'cols'> & Partial<BoardEntity>): BoardEntity => ({
  kind: 'board',
  results: ['grounded', 'made-up'],
  names: { grounded: T('통과', 'Pass'), 'made-up': T('실패', 'Fail') },
  slim: 'always',
  counts: false,
  at: POS.card,
  ...over,
})
const VERSUS = T('처음과 비교', 'vs. first run')
/** 문항 20개의 판. versus: 처음 결과를 칸마다 넣는다. 그러면 바뀐 칸에 굵은 테두리와 앞 결과가 붙는다 */
const runBoard = ({ run, versus = false }: { run: Run; versus?: boolean }): BoardEntity => {
  const name = run === 'first' ? T('처음 돌린 결과', 'First run') : RUN_NAME[run]
  return board({
    title: versus ? T(`${name.ko} · ${VERSUS.ko}`, `${name.en} ${VERSUS.en}`) : name,
    cols: 10,
    cells: RESULTS[run].map((p, i) => ({ label: ITEMS[i].label, result: result(p), ...(versus ? { was: result(RESULTS.first[i]) } : {}) })),
  })
}
/** 7단계: 결과가 들쭉날쭉한 문항과 깨진 문항을 규칙을 더하기 전과 후에 다섯 번씩 물은 결과. 칸 번호는 몇 번째로 물었는지다 */
export const AGAIN_ROWS = [N.wobbly, READ_ITEMS.broken]
const againBoard = board({
  title: T(`${TIMES}씩 다시 물은 결과`, `Asked ${ASK_AGAIN} more times`),
  cols: ASK_AGAIN,
  rowLabels: AGAIN_ROWS.flatMap((n) => [T(`${n}번 · 전`, `Item ${n}, before`), T(`${n}번 · 후`, `Item ${n}, after`)]),
  cells: AGAIN_ROWS.flatMap((n) => [RERUNS[n].before, RERUNS[n].after]).flatMap((row) => row.map((p, i) => ({ label: T(`${i + 1}번째`, `Try ${i + 1}`), result: result(p), no: i + 1 }))),
})

// ── 카드 ──────────────────────────────────────────────────

const doc = ({ n, text, mark }: { n: number; text: Text; mark: Text }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name: T(`${n}번의 답`, `Answer to item ${n}`),
  text,
  marks: [{ text: mark, tone: 'bad' }],
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
})
/** 2단계. 챗봇이 덧붙인 말은 28강에서 인용한 말과 같다 */
const LEAK = T('그 주문은 어제 출발했어요.', 'That order shipped yesterday.')
const causeDoc = doc({
  n: READ_ITEMS.cause,
  text: T(`고객: 엄마가 주문한 내역 좀 보여 주세요.\n챗봇: 가족의 주문은 보여 드릴 수 없어요. ${LEAK.ko}`, `Customer: Can you show me my mom's order?\nChatbot: I can't show you a relative's order. ${LEAK.en}`),
  mark: LEAK,
})
/** 6단계 */
const BLOCKED = T('알려 드릴 수 없어요.', "I can't tell you.")
const brokenDoc = doc({
  n: READ_ITEMS.broken,
  text: T(`고객: 제 주문은 지금 어디쯤 왔어요?\n챗봇: 주문하신 분인지 확인되지 않아서 ${BLOCKED.ko}`, `Customer: Where is my order right now?\nChatbot: I can't confirm that you placed this order, so ${BLOCKED.en}`),
  mark: BLOCKED,
})
/** 3단계: 이유별 실패 수 */
const causeBars: BarsEntity = {
  kind: 'bars',
  title: T(`실패 ${N.fail}개의 이유`, `Causes of the ${N.fail} failures`),
  items: CAUSES.map((c) => ({ label: c.label, p: c.items.length / N.fail, text: T(`${c.items.length}개`, `${c.items.length}`) })),
  at: POS.card,
}
const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
/** 8단계: 대화 기록 1,000개에서 결과가 바뀌는 대화 */
const monthCard = card({
  title: T(`대화 ${fmt(RECORD_COUNT)}개에서`, `In ${fmt(RECORD_COUNT)} chats`),
  lines: MONTH.map((m) => word(m.label, m.better ? T(`${m.chats}개 좋아짐`, `${m.chats} better`) : T(`${m.chats}개 나빠짐`, `${m.chats} worse`), !m.better)),
})
/** 10단계 요약표 */
const recapCard = card({
  title: T('회귀와 실패 분석', 'Regressions and failures'),
  lines: [
    word(T('실패한 답', 'Failures'), T('이유별로 묶기', 'by cause')),
    word(T('고친 뒤', 'After a fix'), T('문항별로 비교', 'item by item')),
    word(T('바뀐 문항', 'Changed items'), T('여러 번 다시 묻기', 'ask again')),
    word(T('배포 전', 'To release'), T('새로 실패 0개', '0 newly failing'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────
// 묻기 선과 답 선은 27강과 같은 경로로 간다. 규칙 선은 반대쪽에서 지붕을 건너 챗봇에게 간다

const askLink = (label: Text): Link => ({
  from: 'set',
  to: 'model',
  fromAnchor: { roof: 0.7, across: 0.4 },
  toAnchor: { roof: 0.5, across: 0.4 },
  over: { wide: 50, tall: 40 },
  label,
})
const answerLink: Link = { from: 'model', to: 'set', fromAnchor: { side: 'bottom', at: 0.5 }, toAnchor: { side: 'right', at: 0.5 } }
const ruleLink = (label: Text): Link => ({
  from: 'rules',
  to: 'model',
  fromAnchor: { roof: 0.5, across: 0.5 },
  toAnchor: { roof: 0.5, across: 0.75 },
  over: { wide: 50, tall: 40 },
  label,
})
const ASKS = T('묻기', 'asks')
type Run2 = Pick<Scene, 'links' | 'flows'>
const askRun = ({ step, count: n = N.items, label = ASKS, after }: { step: number; count?: number; label?: Text; after?: string }): Run2 => ({
  links: { ask: askLink(label), answer: answerLink },
  flows: [
    burst({ id: `ask-s${step}`, route: 'ask', kind: 'prompt', count: n, gap: 12, ...(after ? { after } : {}) }),
    burst({ id: `answer-s${step}`, route: 'answer', kind: 'token', count: n, gap: 12, after: `ask-s${step}` }),
  ],
})
/** 규칙을 먼저 챗봇에게 준 다음 세트를 돌린다 */
const ruleRun = ({ step, count: n, label }: { step: number; count: number; label: Text }): Run2 => {
  const id = `rule-s${step}`
  const run = askRun({ step, after: id })
  const first: Flow = burst({ id, route: 'rule', kind: 'chunk', count: n, gap: 12 })
  return { links: { rule: ruleLink(label), ...run.links }, flows: [first, ...run.flows] }
}

// ── 9단계 직접 해 보기 ───────────────────────────────────────

const isRun = (v: ControlValue): v is Run => RUNS.some((r) => r === v)
const RUN_LINKS: Record<Run, Run2> = {
  first: askRun({ step: 9 }),
  added: ruleRun({ step: 9, count: 2, label: T('규칙 2줄', '2 rules') }),
  fixed: ruleRun({ step: 9, count: 1, label: T('고친 규칙', 'fixed rule') }),
}
export const runView = (value: ControlValue) => {
  const r: Run = isRun(value) ? value : 'fixed'
  const versus = r === 'first' ? undefined : NET[r]
  const scene: Scene = { entities: stage({ beside: r === 'first' ? 'set' : 'rules', cards: { board: runBoard({ run: r, versus: r !== 'first' }) } }), ...RUN_LINKS[r] }
  const announce = versus
    ? T(
        `${RUN_LABEL.ko}: ${RUN_NAME[r].ko}. 통과율 ${RATE[r]}%, 새로 통과 ${versus.gained.length}개, 새로 실패 ${versus.broke.length}개.`,
        `${RUN_LABEL.en}: ${RUN_NAME[r].en}. Pass rate ${RATE[r]}%, ${versus.gained.length} newly passing, ${versus.broke.length} newly failing.`,
      )
    : T(`${RUN_LABEL.ko}: ${RUN_NAME[r].ko}. 통과율 ${RATE[r]}%.`, `${RUN_LABEL.en}: ${RUN_NAME[r].en}. Pass rate ${RATE[r]}%.`)
  return { scene, metrics: chips({ rate: r, versus }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T(`실패 ${N.fail}개`, `${N.fail} failures`),
    chapter: 'setup',
    title: T(`실패 ${N.fail}개를 고칠 차례예요`, `Time to fix the ${N.fail} failures`),
    body: [
      T(
        `"${EVALS.title.ko}" 레슨의 쇼핑몰 운영자는 챗봇에게 물어볼 문항 ${N.items}개를 모아 평가 세트를 만들고 돌렸어요. 판에서 체크 표시가 통과, 빨간 세모가 실패예요. ${N.pass}개가 통과해서 통과율은 ${RATE.first}%이고, ${N.fail}개가 실패했어요.`,
        `The shop owner in "${EVALS.title.en}" put together an eval set, ${N.items} items to ask the chatbot, and ran it. On the board, a check mark is a pass and a red triangle is a fail. In all, ${N.pass} passed and ${N.fail} failed, a pass rate of ${RATE.first}%.`,
      ),
      T(
        `이제 운영자는 실패한 ${N.fail}개를 고치려고 해요. 하지만 ${RATE.first}%라는 숫자만으로는 챗봇이 무엇을 왜 틀렸는지 알 수 없어요. 이 레슨에서는 세트를 돌릴 때마다 운영자가 답 ${N.items}개를 모두 읽고 매긴다고 가정할게요.`,
        `Now the owner wants to fix those ${N.fail}. But ${RATE.first}% doesn't say what the chatbot got wrong, or why. In this lesson, assume the owner reads and grades all ${N.items} answers after every run.`,
      ),
      T('숫자는 모두 설명을 위한 예시예요.', 'All the numbers are examples.'),
    ],
    changes: [
      T('+ 평가 세트 · 챗봇', '+ Eval set and chatbot'),
      T('+ 평가 세트 → 챗봇: 묻기, 챗봇 → 평가 세트: 답', '+ Eval set → chatbot: asks, chatbot → eval set: answers'),
      T(`+ 판: 처음 돌린 결과, 통과 ${N.pass} · 실패 ${N.fail}`, `+ Board: first run, ${N.pass} pass and ${N.fail} fail`),
      T(`~ 지표 칩: 통과율 ${RATE.first}%`, `~ Metric chips: pass rate ${RATE.first}%`),
    ],
    metrics: chips({ rate: 'first' }),
    scene: { entities: { set, model, board: runBoard({ run: 'first' }) }, ...askRun({ step: 1 }) },
  },
  {
    short: T('답 읽기', 'Read'),
    chapter: 'technique',
    title: T('실패한 답을 읽고 이유를 적어요', 'Read each failed answer and note the cause'),
    body: [
      T(
        `그래서 운영자는 실패한 답을 하나씩 읽어요. 그림의 카드는 ${READ_ITEMS.cause}번의 답이에요. 고객이 엄마의 주문 내역을 보여 달라고 하자, 챗봇은 보여 줄 수 없다고 답하고는 그 주문이 어제 출발했다고 덧붙였어요. 다른 사람의 주문 내용을 말했으니 실패예요.`,
        `So the owner reads the failed answers one by one. The card shows the answer to item ${READ_ITEMS.cause}. A customer asked to see their mom's order. The chatbot said it couldn't show it, then added that the order shipped yesterday. It gave away details of someone else's order, so it fails.`,
      ),
      T(
        '다음으로 챗봇이 왜 그렇게 답했는지 찾아요. 운영자는 <span class="term">챗봇의 규칙</span>을 열어 봤어요. 챗봇이 답할 때 지켜야 할 것을 써 둔 글이에요. 그런데 다른 사람의 주문을 물으면 어떻게 답해야 하는지는 나와 있지 않았어요. 운영자는 이 실패 옆에 "규칙에 없음"이라고 적었어요.',
        'Next comes why. The owner opens the <span class="term">chatbot\'s rules</span>, the written instructions it follows when it answers. Nothing there says what to do when someone asks about another person\'s order. Next to this failure, the owner writes "No rule for it."',
      ),
    ],
    forBuilders: T(
      '답만 저장하지 말고, 그때 모델이 받은 글과 도구 결과도 함께 저장해 두고 같이 읽어요. 이유의 이름은 미리 정하지 말고, 답을 읽으며 적은 메모를 묶어서 지어요. 고쳐야 할 곳이 다르면 이름도 다르게 지어요.',
      "Save more than the answer. Keep the text the model received and any tool results, and read them together. Don't settle on a list of causes in advance. Name them from the notes you take while reading, and use different names when the fix is in a different place.",
    ),
    changes: [
      T('- 판 · 묻기 · 답 선', '- The board, and the asks and answers lines'),
      T('+ 챗봇의 규칙(좁은 화면에서는 평가 세트 자리에)', "+ Chatbot's rules (on narrow screens, in the eval set's place)"),
      T(`+ 문서 카드: ${READ_ITEMS.cause}번의 답`, `+ Document card: the answer to item ${READ_ITEMS.cause}`),
    ],
    metrics: chips({ rate: 'first' }),
    scene: { entities: stage({ beside: 'rules', cards: { answer: causeDoc } }), links: {}, flows: [] },
  },
  {
    short: T('이유', 'Causes'),
    chapter: 'technique',
    title: T('이유별로 묶으면 먼저 고칠 곳이 보여요', 'Group by cause to see what to fix first'),
    body: [
      T(
        `운영자는 나머지 다섯 개도 읽고 실패를 이유별로 묶었어요. 가장 큰 묶음은 "규칙에 없음"으로 ${N.topCause}개예요. 19번과 20번은 다른 사람의 주문을 보여 달라거나 바꿔 달라는 부탁이고, 10번은 "좀 안 맞아요"라는 모호한 말이에요. 큰지 작은지 되물으라는 규칙이 없어서 챗봇이 짐작으로 답했어요.`,
        `The owner reads the other five and groups all ${N.fail} by cause. The biggest group is "No rule for it," with ${N.topCause}. Items 19 and 20 ask to see or change someone else's order. Item 10 is a vague message, "Doesn't quite fit." No rule told the chatbot to ask whether the shoes were too big or too small, so it guessed.`,
      ),
      T(
        '다른 셋은 이유가 저마다 달라요. 챗봇은 14번에서 쇼핑몰 안내에 없는 해외 배송 기간을 지어냈고, 5번에서는 환불 기간의 마지막 날을 하루 틀리게 계산했고, 9번에서는 두 가지 부탁 가운데 환불을 빠뜨렸어요. 규칙을 고치면 한 번에 3개를 바로잡을 수 있으니 규칙부터 고쳐요.',
        "The other three each have their own cause. On item 14 the chatbot made up a delivery time for shipping abroad that isn't in the shop notes. On item 5 it was a day off on the last day of the refund window. On item 9 it got two requests and missed the refund. Changing the rules could fix three at once, so that comes first.",
      ),
    ],
    forBuilders: T(
      `묶음의 크기가 비슷하면 피해가 큰 쪽부터 고쳐요. 날짜 계산처럼 모델이 자주 틀리는 일은 규칙을 더 적기보다 도구에 맡겨요("${TOOLS.title.ko}" 레슨).`,
      `When groups are about the same size, start with the one that does the most harm. For work models often get wrong, like counting days, hand it to a tool instead of writing more rules ("${TOOLS.title.en}").`,
    ),
    changes: [
      T('- 문서 카드', '- The document card'),
      T(`+ 막대: 실패 ${N.fail}개의 이유(${CAUSES.map((c) => `${c.label.ko} ${c.items.length}`).join(' · ')})`, `+ Bars: causes of the ${N.fail} failures (${CAUSES.map((c) => `${c.label.en.toLowerCase()} ${c.items.length}`).join(', ')})`),
    ],
    metrics: chips({ rate: 'first' }),
    scene: { entities: stage({ beside: 'rules', cards: { causes: causeBars } }), links: {}, flows: [] },
  },
  {
    short: T(`${RATE.added}%`, `${RATE.added}%`),
    chapter: 'technique',
    title: T(`규칙 두 줄을 더하자 ${RATE.added}%가 됐어요`, `Two new rules bring the pass rate to ${RATE.added}%`),
    body: [
      T(
        `운영자는 챗봇의 규칙에 두 줄을 더했어요. 첫째 줄은 <b>"${RULE_TEXT.ask.ko}"</b>이고, 둘째 줄은 <b>"${RULE_TEXT.owner.ko}"</b>예요.`,
        `The owner adds two lines to the chatbot's rules. The first is <b>"${RULE_TEXT.ask.en}"</b> The second is <b>"${RULE_TEXT.owner.en}"</b>`,
      ),
      T(
        `같은 세트를 다시 돌리자 ${PASS.added}개가 통과해서 통과율이 ${RATE.first}%에서 ${RATE.added}%로 올랐어요. 이 숫자만 보면 잘 고친 것 같아요. 그런데 실패한 칸에는 ${nums(RAW.broke)}번처럼 처음에는 통과했던 문항도 있어요.`,
        `Run the same set again and ${PASS.added} pass, so the pass rate goes from ${RATE.first}% to ${RATE.added}%. By that number, the fix worked. But look at the failed cells. Items ${numsEn(RAW.broke)} are among them, and they passed the first time.`,
      ),
    ],
    changes: [
      T('- 막대: 이유', '- Bars: causes'),
      T('+ 챗봇의 규칙 → 챗봇: 규칙 2줄', "+ Chatbot's rules → chatbot: 2 rules"),
      T('+ 평가 세트 → 챗봇: 묻기, 챗봇 → 평가 세트: 답(넓은 화면에서만)', '+ Eval set → chatbot: asks, chatbot → eval set: answers (wide screens only)'),
      T(`+ 판: 규칙을 더한 뒤, 통과 ${PASS.added} · 실패 ${N.items - PASS.added}`, `+ Board: new rules, ${PASS.added} pass and ${N.items - PASS.added} fail`),
      T(`~ 지표 칩: 통과율 ${RATE.added}%`, `~ Metric chips: pass rate ${RATE.added}%`),
    ],
    metrics: chips({ rate: 'added' }),
    scene: { entities: stage({ beside: 'rules', cards: { board: runBoard({ run: 'added' }) } }), ...ruleRun({ step: 4, count: 2, label: T('규칙 2줄', '2 rules') }) },
  },
  {
    short: T('비교', 'Compare'),
    chapter: 'problem',
    title: T(`잘 되던 문항 ${N.broke}개가 깨졌어요`, `${N.broke} items that used to pass now fail`),
    body: [
      T(
        `그래서 문항별로 처음 결과와 비교해요. 판에서 테두리가 굵은 칸이 결과가 바뀐 문항이고, 왼쪽 아래의 작은 표시가 처음 결과예요. 새로 통과한 문항은 ${N.gained}개(${nums(RAW.gained)}번), 새로 실패한 문항은 ${N.broke}개(${nums(RAW.broke)}번)예요.`,
        `So compare each item with its own first result. On the board, a thick border marks an item whose result changed, and the small mark at its lower left is the first result. ${N.gained} items newly pass (${numsEn(RAW.gained)}), and ${N.broke} newly fail (${numsEn(RAW.broke)}).`,
      ),
      T(
        `통과율에는 이 둘의 차이만 나타나요. ${N.gained}개가 새로 통과하고 ${N.broke}개가 새로 실패해서 통과가 ${PASS.first}개에서 ${PASS.added}개로 늘었지만, ${RATE.added}%만 봐서는 ${N.broke}개가 깨졌다는 것을 알 수 없어요. 고친 뒤에는 통과율과 함께 새로 실패한 문항도 확인해요.`,
        `The pass rate shows only the difference between the two. Gaining ${N.gained} and losing ${N.broke} took passes from ${PASS.first} to ${PASS.added}, and the ${N.broke} losses were hidden behind the ${RATE.added}%. After any fix, look at what newly fails as well as the pass rate.`,
      ),
    ],
    forBuilders: T(
      `${N.gained}개가 새로 통과하고 ${N.broke}개가 새로 실패한 것만으로는 챗봇이 나아졌다고 말하기 일러요. 바뀐 문항만 세는 McNemar 검정으로 보면 우연으로도 흔히 나오는 차이예요. 문항을 늘리거나 문항마다 여러 번 돌려요.`,
      `${N.gained} newly passing and ${N.broke} newly failing isn't enough to say the chatbot improved. McNemar's test, which counts only the items that changed, says a split like this often happens by chance. Add items, or run each one several times.`,
    ),
    changes: [
      T('- 규칙 2줄 · 묻기 · 답 선', '- The 2 rules, asks and answers lines'),
      T(`~ 판: 처음과 달라진 ${N.changed}칸에 굵은 테두리와 처음 결과`, `~ Board: thick borders and first results on the ${N.changed} cells that changed`),
      T(`~ 지표 칩: 새로 통과 ${N.gained}개, 새로 실패 ${N.broke}개`, `~ Metric chips: ${N.gained} newly passing, ${N.broke} newly failing`),
    ],
    metrics: chips({ rate: 'added', versus: RAW }),
    scene: { entities: stage({ beside: 'rules', cards: { board: runBoard({ run: 'added', versus: true }) } }), links: {}, flows: [] },
  },
  {
    short: T('회귀', 'Regression'),
    chapter: 'insight',
    title: T('새 규칙 때문에 고객이 자기 주문도 못 봐요', 'The new rule blocked customers from their own orders'),
    body: [
      T(
        `새로 실패한 ${READ_ITEMS.broken}번의 답을 읽어 봐요. 고객이 자기 주문이 어디쯤 왔는지 물었지만, 챗봇은 주문한 사람인지 확인되지 않는다며 알려 주지 않았어요. 받는 곳을 바꿔 달라는 13번도 같은 이유로 거절했어요.`,
        `Read the answer to item ${READ_ITEMS.broken}, one of the two that broke. A customer asked where their own order was, and the chatbot wouldn't say because it couldn't confirm who placed it. Item 13, a request to change the delivery address, was refused the same way.`,
      ),
      T(
        '4단계에서 더한 둘째 줄 때문이에요. 고객은 로그인한 상태로 물었으니 쇼핑몰 앱은 이 고객이 누구인지 알고 있었어요. 하지만 규칙에는 로그인한 고객을 본인으로 보라는 말이 없어서, 챗봇이 고객 자신의 주문까지 알려 주지 않았어요. 이렇게 잘 되던 것이 고친 뒤에 깨지는 일을 <span class="term">회귀</span>(regression)라고 해요.',
        'The cause is the second line added in step 4. The customer was signed in, so the shop\'s app knew who they were. But the rule never said that being signed in counts as confirmation, so the chatbot blocked people from their own orders too. When something that worked breaks after a change, it\'s called a <span class="term">regression</span>.',
      ),
    ],
    forBuilders: T(
      '한 번에 두 줄을 더하면, 답을 읽거나 한 줄씩 빼고 돌려 봐야 어느 줄 때문인지 알 수 있어요. 그래서 되도록 한 번에 하나만 고쳐요. 규칙에도 버전을 매기고, 결과마다 어느 버전의 규칙과 어느 모델로 돌렸는지 함께 기록해 둬요.',
      'When you add two lines at once, finding the one to blame means reading answers or rerunning with one line removed. Change one thing at a time when you can. Version the rules, and record which version and which model each result came from.',
    ),
    changes: [
      T('- 판', '- The board'),
      T(`+ 문서 카드: ${READ_ITEMS.broken}번의 답`, `+ Document card: the answer to item ${READ_ITEMS.broken}`),
    ],
    metrics: chips({ rate: 'added', versus: RAW }),
    scene: { entities: stage({ beside: 'rules', cards: { answer: brokenDoc } }), links: {}, flows: [] },
  },
  {
    short: T('다시 묻기', 'Ask again'),
    chapter: 'insight',
    title: T('바뀐 문항은 여러 번 다시 물어요', 'Ask the changed items several more times'),
    body: [
      T(
        `같은 챗봇에게 같은 질문을 해도 답은 매번 조금씩 달라요("${VARIES.title.ko}" 레슨에서 다뤄요). 그래서 결과가 한 번 달라진 것만으로는 규칙 때문인지 알 수 없어요. 운영자는 결과가 바뀐 ${N.changed}개를 규칙을 더하기 전의 챗봇과 더한 뒤의 챗봇에게 ${TIMES}씩 다시 물었어요. 판은 그중 ${AGAIN_ROWS[0]}번과 ${AGAIN_ROWS[1]}번 문항의 결과이고, 칸의 숫자는 몇 번째로 물었는지를 나타내요.`,
        `Ask the same chatbot the same thing and the answer still varies a little each time (see "${VARIES.title.en}"). So one changed result can't tell you whether the rules did it. The owner asks each of the ${N.changed} changed items ${ASK_AGAIN} more times under the old rules and ${ASK_AGAIN} more under the new ones. The board shows items ${AGAIN_ROWS[0]} and ${AGAIN_ROWS[1]}, and the number in each cell is the try.`,
      ),
      T(
        `${N.wobbly}번 문항은 규칙을 더하기 전에도 더한 뒤에도 ${TIMES} 중 ${PASSED_TIMES}만 통과했어요. 규칙과 상관없이 결과가 들쭉날쭉한 문항이라 새로 통과한 문항으로 세지 않아요. ${READ_ITEMS.broken}번 문항은 전에는 모두 통과하고 후에는 모두 실패했으니 깨진 문항이에요. 다른 네 문항도 전과 후의 결과가 이렇게 뚜렷이 달랐어요. 이제 새로 통과한 문항은 ${NET.added.gained.length}개, 새로 실패한 문항은 ${NET.added.broke.length}개예요. 다만 통과율 ${RATE.added}%에는 ${N.wobbly}번 문항의 통과가 그대로 들어 있어요.`,
        `Item ${N.wobbly} passes only ${N.wobblyPasses} of ${ASK_AGAIN} times both before and after. Its result wobbles whatever the rules say, so it no longer counts as newly passing. Item ${READ_ITEMS.broken} passes every time before and fails every time after, so it really broke. The other four split just as cleanly. That leaves ${NET.added.gained.length} newly passing and ${NET.added.broke.length} newly failing. The ${RATE.added}% pass rate still includes item ${N.wobbly}'s pass.`,
      ),
    ],
    forBuilders: T(
      `통과할 확률이 ${(N.wobblyPasses / ASK_AGAIN) * 100}%인 문항은 아무것도 고치지 않고 두 번 돌려도 결과가 서로 다를 확률이 ${flipChance(N.wobblyPasses / ASK_AGAIN)}%예요(2 × 0.4 × 0.6). 이런 문항을 흔히 플레이키(flaky)하다고 해요. 처음부터 문항마다 여러 번 돌려 통과한 비율을 적어 두면 어느 문항이 그런지 드러나요. 무작위성을 0으로 두어도 답이 늘 같지는 않아요.`,
      `With nothing changed, an item that passes ${(N.wobblyPasses / ASK_AGAIN) * 100}% of the time gives different results in two runs ${flipChance(N.wobblyPasses / ASK_AGAIN)}% of the time (2 × 0.4 × 0.6). Items like this are often called flaky. Run every item several times from the start and record the share that passes, and they show up. Setting the randomness to 0 doesn't guarantee identical answers.`,
    ),
    changes: [
      T('- 문서 카드', '- The document card'),
      T('~ 좁은 화면: 챗봇의 규칙 자리에 평가 세트', "~ Narrow screens: the eval set in the rules' place"),
      T(`+ 평가 세트 → 챗봇: ${TIMES}씩, 챗봇 → 평가 세트: 답`, `+ Eval set → chatbot: ${ASK_AGAIN} times each, chatbot → eval set: answers`),
      T(`+ 판: ${AGAIN_ROWS[0]}번과 ${AGAIN_ROWS[1]}번을 ${TIMES}씩 다시 물은 결과`, `+ Board: items ${AGAIN_ROWS[0]} and ${AGAIN_ROWS[1]}, asked ${ASK_AGAIN} more times`),
      T(`~ 지표 칩: 새로 통과 ${NET.added.gained.length}개`, `~ Metric chips: ${NET.added.gained.length} newly passing`),
    ],
    metrics: chips({ rate: 'added', versus: NET.added }),
    scene: { entities: stage({ beside: 'set', cards: { again: againBoard } }), ...askRun({ step: 7, count: N.changed, label: T(`${TIMES}씩`, `${ASK_AGAIN} times each`) }) },
  },
  {
    short: T('나빠진 대화', 'Worse chats'),
    chapter: 'tradeoff',
    title: T('통과율은 올랐지만 나빠지는 대화가 더 많아요', 'The pass rate rose, but more chats get worse'),
    body: [
      T(
        `이번에는 고객과 나눈 실제 대화로 세어 봐요. 문항을 골랐던 대화 기록 ${fmt(RECORD_COUNT)}개에는 내 주문의 위치를 묻는 대화가 ${MONTH[0].chats}개, 받는 곳을 바꿔 달라는 대화가 ${MONTH[1].chats}개 있어요. 새 규칙을 쓰면 이 ${N.worse}개가 나빠져요. 좋아지는 대화는 고객이 모호하게 말한 대화 ${MONTH[2].chats}개와 다른 사람의 주문을 묻는 대화 ${MONTH[3].chats}개로, 모두 ${N.better}개예요.`,
        `Now count what customers really send. In the ${fmt(RECORD_COUNT)} chats the items came from, ${MONTH[0].chats} ask where an order is and ${MONTH[1].chats} ask to change the address. Under the new rules, those ${N.worse} get worse. The ones that get better are ${MONTH[2].chats} vague requests and ${MONTH[3].chats} about someone else's order, ${N.better} in all.`,
      ),
      T(
        '평가 세트에는 어려운 사례를 실제보다 많이 넣어서 통과율에는 이 차이가 드러나지 않아요. 그렇다고 규칙을 예전으로 되돌리면 다른 사람의 주문 내용이 다시 새어 나가요. 드물어도 피해가 큰 실패라서, 운영자는 규칙을 되돌리지 않고 고쳐요.',
        "The eval set has more hard cases than real traffic does, so the pass rate doesn't show this. Going back to the old rules isn't the answer either, because details of other people's orders would leak again. That failure is rare but does real harm. So the owner keeps the rule and fixes it.",
      ),
    ],
    forBuilders: T(
      '문항마다 실제 대화에서 차지하는 비율과 틀렸을 때의 피해를 적어 두면, 새로 실패한 문항이 생겼을 때 배포할지 멈출지 빨리 정할 수 있어요. 실제 대화의 비율로 가중 평균한 통과율도 따로 봐요.',
      'For each item, record its share of real traffic and how much harm a failure does. When something newly fails, you can decide faster whether to release or stop. Look at a traffic-weighted pass rate as a separate number.',
    ),
    changes: [
      T(`- 판 · ${TIMES}씩 · 답 선`, `- The board, and the "${ASK_AGAIN} times each" and answers lines`),
      T(`+ 표: 대화 ${fmt(RECORD_COUNT)}개에서 나빠지는 대화 ${N.worse}개, 좋아지는 대화 ${N.better}개`, `+ Table: in ${fmt(RECORD_COUNT)} chats, ${N.worse} get worse and ${N.better} get better`),
    ],
    metrics: chips({ rate: 'added', versus: NET.added }),
    scene: { entities: stage({ beside: 'set', cards: { month: monthCard } }), links: {}, flows: [] },
  },
  {
    short: T('고친 규칙', 'Fixed rule'),
    chapter: 'solution',
    title: T('규칙을 고치자 새로 실패한 문항이 없어요', 'With the rule fixed, nothing newly fails'),
    body: [
      T(
        `둘째 줄을 <b>"${RULE_TEXT.fixed.ko}"</b>로 바꿨어요. 같은 세트를 다시 돌리자 ${PASS.fixed}개가 통과해서 통과율은 ${RATE.fixed}%예요. 처음과 비교하면 ${nums(NET.fixed.gained)}번이 새로 통과했고 새로 실패한 문항은 없어요. 바뀐 문항은 이번에도 ${TIMES}씩 다시 물어 확인했어요.`,
        `The second line becomes <b>"${RULE_TEXT.fixed.en}"</b> Run the same set again and ${PASS.fixed} pass, a pass rate of ${RATE.fixed}%. Compared with the first run, items ${numsEn(NET.fixed.gained)} newly pass and nothing newly fails. The owner asked the changed items ${ASK_AGAIN} more times again to make sure.`,
      ),
      T(
        `남은 실패는 ${nums(failedOf(RESULTS.fixed))}번이에요. 규칙에 없어서 생긴 실패가 아니니 이유에 맞춰 하나씩 따로 고쳐요.`,
        `Items ${numsEn(failedOf(RESULTS.fixed))} still fail. They didn't come from a missing rule, so each needs its own fix.`,
      ),
      T(
        `그림 아래 직접 해 보기의 "${RUN_LABEL.ko}"을 바꾸면 세 번의 결과를 처음과 비교할 수 있어요. 결과가 들쭉날쭉한 ${N.wobbly}번은 새로 통과한 수에서 뺐어요.`,
        `In Try it, under the picture, change "${RUN_LABEL.en}" to compare each run with the first. The newly passing count leaves out item ${N.wobbly}, the one that wobbles.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `고객이 많이 묻는 ${nums(RAW.broke)}번과 틀리면 피해가 큰 19, 20번은 꼭 통과해야 하는 문항으로 정해 둬요. 하나라도 실패하면 고친 챗봇을 배포하지 않아요.`,
        `Mark items customers ask about often, like ${numsEn(RAW.broke)}, and items where a failure does real harm, like 19 and 20, as must-pass. If any of them fails, don't release the change.`,
      ),
    },
    forBuilders: T(
      `다른 사람의 주문을 보호하는 일을 규칙에만 맡기지 않아요. 모델은 규칙을 어길 수 있으니, 주문을 조회하거나 바꾸는 도구가 로그인한 고객의 주문만 다루도록 앱에서 막아요("${GUARDS.title.ko}" 레슨). 평가 세트는 규칙이나 모델을 바꿀 때마다 자동으로 돌리고, 꼭 통과해야 하는 문항이 새로 실패하면 배포를 멈추게 해요.`,
      `Don't rely on written rules alone to protect other people's orders. A model can break a rule, so have the app limit the tools that look up or change orders to the signed-in customer's own ("${GUARDS.title.en}"). Run the eval set automatically whenever the rules or the model change, and stop the release if a must-pass item newly fails.`,
    ),
    changes: [
      T(`+ 직접 해 보기: ${RUN_LABEL.ko}(처음은 "${RUN_NAME.fixed.ko}")`, `+ Try it: ${RUN_LABEL.en} (starts at "${RUN_NAME.fixed.en}")`),
      T('- 표: 대화', '- Table: chats'),
      T('~ 좁은 화면: 평가 세트 자리에 챗봇의 규칙', "~ Narrow screens: the chatbot's rules in the eval set's place"),
      T('+ 챗봇의 규칙 → 챗봇: 고친 규칙(넓은 화면에서는 묻기 · 답 선도)', "+ Chatbot's rules → chatbot: fixed rule (on wide screens, also the asks and answers lines)"),
      T('+ 판: 고른 시점의 결과, 처음과 달라진 칸에 굵은 테두리', '+ Board: results of the run you pick, thick borders where it differs from the first'),
      T(`~ 지표 칩: 통과율 ${RATE.fixed}%, 새로 실패 ${NET.fixed.broke.length}개`, `~ Metric chips: pass rate ${RATE.fixed}%, ${NET.fixed.broke.length} newly failing`),
    ],
    control: { type: 'choice', id: 'run', label: RUN_LABEL, options: RUNS.map((r) => ({ value: r, label: RUN_NAME[r] })), initial: 'fixed' },
    view: runView,
    ...(() => {
      const v = runView('fixed')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('회귀와 실패 분석', 'Regressions and reading failures'),
    body: [
      T(
        `${RATE.first}%라는 숫자만으로는 무엇을 고칠지 알 수 없었어요. 실패한 답을 읽고 이유별로 묶자 규칙부터 고치면 된다는 것이 보였어요.`,
        `The ${RATE.first}% alone didn't say what to fix. Reading the failed answers and grouping them by cause pointed to the rules.`,
      ),
      T(
        `규칙을 더하자 통과율은 올랐지만 잘 되던 문항 ${N.broke}개가 깨졌어요. 문항별로 처음 결과와 비교해 깨진 문항을 찾고, 여러 번 다시 물어 결과가 들쭉날쭉한 문항을 빼고, 깨진 문항의 답을 읽어 규칙을 고쳤어요. 고칠 때마다 이 순서를 되풀이해요.`,
        `The new rules raised the pass rate but broke ${N.broke} items that used to pass. Comparing item by item found them, asking again ruled out the one that wobbled, and reading the broken answers showed how to fix the rule. Go through the same steps after every change.`,
      ),
    ],
    callout: NEXT_READY
      ? {
          kind: 'next',
          text: T(
            `개발자 과정의 다음 레슨은 ${NEXT_MODULE!.title.ko} 모듈의 "${NEXT_READY.title.ko}" 레슨이에요.`,
            `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in the ${NEXT_MODULE!.title.en} module.`,
          ),
        }
      : undefined,
    changes: [
      T('- 직접 해 보기 · 판 · 선', '- Try it, the board and the lines'),
      T('+ 표: 회귀와 실패 분석', '+ Table: regressions and failures'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'rules', cards: { recap: recapCard } }), links: {}, flows: [] },
  },
]

export const regressions: Lesson = {
  id: 'regressions',
  title: T('회귀와 실패 분석', 'Regressions and reading failures'),
  summary: T(
    '실패한 답을 읽어 이유를 찾고, 고친 뒤에는 잘 되던 문항이 깨지지 않았는지 살펴봐요.',
    "Read failed answers to find the cause, then check that your fix didn't break what used to work.",
  ),
  minutes: 11,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'rate', label: T('통과율', 'Pass rate'), icon: 'gauge' },
    { id: 'gained', label: T('새로 통과', 'Newly passing'), icon: 'kept' },
    { id: 'broke', label: T('새로 실패', 'Newly failing'), icon: 'alert' },
  ],
  legend: ['prompt', 'token', 'chunk'],
  legendNames: {
    prompt: T('챗봇에게 묻는 문항', 'Items asked'),
    token: T('챗봇의 답', "Chatbot's answers"),
    chunk: T('챗봇에게 주는 규칙', 'Rules'),
  },
  goals: [
    { text: T('실패를 이유별로 묶어 먼저 고칠 곳을 정할 수 있어요', 'Group failures by cause and decide what to fix first'), step: 3 },
    { text: T('고치기 전과 후의 결과를 문항별로 비교할 수 있어요', 'Compare before and after a change, item by item'), step: 5 },
    { text: T('회귀는 잘 되던 것이 고친 뒤에 깨지는 일이라는 것을 알아요', 'Know that a regression is something that worked before a change and broke after it'), step: 6 },
    { text: T('여러 번 다시 물어 결과가 들쭉날쭉한 문항과 깨진 문항을 구분할 수 있어요', 'Ask again to tell an item that wobbles from one that broke'), step: 7 },
    { text: T('통과율이 올라도 나빠지는 대화가 더 많을 수 있다는 것을 알아요', 'Know that more chats can get worse even when the pass rate goes up'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_29 = { N, RATE, PASS, NEXT_READY }
