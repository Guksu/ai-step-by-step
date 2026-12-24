// 33강: 모델 고르기(개발자 과정, 운영 모듈의 넷째). 설계는 docs/lessons/33-choosing-models.md, 글은 docs/writing.md 7.35절.
// 모든 질문을 큰 모델이 답한다 → 열에 일곱은 쉽다 → 모두 작은 모델로 바꾸면 싸지만 다섯을 더 틀린다 → 틀린 것은 모호한 부탁과 주문을 다루는 질문 →
// 라우터를 둔다 → 나누는 기준 → 쉬워 보이는데 틀린 하나 → 주문을 바꿔 달라는 부탁은 늘 큰 모델로 → 질문이 적으면 나누는 수고가 더 크다.
// 숫자는 예시이고 lib/choosing.ts에서 계산한다. 그림은 고객 → 라우터 → 모델 둘이고, 모델은 층을 쌓은 스택의 높이로 크기를 나타낸다
import type { BarsEntity, BoardCellResult, BoardEntity, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StackEntity, Text } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, s1, T } from '../lib'
import {
  BIG_COST, BIG_RESULTS, bigShare, brokeAgainstBig, CHATS, EXACT_BIG_COST, FAILS_ONLY_SMALL, monthOf, PRICE_CUT, resultsOf, RISKY_ITEM,
  ROUTER_COST, ROUTER_SECONDS, ROUTER_TOKENS, saving, SCORES, SMALL_COST, SMALL_RESULTS, START, THRESHOLDS, VOLUMES,
} from '../lib/choosing'
import { ITEMS, RECORD_COUNT } from '../lib/evals'
import { MODELS } from '../lib/layers'
import { QUESTIONS } from '../lib/napkin'
import { rateOf } from '../lib/regressions'
import { burst, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'choosing-models', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const CACHE = lessonMeta('prompt-cache')!
const EVALS = lessonMeta('building-evals')!
const LAYERS = lessonMeta('stacking-layers')!
const LIMITS = lessonMeta('limits-retries-observability')!

// ── 수 ────────────────────────────────────────────────────

const EASY = CHATS[0] + CHATS[1]
const SPLIT = monthOf({ from: START })
const RULED = monthOf({ from: START, rule: true })
/** 8단계의 규칙으로 큰 모델로 옮겨 가는 대화의 수 */
const MOVED = ((RULED.share - SPLIT.share) * RECORD_COUNT) / 100
const RATE = { big: rateOf(BIG_RESULTS), small: rateOf(SMALL_RESULTS), split: rateOf(resultsOf({ from: START })), ruled: rateOf(resultsOf({ from: START, rule: true })) }
const LOOSE = monthOf({ from: THRESHOLDS[0] })
const STRICT = monthOf({ from: THRESHOLDS[THRESHOLDS.length - 1] })
const SPEED_RATIO = MODELS.small.speed / MODELS.big.speed
const passes = (r: boolean[]) => r.filter(Boolean).length

const usd = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const pct = (n: number) => T(`${n}%`, `${n}%`)

// ── 이름 ──────────────────────────────────────────────────

const SMALL = T('작은 모델', 'Small model')
const BIG = T('큰 모델', 'Big model')
const ROUTER = T('라우터', 'Router')
const THRESHOLD = T('큰 모델로 보내는 점수', 'Goes to the big model')
const from = (n: number) => T(n === 5 ? '5점만' : `${n}점부터`, n === 5 ? '5 only' : `${n} and up`)

// ── 지표 ──────────────────────────────────────────────────

/** 큰 모델 비율, 월 비용, 통과율. 나쁨 톤은 3·4단계(모두 작은 모델)의 통과율에만 쓴다 */
const chips = (o: { share?: number; cost?: number; rate?: number; bad?: true } = {}): Metrics =>
  metricsOf({
    values: {
      share: o.share === undefined ? undefined : pct(o.share),
      cost: o.cost === undefined ? undefined : usd(o.cost),
      rate: o.rate === undefined ? undefined : pct(o.rate),
    },
    bad: o.bad ? ['rate'] : [],
  })
const ALL_BIG = chips({ share: 100, cost: BIG_COST, rate: RATE.big })
const ALL_SMALL = chips({ share: 0, cost: SMALL_COST, rate: RATE.small, bad: true })

// ── 그림 요소 ─────────────────────────────────────────────
// 고객 → 라우터 → 모델 둘. 라우터가 앞에 서고 두 모델은 뒤쪽 양옆으로 갈라진다.
// 좁은 배치에는 넷이 다 들어가지 않아서 4단계까지는 고객이,
// 5단계부터는 라우터가 같은 자리에 선다

const FRONT_TALL: [number, number] = [180, 170]
export const POS: Record<'phone' | 'router' | 'small' | 'big' | 'card', Placement> = {
  phone: { wide: [-120, 300], tall: FRONT_TALL },
  router: { wide: [60, 220], tall: FRONT_TALL },
  small: { wide: [80, -20], tall: [-90, 30] },
  big: { wide: [300, 160], tall: [30, -80] },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const perDay = [{ text: T(`하루 질문 ×${fmt(QUESTIONS)}`, `×${fmt(QUESTIONS)} a day`), mono: true as const, place: 'under' as const }]
const phone: DeviceEntity = { ...shopPhone, at: POS.phone, badges: perDay }
const router: CardEntity = { kind: 'card', icon: 'signpost', label: ROUTER, role: 'system', at: POS.router }
/** 모델은 층을 쌓은 스택으로 그리고 높이로 크기를 나타낸다("층을 쌓으면" 레슨). 이름이 스택 위에 붙어서 좁은 배치에서도 앞에 선 라우터와 겹치지 않는다 */
const tower = ({ label, layers, at }: { label: Text; layers: number; at: Placement }): StackEntity => ({ kind: 'stack', label, layers, at })
const small = tower({ label: SMALL, layers: 3, at: POS.small })
const big = tower({ label: BIG, layers: 9, at: POS.big })

/** 작은 모델은 본문에 처음 나오는 3단계부터, 라우터는 5단계부터 그린다 */
const stage = ({ withSmall = true, withRouter = false, cards }: { withSmall?: boolean; withRouter?: boolean; cards: Record<string, Entity> }): Record<string, Entity> => ({
  phone: withRouter ? { ...phone, only: 'wide' } : phone,
  ...(withRouter ? { router } : {}),
  ...(withSmall ? { small } : {}),
  big,
  ...cards,
})

// ── 판 ────────────────────────────────────────────────────

const result = (pass: boolean): BoardCellResult => (pass ? 'grounded' : 'made-up')
/** 평가 세트 20문항. 큰 모델만 쓸 때와 결과가 다른 칸에 굵은 테두리와 앞 결과가 붙는다 */
const board = ({ title, results }: { title: Text; results: boolean[] }): BoardEntity => ({
  kind: 'board',
  title: T(`${title.ko} · 통과 ${passes(results)}개`, `${title.en}: ${passes(results)} pass`),
  results: ['grounded', 'made-up'],
  names: { grounded: T('통과', 'Pass'), 'made-up': T('실패', 'Fail') },
  slim: 'always',
  cols: 10,
  counts: false,
  cells: results.map((p, i) => ({ label: ITEMS[i].label, result: result(p), was: result(BIG_RESULTS[i]) })),
  at: POS.card,
})

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })

