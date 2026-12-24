// 20강: 벡터 검색(개발자 과정의 두 번째 레슨). 설계는 docs/lessons/20-vector-search.md(이야기, 숫자, 장면, 10단계)에, 글 규칙은 docs/writing.md 7.20절과 7.22절에 있다.
// 지난 레슨에서 챗봇은 질문과 가장 가까운 청크 3개를 가져왔다. 이 레슨에서는 얼마나 가까운지를 재는 법(임베딩과 거리)과, 청크가 200만 개일 때 빨리 고르는 법(구역만 재는 근사 검색)을 본다.
// 숫자는 예시다. 점, 거리, 순위, 구역, 재현율, 시간, 가져온 토큰은 lib/vectors.ts에서 센다
import type { BarItem, BarsEntity, BubbleEntity, DeviceEntity, Flow, Link, MapDot, MapEntity, PanelEntity, Placement, Scene, StoreEntity, Text } from '../../engine/types'
import { askBurst, bubble, fmt, model as shopModel, packetsOf, T } from '../lib'
import {
  barP,
  CHUNK_DOTS,
  type ChunkDot,
  distanceOf,
  distText,
  fetchedTokens,
  GRID,
  measuredIds,
  msText,
  NAMED,
  type Point,
  probeOrder,
  QUESTIONS,
  rankOf,
  recallOf,
  searchExact,
  searchMs,
  searchRegions,
  STORE,
  VECTOR_EVAL,
} from '../lib/vectors'
import { HEADER_TOKENS, INSTRUCTION_TOKENS } from '../lib/chunks'
import { nextLessonMeta, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const Q = QUESTIONS.wide
const Q2 = QUESTIONS.number
const NEED = VECTOR_EVAL[0].needed
const NEED2 = VECTOR_EVAL[1].needed
/** 지난 레슨의 가져올 개수 */
const FETCH = 3
/** 7, 8, 9단계에서 재는 구역 수 */
const PROBES = 2
const dot = (id: string) => NAMED.find((d) => d.id === id)!
const ids = (ds: { id: string }[]) => ds.map((d) => d.id)
const d1 = (id: string, q: Point = Q) => distText(distanceOf(dot(id), q))

const EXACT3 = searchExact({ query: Q, k: FETCH })
const ONE3 = searchRegions({ query: Q, k: FETCH, probes: 1 })
const TWO3 = searchRegions({ query: Q, k: FETCH, probes: PROBES })
const NUM3 = searchRegions({ query: Q2, k: FETCH, probes: PROBES })
/** 겨울 신발 질문에서 패딩 슬립온의 순위(정확 검색). 6단계 목록의 놓친 줄에 쓴다 */
const D_RANK = rankOf({ query: Q, id: 'D' })
/** 번호 질문에서 패딩 슬립온의 순위(정확 검색, 지도 점 47개 가운데) */
const D_RANK2 = rankOf({ query: Q2, id: 'D' })

const pct = (r: number) => `${Math.round(r * 100)}%`
/** 정확 검색이 구역 두 개보다 몇 배 걸리는지("8분의 1")와 1단계에서 늦어지는 시간(초). 모두 lib의 시간에서 계산한다 */
const TIMES = Math.round(searchMs({ chunks: STORE.big }) / searchMs({ chunks: STORE.big, probes: PROBES }))
const LATE_S = searchMs({ chunks: STORE.big }) / 1000
const MS = {
  now: msText(searchMs({ chunks: STORE.now })),
  big: msText(searchMs({ chunks: STORE.big })),
  one: msText(searchMs({ chunks: STORE.big, probes: 1 })),
  two: msText(searchMs({ chunks: STORE.big, probes: PROBES })),
}
const RECALL = {
  exact: recallOf({ fetched: EXACT3, needed: NEED }),
  one: recallOf({ fetched: ONE3, needed: NEED }),
  two: recallOf({ fetched: TWO3, needed: NEED }),
  number: recallOf({ fetched: NUM3, needed: NEED2 }),
}
const TOKENS = { three: fetchedTokens(TWO3), one: fetchedTokens(ONE3), number: fetchedTokens(NUM3) }

/** 직접 해 보기: 가져올 개수 */
const KS = [1, 3, 5, 10] as const
type K = (typeof KS)[number]
const atK = (k: K) => {
  const got = searchRegions({ query: Q, k, probes: PROBES })
  return { got, tokens: fetchedTokens(got), recall: recallOf({ fetched: got, needed: NEED }), right: NEED.every((id) => got.some((d) => d.id === id)) }
}

/** 마지막 버튼의 다음 레슨(개발자 과정에서는 같은 모듈의 하이브리드 검색과 재순위화). 9단계 팁도 이 레슨을 가리킨다 */
const NEXT_READY = nextReadyLessonMeta({ id: 'vector-search', track: 'builder' })!
/** 목록의 바로 다음 레슨(준비 여부와 상관없이) */
export const NEXT = nextLessonMeta('vector-search')!

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')
const STORY = {
  ask: VECTOR_EVAL[0].ask,
  right: T(
    '스노 부츠와 패딩 슬립온이 발볼 넓게 나왔어요. 스노 부츠는 반 치수 크게, 패딩 슬립온은 정사이즈로 고르세요.',
    'The snow boots and the padded slip-ons both run wide. Go half a size up for the boots and true to size for the slip-ons.',
  ),
  missing: T('스노 부츠가 발볼 넓게 나왔어요. 반 치수 크게 고르세요.', 'The snow boots run wide. Go half a size up.'),
  number: VECTOR_EVAL[1].ask,
  notFound: T('말씀하신 상품 번호를 찾지 못했어요. 상담원에게 연결해 드릴게요.', "I couldn't find that product number. Let me connect you to an agent."),
}
const MISSING_NAME = T('빠진 답', 'Missing part')
const NOT_FOUND_NAME = T('못 찾음', 'Not found')

const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const tokensOf = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const msOf = (s: string) => T(`${s}밀리초`, `${s} ms`)
const nameOf = (id: string) => dot(id).name!
const BIG = T('200만', '2 million')
const STORE_NAME = {
  now: T(`청크 저장소 · ${STORE.now}개`, `Chunk store · ${STORE.now}`),
  big: T(`청크 저장소 · ${BIG.ko} 개`, `Chunk store · ${BIG.en}`),
}
const MAP_NAME = T('청크 지도', 'Chunk map')
/** 4단계부터는 저장소가 무대에서 빠지므로 지도 이름에 청크 수를 함께 적는다 */
const MAP_SIZE_NAME = {
  now: T(`${MAP_NAME.ko} · ${STORE.now}개`, `${MAP_NAME.en} · ${STORE.now}`),
  big: T(`${MAP_NAME.ko} · ${BIG.ko} 개`, `${MAP_NAME.en} · ${BIG.en}`),
}
export const K_LABEL = T('가져올 개수', 'Chunks to fetch')
const LIST_TITLE = T('가까운 순서', 'Closest first')
/** 구역을 재는 단계의 목록 이름. 잰 구역 안에서의 순서라는 것을 밝힌다 */
const regionTitle = (n: number) => T(`구역 ${n}개에서 가까운 순서`, `Closest in ${n} region${n > 1 ? 's' : ''}`)

// ── 자리 ──────────────────────────────────────────────────
// 지난 레슨의 무대를 잇는다. 모델은 가운데 앞, 저장소는 오른쪽 뒤, 휴대폰은 왼쪽 앞(넓은 배치만)에 둔다.
// 띠(자주 묻는 질문) 자리에는 청크 지도를 둔다(N5 예시의 자리). 순위 목록은 넓은 배치에서 오른쪽 위에 떠 있고, 좁은 배치에서는 아래 줄의 카드 하나다.
// 좁은 배치에서는 한 단계에 큰 카드를 하나만(목록 아니면 말풍선) 둔다. 그래서 8, 9단계의 답 말풍선은 넓은 배치에만 있다

const AT: Record<string, Placement> = {
  map: { wide: [30, -330], tall: [10, -50] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [335, 355] },
  store: { wide: [-300, 60], tall: [420, 160] },
  phone: { wide: [-40, 480], tall: [-10, 200] },
  list: { wide: [0.2, 0.3], tall: [0.1, 9.9] },
  ask: { wide: [2.8, 4.6], tall: [0.12, 7.6] },
  answer: { wide: [7.6, 4.4], tall: [0.12, 8.6] },
  panel: { wide: [0.2, 0.3], tall: [0.12, 8.6] },
}
export const MAP_SIZE = { wide: 290, tall: 210 }

// ── 지표 ──────────────────────────────────────────────────
// 가져온 양(지난 레슨과 같은 이름), 검색 시간, 재현율. 저장소의 크기는 저장소 이름(1~3단계)과 지도 이름(4단계부터), 본문에 적는다

type Tone = 'good' | 'bad'
type ChipIn = { fetched?: number | null; ms?: string | null; recall?: number | null; tones?: { fetched?: Tone; ms?: Tone; recall?: Tone } }
const chips = ({ fetched = null, ms = null, recall = null, tones = {} }: ChipIn): Metrics => ({
  fetched: fetched === null ? null : { value: tokensOf(fetched), ...(tones.fetched ? { tone: tones.fetched } : {}) },
  time: ms === null ? null : { value: msOf(ms), ...(tones.ms ? { tone: tones.ms } : {}) },
  recall: recall === null ? null : { value: pct(recall), ...(tones.recall ? { tone: tones.recall } : {}) },
})
const noChips: Metrics = { fetched: null, time: null, recall: null }

// ── 그림 요소 ─────────────────────────────────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone, only: 'wide' }
const model = { ...shopModel, at: AT.model }
const store = (size: 'now' | 'big'): StoreEntity => ({ kind: 'store', label: STORE_NAME[size], role: 'data', at: AT.store })

const askBubble = ({ text, only }: { text: Text; only?: 'wide' }): BubbleEntity => ({
  ...bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 210, tall: 330 }, at: AT.ask }),
  ...(only ? { only } : {}),
})

