// 37강: 요구 사항에서 설계로(개발자 과정, 시스템 설계 모듈의 첫 레슨). 설계는 docs/lessons/37-requirements-to-design.md, 글은 docs/writing.md 7.39절.
// 이야기 순서: "빠르고 싸고 정확하게"라는 부탁 → 숫자로 적은 요구 사항 → 가장 단순한 설계로 어림 → 차이가 가장 큰 요구 사항 → 검색 → 라우터 → 스트리밍 → 모두 지키면 멈춤 →
// 하루 질문 수가 바뀌면 설계도 바뀐다. 뒤의 세 레슨도 같은 순서를 쓴다.
// 숫자는 예시이고 lib/requirements.ts에서 설계마다 같은 함수로 계산한다. 구성 요소는 점선 자리(ghost)로 서 있다가 골랐을 때 실제가 된다
import type { Anchor, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, Text, TimelineEntity } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, s1, T } from '../lib'
import { PRICE_CUT, ROUTER_SECONDS } from '../lib/choosing'
import { ANSWER_TOKENS } from '../lib/napkin'
import { firstAfter } from '../lib/promptCache'
import {
  ASK_ONE_IN, brokenOf, CACHED_COST, CHOSEN, type Design, designOf, EVERY_HOURS, HARD_SHARE, ITEMS, KEPT, kindCount, MANY, NEED, type Need, PICKED, pickFor, PRODUCTS, QUESTIONS, READ_ALL, READ_PICKED,
  type Result, resultOf, REVIEWS, RUSH_MINUTE, SEARCH_SECONDS, SIZES, VISITS, VOLUMES,
} from '../lib/requirements'
import { WRITE_SPEED } from '../lib/shop'
import { burst, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'requirements-to-design', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const NAPKIN = lessonMeta('napkin-math')!
const CACHE = lessonMeta('prompt-cache')!
const VECTOR = lessonMeta('vector-search')!
const MODELS = lessonMeta('choosing-models')!
const STREAMING = lessonMeta('streaming')!
const LIMITS = lessonMeta('limits-retries-observability')!
const STRUCTURED = lessonMeta('structured-output')!
const EVALS = lessonMeta('building-evals')!
const INJECTION = lessonMeta('prompt-injection')!

// ── 숫자 ────────────────────────────────────────────────────

const of = (d: Partial<Design>, questions = QUESTIONS) => resultOf({ design: designOf(d), questions })
/** 단계별 설계: 구성 요소 없음(3·4) → 검색(5) → 모델 세 가지(6) → 스트리밍(7·8) */
const PLAIN = of({})
const SEARCHED = of({ search: true })
const SMALL_ONLY = of({ search: true, model: 'small' })
const SPLIT = of({ search: true, model: 'split' })
const DONE = resultOf({ design: CHOSEN, questions: QUESTIONS })
const FEW = pickFor(VOLUMES[0]).result
const TIMES_OVER = Math.round(PLAIN.cost / NEED.cost)
const READ_SHARE = Math.round((PLAIN.readCost / PLAIN.cost) * 100)
const WRITE_SECONDS = ANSWER_TOKENS / WRITE_SPEED
/** 8단계 상자: 한 문항만 더 틀렸을 때의 통과율 */
const ONE_MORE_MISS = ((DONE.passed - 1) / ITEMS.length) * 100
const NEED_ITEMS = (ITEMS.length * NEED.rate) / 100
/** 이 설계로 예산 안에 드는 하루 질문 수(100개 단위로 내림) */
const upTo = (r: Result) => Math.floor((NEED.cost / (r.cost / QUESTIONS)) / 100) * 100
const SMALL_MANY = of({ search: true, model: 'small' }, MANY)

const usd = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const secs = (n: number) => T(`${s1(n)}초`, `${s1(n)} s`)
const pct = (n: number) => T(`${n}%`, `${n}%`)
const count = (n: number) => T(`${fmt(n)}개`, fmt(n))

// ── 이름 ──────────────────────────────────────────────────

const SEARCH = T('검색', 'Search')
const ROUTER = T('라우터', 'Router')
const BIG = T('큰 모델', 'Big model')
const SMALL = T('작은 모델', 'Small model')
export const VOLUME_LABEL = T('하루 질문 수', 'Questions a day')
export const WISH = T('빠르고 싸고 정확하게', 'Fast, cheap and accurate')
export const ASK = T('발볼 넓은 편인가요?', 'Do these run wide?')
/** 평가 세트의 문항 가운데 본문에 인용하는 세 가지 */
const COMPARE = T('지난번에 산 운동화보다 커요?', 'Are these bigger than the sneakers I bought last time?')
const COUNTING = T('작게 나왔다는 리뷰가 몇 개예요?', 'How many reviews say they run small?')
const WEIGHING = T('발볼이 넓고 발등이 높은데 몇 사이즈가 좋아요?', 'I have wide feet and a high instep. What size should I get?')

// ── 지표 ──────────────────────────────────────────────────

/** 하루 질문(2단계부터), 월 비용(3단계부터), 첫 글자까지와 통과율(4단계부터). 요구 사항 표의 네 줄과 하나씩 짝을 이룬다 */
const chips = ({ questions, r, only, bad = [] }: { questions?: number; r?: Result; only?: Need[]; bad?: Need[] } = {}): Metrics => {
  const has = (n: Need) => r && (!only || only.includes(n))
  return metricsOf({
    values: {
      questions: questions === undefined ? undefined : count(questions),
      cost: has('cost') ? usd(r!.cost) : undefined,
      first: has('first') ? secs(r!.first) : undefined,
      rate: has('rate') ? pct(r!.rate) : undefined,
    },
    bad,
  })
}

// ── 그림 요소 ──────────────────────────────────────────────────
// 검색 → 라우터 → 큰 모델이 앞에서 뒤로 한 줄이고(화살촉은 요소의 앞면에만 닿는다), 작은 모델은 라우터의 왼쪽 뒤, 상품 페이지는 검색의 오른쪽 앞.
// 구성 요소가 없는 설계에서는 상품 페이지에서 큰 모델로 선이 곧장 가고, 구성 요소 자리는 점선이다.
// 좁은 배치는 다섯이 들지 않아 상품 페이지와 검색이 같은 자리에 번갈아 선다: 검색이 실제가 되면 상품 페이지는 넓은 배치에만, 그 전에는 검색 자리가 넓은 배치에만 있다
// 큰 모델로 곧장 가는 선이 라우터의 점선 자리를 지나지 않도록 좁은 배치의 라우터는 오른쪽 앞으로 비켜 선다

export const POS: Record<'page' | 'search' | 'router' | 'big' | 'small' | 'card', Placement> = {
  page: { wide: [235, 375], tall: [-90, 210] },
  search: { wide: [-65, 400], tall: [-90, 210] },
  router: { wide: [-25, 50], tall: [125, 70] },
  big: { wide: [0, -325], tall: [-160, -210] },
  small: { wide: [-380, 25], tall: [-390, -210] },
  card: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}
const page: DeviceEntity = { ...shopPhone, label: T('상품 페이지', 'Product page'), at: POS.page }
const search: CardEntity = { kind: 'card', icon: 'search', label: SEARCH, role: 'data', at: POS.search }
const router: CardEntity = { kind: 'card', icon: 'signpost', label: ROUTER, role: 'system', at: POS.router }
const big: CardEntity = { kind: 'card', icon: 'model', label: BIG, role: 'model', at: POS.big }
const small: CardEntity = { ...big, label: SMALL, at: POS.small }
const ghost = <E extends Entity>(e: E): E => ({ ...e, ghost: true })
const STREAMED = [{ text: T('스트리밍', 'Streaming'), place: 'under' as const }]

/** 설계대로 선 무대. design이 없으면(1·2단계) 모델까지 모두 점선 자리다 */
const stage = ({ design, cards }: { design?: Design; cards: Record<string, Entity> }): Record<string, Entity> => ({
  page: { ...page, ...(design?.search ? { only: 'wide' as const } : {}), ...(design?.stream ? { badges: STREAMED } : {}) },
  search: design?.search ? search : { ...ghost(search), only: 'wide' as const },
  router: design?.model === 'split' ? router : ghost(router),
  big: design ? big : ghost(big),
  small: design?.model === 'split' ? small : ghost(small),
  ...cards,
})

// ── 선 · 흐름 ─────────────────────────────────────────────
// 글의 점 하나는 1,000토큰쯤(모두 넣으면 아홉, 골라 넣으면 하나), 질문의 점은 질문 하나

const tall = ({ from, to }: { from: Anchor; to: Anchor }): Pick<Link, 'fromAnchor' | 'toAnchor'> => ({ fromAnchor: { wide: 'auto', tall: from }, toAnchor: { wide: 'auto', tall: to } })
/** 점선 자리 안을 지나면 아직 없는 구성 요소를 거치는 것처럼 보이므로 큰 모델로 곧장 가는 두 선은 라우터의 점선 자리를 비켜 간다. 넓은 배치에서 상품 페이지는 오른쪽으로, 검색은 왼쪽으로 돈다 */
const TALL_UP: [Anchor, Anchor] = [{ side: 'left', at: 0.3 }, { side: 'bottom', at: 0.7 }]
const FROM_PAGE: Pick<Link, 'fromAnchor' | 'toAnchor'> = { fromAnchor: { wide: { side: 'top', at: 0.5 }, tall: TALL_UP[0] }, toAnchor: { wide: { side: 'right', at: 0.5 }, tall: TALL_UP[1] } }
const FROM_SEARCH: Pick<Link, 'fromAnchor' | 'toAnchor' | 'via'> = { fromAnchor: { wide: { side: 'left', at: 0.35 }, tall: TALL_UP[0] }, toAnchor: { wide: { side: 'bottom', at: 0.8 }, tall: TALL_UP[1] }, via: { wide: [[-120, 400], [-120, -170]] } }
const allLink: Link = { from: 'page', to: 'big', ...FROM_PAGE, label: T('상품 글 전부', 'all the text'), shortLabel: T('전부', 'all'), labelSnug: true }
const askLink: Link = { from: 'page', to: 'search', label: T('질문', 'question') }
const pickedLink: Link = { from: 'search', to: 'big', ...FROM_SEARCH, label: T('고른 글', 'picked text'), shortLabel: T('고름', 'picked'), labelSnug: true }
const SPLIT_LINKS: Record<string, Link> = {
  ask: askLink,
  sort: { from: 'search', to: 'router', ...tall({ from: { side: 'left', at: 0.3 }, to: { side: 'bottom', at: 0.2 } }) },
  hard: { from: 'router', to: 'big', ...tall({ from: { side: 'right', at: 0.15 }, to: { side: 'bottom', at: 0.45 } }), label: T('어려운 질문', 'hard'), shortLabel: T('어려움', 'hard'), labelSnug: true },
  easy: { from: 'router', to: 'small', ...tall({ from: { side: 'left', at: 0.3 }, to: { side: 'bottom', at: 0.65 } }), label: T('쉬운 질문', 'easy'), shortLabel: T('쉬움', 'easy'), labelSnug: true },
}
type SceneRun = Pick<Scene, 'links' | 'flows'>
const DOT_TOKENS = 1000
const DOTS = 10
const HARD_DOTS = (HARD_SHARE / 100) * DOTS
const all = (key: string): SceneRun => ({ links: { all: allLink }, flows: [burst({ id: `all-${key}`, route: 'all', kind: 'chunk', count: Math.round(READ_ALL / DOT_TOKENS), gap: 60 })] })
const picked = (key: string): SceneRun => ({
  links: { ask: askLink, picked: pickedLink },
  flows: [
    burst({ id: `ask-${key}`, route: 'ask', kind: 'prompt', count: 1 }),
    burst({ id: `picked-${key}`, route: 'picked', kind: 'chunk', count: Math.round(READ_PICKED / DOT_TOKENS), after: `ask-${key}` }),
  ],
})
const split = (key: string): SceneRun => {
  const go = ({ route, n, after }: { route: string; n: number; after?: string }): Flow => burst({ id: `${route}-${key}`, route, kind: 'prompt', count: n, gap: 40, ...(after ? { after } : {}) })
  return {
    links: SPLIT_LINKS,
    flows: [go({ route: 'ask', n: DOTS }), go({ route: 'sort', n: DOTS, after: `ask-${key}` }), go({ route: 'hard', n: HARD_DOTS, after: `sort-${key}` }), go({ route: 'easy', n: DOTS - HARD_DOTS, after: `sort-${key}` })],
  }
}
const runOf = ({ design, key }: { design: Design; key: string }): SceneRun => (design.model === 'split' ? split(key) : design.search ? picked(key) : all(key))
const NO_RUN: SceneRun = { links: {}, flows: [] }

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })
/** 요구 사항을 지켰으면 체크, 못 지켰으면 빨간 세모 */
const judged = ({ label, value, ok }: { label: Text; value: Text; ok: boolean }): PanelLine => ({ ...word(label, value, !ok), status: ok ? 'grounded' : 'made-up' })