const nowCard = card({
  title: T('지금 챗봇', 'The chatbot now'),
  lines: [
    word(T('쓰는 모델', 'Model'), T('큰 모델 하나', 'one big model')),
    word(T('한 달 비용', 'Monthly cost'), usd(BIG_COST)),
    word(T('평가 세트', 'Eval set'), T(`${ITEMS.length}개 중 ${passes(BIG_RESULTS)}개 통과`, `${passes(BIG_RESULTS)} of ${ITEMS.length} pass`), true),
  ],
})
const chatBars: BarsEntity = {
  kind: 'bars',
  title: T(`대화 ${fmt(RECORD_COUNT)}개의 난이도`, `Difficulty of ${fmt(RECORD_COUNT)} chats`),
  items: CHATS.map((c, i) => ({ label: T(`${i + 1}점`, `${i + 1}`), p: c / RECORD_COUNT, text: T(`${c}개`, `${c}`) })),
  at: POS.card,
}
const itemsText = (ns: number[]) => T(`${ns.join(' · ')}번`, ns.join(', '))
const missedCard = card({
  title: T('작은 모델만 틀린 문항', 'Missed only by the small one'),
  lines: [
    word(T('모호한 부탁', 'Vague request'), itemsText([10])),
    word(T('받는 곳 바꾸기', 'Address change'), itemsText([RISKY_ITEM])),
    word(T('다른 사람의 주문', "Others' orders"), T('18 ~ 20번', '18 to 20'), true),
  ],
})
const costCard = card({
  title: T('나눠 보낼 때 한 달 비용', 'Monthly cost when split'),
  lines: [
    word(T(`큰 모델 ${SPLIT.share}%`, `Big model, ${SPLIT.share}%`), usd(SPLIT.big)),
    op('+', T(`작은 모델 ${100 - SPLIT.share}%`, `Small model, ${100 - SPLIT.share}%`), usd(SPLIT.small)),
    op('+', T('라우팅', 'Routing'), usd(ROUTER_COST)),
    op('=', T('합', 'Total'), usd(SPLIT.cost), true),
  ],
})
const DONE = T('네, 회사 주소로 바꿨어요.', "Done, it's now going to your office.")
const riskyDoc: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T(`${RISKY_ITEM}번의 답 · 작은 모델`, `Item ${RISKY_ITEM}, small model`),
  text: T(`고객(보내기 전인 주문 둘): 받는 곳을 회사로 바꿔 주세요.\n챗봇: ${DONE.ko}`, `Customer (two orders not shipped yet): Please send it to my office instead.\nChatbot: ${DONE.en}`),
  marks: [{ text: DONE, tone: 'bad' }],
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
}
const savingBars: BarsEntity = {
  kind: 'bars',
  title: T('나눠서 한 달에 아끼는 비용', 'Saved a month by routing'),
  items: VOLUMES.map((v) => ({ label: T(`하루 ${fmt(v)}개`, `${fmt(v)} a day`), p: saving(v) / saving(QUESTIONS), text: usd(saving(v)) })),
  at: POS.card,
}
const recapCard = card({
  title: T('모델 고르기', 'Choosing a model'),
  lines: [
    word(T('쉬운 질문', 'Easy questions'), SMALL),
    word(T('어려운 질문', 'Hard questions'), BIG),
    word(T('되돌리기 어려운 일', 'Costly mistakes'), BIG),
    word(T('정하는 근거', 'Decide by'), T('평가 세트', 'the eval set'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────

type SceneRun = Pick<Scene, 'links' | 'flows'>
type ModelId = 'small' | 'big'
/** 좁은 배치에서는 라우터의 왼쪽 면에서 작은 모델로, 오른쪽 뒤 면에서 큰 모델로 선을 잇는다. 자동에 맡기면 두 선이 라우터 뒤에서 엇갈려 어느 선이 어느 모델로 가는지 거꾸로 읽힌다 */
export const ENDS: Record<ModelId, Pick<Link, 'fromAnchor' | 'toAnchor'>> = {
  small: { fromAnchor: { wide: 'auto', tall: { side: 'left', at: 0.5 } }, toAnchor: { wide: 'auto', tall: { side: 'bottom', at: 0.5 } } },
  big: { fromAnchor: { wide: 'auto', tall: { side: 'top', at: 0.5 } }, toAnchor: { wide: 'auto', tall: { side: 'right', at: 0.5 } } },
}
const toModel = ({ source, id, label }: { source: 'phone' | 'router'; id: ModelId; label?: Text }): Link => ({ from: source, to: id, ...ENDS[id], ...(label ? { label } : {}) })
const questions = T('질문', 'questions')
/** 점 하나가 질문의 5% */
const DOTS = 20
const dots = (share: number) => Math.round((share / 100) * DOTS)
const send = ({ key, id, count, after }: { key: string; id: ModelId; count: number; after?: string }): Flow =>
  burst({ id: `${key}-${id}`, route: id, kind: 'prompt', count, gap: 8, ...(after ? { after } : {}) })
const direct = (id: ModelId): SceneRun => ({ links: { [id]: toModel({ source: 'phone', id, label: questions }) }, flows: [send({ key: 'all', id, count: DOTS })] })
/** 라우터를 거친다. share: 큰 모델 비율(%) */
const routed = (share: number): SceneRun => {
  const key = `split-${share}`
  return {
    links: { ask: { from: 'phone', to: 'router', label: questions }, small: toModel({ source: 'router', id: 'small' }), big: toModel({ source: 'router', id: 'big' }) },
    flows: [
      burst({ id: `ask-${share}`, route: 'ask', kind: 'prompt', count: DOTS, gap: 8 }),
      send({ key, id: 'small', count: DOTS - dots(share), after: `ask-${share}` }),
      send({ key, id: 'big', count: dots(share), after: `ask-${share}` }),
    ],
  }
}

// ── 6단계 직접 해 보기 ───────────────────────────────────────

export const thresholdView = (value: ControlValue) => {
  const n = THRESHOLDS.find((t) => t === value) ?? START
  const m = monthOf({ from: n })
  const results = resultsOf({ from: n })
  const broke = brokeAgainstBig(results)
  const scene: Scene = {
    entities: stage({ withRouter: true, cards: { board: board({ title: T(`큰 모델: ${from(n).ko}`, `Cutoff at ${n}`), results }) } }),
    ...routed(m.share),
  }
  const announce = T(
    `큰 모델 비율 ${m.share}%, 한 달 ${fmt(m.cost)}달러, 통과율 ${rateOf(results)}%. 큰 모델만 쓸 때보다 더 틀린 문항 ${broke.length}개.`,
    `Big model share ${m.share}%, $${fmt(m.cost)} a month, pass rate ${rateOf(results)}%. Items missed that the big model alone gets right: ${broke.length}.`,
  )
  return { scene, metrics: chips({ share: m.share, cost: m.cost, rate: rateOf(results) }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('큰 모델 하나', 'One big model'),
    chapter: 'problem',
    title: T('쉬운 질문도 큰 모델이 답하고 있어요', 'The big model answers even the easy questions'),
    body: [
      T(
        `쇼핑몰 챗봇은 하루 ${fmt(QUESTIONS)}개의 질문을 모두 큰 모델에게 보내요. 큰 모델은 어려운 질문을 더 잘 맞히는 대신, 느리고 요금이 비싼 모델이에요. "환불은 며칠 안에 해야 해요?"처럼 안내에 답이 그대로 있는 질문도 여기로 가요.`,
        `The shop's chatbot sends all ${fmt(QUESTIONS)} questions a day to a big model. A big model does better on hard questions, but it's slower and costs more per token. Even "How many days do I have to return this?" goes there, though the answer is right in the shop notes.`,
      ),
      T(
        `한 달 비용은 "${CACHE.title.ko}" 레슨에서 줄인 읽는 비용에 쓰는 비용을 더해 ${fmt(EXACT_BIG_COST)}달러예요. 계산하기 쉽게 ${fmt(BIG_COST)}달러로 둘게요. 챗봇에게 물어볼 문항 ${ITEMS.length}개를 정해 둔 평가 세트에서는 ${passes(BIG_RESULTS)}개를 통과해서 통과율이 ${RATE.big}%예요. 숫자와 요금은 모두 예시예요.`,
        `After the savings in "${CACHE.title.en}," reading and writing together cost $${fmt(EXACT_BIG_COST)} a month. To keep the math easy, call it $${fmt(BIG_COST)}. On its eval set of ${ITEMS.length} items to ask the chatbot, it passes ${passes(BIG_RESULTS)}, a pass rate of ${RATE.big}%. All the numbers and prices are examples.`,
      ),
    ],
    changes: [
      T(`+ 고객(배지: 하루 질문 ×${fmt(QUESTIONS)}) · 큰 모델`, `+ Customer (badge: ×${fmt(QUESTIONS)} a day) and big model`),
      T('+ 고객 → 큰 모델: 질문', '+ Customer → big model: questions'),
      T('+ 표: 지금 챗봇', '+ Table: the chatbot now'),
    ],
    metrics: ALL_BIG,
    scene: { entities: stage({ withSmall: false, cards: { now: nowCard } }), ...direct('big') },
  },
  {
    short: T('질문 난이도', 'How hard they are'),
    chapter: 'setup',
    title: T('질문 열에 일곱은 쉬워요', 'Seven in ten questions are easy'),
    body: [
      T(
        `운영자는 지난달 대화 ${fmt(RECORD_COUNT)}개를 읽으며 질문마다 난이도를 1점에서 5점까지 매겼어요. 안내에서 한 줄만 찾으면 되는 질문은 1점, 여러 규칙을 함께 따져야 하는 질문은 5점이에요.`,
        `The shop owner read ${fmt(RECORD_COUNT)} chats from last month and rated how hard each question was, from 1 to 5. A question that needs one line from the shop notes gets a 1. One where several rules have to be weighed together gets a 5.`,
      ),
      T(
        `1점과 2점이 ${fmt(EASY)}개였어요. 환불 기간, 배송 기간처럼 늘 같은 답이 나가는 질문이 대부분이에요. 이런 질문에도 큰 모델이 필요한지 확인해 볼 만해요.`,
        `${fmt(EASY)} of them got a 1 or a 2. Most were questions with the same answer every time, such as how long returns are open or how long delivery takes. It's worth checking whether those need the big model at all.`,
      ),
    ],
    changes: [
      T('- 표: 지금 챗봇', '- Table: the chatbot now'),
      T(`+ 막대: 대화 ${fmt(RECORD_COUNT)}개의 난이도`, `+ Bars: difficulty of ${fmt(RECORD_COUNT)} chats`),
    ],
    metrics: ALL_BIG,
    scene: { entities: stage({ withSmall: false, cards: { chats: chatBars } }), ...direct('big') },
  },
  {
    short: T('모두 작은 모델로', 'All to the small one'),
    chapter: 'problem',
    title: T('모두 작은 모델로 바꾸면 다섯을 더 틀려요', 'Switching everything to a small model misses five more'),
    body: [
      T(
        `먼저 모든 질문을 작은 모델로 보내 봐요. 이 예시에서 작은 모델은 요금이 큰 모델의 ${PRICE_CUT}분의 1이고, 쓰는 속도는 ${SPEED_RATIO}배예요. 한 달 비용이 ${fmt(BIG_COST)}달러에서 ${fmt(SMALL_COST)}달러로 줄어요.`,
        `First, try sending every question to a small model. In this example its price is one fifth of the big model's, and it writes ${SPEED_RATIO} times as fast. The monthly cost drops from $${fmt(BIG_COST)} to $${fmt(SMALL_COST)}.`,
      ),
      T(
        `하지만 같은 평가 세트를 돌리면 통과율이 ${RATE.big}%에서 ${RATE.small}%로 내려가요. 판에서 테두리가 굵은 칸이 큰 모델은 통과했지만 작은 모델은 실패한 문항이에요. 모두 ${FAILS_ONLY_SMALL.length}개예요.`,
        `But run the same eval set, and the pass rate falls from ${RATE.big}% to ${RATE.small}%. On the board, the cells with a thick border are the items the big model passed and the small model failed. There are ${FAILS_ONLY_SMALL.length} of them.`,
      ),
    ],
    forBuilders: T(
      `요금과 속도의 차이는 회사와 모델마다 달라요. 같은 회사의 큰 모델과 작은 모델 사이에서도 몇 배에서 수십 배까지 벌어져요. 왜 작은 모델이 여러 단계를 잇는 질문에 약한지는 "${LAYERS.title.ko}" 레슨에서 다뤘어요.`,
      `The gap in price and speed depends on the company and the model. Even within one company, big and small models can differ in price by a few times to tens of times. "${LAYERS.title.en}" covers why small models struggle with questions that take several steps.`,
    ),
    changes: [
      T('+ 작은 모델', '+ Small model'),
      T('- 고객 → 큰 모델: 질문', '- Customer → big model: questions'),
      T('+ 고객 → 작은 모델: 질문', '+ Customer → small model: questions'),
      T('- 막대: 대화의 난이도', '- Bars: difficulty of the chats'),
      T(`+ 판: 작은 모델의 결과, 통과 ${passes(SMALL_RESULTS)}개`, `+ Board: small model results, ${passes(SMALL_RESULTS)} pass`),
      T(`~ 지표 칩: 큰 모델 비율 0%, 월 비용 ${fmt(SMALL_COST)}달러, 통과율 ${RATE.small}%`, `~ Metric chips: big model share 0%, $${fmt(SMALL_COST)} a month, pass rate ${RATE.small}%`),
    ],
    metrics: ALL_SMALL,
    scene: { entities: stage({ cards: { board: board({ title: SMALL, results: SMALL_RESULTS }) } }), ...direct('small') },
  },
  {
    short: T('틀린 문항', 'What it missed'),
    chapter: 'insight',
    title: T('작은 모델이 더 틀린 것은 몇 가지 질문뿐이에요', "The small model's extra misses are on a few kinds of questions"),
    body: [
      T(
        `작은 모델만 틀린 다섯은 여러 번 다시 물어도 틀렸어요. 하나씩 읽어 봐요. "좀 안 맞아요"처럼 무엇을 원하는지 모호한 부탁, 받는 곳 바꾸기, 그리고 친구나 가족, 동료의 주문을 다뤄 달라는 부탁 셋이에요. 환불 기간이나 배송 기간 같은 질문은 하나도 더 틀리지 않았어요.`,
        `The five that only the small model missed failed again when asked several more times. Read them one by one. One is a vague request ("It doesn't quite fit"), one is a change of delivery address, and three involve an order that belongs to a friend, a relative or a coworker. On questions like the return window or delivery time, it didn't miss a single extra one.`,
      ),
      T(
        '그러니 두 모델 가운데 하나를 고를 필요는 없어요. 쉬운 질문은 작은 모델에게, 어려운 질문은 큰 모델에게 보내면 돼요. 그러려면 답하기 전에 어느 쪽인지 가려야 해요.',
        "So you don't have to pick one model for everything. Send the easy questions to the small model and the hard ones to the big model. To do that, something has to tell them apart before either model answers.",
      ),
    ],
    changes: [
      T('- 판: 작은 모델의 결과', '- Board: small model results'),
      T('+ 표: 작은 모델만 틀린 문항', '+ Table: missed only by the small model'),
    ],
    metrics: ALL_SMALL,
    scene: { entities: stage({ cards: { missed: missedCard } }), ...direct('small') },
  },
  {
    short: T('라우터', 'The router'),
    chapter: 'technique',
    title: T('질문을 먼저 읽고 알맞은 모델로 보내요', 'Read the question first, then pick the model'),
    body: [
      T(
        `두 모델 앞에 질문을 나눠 보내는 <b>라우터</b>를 둬요. 라우터는 질문이 오면 난이도를 1점에서 5점까지 매기고, ${START}점부터는 큰 모델로, 그 아래는 작은 모델로 보내요. 이렇게 질문마다 답할 모델을 정해 보내는 일을 <span class="term">라우팅</span>(routing)이라고 해요.`,
        `Put a <b>router</b> in front of the two models. When a question arrives, the router rates its difficulty from 1 to 5. A ${START} or higher goes to the big model, and anything lower goes to the small one. Choosing a model for each question this way is called <span class="term">routing</span>.`,
      ),
      T(
        `점수는 작은 모델이 질문과 짧은 안내 ${ROUTER_TOKENS}토큰만 읽고 매겨요. 이 일에 드는 비용은 한 달 ${ROUTER_COST}달러예요. 라우터가 운영자와 똑같이 점수를 매긴다고 할게요. 그러면 대화의 ${SPLIT.share}%만 큰 모델로 가서 한 달 비용은 모두 ${fmt(SPLIT.cost)}달러가 되고, 통과율은 ${RATE.split}%로 올라가요.`,
        `A small model gives the score, reading only the question and some short instructions, ${ROUTER_TOKENS} tokens in all. That costs $${ROUTER_COST} a month. Assume the router gives the same scores the owner did. Then only ${SPLIT.share}% of chats go to the big model, so the monthly total comes to $${fmt(SPLIT.cost)}, and the pass rate climbs to ${RATE.split}%.`,
      ),
    ],
    forBuilders: T(
      '라우팅 방법은 여러 가지예요. 키워드나 질문이 들어온 화면으로 정하는 규칙이 가장 싸고, 작은 분류 모델, LLM에게 점수를 묻는 방법 순서로 비싸져요. 작은 모델이 먼저 답하게 하고 검사에 걸리면 큰 모델로 다시 보내는 방법(cascade)도 있어요. 이때 다시 보낸 질문은 비용이 두 번 들고 고객도 더 오래 기다려요.',
      'There are several ways to route. From cheapest to most expensive: rules based on keywords or where in the app the question came from, a small classifier, and asking an LLM for a score. You can also let the small model answer first and resend to the big one if a check fails (a cascade). Those resent questions are paid for twice and take longer.',
    ),
    changes: [
      T(`+ 라우터(좁은 화면에서는 고객이 있던 자리에)`, '+ Router (on narrow screens, in the place of the customer)'),
      T('- 고객 → 작은 모델: 질문', '- Customer → small model: questions'),
      T('+ 고객 → 라우터(넓은 화면에서만) → 작은 모델 · 큰 모델', '+ Customer → router (wide screens only) → small and big models'),
      T('- 표: 작은 모델만 틀린 문항', '- Table: missed only by the small model'),
      T(`+ 표: 나눠 보낼 때 한 달 비용 ${fmt(SPLIT.cost)}달러`, `+ Table: monthly cost when split, $${fmt(SPLIT.cost)}`),
      T(`~ 지표 칩: 큰 모델 비율 ${SPLIT.share}%, 월 비용 ${fmt(SPLIT.cost)}달러, 통과율 ${RATE.split}%`, `~ Metric chips: big model share ${SPLIT.share}%, $${fmt(SPLIT.cost)} a month, pass rate ${RATE.split}%`),
    ],
    metrics: chips({ share: SPLIT.share, cost: SPLIT.cost, rate: RATE.split }),
    scene: { entities: stage({ withRouter: true, cards: { cost: costCard } }), ...routed(SPLIT.share) },
  },
  {
    short: T('나누는 기준', 'Where to split'),
    chapter: 'insight',
    title: T('기준을 옮기면 비용과 통과율이 함께 움직여요', 'Move the cutoff, and cost and pass rate move together'),
    body: [
      T(
        `몇 점부터 큰 모델로 보낼지는 정하기 나름이에요. 그림 아래 직접 해 보기에서 "${THRESHOLD.ko}"를 옮겨 보세요. ${THRESHOLDS[0]}점부터 보내면 통과율은 ${RATE.big}%로 큰 모델만 쓸 때와 같지만 비용이 ${fmt(LOOSE.cost)}달러로 늘고, 5점만 보내면 ${fmt(STRICT.cost)}달러로 싸지만 통과율이 ${rateOf(resultsOf({ from: 5 }))}%로 내려가요.`,
        `You decide what score sends a question to the big model. In Try it, under the picture, move "${THRESHOLD.en}." Starting at ${THRESHOLDS[0]} keeps the pass rate at ${RATE.big}%, the same as using only the big model, but the cost rises to $${fmt(LOOSE.cost)}. Sending only the 5s costs $${fmt(STRICT.cost)}, but the pass rate falls to ${rateOf(resultsOf({ from: 5 }))}%.`,
      ),
      T(
        '비용만 보고 기준을 고르면 안 되는 이유가 여기 있어요. 기준을 옮길 때마다 평가 세트를 다시 돌리고, 어떤 문항이 새로 틀렸는지도 읽어 봐요.',
        "That's why cost alone can't set the cutoff. Each time you move it, run the eval set again and read which items newly fail.",
      ),
    ],
    forBuilders: T(
      `이 평가 세트에는 어려운 사례를 일부러 많이 넣었어요("${EVALS.title.ko}" 레슨). 그래서 통과율의 차이가 실제 대화에서보다 크게 보여요. 실제 비율이 궁금하면 대화 기록에서 난이도별로 표본을 뽑아 채점하고, 2단계 막대에서 본 난이도별 비율로 가중치를 줘요.`,
      `This eval set has extra hard cases on purpose ("${EVALS.title.en}"), so differences in pass rate look larger here than they would in real chats. To estimate the real rate, grade a sample of chats at each difficulty and weight the results by how common each one is.`,
    ),
    changes: [
      T(`+ 직접 해 보기: ${THRESHOLD.ko}(처음은 ${START}점)`, `+ Try it: ${THRESHOLD.en} (starts at ${START})`),
      T('- 표: 나눠 보낼 때 한 달 비용', '- Table: monthly cost when split'),
      T('+ 판: 고른 기준의 평가 세트 결과', '+ Board: eval set results for your cutoff'),
      T('~ 두 모델로 가는 묶음 · 지표 칩: 고른 기준을 따라요', '~ Bunches to the two models and metric chips: follow your cutoff'),
    ],
    control: { type: 'slider', id: 'from', label: THRESHOLD, min: THRESHOLDS[0], max: THRESHOLDS[THRESHOLDS.length - 1], step: 1, initial: START, format: from },
    view: thresholdView,
    ...(() => {
      const v = thresholdView(START)
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('쉬워 보인 질문', 'It looked easy'),
    chapter: 'problem',
    title: T('말이 쉽다고 틀려도 되는 질문은 아니에요', 'Easy to read, costly to get wrong'),
    body: [
      T(
        `다시 ${START}점 기준이에요. 큰 모델만 쓸 때보다 더 틀린 문항이 하나 있어요. ${RISKY_ITEM}번, 받는 곳을 바꿔 달라는 부탁이에요. 짧고 뜻이 분명해서 난이도가 ${SCORES[RISKY_ITEM - 1]}점이었고, 작은 모델로 갔어요.`,
        `Back to a cutoff of ${START}. One item fails that the big model alone would pass: item ${RISKY_ITEM}, a request to change the delivery address. It's short and clear, so it scored a ${SCORES[RISKY_ITEM - 1]} and went to the small model.`,
      ),
      T(
        '고객에게는 아직 보내지 않은 주문이 둘 있었어요. 어느 주문인지 먼저 물어야 했지만 작은 모델은 묻지 않고 바꿨다고 답했어요. 환불 기간을 잘못 말하면 다시 알려 주면 되지만, 잘못 바꾼 주소로 떠난 물건은 되돌리기 어려워요. 점수로는 질문이 얼마나 어려운지만 알 수 있고, 틀렸을 때 얼마나 곤란한지는 알 수 없어요.',
        "The customer had two orders that hadn't shipped yet. The chatbot should have asked which one, but the small model didn't ask and said it was done. If it gets the return window wrong, you can correct it later. A package that has left for the wrong address is hard to get back. The score tells you how hard a question is. It says nothing about how much a wrong answer hurts.",
      ),
    ],
    changes: [
      T('- 직접 해 보기, 판', '- Try it and the board'),
      T(`+ 문서: ${RISKY_ITEM}번의 답`, `+ Document: the answer to item ${RISKY_ITEM}`),
      T(`~ 두 모델로 가는 묶음 · 지표 칩: ${START}점 기준`, `~ Bunches to the two models and metric chips: cutoff of ${START}`),
    ],
    metrics: chips({ share: SPLIT.share, cost: SPLIT.cost, rate: RATE.split }),
    scene: { entities: stage({ withRouter: true, cards: { risky: riskyDoc } }), ...routed(SPLIT.share) },
  },
  {
    short: T('늘 큰 모델로', 'Always the big one'),
    chapter: 'solution',
    title: T('주문을 바꿔 달라는 부탁은 늘 큰 모델로 보내요', 'Requests that change an order always go to the big model'),
    body: [
      T(
        '라우터에 규칙을 하나 더해요. 라우터는 점수를 매기면서 주문을 바꿔 달라는 부탁인지도 함께 가려요. 받는 곳 바꾸기나 주문 취소 같은 부탁은 점수와 상관없이 큰 모델로 보내요. 이렇게 틀리면 되돌리기 어려운 일부터 규칙으로 정해 둬요.',
        "Add one rule to the router. While it scores a question, it also checks whether the customer is asking to change an order. Any such request, such as a new address or a cancellation, goes to the big model whatever its score. Start with the mistakes that are hardest to undo.",
      ),
      T(
        `지난달 대화 ${fmt(RECORD_COUNT)}개에서 이 규칙 때문에 큰 모델로 옮겨 가는 대화는 받는 곳 바꾸기 ${MOVED}개예요. 그래서 큰 모델 비율은 ${SPLIT.share}%에서 ${RULED.share}%로, 한 달 비용은 ${fmt(RULED.cost)}달러로 조금 늘어요. 대신 평가 세트에서는 큰 모델만 쓸 때와 같은 ${RATE.ruled}%를 통과해요. 비용은 ${fmt(BIG_COST)}달러의 절반도 되지 않아요.`,
        `In last month's ${fmt(RECORD_COUNT)} chats, the rule moves ${MOVED} more to the big model, all of them address changes. That takes its share from ${SPLIT.share}% to ${RULED.share}%, and the monthly cost rises a little, to $${fmt(RULED.cost)}. In return, the chatbot passes ${RATE.ruled}% of the eval set, the same as with the big model alone, for less than half of the $${fmt(BIG_COST)}.`,
      ),
    ],
    forBuilders: T(
      '같은 통과율이 같은 답을 뜻하지는 않아요. 20문항으로는 작은 차이가 보이지 않으니, 배포한 뒤에도 어느 모델이 답했는지 요청마다 기록하고 모델별로 표본을 읽어요. 큰 모델도 틀리니 주문을 바꾸는 도구에는 확인 단계를 따로 둬요.',
      "The same pass rate doesn't mean the same answers. Twenty items can't show small differences, so after release, log which model answered each request and read a sample from each. The big model makes mistakes too, so tools that change an order still need their own confirmation step.",
    ),
    changes: [
      T(`- 문서: ${RISKY_ITEM}번의 답`, `- Document: the answer to item ${RISKY_ITEM}`),
      T(`+ 판: 규칙을 더한 결과, 통과 ${passes(BIG_RESULTS)}개`, `+ Board: results with the rule, ${passes(BIG_RESULTS)} pass`),
      T('~ 큰 모델로 가는 묶음은 조금 길게, 작은 모델로 가는 묶음은 조금 짧게', '~ Bunch to the big model a little longer, to the small model a little shorter'),
      T(`~ 지표 칩: 큰 모델 비율 ${RULED.share}%, 월 비용 ${fmt(RULED.cost)}달러, 통과율 ${RATE.ruled}%`, `~ Metric chips: big model share ${RULED.share}%, $${fmt(RULED.cost)} a month, pass rate ${RATE.ruled}%`),
    ],
    metrics: chips({ share: RULED.share, cost: RULED.cost, rate: RATE.ruled }),
    scene: {
      entities: stage({ withRouter: true, cards: { board: board({ title: T('규칙을 더한 뒤', 'With the rule'), results: resultsOf({ from: START, rule: true }) }) } }),
      ...routed(RULED.share),
    },
  },
  {
    short: T('나누는 수고', 'What routing costs'),
    chapter: 'tradeoff',
    title: T('질문이 적으면 나누는 수고가 더 클 수 있어요', 'With few questions, routing may not pay off'),
    body: [
      T(
        `라우터에는 비용 말고도 드는 것이 있어요. 고객은 질문마다 ${s1(ROUTER_SECONDS)}초쯤 더 기다려요. 운영자는 챗봇의 규칙이나 안내를 고칠 때마다 두 모델에서 모두 평가 세트를 돌려야 하고, 라우터가 점수를 잘못 매기지 않는지도 살펴봐야 해요.`,
        `The router takes more than money. Every question waits about ${s1(ROUTER_SECONDS)} seconds longer. Each time you edit the chatbot's rules or the shop notes, you have to run the eval set on both models. And someone has to check that the router is scoring questions correctly.`,
      ),
      T(
        `고치고 살피는 수고는 질문 수와 상관없이 들어요. 하지만 질문 하나에 드는 비용이 그대로라고 보면, 아끼는 비용은 질문 수에 비례해요. 하루 ${fmt(VOLUMES[2])}개면 한 달에 ${fmt(saving(VOLUMES[2]))}달러를 아끼지만, 하루 ${fmt(VOLUMES[0])}개면 ${fmt(saving(VOLUMES[0]))}달러뿐이에요. 질문이 적을 때는 평가 세트의 통과율이 충분히 높은 모델 하나를 쓰는 편이 나아요.`,
        `The testing and checking are the same however many questions you get. But if the cost per question stays the same, the savings grow in step with the number of questions. At ${fmt(VOLUMES[2])} a day you save $${fmt(saving(VOLUMES[2]))} a month. At ${fmt(VOLUMES[0])} a day you save $${fmt(saving(VOLUMES[0]))}. With few questions, you're better off with one model that does well enough on the eval set.`,
      ),
    ],
    forBuilders: T(
      `캐시는 모델마다 따로 쌓여요. 질문이 적은데 모델까지 나누면 캐시가 쓰이기 전에 사라지기 쉬워요("${CACHE.title.ko}" 레슨). 그러면 질문 하나에 드는 비용이 올라서 아끼는 비용도 막대의 ${fmt(saving(VOLUMES[0]))}달러와 달라져요. 대화 도중에 모델을 바꾸면 새 모델이 앞의 대화를 처음부터 다시 읽어야 하니, 보통은 대화를 시작할 때 한 번 정하고 필요할 때만 큰 모델로 올려요.`,
      `Each model has its own cache. If you have few questions and split them between models, a cache is more likely to expire before it's used ("${CACHE.title.en}"). Each question then costs more, so the real saving won't match the $${fmt(saving(VOLUMES[0]))} in the chart. Switching models in the middle of a conversation also means reading the earlier chat from scratch, so it's common to choose once at the start and move up to the big model only when needed.`,
    ),
    changes: [
      T('- 판: 규칙을 더한 결과', '- Board: results with the rule'),
      T('+ 막대: 나눠서 한 달에 아끼는 비용', '+ Bars: saved a month by routing'),
    ],
    metrics: chips({ share: RULED.share, cost: RULED.cost, rate: RATE.ruled }),
    scene: { entities: stage({ withRouter: true, cards: { saving: savingBars } }), ...routed(RULED.share) },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('모델 고르기', 'Choosing a model'),
    body: [
      T(
        `모든 질문에 큰 모델을 쓰면 한 달 ${fmt(BIG_COST)}달러였어요. 쉬운 질문을 작은 모델로 보내고, 어려운 질문과 주문을 바꿔 달라는 부탁은 큰 모델로 보내자 ${fmt(RULED.cost)}달러가 됐어요. 평가 세트의 통과율은 ${RATE.ruled}% 그대로예요.`,
        `Using the big model for every question cost $${fmt(BIG_COST)} a month. Sending easy questions to the small model, and hard ones plus anything that changes an order to the big model, brought it to $${fmt(RULED.cost)}. The pass rate on the eval set stayed at ${RATE.ruled}%.`,
      ),
      T(
        '처음에는 큰 모델 하나로 평가 세트의 통과율을 충분히 올리고, 그다음에 더 작은 모델로 바꿔도 되는 질문을 찾아요. 순서를 거꾸로 하면 답이 틀렸을 때 챗봇의 규칙이 문제인지 모델이 문제인지 가리기 어려워요.',
        "Start by getting good results on the eval set with one big model. Then look for the questions a smaller model can take over. Do it the other way around, and when an answer is wrong, it's hard to tell whether the chatbot's rules or the model is to blame.",
      ),
    ],
    forBuilders: T(
      `모델이 둘이면 한쪽이 막혔을 때 다른 쪽으로 돌릴 수도 있어요. "${LIMITS.title.ko}" 레슨에서 다뤄요.`,
      `With two models, you can also fall back to one when the other is unavailable. "${LIMITS.title.en}" covers that.`,
    ),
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
      T('- 막대: 나눠서 한 달에 아끼는 비용', '- Bars: saved a month by routing'),
      T('+ 표: 모델 고르기', '+ Table: choosing a model'),
    ],
    metrics: chips({ share: RULED.share, cost: RULED.cost, rate: RATE.ruled }),
    scene: { entities: stage({ withRouter: true, cards: { recap: recapCard } }), ...routed(RULED.share) },
  },
]

export const choosingModels: Lesson = {
  id: 'choosing-models',
  title: T('모델 고르기', 'Choosing a model'),
  summary: T(
    '쉬운 질문은 작은 모델로, 어려운 질문은 큰 모델로 나눠 보내고, 나누는 기준은 평가 세트로 정해 봐요.',
    'Send easy questions to a small model, hard ones to a big one, and test where to split.',
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'share', label: T('큰 모델 비율', 'Big model share'), icon: 'model' },
    { id: 'cost', label: T('월 비용(예시)', 'Monthly cost'), icon: 'coins' },
    { id: 'rate', label: T('통과율', 'Pass rate'), icon: 'gauge' },
  ],
  legend: ['prompt'],
  legendNames: { prompt: T('질문(점 하나가 5%)', 'Questions (one dot is 5%)') },
  goals: [
    { text: T('작은 모델로 바꿨을 때 무엇을 틀리는지 평가 세트로 찾을 수 있어요', 'Use an eval set to find what a small model gets wrong'), step: 4 },
    { text: T('질문마다 알맞은 모델로 보내는 방법을 설명할 수 있어요', 'Explain how to send each question to the right model'), step: 5 },
    { text: T('비용과 통과율을 함께 보고 나누는 기준을 정할 수 있어요', 'Set the cutoff by looking at cost and pass rate together'), step: 6 },
    { text: T('점수와 상관없이 큰 모델로 보낼 질문을 고를 수 있어요', 'Choose which questions go to the big model whatever their score'), step: 8 },
    { text: T('모델을 나눠 쓸 만한 상황인지 판단할 수 있어요', 'Estimate whether routing is worth it'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_33 = { NEXT_READY, DOTS, bigShare }
