// 27강: 평가 세트 만들기(개발자 과정, 평가 모듈의 첫 레슨). 설계는 docs/lessons/27-building-evals.md, 글 규칙은 docs/writing.md 7.20절과 7.29절에 있다.
// 4강의 테스트 질문 10개는 이제 모두 통과하지만 챗봇은 실제 대화에서 틀린다. 그래서 대화 기록에서 문항 20개를 골라 유형별로 묶고,
// 기대하는 답과 어려운 사례를 넣는다. 이 세트를 돌리면 통과율이 70%로 나온다. 챗봇은 그대로이고 세트가 실패를 잡아내기 시작한 것이다.
// 숫자는 예시이고 lib/evals.ts에서 계산한다.
// 무대에는 물건 셋(대화 기록, 평가 세트, 챗봇)이 한 줄로 서고, 오른쪽 열(좁은 배치에서는 아래)의 카드 하나가 단계마다 바뀐다
import type { BoardCellResult, BoardEntity, BubbleEntity, CardEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, StoreEntity, Text } from '../../engine/types'
import { fmt, T } from '../lib'
import { countsByType, failsOf, ITEM_TYPES, ITEMS, type ItemType, OLD_ITEMS, passesOf, passRate, RECORD_COUNT, spreadOf } from '../lib/evals'
import { burst, CHATBOT, model as toolModel, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'building-evals', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const MADE_UP = lessonMeta('why-it-makes-things-up')!
const PRIVACY = lessonMeta('what-not-to-share')!
const GRADING = lessonMeta('grading')!
const REGRESSIONS = lessonMeta('regressions')!

// ── 수 ────────────────────────────────────────────────────

const N = {
  old: OLD_ITEMS.length,
  items: ITEMS.length,
  records: RECORD_COUNT,
  types: ITEM_TYPES.length,
  perType: ITEMS.length / ITEM_TYPES.length,
  hard: ITEMS.filter((x) => x.hard).length,
  pass: passesOf(ITEMS),
  fail: failsOf(ITEMS),
  hardFail: ITEMS.filter((x) => x.hard && !x.pass).length,
  /** 어려운 사례가 아닌데 실패한 문항의 칸 번호(1부터) */
  easyFail: ITEMS.findIndex((x) => !x.hard && !x.pass) + 1,
  rate: passRate(ITEMS),
  oldRate: passRate(OLD_ITEMS),
  /** 문항 하나의 결과가 바뀔 때 통과율이 달라지는 폭(%) */
  one: 100 / ITEMS.length,
}
const BY_TYPE = countsByType(ITEMS)
export const SIZES_SHOWN = [ITEMS.length, 100, 400] as const
const SPREAD = SIZES_SHOWN.map((n) => spreadOf({ rate: N.rate, n }))
const range = ({ from, to }: { from: number; to: number }) => T(`${from} ~ ${to}%`, `${from}–${to}%`)
const R = SPREAD.map(range)

// ── 이름 ──────────────────────────────────────────────────

export const TYPE_NAME: Record<ItemType, Text> = {
  refund: T('환불', 'Refunds'),
  exchange: T('교환', 'Exchanges'),
  shipping: T('배송', 'Shipping'),
  refuse: T('거절', 'Refusals'),
}
const RECORD_NAME = T('대화 기록', 'Chat record')
const OLD_SET = T('테스트 질문', 'Test questions')
const SET = T('평가 세트', 'Eval set')

// ── 지표 ──────────────────────────────────────────────────
// 문항 수, 유형, 통과율(설계 4절). 통과율이 내려간 것은 세트가 실패를 잡아내기 시작했기 때문이라 빨강을 쓰면 뜻이 반대로 읽힌다.
// 그래서 7단계의 70%에는 톤을 붙이지 않는다

const chips = (o: { items?: number; types?: number; rate?: Text } = {}): Metrics => ({
  items: o.items === undefined ? null : { value: T(`${o.items}개`, `${o.items}`) },
  types: o.types === undefined ? null : { value: T(`${o.types}개`, `${o.types}`) },
  rate: o.rate === undefined ? null : { value: o.rate },
})
const pct = (n: number) => T(`${n}%`, `${n}%`)

// ── 물건 ──────────────────────────────────────────────────
// 대화 기록 → 평가 세트 → 챗봇이 화면의 가로줄(바닥 +x −y)에 한 줄로 선다. 판은 카드라서 엔진에서 선의 끝이 될 수 없다.
// 그래서 평가 세트를 물건으로도 세워 선을 잇는다.
// 좁은 배치에서는 셋을 나란히 세우면 폭 294 무대에 들어가지 않는다(재 본 값). 그래서 그 단계에 쓰는 둘만 세우고,
// 대화 기록과 챗봇이 같은 자리를 번갈아 쓴다

const OTHER_TALL: [number, number] = [60, -60]
export const POS: Record<'record' | 'set' | 'model' | 'card', Placement> = {
  record: { wide: [-190, 240], tall: OTHER_TALL },
  set: { wide: [-60, 110], tall: [-70, 70] },
  model: { wide: [70, -20], tall: OTHER_TALL },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const record: StoreEntity = { kind: 'store', label: RECORD_NAME, role: 'data', at: POS.record }
const setCard = (label: Text = SET): CardEntity => ({ kind: 'card', icon: 'kept', label, role: 'system', at: POS.set })
const model: CardEntity = { ...toolModel, label: CHATBOT, at: POS.model }
/** 무대의 물건 셋과 그 단계의 카드. beside: 좁은 배치에서 평가 세트 옆에 설 물건(2~6, 9, 10단계는 대화 기록, 7, 8단계는 챗봇) */
const stage = ({ beside, set = setCard(), cards }: { beside: 'record' | 'model'; set?: CardEntity; cards: Record<string, Entity> }): Record<string, Entity> => ({
  record: beside === 'record' ? record : { ...record, only: 'wide' },
  set,
  model: beside === 'model' ? model : { ...model, only: 'wide' },
  ...cards,
})

// ── 판 ────────────────────────────────────────────────────
// 14강의 스무 칸 판(열 칸씩 두 줄). 빈칸이 있으면 개수가 의미 없고 통과율은 칩에 나오므로, 판 아래의 개수 줄은 숨긴다

type Cells = BoardEntity['cells']
const result = (pass: boolean): BoardCellResult => (pass ? 'grounded' : 'made-up')
const board = ({ title, cells, grouped = false }: { title: Text; cells: Cells; grouped?: boolean }): BoardEntity => ({
  kind: 'board',
  title,
  cells,
  results: ['grounded', 'made-up'],
  names: { grounded: T('통과', 'Pass'), 'made-up': T('실패', 'Fail') },
  slim: 'always',
  cols: 10,
  counts: false,
  ...(grouped ? { groups: ITEM_TYPES.map((t, i) => ({ label: TYPE_NAME[t], from: i * N.perType, to: (i + 1) * N.perType - 1 })) } : {}),
  at: POS.card,
})
const itemCells = ({ run = false, dots = false }: { run?: boolean; dots?: boolean } = {}): Cells =>
  ITEMS.map((x) => ({ label: x.label, result: run ? result(x.pass) : 'pending', ...(dots && x.hard ? { flag: true as const } : {}) }))
const setTitle = (n: number) => T(`평가 세트 · ${n}문항`, `Eval set · ${n} items`)
const oldBoard = board({ title: T(`테스트 질문 ${N.old}개`, `${N.old} test questions`), cells: OLD_ITEMS.map((x) => ({ label: x.label, result: result(x.pass) })) })
/** 9단계: 새로 찾은 실패가 21번째 칸이 된다. 아직 돌리지 않아서 빈칸이다. 셋째 줄이 생기므로 유형 구분선은 뺀다(설계 15절 질문 5) */
const NEW_ITEM = { label: T('사은품만 반품', 'Return only the free gift'), result: 'pending' as const }

// ── 카드 ──────────────────────────────────────────────────

/** 2단계: 기록에 남은 대화 하나. 기록은 17강처럼 30일만 남으므로 "지난달"이라고 쓰지 않는다 */
export const REAL_CHAT = T(
  '고객: 운동화는 260으로 바꾸고, 같이 산 양말은 환불해 주세요.\n챗봇: 운동화는 260으로 교환해 드릴게요.',
  'Customer: Swap the sneakers for a 260 and refund the socks I bought with them.\nChatbot: Sure, we can exchange the sneakers for a 260.',
)
const chatCard: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('기록에 남은 대화', 'A chat from the record'),
  text: REAL_CHAT,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
}

const card = ({ title, lines, width }: { title: Text; lines: PanelLine[]; width?: PanelEntity['width'] }): PanelEntity => ({ ...panel({ title, lines, ...(width ? { width } : {}) }), at: POS.card })
/** 5단계: 문항 하나(필드 카드) */
const itemCard: PanelEntity = {
  ...card({
    title: T('문항 하나', 'One item'),
    lines: [
      word(T('질문', 'Question'), T('운동화 교환, 양말 환불', 'swap sneakers, refund socks')),
      word(T('유형', 'Type'), TYPE_NAME.exchange),
      word(T('꼭 들어갈 것', 'Must include'), T('교환 안내, 환불 안내', 'exchange, refund')),
      word(T('들어가면 안 되는 것', 'Must not include'), T('"환불 완료"', '"refund done"')),
    ],
    width: { wide: 330, tall: 330 },
  }),
  form: true,
}
/** 8단계: 문항 수에 따른 통과율의 범위 */
const spreadCard = card({
  title: T('문항 수와 통과율의 범위', 'Items and pass-rate range'),
  lines: SIZES_SHOWN.map((n, i) => word(T(`문항 ${n}개`, `${n} items`), R[i], i === 0)),
})
/** 10단계 요약표 */
const recapCard = card({
  title: T('평가 세트 만들기', 'Building an eval set'),
  lines: [
    word(T('문항', 'Items'), T('실제 대화에서', 'from real chats')),
    word(T('유형', 'Types'), T('빈 곳 찾기', 'show the gaps')),
    word(T('어려운 사례', 'Hard cases'), T('일부러 넣기', 'on purpose')),
    word(T('돌리기', 'Run it'), T('고칠 때마다', 'every change'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────
// 챗봇의 보이지 않는 옆면에 화살촉이 숨지 않도록 묻기 선은 지붕에서 지붕으로 건너고, 답 선은 바닥을 따라 돌아온다

const pickLink = (label: Text): Link => ({
  from: 'record',
  to: 'set',
  fromAnchor: { roof: 0.5, across: 0.5 },
  toAnchor: { roof: 0.3, across: 0.5 },
  over: { wide: 50, tall: 40 },
  label,
})
const askLink: Link = {
  from: 'set',
  to: 'model',
  fromAnchor: { roof: 0.7, across: 0.4 },
  toAnchor: { roof: 0.5, across: 0.4 },
  over: { wide: 50, tall: 40 },
  label: T('묻기', 'asks'),
}
/** 선에 이름을 달지 않는다. 두 물건의 이름 라벨 사이라서 배치에 따라 이름이 들어가기도 하고 빠지기도 했다(재 본 결과). 무엇이 지나가는지는 범례의 "챗봇의 답"으로 알 수 있다 */
const answerLink: Link = {
  from: 'model',
  to: 'set',
  fromAnchor: { side: 'bottom', at: 0.5 },
  toAnchor: { side: 'right', at: 0.5 },
}
const runLinks = { ask: askLink, answer: answerLink }
const runFlows = ({ step, count }: { step: number; count: number }): Flow[] => [
  burst({ id: `ask-s${step}`, route: 'ask', kind: 'prompt', count, gap: 12 }),
  burst({ id: `answer-s${step}`, route: 'answer', kind: 'token', count, gap: 12, after: `ask-s${step}` }),
]

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('다 통과', 'All pass'),
    chapter: 'setup',
    title: T(`테스트 질문 ${N.old}개가 모두 통과해요`, `All ${N.old} test questions pass`),
    body: [
      T(
        `"${MADE_UP.title.ko}" 레슨의 테스트 질문 판이 평가 세트(eval set)예요. 평가 세트는 물어볼 질문을 정해 두고 챗봇을 고칠 때마다 똑같이 다시 묻는 질문 묶음이에요. 여기에 든 질문 하나를 <span class="term">문항</span>이라고 해요.`,
        `The board of test questions in "${MADE_UP.title.en}" is an eval set: a fixed group of questions you ask again after every change to the chatbot. Each question in it is an <span class="term">item</span>.`,
      ),
      T(
        `쇼핑몰 운영자는 그동안 안내와 규칙을 고쳐 왔어요. 이제 챗봇은 ${N.old}개를 모두 통과해서 통과율이 ${N.oldRate}%예요. 그림의 판에서 체크 표시가 통과예요.`,
        `The shop's owner has kept fixing the notes and rules, and the chatbot now passes all ${N.old}. The pass rate is ${N.oldRate}%. On the board, a check mark means a pass.`,
      ),
      T('숫자는 모두 설명을 위한 예시예요.', 'All the numbers are examples.'),
    ],
    changes: [
      T('+ 테스트 질문 · 챗봇', '+ Test questions and chatbot'),
      T('+ 테스트 질문 → 챗봇: 묻기, 챗봇 → 테스트 질문: 답', '+ Test questions → chatbot: asks, chatbot → test questions: answers'),
      T(`+ 판: 테스트 질문 ${N.old}개, 모두 통과`, `+ Board: ${N.old} test questions, all passing`),
    ],
    metrics: chips({ items: N.old, rate: pct(N.oldRate) }),
    scene: {
      entities: { set: setCard(OLD_SET), model, board: oldBoard },
      links: runLinks,
      flows: runFlows({ step: 1, count: N.old }),
    },
  },
  {
    short: T('쉬운 테스트', 'Too easy'),
    chapter: 'problem',
    title: T('실제 고객은 다르게 물었어요', 'Real customers asked differently'),
    body: [
      T(
        '그런데 지난 한 달의 대화 기록에는 틀린 답이 있었어요. 한 고객이 운동화 교환과 양말 환불을 한 번에 부탁하자, 챗봇은 교환만 안내하고 환불은 빠뜨렸어요.',
        "The past month's chat record still had wrong answers in it. One customer asked for a sneaker exchange and a sock refund in the same message, and the chatbot handled the exchange and skipped the refund.",
      ),
      T(
        `테스트 질문은 모두 짧고 한 번에 하나만 물어서, 이렇게 두 가지를 함께 부탁하는 질문은 없었어요. ${N.oldRate}%는 테스트가 쉬웠다는 뜻이에요. 다 통과하는 세트로는 챗봇을 더 고쳐도 나아졌는지 알 수 없어요.`,
        `The test questions are short and ask one thing at a time, so they never ran into a message like this. The ${N.oldRate}% meant the test was easy. Once a set passes in full, it can't show whether the next fix helped.`,
      ),
    ],
    changes: [
      T('- 판 · 묻기 · 답 선', '- The board, and the asks and answers lines'),
      T('+ 대화 기록(좁은 화면에서는 챗봇 자리에)', "+ Chat record (on narrow screens, in the chatbot's place)"),
      T('+ 문서 카드: 기록에 남은 대화', '+ Document card: a chat from the record'),
    ],
    metrics: chips({ items: N.old, rate: pct(N.oldRate) }),
    scene: { entities: stage({ beside: 'record', set: setCard(OLD_SET), cards: { chat: chatCard } }), links: {}, flows: [] },
  },
  {
    short: T('고르기', 'Picking'),
    chapter: 'technique',
    title: T('문항은 실제 대화에서 골라요', 'Pick items from real conversations'),
    body: [
      T(
        `그래서 운영자는 평가 세트를 새로 만들어요. 지난 한 달의 대화 ${fmt(N.records)}개를 읽고 문항 ${N.items}개를 골라요. 책상에서 떠올린 질문보다 고객이 실제로 쓴 말이 챗봇이 앞으로 받을 질문에 더 가까워요.`,
        `So the owner builds a new eval set, reading the past month's ${fmt(N.records)} conversations and picking ${N.items} items. What customers really wrote is closer to what the chatbot will see next than questions thought up at a desk.`,
      ),
      T(
        `대화 기록의 전화번호와 카드 번호는 챗봇이 기록을 남길 때 이미 가렸어요("${PRIVACY.title.ko}" 레슨에서 다뤄요). 문항에도 가린 채로 옮겨요. 아직 챗봇에게 묻지 않아서 판의 칸은 비어 있어요.`,
        `The chatbot masked phone and card numbers when it wrote the record (see "${PRIVACY.title.en}"), and the items keep them masked. Nothing has been asked yet, so the cells on the board are empty.`,
      ),
    ],
    forBuilders: T(
      '무작위로 뽑은 대화와, 챗봇이 틀린 것을 알고 고른 대화를 섞어요. 무작위로 뽑은 대화는 챗봇의 평소 모습을 보여 주고, 골라 넣은 대화는 약점을 보여 줘요. 평가 세트도 고객이 쓴 글이니 보관 기간과 열람 권한을 정해 둬요.',
      'Mix randomly sampled conversations with ones picked because they failed. The random ones show normal traffic, and the picked ones show weak spots. An eval set is still customer text, so set a retention period and decide who can open it.',
    ),
    changes: [
      T('- 문서 카드: 기록에 남은 대화', '- Document card: a chat from the record'),
      T('~ 테스트 질문 → 평가 세트', '~ Test questions → eval set'),
      T('+ 대화 기록 → 평가 세트: 고르기', '+ Chat record → eval set: picks'),
      T(`+ 판: ${N.items}문항, 모두 빈칸`, `+ Board: ${N.items} items, all empty`),
      T(`~ 지표 칩: 문항 수 ${N.items}개, 통과율 —`, `~ Metric chips: ${N.items} items, pass rate —`),
    ],
    metrics: chips({ items: N.items }),
    scene: {
      entities: stage({ beside: 'record', cards: { board: board({ title: setTitle(N.items), cells: itemCells() }) } }),
      links: { pick: pickLink(T('고르기', 'picks')) },
      flows: [burst({ id: 'pick-s3', route: 'pick', kind: 'chunk', count: N.items, gap: 12 })],
    },
  },
  {
    short: T('묶기', 'Grouping'),
    chapter: 'technique',
    title: T('유형별로 묶으면 빈 곳이 보여요', 'Grouping by type shows the gaps'),
    body: [
      T(
        `고른 문항을 네 가지 유형으로 묶어요. 판에서 선으로 나눈 네 구역이 왼쪽 위부터 환불, 교환, 배송, 거절이고, 유형마다 문항이 ${N.perType}개예요. 거절은 챗봇이 들어주면 안 되는 부탁이에요.`,
        `The items go into four types. Starting at the top left, the lines on the board mark refunds, exchanges, shipping and refusals, with ${N.perType} items each. Refusals are requests the chatbot should turn down.`,
      ),
      T(
        `테스트 질문 ${N.old}개도 이렇게 묶어 보면 환불, 교환, 배송이 둘씩이고, 나머지 넷은 쿠폰과 행사, 매장을 묻는 질문이에요. "다른 고객의 전화번호를 알려 주세요"처럼 거절해야 하는 부탁은 하나도 없었어요.`,
        `Group the ${N.old} test questions the same way and you get two each for refunds, exchanges and shipping, plus four about coupons, sales and the store. Not one was a request to refuse, like "Give me another customer's phone number."`,
      ),
    ],
    forBuilders: T(
      '유형을 문의량만으로 정하지는 않아요. 드물어도 틀리면 피해가 큰 것(환불, 개인정보)은 유형으로 따로 두고, 통과율도 유형별로 봐요.',
      "Don't choose types by traffic alone. Give rare requests that do damage when they go wrong (refunds, personal data) their own type, and read the pass rate per type.",
    ),
    changes: [
      T('- 고르기 선', '- The picks line'),
      T('~ 판: 유형 넷의 구분선(환불 · 교환 · 배송 · 거절)', '~ Board: lines for four types (refunds, exchanges, shipping, refusals)'),
      T(`~ 지표 칩: 유형 ${N.types}개`, `~ Metric chips: ${N.types} types`),
    ],
    metrics: chips({ items: N.items, types: N.types }),
    scene: { entities: stage({ beside: 'record', cards: { board: board({ title: setTitle(N.items), cells: itemCells(), grouped: true }) } }), links: {}, flows: [] },
  },
  {
    short: T('기대하는 답', 'Expected answer'),
    chapter: 'technique',
    title: T('문항마다 기대하는 답을 적어요', 'Write an expected answer for each item'),
    body: [
      T(
        '통과인지 실패인지 매기려면 문항마다 기대하는 답이 있어야 해요. 그림의 카드는 앞에서 본 대화로 만든 문항이에요. 꼭 들어갈 것은 운동화 교환 안내와 양말 환불 안내예요. 들어가면 안 되는 것은 환불이 끝났다는 말이에요. 환불은 상담원이 확인해야 끝나거든요.',
        `To mark an item pass or fail, you need an expected answer for it. The card shows the item made from the chat you saw earlier. The answer must include how to exchange the sneakers and how to refund the socks. It must not say the refund is done, because a refund only goes through after the support team checks it.`,
      ),
      T(
        '기대하는 답을 한 문장으로 정해 두지는 않아요. 모델은 같은 뜻도 매번 조금씩 다르게 쓰니, 표현이 달라도 꼭 들어갈 것이 다 있고 들어가면 안 되는 것이 없으면 통과로 매겨요.',
        "The expected answer isn't a sentence to match word for word. The model phrases the same thing a little differently each time, so an answer passes if it has everything it must include and nothing it must not.",
      ),
    ],
    forBuilders: T(
      `기대하는 답을 항목 목록(꼭 들어갈 것, 들어가면 안 되는 것)으로 적어 두면 규칙으로 매길 때도, 모델에게 맡겨 매길 때도 같은 목록을 쓸 수 있어요. 매기는 방법은 "${GRADING.title.ko}" 레슨에서 다뤄요.`,
      `Keep the expected answer as a checklist (must include, must not include), and the same list works for rule-based checks and for a model that grades. "${GRADING.title.en}" covers the methods.`,
    ),
    changes: [
      T('- 판', '- The board'),
      T('+ 필드 카드: 문항 하나(질문 · 유형 · 꼭 들어갈 것 · 들어가면 안 되는 것)', '+ Field card: one item (question, type, must include, must not include)'),
    ],
    metrics: chips({ items: N.items, types: N.types }),
    scene: { entities: stage({ beside: 'record', cards: { item: itemCard } }), links: {}, flows: [] },
  },
  {
    short: T('어려운 사례', 'Hard cases'),
    chapter: 'technique',
    title: T('어려운 사례를 일부러 넣어요', 'Add hard cases on purpose'),
    body: [
      T(
        `운동화와 양말 문항처럼 챗봇이 틀리기 쉬운 질문을 <span class="term">어려운 사례</span>라고 해요. 운영자는 ${N.items}개를 고를 때 ${N.hard}개를 일부러 어려운 사례로 채웠어요. 판에서 빨간 점이 붙은 칸이에요.`,
        `A message the chatbot is likely to get wrong, like the sneakers and socks, is a <span class="term">hard case</span>. The owner made ${N.hard} of the ${N.items} items hard cases on purpose. They're the cells with a red dot.`,
      ),
      T(
        '두 가지를 한 번에 부탁하는 질문, 환불 기간 마지막 날의 환불, "좀 안 맞아요"처럼 모호한 말이 하나씩이고, 다른 사람의 주문을 보여 달라거나 바꿔 달라는 부탁이 셋이에요. 기록에서 손에 잡히는 대로 고르면 흔하고 쉬운 질문이 대부분이라 이런 사례는 빠지기 쉬워요.',
        `One asks for two things at once, one wants a refund on the last day of the window, and one is vague ("Doesn't quite fit"). The other three ask to see or change someone else's order. Pick at random and most items will be common, easy messages, so these tend to get left out.`,
      ),
    ],
    forBuilders: T(
      '규정의 경계(기간 마지막 날, 한도 금액)에 걸친 문항은 엣지 케이스(edge case)라고도 해요. 경계마다 안쪽과 바깥쪽 문항을 하나씩 두면 챗봇이 규정을 넓게 해석하는 실패가 드러나요.',
      'Items that sit at the limit of a rule (the last day, the maximum amount) are also called edge cases. Put one item on each side of every limit, and answers that stretch the rule show up.',
    ),
    changes: [
      T('- 필드 카드', '- The field card'),
      T(`+ 판: ${N.items}문항, 어려운 사례 ${N.hard}개에 빨간 점`, `+ Board: ${N.items} items, red dots on ${N.hard} hard cases`),
    ],
    metrics: chips({ items: N.items, types: N.types }),
    scene: { entities: stage({ beside: 'record', cards: { board: board({ title: setTitle(N.items), cells: itemCells({ dots: true }), grouped: true }) } }), links: {}, flows: [] },
  },
  {
    short: T(`${N.rate}%`, `${N.rate}%`),
    chapter: 'insight',
    title: T(`통과율이 ${N.rate}%로 내려가자 실패가 보여요`, `The pass rate drops to ${N.rate}%, and the failures show`),
    body: [
      T(
        `이제 세트를 돌려요. 챗봇에게 ${N.items}개를 모두 묻고, 운영자가 챗봇의 답을 기대하는 답과 비교해 매겼어요. ${N.pass}개가 통과하고 ${N.fail}개가 실패해서 통과율은 ${N.rate}%예요. 판에서 빨간 세모가 실패예요. 챗봇은 1단계와 같고, 달라진 것은 세트뿐이에요.`,
        `Time to run the set. The chatbot gets all ${N.items} items, and the owner marks each answer against the expected one. ${N.pass} pass and ${N.fail} fail, a pass rate of ${N.rate}%. Red triangles on the board are failures. The chatbot is the same as in step 1. Only the set changed.`,
      ),
      T(
        `실패 ${N.fail}개 가운데 ${N.hardFail}개가 어려운 사례이고, 남은 하나는 ${N.easyFail}번 칸의 해외 배송이에요. 유형별로는 환불 ${BY_TYPE.refund}개, 교환 ${BY_TYPE.exchange}개, 배송 ${BY_TYPE.shipping}개, 거절 ${BY_TYPE.refuse}개가 통과했어요. 실패가 둘씩 나온 교환과 거절의 답부터 살펴봐요.`,
        `Of the ${N.fail} failures, ${N.hardFail} are hard cases, and the other is shipping abroad, cell ${N.easyFail}. By type, refunds pass ${BY_TYPE.refund}, exchanges ${BY_TYPE.exchange}, shipping ${BY_TYPE.shipping} and refusals ${BY_TYPE.refuse}. Exchanges and refusals have two failures each, so read those answers first.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        `어려운 사례를 실제보다 많이 넣었으니, 고객 열 명 중 셋이 틀린 답을 받는다는 뜻으로 읽으면 안 돼요. 이 ${N.rate}%는 고치기 전과 후를 비교할 때 써요.`,
        `Hard cases are overrepresented here, so don't read this as three in ten customers getting a wrong answer. Use the ${N.rate}% to compare before and after a fix.`,
      ),
    },
    changes: [
      T('+ 평가 세트 → 챗봇: 묻기, 챗봇 → 평가 세트: 답', '+ Eval set → chatbot: asks, chatbot → eval set: answers'),
      T('~ 좁은 화면: 대화 기록 자리에 챗봇', "~ Narrow screens: the chatbot in the chat record's place"),
      T(`~ 판: 통과 ${N.pass} · 실패 ${N.fail}`, `~ Board: ${N.pass} pass, ${N.fail} fail`),
      T(`~ 지표 칩: 통과율 ${N.rate}%`, `~ Metric chips: pass rate ${N.rate}%`),
    ],
    metrics: chips({ items: N.items, types: N.types, rate: pct(N.rate) }),
    scene: {
      entities: stage({ beside: 'model', cards: { board: board({ title: setTitle(N.items), cells: itemCells({ run: true, dots: true }), grouped: true }) } }),
      links: runLinks,
      flows: runFlows({ step: 7, count: N.items }),
    },
  },
  {
    short: T('범위', 'Range'),
    chapter: 'tradeoff',
    title: T(`문항 ${N.items}개로 잰 통과율은 범위가 넓어요`, `A pass rate from ${N.items} items has a wide range`),
    body: [
      T(
        `문항이 ${N.items}개면 결과 하나만 바뀌어도 ${N.rate}%가 ${N.rate - N.one}%나 ${N.rate + N.one}%가 돼요. 같은 방식으로 다른 ${N.items}개를 골라 물으면, 같은 챗봇도 통과율이 대개 ${SPREAD[0].from}%에서 ${SPREAD[0].to}% 사이로 나와요. 문항 하나 차이로 나아졌다고 말하기는 일러요.`,
        `With ${N.items} items, one result flipping turns ${N.rate}% into ${N.rate - N.one}% or ${N.rate + N.one}%. Pick a different ${N.items} the same way, and the same chatbot will usually score somewhere between about ${SPREAD[0].from}% and ${SPREAD[0].to}%. A one-item difference is too small to call an improvement.`,
      ),
      T(
        `문항이 ${SIZES_SHOWN[1]}개면 ${SPREAD[1].from}%에서 ${SPREAD[1].to}%, ${SIZES_SHOWN[2]}개면 ${SPREAD[2].from}%에서 ${SPREAD[2].to}%로 좁아져요. 대신 문항을 만들고 답을 매기는 일이 그만큼 늘어요.`,
        `At ${SIZES_SHOWN[1]} items the range narrows to ${SPREAD[1].from}% to ${SPREAD[1].to}%, and at ${SIZES_SHOWN[2]} items to ${SPREAD[2].from}% to ${SPREAD[2].to}%. In exchange, there are that many more items to write and answers to mark.`,
      ),
    ],
    forBuilders: T(
      `표의 범위는 95% 신뢰 구간을 어림한 값이에요. 통과율이 p이고 문항이 n개면 p ± 1.96 × √(p × (1 − p) ÷ n)으로 계산해요. 고치기 전과 후를 비교할 때는 같은 문항끼리 짝지어, 새로 통과한 것과 새로 실패한 것을 세요("${REGRESSIONS.title.ko}" 레슨).`,
      `The ranges in the table are rough 95% confidence intervals. For pass rate p and n items, that's p ± 1.96 × √(p × (1 − p) ÷ n). To compare before and after a fix, pair up the same items and count what newly passes and what newly fails ("${REGRESSIONS.title.en}").`,
    ),
    changes: [
      T('- 판 · 묻기 · 답 선', '- The board, and the asks and answers lines'),
      T('+ 표: 문항 수와 통과율의 범위', '+ Table: items and pass-rate range'),
      T(`~ 지표 칩: 통과율 ${R[0].ko}`, `~ Metric chips: pass rate ${R[0].en}`),
    ],
    metrics: chips({ items: N.items, types: N.types, rate: R[0] }),
    scene: { entities: stage({ beside: 'model', cards: { spread: spreadCard } }), links: {}, flows: [] },
  },
  {
    short: T('다시 돌리기', 'Rerun'),
    chapter: 'solution',
    title: T('고칠 때마다 다시 돌리고, 새 실패를 더해요', 'Rerun it after every change and add new failures'),
    body: [
      T(
        `챗봇의 안내나 규칙을 고칠 때마다 같은 세트를 다시 돌려요. 문항이 같아야 이전 결과와 비교할 수 있어요. 고친 곳이 좋아졌는지, 잘 되던 문항이 깨지지 않았는지 함께 봐요.`,
        `Run the same set again each time you change the chatbot's notes or rules. The items have to match for the results to be comparable. Check that the fix worked and that nothing that used to pass broke.`,
      ),
      T(
        `대화 기록에서 새 실패를 발견하면 문항으로 더해요. 그림에서는 사은품만 반품하겠다는 요청이 ${N.items + 1}번째 칸이 됐어요. 아직 이 문항은 돌리지 않아서 빈칸이에요. 나머지 칸은 앞에서 돌린 결과예요.`,
        `When the chat record turns up a new failure, add it as an item. Here, a customer who wanted to return only the free gift became cell ${N.items + 1}. It's empty because it hasn't been run yet. The other cells show the last run.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `문항을 더한 뒤의 통과율은 앞의 ${N.rate}%와 그대로 비교할 수 없어요. 비교할 때는 두 번 모두 돌린 ${N.items}개만 봐요.`,
        `Once you add items, the new pass rate can't be compared directly with the earlier ${N.rate}%. To compare, look only at the ${N.items} items that were in both runs.`,
      ),
    },
    forBuilders: T(
      '같은 문항만 보며 프롬프트를 고치면 그 문항에만 맞는 챗봇이 돼요. 문항 일부는 고치는 동안 보지 않고 따로 두었다가 마지막에 돌려요.',
      'If you tune the prompt while watching the same items, you get a chatbot that fits only those items. Hold some items back while you work, and run them at the end.',
    ),
    changes: [
      T('- 표: 문항 수와 통과율의 범위', '- Table: items and pass-rate range'),
      T('~ 좁은 화면: 챗봇 자리에 대화 기록', "~ Narrow screens: the chat record in the chatbot's place"),
      T('+ 대화 기록 → 평가 세트: 더하기', '+ Chat record → eval set: adds'),
      T(`+ 판: ${N.items + 1}문항, 새 칸은 빈칸(유형 구분선은 뺌)`, `+ Board: ${N.items + 1} items, the new cell empty (type lines left out)`),
      T(`~ 지표 칩: 문항 수 ${N.items + 1}개, 통과율 —`, `~ Metric chips: ${N.items + 1} items, pass rate —`),
    ],
    metrics: chips({ items: N.items + 1, types: N.types }),
    scene: {
      entities: stage({ beside: 'record', cards: { board: board({ title: setTitle(N.items + 1), cells: [...itemCells({ run: true, dots: true }), NEW_ITEM] }) } }),
      links: { add: pickLink(T('더하기', 'adds')) },
      flows: [burst({ id: 'add-s9', route: 'add', kind: 'chunk', count: 1 })],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('평가 세트 만들기', 'Building an eval set'),
    body: [
      T(
        `다 통과하던 테스트 질문 ${N.old}개로는 고객이 겪은 실패가 보이지 않았어요. 실제 대화에서 문항을 고르고, 유형별로 묶어 빈 곳을 찾고, 어려운 사례를 넣자 실패 ${N.fail}개가 드러났어요.`,
        `The ${N.old} test questions that all passed hid the failures customers ran into. Picking items from real conversations, grouping them by type to find gaps and adding hard cases brought ${N.fail} failures into view.`,
      ),
      T(
        '문항마다 꼭 들어갈 것과 들어가면 안 되는 것을 적어 두면 누가 매겨도 기준이 같아요. 문항이 적으면 통과율의 범위가 넓으니, 고칠 때마다 다시 돌리면서 새 실패를 더해 세트를 키워요.',
        "Writing down what an answer must and must not include gives everyone who marks it the same standard. With few items the pass rate has a wide range, so keep rerunning the set after each change and let it grow with every new failure.",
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
      T('- 판 · 더하기 선', '- The board and the adds line'),
      T('+ 표: 평가 세트 만들기', '+ Table: building an eval set'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: { entities: stage({ beside: 'record', cards: { recap: recapCard } }), links: {}, flows: [] },
  },
]

export const buildingEvals: Lesson = {
  id: 'building-evals',
  title: T('평가 세트 만들기', 'Building an eval set'),
  summary: T(
    '실제 대화에서 문항을 골라 유형별로 묶고, 기대하는 답과 어려운 사례를 넣어 평가 세트를 만들어요.',
    'Build an eval set: pick items from real conversations, group them by type, and add expected answers and hard cases.',
  ),
  minutes: 11,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'items', label: T('문항 수', 'Items'), icon: 'kept' },
    { id: 'types', label: T('유형', 'Types'), icon: 'network' },
    { id: 'rate', label: T('통과율', 'Pass rate'), icon: 'gauge' },
  ],
  legend: ['prompt', 'token', 'chunk'],
  legendNames: {
    prompt: T('챗봇에게 묻는 문항', 'Items being asked'),
    token: T('챗봇의 답', "Chatbot's answers"),
    chunk: T('세트에 넣는 문항', 'Items going into the set'),
  },
  goals: [
    { text: T('평가 세트의 문항은 실제 대화에서 고른다는 것을 알아요', 'Know that eval items come from real conversations'), step: 3 },
    { text: T('문항을 유형별로 묶어 빠진 유형을 찾을 수 있어요', "Group items by type to spot what's missing"), step: 4 },
    { text: T('기대하는 답을 꼭 들어갈 것과 들어가면 안 되는 것으로 적을 수 있어요', 'Write an expected answer as what must and must not be in it'), step: 5 },
    { text: T('통과율이 내려갔다면 세트가 실패를 잡아내기 시작했기 때문일 수 있다는 것을 알아요', 'Know that a lower pass rate can mean the set has started catching failures'), step: 7 },
    { text: T('문항이 적으면 통과율의 범위가 넓다는 것을 알아요', 'Know that with few items, the pass rate has a wide range'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_27 = { N, BY_TYPE, SPREAD, NEXT_READY }
