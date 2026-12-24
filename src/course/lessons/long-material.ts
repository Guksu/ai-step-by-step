// 13강: 긴 자료 다루기. 설계는 docs/lessons/13-long-material.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 네 번째 레슨을 본 운영자가 가게 자료 다섯 가지(60,000토큰)를 모두 설정 부분에 넣었다. 창(100,000)에는 다 들어가지만,
// 고객이 첫 레슨의 질문을 다시 묻자 챗봇은 지난 공지의 14일로 답했다(맞는 답은 안내의 7일). 섞인 자료와 가운데에 묻힌 내용을 보고,
// 필요한 자료만 골라 넣기, 너무 많이 뺐을 때, 머리글, 인용을 차례로 본다.
// 숫자는 예시다. 자료, 테스트 질문의 결과, 말풍선의 글, 막대는 lib/material.ts에서 나온다. 맞힌 질문 칩은 판의 칸에서 센다.
import type { BarsEntity, BoardEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { askBurst, bubble, fmt, model as shopModel, packetsOf, QUESTION, readLink as shopReadLink, T, TOKENS } from '../lib'
import {
  AMOUNT_LABEL,
  AMOUNTS,
  amountParts,
  CANDIDATES,
  type Amount,
  type Column,
  LONG_TOKENS,
  MATERIAL_CUES,
  MATERIALS,
  materialOf,
  NOTICES,
  PICKED_PRODUCTS,
  POSITION_TRIES,
  POSITIONS,
  PRODUCT_FACTS,
  QUESTIONS,
  QUOTE,
  relevantOf,
  relevantPct,
  resultsOf,
  STORY,
  WINDOW,
  WRONG_DAYS,
  type MaterialCueId,
} from '../lib/material'
import { nextLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const N = QUESTIONS.length
const L = LONG_TOKENS
const TAG = TOKENS.tag
const NEXT = nextLessonMeta('long-material')!

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

/** 띠 구간의 이름(범례가 같은 이름을 쓴다). 자료 다섯의 이름은 lib/material.ts */
export const SEG_LABEL = {
  question: T('질문', 'Question'),
  quote: T('인용문', 'Quote'),
  answer: T('답', 'Answer'),
}
/** 띠의 자료 구간과 범례의 이름(자료마다 나누지 않는다. 이유는 windowStrip의 주석에 있다) */
export const MATERIAL_LABEL = T('자료', 'Material')
/** 지시 구간의 범례 이름. 단계마다 지시가 달라 이름도 다르다(12강과 같다) */
export const CUE_LABEL: Record<MaterialCueId, Text> = {
  headers: T('우선순위 지시', 'Notes first'),
  quote: T('인용 지시', 'Quote first'),
}
/** 2단계 띠 위의 표시: 안내의 7일, 공지의 14일 */
export const MARK = { notes: T('7일', '7 days'), notices: T('14일', '14 days') }

export const RESULT_NAME = { right: T('맞음', 'Right'), wrong: T('틀림', 'Wrong') }
export const BOARD_TITLE = T(`테스트 질문 ${N}개`, `${N} test questions`)
/** 직접 해 보기 "자료 양" */
export const CHOICE_LABEL = T('자료 양', 'How much material')
/** 띠와 범례의 제목: 창 크기만 쓴다(합을 쓰면 지시, 질문, 답이 들어가 칩의 자료 양과 어긋난다) */
export const WINDOW_TITLE = T(`창 · ${fmt(WINDOW)}토큰`, `Window · ${fmt(WINDOW)} tokens`)

const tokensOf = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const OF = ' / '
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const M = MATERIALS

// ── 자리 ──────────────────────────────────────────────────
// 12강과 같은 무대다. 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다. 고객의 질문은 왼쪽 아래(넓은 배치만).
// 넓은 배치의 오른쪽 열에 범례 → 판, 막대, 요약표 → 챗봇의 답(4단계는 위치별 막대)을 쌓는다. 좁은 배치는 카드가 모두 아래 줄에 쌓이고,
// 말풍선은 판보다 위 칸에 두어 한 줄 답이라도 늘 판 위에 온다

const AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-160, -10] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [160, 90] },
  phone: { wide: [-190, 240], tall: [-10, 200] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7] },
  answer: { wide: [7.6, 3.4], tall: [0.12, 8] },
  board: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  bars: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  places: { wide: [7.6, 3.4], tall: [0.12, 8] },
  placesBoard: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  panel: { wide: [7.4, 1.7], tall: [0.12, 9.9] },
}

/** 띠의 길이(창 길이). 단계마다 같고, 자료 양이 바뀌면 채운 부분과 남은 자리의 비율만 바뀐다(2강 9단계와 같다) */
export const STRIP_WIDTH = { wide: 330, tall: 200 }
/**
 * 작은 구간의 최소 길이를 줄이는 기준(엔진의 baseCapacity). 창 100,000에서 1,000짜리 안내와 9토큰 질문이 2강의 최소 길이(30)를
 * 받으면 작은 구간 여섯이 띠의 절반을 차지해 자료 60,000이 실제 비율(60%)보다 짧아 보인다. 그래서 하한(띠 길이의 3%)까지 줄인다
 */
const BASE_CAPACITY = 20000

// ── 판 ────────────────────────────────────────────────────

/** 테스트 질문 열 개의 판. 칸 이름과 결과는 lib/material.ts의 표, 결과는 둘(맞음, 틀림) */
export const board = (column: Column, at: Placement = AT.board): BoardEntity => ({
  kind: 'board',
  title: BOARD_TITLE,
  cells: QUESTIONS.map((t, i) => ({ label: t.label, result: resultsOf(column)[i] === 'right' ? 'grounded' : 'made-up' })),
  results: ['grounded', 'made-up'],
  names: { grounded: RESULT_NAME.right, 'made-up': RESULT_NAME.wrong },
  // 12강처럼 오른쪽 열에 범례, 판, 말풍선을 함께 쌓으므로 큰 무대에서도 한 줄 열 칸이다
  slim: 'always',
  at,
})
/** 맞힌 질문의 수: 판의 칸에서 센다(칩, 본문, 스크린 리더용 글이 같은 값) */
export const rightOn = (column: Column) => board(column).cells.filter((c) => c.result === 'grounded').length
const RIGHT = Object.fromEntries([...AMOUNTS, 'headers', 'quote'].map((c) => [c, rightOn(c as Column)])) as Record<Column, number>

// ── 지표 ──────────────────────────────────────────────────
// 자료, 쓰이는 비율, 맞힌 질문(설계 4절). 좋아짐/나빠짐은 맞힌 질문에만 붙인다(5단계 좋아짐, 6단계 나빠짐, 9단계 좋아짐).
// 칩의 표시는 단계마다 정해 둔 것이라, 7단계에서 고른 값(골라 넣음 9)을 보고 8단계로 넘어오면 "9 → 8 좋아짐"으로 읽힌다. 그래서 8단계에는 붙이지 않는다

type Tone = 'good' | 'bad'
const chips = (o?: { amount: Amount; right: number; tone?: Tone }): Metrics => ({
  material: o ? { value: tokensOf(materialOf(o.amount)) } : null,
  relevant: o ? { value: `${relevantPct(o.amount)}%` } : null,
  right: o ? { value: `${o.right}${OF}${N}`, ...(o.tone ? { tone: o.tone } : {}) } : null,
})

// ── 그림 요소(id는 단계 사이에 유지한다) ───────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone }
const model = { ...shopModel, at: AT.model }

/** 고객의 질문. 넓은 배치에만 둔다(9, 12강과 같다. 질문은 본문에 적혀 있다) */
const ask: BubbleEntity = { ...bubble({ from: 'user', name: CUSTOMER, text: STORY.ask, maxWidth: { wide: 230, tall: 330 }, at: AT.ask }), only: 'wide' }