// ── 지도 ──────────────────────────────────────────────────

const QID = 'q'
const Q2ID = 'q2'
const ALL_IDS = CHUNK_DOTS.map((d) => d.id)

/** 지도의 점. 넓은 배치에서 이름 13개가 한데 몰리지 않도록, 그 단계에서 이름을 다는 점에만 이름을 넣는다 */
const dotsOf = (labels: string[]): MapDot[] => [
  { id: QID, label: T('질문', 'Question'), ...Q },
  { id: Q2ID, label: T('질문', 'Question'), ...Q2 },
  ...CHUNK_DOTS.map((d: ChunkDot): MapDot => ({ id: d.id, x: d.x, y: d.y, ...(d.name && labels.includes(d.id) ? { label: d.name } : {}) })),
]

type MapIn = {
  query?: typeof QID | typeof Q2ID
  labels?: string[]
  near?: string[]
  focus?: string
  dim?: true
  reach?: string
  /** 재는 구역 수. 재지 않은 점은 faint로 흐리게 한다. 보는 점(focus)은 놓친 것을 보여야 하므로 재지 않았어도 흐리게 하지 않는다 */
  probes?: number
  appear?: string[]
  lines?: MapEntity['lines']
  /** 이름에 붙일 청크 수 */
  size?: 'now' | 'big'
}
const chunkMap = ({ query, labels = [], near, focus, dim, reach, probes, appear, lines, size }: MapIn): MapEntity => {
  const qp = query === Q2ID ? Q2 : Q
  const measured = probes ? measuredIds({ query: qp, probes }) : ALL_IDS
  return {
    kind: 'map',
    label: size ? MAP_SIZE_NAME[size] : MAP_NAME,
    dots: dotsOf(labels),
    domain: { x: [0, 10], y: [0, 10] },
    size: MAP_SIZE,
    at: AT.map,
    shown: [...(query ? [query] : []), ...ALL_IDS],
    ...(query ? { query } : {}),
    ...(near ? { near } : {}),
    ...(focus ? { focus } : {}),
    ...(dim ? { dim } : {}),
    ...(reach && query ? { reach: { from: query, to: reach } } : {}),
    ...(probes ? { regions: { cols: GRID, rows: GRID, lit: probeOrder(qp).slice(0, probes) }, faint: ALL_IDS.filter((id) => !measured.includes(id) && id !== focus) } : {}),
    ...(appear ? { appear } : {}),
    ...(lines ? { lines } : {}),
  }
}

// ── 순위 목록 ─────────────────────────────────────────────

const row = ({ id, q: qp = Q, mark, text }: { id: string; q?: Point; mark?: 'hit' | 'miss'; text?: Text }): BarItem => {
  const d = distanceOf(dot(id), qp)
  return { id, label: nameOf(id), p: barP(d), text: text ?? T(distText(d), distText(d)), ...(mark ? { mark } : {}) }
}
const markOf = ({ id, fetched, needed }: { id: string; fetched: string[]; needed: string[] }): 'hit' | 'miss' | undefined =>
  needed.includes(id) ? (fetched.includes(id) ? 'hit' : 'miss') : undefined

const list = (over: Partial<BarsEntity> & { items: BarItem[] }): BarsEntity => ({
  kind: 'bars',
  title: LIST_TITLE,
  // 가져올 개수가 10일 때 목록이 휴대폰과 말풍선을 덮지 않도록 넓은 배치도 5줄까지만 보인다(넘는 줄은 "외 n")
  maxRows: { wide: 5, tall: 5 },
  at: AT.list,
  ...over,
})

// ── 선과 흐름 ─────────────────────────────────────────────

const askLink: Link = {
  from: 'phone',
  to: 'model',
  fromAnchor: { side: 'right', at: 0.65 },
  toAnchor: { side: 'bottom', at: 0.5 },
  via: { wide: [[330, 355]] },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}
const writeLink: Link = { from: 'model', to: 'phone', fromAnchor: { side: 'bottom', at: 0.15 }, toAnchor: { side: 'right', at: 0.25 }, via: { wide: [[291, 315]] } }
/** 1단계: 지난 레슨처럼 저장소에서 바로 */
const storeFetch: Link = { from: 'store', to: 'model', fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.8 } }, toAnchor: { roof: 0.7 }, over: { wide: 40, tall: 18 } }
/**
 * 4단계부터: 지도에서 고른 청크를 모델로 보낸다.
 * 넓은 배치는 다리 선이다. 앞 변 가운데서 오르면 선이 판 윗면을 꿰뚫어 보여서, 지도 판의 왼쪽 모서리(앞 변의 끝)에서 올라 모델 지붕에 내려앉게 했다.
 * 좁은 배치는 다리 선이 지도 옆면을 지나서 바닥 선으로 바꿨다. 지도 오른쪽 변에서 무대 오른쪽으로 돌아 모델 오른쪽 변으로 간다. 지도 이름 라벨과 겹치므로 선 이름은 달지 않는다
 */
const mapFetch: Link = {
  from: 'map',
  to: 'model',
  fromAnchor: { wide: { roof: 0, across: 1 }, tall: { side: 'right', at: 0.5 } },
  toAnchor: { wide: { roof: 0.7 }, tall: { side: 'right', at: 0.5 } },
  via: { tall: [[500, 70], [500, 435]] },
  over: { wide: 0, tall: false },
}
/** 2단계: 저장소의 청크마다 임베딩을 만들어 지도에 놓는다 */
const embedLink: Link = { from: 'store', to: 'map', fromAnchor: { wide: { side: 'right', at: 0.3 }, tall: { side: 'top', at: 0.5 } }, toAnchor: { wide: { side: 'bottom', at: 0.15 }, tall: { side: 'right', at: 0.6 } }, label: T('임베딩', 'embedding'), labelOnly: 'wide' }

/** 답의 토큰 수(예시). 쓰기 묶음의 패킷 수를 정한다 */
const ANSWER_TOKENS = { missing: 20, right: 40, notFound: 25 }

type Chatbot = { flows: Flow[]; live: NonNullable<BubbleEntity['live']> }
const chatbot = ({ count, answer, key, route = 'fetch' }: { count: number; answer: keyof typeof ANSWER_TOKENS; key: string; route?: string }): Chatbot => {
  const n = packetsOf(ANSWER_TOKENS[answer])
  const ask0: Flow = { ...askBurst(4), id: `ask${key}` }
  const fetch: Flow = { id: `fetch${key}`, route: [route], kind: 'chunk', mode: 'burst', count, gap: 40, after: ask0.id }
  const write: Flow = { id: `write${key}`, route: ['write'], kind: 'token', mode: 'burst', count: n, gap: 34, after: fetch.id }
  return { flows: [ask0, fetch, write], live: { flow: write.id, from: 0, over: n } }
}