const wishDoc: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('상품 담당자의 부탁', 'From the product team'),
  text: T(`상품 페이지에서 고객의 질문에 바로 답해 주면 좋겠어요. ${WISH.ko}요.`, `We'd like the product page to answer customers' questions on the spot. ${WISH.en}, please.`),
  marks: [{ text: WISH, tone: 'extra' }],
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
}
const needCard = card({
  title: T('하루 질문과 요구 사항', 'Questions and requirements'),
  lines: [
    word(T('하루 질문', 'Questions a day'), count(QUESTIONS)),
    word(T('한 달 비용', 'Monthly cost'), T(`${NEED.cost}달러까지`, `up to $${NEED.cost}`)),
    word(T('첫 글자까지', 'First text'), T(`${NEED.first}초 안에`, `within ${NEED.first} s`)),
    word(T('통과율', 'Pass rate'), T(`${NEED.rate}% 이상`, `${NEED.rate}% or more`), true),
  ],
})
const sumCard = card({
  title: T('가장 단순한 설계의 한 달', 'A month with no parts'),
  lines: [
    word(T('질문', 'Questions'), count(PLAIN.requests)),
    word(T(`읽기 ${fmt(READ_ALL)}토큰씩`, `Read ${fmt(READ_ALL)} tokens`), usd(PLAIN.readCost)),
    op('+', T(`쓰기 ${ANSWER_TOKENS}토큰씩`, `Write ${ANSWER_TOKENS} tokens`), usd(PLAIN.writeCost)),
    op('=', T('합', 'Total'), usd(PLAIN.cost), true),
  ],
})
/** 요구 사항과 현재 값: 4단계의 비교와 8단계의 마지막 확인에 같은 표를 쓴다 */
const againstLines = (r: Result): PanelLine[] => {
  const broken = brokenOf(r)
  return [
    judged({ label: T(`비용 · ${NEED.cost}달러`, `Cost, up to $${NEED.cost}`), value: usd(r.cost), ok: !broken.includes('cost') }),
    judged({ label: T(`첫 글자 · ${NEED.first}초`, `First text, ${NEED.first} s`), value: secs(r.first), ok: !broken.includes('first') }),
    judged({ label: T(`통과율 · ${NEED.rate}%`, `Pass rate, ${NEED.rate}%`), value: pct(r.rate), ok: !broken.includes('rate') }),
  ]
}
const againstCard = (r: Result) => card({ title: T('요구 사항과 현재 값', 'Needed and now'), lines: againstLines(r) })
const waysCard = card({
  title: T('한 달 비용', 'Monthly cost'),
  lines: [
    word(T('리뷰 전부', 'All reviews'), usd(PLAIN.cost)),
    word(T('전부 + 캐시', 'All, with a cache'), usd(CACHED_COST)),
    word(T(`검색한 리뷰 ${PICKED}개`, `${PICKED} found by search`), usd(SEARCHED.cost), true),
  ],
})
const modelLine = ({ label, r }: { label: Text; r: Result }): PanelLine =>
  judged({ label, value: T(`${fmt(r.cost)}달러 · ${r.rate}%`, `$${fmt(r.cost)} · ${r.rate}%`), ok: !brokenOf(r).some((b) => b !== 'first') })