/** 챗봇의 답. live: 챗봇 부분을 채우는 흐름의 도착으로 글이 늘어난다(chatbot()이 정한다). bad면 빨간 테두리와 이름 줄의 "틀림", 14일에 빨간 밑줄 */
const reply = ({ text, live, bad = false }: { text: Text; live: BubbleEntity['live']; bad?: boolean }): BubbleEntity => ({
  ...bubble({
    from: 'ai',
    name: bad ? T(`${CHATBOT.ko} · ${RESULT_NAME.wrong.ko}`, `${CHATBOT.en} · ${RESULT_NAME.wrong.en}`) : CHATBOT,
    text,
    maxWidth: { wide: 270, tall: 400 },
    at: AT.answer,
    ...(live ? { live } : {}),
  }),
  ...(bad ? { tone: 'bad' as const, marks: [{ text: WRONG_DAYS, tone: 'bad' as const }] } : {}),
})

// ── 띠 ────────────────────────────────────────────────────
// 창이 있는 이름표 띠(엔진의 tagged + capacity): 설정 부분(이름표, 자료, 지시), 고객 부분(이름표, 질문), 챗봇 부분(이름표, 인용문, 답), 남은 자리.
// 구간은 자료마다 하나이고, 5단계의 고른 상품 넷도 한 구간(800)이다. 머리글(8, 9단계)은 자료 앞의 짧은 마디(띠 위로 솟은 흰 판, Thing.tsx)이고, 지시는 설정과 같은 역할이라 옅게 칠한다

/** 이름표: 그 부분의 역할 색(9강과 같다) */
const tag = (id: string, role: StripSegment['role']): StripSegment => ({ id: `tag-${id}`, label: T('이름표', 'Tag'), size: TAG, role, tag: true })

type Answer = 'wrong' | 'right' | 'quoted'
type Fill = StripSegment['fill']
/** 쓰기 흐름의 이름: 인용문(quote), 답(say). 7단계는 고른 값을 붙여 값을 바꾸면 처음부터 다시 쓴다 */
type FlowIds = { quote: string; say: string; write: string; read: string }
const IDS: FlowIds = { quote: 'quote', say: 'say', write: 'write', read: 'read' }

/**
 * 모델이 받는 글. amount: 설정 부분의 자료, headers: 자료마다 머리글, cues: 설정 부분 끝의 지시, answer: 챗봇 부분(quoted면 인용문 → 답).
 * filling이면 챗봇 부분이 쓰기 흐름을 따라 차오른다(아니면 다 쓴 상태). marks: 2단계의 표시
 */
const windowStrip = ({
  amount,
  headers = false,
  cues = [],
  answer = 'right',
  filling = false,
  ids = IDS,
  marks = false,
}: {
  amount: Amount
  headers?: boolean
  cues?: MaterialCueId[]
  answer?: Answer
  filling?: boolean
  ids?: FlowIds
  marks?: boolean
}): StripEntity => {
  const fill = (flow: string, tokens: number): { fill?: Fill } => (filling ? { fill: { flow, pieces: packetsOf(tokens) } } : {})
  // 자료 구간의 이름은 모두 "자료"다. 같은 역할 색이라 범례에 자료마다 줄을 두어도 띠의 어느 구간인지 구별할 수 없고,
  // 줄이 다섯이면 좁은 배치(294, 356, 398)에서 범례가 한 열로 길어져 그림이 들어가지 않는다. 그래서 이웃한 자료는 면을 번갈아 옅게 칠하고(11강의 예시와 같다),
  // 범례는 한 줄 "자료 60,000"(칩과 같은 수)으로 쓴다. 어느 자료인지는 2단계의 표시, 3, 4단계의 막대, 본문에서 알려 준다
  const material = amountParts(amount).flatMap((p, i): StripSegment[] => {
    // 오른쪽으로 펴면 읽기 선(넓은 배치)과 공지의 표시(좁은 배치)를 덮으므로 안내의 표시는 왼쪽으로 편다
    const mark = marks && (p.id === 'notes' || p.id === 'notices') ? { mark: MARK[p.id], ...(p.id === 'notes' ? { markSide: { wide: 'left' as const, tall: 'left' as const } } : {}) } : {}
    return [
      ...(headers ? [{ id: `header-${p.id}`, label: T('머리글', 'Header'), size: L.header, role: 'system' as const, header: true as const, fadeIn: true as const }] : []),
      { id: p.id, label: MATERIAL_LABEL, size: p.tokens, role: 'system', ...(i % 2 ? { tone: 'light' as const } : {}), alternate: true, ...mark },
    ]
  })
  // 지시는 단계마다 다른 글이라 id를 나눈다. 새 지시는 불투명도로 나타난다(12강과 같다)
  const cue = (id: MaterialCueId): StripSegment => ({ id: `cue-${id}`, label: CUE_LABEL[id], size: MATERIAL_CUES[id].tokens, role: 'system', tone: 'light', fadeIn: true })
  const quote: StripSegment = { id: 'quote', label: SEG_LABEL.quote, size: L.quote, role: 'model', tone: 'light', fadeIn: true, ...fill(ids.quote, L.quote) }
  const say: StripSegment = { id: 'answer', label: SEG_LABEL.answer, size: L.answer, role: 'model', ...fill(ids.say, L.answer) }
  return {
    kind: 'strip',
    title: WINDOW_TITLE,
    segments: [
      tag('setup', 'system'),
      ...material,
      ...cues.map(cue),
      tag('customer', 'user'),
      { id: 'question', label: SEG_LABEL.question, size: QUESTION, role: 'user' },
      tag('chatbot', 'model'),
      ...(answer === 'quoted' ? [quote] : []),
      say,
    ],
    capacity: WINDOW,
    baseCapacity: BASE_CAPACITY,
    tagged: true,
    width: STRIP_WIDTH,
    at: AT.window,
    legendAt: AT.legend,
  }
}

/** 띠의 합(지시, 머리글, 이름표, 질문, 답까지 더하므로 칩의 자료 양과 다르다) */
export const usedOf = (o: Parameters<typeof windowStrip>[0], lang: 'ko' | 'en' = 'ko') =>
  windowStrip(o).segments.reduce((a, s) => a + (typeof s.size === 'number' ? s.size : s.size[lang]), 0)

// ── 카드 ──────────────────────────────────────────────────

const candidates: BarsEntity = {
  kind: 'bars',
  role: 'model',
  title: T('"받은 날부터" 다음 토큰 후보', 'Next token after "You have"'),
  items: CANDIDATES.map((c) => ({ label: c.label, p: c.pct / 100, text: T(`${c.pct}%`, `${c.pct}%`) })),
  picked: 0,
  at: AT.bars,
}

/** 4단계: 같은 문장을 놓은 위치마다 맞힌 비율. 세 위치를 같은 기준으로 비교하도록 100%에서 막대가 꽉 찬다 */
const places: BarsEntity = {
  kind: 'bars',
  role: 'system',
  title: T('문장 위치별 맞힌 비율', 'Right answers by position'),
  items: POSITIONS.map((p) => ({ label: p.label, p: p.pct / 100, text: T(`${p.pct}%`, `${p.pct}%`) })),
  scale: 'whole',
  at: AT.places,
}

/** 10단계 요약표 */
const recap: PanelEntity = {
  kind: 'panel',
  title: T('긴 자료 다루기', 'Working with long material'),
  lines: [
    { label: T('다 넣으면', 'All in'), value: T('지난 자료 섞임, 가운데 묻힘', 'Old info mixes in, middle lost'), word: true },
    { label: T('골라 넣기', 'Hand-picking'), value: T('질문마다 필요한 자료만', "Just what's needed"), word: true },
    { label: T('너무 빼면', 'Too little'), value: T('다시 지어냄', 'It makes things up again'), word: true },
    { label: T('다 넣어야 하면', 'Need it all'), value: T('머리글과 우선순위', 'Headers, which to follow'), word: true },
    { label: T('인용', 'Quoting'), value: T('쓸 문장을 먼저', 'Quote the sentences first'), word: true },
  ],
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 고객의 휴대폰에서 띠의 고객 부분(질문 구간)으로 */
const askLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}