const reply = ({ answer, live, only }: { answer: keyof typeof ANSWER_TOKENS; live: Chatbot['live']; only?: 'wide' }): BubbleEntity => {
  const bad = answer !== 'right'
  const name = answer === 'missing' ? MISSING_NAME : answer === 'notFound' ? NOT_FOUND_NAME : null
  return {
    ...bubble({
      from: 'ai',
      name: name ? T(`${CHATBOT.ko} · ${name.ko}`, `${CHATBOT.en} · ${name.en}`) : CHATBOT,
      text: answer === 'missing' ? STORY.missing : answer === 'notFound' ? STORY.notFound : STORY.right,
      maxWidth: { wide: 240, tall: 330 },
      at: AT.answer,
      live,
    }),
    ...(bad ? { tone: 'bad' as const } : {}),
    ...(only ? { only } : {}),
  }
}

// ── 8단계: 가져올 개수 ────────────────────────────────────

const isK = (v: ControlValue): v is string => typeof v === 'string' && KS.some((k) => String(k) === v)

export const kView = (value: ControlValue) => {
  const k: K = isK(value) ? (Number(value) as K) : 3
  const r = atK(k)
  const got = ids(r.got)
  // 좁은 배치의 무대에 목록과 모델 이름이 함께 들도록 줄은 가져올 개수와 4 가운데 큰 수만큼 둔다. 1이나 3이면 가져온 줄 아래에 선을 긋고, 5나 10이면 보이는 줄을 모두 가져온다(넘는 줄은 "외 n")
  const rows = searchRegions({ query: Q, k: Math.max(4, k), probes: PROBES })
  const bot = chatbot({ count: Math.min(k, 5), answer: r.right ? 'right' : 'missing', key: `-k${k}`, route: 'fetch' })
  const scene: Scene = {
    entities: {
      phone,
      ask: askBubble({ text: STORY.ask, only: 'wide' }),
      // 5나 10이면 가까운 점이 굵어져 빈자리가 없고 이름 하나만 달아도 질문 점을 덮으므로, 이름은 가져올 개수가 3 이하일 때만 단다(이름은 목록에 있다)
      map: chunkMap({ query: QID, labels: k > FETCH ? [] : got, near: got, probes: PROBES, reach: got[got.length - 1], size: 'big' }),
      model,
      list: list({
        title: T(`구역 ${PROBES}개 · ${K_LABEL.ko} ${k}`, `${PROBES} regions · fetching ${k}`),
        numbered: true,
        ...(k < 4 ? { cutAfter: k } : {}),
        // 320 무대에서 모델 이름을 덮지 않도록, 가져올 개수 10의 목록은 좁은 배치에서 4줄만 보인다(넘는 줄은 "외 n")
        ...(k > 5 ? { maxRows: { wide: 5, tall: 4 } } : {}),
        items: rows.map((d) => row({ id: d.id, mark: markOf({ id: d.id, fetched: got, needed: NEED }) })),
      }),
      answer: reply({ answer: r.right ? 'right' : 'missing', live: bot.live, only: 'wide' }),
    },
    links: { ask: askLink, fetch: mapFetch, write: writeLink },
    flows: bot.flows,
  }
  // 좋아짐/나빠짐은 처음 값(3)과 비교한다
  const tones: ChipIn['tones'] = k === 1 ? { fetched: 'good', recall: 'bad' } : k > 3 ? { fetched: 'bad' } : {}
  const slip = nameOf('D')
  const announce = T(
    `${K_LABEL.ko} ${k}. 가져온 양 ${fmt(r.tokens)}토큰, 재현율 ${pct(r.recall)}. ${r.right ? `답에 ${slip.ko}이 들어 있어요` : `답에서 ${slip.ko}이 빠졌어요`}.`,
    `Chunks to fetch: ${k}. ${fmt(r.tokens)} tokens fetched, recall ${pct(r.recall)}. The answer ${r.right ? 'includes' : 'leaves out'} the ${slip.en.toLowerCase()}.`,
  )
  return { scene, metrics: chips({ fetched: r.tokens, ms: MS.two, recall: r.recall, tones }), announce }
}

// ── 10단계 요약표 ─────────────────────────────────────────