const modelsCard = card({
  title: T('모델마다 비용 · 통과율', 'Cost and pass rate'),
  lines: [modelLine({ label: T('큰 모델만', 'Big only'), r: SEARCHED }), modelLine({ label: T('작은 모델만', 'Small only'), r: SMALL_ONLY }), modelLine({ label: T('나눠 보내기', 'Routed'), r: SPLIT })],
})
/** 7단계: 큰 모델로 가는 질문 하나의 시간. 막대의 끝이 답의 끝이고, 표시는 스트리밍할 때 첫 글자가 뜨는 시점이다 */
const timeline: TimelineEntity = (() => {
  const parts: { id: string; label: Text; seconds: number; role: 'data' | 'system' | 'model' }[] = [
    { id: 'search', label: SEARCH, seconds: SEARCH_SECONDS, role: 'data' },
    { id: 'route', label: T('분류', 'Route'), seconds: ROUTER_SECONDS, role: 'system' },
    { id: 'read', label: T('읽기', 'Read'), seconds: firstAfter(READ_PICKED), role: 'model' },
    { id: 'write', label: T('쓰기', 'Write'), seconds: WRITE_SECONDS, role: 'model' },
  ]
  const at = (i: number) => Number(parts.slice(0, i).reduce((n, p) => n + p.seconds, 0).toFixed(3))
  return {
    kind: 'timeline',
    title: T(`질문 하나의 시간 · ${s1(SPLIT.first)}초`, `One question, ${s1(SPLIT.first)} s`),
    rows: parts.map((p, i) => ({
      id: p.id,
      label: p.label,
      bars: [{ id: p.id, from: at(i), to: at(i + 1), role: p.role }],
      ...(p.id === 'write' ? { mark: { at: DONE.first, text: T('첫 글자', 'First text') } } : {}),
    })),
    span: 2,
    ticks: [0, 1, 2].map((n) => ({ at: n, text: T(`${n}초`, `${n} s`) })),
    maxWidth: { wide: 300, tall: 400 },
    at: POS.card,
  }
})()
const recapCard = card({
  title: T('요구 사항에서 설계로', 'From requirements to design'),
  lines: [
    word(T('부탁을 들으면', 'Asked for it'), T('숫자로 적기', 'write numbers')),
    word(T('첫 설계는', 'First design'), T('가장 단순하게', 'no parts')),
    word(T('못 지켰으면', 'What breaks'), T('요소 하나씩', 'one part each')),
    word(T('모두 지키면', 'All met'), T('멈추기', 'stop'), true),
  ],
})

// ── 9단계 직접 해 보기 ───────────────────────────────────────