/** 받는 글 전체를 읽는다(12강의 선) */
const readLink: Link = { ...shopReadLink(), shortLabel: T('읽기', 'read'), labelSnug: true, fromAnchor: { wide: { roof: 0.25 }, tall: { roof: 0.3 } }, toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.3 } }, over: { wide: 28, tall: 14 } }
/** 이어 쓰기 선이 없는 단계(2, 3, 4, 10)의 읽기 선. 좁은 배치에서 지붕에 바짝 붙여 건너간다(12강과 같다) */
const readLinkLow: Link = { ...readLink, over: { wide: 28, tall: 0 } }
/** 2단계의 읽기 선. 0.25나 0.3에서 나가면 공지 표시의 세로 선과 점을 건너가므로 표시 둘(안내 "7일", 공지 "14일")보다 뒤에서 나간다 */
const readLinkMarks: Link = { ...readLinkLow, fromAnchor: { wide: { roof: 0.8 }, tall: { roof: 0.8 } }, over: { wide: 0, tall: 0 } }

/** 모델이 챗봇 부분을 이어 쓴다. 선은 새 토큰이 붙는 끝(답)에 내려앉는다(12강과 같다) */
const fillLink: Link = {
  from: 'model',
  to: 'window',
  fromAnchor: { roof: 0.72 },
  toAnchor: { segment: 'answer' },
  over: { wide: 40, tall: 8 },
  label: T('이어 쓰기', 'continues'),
  shortLabel: T('쓰기', 'writes'),
}

/** 모델에서 고객의 휴대폰으로(12강과 같은 자리) */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

/** 읽기 묶음의 길이. 읽는 데도 시간이 들므로(6단계 본문) 자료 양을 따라 길어진다 */
const READ_COUNT: Record<Amount, number> = { notes: 4, picked: 5, products: 9, all: 12 }

/** 챗봇 부분을 채우는 쓰기 묶음의 패킷 간격(12강과 같다) */
const FILL_GAP = 34
const fillBurst = ({ id, tokens, after }: { id: string; tokens: number; after: string }): Flow => ({ id, route: ['fill'], kind: 'token', mode: 'burst', count: packetsOf(tokens), gap: FILL_GAP, after })

type Chatbot = { flows: Flow[]; live: NonNullable<BubbleEntity['live']> }

/**
 * 질문 → 읽기 → 챗봇 부분 채우기(인용문 → 답) → 고객 화면. 말풍선은 챗봇 부분을 채우는 흐름의 도착으로 글을 늘린다
 * (12강의 live.over. 띠와 말풍선이 어느 언어와 배치에서든 함께 끝난다). 인용한 줄도 고객 화면에 보이므로 두 흐름을 함께 센다
 */
const chatbot = ({ amount, quoted = false, ids = IDS, asked = true }: { amount: Amount; quoted?: boolean; ids?: FlowIds; asked?: boolean }): Chatbot => {
  const read: Flow = { id: ids.read, route: ['read'], kind: 'prompt', mode: 'burst', count: READ_COUNT[amount], gap: 6, ...(asked ? { after: 'ask' } : {}) }
  const quote = fillBurst({ id: ids.quote, tokens: L.quote, after: ids.read })
  const say = fillBurst({ id: ids.say, tokens: L.answer, after: quoted ? ids.quote : ids.read })
  const fills = quoted ? [quote, say] : [say]
  const pieces = fills.reduce((n, f) => n + (f.count ?? 0), 0)
  const write: Flow = { id: ids.write, route: ['write'], kind: 'token', mode: 'burst', count: pieces, gap: FILL_GAP, after: ids.read }
  // 인용하는 단계는 흐름마다 줄 하나를 쓴다. 인용한 줄은 인용문 흐름이, 답 줄은 답 흐름이 쓴다(끝나는 때는 같다)
  const over = quoted ? fills.map((f) => f.count ?? 0) : pieces
  return { flows: [...(asked ? [askBurst(4)] : []), read, ...fills, write], live: { flow: fills.map((f) => f.id), from: 0, over } }
}

const askLinks = { ask: askLink, read: readLink, fill: fillLink, write: writeLink }

const BOT = {
  all: chatbot({ amount: 'all' }),
  picked: chatbot({ amount: 'picked' }),
  notes: chatbot({ amount: 'notes' }),
  quoted: chatbot({ amount: 'all', quoted: true }),
}

/** 말풍선의 글: 1번 질문(이야기의 질문)이 그 설정에서 맞았는지 */
const storyText = (column: Column): { text: Text; bad: boolean } =>
  QUESTIONS[0].results[column] === 'right' ? { text: column === 'quote' ? STORY.quoted : STORY.right, bad: false } : { text: STORY.wrong, bad: true }

// ── 7단계: 자료 양 ────────────────────────────────────────

const isAmount = (v: ControlValue): v is Amount => typeof v === 'string' && (AMOUNTS as readonly string[]).includes(v)