const recap: PanelEntity = {
  kind: 'panel',
  title: T('벡터 검색', 'Vector search'),
  lines: [
    { label: T('임베딩', 'Embedding'), value: T('청크와 질문을 같은 모델로', 'Same model for chunks and questions'), word: true },
    { label: T('거리', 'Closeness'), value: T('짧을수록 뜻이 비슷해요', 'Shorter distance is closer'), word: true },
    { label: T('정확 검색', 'Exact search'), value: T(`모두 재요, ${MS.big}밀리초`, `Measures all, ${MS.big} ms`), word: true },
    { label: T('근사 검색', 'Approximate search'), value: T(`구역 ${PROBES}개만 재요, ${MS.two}밀리초`, `Measures ${PROBES} regions, ${MS.two} ms`), word: true },
    { label: K_LABEL, value: T(`${FETCH}개, ${fmt(TOKENS.three)}토큰`, `${FETCH}, ${fmt(TOKENS.three)} tokens`), word: true },
  ],
  width: { wide: 330, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 단계 ──────────────────────────────────────────────────

const FIRST = (() => {
  const bot = chatbot({ count: FETCH, answer: 'right', key: '', route: 'fetch' })
  return {
    // 답 말풍선까지 두면 320 무대에서 모델과 저장소 이름이 말풍선에 가려서, 좁은 배치에는 질문 말풍선만 둔다(답은 본문에 적었다)
    entities: { phone, ask: askBubble({ text: STORY.ask }), store: store('big'), model, answer: reply({ answer: 'right', live: bot.live, only: 'wide' }) },
    links: { ask: askLink, fetch: storeFetch, write: writeLink },
    flows: bot.flows,
  } satisfies Scene
})()

const NUMBER = (() => {
  const got = ids(NUM3)
  const bot = chatbot({ count: FETCH, answer: 'notFound', key: '-number' })
  const lines = [{ from: Q2ID, to: 'D', text: d1('D', Q2) }]
  return {
    entities: {
      phone,
      ask: askBubble({ text: STORY.number, only: 'wide' }),
      // 발볼 청크 셋과 패딩 슬립온(보는 점)이 질문 점 둘레에 모여 있어서, 이름을 달면 질문 점이나 패딩 슬립온을 덮는다. 그래서 청크 이름은 달지 않는다(이름과 순위는 목록에 있다)
      map: chunkMap({ query: Q2ID, near: got, focus: 'D', probes: PROBES, reach: got[got.length - 1], appear: [Q2ID], lines, size: 'big' }),
      model,
      list: list({
        title: regionTitle(PROBES),
        cutAfter: FETCH,
        items: [...got.map((id) => row({ id, q: Q2 })), row({ id: 'D', q: Q2, mark: 'miss', text: T(`${D_RANK2}위 · ${d1('D', Q2)}`, `#${D_RANK2} · ${d1('D', Q2)}`) })],
      }),
      answer: reply({ answer: 'notFound', live: bot.live, only: 'wide' }),
    },
    links: { ask: askLink, fetch: mapFetch, write: writeLink },
    flows: bot.flows,
  } satisfies Scene
})()

const steps: Step[] = [
  {
    short: T(`${LATE_S}초 늦음`, 'Slow start'),
    chapter: 'problem',
    title: T(`청크 ${BIG.ko} 개에서는 답이 ${LATE_S}초 늦게 시작해요`, `With ${BIG.en} chunks, the answer starts ${LATE_S} seconds late`),
    body: [
      T(
        `지난 레슨에서 챗봇은 질문과 가장 가까운 청크 ${FETCH}개를 저장소에서 가져와 모델에 넣었어요. 저장소에 든 청크는 ${STORE.now}개였어요.`,
        `In the last lesson, the chatbot fetched the ${FETCH} chunks closest to the question from the store and sent them to the model. The store held ${STORE.now} chunks.`,
      ),
      T(
        `쇼핑몰이 여러 판매자가 들어오는 신발 오픈마켓으로 커져서, 입점 상품 ${fmt(STORE.marketProducts)}개의 설명과 후기를 저장소에 넣어요. 후기에는 "발볼이 넓게 나왔어요" 같은 글이 많아서 발 모양을 묻는 질문에 답하기 좋아요. 상품마다 청크가 ${STORE.perProduct}개쯤 나와서, 저장소의 청크는 ${BIG.ko} 개쯤으로 늘어요.`,
        `The shop grows into a shoe marketplace, and the descriptions and reviews of ${fmt(STORE.marketProducts)} listed products go into the store. Reviews often say things like "these run wide," which helps with questions about fit. Each product makes about ${STORE.perProduct} chunks, so the store grows to about ${BIG.en} chunks.`,
      ),
      T(
        `한 고객이 <b>${q(STORY.ask).ko}</b>라고 물었어요. 답은 맞게 왔어요. 그런데 가까운 ${FETCH}개를 고르려고 질문과 청크 ${BIG.ko} 개의 거리를 하나씩 재면 ${MS.big}밀리초가 걸려서, 답의 첫 글자가 ${LATE_S}초 늦게 떠요. 이 레슨의 수는 모두 설명을 위한 예시예요.`,
        `A customer asked, <b>${q(STORY.ask).en}</b> The answer was correct. But measuring the question against all ${BIG.en} chunks, one by one, to pick the closest ${FETCH} takes ${MS.big} ms, so the first word of the answer shows up ${LATE_S} seconds late. All the numbers in this lesson are examples.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('청크를 고르는 일은 모델이 읽기 전에 끝나야 해서, 고르는 시간이 그대로 기다리는 시간에 더해져요.', 'Picking the chunks has to finish before the model starts reading, so the time it takes adds straight onto the wait.'),
    },
    forBuilders: T(
      '이 레슨의 시간은 청크 하나를 재는 데 1마이크로초(청크 1,000개에 1밀리초)가 걸린다고 정하고, 하나씩 차례로 잴 때 걸리는 시간을 계산한 예시예요. 실제 시간은 하드웨어, 임베딩의 숫자 개수, 라이브러리에 따라 크게 달라져요. 청크를 고르는 시간과 모델의 첫 토큰까지의 시간을 따로 기록하고, p50과 p95(100번 가운데 50번, 95번이 이 안에 끝나는 시간)로 나눠 봐요.',
      "The times in this lesson assume 1 microsecond to measure one chunk (1 ms per 1,000 chunks), done one by one in the simplest way. Real times vary a lot with the hardware, the size of the embeddings and the library. Log the time to pick chunks separately from the time to the model's first token, and look at p50 and p95 (the times that 50 and 95 out of 100 runs finish within).",
    ),
    changes: [
      T("+ 고객의 휴대폰 · 청크 저장소 · 모델", "+ The customer's phone · chunk store · model"),
      T(`+ 저장소 이름: 청크 ${BIG.ko} 개`, `+ Store label: ${BIG.en} chunks`),
      T('+ 말풍선: 고객의 질문, 챗봇의 답', "+ Bubbles: the customer's question, and the chatbot's answer"),
      T('+ 휴대폰 → 모델: 질문, 저장소 → 모델: 챗봇이 가져온 청크, 모델 → 휴대폰: 답 토큰', '+ Phone → model: question, store → model: chunks the chatbot fetched, model → phone: answer tokens'),
    ],
    metrics: chips({ fetched: TOKENS.three, ms: MS.big, tones: { ms: 'bad' } }),
    scene: FIRST,
  },
  {
    short: T('임베딩', 'Embeddings'),
    chapter: 'setup',
    title: T('청크마다 지도 위의 자리를 정해요', 'Give each chunk a place on a map'),
    body: [
      T(
        '임베딩 모델은 글 하나를 받아 숫자 목록 하나를 내놓아요. 이 목록을 임베딩이라고 부르고, 수학에서는 벡터라고 불러요. 그래서 임베딩으로 가까운 청크를 고르는 방법을 벡터 검색이라고 해요. 임베딩 모델은 답을 쓰는 모델과 따로 돌아가고, 크기도 대개 더 작아요.',
        "An embedding model takes a piece of text and returns a list of numbers. That list is called an embedding, and in math it's called a vector. So picking close chunks by their embeddings is called vector search. The embedding model runs separately from the model that writes answers, and it's often smaller.",
      ),
      T(
        `다섯 번째 레슨의 단어 지도처럼, 뜻이 비슷한 글은 임베딩도 비슷해서 지도에서 가까이 놓여요. 실제 임베딩은 숫자가 수백에서 수천 개라 그대로 그릴 수 없어서, 그림은 평면에 옮긴 예시예요. 오픈마켓 상품을 넣기 전인 지난 레슨의 저장소(청크 ${STORE.now}개)로 먼저 봐요. 그 가운데 ${CHUNK_DOTS.length}개를 점으로 그렸어요.`,
        `As with the word map in the fifth lesson, text with similar meaning gets similar embeddings and lands close together on the map. Real embeddings hold hundreds to thousands of numbers and can't be drawn as they are, so the picture is an example flattened onto a plane. We start with the store from the last lesson (${STORE.now} chunks), before the marketplace goes in. The map shows ${CHUNK_DOTS.length} of them as dots.`,
      ),
    ],
    callout: { kind: 'tip', text: T('임베딩은 청크를 저장소에 넣을 때 한 번만 만들어 둬요.', 'Embeddings are made once, when chunks go into the store.') },
    forBuilders: T(
      '임베딩의 숫자 개수(차원)는 모델마다 다르고, 흔히 수백에서 수천이에요. 평면 그림은 차원이 많은 공간을 평면에 옮긴 것이라, 그림의 거리와 실제 거리는 조금 다를 수 있어요. 머리글까지 함께 임베딩할지도 평가 세트로 재 보고 골라요.',
      'The number of values in an embedding (its dimension) depends on the model, often hundreds to thousands. A flat picture squeezes that space onto a plane, so distances in the picture can differ a little from real ones. Whether to embed the header along with the chunk is also something to measure on the eval set.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '- The phone and bubbles, and the phone → model and model → phone lines'),
      T(`+ 청크 지도: 점 ${CHUNK_DOTS.length}개`, `+ Chunk map: ${CHUNK_DOTS.length} dots`),
      T('+ 저장소 → 지도: 임베딩', '+ Store → map: embedding'),
      T(`~ 저장소 이름: 청크 ${STORE.now}개(오픈마켓 상품을 넣기 전)`, `~ Store label: ${STORE.now} chunks (before the marketplace)`),
    ],
    metrics: noChips,
    scene: {
      entities: { map: chunkMap({ appear: ALL_IDS }), store: store('now'), model },
      links: { embed: embedLink },
      flows: [{ id: 'embed', route: ['embed'], kind: 'chunk', mode: 'burst', count: 5, gap: 40 }],
    },
  },
  {
    short: T('질문 점', 'Question point'),
    chapter: 'insight',
    title: T('질문도 같은 지도의 점이 돼요', 'The question becomes a point on the same map'),
    body: [
      T(
        '질문이 오면 챗봇은 같은 임베딩 모델로 질문의 임베딩을 만들어요. 질문도 지도 위의 점 하나가 되고, 그림의 마름모가 그 질문 점이에요.',
        'When a question comes in, the chatbot makes its embedding with the same embedding model. The question becomes one more point on the map, and the diamond in the picture is that question point.',
      ),
      T(
        '질문 점 둘레에는 겨울 신발이나 발 모양을 다룬 청크가 모여 있어요. 멀리 있는 점은 배송, 결제, 선물 포장처럼 다른 내용을 다룬 청크예요.',
        'Around the question point sit chunks about winter shoes and fit. The dots farther away are chunks about other things, like delivery, payment and gift wrapping.',
      ),
    ],
    callout: { kind: 'warn', text: T('질문과 청크는 같은 임베딩 모델로 만들어야 같은 지도에 놓여요.', 'Questions and chunks only share a map when the same embedding model makes both.') },
    forBuilders: T(
      '임베딩 모델을 바꾸면 저장소의 청크 전체를 다시 임베딩해야 해요. 지난 레슨에서 나누는 법을 바꾸면 저장소를 다시 만들어야 했던 것과 같아요. 어떤 임베딩 모델을 쓸 때는 질문과 문서 앞에 서로 다른 접두어(prefix)를 붙여야 해요.',
      'Changing the embedding model means embedding every chunk in the store again. In the last lesson, changing how you split meant rebuilding the store in the same way. Some embedding models ask for a different prefix on questions and on documents.',
    ),
    changes: [
      T('+ 지도: 질문 점(마름모)', '+ Map: the question point (diamond)'),
      T('- 저장소 → 지도 선', '- The store → map line'),
    ],
    metrics: noChips,
    scene: { entities: { map: chunkMap({ query: QID, appear: [QID] }), store: store('now'), model }, links: {}, flows: [] },
  },
  {
    short: T('가까운 3개', 'Closest 3'),
    chapter: 'insight',
    title: T(`질문 점에서 가장 가까운 청크 ${FETCH}개를 가져와요`, `Fetch the ${FETCH} chunks closest to the question point`),
    body: [
      T(
        `챗봇은 질문 점과 청크 점 사이의 거리를 재고, 거리가 가장 짧은 청크 ${FETCH}개를 가져와요. 가까운 순서로 ${nameOf('A').ko}(${d1('A')}), ${nameOf('C').ko}(${d1('C')}), ${nameOf('D').ko}(${d1('D')})이에요.`,
        `The chatbot measures the distance between the question point and each chunk point, and fetches the ${FETCH} chunks with the shortest distance. In order, they're the ${nameOf('A').en.toLowerCase()} (${d1('A')}), the ${nameOf('C').en.toLowerCase()} (${d1('C')}) and the ${nameOf('D').en.toLowerCase()} (${d1('D')}).`,
      ),
      T(
        '임베딩을 원점에서 뻗은 화살표로 보고, 두 화살표가 이루는 각으로 얼마나 가까운지를 재기도 해요. 이 값을 코사인 유사도라고 하고, 실제로 흔히 써요. 화살표의 길이를 모두 1로 맞추면 코사인 유사도로 매긴 순서와 거리로 매긴 순서가 같아요.',
        "Picture each embedding as an arrow from the origin, and you can also measure closeness by the angle between two arrows. That's cosine similarity, and it's common. When every arrow has length 1, cosine similarity and distance put the chunks in the same order.",
      ),
      T(
        `${nameOf('C').ko}는 겨울 부츠라서 질문 점 가까이 있고, 발볼은 보통이에요. 평가 세트에는 이 질문에 필요한 청크로 ${nameOf('A').ko}와 ${nameOf('D').ko}을 적어 두었어요. 둘 다 와서 재현율은 ${pct(RECALL.exact)}이고, 청크 ${STORE.now}개를 모두 재도 ${MS.now}밀리초면 끝나요. 그림에서 옅게 그린 점은 거리를 쟀지만 가져오지 않은 청크예요.`,
        `The ${nameOf('C').en.toLowerCase()} are winter boots, so they sit near the question point, and their fit is regular. The eval set lists the ${nameOf('A').en.toLowerCase()} and the ${nameOf('D').en.toLowerCase()} as the needed chunks for this question. Both came back, so recall is ${pct(RECALL.exact)}, and measuring all ${STORE.now} chunks takes ${MS.now} ms. The faded dots in the picture were measured but not fetched.`,
      ),
    ],
    callout: { kind: 'insight', text: T('재현율은 질문에 필요한 청크 가운데 챗봇이 실제로 가져온 비율이에요.', 'Recall is the share of the needed chunks for this question that the chatbot fetched.') },
    forBuilders: T(
      '코사인 유사도는 두 임베딩의 내적을 두 길이의 곱으로 나눈 값이에요. 임베딩을 정규화(길이 1)해 두면 내적만 계산해도 같은 순서가 나와요. 평가 세트의 재현율은 질문마다 잰 값을 평균해서 봐요.',
      'Cosine similarity is the dot product of two embeddings divided by the product of their lengths. Normalize the embeddings to length 1 and the dot product alone gives the same order. On an eval set, average the recall over all the questions.',
    ),
    changes: [
      T('+ 지도: 가까운 3개(굵은 이름), 질문 점에서 세 번째 점까지 닿는 고리', '+ Map: the 3 closest (bold labels), and a ring from the question point out to the third'),
      T('+ 목록: 가까운 순서 3줄(필요한 청크에 체크)', '+ List: closest first, 3 rows (needed chunks checked)'),
      T('+ 지도 → 모델: 챗봇이 가져온 청크', '+ Map → model: chunks the chatbot fetched'),
      T('- 저장소(청크 수는 지도 이름에 적어요)', '- The store (the chunk count moves to the map label)'),
      T(`~ 지도 이름: 청크 ${STORE.now}개`, `~ Map label: ${STORE.now} chunks`),
    ],
    metrics: chips({ fetched: TOKENS.three, ms: MS.now, recall: RECALL.exact }),
    scene: {
      entities: {
        map: chunkMap({ query: QID, labels: ids(EXACT3), near: ids(EXACT3), dim: true, reach: 'D', size: 'now' }),
        model,
        list: list({ numbered: true, items: ids(EXACT3).map((id) => row({ id, mark: markOf({ id, fetched: ids(EXACT3), needed: NEED }) })) }),
      },
      links: { fetch: mapFetch },
      flows: [{ id: 'fetch4', route: ['fetch'], kind: 'chunk', mode: 'burst', count: FETCH, gap: 40 }],
    },
  },
  {
    short: T('다 재기', 'Measure all'),
    chapter: 'insight',
    title: T('청크가 많을수록 다 재는 데 오래 걸려요', 'The bigger the store, the longer measuring every chunk takes'),
    body: [
      T(
        `질문과 모든 청크의 거리를 재는 방법을 정확 검색이라고 불러요. 가장 가까운 청크를 빠짐없이 골라서 재현율은 ${pct(RECALL.exact)}예요.`,
        `Measuring the distance to every chunk is called exact search. It never misses the closest chunks, so recall is ${pct(RECALL.exact)}.`,
      ),
      T(
        `재는 시간은 청크 수만큼 늘어요. 청크 ${STORE.now}개는 ${MS.now}밀리초, 오픈마켓 상품을 더한 ${BIG.ko} 개는 ${MS.big}밀리초가 걸려요. 지도의 점은 그대로 두고 시간만 ${BIG.ko} 개를 기준으로 계산했어요.`,
        `The time grows with the number of chunks. ${STORE.now} chunks take ${MS.now} ms, and the ${BIG.en} chunks after the marketplace goes in take ${MS.big} ms. The dots on the map stay the same, and only the time is counted for ${BIG.en}.`,
      ),
    ],
    callout: { kind: 'insight', text: T('청크 수가 열 배가 되면 정확 검색의 시간도 열 배가 돼요.', 'Ten times the chunks means ten times the time for exact search.') },
    forBuilders: T(
      '실제 라이브러리는 많은 청크를 묶어서 한꺼번에 재므로, 이 예시에서 정한 속도(청크 하나에 1마이크로초)보다 훨씬 빨라요. 그래서 청크가 수십만에서 백만 개쯤까지는 정확 검색으로도 흔히 충분해요. 질문이 한꺼번에 몰리거나 청크가 그보다 많아지면 근사 검색을 써요. 정확 검색의 결과는 근사 검색이 얼마나 정확한지 볼 때 기준으로도 써요. 근사 검색이 정확 검색으로 찾은 가까운 청크를 얼마나 돌려주는지(recall@k)는 평가 세트 없이 정확 검색의 결과와 비교해서 재요. 이 레슨의 재현율은 이와 달리 평가 세트에 적어 둔 필요한 청크로 재는 값이에요.',
      'Real libraries measure many chunks together in batches, so they run far faster than the 1 microsecond per chunk in this example. That is why exact search is often enough up to a few hundred thousand or about a million chunks. When questions pile up at once or the store grows past that, use approximate search. Exact search results are also the baseline for checking approximate search. How many of the exact closest chunks approximate search returns (recall@k) is measured against exact search, with no eval set. The recall in this lesson is a different value, measured against the needed chunks in the eval set.',
    ),
    changes: [
      T('- 목록, 고리, 지도 → 모델 선', '- The list, the ring, and the map → model line'),
      T('~ 지도: 모든 점을 진하게(모두 재요)', '~ Map: every dot at full strength (all measured)'),
      T(`~ 지도 이름: 청크 ${BIG.ko} 개`, `~ Map label: ${BIG.en} chunks`),
      T(`~ 지표 칩: 검색 시간 ${MS.big}밀리초(나빠짐)`, `~ Metric chips: search time ${MS.big} ms (worse)`),
    ],
    metrics: chips({ fetched: TOKENS.three, ms: MS.big, recall: RECALL.exact, tones: { ms: 'bad' } }),
    scene: { entities: { map: chunkMap({ query: QID, size: 'big' }), model }, links: {}, flows: [] },
  },
  {
    short: T('구역', 'Regions'),
    chapter: 'technique',
    title: T('지도를 구역으로 나눠 질문의 구역만 재요', "Split the map into regions and measure only the question's region"),
    body: [
      T(
        `지도를 구역 ${GRID * GRID}개로 미리 나누고, 구역마다 어떤 청크가 들었는지 적어 둬요. 이렇게 미리 만들어 둔 구조를 색인이라고 불러요. 질문이 오면 질문 점이 든 구역의 청크만 재요. 청크의 일부만 재서 가까운 것을 고르는 방법을 근사 검색이라고 해요.`,
        `Split the map into ${GRID * GRID} regions ahead of time and note which chunks fall in each. A structure built ahead like this is called an index. When a question comes in, measure only the chunks in the question point's region. Picking close chunks by measuring only part of the store like this is approximate search.`,
      ),
      T(
        `구역 하나에는 전체 청크의 ${GRID * GRID}분의 1쯤이 들어 있어서, 검색 시간은 ${MS.one}밀리초로 줄어요. 그림에서는 구역을 같은 크기의 격자로 그렸지만, 실제 색인은 점이 모인 자리를 따라 구역을 나눠요.`,
        `Each region holds about 1/${GRID * GRID} of the chunks, so search time drops to ${MS.one} ms. The picture draws the regions as an even grid, and a real index splits regions along where the dots cluster.`,
      ),
      T(
        `${nameOf('D').ko}은 질문 점에서 세 번째로 가까워요(${d1('D')}). 그런데 구역 경계 너머에 있어서 재지 않았고, 가져온 ${FETCH}개는 ${ids(ONE3).map((id) => nameOf(id).ko).join(', ')}예요. 재현율은 ${pct(RECALL.one)}로 떨어졌어요. ${nameOf('B').ko}는 ${dot('B').tokens}토큰짜리 공지라서, 가져온 양은 ${fmt(TOKENS.one)}토큰으로 조금 늘었어요. 이번 그림에서 옅은 점은 재지 않은 청크예요.`,
        `The ${nameOf('D').en.toLowerCase()} are the third closest to the question point (${d1('D')}). But they sit across the region boundary, so they weren't measured, and the ${FETCH} fetched are the ${ids(ONE3).map((id) => nameOf(id).en.toLowerCase()).join(', the ').replace(/, the ([^,]+)$/, ' and the $1')}. Recall drops to ${pct(RECALL.one)}. The ${nameOf('B').en.toLowerCase()} is a ${dot('B').tokens}-token notice, so the tokens fetched rise a little to ${fmt(TOKENS.one)}. Now the faded dots are the chunks that weren't measured.`,
      ),
    ],
    callout: { kind: 'warn', text: T('구역 경계 너머의 청크는 가까워도 재지 않아서 놓쳐요.', 'Chunks across a region boundary go unmeasured and get missed, however close they are.') },
    forBuilders: T(
      `이 그림은 IVF(구역마다 중심점을 두고 청크를 묶는 색인)에 가까워요. 질문이 오면 구역 중심점 ${GRID * GRID}개까지의 거리를 먼저 재서 어느 구역을 잴지 골라요. 색인을 만드는 데도 시간과 메모리가 들어요.`,
      `This picture is close to IVF, an index that groups chunks around region centers. When a question comes in, it first measures the ${GRID * GRID} region centers and picks which regions to search. Building the index also takes time and memory.`,
    ),
    changes: [
      T(`+ 지도: 구역 ${GRID * GRID}개의 경계선, 질문 점의 구역을 옅게 칠함, 재지 않은 점은 흐리게`, `+ Map: lines for ${GRID * GRID} regions, the question's region shaded, unmeasured dots faded`),
      T(`+ 목록: 가져온 ${FETCH}개와 선 아래의 놓친 ${nameOf('D').ko}`, `+ List: the ${FETCH} fetched, and the missed ${nameOf('D').en.toLowerCase()} below the line`),
      T(`~ 지표 칩: 가져온 양 ${fmt(TOKENS.one)}토큰 · 검색 시간 ${MS.one}밀리초(좋아짐) · 재현율 ${pct(RECALL.one)}(나빠짐)`, `~ Metric chips: ${fmt(TOKENS.one)} tokens fetched · ${MS.one} ms (better) · recall ${pct(RECALL.one)} (worse)`),
    ],
    metrics: chips({ fetched: TOKENS.one, ms: MS.one, recall: RECALL.one, tones: { ms: 'good', recall: 'bad' } }),
    scene: {
      entities: {
        // 패딩 슬립온(보는 점)이 질문 점에 바짝 붙어 있어서, 어느 이름을 달아도 질문 점이나 패딩 슬립온을 덮는다. 그래서 청크 이름은 달지 않는다.
        // 이름과 순위는 목록에 모두 있고, 보는 점은 굵은 점으로 남는다
        map: chunkMap({ query: QID, near: ids(ONE3), focus: 'D', probes: 1, size: 'big' }),
        model,
        list: list({
          title: regionTitle(1),
          cutAfter: FETCH,
          // 패딩 슬립온 줄의 "3위 · 0.9"가 넓어서, 막대까지 두면 넓은 배치 가운데 가장 좁은 폭(600)에서 목록이 지도에 닿는다. 그래서 막대는 빼고 거리 글자만 둔다
          bars: false,
          // 패딩 슬립온은 재지 않아서 목록 순서에 들지 못했다. 이 줄에는 정확 검색의 순위를 적는다
          items: [...ids(ONE3).map((id) => row({ id, mark: markOf({ id, fetched: ids(ONE3), needed: NEED }) })), row({ id: 'D', mark: 'miss', text: T(`${D_RANK}위 · ${d1('D')}`, `#${D_RANK} · ${d1('D')}`) })],
        }),
      },
      links: { fetch: mapFetch },
      flows: [{ id: 'fetch6', route: ['fetch'], kind: 'chunk', mode: 'burst', count: FETCH, gap: 40 }],
    },
  },
  {
    short: T('구역 두 개', 'Two regions'),
    chapter: 'solution',
    title: T('구역 두 개를 재면 놓친 청크도 가져와요', 'Measuring two regions brings the missed chunk back'),
    body: [
      T(
        `이번에는 질문 점에서 중심이 가까운 구역 ${PROBES}개를 재요. ${nameOf('D').ko}이 가져온 ${FETCH}개에 들어와서, 재현율은 다시 ${pct(RECALL.two)}예요.`,
        `Measure the ${PROBES} regions whose centers are closest to the question point. The ${nameOf('D').en.toLowerCase()} are back among the ${FETCH} fetched, and recall is ${pct(RECALL.two)} again.`,
      ),
      T(
        `검색 시간은 ${MS.two}밀리초로, 정확 검색의 ${TIMES}분의 1 수준이에요. 표에는 지금까지 재 본 세 방법을 나란히 놓았어요.`,
        `Search time is ${MS.two} ms, 1/${TIMES} of the time exact search takes. The table lines up the three ways measured so far.`,
      ),
    ],
    table: {
      caption: T('찾는 법', 'Search method'),
      captionHidden: true,
      head: [T('찾는 법', 'Method'), T('검색 시간(밀리초)', 'Time (ms)'), T('재현율', 'Recall')],
      rows: [
        [T('정확 검색', 'Exact'), T(MS.big, MS.big), T(pct(RECALL.exact), pct(RECALL.exact))],
        [T('구역 1개', '1 region'), T(MS.one, MS.one), T(pct(RECALL.one), pct(RECALL.one))],
        [T(`구역 ${PROBES}개`, `${PROBES} regions`), T(MS.two, MS.two), T(pct(RECALL.two), pct(RECALL.two))],
      ],
    },
    callout: { kind: 'insight', text: T('재는 구역 수를 늘리면 재현율이 오르고 검색 시간도 늘어요.', 'Measuring more regions raises recall and adds search time.') },
    forBuilders: T(
      '실제 색인은 구역 수천 개 가운데 몇 개만 재서, 정확 검색보다 수십 배에서 수백 배 빨라요. IVF에서는 <code>nlist</code>(구역 수)와 <code>nprobe</code>(재는 구역 수)로 속도와 재현율의 균형을 맞춰요. HNSW(가까운 점끼리 이은 그래프를 따라가며 재는 색인)에서는 <code>ef_search</code>(따라가며 살필 후보 수)로 맞춰요. 근사 검색이 정확 검색의 결과를 얼마나 돌려주는지는 recall@k로 재요. 정확 검색의 결과와 비교하므로 평가 세트가 필요 없어요. 이 레슨의 재현율은 평가 세트에 적어 둔 필요한 청크로 재는 값이라, 둘을 따로 기록해요.',
      'A real index measures a few of thousands of regions and runs tens to hundreds of times faster than exact search. IVF sets this trade-off with <code>nlist</code> (number of regions) and <code>nprobe</code> (regions measured). HNSW, an index that walks a graph linking nearby points, sets it with <code>ef_search</code> (how many candidates it keeps while walking). How much of the exact search result approximate search returns is recall@k, measured against exact search with no eval set needed. The recall in this lesson is measured against the needed chunks in the eval set, so log the two separately.',
    ),
    changes: [
      T(`~ 지도: 구역 ${PROBES}개를 옅게 칠함`, `~ Map: ${PROBES} regions shaded`),
      T(`~ 목록: ${nameOf('D').ko}이 가져온 ${FETCH}개에 들어오고, ${nameOf('B').ko}는 빠짐`, `~ List: the ${nameOf('D').en.toLowerCase()} back among the ${FETCH}, the ${nameOf('B').en.toLowerCase()} out`),
      T('+ 설명 칸의 표: 찾는 법 셋', '+ A table in the side panel: three search methods'),
      T(`~ 지표 칩: 검색 시간 ${MS.two}밀리초(좋아짐) · 재현율 ${pct(RECALL.two)}`, `~ Metric chips: ${MS.two} ms (better) · recall ${pct(RECALL.two)}`),
    ],
    metrics: chips({ fetched: TOKENS.three, ms: MS.two, recall: RECALL.two, tones: { ms: 'good' } }),
    scene: {
      entities: {
        map: chunkMap({ query: QID, labels: ids(TWO3), near: ids(TWO3), probes: PROBES, reach: 'D', size: 'big' }),
        model,
        list: list({ title: regionTitle(PROBES), numbered: true, items: ids(TWO3).map((id) => row({ id, mark: markOf({ id, fetched: ids(TWO3), needed: NEED }) })) }),
      },
      links: { fetch: mapFetch },
      flows: [{ id: 'fetch7', route: ['fetch'], kind: 'chunk', mode: 'burst', count: FETCH, gap: 40 }],
    },
  },
  {
    short: K_LABEL,
    chapter: 'tradeoff',
    title: T('가져올 개수를 바꿔 봐요', 'Change the number of chunks to fetch'),
    body: [
      T(
        `그림 아래 직접 해 보기의 "${K_LABEL.ko}"에서 ${KS.join(', ')} 가운데 하나를 고를 수 있어요. 재는 구역은 그대로 ${PROBES}개예요.`,
        `In Try it, under the picture, you can set "${K_LABEL.en}" to ${KS.slice(0, -1).join(', ')} or ${KS[KS.length - 1]}. The search still covers ${PROBES} regions.`,
      ),
      T(
        `하나만 가져오면 ${nameOf('A').ko}만 와서 답에서 ${nameOf('D').ko}이 빠져요. 재현율은 ${pct(atK(1).recall)}, 가져온 양은 ${fmt(atK(1).tokens)}토큰이에요.`,
        `Fetch one, and only the ${nameOf('A').en.toLowerCase()} come back, so the answer leaves out the ${nameOf('D').en.toLowerCase()}. Recall is ${pct(atK(1).recall)}, with ${fmt(atK(1).tokens)} tokens fetched.`,
      ),
      T(
        `세 개면 필요한 두 청크가 다 와서 답이 맞아요. 다섯 개나 열 개면 답은 같고 가져온 양만 ${fmt(atK(5).tokens)}토큰, ${fmt(atK(10).tokens)}토큰으로 늘어요. 가져온 양에는 지난 레슨의 머리글(청크마다 ${HEADER_TOKENS}토큰)과 지시 ${INSTRUCTION_TOKENS}토큰이 들어 있어요.`,
        `With three, both needed chunks come back and the answer is right. With five or ten, the answer stays the same and the tokens fetched grow to ${fmt(atK(5).tokens)} and ${fmt(atK(10).tokens)}. The amount fetched includes the headers from the last lesson (${HEADER_TOKENS} tokens per chunk) and the ${INSTRUCTION_TOKENS}-token instruction.`,
      ),
    ],
    table: {
      caption: K_LABEL,
      captionHidden: true,
      head: [K_LABEL, T('가져온 토큰', 'Tokens'), T('답', 'Answer')],
      rows: KS.map((k) => {
        const r = atK(k)
        return [T(String(k), String(k)), T(fmt(r.tokens), fmt(r.tokens)), r.right ? T('맞는 답', 'Right') : MISSING_NAME]
      }),
    },
    callout: { kind: 'insight', text: T('가져올 개수가 적으면 필요한 청크를 놓치고, 많으면 답마다 넣는 토큰이 늘어요.', 'Fetch too few and you miss needed chunks; fetch too many and every answer carries more tokens.') },
    forBuilders: T(
      '가져올 개수는 흔히 <code>top_k</code>라는 이름의 설정이에요. 많이 가져오면 모델이 받는 글이 길어져서, 열세 번째 레슨에서 본 문제(가운데에 묻힌 내용)가 다시 생길 수 있어요. 많이 가져온 뒤 순서를 다시 매겨 앞의 몇 개만 넣는 방법도 있어요.',
      'The number of chunks to fetch is often a setting called <code>top_k</code>. Fetching many makes the model input longer, which can bring back the "lost in the middle" problem from the thirteenth lesson. Another approach fetches many, reorders them, and passes on only a few.',
    ),
    changes: [
      T('+ 휴대폰 · 말풍선(넓은 화면), 휴대폰 → 모델 선, 모델 → 휴대폰 선', '+ The phone and bubbles (wide screens), and the phone → model and model → phone lines'),
      T(`+ 직접 해 보기: ${K_LABEL.ko}(처음은 ${FETCH})`, `+ Try it: ${K_LABEL.en} (starts at ${FETCH})`),
      T('~ 목록 · 지도 · 말풍선 · 지표 칩: 고른 개수를 따라요(3일 때와 비교해 좋아짐 · 나빠짐)', '~ List, map, bubble and metric chips: follow the number you pick (better or worse compared with 3)'),
      T('+ 설명 칸의 표: 가져올 개수 넷', '+ A table in the side panel: four numbers to fetch'),
    ],
    control: { type: 'choice', id: 'k', label: K_LABEL, options: KS.map((k) => ({ value: String(k), label: T(String(k), String(k)) })), initial: String(FETCH) },
    view: kView,
    ...(() => {
      const v = kView(String(FETCH))
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('상품 번호', 'Product number'),
    chapter: 'problem',
    title: T('상품 번호로 물으면 맞는 청크를 찾지 못해요', "Ask by product number, and the closest chunks don't have it"),
    body: [
      T(
        `다른 고객이 <b>${q(STORY.number).ko}</b>라고 물었어요. 상품 번호 30412는 ${nameOf('D').ko}의 번호이고, ${nameOf('D').ko} 청크에 그대로 적혀 있어요.`,
        `Another customer asked, <b>${q(STORY.number).en}</b> The number 30412 belongs to the ${nameOf('D').en.toLowerCase()}, and it's written right there in their chunk.`,
      ),
      T(
        `임베딩은 글의 뜻을 숫자로 나타낸 것이라, 뜻이 거의 없는 번호는 점의 자리를 거의 바꾸지 못해요. 그래서 질문 점은 발볼을 다룬 청크들 사이에 놓였고, 다른 상품의 발볼 청크가 더 가까워요. 가까운 ${FETCH}개는 ${ids(NUM3).map((id) => nameOf(id).ko).join(', ')}이고, 어느 청크에도 30412는 없어요.`,
        `An embedding carries the meaning of the text, and a number has almost none, so it barely moves the point. The question point landed among the chunks about wide fit, and other products' wide-fit chunks are closer. The ${FETCH} closest are the ${ids(NUM3).map((id) => nameOf(id).en.toLowerCase()).join(', the ').replace(/, the ([^,]+)$/, ' and the $1')}, and none of them has 30412.`,
      ),
      T(
        `${nameOf('D').ko} 청크는 질문 점에서 ${d1('D', Q2)} 떨어져 있어서, 지도 점 ${CHUNK_DOTS.length}개 가운데 ${D_RANK2}위예요. 같은 구역에 있어서 재기는 했지만, 정확 검색으로 모두 재도 가져올 ${FETCH}개에 들지 못해요. 모델이 받은 글에 그 번호가 없어서, 챗봇은 상담원에게 연결하겠다고 답했어요. 재현율은 ${pct(RECALL.number)}예요.`,
        `The ${nameOf('D').en.toLowerCase()} chunk is ${d1('D', Q2)} away from the question point, number ${D_RANK2} of the ${CHUNK_DOTS.length} dots on the map. It sits in the same region and was measured, but even exact search, measuring everything, leaves it outside the chunks fetched. The text the model got had no such number, so the chatbot handed the customer to an agent. Recall is ${pct(RECALL.number)}.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `열네 번째 레슨의 출처 대조처럼 글자를 비교하는 검색을 벡터 검색과 함께 쓰는 방법은 개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요.`,
        `Mixing in the exact-text match from the fourteenth lesson is covered in the next lesson on the Builders path, "${NEXT_READY.title.en}."`,
      ),
    },
    forBuilders: T(
      '벡터 검색은 상품 번호, 주문 번호, 드문 단어, 새 상품 이름을 흔히 놓쳐요. 글자가 같은 청크를 찾는 키워드 검색(BM25)을 함께 쓰거나, 지난 레슨처럼 상품 번호를 메타데이터(<code>product_id</code>)로 저장해 두고 번호가 정확히 같은 청크만 골라요.',
      'Vector search often misses product numbers, order numbers, rare words and new product names. Run keyword search (BM25), which finds chunks with the same characters, alongside it, or store the product number as metadata (<code>product_id</code>) and filter on it exactly, the same way as the metadata in the last lesson.',
    ),
    changes: [
      T(`- 직접 해 보기: ${K_LABEL.ko}`, `- Try it: ${K_LABEL.en}`),
      T('~ 말풍선: 번호 질문과 챗봇의 못 찾음 답(넓은 화면)', "~ Bubbles: the number question and the chatbot's not-found answer (wide screens)"),
      T('~ 지도: 발볼 청크 둘레의 번호 질문 점, 그 구역 둘, 번호 질문 점 → 패딩 슬립온의 거리 선', '~ Map: the number question point among the wide-fit chunks, its two regions, and a distance line to the padded slip-ons'),
      T(`~ 목록: 가까운 ${FETCH}개와 선 아래의 놓친 ${nameOf('D').ko}`, `~ List: the ${FETCH} closest, and the missed ${nameOf('D').en.toLowerCase()} below the line`),
      T(`~ 지표 칩: 재현율 ${pct(RECALL.number)}(나빠짐)`, `~ Metric chips: recall ${pct(RECALL.number)} (worse)`),
    ],
    metrics: chips({ fetched: TOKENS.number, ms: MS.two, recall: RECALL.number, tones: { recall: 'bad' } }),
    scene: NUMBER,
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('벡터 검색', 'Vector search'),
    body: [
      T(
        `청크 ${BIG.ko} 개를 모두 재자 답이 ${MS.big}밀리초 늦게 시작했어요. 지도를 구역으로 나누고 구역 ${PROBES}개만 재자 ${MS.two}밀리초로 줄었고, 재현율은 ${pct(RECALL.two)} 그대로였어요.`,
        `Measuring all ${BIG.en} chunks made the answer start ${MS.big} ms late. Splitting the map into regions and measuring only ${PROBES} cut that to ${MS.two} ms, with recall still at ${pct(RECALL.two)}.`,
      ),
      T(
        '가져올 개수는 필요한 청크를 놓치지 않으면서 토큰이 지나치게 늘지 않는 선에서 골라요. 상품 번호처럼 뜻이 없는 글자는 벡터 검색으로 찾기 어려워요.',
        "Pick the number of chunks to fetch so needed chunks aren't missed and tokens don't pile up. Text with no meaning, like a product number, is hard to pick by closeness.",
      ),
      T('재는 구역 수와 가져올 개수는 평가 세트로 재 보고 골라요.', 'Try different numbers of regions measured and chunks to fetch on the eval set before you choose.'),
    ],
    callout: {
      kind: 'next',
      text: T(
        `개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`,
        `On the Builders path, the next lesson is "${NEXT_READY.title.en}."`,
      ),
    },
    forBuilders: T(
      '실제 서비스에서는 임베딩 모델, 색인, 재는 구역 수, 가져올 개수를 함께 정해요. 평가 세트의 재현율과 p95 검색 시간을 나란히 놓고 골라요.',
      'A real service settles the embedding model, the index, the regions measured and the chunks to fetch together. Put eval-set recall next to p95 search time and choose.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 목록 · 모델, 휴대폰 → 모델 선, 지도 → 모델 선, 모델 → 휴대폰 선, 설명 칸의 표', '- The phone, bubbles, list and model, the phone → model, map → model and model → phone lines, and the side-panel table'),
      T('+ 표: 벡터 검색(임베딩 · 거리 · 정확 검색 · 근사 검색 · 가져올 개수)', '+ Table: vector search (embedding · closeness · exact search · approximate search · chunks to fetch)'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: noChips,
    scene: { entities: { map: chunkMap({ query: QID, size: 'big' }), panel: recap }, links: {}, flows: [] },
  },
]

export const vectorSearch: Lesson = {
  id: 'vector-search',
  title: T('벡터 검색', 'Vector search'),
  summary: T(
    '청크와 질문을 같은 지도에 놓고 가까운 청크를 고르는 법과, 청크가 많을 때 빨리 고르는 법을 봐요.',
    'Put chunks and questions on the same map, pick the closest chunks, and see how to pick fast when there are millions.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'fetched', label: T('가져온 양', 'Tokens fetched'), icon: 'file' },
    { id: 'time', label: T('검색 시간', 'Search time'), icon: 'timer' },
    { id: 'recall', label: T('재현율', 'Recall'), icon: 'pick' },
  ],
  legend: ['prompt', 'chunk', 'token'],
  legendNames: {
    prompt: T('질문', 'Question'),
    chunk: T('청크', 'Chunk'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
  },
  goals: [
    { text: T('청크와 질문을 같은 임베딩 모델로 지도에 놓고, 질문 점에서 가까운 청크를 가져온다는 것을 알아요', 'Know that chunks and questions are placed on one map by the same embedding model, and the chunks closest to the question point are fetched'), step: 3 },
    { text: T('정확 검색의 시간은 청크 수만큼 늘어난다는 것을 알아요', 'Know that exact search takes longer the more chunks there are'), step: 5 },
    { text: T('근사 검색에서 재는 구역을 늘리면 재현율이 오르는 대신 검색 시간도 는다는 것을 말할 수 있어요', 'Explain that approximate search trades search time against recall through the number of regions measured'), step: 7 },
    { text: T('가져올 개수가 적으면 필요한 청크를 놓치고, 많으면 토큰이 는다는 것을 말할 수 있어요', 'Explain that fetching too few misses needed chunks and fetching too many adds tokens'), step: 8 },
    { text: T('상품 번호처럼 뜻이 없는 글자는 벡터 검색으로 찾기 어렵다는 것을 알아요', 'Know that text with no meaning, like a product number, is hard to pick by closeness'), step: 9 },
  ],
  steps,
}

/** 테스트에서 쓰는 값 */
export const LESSON_20 = { MS, RECALL, TOKENS, FETCH, PROBES, KS, D_RANK, D_RANK2, TIMES, LATE_S, NEXT_READY, atK, EXACT3, ONE3, TWO3, NUM3, AT }