const VOLUME_START = VOLUMES.indexOf(QUESTIONS)
const partsName = (d: Design): Text => (d.model === 'split' ? T('셋 모두', 'all three') : d.search ? SEARCH : T('스트리밍', 'Streaming'))
export const volumeView = (value: ControlValue) => {
  const questions = VOLUMES[Number(value)] ?? QUESTIONS
  const { design, result, fits } = pickFor(questions)
  const lines = [word(T('넣은 요소', 'Parts'), { ko: partsName(design).ko, en: partsName(design).en.toLowerCase() }), ...againstLines(result)]
  const scene: Scene = {
    entities: stage({ design, cards: { volume: card({ title: T(`하루 ${fmt(questions)}개`, `${fmt(questions)} a day`), lines }) } }),
    ...runOf({ design, key: `v${questions}` }),
  }
  const announce = T(
    `${VOLUME_LABEL.ko} ${fmt(questions)}개. 넣은 구성 요소: ${partsName(design).ko}. 한 달 ${fmt(result.cost)}달러, 첫 글자까지 ${s1(result.first)}초, 통과율 ${result.rate}%. ${fits ? '요구 사항을 모두 지켜요.' : '이 구성 요소들로는 요구 사항을 모두 지키지 못해요.'}`,
    `${fmt(questions)} questions a day. Parts: ${partsName(design).en.toLowerCase()}. $${fmt(result.cost)} a month, ${s1(result.first)} s to first text, pass rate ${result.rate}%. ${fits ? 'Every requirement is met.' : 'These parts miss at least one requirement.'}`,
  )
  return { scene, metrics: chips({ questions, r: result, bad: brokenOf(result) }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('말로 된 부탁', 'In words'),
    chapter: 'problem',
    title: T(`"${WISH.ko}"만으로는 고를 수 없어요`, `"${WISH.en}" isn't enough to choose by`),
    body: [
      T(
        `쇼핑몰의 상품 페이지에는 상품 정보와 리뷰가 있어요. 그래도 고객은 <b>"${ASK.ko}"</b> 같은 것을 알려면 리뷰를 한참 읽어야 해요. 그래서 상품 담당자가 운영자에게 상품 페이지에서 질문에 바로 답하는 기능을 ${WISH.ko} 만들어 달라고 부탁했어요.`,
        `Each product page in the shop has product info and reviews. Still, to find out something like <b>"${ASK.en}"</b> a customer has to read through a lot of reviews. So the product team came to the shop owner and asked for a feature that answers questions right on the page. ${WISH.en}, please.`,
      ),
      T(
        '부탁은 분명해 보이지만 1초면 빠른지, 한 달에 100달러면 싼지, 열에 아홉이 맞으면 정확한지는 알 수 없어요. 그래서 이 말만으로는 아무것도 고를 수 없어요. 그림의 점선은 앞 레슨에서 배운 모델과 구성 요소가 들어갈 자리예요. 어느 것을 넣을지는 아직 정하지 않았어요.',
        "It sounds clear, but it doesn't help you choose anything. You can't tell from it whether one second is fast, whether $100 a month is cheap, or whether nine right answers out of ten is accurate. The dashed outlines in the picture are places for models and parts from earlier lessons. Nobody has decided yet which ones go in.",
      ),
      T(
        '이 레슨에서는 부탁을 숫자로 바꾸고, 그 숫자를 보고 구성 요소를 넣을지 뺄지 정하는 순서를 봐요. 숫자와 요금은 모두 설명을 위한 예시예요.',
        'This lesson turns those words into numbers, then uses the numbers to decide which parts to add and which to leave out. All the numbers and prices are examples.',
      ),
    ],
    changes: [
      T('+ 상품 페이지', '+ Product page'),
      T('+ 점선 자리: 검색(넓은 화면에서만) · 라우터 · 큰 모델 · 작은 모델', '+ Dashed outlines: search (wide screens only) · router · big model · small model'),
      T('+ 문서: 상품 담당자의 부탁(민트색 밑줄)', '+ Document: what the product team asked for (underlined in mint)'),
    ],
    metrics: chips(),
    scene: { entities: stage({ cards: { wish: wishDoc } }), ...NO_RUN },
  },
  {
    short: T('숫자로 적은 요구 사항', 'In numbers'),
    chapter: 'setup',
    title: T('부탁을 잴 수 있는 숫자로 바꿔요', 'Turn the words into numbers you can measure'),
    body: [
      T(
        `먼저 얼마나 쓰일지 어림해요. 상품 페이지는 하루에 ${fmt(VISITS)}번 열려요. ${ASK_ONE_IN}번에 한 번 질문이 온다고 보면 하루 ${fmt(QUESTIONS)}개예요. 뒤의 계산은 모두 이 숫자에서 시작해요.`,
        `Start with how much it will be used. Customers open product pages ${fmt(VISITS)} times a day. If one visit in ${ASK_ONE_IN} brings a question, that's ${fmt(QUESTIONS)} questions a day. Everything else is worked out from this number.`,
      ),
      T(
        `그다음 상품 담당자와 함께 지켜야 할 요구 사항 세 가지를 정했어요. "싸게" 대신 한 달 ${NEED.cost}달러까지, "빠르게" 대신 질문을 보내고 ${NEED.first}초 안에 첫 글자라고 적었어요. "정확하게" 대신 평가 세트의 통과율을 써요. 평가 세트는 답을 채점해 볼 문항 묶음이에요. 고객이 실제로 묻는 것과 비슷한 비율로 ${ITEMS.length}문항을 모으고, ${NEED.rate}%인 ${NEED_ITEMS}개는 통과해야 한다고 적었어요. 상품 페이지에 답이 없는 질문도 ${kindCount('none')}개 넣어, 모델이 지어내지 않고 모른다고 하는지 봐요.`,
        `Next, the shop owner and the product team agreed on three requirements. "Cheap" means up to $${NEED.cost} a month. "Fast" means the first text shows up within ${NEED.first} seconds of asking. "Accurate" is measured with an eval set, a collection of items to grade the answers on. It has ${ITEMS.length} items in about the same mix customers really ask, and ${NEED.rate}% of them, or ${NEED_ITEMS}, have to pass. ${kindCount('none') === 2 ? 'Two' : kindCount('none')} of the items have no answer in the product text, to see whether the model says it doesn't know instead of making something up.`,
      ),
      T(
        '세 가지가 부딪히면 무엇을 먼저 지킬지도 함께 정했어요. 사이즈를 잘못 알려 주면 신발이 반품으로 돌아오니, 통과율이 먼저예요.',
        'They also agreed on which one wins when the three conflict. A wrong answer about size means the shoes come back, so pass rate comes first.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('누가 재도 지켰는지 못 지켰는지 답이 같아야 요구 사항이라고 할 수 있어요.', 'A wish becomes a requirement when anyone who measures it gets the same yes or no.'),
    },
    forBuilders: T(
      `모르는 숫자는 비워 두지 말고 가정이라고 적어요. 페이지를 연 횟수, 검색창 기록, 고객센터 문의에서 시작하면 돼요. 어림이 두 배 틀려도 같은 설계가 나오는지도 보세요. 실제 서비스의 지연 시간은 평균보다 p95(답의 95%가 이 안에 드는 값)로 적는 편이 나아요. 예산은 질문 수로 나눠 봐요. 여기서는 질문 1,000개에 2달러가 안 돼요.`,
      `Don't leave a number blank because you don't know it. Write it down as an assumption. Page views, search box logs and support messages are good places to start. Then check whether the design would change if you were off by a factor of two. For a live service, state latency as p95 (the time that 95% of answers come in under) instead of an average. Divide the budget by the number of questions, too. Here it's under $2 per 1,000 questions.`,
    ),
    changes: [
      T('- 문서: 상품 담당자의 부탁', '- Document: what the product team asked for'),
      T('+ 표: 하루 질문과 요구 사항', '+ Table: questions and requirements'),
      T(`+ 지표 칩: 하루 질문 ${fmt(QUESTIONS)}개`, `+ Metric chip: ${fmt(QUESTIONS)} questions a day`),
    ],
    metrics: chips({ questions: QUESTIONS }),
    scene: { entities: stage({ cards: { need: needCard } }), ...NO_RUN },
  },
  {
    short: T('가장 단순한 설계', 'No parts yet'),
    chapter: 'technique',
    title: T('가장 단순한 설계로 한 달 비용을 어림해요', 'Estimate a month with the simplest design'),
    body: [
      T(
        '요구 사항이 정해졌으니 첫 설계를 그려요. 처음에는 구성 요소를 하나도 더하지 않아요. 질문이 오면 그 상품의 정보와 리뷰를 모두 큰 모델에게 보내고, 모델이 쓴 답을 보여 줘요. 그림의 점 아홉 개가 질문 하나와 함께 보내는 글이에요.',
        'With the requirements set, draw a first design. Begin with no extra parts at all. When a question comes in, send all of that product\'s info and reviews to a big model and show the answer it writes. The nine dots in the picture are the text that goes along with one question.',
      ),
      T(
        `"${NAPKIN.title.ko}" 레슨에서처럼 토큰(모델이 글을 읽고 쓰는 단위)을 세어 곱해요. 리뷰 하나는 ${SIZES.review}토큰쯤이고 상품마다 ${REVIEWS}개쯤 있어요. 상품 정보까지 더하면 질문 하나에 ${fmt(READ_ALL)}토큰을 읽고 ${ANSWER_TOKENS}토큰을 써요. 질문은 한 달에 ${fmt(PLAIN.requests)}개예요. 읽기에 ${fmt(PLAIN.readCost)}달러, 쓰기에 ${fmt(PLAIN.writeCost)}달러, 모두 ${fmt(PLAIN.cost)}달러가 나와요.`,
        `As in "${NAPKIN.title.en}," count the tokens, the small pieces of text a model reads and writes in, and multiply. A review is about ${SIZES.review} tokens, and a product has about ${REVIEWS} of them. With the product info added, each question means reading ${fmt(READ_ALL)} tokens and writing ${ANSWER_TOKENS}. There are ${fmt(PLAIN.requests)} questions a month. Reading comes to $${fmt(PLAIN.readCost)} and writing to $${fmt(PLAIN.writeCost)}, for a total of $${fmt(PLAIN.cost)}.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('이 설계로 이미 지킨 요구 사항이 있으면, 그 요구 사항 때문에 구성 요소를 넣을 필요는 없어요.', "If this design already meets a requirement, you don't need a part for it."),
    },
    forBuilders: T(
      `요청 하나에는 규칙 ${SIZES.rules}토큰, 상품 정보 ${SIZES.info}토큰, 리뷰 ${REVIEWS}개 ${fmt(REVIEWS * SIZES.review)}토큰, 질문 ${SIZES.question}토큰이 들어가요. 평균만 보지 말고 리뷰가 가장 많은 상품도 세어 보세요. 리뷰가 수천 개인 상품은 컨텍스트 창을 넘어서 이 설계로는 답할 수 없어요. 그래도 어림은 이 설계로 시작해요. 하루면 만들어 볼 수 있어서 나중에 다른 설계와 비교할 기준이 돼요.`,
      `One request holds ${SIZES.rules} tokens of rules, ${SIZES.info} of product info, ${fmt(REVIEWS * SIZES.review)} for ${REVIEWS} reviews and ${SIZES.question} for the question. Look at the product with the most reviews as well as the average. One with thousands of reviews won't fit in the context window, so this design can't answer for it. It's still the place to start, because you can build it in a day and compare everything else against it.`,
    ),
    changes: [
      T('+ 큰 모델: 점선에서 실제 요소로', '+ Big model: the outline becomes real'),
      T(`+ 상품 페이지 → 큰 모델: 상품 글 전부(점 ${Math.round(READ_ALL / DOT_TOKENS)}개)`, `+ Product page → big model: all the text (${Math.round(READ_ALL / DOT_TOKENS)} dots)`),
      T('- 표: 하루 질문과 요구 사항', '- Table: questions and requirements'),
      T('+ 표: 가장 단순한 설계의 한 달', '+ Table: a month with no parts'),
      T(`+ 지표 칩: 월 비용 ${fmt(PLAIN.cost)}달러`, `+ Metric chip: $${fmt(PLAIN.cost)} a month`),
    ],
    metrics: chips({ questions: QUESTIONS, r: PLAIN, only: ['cost'] }),
    scene: { entities: stage({ design: designOf(), cards: { sum: sumCard } }), ...all('s3') },
  },
  {
    short: T('못 지킨 요구 사항', 'What breaks'),
    chapter: 'insight',
    title: T('차이가 가장 큰 요구 사항부터 봐요', 'Start with the requirement that breaks the most'),
    body: [
      T(
        `어림한 값을 요구 사항 옆에 적어 봐요. 표의 빨간 세모가 지키지 못한 요구 사항이에요. 한 달 ${fmt(PLAIN.cost)}달러는 ${NEED.cost}달러의 ${TIMES_OVER}배예요. 첫 글자까지는 ${s1(PLAIN.first)}초로 ${NEED.first}초를 조금 넘어요. 답을 다 쓴 뒤에 보여 주니, 읽는 ${s1(firstAfter(READ_ALL))}초에 쓰는 ${s1(WRITE_SECONDS)}초가 더해져요.`,
        `Put the estimates next to the requirements. A red triangle in the table marks one that breaks. At $${fmt(PLAIN.cost)} a month, the cost is ${TIMES_OVER} times the $${NEED.cost} limit. The first text takes ${s1(PLAIN.first)} seconds, a little over ${NEED.first}. The answer is shown only once it's finished, so ${s1(WRITE_SECONDS)} seconds of writing come on top of ${s1(firstAfter(READ_ALL))} of reading.`,
      ),
      T(
        `통과율은 곱셈으로 나오지 않아요. 이 설계를 간단히 만들어 평가 세트를 돌려 보니 ${PLAIN.passed}개가 통과해 ${PLAIN.rate}%였어요. 고객의 지난 주문은 상품 페이지에 없어서 "${COMPARE.ko}" 문항 하나를 틀렸어요.`,
        `You can't get a pass rate by multiplying. The owner built a rough version, ran the eval set, and ${PLAIN.passed} items passed, or ${PLAIN.rate}%. The one that failed was "${COMPARE.en}" The product page doesn't have the customer's past orders.`,
      ),
      T(
        `비용의 차이가 가장 크니 비용부터 고쳐요. ${fmt(PLAIN.cost)}달러 가운데 ${READ_SHARE}%인 ${fmt(PLAIN.readCost)}달러가 읽기 비용이에요. 답을 아무리 짧게 줄여도 요구 사항을 지킬 수 없어요. 읽는 비용을 줄이는 구성 요소가 필요해요.`,
        `Cost is the furthest off, so fix that first. Of the $${fmt(PLAIN.cost)}, $${fmt(PLAIN.readCost)} is reading, or ${READ_SHARE}%. However short you make the answers, you won't get near the limit. What you need is a part that cuts the cost of reading.`,
      ),
    ],
    changes: [
      T('- 표: 가장 단순한 설계의 한 달', '- Table: a month with no parts'),
      T('+ 표: 요구 사항과 현재 값', '+ Table: needed and now'),
      T(`+ 지표 칩: 첫 글자까지 ${s1(PLAIN.first)}초, 통과율 ${PLAIN.rate}%`, `+ Metric chips: ${s1(PLAIN.first)} s to first text, pass rate ${PLAIN.rate}%`),
    ],
    metrics: chips({ questions: QUESTIONS, r: PLAIN, bad: brokenOf(PLAIN) }),
    scene: { entities: stage({ design: designOf(), cards: { against: againstCard(PLAIN) } }), ...all('s3') },
  },
  {
    short: T('이유에 맞는 구성 요소', 'The right part'),
    chapter: 'solution',
    title: T('못 지킨 이유에 맞는 구성 요소를 골라요', 'Choose the part that fits the cause'),
    body: [
      T(
        `모델을 그대로 두고 읽는 비용을 줄이는 구성 요소는 앞에서 두 가지를 배웠어요. "${CACHE.title.ko}" 레슨의 캐시는 읽은 계산 결과를 저장해 두고, 똑같은 앞부분이 곧 다시 오면 꺼내 쓰는 방법이에요. 여기서는 상품마다 글이 달라요. 상품 ${fmt(PRODUCTS)}개에 질문이 고르게 오면 같은 상품의 질문은 ${EVERY_HOURS}시간에 한 번 와요. 캐시는 ${KEPT}분이면 사라지니, 저장하는 요금만 더 들어 ${fmt(CACHED_COST)}달러로 늘어나요. 그래서 넣지 않아요.`,
        `Earlier lessons covered two parts that cut the cost of reading without changing the model. The cache from "${CACHE.title.en}" stores the work of reading and uses it again if the same front comes back soon. Here, the text is different for every product. Spread the questions evenly over ${fmt(PRODUCTS)} products, and one about the same product comes along every ${EVERY_HOURS} hours. The cache expires in ${KEPT} minutes, so you'd only pay extra to store it, and the bill would grow to $${fmt(CACHED_COST)}. The cache stays out.`,
      ),
      T(
        `"${VECTOR.title.ko}" 레슨의 검색은 이 문제에 맞아요. 질문에 맞는 리뷰 ${PICKED}개만 골라 넣으면 질문 하나에 읽는 글이 ${fmt(READ_ALL)}토큰에서 ${fmt(READ_PICKED)}토큰으로 줄어요. 검색에 ${s1(SEARCH_SECONDS)}초가 들지만 읽기가 ${s1(firstAfter(READ_ALL))}초에서 ${s1(firstAfter(READ_PICKED))}초로 줄어서, 첫 글자까지는 ${s1(SEARCHED.first)}초로 요구 사항을 지켜요. 한 달 비용은 ${fmt(SEARCHED.cost)}달러로 줄었지만 ${NEED.cost}달러는 아직 넘어요.`,
        `Search, from "${VECTOR.title.en}," does fit. Pick out only the ${PICKED} reviews that match the question, and each question means reading ${fmt(READ_PICKED)} tokens instead of ${fmt(READ_ALL)}. Searching takes ${s1(SEARCH_SECONDS)} seconds, but reading drops from ${s1(firstAfter(READ_ALL))} seconds to ${s1(firstAfter(READ_PICKED))}, so the first text now shows up at ${s1(SEARCHED.first)} seconds and meets the requirement. The monthly cost falls to $${fmt(SEARCHED.cost)}, still over the $${NEED.cost} limit.`,
      ),
      T(
        `평가 세트를 다시 돌려 보니 통과율은 ${PLAIN.rate}%에서 ${SEARCHED.rate}%로 내려갔어요. "${COUNTING.ko}" 같은 질문은 리뷰를 모두 읽어야 답할 수 있거든요. 요구 사항이 ${NEED.rate}%이니 아직은 괜찮아요.`,
        `Run the eval set again, and the pass rate has slipped from ${PLAIN.rate}% to ${SEARCHED.rate}%. A question like "${COUNTING.en}" can only be answered by reading them all. The requirement is ${NEED.rate}%, so that's still fine.`,
      ),
    ],
    forBuilders: T(
      `질문은 실제로 고르게 오지 않아요. 잘 팔리는 상품 몇 개에 몰린다면 그 상품에는 캐시가 맞을 수 있으니, 같은 상품의 질문이 다시 오는 간격을 재 보세요. 검색을 돌리는 비용은 모델 비용보다 작다고 보고 뺐어요. 검색을 넣으면 새 리뷰가 달릴 때마다 청크 저장소에 넣는 일이 더 큰 부담이에요. 모델은 리뷰를 모두 받아도 개수를 세는 일은 자주 틀려요. 개수를 묻는 질문까지 맞혀야 한다면 리뷰마다 "작게", "맞게", "크게" 가운데 하나를 미리 뽑아 두고("${STRUCTURED.title.ko}" 레슨) 코드로 세세요.`,
      `Questions don't really arrive evenly. If they pile up on a few best sellers, a cache may pay off for those, so measure how soon a question about the same product comes back. The cost of running the search is left out here as small next to the model's. The bigger effort is adding every new review to the chunk store. Even with every review in front of it, a model often gets a count wrong. If counting questions have to pass, extract "small, true to size, large" from each review ahead of time ("${STRUCTURED.title.en}") and let code do the counting.`,
    ),
    changes: [
      T('+ 검색: 점선에서 실제 요소로(좁은 화면에서는 상품 페이지가 있던 자리에)', '+ Search: the outline becomes real (on narrow screens, in the place of the product page)'),
      T('- 상품 페이지 → 큰 모델: 상품 글 전부', '- Product page → big model: all the text'),
      T('+ 상품 페이지 → 검색: 질문(넓은 화면에서만), 검색 → 큰 모델: 고른 글(점 하나)', '+ Product page → search: question (wide screens only), search → big model: picked text (one dot)'),
      T('- 표: 요구 사항과 현재 값', '- Table: needed and now'),
      T('+ 표: 한 달 비용', '+ Table: monthly cost'),
      T(`~ 지표 칩: 월 비용 ${fmt(SEARCHED.cost)}달러, 첫 글자까지 ${s1(SEARCHED.first)}초, 통과율 ${SEARCHED.rate}%`, `~ Metric chips: $${fmt(SEARCHED.cost)} a month, ${s1(SEARCHED.first)} s to first text, pass rate ${SEARCHED.rate}%`),
    ],
    // 아직 예산을 넘지만 3,312달러에서 줄어든 값이라 "나빠짐" 표시는 사실과 다르다. 그래서 본문으로만 말한다
    metrics: chips({ questions: QUESTIONS, r: SEARCHED }),
    scene: { entities: stage({ design: designOf({ search: true }), cards: { ways: waysCard } }), ...picked('s5') },
  },
  {
    short: T('모델 나눠 쓰기', 'Which model'),
    chapter: 'tradeoff',
    title: T('모델을 바꾸면 비용은 줄지만 통과율도 떨어져요', 'A cheaper model lowers the pass rate too'),
    body: [
      T(
        `비용을 더 줄이려고 이번에는 모델을 바꿔 봐요. 작은 모델은 요금이 큰 모델의 ${PRICE_CUT}분의 1이에요. 모두 작은 모델이 답하면 ${fmt(SMALL_ONLY.cost)}달러로 예산 안에 들지만, 통과율이 ${SMALL_ONLY.rate}%로 떨어져요. "${WEIGHING.ko}"처럼 여러 조건을 함께 따지는 ${kindCount('weigh')}문항을 더 틀렸어요. 통과율을 먼저 지키기로 했으니 이대로는 쓸 수 없어요.`,
        `To bring the cost down further, try a different model. The small model costs one-fifth as much as the big one. If it answers everything, the month comes to $${fmt(SMALL_ONLY.cost)}, well within budget, but the pass rate falls to ${SMALL_ONLY.rate}%. It misses ${kindCount('weigh') === 4 ? 'four' : kindCount('weigh')} more items that weigh several things at once, like "${WEIGHING.en}" Pass rate was agreed to come first, so this won't do.`,
      ),
      T(
        `그래서 "${MODELS.title.ko}" 레슨의 라우터를 둬요. 라우터는 질문을 먼저 읽고 어려운 ${HARD_SHARE}%만 큰 모델로 보내요. 그림의 점은 이제 하나가 질문 하나라, 열 개 가운데 셋이 큰 모델로 가요. 고른 리뷰도 함께 가지만 그리지 않았어요. 라우터가 어려운 질문을 놓치지 않는다고 보면, 한 달 ${fmt(SPLIT.cost)}달러에 통과율은 ${SPLIT.rate}% 그대로예요.`,
        `So add the router from "${MODELS.title.en}." It reads each question first and sends only the hard ${HARD_SHARE}% to the big model. Each dot in the picture is now one question, so three out of ten go to the big model. The picked reviews go along too, but they aren't drawn. Assuming the router doesn't miss any hard questions, the month costs $${fmt(SPLIT.cost)} and the pass rate stays at ${SPLIT.rate}%.`,
      ),
      T(
        `비용과 통과율은 지켰지만 라우터가 질문을 분류하는 데 ${s1(ROUTER_SECONDS)}초가 더 들어요. 큰 모델로 가는 질문은 첫 글자까지가 ${s1(SEARCHED.first)}초에서 ${s1(SPLIT.first)}초로 늘어, 지키던 요구 사항 하나를 다시 못 지키게 됐어요.`,
        `Cost and pass rate both meet their requirements now, but routing takes ${s1(ROUTER_SECONDS)} seconds. For questions that go to the big model, the wait for the first text grows from ${s1(SEARCHED.first)} seconds to ${s1(SPLIT.first)}. A requirement that was met is broken again.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('구성 요소를 하나 더할 때마다 요구 사항 세 가지를 모두 다시 재요.', 'Every time you add a part, measure all three requirements again.'),
    },
    forBuilders: T(
      `한 달 비용은 큰 모델 ${Math.round((SEARCHED.cost * HARD_SHARE) / 100)}달러, 작은 모델 ${Math.round((SMALL_ONLY.readCost + SMALL_ONLY.writeCost) * (1 - HARD_SHARE / 100))}달러, 라우터 ${Math.round(SPLIT.routerCost)}달러예요. 평가 세트를 실제 질문과 같은 비율로 모았기 때문에 어려운 문항의 비율을 그대로 썼어요. 어려운 사례를 일부러 많이 넣은 세트라면 대화 기록에서 비율을 따로 세어야 해요. 예산이 통과율보다 먼저인 기능이라면 작은 모델 하나가 맞는 설계일 수도 있어요.`,
      `The month breaks down into $${Math.round((SEARCHED.cost * HARD_SHARE) / 100)} for the big model, $${Math.round((SMALL_ONLY.readCost + SMALL_ONLY.writeCost) * (1 - HARD_SHARE / 100))} for the small one and $${Math.round(SPLIT.routerCost)} for routing. The share of hard questions comes straight from the eval set, because its items were collected in the same proportions as real questions. If yours has extra hard cases on purpose, count the share from your logs instead. For a feature where budget comes before pass rate, the small model alone could be the right design.`,
    ),
    changes: [
      T('+ 라우터 · 작은 모델: 점선에서 실제 요소로', '+ Router and small model: the outlines become real'),
      T('- 검색 → 큰 모델: 고른 글', '- Search → big model: picked text'),
      T(`+ 검색 → 라우터: 질문 ${DOTS}개, 라우터 → 큰 모델: ${HARD_DOTS}개, 라우터 → 작은 모델: ${DOTS - HARD_DOTS}개`, `+ Search → router: ${DOTS} questions, router → big model: ${HARD_DOTS}, router → small model: ${DOTS - HARD_DOTS}`),
      T(`~ 상품 페이지 → 검색: 질문 ${DOTS}개(넓은 화면에서만)`, `~ Product page → search: ${DOTS} questions (wide screens only)`),
      T('- 표: 한 달 비용', '- Table: monthly cost'),
      T('+ 표: 모델마다 비용 · 통과율', '+ Table: cost and pass rate'),
      T(`~ 지표 칩: 월 비용 ${fmt(SPLIT.cost)}달러, 첫 글자까지 ${s1(SPLIT.first)}초`, `~ Metric chips: $${fmt(SPLIT.cost)} a month, ${s1(SPLIT.first)} s to first text`),
    ],
    metrics: chips({ questions: QUESTIONS, r: SPLIT, bad: brokenOf(SPLIT) }),
    scene: { entities: stage({ design: designOf({ search: true, model: 'split' }), cards: { models: modelsCard } }), ...split('s6') },
  },
  {
    short: T('늘어난 대기 시간', 'The wait again'),
    chapter: 'solution',
    title: T('늘어난 대기 시간은 스트리밍으로 줄여요', 'Stream the answer to bring the wait back down'),
    body: [
      T(
        `큰 모델로 가는 질문의 ${s1(SPLIT.first)}초가 어디에 드는지 나눠 봐요. 검색 ${s1(SEARCH_SECONDS)}초, 분류 ${s1(ROUTER_SECONDS)}초, 읽기 ${s1(firstAfter(READ_PICKED))}초, 쓰기 ${s1(WRITE_SECONDS)}초예요. 가장 긴 것은 쓰기예요. 지금은 답을 다 쓴 뒤에야 보여 주니, 고객은 모델이 쓰는 동안에도 빈 화면을 봐요.`,
        `For a question that goes to the big model, see where the ${s1(SPLIT.first)} seconds go: ${s1(SEARCH_SECONDS)} on search, ${s1(ROUTER_SECONDS)} on routing, ${s1(firstAfter(READ_PICKED))} on reading and ${s1(WRITE_SECONDS)} on writing. Writing takes the longest. The answer is shown only when it's finished, so the customer looks at a blank screen the whole time it's being written.`,
      ),
      T(
        `그래서 "${STREAMING.title.ko}" 레슨에서 배운 스트리밍을 더해요. 모델이 쓰는 대로 보여 주면 첫 글자가 ${s1(DONE.first)}초에 떠요. 답은 여전히 ${s1(SPLIT.first)}초에 끝나고, 비용도 통과율도 그대로예요.`,
        `So add streaming, from "${STREAMING.title.en}." Show the text as it's written, and it starts to appear at ${s1(DONE.first)} seconds. The answer still ends at ${s1(SPLIT.first)}, and neither the cost nor the pass rate changes.`,
      ),
      T(
        `그 레슨에서는 답이 짧으면 스트리밍을 해도 차이가 작다고 했어요. 여기서 줄어든 시간도 ${s1(WRITE_SECONDS)}초뿐이에요. 하지만 요구 사항이 ${NEED.first}초라서 이 ${s1(WRITE_SECONDS)}초에 따라 지키느냐 못 지키느냐가 갈려요. 구성 요소가 쓸모 있는지는 요구 사항에 따라 달라져요.`,
        `That lesson said streaming matters less for short answers, and here too it saves only ${s1(WRITE_SECONDS)} seconds. But with a requirement of ${NEED.first} seconds, those ${s1(WRITE_SECONDS)} seconds decide whether you meet it. Whether a part is worth adding depends on the requirement.`,
      ),
    ],
    forBuilders: T(
      `스트리밍을 하면 답을 보여 주기 전에 전체를 검사할 수 없어요. 검사가 꼭 필요한 기능이라면 검색과 분류를 동시에 실행하는 방법도 있어요. 둘은 서로의 결과를 기다리지 않으니 ${s1(ROUTER_SECONDS)}초가 줄어 ${s1(SPLIT.first - ROUTER_SECONDS)}초로도 요구 사항을 지켜요.`,
      `Once you stream, you can't check the whole answer before showing it. If your feature needs that check, there's another way: run the search and the router side by side. Neither waits for the other's result, so you save ${s1(ROUTER_SECONDS)} seconds, and ${s1(SPLIT.first - ROUTER_SECONDS)} seconds also meets the requirement.`,
    ),
    changes: [
      T('+ 상품 페이지에 배지: 스트리밍(넓은 화면에서만)', '+ Badge on the product page: streaming (wide screens only)'),
      T('- 표: 모델마다 비용 · 통과율', '- Table: cost and pass rate'),
      T('+ 타임라인: 질문 하나의 시간(첫 글자가 뜨는 시점 표시)', '+ Timeline: one question (with a mark where the first text appears)'),
      T(`~ 지표 칩: 첫 글자까지 ${s1(DONE.first)}초`, `~ Metric chip: ${s1(DONE.first)} s to first text`),
    ],
    metrics: chips({ questions: QUESTIONS, r: DONE }),
    scene: { entities: stage({ design: CHOSEN, cards: { timeline } }), ...split('s7') },
  },
  {
    short: T('넣지 않은 구성 요소', 'Left out'),
    chapter: 'technique',
    title: T('요구 사항을 모두 지키면 구성 요소를 더 넣지 않아요', 'Once every requirement is met, stop adding parts'),
    body: [
      T(
        `요구 사항 옆에 현재 값을 다시 적으니 세 가지 모두 체크 표시예요. 한 달 ${fmt(DONE.cost)}달러, 첫 글자까지 ${s1(DONE.first)}초, 통과율 ${DONE.rate}%예요. 그러면 여기서 멈춰요. 구성 요소가 하나 늘면 만들고 관리할 것도, 고장 날 곳도 하나 늘어요.`,
        `Put the current numbers next to the requirements again, and all three have a check mark: $${fmt(DONE.cost)} a month, ${s1(DONE.first)} seconds to first text, a pass rate of ${DONE.rate}%. So stop here. Each part you add is one more thing to build and look after, and one more place for something to go wrong.`,
      ),
      T(
        `주문을 조회하는 도구는 뺐어요. 도구가 있으면 "${COMPARE.ko}"에도 답할 수 있지만, ${ITEMS.length}문항 가운데 하나를 위해 고객의 주문까지 다뤄야 해요. 에이전트로 만들지도 않았어요. 할 일이 늘 찾고, 분류하고, 답하는 순서로 같아서 모델이 다음 할 일을 고를 필요가 없어요.`,
        `A tool to look up orders stays out. With it, the feature could answer "${COMPARE.en}" But that's one item in ${ITEMS.length}, and it would mean handling customers' orders. It isn't built as an agent, either. The work is always the same: search, route, answer. There's no next step for a model to choose.`,
      ),
      T(
        '포기한 것도 적어 둬요. 리뷰 개수를 묻는 질문은 틀리고, 통과율은 요구 사항에 딱 맞아 여유가 없어요. 요구 사항에 적지 않은 것은 아직 아무도 따져 보지 않았어요. 할인 행사로 질문이 한꺼번에 몰리는 날이 그런 예예요. 행사를 하기 전에 요구 사항에 한 줄 더 적고 다시 계산해요.',
        "Write down what you gave up, too. Questions that count reviews fail, and the pass rate barely meets the requirement, with nothing to spare. And nobody has looked at anything that isn't in the requirements, such as a sale day when questions pour in all at once. Before running a sale, add a line for it and work through the numbers again.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('넣은 구성 요소마다 "이게 없으면 어느 요구 사항을 못 지키나"에 답할 수 있어야 해요.', 'For every part you keep, you should be able to name the requirement that would break without it.'),
    },
    forBuilders: T(
      `문항 ${ITEMS.length}개로 잰 ${DONE.rate}%는 크게 달라질 수 있어요. 한 문항만 더 틀려도 ${ONE_MORE_MISS}%가 되니, 출시하기 전에 문항을 늘려 다시 재세요("${EVALS.title.ko}" 레슨). 리뷰에는 숨은 지시가 섞일 수도 있어요("${INJECTION.title.ko}" 레슨). 이 기능에는 도구가 없어 피해가 작지만, 그런 리뷰가 든 문항도 더해서 재 보세요. 행사가 시작된 1분에 하루 질문의 8%가 온다면 ${fmt(RUSH_MINUTE.questions)}개예요. 작은 모델은 분류 요청 ${fmt(RUSH_MINUTE.questions)}개와 쉬운 질문 ${fmt(RUSH_MINUTE.small - RUSH_MINUTE.questions)}개, 모두 ${fmt(RUSH_MINUTE.small)}개를 받아요. "${LIMITS.title.ko}" 레슨처럼 한도가 1분에 ${fmt(RUSH_MINUTE.limit)}개라면 크게 넘어요. 그때는 한도를 올려 받거나 대신 쓸 모델이 필요해요.`,
      `A pass rate of ${DONE.rate}% measured on ${ITEMS.length} items can swing a lot. One more miss makes it ${ONE_MORE_MISS}%, so add items and measure again before you launch ("${EVALS.title.en}"). Reviews can also carry hidden instructions ("${INJECTION.title.en}"). With no tools, this feature can't do much damage, but add items with reviews like that and measure those too. If 8% of a day's questions come in the first minute of a sale, that's ${fmt(RUSH_MINUTE.questions)}. The small model would get ${fmt(RUSH_MINUTE.questions)} routing requests plus ${fmt(RUSH_MINUTE.small - RUSH_MINUTE.questions)} easy questions, ${fmt(RUSH_MINUTE.small)} in all. With the limit of ${fmt(RUSH_MINUTE.limit)} a minute from "${LIMITS.title.en}," that's far too many. You'd need a higher limit or a backup model.`,
    ),
    changes: [
      T('- 타임라인: 질문 하나의 시간', '- Timeline: one question'),
      T('+ 표: 요구 사항과 현재 값(셋 모두 체크)', '+ Table: needed and now (three check marks)'),
    ],
    metrics: chips({ questions: QUESTIONS, r: DONE }),
    scene: { entities: stage({ design: CHOSEN, cards: { against: againstCard(DONE) } }), ...split('s7') },
  },
  {
    short: T('질문 수가 바뀌면', 'More or fewer'),
    chapter: 'insight',
    title: T('하루 질문 수가 바뀌면 설계도 바뀌어요', 'Change the number of questions, and the design changes'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 "${VOLUME_LABEL.ko}" 막대를 옮겨 보세요. 요구 사항 세 가지는 그대로 두고, 세 가지를 다 지키는 가장 단순한 설계를 그려요. ${fmt(VOLUMES[0])}개면 리뷰를 모두 넣어도 ${fmt(FEW.cost)}달러라 검색도 라우터도 필요 없어요. 스트리밍만 하면 돼요. 통과율은 ${FEW.rate}%로 오히려 더 높아요. ${fmt(VOLUMES[1])}개면 검색 하나로 충분해요.`,
        `In Try it, under the picture, move "${VOLUME_LABEL.en}." The three requirements stay the same, and the picture shows the simplest design that meets them all. At ${fmt(VOLUMES[0])} a day, even with every review included the cost is $${fmt(FEW.cost)}, so there's no need for search or a router. Streaming is enough, and the pass rate is higher, at ${FEW.rate}%. At ${fmt(VOLUMES[1])}, search alone does it.`,
      ),
      T(
        `${fmt(MANY)}개면 검색과 라우터, 스트리밍을 다 넣어도 ${fmt(resultOf({ design: CHOSEN, questions: MANY }).cost)}달러예요. 통과율을 포기하고 작은 모델만 써도 ${fmt(SMALL_MANY.cost)}달러예요. 지금 고른 구성 요소를 그대로 쓰면 예산에 맞지 않아요. 이럴 때는 구성 요소를 더 찾기 전에 부탁한 사람에게 돌아가요. 질문이 늘어난 만큼 예산을 늘릴지, 이 기능을 둘 상품을 줄일지 함께 정해요.`,
        `At ${fmt(MANY)}, the cost is $${fmt(resultOf({ design: CHOSEN, questions: MANY }).cost)} even with search, the router and streaming all in place. Give up on the pass rate and use only the small model, and it's still $${fmt(SMALL_MANY.cost)}. With these parts as they are, it doesn't fit the budget. When that happens, go back to the people who asked before you look for more parts. Decide together whether the budget should grow with the questions, or whether fewer products should have the feature.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('큰 서비스의 설계를 그대로 따라 하면, 나에게는 없는 문제를 푸는 구성 요소까지 관리하게 돼요.', "Copy the design of a much bigger service, and you end up looking after parts that solve problems you don't have."),
    },
    forBuilders: T(
      `설계가 바뀌는 지점을 미리 계산해 두세요. 이 예시에서 검색 하나로 예산을 지키는 것은 하루 ${fmt(upTo(SEARCHED))}개쯤까지, 구성 요소 셋으로 지키는 것은 ${fmt(upTo(DONE))}개쯤까지예요. 하루 질문 수에 알림을 걸어 두면, 예산을 넘기 전에 다시 설계할 때를 알 수 있어요.`,
      `Work out ahead of time where the design has to change. In this example, search alone stays within budget up to about ${fmt(upTo(SEARCHED))} questions a day, and all three parts up to about ${fmt(upTo(DONE))}. Put an alert on daily questions, and you'll know it's time to redesign before you go over budget.`,
    ),
    changes: [
      T(`+ 직접 해 보기: ${VOLUME_LABEL.ko}(처음 ${fmt(QUESTIONS)}개)`, `+ Try it: ${VOLUME_LABEL.en.toLowerCase()} (starts at ${fmt(QUESTIONS)})`),
      T('- 표: 요구 사항과 현재 값', '- Table: needed and now'),
      T('+ 표: 고른 질문 수에 넣은 구성 요소와 요구 사항 세 가지', '+ Table: parts and the three requirements at your number'),
      T('~ 구성 요소 · 선 · 지표 칩: 고른 질문 수에 맞춰 바뀜', '~ Parts, lines and metric chips: follow your number'),
    ],
    metrics: volumeView(VOLUME_START).metrics,
    scene: volumeView(VOLUME_START).scene,
    control: { type: 'slider', id: 'volume', label: VOLUME_LABEL, min: 0, max: VOLUMES.length - 1, step: 1, initial: VOLUME_START, format: (v) => count(VOLUMES[v]) },
    view: volumeView,
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('요구 사항에서 설계로', 'From requirements to design'),
    body: [
      T(
        `상품 담당자는 "${WISH.ko}" 해 달라고 부탁했어요. 이 말을 하루 질문 ${fmt(QUESTIONS)}개에 한 달 ${NEED.cost}달러, 첫 글자까지 ${NEED.first}초, 통과율 ${NEED.rate}%로 바꾸자 구성 요소를 고를 수 있게 됐어요.`,
        `The product team asked for something "${WISH.en.toLowerCase()}." Once that became ${fmt(QUESTIONS)} questions a day, $${NEED.cost} a month, ${NEED.first} seconds to first text and a pass rate of ${NEED.rate}%, it was possible to choose parts.`,
      ),
      T(
        '구성 요소가 없는 설계부터 어림하고, 차이가 가장 큰 요구 사항부터 이유를 찾아 구성 요소를 하나씩 더했어요. 더할 때마다 세 가지를 다시 재고, 모두 지키게 되자 멈췄어요. 다른 기능을 만들 때도 같은 순서로 시작할 수 있어요.',
        'We estimated a design with no parts, found out why the worst requirement broke, and added parts one at a time. After each one we measured all three again, and once they were all met, we stopped. You can start in the same order with any other feature.',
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
      : {
          kind: 'tip',
          text: T(
            '지금 만들려는 기능이 하루 몇 번 쓰일지와 요구 사항 세 가지를 적어 보세요. 숫자로 적지 못한 줄부터 물어보세요.',
            "For the feature you're about to build, write down how often it will be used in a day, then three requirements. Start by asking about any line you can't put a number on.",
          ),
        },
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('~ 모든 선: 흐름 없이', '~ All lines: nothing moving'),
      T('- 표: 고른 질문 수에 넣은 구성 요소와 요구 사항 세 가지', '- Table: parts and the three requirements at your number'),
      T('+ 표: 요구 사항에서 설계로', '+ Table: from requirements to design'),
    ],
    metrics: chips({ questions: QUESTIONS, r: DONE }),
    scene: { entities: stage({ design: CHOSEN, cards: { recap: recapCard } }), links: SPLIT_LINKS, flows: [] },
  },
]

export const requirementsToDesign: Lesson = {
  id: 'requirements-to-design',
  title: T('요구 사항에서 설계로', 'From requirements to design'),
  summary: T(
    '"빠르고 싸고 정확하게" 해 달라는 부탁을 숫자로 바꾸고, 지키지 못한 요구 사항에 맞는 구성 요소만 하나씩 더해요.',
    'Turn a vague wish into numbers, then add only the parts that fix what breaks.',
  ),
  minutes: 10,
  level: 'advanced',
  track: 'builder',
  metrics: [
    { id: 'questions', label: T('하루 질문', 'Questions a day'), icon: 'chat' },
    { id: 'cost', label: T('월 비용(예시)', 'Monthly cost'), icon: 'coins' },
    { id: 'first', label: T('첫 글자까지', 'Time to first text'), icon: 'clock' },
    { id: 'rate', label: T('통과율', 'Pass rate'), icon: 'gauge' },
  ],
  legend: ['prompt', 'chunk'],
  legendNames: { prompt: T('질문', 'Question'), chunk: T('상품 글(점 하나가 1,000토큰쯤)', 'Product text (a dot is about 1,000 tokens)') },
  goals: [
    { text: T('말로 된 부탁을 잴 수 있는 숫자로 바꿀 수 있어요', 'Turn a vague wish into numbers you can measure'), step: 2 },
    { text: T('가장 단순한 설계로 어림해 어느 요구 사항을 못 지키는지 찾을 수 있어요', 'Estimate the simplest design and find which requirement breaks'), step: 4 },
    { text: T('못 지킨 이유에 맞는 구성 요소를 고를 수 있어요', 'Choose a part that fits the cause'), step: 5 },
    { text: T('넣지 않을 구성 요소와 그 이유를 말할 수 있어요', 'Say which parts to leave out, and why'), step: 8 },
    { text: T('질문 수가 바뀔 때 설계가 어떻게 달라지는지 설명할 수 있어요', 'Explain how the design changes with the number of questions'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_37 = { NEXT_READY, PLAIN, SEARCHED, SMALL_ONLY, SPLIT, DONE, DOTS, HARD_DOTS, upTo }