export const amountView = (value: ControlValue) => {
  const amount: Amount = isAmount(value) ? value : 'all'
  // 흐름 id에 고른 값을 넣는다. 그래서 값을 바꾸면 읽기와 쓰기가 처음부터 다시 흐르고 말풍선도 처음부터 쓴다
  const ids: FlowIds = { quote: `quote-${amount}`, say: `say-${amount}`, write: `write-${amount}`, read: `read-${amount}` }
  const bot = chatbot({ amount, ids, asked: false })
  const story = storyText(amount)
  const scene: Scene = {
    entities: {
      phone,
      ask,
      window: windowStrip({ amount, answer: story.bad ? 'wrong' : 'right', filling: true, ids }),
      model,
      answer: reply({ text: story.text, live: bot.live, bad: story.bad }),
      board: board(amount),
    },
    links: { read: readLink, fill: fillLink, write: writeLink },
    flows: bot.flows,
  }
  const right = RIGHT[amount]
  const announce = T(
    `자료 양 ${AMOUNT_LABEL[amount].ko}. 자료 ${fmt(materialOf(amount))}토큰, 쓰이는 비율 ${relevantPct(amount)}%, 맞힌 질문 ${right}${OF}${N}.`,
    `How much material: ${AMOUNT_LABEL[amount].en}. Material ${fmt(materialOf(amount))} tokens, relevant ${relevantPct(amount)}%, questions right ${right}${OF}${N}.`,
  )
  return { scene, metrics: chips({ amount, right }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const ALL = materialOf('all')
const PICKED = materialOf('picked')
const NOTES = materialOf('notes')
const USED_ALL = relevantOf('all')
/** 상품 설명 가운데 테스트 질문에 쓰이는 양 */
const PRODUCTS_USED = M.products.relevant
const P = PRODUCT_FACTS
const C = CANDIDATES
const POS = POSITIONS
const cueText = (id: MaterialCueId) => MATERIAL_CUES[id].text

const steps: Step[] = [
  {
    short: T('다 넣음', 'Everything'),
    chapter: 'problem',
    title: T('자료를 다 넣었더니 답이 틀렸어요', 'With all the material in, the answer came out wrong'),
    body: [
      T(
        `네 번째 레슨에서 쇼핑몰 안내를 넣자 챗봇이 지어낸 답이 줄었어요. 그 모습을 본 운영자는 이번에는 가게의 자료를 전부 설정 부분에 넣었어요. ${M.notes.long.ko}, ${M.faq.long.ko}, ${M.products.long.ko}, ${M.notices.long.ko}, ${M.reviews.long.ko}까지 다섯 가지, 모두 ${fmt(ALL)}토큰이에요.`,
        `In the fourth lesson, adding the shop notes meant the chatbot made up fewer answers. Seeing that, the shop owner went further this time and put all of the shop's material into the setup part. That meant the ${M.notes.long.en}, frequently asked questions (FAQ), ${M.products.long.en}, ${M.notices.long.en} and ${M.reviews.long.en}. That's five kinds of material, ${fmt(ALL)} tokens in all.`,
      ),
      T(
        `고객이 첫 레슨의 질문을 다시 물었어요. <b>${q(STORY.ask).ko}</b> 챗봇은 <b>${q(STORY.wrong).ko}</b>라고 답했어요. 맞는 답은 쇼핑몰 안내에 적힌 7일이에요. 말풍선의 빨간 밑줄이 틀린 기간이에요.`,
        `A customer asked the question from the first lesson again, <b>${q(STORY.ask).en}</b> The chatbot answered, <b>${q(STORY.wrong).en}</b> The right answer is 7 days, as the shop notes say. The red underline in the bubble marks the wrong number.`,
      ),
      T(
        `운영자는 네 번째 레슨에서처럼 이번 자료에 맞춰 테스트 질문 ${N}개를 정해 물었어요. ${N}개 가운데 ${RIGHT.all}개만 맞았어요. 답이 쇼핑몰 안내에 있는 1~3번도 틀렸어요. 그림의 판에서 체크 표시가 맞힌 질문, 빨간 세모가 틀린 질문이에요. 숫자는 모두 설명을 위한 예시예요.`,
        `As in the fourth lesson, the owner set up ${N} test questions, this time for the new material. Only ${RIGHT.all} came back right. Even questions 1 to 3, whose answers are in the shop notes, were wrong. On the board, a check mark is a question answered right and a red triangle is one answered wrong. All the numbers are examples.`,
      ),
    ],
    changes: [
      T("+ 고객의 휴대폰 · 모델", "+ The customer's phone · model"),
      T(`+ 말풍선: 고객의 질문, 챗봇의 답(빨간 테두리, "${WRONG_DAYS.ko}"에 빨간 밑줄)`, `+ Bubbles: the customer's question, and the chatbot's answer (red outline, "${WRONG_DAYS.en}" underlined in red)`),
      T(
        `+ 띠(모델이 받는 글): 창 ${fmt(WINDOW)}토큰. 설정 부분에 자료 다섯(안내 ${fmt(M.notes.tokens)} · 자주 묻는 질문 ${fmt(M.faq.tokens)} · 상품 ${fmt(M.products.tokens)} · 공지 ${fmt(M.notices.tokens)} · 후기 ${fmt(M.reviews.tokens)}), 고객 부분에 질문, 챗봇 부분에 답, 그 뒤에 남은 자리. 범례는 자료를 한 줄로 묶고, 띠에서 이웃한 자료는 번갈아 옅게 칠했어요`,
        `+ The strip (model input): a ${fmt(WINDOW)}-token window with five kinds of material in the setup part (notes ${fmt(M.notes.tokens)} · FAQ ${fmt(M.faq.tokens)} · products ${fmt(M.products.tokens)} · notices ${fmt(M.notices.tokens)} · reviews ${fmt(M.reviews.tokens)}), the question in the customer part, the answer in the chatbot part, and room left. The legend puts all the material on one line, and on the strip neighboring kinds of material alternate between solid and pale`,
      ),
      T(`+ 판: 테스트 질문 ${N}개(맞음 ${RIGHT.all} · 틀림 ${N - RIGHT.all})`, `+ Board: ${N} test questions (right ${RIGHT.all} · wrong ${N - RIGHT.all})`),
      T('+ 휴대폰 → 띠: 질문, 띠 → 모델: 읽기, 모델 → 챗봇 부분: 이어 쓰기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: question, strip → model: read, model → chatbot part: continues, model → phone: answer tokens'),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.all }),
    scene: {
      entities: { phone, ask, window: windowStrip({ amount: 'all', answer: 'wrong', filling: true }), model, answer: reply({ text: STORY.wrong, live: BOT.all.live, bad: true }), board: board('all') },
      links: askLinks,
      flows: BOT.all.flows,
    },
  },
  {
    short: T('무엇이 들었나', "What's in it"),
    chapter: 'setup',
    title: T('창에는 다 들어가요', 'It all fits in the window'),
    body: [
      T(
        `이 그림의 창은 ${fmt(WINDOW)}토큰이라 자료 ${fmt(ALL)}토큰이 다 들어가요. 띠 전체 길이가 창이고, 설정 부분의 다섯 자료 뒤에 고객의 질문과 챗봇의 답이 이어져요. 끝의 비어 있는 부분이 남은 자리예요. 두 번째 레슨에서는 창이 넘쳐 챗봇이 오래된 대화를 뺐지만, 여기서는 뺀 것이 없어요.`,
        `The window in this picture is ${fmt(WINDOW)} tokens, so all ${fmt(ALL)} tokens of material fit. The whole strip is the window. The five kinds of material in the setup part come first, followed by the customer's question and the chatbot's answer. The empty stretch at the end is room left. Unlike in the second lesson, the chatbot didn't have to drop any of the chat.`,
      ),
      T(
        `지표 칩의 쓰이는 비율은 넣은 자료 가운데 얼마가 테스트 질문에 실제로 쓰이는지를 나타내요. 다섯 자료 ${fmt(ALL)}토큰 가운데 테스트 질문에 쓰이는 것은 ${fmt(USED_ALL)}토큰이라 ${relevantPct('all')}%예요.`,
        `The "Relevant" chip shows the relevant share, the part of the material that the test questions actually use. Of the ${fmt(ALL)} tokens of material, they use ${fmt(USED_ALL)}, which makes ${relevantPct('all')}%.`,
      ),
      T(
        `이 자료에는 환불 기간이 두 번 나와요. 쇼핑몰 안내에는 이렇게 적혀 있어요. <b>${q(QUOTE.text).ko}</b> 지난 공지에는 이런 글이 있어요. <b>${q(NOTICES[0]).ko}</b> 띠 위의 "${MARK.notes.ko}" 표시와 "${MARK.notices.ko}" 표시가 두 문장이 놓인 자리예요.`,
        `The refund window shows up twice in this material. The shop notes say <b>${q(QUOTE.text).en}</b> One of the past notices says <b>${q(NOTICES[0]).en}</b> The labels "${MARK.notes.en}" and "${MARK.notices.en}" on the strip show where the two sentences sit.`,
      ),
    ],
    forBuilders: T(
      '컨텍스트 창이 커도 입력이 길면 첫 토큰이 나오기까지 더 오래 걸리고 비용도 늘어요. 창 크기는 넣을 수 있는 상한이고, 채워야 할 목표가 아니에요.',
      'Even with a large context window, a long input adds to time-to-first-token and to cost. The window size is a ceiling on what you can put in; it isn\'t a target to fill.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '- The phone, bubbles and board, and the phone → strip, continues and model → phone lines'),
      T(`+ 띠: 안내에 표시 "${MARK.notes.ko}", 공지에 표시 "${MARK.notices.ko}"`, `+ The strip: the label "${MARK.notes.en}" on the notes and "${MARK.notices.en}" on the notices`),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.all }),
    scene: {
      entities: { window: windowStrip({ amount: 'all', answer: 'wrong', marks: true }), model },
      links: { read: readLinkMarks },
      flows: [],
    },
  },
  {
    short: T('섞인 자료', 'Mixed material'),
    chapter: 'insight',
    title: T('지난 공지와 지금 안내가 섞였어요', 'Past notices got mixed up with the current notes'),
    body: [
      T(
        '여섯 번째 레슨에서 본 대로, 모델은 토큰마다 앞의 토큰을 얼마나 강하게 볼지 매겨요. 이 강도를 모두 더하면 100%예요. 환불 기간을 말하는 문장이 두 곳에 있으니, 답을 쓸 때 강도가 두 문장으로 나뉘어요.',
        'As the sixth lesson showed, for each token the model rates how strongly to look at each token before it, and those strengths add up to 100%. With a sentence about the refund window in two places, the strength is split between them when the answer gets written.',
      ),
      T(
        `공지에는 "2024년 12월 한 달" 동안이라고 적혀 있어요. 하지만 모델이 받는 글에는 오늘 날짜가 없어요. 여덟 번째 레슨에서 본 대로 모델은 오늘이 며칠인지 모르니, 이 공지의 기간이 끝났는지 판단할 수 없어요.`,
        `The notice covers "December 2024 only." But the model input has no date for today. As the eighth lesson showed, the model has no way to tell what today's date is, so it can't work out whether that notice has ended.`,
      ),
      T(
        `후보 막대는 "받은 날부터" 다음 자리에 모델이 매긴 확률이에요. "${C[0].label.ko}" 토큰이 ${C[0].pct}%, "${C[1].label.ko}" 토큰이 ${C[1].pct}%로 두 후보가 비슷하게 높고, 이번에는 14일이 조금 높았어요. "${C[2].label.ko}" 토큰은 ${C[2].pct}%, "${C[3].label.ko}" 토큰은 ${C[3].pct}%예요.`,
        `The bars are the likelihoods the model gave each candidate for the spot after "You have." "${C[0].label.en}" is at ${C[0].pct}% and "${C[1].label.en}" at ${C[1].pct}%, two candidates close together, and this time 14 came out a little higher. "${C[2].label.en}" is at ${C[2].pct}% and "${C[3].label.en}" at ${C[3].pct}%.`,
      ),
    ],
    forBuilders: T(
      '오래된 문서와 현재 문서의 내용이 충돌하면 모델은 어느 출처가 최신인지 스스로 판단하지 못해요. 만료된 문서를 저장소에서 빼거나, 날짜와 출처를 메타데이터로 함께 넣고 현재 날짜를 시스템 프롬프트에 적어 줘요.',
      "When an old document conflicts with a current one, the model can't judge on its own which source is up to date. Remove expired documents from the store, or include dates and sources as metadata and give the current date in the system prompt.",
    ),
    changes: [
      T('- 띠의 표시', '- The labels on the strip'),
      T(
        `+ 후보 막대: "받은 날부터" 다음 토큰 후보(${C.map((c) => `${c.label.ko} ${c.pct}%`).join(' · ')}, 뽑힌 것 ${C[0].label.ko})`,
        `+ Bars: candidates for the token after "You have" (${C.map((c) => `${c.label.en} ${c.pct}%`).join(' · ')}; picked: ${C[0].label.en})`,
      ),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a read bundle'),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.all }),
    scene: {
      entities: { window: windowStrip({ amount: 'all', answer: 'wrong' }), model, bars: candidates },
      links: { read: readLinkLow },
      flows: [{ id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count: READ_COUNT.all, gap: 6 }],
    },
  },
  {
    short: T('가운데', 'The middle'),
    chapter: 'insight',
    title: T('가운데에 묻힌 내용은 덜 쓰여요', 'What sits in the middle gets used less'),
    body: [
      T(
        `판을 다시 보면 지난 공지와 상관없는 질문도 틀렸어요. 7번은 ${P.rainBoots.name.ko}를 세탁기에 넣어도 되는지, 8번은 ${P.boots.name.ko}의 사이즈를 어떻게 고르는지 물었어요. 두 답 모두 상품 설명에 있어요.`,
        `Look at the board again. Some questions that have nothing to do with the notices went wrong too. Question 7 asked whether the ${P.rainBoots.name.en.toLowerCase()} can go in the washing machine, and question 8 asked how to pick a size for the ${P.boots.name.en.toLowerCase()}. Both answers are in the product descriptions.`,
      ),
      T(
        `새로 나온 막대는 같은 문장을 자료 ${fmt(ALL)}토큰의 앞, 가운데, 끝에 두고 같은 질문을 ${POSITION_TRIES}번씩 물었을 때 맞힌 비율이에요. 앞에 두면 ${POS[0].pct}%, 끝에 두면 ${POS[2].pct}%를 맞혔고, 가운데에 두면 ${POS[1].pct}%로 떨어졌어요. 긴 자료의 가운데에 묻힌 내용은 앞이나 끝에 있을 때보다 덜 쓰이는 경향이 있어요. 여러 연구에서 같은 경향이 나왔고, 정도는 모델마다 달라요.`,
        `The position bars put the same sentence at the start, middle and end of the ${fmt(ALL)} tokens of material and asked the same question ${POSITION_TRIES} times each. At the start it was right ${POS[0].pct}% of the time and at the end ${POS[2].pct}%, but in the middle it fell to ${POS[1].pct}%. Content buried in the middle of long material tends to get used less than content at the start or end. Several studies have seen this, and how strong it is varies from model to model.`,
      ),
      T(
        `7번의 세탁 문장은 상품 설명 300개의 한가운데에 있어서, 자료의 앞과 끝 양쪽에서 멀었어요. 8번은 이름이 비슷한 ${P.slippers.name.ko} 설명의 "${P.slippers.size.ko}" 조언과 섞였어요. ${P.boots.name.ko}는 ${P.boots.size.ko}예요.`,
        `The washing sentence for question 7 sat deep in the product descriptions, far from both the start and the end of the material. Question 8 got mixed up with the "${P.slippers.size.en.toLowerCase()}" advice in the description of the ${P.slippers.name.en.toLowerCase()}, which have a similar name. The ${P.boots.name.en.toLowerCase()} are ${P.boots.size.en.toLowerCase()}.`,
      ),
    ],
    forBuilders: T(
      '"lost in the middle"(긴 입력의 가운데 정보가 덜 쓰이는 현상)는 모델과 입력 길이에 따라 달라요. 실제로 쓸 모델과 길이에서 같은 사실을 위치만 바꿔 넣는 평가로 측정해요(평가 모듈).',
      '"Lost in the middle," where information in the middle of a long input gets used less, depends on the model and the length. Measure it on your own model and lengths with an eval that moves the same fact to different positions (the Evaluation module).',
    ),
    changes: [
      T('- 후보 막대', '- The candidate bars'),
      T(
        `+ 위치별 막대: 같은 문장을 놓은 위치마다 맞힌 비율(${POS.map((p) => `${p.label.ko} ${p.pct}%`).join(' · ')})`,
        `+ Position bars: right answers by where the same sentence sits (${POS.map((p) => `${p.label.en} ${p.pct}%`).join(' · ')})`,
      ),
      T(`+ 판: 테스트 질문 ${N}개(맞음 ${RIGHT.all} · 틀림 ${N - RIGHT.all})`, `+ Board: ${N} test questions (right ${RIGHT.all} · wrong ${N - RIGHT.all})`),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.all }),
    scene: {
      entities: { window: windowStrip({ amount: 'all', answer: 'wrong' }), model, places, board: board('all', AT.placesBoard) },
      links: { read: readLinkLow },
      flows: [{ id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count: READ_COUNT.all, gap: 6 }],
    },
  },
  {
    short: T('골라 넣기', 'Picking'),
    chapter: 'technique',
    title: T('질문마다 필요한 자료만 골라 넣어요', 'Put in only what each question needs'),
    body: [
      T(
        '운영자는 방법을 바꿨어요. 질문이 올 때마다 그 질문에 맞는 자료만 골라 설정 부분에 넣어요. 쇼핑몰 안내와 자주 묻는 질문, 그리고 그 질문에 나온 상품의 설명이에요.',
        "The owner changed the approach. Each time a question comes in, only the material that fits that question goes into the setup part. That means the shop notes, the FAQ, and the descriptions of the products the question mentions.",
      ),
      T(
        `그림의 띠는 열 질문에 골라 넣은 자료를 합해 그렸어요. 상품 설명은 고른 넷을 한 구간으로 모아 ${fmt(PICKED_PRODUCTS)}토큰이고, 자료는 모두 ${fmt(PICKED)}토큰이에요. 모두 테스트 질문에 쓰이는 자료라 쓰이는 비율이 ${relevantPct('picked')}%예요. 띠의 남은 자리도 크게 늘었어요.`,
        `The strip in the picture adds up the material hand-picked for all ten questions. The four product descriptions picked are drawn as one section of ${fmt(PICKED_PRODUCTS)} tokens, and the material comes to ${fmt(PICKED)} tokens in all. Every bit of it is used by the test questions, so the relevant share is ${relevantPct('picked')}%. The room left on the strip grew a lot, too.`,
      ),
      T(
        `테스트 질문은 ${N}개 가운데 ${RIGHT.picked}개를 맞혔어요. 틀린 10번은 ${P.liners.name.ko}을 물은 질문이에요. 이 상품은 상품 설명에 "${P.liners.listed.ko}"라는 이름으로 올라 있어서 고를 때 빠졌어요. 고른 자료에 없는 내용은 답에도 나올 수 없어요.`,
        `The chatbot got ${RIGHT.picked} of the ${N} test questions right. The one it missed, question 10, asked about the ${P.liners.name.en.toLowerCase()}. That product is listed in the descriptions as "${P.liners.listed.en}," so it was left out when the material was picked. If it isn't in the picked material, the answer isn't either.`,
      ),
    ],
    forBuilders: T(
      '질문마다 관련 문서를 찾아 넣는 것이 검색 증강 생성(RAG)이에요(검색과 지식 모듈). 필요한 문서 가운데 실제로 찾아낸 비율인 재현율이 답 품질의 상한이 돼요. 10번처럼 다른 이름으로 올라간 문서는 검색에서 빠지기 쉬워요.',
      'Finding and inserting the relevant documents for each question is retrieval-augmented generation, RAG (the Search and knowledge module). Recall, the share of needed documents you don\'t miss, caps answer quality. A document listed under a different name, like question 10\'s, is easy for search to miss.',
    ),
    changes: [
      T('- 위치별 막대', '- The position bars'),
      T('+ 휴대폰 · 말풍선, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '+ The phone and bubbles, and the phone → strip, continues and model → phone lines'),
      T(
        `~ 띠: 설정 부분은 안내 ${fmt(M.notes.tokens)} · 자주 묻는 질문 ${fmt(M.faq.tokens)} · 고른 상품 ${fmt(PICKED_PRODUCTS)}, 남은 자리가 늘어남`,
        `~ The strip: the setup part becomes notes ${fmt(M.notes.tokens)} · FAQ ${fmt(M.faq.tokens)} · picked products ${fmt(PICKED_PRODUCTS)}, and room left grows`,
      ),
      T('~ 말풍선: 7일(맞음)', '~ Bubble: 7 days (right)'),
      T(`~ 판: 맞음 ${RIGHT.picked} · 틀림 ${N - RIGHT.picked}`, `~ Board: right ${RIGHT.picked} · wrong ${N - RIGHT.picked}`),
      T(
        `~ 지표 칩: 자료 ${fmt(PICKED)}토큰 · 쓰이는 비율 ${relevantPct('picked')}% · 맞힌 질문 ${RIGHT.picked} / ${N}(좋아짐)`,
        `~ Metric chips: material ${fmt(PICKED)} tokens · relevant ${relevantPct('picked')}% · questions right ${RIGHT.picked} / ${N} (better)`,
      ),
    ],
    metrics: chips({ amount: 'picked', right: RIGHT.picked, tone: 'good' }),
    scene: {
      entities: { phone, ask, window: windowStrip({ amount: 'picked', filling: true }), model, answer: reply({ text: STORY.right, live: BOT.picked.live }), board: board('picked') },
      links: askLinks,
      flows: BOT.picked.flows,
    },
  },
  {
    short: T('너무 빼면', 'Too little'),
    chapter: 'tradeoff',
    title: T('너무 많이 빼면 다시 지어내요', 'Take out too much, and it makes things up again'),
    body: [
      T(
        `그렇다고 너무 많이 빼면 네 번째 레슨의 문제로 돌아가요. 운영자가 쇼핑몰 안내 ${fmt(NOTES)}토큰만 남기자, 챗봇은 자주 묻는 질문과 상품을 묻는 일곱 질문에 답을 지어냈어요. 이 설정 부분에는 네 번째 레슨의 "안내에 없으면 모른다고 해요" 규칙이 없거든요.`,
        `Take out too much, though, and you're back to the problem from the fourth lesson. When the owner kept only the ${fmt(NOTES)} tokens of shop notes, the chatbot made up answers to the seven questions about the FAQ and the products. This setup part doesn't have the fourth lesson's "if it's not in the notes, say you don't know" rule.`,
      ),
      T(
        `맞힌 질문은 ${N}개 가운데 ${RIGHT.notes}개로 줄었어요. 1번 질문은 안내에 답이 있어서 말풍선의 답은 그대로 7일이에요. 모델이 받는 글이 짧으면 읽는 시간도 줄어서, 첫 레슨에서 본 것처럼 첫 글자가 더 빨리 떠요.`,
        `Questions right dropped to ${RIGHT.notes} of the ${N}. Question 1's answer is in the notes, so the bubble still says 7 days. A shorter model input also takes less time to read, so, as in the first lesson, the first words show up sooner.`,
      ),
    ],
    forBuilders: T(
      '너무 적게 넣으면 근거 없는 답이 늘고, 너무 많이 넣으면 정확도가 떨어지고 지연과 비용이 늘어요. 넣을 문서 수는 평가로 정하고, "모르면 모른다고 해요" 규칙(네 번째 레슨)을 함께 둬요.',
      'Too little context means more ungrounded answers; too much hurts accuracy, latency and cost. Set the number of documents with evals, and keep the "say you don\'t know" rule from the fourth lesson alongside it.',
    ),
    changes: [
      T(`~ 띠: 설정 부분이 안내 ${fmt(NOTES)}만, 남은 자리가 더 늘어남`, `~ The strip: the setup part is only the notes (${fmt(NOTES)}), and room left grows further`),
      T(`~ 판: 맞음 ${RIGHT.notes} · 틀림 ${N - RIGHT.notes}`, `~ Board: right ${RIGHT.notes} · wrong ${N - RIGHT.notes}`),
      T(
        `~ 지표 칩: 자료 ${fmt(NOTES)}토큰 · 쓰이는 비율 ${relevantPct('notes')}% · 맞힌 질문 ${RIGHT.notes} / ${N}(나빠짐)`,
        `~ Metric chips: material ${fmt(NOTES)} tokens · relevant ${relevantPct('notes')}% · questions right ${RIGHT.notes} / ${N} (worse)`,
      ),
    ],
    metrics: chips({ amount: 'notes', right: RIGHT.notes, tone: 'bad' }),
    scene: {
      entities: { phone, ask, window: windowStrip({ amount: 'notes', filling: true }), model, answer: reply({ text: STORY.right, live: BOT.notes.live }), board: board('notes') },
      links: askLinks,
      flows: BOT.notes.flows,
    },
  },
  {
    short: T('자료 양', 'How much'),
    chapter: 'insight',
    title: T('맞힌 질문은 늘다가 줄어요', 'Questions right go up, then down'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 "${CHOICE_LABEL.ko}" 값을 바꿀 수 있어요. ${AMOUNTS.map((a) => AMOUNT_LABEL[a].ko).join(', ')} 가운데 하나를 고르고, 처음 값은 ${AMOUNT_LABEL.all.ko}이에요. 띠와 판, 말풍선, 지표 칩이 함께 바뀌어요.`,
        `In Try it, under the picture, you can change "${CHOICE_LABEL.en}." The four choices are ${AMOUNTS.map((a) => AMOUNT_LABEL[a].en).join(', ')}, starting at ${AMOUNT_LABEL.all.en}. The strip, board, bubble and metric chips change along with it.`,
      ),
      T(
        `자료를 늘려 가면 맞힌 질문은 ${AMOUNTS.map((a) => `${RIGHT[a]}개`).join(', ')}로 늘다가 줄어요. 쓰이는 비율은 ${AMOUNTS.map((a) => `${relevantPct(a)}%`).join(', ')}예요. 상품 전부를 넣으면 상품 설명 ${fmt(M.products.tokens)}토큰 가운데 테스트 질문에 쓰이는 것은 ${fmt(PRODUCTS_USED)}토큰뿐이라, 7번이 가운데에 묻히고 8번이 ${P.slippers.name.ko}와 섞여요.`,
        `As the material grows, questions right go from ${RIGHT.notes} to ${RIGHT.picked}, then ${RIGHT.products}, then ${RIGHT.all}. They rise, then fall. The relevant share goes ${AMOUNTS.map((a) => `${relevantPct(a)}%`).join(', ')}. With all the products in, only ${fmt(PRODUCTS_USED)} of the ${fmt(M.products.tokens)} tokens of product descriptions are used by the test questions, so question 7 gets lost in the middle and question 8 gets mixed up with the ${P.slippers.name.en.toLowerCase()}.`,
      ),
      T(
        '자료를 넣을지 말지는 이 질문에 쓰이는지를 보고 정해요.',
        'Decide whether to put material in by whether this question will use it.',
      ),
    ],
    forBuilders: T(
      '긴 공통 자료는 프롬프트 캐시로 다시 읽는 비용을 줄일 수 있지만, 정확도 문제는 그대로예요(운영 모듈).',
      'Prompt caching can cut the cost of rereading long shared material, but the accuracy problem stays the same (the Operations module).',
    ),
    changes: [
      T('- 휴대폰 → 띠 선', '- The phone → strip line'),
      T(`+ 직접 해 보기: ${CHOICE_LABEL.ko}(처음은 ${AMOUNT_LABEL.all.ko})`, `+ Try it: ${CHOICE_LABEL.en} (starts at ${AMOUNT_LABEL.all.en})`),
      T('~ 띠의 자료, 말풍선, 판, 지표 칩: 고른 값에 따라 바뀌어요(좋아짐 · 나빠짐 표시 없음)', '~ The material in the strip, bubble, board and metric chips: follow your choice (no better or worse marks)'),
    ],
    control: { type: 'choice', id: 'amount', label: CHOICE_LABEL, options: AMOUNTS.map((a) => ({ value: a, label: AMOUNT_LABEL[a] })), initial: 'all' },
    view: amountView,
    ...amountView('all'),
  },
  {
    short: T('머리글', 'Headers'),
    chapter: 'technique',
    title: T('다 넣어야 하면 머리글을 붙여요', 'If it all has to go in, add headers'),
    body: [
      T(
        '어떤 질문이 올지 몰라 자료를 다 넣어야 할 때도 있어요. 운영자는 자료마다 맨 앞에 이름과 날짜를 적은 줄을 붙였어요. 이 줄을 머리글이라고 불러요. 아홉 번째 레슨의 이름표처럼 글을 나눠 주지만, 머리글은 운영자가 쓴 평범한 글이에요. 띠에서 자료마다 맨 앞에 붙은 짧은 마디가 머리글이에요.',
        "Sometimes you can't tell which question will come, so all the material has to go in. The owner added a line at the very start of each kind of material with its name and date. This lesson calls that line a header. Like the tags in the ninth lesson, headers divide up the text, but a header is ordinary text the owner wrote. On the strip, the short segment at the front of each kind of material is its header.",
      ),
      T(
        `설정 부분 끝에는 한 줄을 더했어요. <b>${q(cueText('headers')).ko}</b> 어느 글이 공지이고 어느 글이 안내인지 머리글에 적혀 있으니, 이 지시로 안내를 우선하게 할 수 있어요. 이제 1~3번을 다시 맞혀, 맞힌 질문이 ${N}개 가운데 ${RIGHT.headers}개가 됐어요. 말풍선의 답도 7일이에요.`,
        `At the end of the setup part, the owner added one more line, <b>${q(cueText('headers')).en}</b> The headers say which text is a notice and which is the shop notes, so the instruction has something to point at. Questions 1 to 3 were right again, and the chatbot got ${RIGHT.headers} of the ${N} right. The bubble says 7 days too.`,
      ),
      T(
        `가운데에 묻힌 7번과 ${P.slippers.name.ko}와 섞인 8번은 그대로 틀려요. 어느 자료를 우선할지 적은 지시만으로는 묻힌 문장을 찾아내지 못해요.`,
        `Question 7, buried in the middle, and question 8, mixed up with the ${P.slippers.name.en.toLowerCase()}, are still wrong. An instruction about which material to follow does nothing for a sentence that's buried.`,
      ),
    ],
    forBuilders: T(
      '문서를 <document> 태그로 감싸고 제목, 날짜, 출처를 하위 태그로 둬요. 긴 문서는 앞에, 질문과 지시는 끝에 두는 편이 대체로 나아요.',
      'Wrap each document in <document> tags, with the title, date and source as child tags. Long documents near the top and the question and instructions at the end usually work better.',
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('+ 휴대폰 → 띠 선', '+ The phone → strip line'),
      T(
        `~ 띠: 자료 다섯(${fmt(ALL)})으로, 자료마다 맨 앞에 머리글(짧은 마디), 설정 부분 끝에 우선순위 지시`,
        `~ The strip: back to all five kinds of material (${fmt(ALL)}), with a header (the short segment) at the front of each kind of material, and the notes-first instruction at the end of the setup part`,
      ),
      T('~ 말풍선: 7일(맞음)', '~ Bubble: 7 days (right)'),
      T(`~ 판: 맞음 ${RIGHT.headers} · 틀림 ${N - RIGHT.headers}`, `~ Board: right ${RIGHT.headers} · wrong ${N - RIGHT.headers}`),
      T(
        `~ 지표 칩: 자료 ${fmt(ALL)}토큰 · 쓰이는 비율 ${relevantPct('all')}% · 맞힌 질문 ${RIGHT.headers} / ${N}`,
        `~ Metric chips: material ${fmt(ALL)} tokens · relevant ${relevantPct('all')}% · questions right ${RIGHT.headers} / ${N}`,
      ),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.headers }),
    scene: {
      entities: {
        phone,
        ask,
        window: windowStrip({ amount: 'all', headers: true, cues: ['headers'], filling: true }),
        model,
        answer: reply({ text: STORY.right, live: BOT.all.live }),
        board: board('headers'),
      },
      links: askLinks,
      flows: BOT.all.flows,
    },
  },
  {
    short: T('인용', 'Quoting'),
    chapter: 'technique',
    title: T('답에 쓸 문장을 먼저 인용하게 해요', 'Have it quote the sentences first'),
    body: [
      T(
        `운영자는 지시를 하나 더 넣었어요. <b>${q(cueText('quote')).ko}</b> 이제 챗봇 부분에는 쇼핑몰 안내에서 그대로 가져온 인용문 ${L.quote}토큰이 먼저 차고, 답 ${L.answer}토큰이 그 뒤를 이어요. 말풍선에도 인용문이 먼저 나오고 마지막 줄에 답이 와요.`,
        `The owner added one more instruction, <b>${q(cueText('quote')).en}</b> Now the chatbot part fills first with ${L.quote} tokens quoted from the shop notes, and the ${L.answer}-token answer follows. The bubble shows the quoted line first too, with the answer on the last line.`,
      ),
      T(
        `인용문은 모델이 받는 글 끝, 답 바로 앞에 붙어요. 그래서 모델은 답을 쓸 때 그 문장을 다시 읽어요. 지난 레슨의 풀이와 같은 원리예요. 이 예시에서는 가운데에 묻힌 7번과 섞인 8번까지, ${N}개를 모두 맞혔어요.`,
        `The quoted sentence lands at the end of the model input, right before the answer, so it gets read again as the answer is written. It works the same way as the reasoning in the last lesson. In this example, the chatbot got all ${N} right, including question 7 from the middle and the mixed-up question 8.`,
      ),
      T(
        '인용문을 쓰는 시간만큼 고객은 조금 더 기다려요. 엉뚱한 문장을 인용하면 답도 틀려요. 그래도 인용문을 보면 어디서 틀렸는지 알 수 있어요. 이 이야기는 다음 레슨으로 이어져요.',
        "Quoting first makes the customer wait a little longer. And if it quotes the wrong sentence, the answer is wrong too. But then the quoted line shows where it went wrong, which is where the next lesson picks up.",
      ),
    ],
    forBuilders: T(
      '답하기 전에 관련 문장을 인용하게 하면(quote extraction) 긴 문서에서 정확도가 오르는 경우가 많고, 그 인용문을 출처 표시에도 쓸 수 있어요.',
      'Having the model extract relevant quotes before answering (quote extraction) often improves accuracy on long documents, and the quotes double as citations.',
    ),
    changes: [
      T(
        `~ 띠: 설정 부분 끝에 인용 지시, 챗봇 부분이 인용문 ${L.quote}(옅은 보라) → 답 ${L.answer}`,
        `~ The strip: the quote-first instruction at the end of the setup part, and the chatbot part becomes quote ${L.quote} (pale purple) → answer ${L.answer}`,
      ),
      T('~ 말풍선: 인용문 → 답 7일', '~ Bubble: the quoted line → the answer, 7 days'),
      T(`~ 판: 맞음 ${RIGHT.quote} · 틀림 ${N - RIGHT.quote}`, `~ Board: right ${RIGHT.quote} · wrong ${N - RIGHT.quote}`),
      T(`~ 지표 칩: 맞힌 질문 ${RIGHT.quote} / ${N}(좋아짐)`, `~ Metric chips: questions right ${RIGHT.quote} / ${N} (better)`),
    ],
    metrics: chips({ amount: 'all', right: RIGHT.quote, tone: 'good' }),
    scene: {
      entities: {
        phone,
        ask,
        window: windowStrip({ amount: 'all', headers: true, cues: ['headers', 'quote'], answer: 'quoted', filling: true }),
        model,
        answer: reply({ text: STORY.quoted, live: BOT.quoted.live }),
        board: board('quote'),
      },
      links: askLinks,
      flows: BOT.quoted.flows,
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('긴 자료 다루기', 'Working with long material'),
    body: [
      T(
        '정리해 볼게요. 창에 다 들어가도 다 잘 쓰이지는 않아요. 자료를 다 넣으면 지난 공지와 지금 안내가 섞여, 챗봇은 환불 기간을 14일이라고 틀리게 답했어요. 긴 자료의 가운데에 묻힌 내용도 덜 쓰였어요.',
        'To sum up, even when it all fits in the window, not all of it gets used well. With everything in, the past notices mixed with the current notes, so the chatbot said 14 days instead of 7. Content buried in the middle got used less, too.',
      ),
      T(
        `질문마다 필요한 자료만 골라 넣으면 자료가 ${fmt(ALL)}토큰에서 ${fmt(PICKED)}토큰으로 짧아지고, 맞힌 질문은 ${RIGHT.all}개에서 ${RIGHT.picked}개로 늘어요. 너무 많이 빼면 다시 지어내요. 다 넣어야 할 때는 자료마다 머리글을 붙이고 어느 자료를 우선할지 적어요. 답하기 전에 쓸 문장을 인용하게 하는 방법도 있어요.`,
        `Hand-pick only what each question needs, and the material shrinks from ${fmt(ALL)} tokens to ${fmt(PICKED)} while questions right go from ${RIGHT.all} to ${RIGHT.picked}. Take out too much, and it makes things up again. When everything has to go in, add a header to each kind of material, say which one to follow, and have it quote the sentences it will use before answering.`,
      ),
      T(
        '이제 고객은 운동화 환불을 받은 날부터 7일 안에 하면 된다는 맞는 답을 받아요.',
        'And the customer now gets the right answer. They have 7 days from delivery to return the sneakers.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `이어지는 레슨은 "${NEXT.title.ko}"예요. 답이 어디서 왔는지 보이면, 어느 답을 믿고 어느 답을 확인해야 할지 정할 수 있어요.`,
        `Up next is "${NEXT.title.en}." When you can see where an answer came from, you can decide which answers to trust and which to check.`,
      ),
    },
    forBuilders: T(
      '고르기(검색) → 정리(머리글, 순서) → 인용 순으로 개선해요. 창을 가득 채우는 것은 마지막 수단이에요.',
      'Work in this order: selection (retrieval), then organization (headers and ordering), then quoting. Filling the window is the last resort.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '- The phone, bubbles and board, and the phone → strip, continues and model → phone lines'),
      T(`~ 띠: 5단계와 같은 구성(골라 넣은 자료 ${fmt(PICKED)})`, `~ The strip: as in step 5 (hand-picked material, ${fmt(PICKED)})`),
      T('+ 요약표: 다 넣으면 · 골라 넣기 · 너무 빼면 · 다 넣어야 하면 · 인용', '+ Panel: all in · hand-picking · too little · need it all · quoting'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ amount: 'picked' }), model, panel: recap },
      links: { read: readLinkLow },
      flows: [],
    },
  },
]

