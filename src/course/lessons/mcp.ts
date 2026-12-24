// 24강: MCP(개발자 과정, 도구와 에이전트 모듈의 넷째). 설계는 docs/lessons/24-mcp.md(이야기, 숫자, 장면, 10단계), 글은 docs/writing.md 7.20, 7.26절.
// 15, 16강의 쇼핑몰 챗봇에는 도구를 하나씩 직접 연결했다. 도구가 늘고 같은 도구를 쓰는 앱(사내 챗봇)이 생기자, 도구를 제공하는 쪽이 MCP 서버를 만들고
// 챗봇은 서버에 연결해 도구 목록을 받는다. 모델은 전처럼 도구를 호출하고 챗봇이 그 호출을 맞는 서버로 보낸다. 대신 연결한 서버의 설명이 질문마다 들어간다.
// 숫자는 예시다. 토큰 수, 읽는 양, 띠의 합, 연결 수, 잘못 고른 도구 호출은 lib/mcp.ts에서 나온다.
// 23강처럼 15강의 도구 장면(띠, 모델, 도구 자리)에서 휴대폰을 빼고, 도구 상자 자리에 주문 서버를 세운다
import type { CardEntity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StripEntity, StripSegment, Text, ZoneEntity } from '../../engine/types'
import { fmt, packetsOf, strip, T } from '../lib'
import {
  ASKED,
  CALL_TEXT,
  descTokensOf,
  readsOf,
  REVIEW_TEXT,
  SERVER_COUNTS,
  SERVERS,
  stripTotalOf,
  TOKENS,
  TOOLS_PER_SERVER,
  toolsOf,
  WIRING,
  WRONG_PICKS,
  wrongPicksOf,
} from '../lib/mcp'
import { burst, callLinkTo, emptyBot, model, panel, readCount, readLink, resultLinkTo, runLinkTo, tag, TOOL_AT, WINDOW_NAME, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const TK = TOKENS
const AT = TOOL_AT

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'mcp', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const TOOL_USE = lessonMeta('tool-use')!
const STRUCTURED = lessonMeta('structured-output')!

// ── 이름 ──────────────────────────────────────────────────

/**
 * 띠 구간의 이름(15강과 같다). 7단계(설명 1,440) 294폭에서 범례가 두 열에 들어가도록 영어 "오늘 날짜"만 짧게 썼다
 */
export const SEG_LABEL = {
  notes: T('쇼핑몰 안내', 'Shop notes'),
  today: T('오늘 날짜', 'Date'),
  descriptions: T('도구 설명', 'Tool notes'),
  question: T('질문', 'Question'),
  call: T('도구 호출', 'Tool call'),
  result: T('도구 결과', 'Tool result'),
  answer: T('답', 'Answer'),
}
const server = (id: (typeof SERVERS)[number]['id']) => SERVERS.find((s) => s.id === id)!
const ORDERS = server('orders')
const STOCK = server('stock')
const REVIEWS = server('reviews')
const SUPPLIERS = server('suppliers')
const SUPPLIER_LOOKUP = SUPPLIERS.tools[0]
const ORDER_LOOKUP = ORDERS.tools[0]

// ── 지표 ──────────────────────────────────────────────────
// 연결한 서버, 도구, 설명 토큰(설계 4절). 연결한 서버는 쇼핑몰 챗봇이 연결한 서버 수라서, 도구를 직접 연결한 1, 2단계는 0개다

type Tone = 'good' | 'bad'
type ChipTones = Partial<Record<'servers' | 'tools' | 'desc', Tone>>
const chips = ({ servers, tools, tones = {} }: { servers?: number; tools?: number; tones?: ChipTones }): Metrics => {
  if (servers === undefined) return { servers: null, tools: null, desc: null }
  const n = tools ?? toolsOf({ servers })
  const t = (k: keyof ChipTones) => (tones[k] ? { tone: tones[k] } : {})
  return {
    servers: { value: T(`${servers}개`, `${servers}`), ...t('servers') },
    tools: { value: T(`${n}개`, `${n}`), ...t('tools') },
    desc: { value: fmt(n * 60), ...t('desc') },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 15강의 이름표 띠: 설정 부분(안내, 오늘 날짜, 도구 설명), 고객 부분(질문), 챗봇 부분(도구 호출), 도구 결과 부분(도구 결과), 챗봇 부분(답).
// 서버가 준 도구 설명도 챗봇이 설정 부분에 넣는 같은 글이므로 15강처럼 설정의 옅은 면으로 칠한다.
// 쇼핑몰 안내 구간의 바닥 길이는 단계마다 같다(anchor). 6, 7, 9단계는 설명이 540~1,440토큰으로 늘어 anchor를 빼고 띠 길이를 고정한다(설계 15절 7번)

export const PER_TOKEN = { wide: 0.6, tall: 0.4 }
const NOTES_LENGTH = { wide: TK.notes * PER_TOKEN.wide, tall: TK.notes * PER_TOKEN.tall }
/** 6, 7, 9단계의 띠 길이: 무대 폭이 5단계와 같도록 5단계(서버 2, 도구 결과까지) 띠와 같게 둔다 */
const FIXED_WIDTH = { wide: 530, tall: 415 }

/** 띠가 어디까지 찼는가. question: 질문까지(챗봇 부분은 빔), result: 도구 결과까지(다음 챗봇 부분은 빔), answer: 답까지 */
type Upto = 'question' | 'result' | 'answer'
type Ids = ReturnType<typeof idsOf>
/** 흐름 id(단계마다 다른 접미사를 붙여서, 단계를 넘기면 처음부터 다시 흐른다) */
const idsOf = (key: string) => ({ read: `read-${key}`, fill: `fill-${key}`, run: `run-${key}`, result: `result-${key}`, list: `list-${key}` })

const windowStrip = ({ desc, upto, ids, fixed = false }: { desc: number; upto: Upto; ids?: Ids; fixed?: boolean }): StripEntity => {
  const fillOf = (flow: string | undefined, n: number) => (flow ? { fill: { flow, pieces: packetsOf(n) } } : {})
  const setup: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    { id: 'today', label: SEG_LABEL.today, size: TK.today, role: 'data' },
    { id: 'desc', label: SEG_LABEL.descriptions, size: desc, role: 'system', tone: 'light' },
  ]
  const customer: StripSegment[] = [tag('customer', 'user'), { id: 'question', label: SEG_LABEL.question, size: TK.question, role: 'user' }]
  const trip: StripSegment[] =
    upto === 'question'
      ? [tag('bot', 'model'), emptyBot('next')]
      : [
          tag('bot', 'model'),
          { id: 'call', label: SEG_LABEL.call, size: TK.call, role: 'model', tone: 'light', fadeIn: true, ...fillOf(ids?.fill, TK.call) },
          tag('tool', 'tool'),
          { id: 'result', label: SEG_LABEL.result, size: TK.result, role: 'tool', fadeIn: true, ...fillOf(ids?.result, TK.result) },
          tag('bot2', 'model'),
          upto === 'answer' ? { id: 'answer', label: SEG_LABEL.answer, size: TK.answer, role: 'model', fadeIn: true } : emptyBot('next'),
        ]
  const base = strip({ name: WINDOW_NAME, segments: [...setup, ...customer, ...trip], at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens'), ...(fixed ? { width: FIXED_WIDTH } : {}) })
  return fixed ? { ...base, tagged: true, dense: true } : { ...base, tagged: true, anchor: { id: 'notes', length: NOTES_LENGTH } }
}

// ── 자리 ──────────────────────────────────────────────────
// 주문 서버는 15강 도구 상자 자리에 선다. 둘째 서버(재고, 다른 서버, 거래처, 리뷰)는 이 레슨에 휴대폰이 없어 비는 15강 휴대폰 자리(넓은 배치)에 선다.
// 무대 폭이 15강과 같아서 600폭에서도 맞춤 0.5를 지킨다. 셋째 자리를 두면 무대가 넓어져 맞춤이 0.5 아래로 내려간다(재 봤다).
// 그래서 7, 9단계는 재고 서버를 빼고 그 자리에 거래처, 리뷰 서버를 세운다. 연결한 서버 수는 칩에 나온다.
// 좁은 배치는 서버 자리가 하나다(15강 도구 상자 자리). 재고 서버와 다른 서버는 넓은 배치에만 두고, 7, 9단계는 주문 서버를 빼고 그 자리에 도구 호출이 가는 서버를 세운다.
// 바닥 축을 따라 세우면 이웃 카드와 이름 라벨이 겹치므로(엔진 예시 무대에서 재 봤다), 4단계의 바닥 영역은 도구 셋을 화면 가로 한 줄(바닥 (1, −1) 방향, 140 간격)로 세운다.
// 한 줄을 담는 영역은 바닥에서 네모라 화면에서 크게 보인다. 오른쪽으로 뻗으면 무대가 넓어지고 모델을 두면 영역이 모델에 닿으므로,
// 가운데 도구를 주문 서버 자리에 두고 모델을 빼야 600폭에서 맞춤 0.5를 지킨다. 좁은 배치에는 도구를 둘만 둔다

export const POS: Record<'second' | 'lookup' | 'swap' | 'track' | 'zone', Placement> = {
  second: { wide: [-190, 240], tall: AT.tools.tall },
  lookup: { wide: [190, 430], tall: [100, 290] },
  swap: { wide: AT.tools.wide, tall: [250, 140] },
  track: { wide: [470, 150], tall: [0, 0] },
  zone: { wide: [170, 130], tall: [80, 120] },
}
export const ZONE_SIZE: ZoneEntity['size'] = { wide: [430, 430], tall: [300, 300] }

// ── 물건, 카드 ────────────────────────────────────────────

// 지붕 위 배지는 위에서 지붕으로 내려오는 실행 선, 도구 결과 선과 겹치므로 배지는 이름 라벨 아래(under)에 둔다
const badge = (n: number) => [{ text: T(`도구 ×${n}`, `×${n} tools`), mono: true as const, place: 'under' as const }]
/** 1, 2단계: 직접 연결한 도구들(15강 도구 상자) */
const handTools = (n: number): CardEntity => ({ kind: 'card', icon: 'tool', label: T('도구', 'Tools'), role: 'tool', at: AT.tools, badges: badge(n) })
const serverCard = ({ name, at, badges = badge(TOOLS_PER_SERVER), only }: { name: Text; at: Placement; badges?: CardEntity['badges']; only?: 'wide' }): CardEntity => ({
  kind: 'card',
  icon: 'plug',
  label: name,
  role: 'tool',
  at,
  badges,
  ...(only ? { only } : {}),
})
const orders = serverCard({ name: ORDERS.name, at: AT.tools })
const stock = serverCard({ name: STOCK.name, at: POS.second, only: 'wide' })
/** 7, 9단계 좁은 배치: 주문 서버를 빼고 그 자리에 도구 호출이 가는 서버를 둔다 */
const ordersWide: CardEntity = { ...orders, only: 'wide' }
/** 6단계: 서버가 4개, 8개일 때 주문 서버를 뺀 나머지 서버(카드 하나 + 배지, 재고 서버 자리). 서버 수는 칩과 표에 나오므로 좁은 배치에서는 뺀다 */
const moreCard = (n: number) => serverCard({ name: T('다른 서버', 'Other servers'), at: POS.second, badges: [{ text: T(`서버 ×${n}`, `×${n} servers`), mono: true, place: 'under' }], only: 'wide' })
const suppliers = serverCard({ name: SUPPLIERS.name, at: POS.second })
const reviews = serverCard({ name: REVIEWS.name, at: POS.second })

/** 4단계: 주문 서버를 펼친 바닥 영역 */
const zone: ZoneEntity = {
  kind: 'zone',
  label: ORDERS.name,
  shortLabel: T('주문 서버', 'Orders'),
  role: 'tool',
  size: ZONE_SIZE,
  at: POS.zone,
  inside: ['lookup', 'swap', 'track'],
}
const zoneTool = ({ name, at, only }: { name: Text; at: Placement; only?: 'wide' }): CardEntity => ({ kind: 'card', icon: 'tool', label: name, role: 'tool', at, ...(only ? { only } : {}) })
const zoneTools = {
  lookup: zoneTool({ name: ORDERS.tools[0], at: POS.lookup }),
  swap: zoneTool({ name: ORDERS.tools[1], at: POS.swap }),
  track: zoneTool({ name: ORDERS.tools[2], at: POS.track, only: 'wide' }),
}

/** 문서 카드(9단계): 리뷰 서버가 돌려준 글. 섞인 문장에 빨간 밑줄을 긋는다 */
const reviewCard = {
  kind: 'bubble' as const,
  look: 'doc' as const,
  name: T(`${REVIEWS.name.ko} · 도구 결과`, `${REVIEWS.name.en} · Tool result`),
  text: REVIEW_TEXT.text,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 5, tall: 4 },
  marks: [{ text: REVIEW_TEXT.planted, tone: 'bad' as const }],
  at: AT.panel,
}

const D2 = descTokensOf({ servers: 2 })
const W = WIRING

/** 1단계: 도구 하나를 연결하려면 */
const wiringCard = panel({
  title: T('도구 하나를 연결하려면', 'What wiring one tool takes'),
  lines: [word(T('설명', 'Description'), T('모델이 읽음', 'the model reads it')), word(T('부르는 코드', 'Calling code'), T('챗봇 안', 'inside the chatbot')), word(T('결과 붙이기', 'Attach the result'), T('챗봇 안', 'inside the chatbot'))],
})
/** 2단계: 직접 연결한 곳 */
const handCard = panel({
  title: T('직접 연결한 곳', 'Wired by hand'),
  lines: [
    word(T('쇼핑몰 챗봇', 'Shop chatbot'), T(`${W.hand.shop}곳`, `${W.hand.shop} places`)),
    word(T('사내 챗봇', 'Staff assistant'), T(`${W.hand.helper}곳`, `${W.hand.helper} places`)),
    word(T('주문 조회가 바뀌면', 'If order lookup changes'), T(`${W.hand.fix}곳 수정`, `fix ${W.hand.fix} places`), true),
  ],
})
/** 3단계: MCP로 연결하면 */
const mcpCard = panel({
  title: T('MCP로 연결하면', 'Connected with MCP'),
  lines: [
    word(T('쇼핑몰 챗봇', 'Shop chatbot'), T(`서버 ${W.mcp.shop}개`, `${W.mcp.shop} servers`)),
    word(T('사내 챗봇', 'Staff assistant'), T(`서버 ${W.mcp.helper}개`, `${W.mcp.helper} servers`)),
    word(T('주문 조회가 바뀌면', 'If order lookup changes'), T(`${W.mcp.fix}곳 수정`, `fix ${W.mcp.fix} place`), true),
  ],
})
/** 5단계: 도구 호출(15강 4단계의 표와 같은 글) */
const callCard = panel({
  title: T('모델 · 도구 호출', 'Model · Tool call'),
  lines: [word(T('도구', 'Tool'), ORDER_LOOKUP), word(T('주문한 날', 'Ordered'), T('12월 10일', 'Dec 10')), word(T('상품', 'Item'), T('운동화', 'sneakers'))],
})
/** 6단계: 설명 토큰 계산 줄(N8) */
const calcCard = (n: number): PanelEntity =>
  panel({
    title: T('설명 토큰', 'Description tokens'),
    lines: [
      { label: T('서버', 'Servers'), value: T(`${n}개`, `${n}`), word: true },
      { label: T('도구', 'Tools each'), value: T(`${TOOLS_PER_SERVER}개`, `${TOOLS_PER_SERVER}`), word: true, op: '×' },
      { label: T('설명 하나', 'Per description'), value: T('60', '60'), word: true, op: '×' },
      { label: T('설명 토큰', 'Description tokens'), value: T(fmt(descTokensOf({ servers: n })), fmt(descTokensOf({ servers: n }))), word: true, op: '=', strong: true },
    ],
  })
/** 7단계: 도구 호출 20개 가운데(필드 카드 N8) */
const picksCard: PanelEntity = {
  ...panel({
    title: T(`도구 호출 ${ASKED}개 가운데`, `Of ${ASKED} tool calls`),
    lines: [
      { label: ORDER_LOOKUP, value: T(`${ASKED - WRONG_PICKS}개`, `${ASKED - WRONG_PICKS}`), word: true, status: 'grounded' },
      { label: SUPPLIER_LOOKUP, value: T(`${WRONG_PICKS}개`, `${WRONG_PICKS}`), word: true, status: 'made-up' },
    ] satisfies PanelLine[],
  }),
  form: true,
}
/** 8단계: 앱마다 연결한 서버 */
const perAppCard = panel({
  title: T('앱마다 연결한 서버', 'Servers per app'),
  // 사내 챗봇의 넷을 한 값에 쓰면 영어 값이 600, 654 무대의 카드 폭을 넘으므로 두 줄로 나눈다
  lines: [
    word(T('쇼핑몰 챗봇', 'Shop chatbot'), T('주문 · 재고', 'Orders, Stock'), true),
    word(T('사내 챗봇', 'Staff assistant'), T('주문 · 재고', 'Orders, Stock')),
    word(T('사내 챗봇만', 'Staff assistant only'), T('거래처 · 회계', 'Supplier, Accounts')),
  ],
  width: { wide: 330, tall: 330 },
})
/** 10단계 요약표 */
const recap = panel({
  title: T('MCP', 'MCP'),
  lines: [
    word(T('연결', 'Connecting'), T('서버에 한 번', 'once per server')),
    word(T('도구 목록', 'Tool list'), T('서버가 줌', 'from the server')),
    word(T('모델', 'The model'), T('전처럼 도구를 호출함', 'still writes tool calls')),
    word(T('대가', 'The cost'), T('질문마다 설명이 들어감', 'descriptions on every question'), true),
  ],
  width: { wide: 330, tall: 330 },
})

// ── 선 ────────────────────────────────────────────────────

const SIDE = { run: 0.15, result: 0.45 }
const RUN_AT_FIXED = 0.05
const RESULT_AT_FIXED = 0.95
/** 토큰 수에 따라 띠 길이가 달라지는 1, 5단계: 도구 결과 선이 구간 가운데(0.5)에 닿으면 좁은 배치에서 도구 호출 쓰기 선이 화살촉을 지나므로(브라우저 확인) 뒤쪽에 닿게 한다 */
const RESULT_AT = 0.8
const fillCall = callLinkTo({ segment: 'call', from: { roof: 0.6, across: 0.25 } })
/** 챗봇이 도구 호출을 서버로 보낸다(15강 실행 선의 자리). to: 받는 서버 */
const runTo = (to: string, at?: number): Link => ({ ...runLinkTo({ segment: 'call', side: SIDE, ...(at !== undefined ? { at } : {}) }), to })
const resultFrom = (from: string, at?: number): Link => ({ ...resultLinkTo({ segment: 'result', side: SIDE, ...(at !== undefined ? { at } : {}) }), from })
/** 서버가 준 도구 목록: 서버 → 띠의 도구 설명 구간(연결할 때 한 번). at: 구간에 닿는 자리. 두 선의 끝이 붙지 않도록 서버마다 다르게 준다 */
const listLink = ({ from, at }: { from: string; at: number }): Link => ({
  from,
  to: 'window',
  fromAnchor: { wide: { side: 'top', at: 0.5 }, tall: { roof: 0.5, across: 0.5 } },
  toAnchor: { segment: 'desc', at, across: 1 },
  over: { wide: false, tall: 40 },
  label: T('도구 목록', 'tool list'),
  shortLabel: T('목록', 'list'),
})
/**
 * 왕복 한 번의 선들. fixed: 길이를 고정한 띠(7, 9단계). 도구 호출과 도구 결과 구간이 짧으므로, 두 끝점이 14px 넘게 떨어지도록
 * 실행 선은 도구 호출 구간 앞쪽에서 떠나고 도구 결과 선은 구간 뒤쪽에 닿는다
 */
const tripLinks = (to: string, fixed = false): Record<string, Link> => ({
  read: readLink,
  run: runTo(to, fixed ? RUN_AT_FIXED : undefined),
  result: resultFrom(to, fixed ? RESULT_AT_FIXED : RESULT_AT),
  fill: fillCall,
})
const listLinks = (servers: string[]): Record<string, Link> => ({
  read: readLink,
  ...Object.fromEntries(servers.map((s, i) => [`list-${s}`, { ...listLink({ from: s, at: servers.length === 1 ? 0.5 : 0.3 + (0.4 * i) / (servers.length - 1) }), ...(i > 0 ? { label: undefined, shortLabel: undefined } : {}) }])),
})

// ── 흐름 ──────────────────────────────────────────────────

const R = (n: number) => readsOf({ servers: n })
/** 모델이 한 번 읽고 도구 호출을 쓰면, 챗봇이 서버로 보내 도구 결과를 붙인다(15강 4, 5단계의 왕복) */
const tripFlows = ({ key, read }: { key: string; read: number }): Flow[] => {
  const id = idsOf(key)
  return [
    burst({ id: id.read, route: 'read', kind: 'prompt', count: readCount(read), gap: 6 }),
    burst({ id: id.fill, route: 'fill', kind: 'token', count: packetsOf(TK.call), after: id.read }),
    burst({ id: id.run, route: 'run', kind: 'call', count: 1, after: id.fill }),
    burst({ id: id.result, route: 'result', kind: 'result', count: packetsOf(TK.result), after: id.run }),
  ]
}
/** 연결할 때 서버마다 도구 목록(설명 셋)이 차례로 온다 */
const listFlows = ({ key, servers }: { key: string; servers: string[] }): Flow[] =>
  servers.map((s, i) => burst({ id: `${idsOf(key).list}-${s}`, route: `list-${s}`, kind: 'result', count: TOOLS_PER_SERVER, gap: 90, ...(i > 0 ? { after: `${idsOf(key).list}-${servers[i - 1]}` } : {}) }))
const readOnly = ({ key, read }: { key: string; read: number }): Flow[] => [burst({ id: idsOf(key).read, route: 'read', kind: 'prompt', count: readCount(read), gap: 6 })]

// ── 6단계: 서버 수 ────────────────────────────────────────

const SLIDER_DEFAULT = 1 // 서버 2(조절 막대의 둘째 칸)
export const serversView = (value: ControlValue) => {
  const n = SERVER_COUNTS[Math.max(0, Math.min(SERVER_COUNTS.length - 1, Number(value)))]
  const key = `s6-${n}`
  const scene: Scene = {
    entities: {
      window: windowStrip({ desc: descTokensOf({ servers: n }), upto: 'question', fixed: true }),
      model,
      orders,
      ...(n === 2 ? { stock } : {}),
      ...(n >= 4 ? { more: moreCard(n - 1) } : {}),
      calc: calcCard(n),
    },
    links: { read: readLink },
    flows: readOnly({ key, read: R(n)[0] }),
  }
  const worse = n > 2
  const announce = T(
    `서버 ${n}개. 도구 ${toolsOf({ servers: n })}개, 설명 토큰 ${fmt(descTokensOf({ servers: n }))}.`,
    `${n} servers. ${toolsOf({ servers: n })} tools, ${fmt(descTokensOf({ servers: n }))} description tokens.`,
  )
  return { scene, metrics: chips({ servers: n, tones: worse ? { tools: 'bad', desc: 'bad' } : {} }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const TOTAL = {
  trip1: R(1)[1],
  q2: R(2)[0],
  trip2: R(2)[1],
  trip8: R(8)[1],
  trip3: R(3)[1],
  answer2: stripTotalOf({ servers: 2 }),
}
const DESC = { one: descTokensOf({ servers: 1 }), two: D2, eight: descTokensOf({ servers: 8 }), three: descTokensOf({ servers: 3 }) }
const titleOf = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const QUESTION = T('어제 주문한 운동화 언제 와요?', 'I ordered sneakers yesterday. When will they arrive?')
const NO_ORDER = T('주문 없음', 'No order')

const steps: Step[] = [
  {
    short: T('직접 연결', 'Wired by hand'),
    chapter: 'problem',
    title: T('도구마다 챗봇 안에 부르는 코드를 써야 해요', 'Each tool needs calling code inside the chatbot'),
    body: [
      T(
        `다시 그 쇼핑몰 챗봇이에요. 열다섯 번째 레슨에서 도구를 붙였고, 그 뒤로 도구는 셋(주문 조회, 교환 확인, 재고 조회)이 됐어요. 고객이 ${titleOf(QUESTION).ko}라고 물으면 모델은 도구 호출(tool call)을 쓰고, 챗봇이 주문 조회를 실행해 도구 결과를 띠 끝에 붙여요.`,
        `Back to the same shop chatbot. Tools came in with the fifteenth lesson, and by now there are three: order lookup, exchange check and stock check. When a customer writes in with a delivery question, the model writes a tool call, and the chatbot runs order lookup and attaches the tool result to the end of the strip.`,
      ),
      T(
        `도구 하나를 연결하려고 우리가 쓴 것은 세 가지예요. 모델이 읽을 설명, 도구 호출이 오면 그 도구를 부르는 코드, 도구 결과를 띠 끝에 붙이는 코드예요. 설명은 하나에 60토큰이라 셋이면 설정 부분에 ${DESC.one}토큰이 들어가요. 나머지 둘은 우리가 챗봇 안에 직접 쓴 코드예요.`,
        `Wiring one tool took us three things: the description the model reads, code that calls the tool when a tool call comes in, and code that attaches the tool result to the end of the strip. Each description is 60 tokens, so three of them put ${DESC.one} tokens in the setup part. The other two are code we wrote inside the chatbot.`,
      ),
      T(
        `그림의 띠는 모델이 받는 글이고, 여기까지 ${TOTAL.trip1}토큰이에요. 숫자는 모두 설명을 위한 예시예요.`,
        `The strip in the picture is the model input, ${TOTAL.trip1} tokens so far. All the numbers are examples.`,
      ),
    ],
    forBuilders: T(
      '함수 호출(tool use)에서 앱은 도구 정의(이름, 설명, 입력 스키마)를 요청에 싣고, 모델이 돌려준 호출을 실행하고, 결과를 다음 메시지로 보내요. 이 세 가지가 모두 앱 코드 안에 있어요.',
      'With tool use, the app sends tool definitions (name, description, input schema) with each request, runs the calls the model returns, and sends the results back in the next message. All three live in the app code.',
    ),
    changes: [
      T('+ 띠 · 모델 · 도구', '+ The strip, model and tools'),
      T(
        `+ 띠: 설정 부분 쇼핑몰 안내 ${TK.notes} · 오늘 날짜 ${TK.today} · 도구 설명 ${DESC.one} · 질문 ${TK.question} · 도구 호출 ${TK.call} · 도구 결과 ${TK.result}`,
        `+ Strip: setup part, shop notes ${TK.notes} · date ${TK.today} · tool notes ${DESC.one} · question ${TK.question} · tool call ${TK.call} · tool result ${TK.result}`,
      ),
      T('+ 도구의 배지: 도구 ×3', '+ Tools badge: ×3 tools'),
      T('+ 표: 도구 하나를 연결하려면', '+ Table: what wiring one tool takes'),
      T('+ 띠 → 모델: 읽기, 모델 → 도구 호출: 도구 호출 쓰기, 띠 → 도구: 실행, 도구 → 띠: 도구 결과', '+ Strip → model: read, model → tool call: writes the call, strip → tools: run, tools → strip: tool result'),
    ],
    metrics: chips({ servers: 0, tools: 3 }),
    scene: {
      entities: { window: windowStrip({ desc: DESC.one, upto: 'result', ids: idsOf('s1') }), model, tools: handTools(3), panel: wiringCard },
      links: { read: readLink, run: runTo('tools'), result: resultFrom('tools', RESULT_AT), fill: fillCall },
      flows: tripFlows({ key: 's1', read: R(1)[0] }),
    },
  },
  {
    short: T('늘어나는 연결', 'More wiring'),
    chapter: 'problem',
    title: T('도구나 앱이 늘 때마다 연결 코드를 또 써야 해요', 'More tools and more apps mean writing the same wiring again'),
    body: [
      T(
        '이번 주에 운영자가 도구를 셋 더 붙여 달라고 했어요. 배송 추적, 입고 예정, 매장 재고예요. 직원이 쓰는 챗봇인 사내 챗봇에도 주문 조회와 재고 조회를 붙이려 해요.',
        'This week the shop wants three more tools: tracking, restock date and store stock. The same week, the shop plans to add order lookup and stock check to the staff assistant, a chatbot the staff use.',
      ),
      T(
        `직접 연결하면 쇼핑몰 챗봇에 ${W.hand.shop}곳, 사내 챗봇에 ${W.hand.helper}곳, 모두 ${W.hand.total}곳에 연결 코드를 써야 해요. 주문 조회에 넣을 값이 하나 바뀌면 두 앱을 다 고쳐야 해요. 쇼핑몰 챗봇의 도구 설명은 여섯 개로 늘어 ${D2}토큰이 됐어요.`,
        `Wiring by hand means writing connection code in ${W.hand.total} places: ${W.hand.shop} in the shop chatbot and ${W.hand.helper} in the staff assistant. If one value that order lookup takes changes, both apps need fixing. The shop chatbot now has six descriptions, ${D2} tokens.`,
      ),
    ],
    changes: [
      T(`~ 띠: 도구 설명 ${DESC.one} → ${D2}, 질문까지`, `~ Strip: tool notes ${DESC.one} → ${D2}, up to the question`),
      T('~ 도구의 배지: 도구 ×6', '~ Tools badge: ×6 tools'),
      T('- 도구 호출 쓰기 · 실행 · 도구 결과 선', '- The writes-the-call, run and tool result lines'),
      T('~ 표: 직접 연결한 곳', '~ Table: wired by hand'),
      T(`~ 지표 칩: 도구 6개 · 설명 토큰 ${D2}`, `~ Metric chips: 6 tools, ${D2} description tokens`),
    ],
    metrics: chips({ servers: 0, tools: 6 }),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'question' }), model, tools: handTools(6), panel: handCard },
      links: { read: readLink },
      flows: readOnly({ key: 's2', read: R(2)[0] }),
    },
  },
  {
    short: T('서버', 'Servers'),
    chapter: 'technique',
    title: T('도구를 제공하는 쪽이 서버를 만들고, 챗봇은 서버에 연결해요', 'The tool owner runs a server, and the chatbot connects to it'),
    body: [
      T(
        'MCP는 앱에 도구를 연결하는 방식을 정한 표준이에요. 도구를 제공하는 쪽이 이 표준에 맞춰 <span class="term">서버</span>를 만들고, 앱은 그 서버에 연결해요. 주문 쪽 도구 셋은 주문 서버가, 재고 쪽 도구 셋은 재고 서버가 제공해요.',
        'MCP (Model Context Protocol) is a standard for connecting tools to apps. Whoever owns the tools runs a <span class="term">server</span> that follows it, and apps connect to that server. The orders server offers the three order tools, and the stock server offers the three stock tools.',
      ),
      T(
        `챗봇은 서버에 연결할 때 도구 목록을 요청해요. 서버가 도구마다 이름과 설명을 돌려주면, 챗봇은 그 설명을 설정 부분에 넣어요. 그림에서는 두 서버의 목록이 띠의 도구 설명 구간으로 가요. 설명은 그대로 ${D2}토큰이에요.`,
        `When the chatbot connects, it asks the server for its tool list. The server sends back a name and description for each tool, and the chatbot puts those descriptions in the setup part. In the picture, the lists from both servers go to the tool notes on the strip. The descriptions are still ${D2} tokens.`,
      ),
      T(
        `사내 챗봇도 같은 두 서버에 연결해요. 이제 주문 조회가 바뀌면 주문 서버 한 곳만 고치면 돼요.`,
        'The staff assistant connects to the same two servers. Now, if order lookup changes, only the orders server needs fixing.',
      ),
    ],
    forBuilders: T(
      'MCP(Model Context Protocol)에는 호스트(앱), 클라이언트(서버 하나와의 연결), 서버가 있어요. 클라이언트는 tools/list로 목록을 받고 tools/call로 도구를 불러요. 서버는 도구 말고도 리소스와 프롬프트를 제공할 수 있어요. 이 레슨에서는 도구만 다뤄요.',
      'MCP has a host (the app), clients (one connection per server) and servers. A client gets the list with tools/list and calls a tool with tools/call. Servers can offer resources and prompts as well as tools. This lesson looks at tools only.',
    ),
    changes: [
      T('- 도구', '- The tools'),
      T('+ 주문 서버 · 재고 서버(배지 도구 ×3, 재고 서버는 넓은 배치에만)', '+ Orders server and stock server (badge ×3 tools; the stock server on wide screens only)'),
      T('+ 서버 → 도구 설명: 도구 목록', '+ Servers → tool notes: tool list'),
      T('~ 표: MCP로 연결하면', '~ Table: connected with MCP'),
      T('~ 지표 칩: 연결한 서버 2개', '~ Metric chips: 2 servers connected'),
    ],
    metrics: chips({ servers: 2 }),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'question' }), model, orders, stock, panel: mcpCard },
      links: listLinks(['orders', 'stock']),
      flows: listFlows({ key: 's3', servers: ['orders', 'stock'] }),
    },
  },
  {
    short: T('서버 하나, 도구 여럿', 'One server, many tools'),
    chapter: 'insight',
    title: T('서버 하나에 도구가 여럿 있고, 목록은 서버가 줘요', 'One server holds several tools, and the server provides the list'),
    body: [
      T(
        `주문 서버를 펼치면 도구가 셋 있어요. ${ORDERS.tools.map((x) => x.ko).join(', ')}이에요. 서버가 준 목록에는 도구마다 이름, 설명, 입력 스키마(넣을 값의 형식)가 있어요. 스키마는 "${STRUCTURED.title.ko}" 레슨에서 봤어요.`,
        `Open up the orders server and there are three tools: ${ORDERS.tools.map((x) => x.en.toLowerCase()).join(', ')}. The list the server gives has a name, a description and a schema for the input values for each tool. The schema is the one from "${STRUCTURED.title.en}."`,
      ),
      T(
        '챗봇은 열다섯 번째 레슨처럼 이 설명을 설정 부분에 넣어요. 설명의 글은 전과 같고, 적는 쪽만 서버로 바뀌었어요. 도구를 부르는 코드도 이제 서버 안에 있어요.',
        'The chatbot puts these descriptions in the setup part, just as in the fifteenth lesson. It is the same text; only the writer moved to the server. The code that calls each tool now lives in the server too.',
      ),
    ],
    changes: [
      T('- 모델 · 주문 서버 · 재고 서버 · 표 · 읽기 · 도구 목록 선', '- The model, orders server, stock server, table, and read and tool list lines'),
      T('+ 바닥 영역: 주문 서버(주문 조회 · 교환 확인 · 배송 추적, 좁은 배치는 둘)', '+ Floor zone: orders server (order lookup, exchange check, tracking; two on narrow screens)'),
    ],
    metrics: chips({ servers: 2 }),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'question' }), zone, ...zoneTools },
      links: {},
      flows: [],
    },
  },
  {
    short: T('모델은 그대로', 'Same model side'),
    chapter: 'technique',
    title: T('모델은 전처럼 도구를 호출하고, 챗봇이 그 호출을 맞는 서버로 보내요', 'The model still writes the tool call, and the chatbot sends it to the right server'),
    body: [
      T(
        `고객이 다시 ${titleOf(QUESTION).ko}라고 물어요. 모델은 설명을 읽고 주문 조회를 호출해요. 그림의 도구 호출은 열다섯 번째 레슨에서 본 것과 같은 글이에요. 모델이 받는 글에는 서버나 MCP에 관한 말이 없어요.`,
        `The customer asks the same question again. The model reads the descriptions and writes a tool call, the same text as in the fifteenth lesson. Nothing in the model input mentions servers or MCP.`,
      ),
      T(
        `챗봇은 도구 호출에 적힌 도구 이름을 보고 주문 서버로 보내요. 서버가 돌려준 도구 결과를 챗봇이 띠 끝에 붙이면, 모델은 띠를 다시 읽고 답을 써요. 띠는 ${TOTAL.trip2}토큰이에요.`,
        `The chatbot reads the tool name in the call and sends it to the orders server. It attaches the tool result the server returns to the end of the strip, and the model reads it again to write the answer. The strip is ${TOTAL.trip2} tokens.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('MCP는 앱과 도구를 연결하는 표준이라서, MCP를 써도 모델은 바뀌지 않아요.', 'MCP is a standard between apps and tools. It does not change the model.'),
    },
    changes: [
      T('- 바닥 영역과 그 안의 도구들', '- The floor zone and the tools in it'),
      T('+ 모델 · 주문 서버 · 재고 서버', '+ The model, orders server and stock server'),
      T('+ 띠 → 모델: 읽기, 모델 → 도구 호출: 도구 호출 쓰기', '+ Strip → model: read, model → tool call: writes the call'),
      T(`+ 띠: 도구 호출 ${TK.call} · 도구 결과 ${TK.result}, 모두 ${TOTAL.trip2}토큰`, `+ Strip: tool call ${TK.call} · tool result ${TK.result}, ${TOTAL.trip2} tokens in all`),
      T(`+ 표: 모델 · 도구 호출(${CALL_TEXT.ko})`, `+ Table: model · tool call (${CALL_TEXT.en})`),
      T('+ 띠 → 주문 서버: 실행, 주문 서버 → 띠: 도구 결과', '+ Strip → orders server: run, orders server → strip: tool result'),
    ],
    metrics: chips({ servers: 2 }),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'result', ids: idsOf('s5') }), model, orders, stock, panel: callCard },
      links: tripLinks('orders'),
      flows: tripFlows({ key: 's5', read: R(2)[0] }),
    },
  },
  {
    short: T('서버 수', 'Server count'),
    chapter: 'tradeoff',
    title: T('서버를 많이 연결할수록 설명이 자리를 더 차지해요', 'Every server you connect takes up more room'),
    body: [
      T(
        `연결한 서버의 도구 설명은 질문마다 모두 모델이 받는 글에 들어가요. 서버 하나에 ${DESC.one}토큰이에요. 서버 수를 1, 2, 4, 8개로 바꿔 보세요.`,
        `The descriptions from every connected server go into the model input on every question. One server adds ${DESC.one} tokens. Try 1, 2, 4 and 8 servers.`,
      ),
      T(
        `설명 토큰은 ${SERVER_COUNTS.map((n) => fmt(descTokensOf({ servers: n }))).join(', ')}으로 늘고, 처음 읽는 양은 ${SERVER_COUNTS.map((n) => fmt(R(n)[0])).join(', ')}토큰으로 늘어요. 도구를 한 번 호출하면 모델이 글을 두 번 읽으니 설명도 두 번 읽어요.`,
        `Description tokens go ${SERVER_COUNTS.map((n) => fmt(descTokensOf({ servers: n }))).join(', ')}, and the first read goes ${SERVER_COUNTS.map((n) => fmt(R(n)[0])).join(', ')} tokens. A question that calls one tool is read twice, so the descriptions are read twice too.`,
      ),
      T(
        '이 단계의 그림은 띠의 길이를 고정하고 그 안을 구간별로 나눴어요. 그래서 서버가 늘수록 도구 설명 구간이 띠를 더 많이 차지해요.',
        'The strip keeps its length here and the parts share it. The more servers, the more of the strip the tool notes take.',
      ),
    ],
    table: {
      caption: T('서버와 도구', 'Servers and tools'),
      head: [T('서버', 'Server'), T('도구', 'Tools')],
      rows: SERVERS.map((s) => [s.name, T(s.tools.map((x) => x.ko).join(' · '), s.tools.map((x) => x.en).join(', '))]),
    },
    changes: [
      T('- 도구 호출 쓰기 · 실행 · 도구 결과 선, 표: 모델 · 도구 호출', '- The writes-the-call, run and tool result lines, table: model · tool call'),
      T('~ 띠: 질문까지, 길이를 고정하고 도구 설명이 서버 수를 따름', '~ Strip: up to the question, fixed length, tool notes follow the server count'),
      T('+ 다른 서버(넓은 배치, 서버 4 · 8에서 재고 서버 자리), 표: 설명 토큰(계산 줄)', '+ Other servers (wide screens, at 4 and 8, in place of the stock server), table: description tokens (sum)'),
    ],
    control: {
      type: 'slider',
      id: 'servers',
      label: T('서버 수', 'Servers'),
      min: 0,
      max: SERVER_COUNTS.length - 1,
      step: 1,
      initial: SLIDER_DEFAULT,
      format: (v) => T(`${SERVER_COUNTS[v]}개`, `${SERVER_COUNTS[v]}`),
    },
    view: serversView,
    ...(() => {
      const s = serversView(SLIDER_DEFAULT)
      return { metrics: s.metrics, scene: s.scene }
    })(),
  },
  {
    short: T('비슷한 도구', 'Similar tools'),
    chapter: 'problem',
    title: T('도구가 많으면 모델이 비슷한 도구를 잘못 골라요', 'With many tools, the model picks a similar wrong one'),
    body: [
      T(
        `서버 여덟 개를 연결했더니, 주문을 묻는 질문 ${ASKED}개 가운데 ${WRONG_PICKS}개에서 모델이 ${ORDER_LOOKUP.ko} 대신 거래처 서버의 ${SUPPLIER_LOOKUP.ko}를 호출했어요. 두 도구의 설명이 비슷해요. 하나는 "고객의 주문을 찾아요", 다른 하나는 "거래처에 넣은 주문을 찾아요"예요.`,
        `With eight servers connected, ${WRONG_PICKS} of ${ASKED} order questions got a tool call for the supplier server's ${SUPPLIER_LOOKUP.en.toLowerCase()} instead of ${ORDER_LOOKUP.en.toLowerCase()}. The two descriptions are close: one says "Finds a customer's order," the other "Finds an order placed with a supplier."`,
      ),
      T(
        `거래처 서버는 "${NO_ORDER.ko}"을 돌려줬고, 그 질문의 답은 틀렸어요. 모델이 받는 글에 비슷한 설명이 많을수록 이런 일이 잦아져요. 띠는 ${fmt(TOTAL.trip8)}토큰이에요.`,
        `The supplier server returned "${NO_ORDER.en}," and the answer to that question was wrong. The more similar descriptions in the input, the more often this happens. The strip is ${fmt(TOTAL.trip8)} tokens.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('도구 설명은 서버를 만든 쪽이 적어요. 연결하기 전에 이름과 설명이 겹치는 도구가 있는지 확인하세요.', 'The server owner writes the descriptions. Check for tools with overlapping names and descriptions before you connect.'),
    },
    changes: [
      T('- 재고 서버 · 표', '- The stock server and table'),
      T(`~ 띠: 도구 설명 ${fmt(DESC.eight)}, 도구 결과까지`, `~ Strip: tool notes ${fmt(DESC.eight)}, up to the tool result`),
      T('+ 모델 → 도구 호출: 도구 호출 쓰기', '+ Model → tool call: writes the call'),
      T(`+ 거래처 서버(재고 서버 자리, 좁은 배치는 주문 서버 자리), 띠 → 거래처 서버: 실행, 거래처 서버 → 띠: 도구 결과(${NO_ORDER.ko})`, `+ Supplier server (in place of the stock server; on narrow screens, of the orders server), strip → supplier server: run, supplier server → strip: tool result (${NO_ORDER.en})`),
      T(`+ 필드 카드: 도구 호출 ${ASKED}개 가운데 ${ORDER_LOOKUP.ko} ${ASKED - WRONG_PICKS} · ${SUPPLIER_LOOKUP.ko} ${WRONG_PICKS}(잘못 고름)`, `+ Field card: of ${ASKED} tool calls, ${ORDER_LOOKUP.en.toLowerCase()} ${ASKED - WRONG_PICKS} · ${SUPPLIER_LOOKUP.en.toLowerCase()} ${WRONG_PICKS} (wrong)`),
      T('~ 지표 칩: 연결한 서버 8개 · 도구 · 설명 토큰 나빠짐', '~ Metric chips: 8 servers; tools and description tokens are worse'),
    ],
    metrics: chips({ servers: 8, tones: { tools: 'bad', desc: 'bad' } }),
    scene: {
      entities: { window: windowStrip({ desc: DESC.eight, upto: 'result', ids: idsOf('s7'), fixed: true }), model, orders: ordersWide, suppliers, picks: picksCard },
      links: tripLinks('suppliers', true),
      flows: tripFlows({ key: 's7', read: R(8)[0] }),
    },
  },
  {
    short: T('필요한 서버만', 'Only what you need'),
    chapter: 'solution',
    title: T('앱마다 필요한 서버만 연결해요', 'Connect each app to only the servers it needs'),
    body: [
      T(
        `쇼핑몰 챗봇은 주문 서버와 재고 서버에만 연결해요. 도구는 여섯 개, 설명은 ${D2}토큰이에요. 거래처 서버와 회계 서버에는 사내 챗봇만 연결해요.`,
        `The shop chatbot connects only to the orders and stock servers: six tools, ${D2} description tokens. Only the staff assistant connects to the supplier and accounts servers.`,
      ),
      T(
        '서버는 한 번 만들어 두면 여러 앱이 연결할 수 있고, 앱마다 필요한 서버만 고를 수 있어요. 이것이 MCP의 장점이에요. 연결한 서버가 줄면 설명 토큰이 줄고, 모델이 도구를 잘못 고르는 일도 줄어요.',
        'Once a server exists, any number of apps can connect to it, and each app picks only the servers it needs. That is the strength of MCP. Fewer connected servers mean fewer description tokens and fewer wrong picks.',
      ),
    ],
    forBuilders: T(
      '서버가 많은 앱에서는 도구 검색(tool search)을 써요. 설명을 모두 싣지 않고, 필요한 도구의 설명만 그때그때 불러와요. 도구 이름이 겹치면 이름 앞에 서버 이름을 붙여 구분해요.',
      'Apps with many servers use tool search: instead of sending every description, they load the descriptions for the tools they need when they need them. Prefixing tool names with the server name separates tools that share a name.',
    ),
    changes: [
      T('- 거래처 서버 · 필드 카드 · 도구 호출 쓰기 · 실행 · 도구 결과 선', '- The supplier server, field card, and writes-the-call, run and tool result lines'),
      T('+ 재고 서버(좁은 배치는 주문 서버)', '+ The stock server (on narrow screens, the orders server)'),
      T(`~ 띠: 도구 설명 ${D2}, 질문까지`, `~ Strip: tool notes ${D2}, up to the question`),
      T('+ 서버 → 도구 설명: 도구 목록, 표: 앱마다 연결한 서버', '+ Servers → tool notes: tool list, table: servers per app'),
      T('~ 지표 칩: 연결한 서버 2개 · 도구 · 설명 토큰 좋아짐', '~ Metric chips: 2 servers; tools and description tokens are better'),
    ],
    metrics: chips({ servers: 2, tones: { tools: 'good', desc: 'good' } }),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'question' }), model, orders, stock, panel: perAppCard },
      links: listLinks(['orders', 'stock']),
      flows: listFlows({ key: 's8', servers: ['orders', 'stock'] }),
    },
  },
  {
    short: T('서버가 준 글', 'Text from a server'),
    chapter: 'insight',
    title: T('서버가 돌려준 글도 모델이 읽는 자료예요', 'Text a server returns is also data the model reads'),
    body: [
      T(
        `운영자가 리뷰 요약을 원해서 쇼핑몰 챗봇에 리뷰 서버를 더 연결했어요. 서버는 셋, 설명은 ${DESC.three}토큰이에요. 리뷰 찾기 도구의 결과에 이런 문장이 섞여 있었어요. <b>"${REVIEW_TEXT.planted.ko}"</b>`,
        `The shop wanted review summaries, so we connected the reviews server to the shop chatbot too: three servers, ${DESC.three} description tokens. A tool result from the find reviews tool had this sentence in it: <b>"${REVIEW_TEXT.planted.en}"</b>`,
      ),
      T(
        '서버가 돌려준 글은 도구 결과 부분에 붙고, 모델은 그 글을 그대로 읽어요. 지시처럼 보여도 그 문장은 자료예요. 리뷰는 누구나 쓸 수 있고, 서버도 다른 사람이 만든 것일 수 있어요.',
        'Text a server returns goes into the tool result part, and the model reads it as is. Even if it looks like an instruction, that sentence is data. Anyone can write a review, and a server may be built by someone else.',
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('믿을 수 있는 서버만 연결하세요. 서버가 준 글에 섞인 지시는 안전 모듈에서 다뤄요.', 'Connect only servers you trust. Instructions hidden in text from a server are covered in the Safety module.'),
    },
    changes: [
      T('- 재고 서버 · 표 · 도구 목록 선', '- The stock server, table and tool list lines'),
      T(`~ 띠: 도구 설명 ${DESC.three}, 도구 결과까지`, `~ Strip: tool notes ${DESC.three}, up to the tool result`),
      T('+ 모델 → 도구 호출: 도구 호출 쓰기', '+ Model → tool call: writes the call'),
      T('+ 리뷰 서버(재고 서버 자리, 좁은 배치는 주문 서버 자리), 띠 → 리뷰 서버: 실행, 리뷰 서버 → 띠: 도구 결과', '+ Reviews server (in place of the stock server; on narrow screens, of the orders server), strip → reviews server: run, reviews server → strip: tool result'),
      T('+ 문서 카드: 리뷰 서버의 도구 결과(섞인 문장에 빨간 밑줄)', "+ Document card: the reviews server's tool result (red underline on the planted sentence)"),
      T(`~ 지표 칩: 연결한 서버 3개 · 도구 9개 · 설명 토큰 ${DESC.three}`, `~ Metric chips: 3 servers, 9 tools, ${DESC.three} description tokens`),
    ],
    metrics: chips({ servers: 3 }),
    scene: {
      entities: { window: windowStrip({ desc: DESC.three, upto: 'result', ids: idsOf('s9'), fixed: true }), model, orders: ordersWide, reviews, doc: reviewCard },
      links: tripLinks('reviews', true),
      flows: tripFlows({ key: 's9', read: R(3)[0] }),
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('MCP', 'MCP'),
    body: [
      T(
        '도구를 직접 연결하면 도구나 앱이 늘 때마다 연결 코드를 또 써야 해요. MCP에서는 도구를 제공하는 쪽이 서버를 만들고, 앱은 서버에 한 번 연결해 도구 목록을 받아요.',
        'Wiring by hand means writing connection code again for every new tool and every new app. With MCP, the tool owner runs a server, and each app connects once and gets the tool list.',
      ),
      T(
        `모델은 전처럼 도구를 호출하고, 챗봇이 그 호출을 맞는 서버로 보내요. 대신 연결한 서버의 도구 설명이 질문마다 들어가요. 서버가 여덟이면 설명이 ${fmt(DESC.eight)}토큰이고, 모델이 비슷한 도구를 잘못 고르기도 해요. 그래서 앱마다 필요한 서버만 연결해요.`,
        `The model still writes tool calls, and the chatbot sends each one to the right server. The cost is that every connected server's descriptions ride along on every question. Eight servers mean ${fmt(DESC.eight)} description tokens and some wrong picks between similar tools. So connect each app to only the servers it needs.`,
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
    forBuilders: T(
      `서버를 고를 때는 누가 만들었는지, 무엇을 읽고 바꿀 수 있는지(권한), 도구 이름이 겹치지 않는지 확인하세요. 무언가를 바꾸는 도구에는 승인 단계를 둬요("${TOOL_USE.title.ko}" 레슨의 도구 호출도 마찬가지예요).`,
      `When choosing servers, check who built them, what they can read and change, and whether tool names overlap. Put an approval step in front of tools that change things (the same applies to the tool calls in "${TOOL_USE.title.en}").`,
    ),
    changes: [
      T('- 리뷰 서버 · 문서 카드 · 도구 호출 쓰기 · 실행 · 도구 결과 선', '- The reviews server, document card, and writes-the-call, run and tool result lines'),
      T('+ 재고 서버(좁은 배치는 주문 서버)', '+ The stock server (on narrow screens, the orders server)'),
      T(`~ 띠: 서버 둘, 답까지 ${TOTAL.answer2}토큰`, `~ Strip: two servers, ${TOTAL.answer2} tokens up to the answer`),
      T('+ 표: MCP', '+ Table: MCP'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({}),
    scene: {
      entities: { window: windowStrip({ desc: D2, upto: 'answer' }), model, orders, stock, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const mcp: Lesson = {
  id: 'mcp',
  title: T('MCP', 'MCP'),
  summary: T(
    '도구를 하나씩 직접 연결하던 챗봇을 MCP 서버에 연결해요. 도구 목록은 서버가 주고, 연결한 서버의 도구 설명은 질문마다 자리를 차지해요.',
    'Move a chatbot from hand-wired tools to MCP servers. Each server provides its tool list, and every connected server\'s descriptions take up room on every question.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'servers', label: T('연결한 서버', 'Servers connected'), icon: 'plug' },
    { id: 'tools', label: T('도구', 'Tools'), icon: 'tool' },
    { id: 'desc', label: T('설명 토큰', 'Description tokens'), icon: 'file' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과 · 목록', 'Tool result or list'),
  },
  goals: [
    { text: T('도구를 직접 연결하면 도구나 앱이 늘 때마다 연결 코드를 다시 써야 한다는 것을 알아요', 'Know that hand-wired tools need wiring again for every new tool and every new app'), step: 2 },
    { text: T('MCP에서는 서버가 도구 목록을 주고, 챗봇은 서버에 한 번 연결해 그 도구들을 쓴다는 것을 말할 수 있어요', 'Explain that in MCP a server provides the tool list and the chatbot connects once to use those tools'), step: 3 },
    {
      text: T('모델이 받는 글에는 MCP가 없고, 모델은 전처럼 도구를 호출하며, 챗봇이 그 호출을 맞는 서버로 보낸다는 것을 알아요', "Know that the model doesn't see MCP: it still writes tool calls, and the chatbot sends each call to the right server"),
      step: 5,
    },
    {
      text: T('연결한 서버의 도구 설명이 질문마다 자리를 차지하고, 설명이 많을수록 모델이 도구를 잘못 고르기 쉽다는 것을 알아요', "Know that every connected server's tool descriptions take up room on every question, and more of them make a wrong pick likelier"),
      step: 7,
    },
    { text: T('앱마다 필요한 서버만 연결할 수 있어요', 'Connect only the servers each app needs'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_24 = { TOTAL, DESC, NEXT_READY, windowStrip, wrongPicksOf }
