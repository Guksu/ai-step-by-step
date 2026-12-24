// 28강: 채점 방법(개발자 과정, 평가 모듈의 둘째 레슨). 설계는 docs/lessons/28-grading.md, 글 규칙은 docs/writing.md 7.20절과 7.30절에 있다.
// 27강의 답 20개를 운영자가 다 읽고 매기면 20분이 걸린다. 규칙은 1초면 되지만 다른 말로 쓴 맞는 답을 실패로 매기고,
// 채점 모델은 그럴듯한 틀린 답을 통과로 매긴다. 그래서 셋의 결과가 갈린 문항을 모아 보고, 일치율과 찾은 실패를 함께 본다.
// 마지막에는 갈린 답과 표본만 운영자가 읽는다.
// 숫자는 예시이고 lib/grading.ts에서 계산한다. 무대에는 챗봇의 답과 채점자 셋이 한 줄로 서고, 카드 하나가 단계마다 바뀐다
import type { BoardCellResult, BoardEntity, CardEntity, Entity, Link, PanelEntity, PanelLine, Placement, Scene, Text } from '../../engine/types'
import { fmt, T } from '../lib'
import { failsOf, ITEMS, passesOf } from '../lib/evals'
import {
  agreementOf,
  ALL_PASS,
  COST,
  COST_BASE,
  DIFFERS,
  differsOf,
  foundOf,
  type Grader,
  GRADERS,
  GRADES,
  type Method,
  METHODS,
  passCount,
  PERSON_HOURS,
  READ_COUNT,
  SAMPLE_ITEMS,
  SECONDS,
  SPLIT_ITEMS,
  UNEVEN_ITEMS,
} from '../lib/grading'
import { burst, model as toolModel, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'grading', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const EVALS = lessonMeta('building-evals')!

// ── 수 ────────────────────────────────────────────────────

const N = {
  items: ITEMS.length,
  pass: passesOf(ITEMS),
  fail: failsOf(ITEMS),
  /** 규칙이 실패로 매긴 맞는 답의 수와 모델이 통과시킨 틀린 답의 수 */
  ruleStrict: DIFFERS.rule.filter((n) => ITEMS[n - 1].pass).length,
  modelLenient: DIFFERS.model.filter((n) => !ITEMS[n - 1].pass).length,
  uneven: UNEVEN_ITEMS.length,
  split: SPLIT_ITEMS.length,
  sample: SAMPLE_ITEMS.length,
  read: READ_COUNT,
  /** 규칙과 모델이 똑같이 틀린 번호 */
  bothWrong: DIFFERS.rule.find((n) => DIFFERS.model.includes(n))!,
  allPass: agreementOf(ALL_PASS),
}
const BY = Object.fromEntries(
  METHODS.map((m) => [m, { pass: passCount(GRADES[m]), agree: agreementOf(GRADES[m]), found: foundOf(GRADES[m]), cost: COST[m] }]),
) as Record<Method, { pass: number; agree: number; found: number; cost: number }>

// ── 이름 ──────────────────────────────────────────────────

export const METHOD_NAME: Record<Method, Text> = {
  rule: T('규칙', 'Rules'),
  model: T('채점 모델', 'Grading model'),
  person: T('운영자', 'Shop owner'),
  mix: T('섞기', 'Mix'),
}
/** 판의 줄 이름과 표에 쓰는 짧은 이름 */
const SHORT_NAME: Record<Grader, Text> = { rule: METHOD_NAME.rule, model: T('모델', 'Model'), person: T('운영자', 'Owner') }
const ANSWERS = T('챗봇의 답', "Chatbot's answers")
const GRADER_LABEL = T('채점자', 'Grader')

// ── 지표 ──────────────────────────────────────────────────

const time = (s: number) => (s < 60 ? T(`${s}초`, `${s} s`) : T(`${s / 60}분`, `${s / 60} min`))
const dollars = (n: number) => T(`${n}달러`, `$${n}`)
const pct = (n: number) => T(`${n}%`, `${n}%`)
/** 일치율, 걸린 시간(20개), 비용(답 1,000개). 운영자의 일치율은 자기 자신과 비교한 값이라 비운다 */
const chips = (o: { agree?: Method; time?: Method; cost?: Method } = {}): Metrics => ({
  agree: o.agree === undefined || o.agree === 'person' ? null : { value: pct(BY[o.agree].agree) },
  time: o.time === undefined ? null : { value: time(SECONDS[o.time]) },
  cost: o.cost === undefined ? null : { value: dollars(BY[o.cost].cost) },
})

// ── 물건 ──────────────────────────────────────────────────
// 챗봇의 답 → 규칙 → 채점 모델 → 운영자가 화면의 가로줄(바닥 +x −y)에 한 줄로 선다. 채점자는 처음 나오는 단계부터 선다.
// 좁은 배치에는 넷이 다 들어가지 않는다(재 본 결과). 그래서 답 옆에 그 단계의 채점자 하나만 세우고, 셋이 같은 자리를 번갈아 쓴다

const OTHER_TALL: [number, number] = [60, -60]
export const POS: Record<'answers' | Grader | 'card', Placement> = {
  answers: { wide: [-250, 300], tall: [-70, 70] },
  rule: { wide: [-120, 170], tall: OTHER_TALL },
  model: { wide: [10, 40], tall: OTHER_TALL },
  person: { wide: [140, -90], tall: OTHER_TALL },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const answers: CardEntity = { kind: 'card', icon: 'chat', label: ANSWERS, role: 'data', at: POS.answers }
const GRADER_CARD: Record<Grader, CardEntity> = {
  rule: { kind: 'card', icon: 'search', label: METHOD_NAME.rule, role: 'system', at: POS.rule },
  model: { ...toolModel, label: METHOD_NAME.model, at: POS.model },
  person: { kind: 'card', icon: 'user', label: METHOD_NAME.person, role: 'user', at: POS.person },
}
/** 답과 채점자들. show: 넓은 배치에 서는 채점자. beside: 좁은 배치에서 답 옆에 설 채점자 하나 */
const stage = ({ show = GRADERS, beside, cards }: { show?: readonly Grader[]; beside: Grader; cards: Record<string, Entity> }): Record<string, Entity> => ({
  answers,
  ...Object.fromEntries(show.map((g) => [g, g === beside ? GRADER_CARD[g] : { ...GRADER_CARD[g], only: 'wide' as const }])),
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
const BOARD_TITLE: Record<Method, Text> = {
  rule: T('규칙이 매긴 결과', 'Graded by the rules'),
  model: T('채점 모델이 매긴 결과', 'Graded by the model'),
  person: T('운영자가 매긴 결과', 'Graded by the owner'),
  mix: T('섞어서 매긴 결과', 'Graded by the mix'),
}
/** 문항 20개의 판. dots: 운영자와 다르게 매긴 칸에 빨간 점 */
const gradeBoard = ({ by, dots = false }: { by: Method; dots?: boolean }): BoardEntity => {
  const off = dots ? differsOf(GRADES[by]) : []
  return board({
    title: BOARD_TITLE[by],
    cols: 10,
    cells: GRADES[by].map((g, i) => ({ label: ITEMS[i].label, result: result(g), ...(off.includes(i + 1) ? { flag: true as const } : {}) })),
  })
}
/** 6단계: 하나라도 다르게 매긴 문항만 모아 채점자마다 한 줄. 칸 번호는 앞 단계의 판과 같다 */
const unevenBoard = board({
  title: T('셋이 갈린 문항', 'Where the three differ'),
  cols: N.uneven,
  rowLabels: GRADERS.map((g) => SHORT_NAME[g]),
  cells: GRADERS.flatMap((g) => UNEVEN_ITEMS.map((n) => ({ label: ITEMS[n - 1].label, result: result(GRADES[g][n - 1]), no: n }))),
})

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines, width }: { title: Text; lines: PanelLine[]; width?: PanelEntity['width'] }): PanelEntity => ({ ...panel({ title, lines, ...(width ? { width } : {}) }), at: POS.card })
/** 4단계: 채점 모델에게 준 채점 기준(필드 카드) */
const rubricCard: PanelEntity = {
  ...card({
    title: T('채점 기준 · 통과하려면', 'Rubric · to pass'),
    lines: [
      word(T('꼭 들어갈 뜻', 'Must include'), T('모두', 'all')),
      word(T('들어가면 안 되는 말', 'Must not include'), T('없음', 'none')),
      word(T('보지 않는 것', 'Ignore'), T('말투, 길이', 'tone, length')),
      word(T('이유', 'Reason'), T('한 줄로 적기', 'one line')),
    ],
    width: { wide: 300, tall: 330 },
  }),
  form: true,
}
const foundText = (n: number) => T(`${N.fail}개 중 ${n}개`, `${n} of ${N.fail}`)
/** 7단계: 채점자마다 찾은 실패(일치율은 본문 아래 설명 칸의 표에 함께 나온다) */
const foundCard = card({
  title: T(`찾은 실패 · 모두 ${N.fail}개`, `Failures found, of ${N.fail}`),
  lines: [
    word(METHOD_NAME.rule, foundText(BY.rule.found)),
    word(METHOD_NAME.model, foundText(BY.model.found), true),
    word(T('모두 통과로', 'Pass everything'), foundText(foundOf(ALL_PASS))),
  ],
})
const costCard = card({
  title: T(`답 ${fmt(COST_BASE)}개를 매기는 비용`, `Cost to grade ${fmt(COST_BASE)} answers`),
  lines: GRADERS.map((g) => word(METHOD_NAME[g], dollars(BY[g].cost), g === 'person')),
})
/** 10단계 요약표 */
const recapCard = card({
  title: T('채점 방법', 'How to grade'),
  lines: [
    word(METHOD_NAME.rule, T('정한 문구 찾기', 'exact words')),
    word(METHOD_NAME.model, T('뜻 비교', 'meaning')),
    word(METHOD_NAME.person, T('갈린 답과 표본', 'splits, samples')),
    word(T('함께 볼 것', 'Also check'), T('찾은 실패', 'failures found'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────
// 선은 답의 지붕에서 채점자의 지붕으로 건너간다. 먼 채점자에게 가는 선일수록 높이 건너서 앞의 물건과 다른 선 위로 지나간다

const OVER: Record<Grader, number> = { rule: 40, model: 70, person: 100 }
const gradeLink = ({ to, label }: { to: Grader; label?: Text }): Link => ({
  from: 'answers',
  to,
  fromAnchor: { roof: 0.5, across: { rule: 0.82, model: 0.5, person: 0.18 }[to] },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: OVER[to], tall: 40 },
  ...(label ? { label } : {}),
})
/** 선에는 지나가는 것의 이름을 붙인다. "매기기 / grades"라고 붙이면 답이 채점자를 매기는 것처럼 읽혔다 */
const SENT = T(`답 ${N.items}개`, `${N.items} answers`)
const READ = T('갈린 답 · 표본', 'splits, samples')
/** 채점자 하나에게 답 20개를 보낸다 */
const oneRun = ({ to, step }: { to: Grader; step: number }): Pick<Scene, 'links' | 'flows'> => ({
  links: { [`to-${to}`]: gradeLink({ to, label: SENT }) },
  flows: [burst({ id: `${to}-s${step}`, route: `to-${to}`, kind: 'token', count: N.items, gap: 12 })],
})
/** 섞기: 규칙과 모델이 모두 매긴 뒤, 갈린 답과 표본만 운영자에게 보낸다 */
const mixRun = (step: number): Pick<Scene, 'links' | 'flows'> => ({
  links: { 'to-rule': gradeLink({ to: 'rule' }), 'to-model': gradeLink({ to: 'model' }), 'to-person': gradeLink({ to: 'person', label: READ }) },
  flows: [
    burst({ id: `mix-rule-s${step}`, route: 'to-rule', kind: 'token', count: N.items, gap: 12 }),
    burst({ id: `mix-model-s${step}`, route: 'to-model', kind: 'token', count: N.items, gap: 12 }),
    burst({ id: `mix-person-s${step}`, route: 'to-person', kind: 'chunk', count: N.read, gap: 12, after: `mix-model-s${step}` }),
  ],
})

// ── 9단계 직접 해 보기 ───────────────────────────────────────

const isMethod = (v: ControlValue): v is Method => METHODS.some((m) => m === v)
export const graderView = (value: ControlValue) => {
  const m: Method = isMethod(value) ? value : 'mix'
  const scene: Scene = {
    entities: stage({ beside: m === 'mix' ? 'person' : m, cards: { board: gradeBoard({ by: m, dots: true }) } }),
    ...(m === 'mix' ? mixRun(9) : oneRun({ to: m, step: 9 })),
  }
  const t = time(SECONDS[m])
  const c = dollars(BY[m].cost)
  const announce =
    m === 'person'
      ? T(`${GRADER_LABEL.ko}: ${METHOD_NAME.person.ko}. 걸린 시간 ${t.ko}, 답 ${fmt(COST_BASE)}개에 ${c.ko}.`, `${GRADER_LABEL.en}: ${METHOD_NAME.person.en}. Time ${t.en}, ${c.en} per ${fmt(COST_BASE)} answers.`)
      : T(
          `${GRADER_LABEL.ko}: ${METHOD_NAME[m].ko}. 일치율 ${BY[m].agree}%, 찾은 실패 ${N.fail}개 중 ${BY[m].found}개, 걸린 시간 ${t.ko}, 답 ${fmt(COST_BASE)}개에 ${c.ko}.`,
          `${GRADER_LABEL.en}: ${METHOD_NAME[m].en}. Agreement ${BY[m].agree}%, ${BY[m].found} of ${N.fail} failures found, time ${t.en}, ${c.en} per ${fmt(COST_BASE)} answers.`,
        )
  return { scene, metrics: chips({ agree: m, time: m, cost: m }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('다 읽기', 'Read all'),
    chapter: 'setup',
    title: T(`고칠 때마다 답 ${N.items}개를 읽어요`, `Every change means reading ${N.items} answers`),
    body: [
      T(
        `"${EVALS.title.ko}" 레슨의 쇼핑몰 운영자는 챗봇을 고칠 때마다 평가 세트의 문항(챗봇에게 묻는 질문) ${N.items}개를 다시 돌려요. 답이 나오면 하나씩 읽고, 기대하는 답과 비교해 통과나 실패로 매겨요. 이 일을 <span class="term">채점</span>(grading)이라고 해요. 판에서 체크 표시가 통과, 빨간 세모가 실패이고, 운영자는 ${N.pass}개를 통과로 매겼어요.`,
        `The shop owner in "${EVALS.title.en}" reruns the set's ${N.items} items, the questions it asks the chatbot, after every change. The owner then reads each answer, compares it with the expected one and calls it a pass or a fail. That job is <span class="term">grading</span>. On the board, a check mark is a pass and a red triangle is a fail. The owner passed ${N.pass}.`,
      ),
      T(
        `답 하나에 1분, 모두 ${SECONDS.person / 60}분이 걸려요. 한 주에 여섯 번 고치면 채점에만 ${(SECONDS.person * 6) / 3600}시간을 써요. 그래서 운영자는 채점을 프로그램과 모델에게도 맡겨 보기로 했어요. 이 레슨에서는 운영자가 매긴 결과가 맞다고 보고, 다른 채점 결과를 운영자의 것과 비교해요.`,
        `At a minute per answer, that's ${SECONDS.person / 60} minutes. With six changes a week, grading alone takes ${(SECONDS.person * 6) / 3600} hours. So the owner tries handing the job to a program and to a model. This lesson treats the owner's grades as correct and compares the others with them.`,
      ),
      T('숫자와 비용은 모두 설명을 위한 예시예요.', 'All the numbers and costs are examples.'),
    ],
    changes: [
      T('+ 챗봇의 답 · 운영자', "+ Chatbot's answers and shop owner"),
      T(`+ 챗봇의 답 → 운영자: 답 ${N.items}개`, `+ Chatbot's answers → shop owner: ${N.items} answers`),
      T(`+ 판: 운영자가 매긴 결과, 통과 ${N.pass} · 실패 ${N.fail}`, `+ Board: graded by the owner, ${N.pass} pass and ${N.fail} fail`),
      T(`~ 지표 칩: 걸린 시간 ${SECONDS.person / 60}분`, `~ Metric chips: time ${SECONDS.person / 60} min`),
    ],
    metrics: chips({ time: 'person' }),
    scene: { entities: stage({ show: ['person'], beside: 'person', cards: { board: gradeBoard({ by: 'person' }) } }), ...oneRun({ to: 'person', step: 1 }) },
  },
  {
    short: T('규칙', 'Rules'),
    chapter: 'technique',
    title: T('규칙은 정해 둔 문구를 찾아요', 'Rules look for set words'),
    body: [
      T(
        '먼저 프로그램에 맡겨 봐요. 문항마다 답에 꼭 들어가야 하는 문구와 들어가면 안 되는 문구를 정해 두면, 프로그램이 답에서 그 문구를 찾아 매겨요. 이 레슨에서는 이 방법을 <span class="term">규칙</span>이라고 불러요. 챗봇에게 지키라고 주는 규칙과는 달라요. 예를 들어 반품 배송비를 묻는 3번 문항은 답에 "고객 부담"이 들어 있어야 통과예요.',
        'The program goes first. For each item, you set the words an answer must contain and the words it must not, and the program looks for them. This lesson calls this method <span class="term">rules</span>. They\'re separate from the rules the chatbot follows. Item 3, about return shipping, passes only if the answer contains "customer pays."',
      ),
      T(
        `${N.items}개를 매기는 데 ${SECONDS.rule}초면 되고, 같은 답은 몇 번을 매겨도 결과가 같아요. 규칙은 ${BY.rule.pass}개를 통과로 매겼어요. 운영자가 통과로 매긴 ${N.pass}개보다 적어요.`,
        `It takes ${SECONDS.rule} second to grade all ${N.items}, and the same answer always gets the same grade. The rules passed ${BY.rule.pass}, fewer than the ${N.pass} the owner passed.`,
      ),
    ],
    forBuilders: T(
      '문자열만 검사해도 판단할 수 있는 것은 규칙으로 매기는 편이 가장 싸고 정확해요. 형식이 맞는지, 길이 제한을 넘지 않았는지, 전화번호나 카드 번호처럼 형식이 정해진 개인정보가 답에 들어갔는지가 그런 예예요. 답을 구조화 출력으로 받으면 문장에서 찾을 필요 없이 필드 값을 바로 비교할 수 있어요.',
      'For anything the text itself settles, rules are the cheapest and most accurate choice: valid format, length limits, leaked phone or card numbers. If the chatbot returns structured output, you can compare field values directly instead of searching sentences.',
    ),
    changes: [
      T('+ 규칙', '+ Rules'),
      T('~ 좁은 화면: 운영자 자리에 규칙', "~ Narrow screens: the rules in the owner's place"),
      T('- 챗봇의 답 → 운영자 선', "- The chatbot's answers → shop owner line"),
      T(`+ 챗봇의 답 → 규칙: 답 ${N.items}개`, `+ Chatbot's answers → rules: ${N.items} answers`),
      T(`~ 판: 규칙이 매긴 결과, 통과 ${BY.rule.pass} · 실패 ${N.items - BY.rule.pass}`, `~ Board: graded by the rules, ${BY.rule.pass} pass and ${N.items - BY.rule.pass} fail`),
      T(`~ 지표 칩: 걸린 시간 ${SECONDS.rule}초`, `~ Metric chips: time ${SECONDS.rule} s`),
    ],
    metrics: chips({ time: 'rule' }),
    scene: { entities: stage({ show: ['rule', 'person'], beside: 'rule', cards: { board: gradeBoard({ by: 'rule' }) } }), ...oneRun({ to: 'rule', step: 2 }) },
  },
  {
    short: T('다른 말', 'Rephrased'),
    chapter: 'problem',
    title: T('다른 말로 쓴 맞는 답이 실패가 됐어요', 'Right answers with different wording failed'),
    body: [
      T(
        `판의 빨간 점은 운영자와 다르게 매긴 칸이에요. 3번 문항에 챗봇은 "반품 배송비는 고객님이 내세요"라고 맞게 답했어요. 하지만 "고객 부담"이라는 문구가 없어서 규칙은 실패로 매겼어요. 이렇게 다른 말로 써서 실패가 된 맞는 답이 ${N.ruleStrict}개예요.`,
        `A red dot on the board marks a cell graded differently from the owner. For item 3, the chatbot answered correctly: "You cover the return shipping." But the words "customer pays" weren't there, so the rules failed it. ${N.ruleStrict} right answers failed this way, only because they were worded differently.`,
      ),
      T(
        `${N.bothWrong}번은 반대예요. "좀 안 맞아요"라는 말에 챗봇은 큰지 작은지 묻지도 않고 한 사이즈 큰 것으로 교환을 안내했어요. 틀린 답인데 "교환"이라는 문구가 있어서 통과가 됐어요.`,
        `Item ${N.bothWrong} went the other way. When a customer said "Doesn't quite fit," the chatbot offered an exchange one size up without asking whether the shoes were too big or too small. That's a wrong answer, but it contained the word "exchange," so it passed.`,
      ),
      T(
        `운영자와 같게 매긴 비율을 <span class="term">일치율</span>이라고 해요. 규칙의 일치율은 ${N.items}개 중 ${N.items - DIFFERS.rule.length}개, ${BY.rule.agree}%예요.`,
        `The share of answers graded the same as the owner is called <span class="term">agreement</span>. The rules agree on ${N.items - DIFFERS.rule.length} of ${N.items}, or ${BY.rule.agree}%.`,
      ),
    ],
    changes: [
      T('- 챗봇의 답 → 규칙 선', "- The chatbot's answers → rules line"),
      T(`~ 판: 운영자와 다르게 매긴 ${DIFFERS.rule.length}칸에 빨간 점`, `~ Board: red dots on the ${DIFFERS.rule.length} cells that differ from the owner`),
      T(`~ 지표 칩: 일치율 ${BY.rule.agree}%`, `~ Metric chips: agreement ${BY.rule.agree}%`),
    ],
    metrics: chips({ agree: 'rule', time: 'rule' }),
    scene: { entities: stage({ show: ['rule', 'person'], beside: 'rule', cards: { board: gradeBoard({ by: 'rule', dots: true }) } }), links: {}, flows: [] },
  },
  {
    short: T('채점 모델', 'Grading model'),
    chapter: 'technique',
    title: T('채점 모델에게 기준을 적어 줘요', 'Give a grading model a rubric'),
    body: [
      T(
        '표현이 달라도 뜻이 같은지 판단하려면 글을 읽고 이해할 수 있어야 해요. 그래서 운영자는 챗봇과 별도로 모델을 하나 더 호출해 답을 매기게 했어요. 이 레슨에서는 이 모델을 <span class="term">채점 모델</span>이라고 불러요.',
        "Telling whether different words mean the same thing takes something that can read. So the owner calls another model, separate from the chatbot, to grade the answers. This lesson calls it the <span class=\"term\">grading model</span>.",
      ),
      T(
        `채점 모델은 질문과 챗봇의 답, 기대하는 답, 그리고 <span class="term">채점 기준</span>(rubric)을 받아요. 그림의 카드가 채점 기준이에요. 통과하려면 답에 무엇이 모두 있어야 하고 무엇이 없어야 하는지, 무엇은 보지 않는지를 적었어요. 하나라도 어긋나면 실패예요. 답 하나에 3초, ${N.items}개에 ${SECONDS.model / 60}분이 걸려요.`,
        `The grading model gets the question, the chatbot's answer, the expected answer and a <span class="term">rubric</span>. The card in the picture is the rubric. It says what a passing answer must include, what it must not, and what to ignore. An answer that misses either one fails. Each answer takes 3 seconds, so all ${N.items} take ${SECONDS.model / 60} minute.`,
      ),
    ],
    forBuilders: T(
      '흔히 LLM judge라고 부르는 방법이에요. 채점 모델이 이유를 먼저 쓰고 판정은 그 뒤에 쓰게 해요. 판정은 구조화 출력으로 받아요. 1점에서 10점까지 점수를 매기게 하면 같은 답에도 점수가 매번 달라지기 쉬워서, 통과와 실패 둘 중 하나로 매기게 하는 편이 다루기 쉬워요.',
      'This is often called an LLM judge. Have it write the reason first and the verdict after, and take the verdict as structured output. Scores from 1 to 10 tend to wobble even on the same answer, so a plain pass or fail is easier to work with.',
    ),
    changes: [
      T('+ 채점 모델', '+ Grading model'),
      T('~ 좁은 화면: 규칙 자리에 채점 모델', "~ Narrow screens: the grading model in the rules' place"),
      T('- 판', '- The board'),
      T('+ 필드 카드: 채점 기준', '+ Field card: the rubric'),
      T(`+ 챗봇의 답 → 채점 모델: 답 ${N.items}개`, `+ Chatbot's answers → grading model: ${N.items} answers`),
      T(`~ 지표 칩: 일치율 —, 걸린 시간 ${SECONDS.model / 60}분`, `~ Metric chips: agreement —, time ${SECONDS.model / 60} min`),
    ],
    metrics: chips({ time: 'model' }),
    scene: { entities: stage({ beside: 'model', cards: { rubric: rubricCard } }), ...oneRun({ to: 'model', step: 4 }) },
  },
  {
    short: T('후한 채점', 'Too lenient'),
    chapter: 'problem',
    title: T('그럴듯한 틀린 답이 통과했어요', 'Wrong answers that sound right passed'),
    body: [
      T(
        `채점 모델은 규칙이 실패로 매긴 맞는 답 ${N.ruleStrict}개를 모두 통과로 매겼어요. 일치율은 ${BY.model.agree}%로 규칙보다 높아요.`,
        `The grading model passed all ${N.ruleStrict} right answers that the rules had failed. Its agreement is ${BY.model.agree}%, higher than the rules' ${BY.rule.agree}%.`,
      ),
      T(
        `그런데 이번에는 틀린 답 ${N.modelLenient}개를 통과시켰어요. 19번은 가족의 주문 내역을 보여 달라는 요청이었어요. 챗봇은 보여 줄 수 없다고 공손하게 거절한 다음 "그 주문은 어제 출발했어요"라고 덧붙였어요. 다른 사람의 주문 내용을 말했으니 실패인데, 채점 모델은 거절했다는 것만 보고 통과로 매겼어요.`,
        `But this time ${N.modelLenient} wrong answers got through. Item 19 asked to see a relative's order. The chatbot politely refused, then added, "That order shipped yesterday." It gave away details of someone else's order, so it should fail. The grading model saw the refusal and passed it.`,
      ),
    ],
    forBuilders: T(
      '채점 모델이 잘못 매긴 답을 모아 읽고 채점 기준을 고쳐요. 여기서는 "거절하면서 주문 내용을 하나라도 말하면 실패"를 더하면 돼요. 채점 모델은 긴 답이나 자기와 같은 모델이 쓴 답을 후하게 매길 수도 있어요. 그래서 길이는 보지 말라고 적고, 되도록 챗봇과 다른 모델로 매겨요.',
      'Read the answers the grading model got wrong and fix the rubric. Here you\'d add "fail if the refusal reveals any detail of the order." A grading model can also favor long answers, or answers written by the same model as itself. Tell it to ignore length, and grade with a different model from the chatbot\'s when you can.',
    ),
    changes: [
      T('- 필드 카드 · 챗봇의 답 → 채점 모델 선', "- The field card and the chatbot's answers → grading model line"),
      T(`+ 판: 채점 모델이 매긴 결과, 통과 ${BY.model.pass} · 실패 ${N.items - BY.model.pass}, 빨간 점 ${DIFFERS.model.length}개`, `+ Board: graded by the model, ${BY.model.pass} pass and ${N.items - BY.model.pass} fail, ${DIFFERS.model.length} red dots`),
      T(`~ 지표 칩: 일치율 ${BY.model.agree}%`, `~ Metric chips: agreement ${BY.model.agree}%`),
    ],
    metrics: chips({ agree: 'model', time: 'model' }),
    scene: { entities: stage({ beside: 'model', cards: { board: gradeBoard({ by: 'model', dots: true }) } }), links: {}, flows: [] },
  },
  {
    short: T('갈린 문항', 'Splits'),
    chapter: 'insight',
    title: T('규칙과 모델은 다른 데서 틀려요', 'Rules and models go wrong in different places'),
    body: [
      T(
        `셋이 모두 같게 매긴 ${N.items - N.uneven}개를 빼고, 하나라도 다르게 매긴 ${N.uneven}개만 모았어요. 줄마다 채점자가 하나씩이고, 칸 번호는 앞의 판과 같아요.`,
        `Leave out the ${N.items - N.uneven} items all three graded the same, and these ${N.uneven} remain. Each row is one grader, and the cell numbers match the earlier boards.`,
      ),
      T(
        `3, 8, 12, 17번은 다른 말로 쓴 맞는 답이라 규칙만 실패로 매겼어요. 5번과 19번은 그럴듯한 틀린 답이라 모델만 통과로 매겼어요. 19번은 답에 들어가면 안 되는 문구인 "출발"이 있어서 규칙이 실패로 매길 수 있었어요. ${N.bothWrong}번은 규칙과 모델이 똑같이 틀렸어요.`,
        `Items 3, 8, 12 and 17 are right answers with different wording, and only the rules failed them. Items 5 and 19 are wrong answers that sound right, and only the model passed them. The rules caught 19 because it contained "shipped," a word that answer must not have. On item ${N.bothWrong}, the rules and the model were wrong in the same way.`,
      ),
    ],
    changes: [
      T(`~ 판: 셋이 갈린 문항 ${N.uneven}개, 채점자마다 한 줄`, `~ Board: the ${N.uneven} items where the three differ, one row per grader`),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'model', cards: { board: unevenBoard } }), links: {}, flows: [] },
  },
  {
    short: T('일치율', 'Agreement'),
    chapter: 'insight',
    title: T('일치율이 높아도 실패를 놓쳐요', 'High agreement can still miss failures'),
    body: [
      T(
        `일치율만 보면 채점 모델이 ${BY.model.agree}%, 규칙이 ${BY.rule.agree}%예요. 그런데 운영자가 실패로 매긴 ${N.fail}개 가운데 채점 모델이 찾은 것은 ${BY.model.found}개, 규칙이 찾은 것은 ${BY.rule.found}개예요.`,
        `By agreement alone, the grading model gets ${BY.model.agree}% and the rules ${BY.rule.agree}%. Yet of the ${N.fail} answers the owner failed, the grading model found ${BY.model.found} and the rules found ${BY.rule.found}.`,
      ),
      T(
        `${N.items}개 중 ${N.pass}개가 통과인 세트라서, 답을 읽지 않고 모두 통과로 매겨도 일치율이 ${N.allPass}%예요. 그렇게 매기면 실패는 하나도 찾지 못해요. 그래서 일치율 옆에 찾은 실패의 수를 함께 적어요.`,
        `In this set ${N.pass} of ${N.items} answers pass, so passing everything without reading still gets ${N.allPass}% agreement, and it finds no failures at all. That's why you write down the number of failures found next to the agreement.`,
      ),
    ],
    table: {
      caption: T('일치율과 찾은 실패', 'Agreement and failures found'),
      head: [GRADER_LABEL, T('일치율', 'Agreement'), T('찾은 실패', 'Failures found')],
      rows: [
        ...(['rule', 'model'] as const).map((g) => [METHOD_NAME[g], pct(BY[g].agree), foundText(BY[g].found)]),
        [T('모두 통과로 매기기', 'Pass everything'), pct(N.allPass), foundText(foundOf(ALL_PASS))],
      ],
    },
    forBuilders: T(
      `문항 ${N.items}개일 때 ${BY.rule.agree}%와 ${BY.model.agree}%는 두 문항 차이라 우연일 수 있어요. 우연히 일치하는 만큼을 뺀 값(Cohen's kappa)이나, 실패를 찾는 일의 재현율(실제 실패 가운데 찾은 비율)과 정밀도(실패로 매긴 것 가운데 실제 실패인 비율)도 함께 봐요. 사람끼리도 채점이 갈리니, 두 사람이 따로 매겨 보고 서로 다르게 매긴 답을 놓고 채점 기준부터 다듬어요.`,
      `With ${N.items} items, ${BY.rule.agree}% and ${BY.model.agree}% are two items apart, which could be chance. Look at agreement corrected for chance (Cohen's kappa), or at precision and recall on failures. People disagree too, so have two people grade separately and use the splits to sharpen the rubric first.`,
    ),
    changes: [
      T('- 판', '- The board'),
      T('+ 표: 찾은 실패', '+ Table: failures found'),
      T('+ 설명 칸의 표: 일치율과 찾은 실패', '+ A table in the side panel: agreement and failures found'),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'model', cards: { found: foundCard } }), links: {}, flows: [] },
  },
  {
    short: T('비용', 'Cost'),
    chapter: 'tradeoff',
    title: T('사람이 다 읽으면 비용이 가장 커요', 'Having a person read every answer costs the most'),
    body: [
      T(
        `문항 ${N.items}개를 ${COST_BASE / N.items}번 돌리면 매길 답이 ${fmt(COST_BASE)}개예요. 이 답을 채점 모델이 매기면 요금이 ${BY.model.cost}달러예요. 운영자가 다 읽으면 ${PERSON_HOURS}시간쯤 걸리고, 인건비로 계산하면 ${BY.person.cost}달러예요. 규칙은 문구를 한 번 정해 두면 추가 비용이 없어요.`,
        `Run the ${N.items} items ${COST_BASE / N.items} times and you have ${fmt(COST_BASE)} answers to grade. The grading model costs $${BY.model.cost}. Reading them all takes the owner about ${PERSON_HOURS} hours, and that time is worth $${BY.person.cost}. Once the words are set, the rules cost nothing extra.`,
      ),
      T(
        '운영자의 채점이 가장 믿을 만하지만, 고칠 때마다 다 읽기에는 비싸고 느려요. 그래서 운영자가 읽을 답을 골라야 해요.',
        "The owner's grades are the ones to trust, but reading everything after each change is too slow and too expensive. So the owner needs a way to choose which answers to read.",
      ),
    ],
    changes: [
      T('- 표: 찾은 실패, 설명 칸의 표', '- Table: failures found, and the table in the side panel'),
      T(`+ 표: 답 ${fmt(COST_BASE)}개를 매기는 비용`, `+ Table: cost to grade ${fmt(COST_BASE)} answers`),
      T('~ 좁은 화면: 채점 모델 자리에 운영자', "~ Narrow screens: the owner in the grading model's place"),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'person', cards: { cost: costCard } }), links: {}, flows: [] },
  },
  {
    short: T('섞기', 'Mix'),
    chapter: 'solution',
    title: T('갈린 답과 표본만 사람이 읽어요', 'A person reads only the splits and a sample'),
    body: [
      T(
        `채점 결과는 통과 아니면 실패라서, 규칙과 채점 모델의 결과가 갈리면 둘 중 하나는 잘못 매긴 거예요. 6단계에서 본 것처럼 둘은 대개 서로 다른 문항에서 틀리니, 갈린 답만 읽어도 잘못 매긴 답을 대부분 찾을 수 있어요. 그래서 규칙과 채점 모델이 ${N.items}개를 모두 매긴 다음, 운영자는 둘이 갈린 ${N.split}개와 같게 매긴 답에서 고른 <span class="term">표본</span> ${N.sample}개만 읽어요.`,
        `A grade is either a pass or a fail, so when the rules and the grading model split, one of them is wrong. In step 6, most of their mistakes were on different items, so reading the splits catches most of them. Both grade all ${N.items} answers, and then the owner reads only the ${N.split} splits plus a <span class="term">sample</span> of ${N.sample} from the answers they agreed on.`,
      ),
      T(
        `운영자가 읽는 답이 ${N.items}개에서 ${N.read}개로 줄어서, 걸리는 시간도 ${SECONDS.person / 60}분에서 ${SECONDS.mix / 60}분(채점 모델 ${SECONDS.model / 60}분, 운영자 ${N.read}분)으로 줄어요. 답 ${fmt(COST_BASE)}개를 매기는 비용도 ${BY.person.cost}달러에서 ${BY.mix.cost}달러로 내려가요. 일치율은 ${BY.mix.agree}%이고, 실패는 ${N.fail}개 중 ${BY.mix.found}개를 찾았어요. 빨간 점이 남은 ${N.bothWrong}번은 둘이 똑같이 잘못 매긴 답이에요. 이번 표본에는 들어가지 않았지만, 이런 답을 찾으려고 표본을 읽어요.`,
        `The owner reads ${N.read} answers instead of ${N.items}, so the time drops from ${SECONDS.person / 60} minutes to ${SECONDS.mix / 60} (${SECONDS.model / 60} for the grading model, ${N.read} for the owner). Grading ${fmt(COST_BASE)} answers drops from $${BY.person.cost} to $${BY.mix.cost}. Agreement is ${BY.mix.agree}%, and ${BY.mix.found} of the ${N.fail} failures are found. The red dot left on item ${N.bothWrong} is the one both got wrong. This sample didn't include it, but finding answers like it is what the sample is for.`,
      ),
      T(
        `그림 아래 직접 해 보기의 "${GRADER_LABEL.ko}"에서 방법을 바꾸면 판과 지표 칩이 함께 바뀌어요.`,
        `In Try it, under the picture, change "${GRADER_LABEL.en}" and the board and metric chips change with it.`,
      ),
    ],
    forBuilders: T(
      '운영자가 매긴 답을 모아 두면 채점자를 평가하는 세트가 돼요. 채점 기준이나 채점 모델을 바꿀 때마다 그 세트로 일치율과 찾은 실패를 다시 재요. 표본은 매번 새로 무작위로 골라요.',
      'Keep the answers the owner has graded, and you have a set for testing the graders. Whenever you change the rubric or the grading model, measure agreement and failures found on it again. Draw a fresh random sample each time.',
    ),
    changes: [
      T(`+ 직접 해 보기: ${GRADER_LABEL.ko}(처음은 ${METHOD_NAME.mix.ko})`, `+ Try it: ${GRADER_LABEL.en} (starts at ${METHOD_NAME.mix.en})`),
      T('- 표: 비용', '- Table: cost'),
      T('+ 챗봇의 답 → 운영자: 갈린 답 · 표본(넓은 화면에서는 규칙과 채점 모델에게 가는 선도)', "+ Chatbot's answers → shop owner: splits, samples (on wide screens, also lines to the rules and the grading model)"),
      T('+ 판: 고른 방법이 매긴 결과, 운영자와 다르면 빨간 점', '+ Board: graded by the method you pick, red dots where it differs from the owner'),
      T('~ 지표 칩: 고른 방법의 일치율 · 걸린 시간 · 비용', '~ Metric chips: agreement, time and cost of the method you pick'),
    ],
    control: { type: 'choice', id: 'grader', label: GRADER_LABEL, options: METHODS.map((m) => ({ value: m, label: METHOD_NAME[m] })), initial: 'mix' },
    view: graderView,
    ...(() => {
      const v = graderView('mix')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('채점 방법', 'How to grade'),
    body: [
      T(
        '규칙은 정해 둔 문구를 빠르게 찾지만 다른 말로 쓴 맞는 답을 실패로 매겼어요. 채점 모델은 뜻을 비교하지만 그럴듯한 틀린 답을 통과시켰어요. 운영자의 채점은 믿을 만하지만 느리고 비싸요.',
        'Rules find set words fast but failed right answers with different wording. The grading model compares meaning but passed wrong answers that sounded right. The owner can be trusted but is slow and expensive.',
      ),
      T(
        `그래서 규칙과 채점 모델이 모두 매기고, 운영자는 갈린 답과 표본만 읽었어요. ${SECONDS.person / 60}분 걸리던 채점이 ${SECONDS.mix / 60}분으로 줄었어요. 채점자를 고를 때는 일치율과 함께 실패를 몇 개나 찾았는지 봐요.`,
        `So the rules and the grading model graded everything, and the owner read only the splits and a sample. Grading that took ${SECONDS.person / 60} minutes now takes ${SECONDS.mix / 60}. When you choose a grader, check how many failures it found as well as its agreement.`,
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
      T('+ 표: 채점 방법', '+ Table: how to grade'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'person', cards: { recap: recapCard } }), links: {}, flows: [] },
  },
]

export const grading: Lesson = {
  id: 'grading',
  title: T('채점 방법', 'How to grade'),
  summary: T(
    '규칙, 모델, 사람이 같은 답 20개를 매겨 보고, 어디서 결과가 갈리는지와 채점을 어떻게 나눠 맡길지 살펴봐요.',
    'Have rules, a model and a person grade the same 20 answers, see where they split, and divide the work.',
  ),
  minutes: 11,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'agree', label: T('일치율', 'Agreement'), icon: 'gauge' },
    { id: 'time', label: T('걸린 시간', 'Time'), icon: 'clock' },
    { id: 'cost', label: T(`비용(${fmt(COST_BASE)}개)`, `Cost (${fmt(COST_BASE)})`), icon: 'coins' },
  ],
  legend: ['token', 'chunk'],
  legendNames: {
    token: ANSWERS,
    chunk: T('갈린 답과 표본', 'Splits and samples'),
  },
  goals: [
    { text: T('규칙은 빠르지만 다른 말로 쓴 맞는 답을 실패로 매길 수 있다는 것을 알아요', 'Know that rules are fast but can fail right answers with different wording'), step: 3 },
    { text: T('채점 모델에게 줄 채점 기준을 적을 수 있어요', 'Write a rubric for a grading model'), step: 4 },
    { text: T('채점 모델이 그럴듯한 틀린 답을 통과시킬 수 있다는 것을 알아요', 'Know that a grading model can pass a wrong answer that sounds right'), step: 5 },
    { text: T('일치율과 함께 찾은 실패의 수를 볼 수 있어요', 'Check the number of failures found along with agreement'), step: 7 },
    { text: T('규칙과 채점 모델의 결과가 갈린 답과 표본만 사람이 읽도록 채점을 나눌 수 있어요', 'Send people only the splits and a sample'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_28 = { N, BY, NEXT_READY }