export const longMaterial: Lesson = {
  id: 'long-material',
  title: T('긴 자료 다루기', 'Working with long material'),
  summary: T(
    '가게 자료를 모두 넣었더니 챗봇이 환불 기간을 틀리게 답했어요. 창에 다 들어간 자료도 왜 다 잘 쓰이지는 않는지, 무엇을 넣고 무엇을 빼야 하는지 봐요.',
    "Follow a chatbot that got the refund window wrong after all the shop's material went in. See why material that fits in the window doesn't all get used well, and what to put in and what to leave out.",
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  // 390 화면에서 세 칩이 한 줄에 들도록 칩 이름은 짧게 쓴다
  metrics: [
    { id: 'material', label: T('자료', 'Material'), icon: 'file' },
    { id: 'relevant', label: T('쓰이는 비율', 'Relevant'), icon: 'focus' },
    { id: 'right', label: T('맞힌 질문', 'Questions right'), icon: 'pick' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    {
      text: T(
        '창에 들어가도 다 잘 쓰이지는 않고, 지난 자료와 지금 자료가 섞이면 모델은 어느 쪽이 지금 것인지 모른다는 것을 알아요',
        "Know that material that fits in the window doesn't all get used well, and that when past and current material mix, the model can't tell which one is current",
      ),
      step: 3,
    },
    { text: T('긴 자료의 가운데에 묻힌 내용은 앞이나 끝에 있을 때보다 덜 쓰이는 경향이 있다는 것을 알아요', 'Know that content buried in the middle of long material tends to get used less than content at the start or end'), step: 4 },
    {
      text: T('질문마다 필요한 자료만 골라 넣으면 짧아지고 더 맞지만, 너무 많이 빼면 다시 지어낸다는 것을 말할 수 있어요', 'Explain how hand-picking what each question needs makes the input shorter and more accurate, and how taking out too much brings back made-up answers'),
      step: 6,
    },
    { text: T('다 넣어야 할 때는 자료마다 머리글을 붙이고 어느 자료를 우선할지 적을 수 있어요', 'When everything has to go in, add a header to each kind of material and say which one to follow'), step: 8 },
    { text: T('답하기 전에 쓸 문장을 먼저 인용하게 하면 묻힌 내용도 답에 더 자주 쓰인다는 것을 알아요', 'Know that having it quote the sentences it will use before answering helps buried content make it into the answer more often'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_13 = { RIGHT, ALL, PICKED, NOTES, USED_ALL, READ_COUNT }
