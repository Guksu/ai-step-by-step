// 4강: 왜 지어내는가. 설계는 docs/lessons/04-why-it-makes-things-up.md(이야기·숫자·장면·11단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 챗봇이 없는 첫 구매 쿠폰을 있다고 안내했고, 운영자는 왜 그런지, 어떻게 막는지 알고 싶다.
// 하는 일은 3강처럼 나뉜다: 모델은 후보마다 확률을 매기고, 챗봇은 그중 하나를 뽑는다.
// 숫자는 예시다. 후보의 %는 lib/sampling.ts(무작위성의 식·반올림), 지어낸 답으로 가는 확률의 합과 테스트 질문의 세 수는
// lib/grounding.ts(근거의 규칙)에서 나온다. 본문·칩·막대·집계표·띠 제목·판이 같은 값을 쓴다.
import type { BarItem, BarPick, BarsEntity, BoardEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { THING } from '../../engine/layout'
import { PICK } from '../../engine/pick'
import {
  bubble,
  countResults,
  metricsOf,
  model as shopModel,
  modelGhost as shopModelGhost,
  percentText,
  readBurst,
  readLink as shopReadLink,
  reshape,
  roundPercents,
  segment,
  SETTINGS,
  settingOf,
  shareOf,
  SHOP_AT,
  strip,
  T,
  testResult,
  WINDOW_NAME,
  type SettingId,
  type TestQuestion,
  type TestResult,
} from '../lib'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────
// 모델이 받는 글의 구간(토큰). 영어도 같은 수를 쓴다(띠 제목의 합 827 · 947 · 948 · 988)

export const SIZE = { notes: 820, question1: 7, question2: 8, events: 120, rule: 40, test: 8 } as const

/** 이 챗봇의 무작위성(3강과 같다) */
const DEFAULT_R = 1

/**
 * 첫 토큰 후보 한 묶음: 이름, 모델이 매긴 확률(1.0), 그 후보로 시작한 답의 결과(근거, 모름, 지어냄).
 * 결과는 설계 3절에 적혀 있다. 예를 들어 쇼핑몰 안내만 넣은 질문 1에서 "네"·"첫"·"회원"·"가입"은 쿠폰이 있다고 쓰고 "죄송"만 찾지 못했다고 한다
 */
type Candidates = { labels: Text[]; p: number[]; leads: TestResult[] }

/** 질문 1 "첫 구매 쿠폰 있어요?", 쇼핑몰 안내만(3~5단계) */
const Q1_SHOP: Candidates = {
  labels: [T('네', 'Yes'), T('첫', 'New'), T('회원', 'All'), T('가입', 'Sign'), T('죄송', 'Sorry')],
  p: [0.58, 0.16, 0.12, 0.08, 0.06],
  leads: ['made-up', 'made-up', 'made-up', 'made-up', 'unknown'],
}
/** 질문 1, 행사 안내를 넣은 뒤(6단계). 다섯 모두 "쿠폰이 없다"로 간다. 영어 이름은 영어 답의 첫 단어이고, 좁은 무대에 들어가도록 짧은 것을 쓴다 */
const Q1_EVENTS: Candidates = {
  labels: [T('지금은', 'Right'), T('아니요', 'No'), T('첫', 'There'), T('죄송', 'Sorry'), T('현재', 'At')],
  p: [0.72, 0.14, 0.07, 0.04, 0.03],
  leads: ['grounded', 'grounded', 'grounded', 'grounded', 'grounded'],
}
/** 질문 2 "다음 달에도 할인 행사 해요?", 행사 안내만(7단계). "네"·"매달"은 다음 달 행사가 있다고 지어낸다 */
const Q2_EVENTS: Candidates = {
  labels: [T('네', 'Yes'), T('다음', 'Next'), T('매달', 'Every'), T('아직', 'Not'), T('죄송', 'Sorry')],
  p: [0.52, 0.18, 0.12, 0.1, 0.08],
  leads: ['made-up', 'unknown', 'made-up', 'unknown', 'unknown'],
}
/** 질문 2, 규칙을 넣은 뒤(8단계). "네"·"매달"(합 8%)은 여전히 지어낸 답으로 간다 */
const Q2_RULE: Candidates = {
  labels: [T('아직', 'Not'), T('다음', 'Next'), T('죄송', 'Sorry'), T('네', 'Yes'), T('매달', 'Every')],
  p: [0.61, 0.17, 0.14, 0.05, 0.03],
  leads: ['unknown', 'unknown', 'unknown', 'made-up', 'made-up'],
}
export const CANDIDATES = { Q1_SHOP, Q1_EVENTS, Q2_EVENTS, Q2_RULE }

/** 무작위성 r에서 뽑힐 확률(0~1)과 반올림한 %(3강의 식). 1.0이면 모델이 매긴 확률 그대로 */
export const oddsAt = ({ c, r }: { c: Candidates; r: number }) => {
  const p = reshape({ probs: c.p, randomness: r })
  return { p, pct: roundPercents({ values: p }) }
}
/** 지어낸 답으로 가는 후보의 % 합(무작위성 r에서). 5단계 집계표: 100번 물으면 쿠폰이 있다는 답의 수 */
export const madeUpAt = ({ c, r }: { c: Candidates; r: number }) => shareOf({ percents: oddsAt({ c, r }).pct, leads: c.leads, to: 'made-up' })

/** 테스트 질문 10개(9단계). 답이 있는 곳과 안내와 가까운지만 적고, 결과는 grounding.ts의 규칙으로 정한다 */
export const TEST_QUESTIONS: (TestQuestion & { label: Text })[] = [
  { label: T('환불 기간', 'Refund window'), source: 'shop' },
  { label: T('사이즈 교환', 'Size exchange'), source: 'shop' },
  { label: T('배송 기간', 'Delivery time'), source: 'shop' },
  { label: T('반품 배송비', 'Return shipping'), source: 'shop' },
  { label: T('첫 구매 쿠폰', 'First-order coupon'), source: 'events' },
  { label: T('무료 배송', 'Free shipping'), source: 'events' },
  { label: T('이번 달 행사', "This month's sale"), source: 'events' },
  { label: T('다음 달 행사', "Next month's sale"), source: null },
  // 쇼핑몰 안내의 교환 규정(사이즈만)과 가까워서, 규칙이 있어도 지어낸 답이 남는 질문이다
  { label: T('끈만 교환', 'Laces only'), source: null, near: true },
  { label: T('매장에서 입어 보기', 'Try on in store'), source: null },
]
export const testResults = (id: SettingId) => TEST_QUESTIONS.map((question) => testResult({ question, setting: settingOf(id) }))
export const testCounts = (id: SettingId) => countResults(testResults(id))

/** 9단계 기본 선택(6~7단계의 상태) */
const DEFAULT_SETTING: SettingId = 'events'

// ── 글 ────────────────────────────────────────────────────

export const ASK_1 = T('첫 구매 쿠폰 있어요?', 'Is there a first-order coupon?')
export const ASK_2 = T('다음 달에도 할인 행사 해요?', 'Is there a sale next month too?')
export const ASK_9 = T('운동화 끈만 따로 교환돼요?', 'Can I exchange only the laces?')

/** 1·4단계: 지어낸 답("네"로 시작) */
export const ANSWER_COUPON = T('네, 첫 구매 고객에게 10% 할인 쿠폰을 드려요.', 'Yes, new customers get a 10% coupon.')
/** 6단계: 행사 안내를 근거로 한 답("지금은"으로 시작) */
export const ANSWER_NO_COUPON = T('지금은 첫 구매 쿠폰이 없어요.', "Right now there's no first-order coupon.")
/** 7단계: 다시 지어낸 답("네"로 시작) */
export const ANSWER_NEXT_SALE = T('네, 다음 달에도 20% 할인 행사가 있어요.', "Yes, there's a 20% off sale next month too.")
/** 8단계: 규칙을 따른 답. 설계의 "다음 달 행사는 아직…"을 뽑힌 첫 토큰 "아직"으로 시작하게 고쳤다 */
export const ANSWER_NOT_YET = T('아직 다음 달 행사 안내는 없어요. 상담원을 연결해 드릴까요?', 'Not announced yet. Need our support team?')
/** 10단계: 테스트 질문 9의 지어낸 답. 교환 규정을 넓게 해석했다 */
export const ANSWER_LACES = T('네, 끈도 7일 안에 교환해 드려요.', 'Yes, laces can be exchanged within 7 days.')

const pctOf = (n: number) => `${n}%`
/** 토큰을 따옴표로 감싼다. 따옴표 바로 뒤에는 조사를 붙이지 않는다(글쓰기 안내 2절, 3강과 같다) */
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
/** 영어는 미국식으로 따옴표 뒤의 쉼표·마침표를 따옴표 안에 넣는다: "Yes," */
const qp = (t: Text, mark: ',' | '.') => `"${t.en}${mark}"`
const rText = (r: number) => (Number.isInteger(r) && r > 0 ? r.toFixed(1) : String(r))

// 본문에 쓰는 수(모두 위의 식에서)
const O = {
  q1: oddsAt({ c: Q1_SHOP, r: DEFAULT_R }).pct,
  q1at0: oddsAt({ c: Q1_SHOP, r: 0 }).pct,
  q1e: oddsAt({ c: Q1_EVENTS, r: DEFAULT_R }).pct,
  q2: oddsAt({ c: Q2_EVENTS, r: DEFAULT_R }).pct,
  q2r: oddsAt({ c: Q2_RULE, r: DEFAULT_R }).pct,
}
export const MADE_UP = {
  q1: madeUpAt({ c: Q1_SHOP, r: DEFAULT_R }),
  q1at0: madeUpAt({ c: Q1_SHOP, r: 0 }),
  q1e: madeUpAt({ c: Q1_EVENTS, r: DEFAULT_R }),
  q2: madeUpAt({ c: Q2_EVENTS, r: DEFAULT_R }),
  q2r: madeUpAt({ c: Q2_RULE, r: DEFAULT_R }),
}
const C = { shop: testCounts('shop'), events: testCounts('events'), rule: testCounts('rule'), none: testCounts('none') }
const N = TEST_QUESTIONS.length
const YES = q(Q1_SHOP.labels[0])
const NOW = q(Q1_EVENTS.labels[0])
const YES2 = q(Q2_EVENTS.labels[0])
const EVERY = q(Q2_EVENTS.labels[2])
const NOT_YET = q(Q2_RULE.labels[0])
/** 띠 제목의 합(본문이 같은 수를 쓴다) */
export const TOTAL = {
  q1: SIZE.notes + SIZE.question1,
  q1Events: SIZE.notes + SIZE.events + SIZE.question1,
  q2: SIZE.notes + SIZE.events + SIZE.question2,
  q2Rule: SIZE.notes + SIZE.events + SIZE.rule + SIZE.question2,
}

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'source' | 'top' | 'grounded' | 'madeUp'

const chips = ({ values, bad = [] }: { values: Partial<Record<ChipId, Text>>; bad?: ChipId[] }): Metrics =>
  metricsOf({ values: { source: values.source, top: values.top, grounded: values.grounded, madeUp: values.madeUp }, bad })

const SOURCE = {
  none: T('없음', 'None'),
  events: T('행사 안내', 'Event notes'),
  rule: T('규칙', 'Rule'),
}
const topChip = ({ c, r = DEFAULT_R }: { c: Candidates; r?: number }) => {
  const pct = oddsAt({ c, r }).pct[0]
  return T(`${q(c.labels[0]).ko} ${pctOf(pct)}`, `${q(c.labels[0]).en} ${pctOf(pct)}`)
}
const outOf = (n: number) => T(`${n}/${N}`, `${n}/${N}`)
/** 테스트 질문의 칩: 근거 있는 답, 지어낸 답(0보다 크면 나쁨) */
const testChips = (id: SettingId) => {
  const c = testCounts(id)
  return chips({ values: { grounded: outOf(c.grounded), madeUp: outOf(c.madeUp) }, bad: c.madeUp > 0 ? ['madeUp'] : [] })
}

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행].
// 넓은 배치: 모델은 3강과 같은 자리, 휴대폰은 3강 고객 A의 자리. 구간이 붙어 길어져도 범례·카드 열에 닿지 않도록 띠는 3강보다 왼쪽에 둔다.
//   고객의 질문은 휴대폰 아래(왼쪽 아래), 나머지 카드는 오른쪽 한 열(범례 아래).
// 좁은 배치: 띠는 위, 모델은 오른쪽, 휴대폰은 왼쪽 앞(무대 폭을 덜 쓰도록 모델과 닿지 않는 가장 오른쪽).
//   카드는 아래 줄에 둔다. 말풍선은 왼쪽 열, 후보 막대·표는 오른쪽 열.

const AT: Record<string, Placement> = {
  window: { wide: [-130, 55], tall: [-70, -66] },
  legend: SHOP_AT.legend,
  model: { wide: [250, 250], tall: SHOP_AT.model.tall },
  phone: { wide: [-50, 245], tall: [-30, 150] },
  // 범례가 4단계부터 두 줄(구간 넷)이 되어도 카드가 범례 밑으로 들어가지 않게 1.55부터
  // 오른쪽 열에 카드 셋이 쌓이면 범례 밑으로 밀려 올라가므로, 넓은 배치에서 고객의 질문은 휴대폰 아래(왼쪽 아래)에 둔다
  ask: { wide: [0.2, 4.5], tall: [0.12, 7.4] },
  answer: { wide: [7.6, 3.9], tall: [0.12, 9.9] },
  next: { wide: [7.6, 1.6], tall: [3.12, 9.9] },
  tally: { wide: [7.6, 4.3], tall: [0.12, 9.9] },
  board: { wide: [7.6, 1.6], tall: [0.12, 9.9] },
  methods: { wide: [7.6, 4.3], tall: [3.12, 9.9] },
  recap: { wide: [7.6, 1.6], tall: [0.12, 9.9] },
}

// ── 그림 요소(id는 단계 사이에 유지한다) ───────────────────

const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: AT.phone }
const model = { ...shopModel, at: AT.model }
const modelGhost = { ...shopModelGhost, at: AT.model }

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

/**
 * 왼쪽 말풍선과 오른쪽 카드가 가로로 겹치면 한 줄로 쌓여 그림이 줄어든다.
 * 그래서 좁은 배치의 말풍선 폭은 오른쪽 카드에 맞춘다: 후보 막대(넓다) 옆에서는 124, 10단계의 표 옆에서는 150
 */
const ask = (text: Text, { tall = 124 }: { tall?: number } = {}): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 230, tall }, at: AT.ask })

/**
 * 좁은 배치의 답 말풍선 폭(356 무대 기준, 더 좁은 무대에서는 비례해서 줄어든다). 답은 줄임표 없이 다 보여야 한다.
 * 후보 막대(167 × 173) 옆에서는 막대 왼쪽 끝까지(146 → 294 무대 120), 6단계는 막대가 넓어서("지금은") 130,
 * 옆에 카드가 없는 1단계는 넓게 230
 */
const REPLY_TALL = { beside: 146, besideWide: 130, alone: 230 }

/** 근거 줄의 글: 답의 근거가 된 안내, 근거 없음(빨간 세모 + 글자), 또는 모름(물음표 + 글자) */
const SOURCE_LINE = {
  none: { text: T('근거 없음', 'No source'), tone: 'bad' as const },
  events: { text: T('근거 · 행사 안내', 'Source · event notes') },
  // 규칙을 따른 답은 근거가 된 안내가 없다. 그래서 근거가 있다고 적지 않고, 모른다고 한 답의 아이콘(물음표)을 붙인다
  rule: { text: T('모름 · 규칙대로', "Don't know · per the rule"), tone: 'unknown' as const },
}

const reply = ({ text, source, live, tall = REPLY_TALL.beside }: { text: Text; source?: BubbleEntity['source']; live?: BubbleEntity['live']; tall?: number }): BubbleEntity =>
  bubble({ from: 'ai', name: CHATBOT, text, maxWidth: { wide: 250, tall }, at: AT.answer, ...(source ? { source } : {}), ...(live ? { live } : {}) })

// ── 띠 ────────────────────────────────────────────────────
// 구간: 쇼핑몰 안내, 행사 안내, 규칙, 질문(질문은 늘 끝). 구간이 붙으면 띠가 그만큼 길어진다.
// 구간이 붙을 때 이미 있던 안내가 짧아지면 안내의 양이 줄어든 것처럼 보이므로, 쇼핑몰 안내 구간의 길이는 모든 단계에서 같다

const MARK = {
  coupon: T('쿠폰: 없음', 'No coupon'),
  nextMonth: T('이번 달만', 'This month'),
  exchange: T('교환: 사이즈만', 'Size only'),
}

const seg = {
  notes: (mark?: Text): StripSegment => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SIZE.notes, role: 'system', ...(mark ? { mark } : {}) }),
  events: (mark?: Text): StripSegment => segment({ id: 'events', label: T('행사 안내', 'Event notes'), size: SIZE.events, role: 'data', ...(mark ? { mark } : {}) }),
  // 쇼핑몰 안내와 같은 역할(운영자가 적은 글)이라 색이 같다. 다른 구간으로 보이도록 한 단계 옅게 칠한다
  rule: (): StripSegment => segment({ id: 'rule', label: T('규칙', 'Rule'), size: SIZE.rule, role: 'system', tone: 'light' }),
  question: (size: number): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size, role: 'user' }),
  test: (): StripSegment => segment({ id: 'question', label: T('테스트 질문', 'Test question'), size: SIZE.test, role: 'user' }),
}

/** 쇼핑몰 안내 구간의 바닥 길이(넓은 배치 · 좁은 배치) */
export const NOTES_LENGTH = { wide: 130, tall: 80 }

/**
 * 띠 길이: 쇼핑몰 안내 구간이 NOTES_LENGTH가 되도록 거꾸로 계산한다(구간을 나누는 식은 layout.ts의 stripParts).
 * 다른 구간은 모두 작은 구간(비율대로 나눈 길이가 최소 길이의 1.5배 미만)이라 길이가 최소 + 나눈 길이/3이다.
 * 안내 길이 = W − Σ(최소 + 나눈 길이/3)이므로 W = (안내 길이 + 최소 × 작은 구간 수) / (1 − 작은 구간의 비율 합 / 3).
 * 쇼핑몰 안내가 없으면(9단계 "안내 없이") 질문 하나가 띠 전체라서, 작은 구간이 되지 않는 가장 짧은 길이를 쓴다
 */
const stripWidth = ({ segments, mode }: { segments: StripSegment[]; mode: 'wide' | 'tall' }) => {
  const min = THING.strip.minSeg
  const size = (s: StripSegment) => (typeof s.size === 'number' ? s.size : s.size.ko)
  const total = segments.reduce((a, s) => a + size(s), 0)
  const notes = segments.find((s) => s.id === 'notes')
  if (!notes) return min * 1.5
  const small = segments.filter((s) => s !== notes)
  const smallShare = small.reduce((a, s) => a + size(s), 0) / total
  return Math.round(((NOTES_LENGTH[mode] + min * small.length) / (1 - smallShare / 3)) * 100) / 100
}

const windowStrip = ({ segments, ghost = false }: { segments: StripSegment[]; ghost?: boolean }): StripEntity =>
  strip({
    name: WINDOW_NAME,
    segments,
    at: AT.window,
    legendAt: AT.legend,
    width: { wide: stripWidth({ segments, mode: 'wide' }), tall: stripWidth({ segments, mode: 'tall' }) },
    ghost,
    unit: T('토큰', ' tokens'),
  })

const STRIPS = {
  q1: (mark?: Text) => windowStrip({ segments: [seg.notes(mark), seg.question(SIZE.question1)] }),
  q1Events: () => windowStrip({ segments: [seg.notes(), seg.events(), seg.question(SIZE.question1)] }),
  q2: () => windowStrip({ segments: [seg.notes(), seg.events(MARK.nextMonth), seg.question(SIZE.question2)] }),
  q2Rule: () => windowStrip({ segments: [seg.notes(), seg.events(MARK.nextMonth), seg.rule(), seg.question(SIZE.question2)] }),
}

/** 9단계: 설정마다 들어 있는 구간 + 테스트 질문 */
export const settingStrip = (id: SettingId) => {
  const s = settingOf(id)
  return windowStrip({
    segments: [...(s.notes.includes('shop') ? [seg.notes()] : []), ...(s.notes.includes('events') ? [seg.events()] : []), ...(s.rule ? [seg.rule()] : []), seg.test()],
  })
}

// ── 카드 ──────────────────────────────────────────────────

const CANDIDATES_TITLE = T('첫 토큰 후보', 'Token candidates')
const ODDS_0_TITLE = T('뽑힐 확률 · 0', 'Pick odds · 0')

/** 막대 길이와 글자는 반올림 규칙을 거친 같은 값(100%가 꽉 찬다). ref는 모델이 매긴 원래 값(1.0)의 자리 */
const items = ({ c, r, ref, bad = false }: { c: Candidates; r: number; ref?: boolean; bad?: boolean }): BarItem[] => {
  const { p, pct } = oddsAt({ c, r })
  const at1 = oddsAt({ c, r: DEFAULT_R }).pct
  return c.labels.map((label, i) => ({
    label,
    p: pct[i] / 100,
    text: percentText({ value: p[i], rounded: pct[i] }),
    ...(ref ? { ref: at1[i] / 100 } : {}),
    ...(bad && c.leads[i] === 'made-up' ? { tone: 'bad' as const } : {}),
  }))
}

const candidateBars = ({
  c,
  r = DEFAULT_R,
  title = CANDIDATES_TITLE,
  picks,
  picked,
  ref = false,
  bad = false,
}: {
  c: Candidates
  r?: number
  title?: Text
  picks?: BarPick[]
  picked?: number
  ref?: boolean
  bad?: boolean
}): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  size: 'large',
  scale: 'whole',
  title,
  items: items({ c, r, ref, bad }),
  ...(picks ? { picks } : {}),
  ...(picked !== undefined ? { picked } : {}),
  at: AT.next,
})

/** 5단계 집계표: 100번 물으면 쿠폰이 있다는 답이 몇 번쯤인가(1.0 · 0). 막대 칸을 10칸으로 나눈다 */
const tallyCard = (): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  scale: 'whole',
  ticks: 10,
  title: T('쿠폰이 있다는 답', 'Coupon "yes"'),
  items: [
    // 320 화면에서 집계표와 후보 막대가 나란히 들어가도록 줄 이름에는 무작위성의 값만 쓴다(무슨 값인지는 본문에 "1.0에서는 94번"으로 나온다)
    { label: T(rText(DEFAULT_R), rText(DEFAULT_R)), p: MADE_UP.q1 / 100, text: T(`${MADE_UP.q1}번`, `${MADE_UP.q1}×`) },
    { label: T('0', '0'), p: MADE_UP.q1at0 / 100, text: T(`${MADE_UP.q1at0}번`, `${MADE_UP.q1at0}×`) },
  ],
  at: AT.tally,
})

const RESULT_NAMES = { grounded: T('근거', 'Backed'), unknown: T('모름', "Don't know"), 'made-up': T('지어냄', 'Made up') }

export const testBoard = (id: SettingId): BoardEntity => ({
  kind: 'board',
  title: T(`테스트 질문 ${N}개`, `${N} test questions`),
  cells: TEST_QUESTIONS.map((question, i) => ({ label: question.label, result: testResults(id)[i] })),
  names: RESULT_NAMES,
  at: AT.board,
})

/**
 * 10단계: 함께 쓰는 방법 세 가지. 카드만 봐도 뜻이 통하도록 이름에는 하는 일을, 값에는 언제 어디에 쓰는지를 적는다.
 * 본문(10단계)과 복습(11단계)도 같은 말("규정과 관련된 답", "테스트 질문")을 쓴다. 값이 단어라서 본문 글꼴(word)로 그린다
 */
const methods: PanelEntity = {
  kind: 'panel',
  title: T('함께 쓰는 방법', 'Layer the fixes'),
  lines: [
    { label: T('근거 문장 붙이기', 'Attach the source'), value: T('모든 답', 'Every answer'), word: true },
    { label: T('사람이 확인', 'Human check'), value: T('규정과 관련된 답', 'Policy answers'), word: true },
    { label: T('테스트 질문 다시 묻기', 'Ask test questions'), value: T('고칠 때마다', 'After each fix'), word: true },
  ],
  width: { wide: 260, tall: 250 },
  // 좁은 배치(답 말풍선 옆, 129~179px)에서는 "Human check policy"처럼 붙어 보이지 않도록 값을 이름 아래로 내린다
  stackTight: true,
  at: AT.methods,
}

const arrow = (a: number, b: number) => `${a}→${b}`

// 요약표: 값 칸에는 띄어쓰기 없는 짧은 글자만 쓴다. 설명을 덧붙이지 않아도 되도록, 몇 번(100번)이나 몇 개(10개) 중의 수인지는 줄 이름에 적는다
const recap: PanelEntity = {
  kind: 'panel',
  // "Why the chatbot makes things up"(207px)은 600~662 무대의 카드(안쪽 184~207px) 밖으로 나가서, 영어 제목은 레슨 제목과 같은 짧은 말을 쓴다
  title: T('챗봇이 지어내는 이유', 'Why it makes things up'),
  lines: [
    { label: T('모델 안의 사실 확인', 'Fact check in the model'), value: T('없음', 'none'), word: true },
    { label: T(`무작위성 ${rText(DEFAULT_R)}→0 (100번 중)`, `Randomness ${rText(DEFAULT_R)}→0 (of 100)`), value: T(arrow(MADE_UP.q1, MADE_UP.q1at0), arrow(MADE_UP.q1, MADE_UP.q1at0)) },
    { label: T(`행사 안내 넣기 (${N}개 중)`, `Add event notes (of ${N})`), value: T(arrow(C.shop.madeUp, C.events.madeUp), arrow(C.shop.madeUp, C.events.madeUp)) },
    { label: T(`규칙 넣기 (${N}개 중)`, `Add the rule (of ${N})`), value: T(arrow(C.events.madeUp, C.rule.madeUp), arrow(C.events.madeUp, C.rule.madeUp)) },
    { label: T('남은 지어낸 답', 'Still made up'), value: outOf(C.rule.madeUp), strong: true },
  ],
  width: { wide: 280, tall: 330 },
  // 600 무대의 영어(카드 208px)에서 "Fact check in the model"이 값에 붙어서 그 줄만 내린다
  stackTight: true,
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/**
 * 받는 글 전체를 읽는 선. 띠 지붕의 왼쪽 끝(넓은 배치 0.05, 좁은 배치 0.02)에서 나가 모델 지붕으로 건너간다.
 * 구간 표시는 구간 가운데에서 오른쪽으로 뻗으므로, 왼쪽 끝에서 나가야 선이 표시를 덜 가린다
 */
const readLink: Link = { ...shopReadLink(), fromAnchor: { wide: { roof: 0.05 }, tall: { roof: 0.02 } }, toAnchor: { roof: 0.4 }, over: { wide: 28, tall: 14 } }

/** 모델에서 고객의 휴대폰으로. 넓은 배치는 3강의 고객 A로 가는 선, 좁은 배치는 1강의 쓰기 선 자리 */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

/** 뽑기가 멈춘 뒤에 답 토큰이 흐른다(글이 그림보다 앞서지 않게) */
const PICK_DONE = (PICK.delay + PICK.ms) / 1000 + 0.05
const writeStream = ({ afterPick }: { afterPick: boolean }): Flow => ({ id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, ...(afterPick ? { delay: PICK_DONE } : {}) })

// ── 9단계: 직접 해 보기 ──────────────────────────────────────

const SETTING_LABELS: Record<SettingId, Text> = {
  none: T('안내 없이', 'No notes'),
  shop: T('쇼핑몰 안내', 'Shop notes'),
  events: T('+ 행사 안내', '+ Event notes'),
  rule: T('+ 규칙', '+ Rule'),
}

const settingAt = (v: ControlValue): SettingId => (SETTINGS as readonly string[]).includes(String(v)) ? (v as SettingId) : DEFAULT_SETTING

const settingView = (value: ControlValue) => {
  const id = settingAt(value)
  const scene: Scene = {
    entities: { phone, window: settingStrip(id), model, board: testBoard(id) },
    links: { read: readLink },
    flows: [],
  }
  const c = testCounts(id)
  // 고른 설정이 바뀔 때 화면 읽기 프로그램이 세 수를 읽어 준다(LessonPage의 aria-live 문단)
  const announce = T(`근거 있는 답 ${c.grounded} · 모른다고 한 답 ${c.unknown} · 지어낸 답 ${c.madeUp}`, `Backed ${c.grounded} · "don't know" ${c.unknown} · made up ${c.madeUp}`)
  return { scene, metrics: testChips(id), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('없는 쿠폰', 'No coupon'),
    chapter: 'problem',
    title: T('챗봇이 없는 쿠폰을 안내했어요', "The chatbot offered a coupon that doesn't exist"),
    body: [
      T(
        `지난 레슨들의 그 쇼핑몰이에요. 한 고객이 챗봇에게 <b>"${ASK_1.ko}"</b>라고 물었고, 챗봇은 <b>"${ANSWER_COUPON.ko}"</b>라고 답했어요.`,
        `Back to the same online shop. A customer asked the chatbot, <b>"${ASK_1.en}"</b> The chatbot answered, <b>"${ANSWER_COUPON.en}"</b>`,
      ),
      T(
        '이 쇼핑몰에는 그런 쿠폰이 없어요. 고객은 결제 화면에서 쿠폰을 찾지 못했고, 고객센터에 항의했어요.',
        "The shop has no such coupon. The customer couldn't find it at checkout and complained to customer service.",
      ),
      T(
        '운영자는 챗봇이 왜 없는 쿠폰을 만들어 냈는지 알고 싶어요. 답이 막힘없이 매끄러워서 대화 기록만 봐서는 어디서 잘못됐는지 알 수 없었어요. 이 레슨에서는 그 이유와 막는 방법을 알아봐요. 그림에서 점선으로 그린 부분은 뒤에서 차례로 나와요.',
        "The shop owner wants to know why the chatbot invented a coupon. The answer reads so smoothly that the chat log alone doesn't show where it went wrong. This lesson looks at why it happens and how to prevent it. The dotted outlines in the picture are parts that show up in later steps.",
      ),
    ],
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T(`+ 질문: "${ASK_1.ko}"`, `+ The question: "${ASK_1.en}"`),
      T('+ 챗봇의 답: 없는 쿠폰', "+ The chatbot's answer: a coupon that doesn't exist"),
      T('+ 앞으로 나올 자리(점선): 띠 · 모델', '+ Dotted outlines of what comes next: the strip · model'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: { phone, window: windowStrip({ segments: [seg.notes(), seg.question(SIZE.question1)], ghost: true }), model: modelGhost, ask: ask(ASK_1), answer: reply({ text: ANSWER_COUPON, tall: REPLY_TALL.alone }) },
      links: {},
      flows: [],
    },
  },
  {
    short: T('받은 글', 'The input'),
    chapter: 'setup',
    title: T('모델이 받은 글에 쿠폰은 없어요', "The coupon isn't in the model input"),
    body: [
      T(
        `챗봇은 고객의 질문을 쇼핑몰 안내 끝에 붙여 모델에게 보내요. 이 고객은 대화를 막 시작했으니, 모델이 받는 글은 쇼핑몰 안내 ${SIZE.notes}토큰에 질문 ${SIZE.question1}토큰을 더한 ${TOTAL.q1}토큰이에요.`,
        `The chatbot puts the customer's question at the end of the shop notes and sends it to the model. This customer had just started chatting, so the model input is ${SIZE.notes} tokens of shop notes plus a ${SIZE.question1}-token question, ${TOTAL.q1} tokens in all.`,
      ),
      T(
        `쇼핑몰 안내에는 환불·교환·배송 규정이 적혀 있지만 쿠폰 이야기는 한 줄도 없어요. 그림의 띠에서 쇼핑몰 안내 위에 붙은 "${MARK.coupon.ko}" 표시가 그 뜻이에요.`,
        `The shop notes cover refunds, exchanges and delivery, and say nothing at all about coupons. That's what the "${MARK.coupon.en}" tag on the shop notes in the strip means.`,
      ),
      T(
        '모델은 이 글을 한꺼번에 읽어요. 이 글에는 답의 근거가 될 안내가 없어요.',
        'The model reads it all at once, and nothing in it can back up an answer about coupons.',
      ),
    ],
    changes: [
      T('- 말풍선 두 개', '- The two bubbles'),
      T(`+ 띠(모델이 받는 글): 쇼핑몰 안내 ${SIZE.notes} · 질문 ${SIZE.question1}`, `+ The strip (model input): shop notes ${SIZE.notes} · question ${SIZE.question1}`),
      T('+ 모델, 띠 → 모델: 한꺼번에 읽기', '+ Model, and strip → model: read all at once'),
      T(`+ 쇼핑몰 안내에 표시: ${MARK.coupon.ko}`, `+ Tag on the shop notes: ${MARK.coupon.en}`),
      T('~ 답의 근거 없음', '~ Answer source: none'),
    ],
    metrics: chips({ values: { source: SOURCE.none }, bad: ['source'] }),
    scene: {
      entities: { phone, window: STRIPS.q1(MARK.coupon), model },
      links: { read: readLink },
      flows: [readBurst(14)],
    },
  },
  {
    short: T('흔한 말', 'What usually comes next'),
    chapter: 'insight',
    title: T('모델은 흔히 오는 말에 높은 확률을 매겨요', 'The model scores what usually comes next'),
    body: [
      T(
        `모델은 이 글을 읽고 첫 토큰의 후보마다 확률을 매겨요. 그림의 후보 막대에서 <span class="term">1등 후보</span>는 ${pctOf(O.q1[0])}인 ${YES.ko} 토큰이고, ${pctOf(O.q1[1])}인 ${q(Q1_SHOP.labels[1]).ko} 토큰과 ${pctOf(O.q1[2])}인 ${q(Q1_SHOP.labels[2]).ko} 토큰이 뒤를 이어요.`,
        `The model reads this text and gives each candidate for the first token a likelihood. In the bars, the <span class="term">top candidate</span> is ${YES.en} at ${pctOf(O.q1[0])}, followed by ${q(Q1_SHOP.labels[1]).en} at ${pctOf(O.q1[1])} and ${q(Q1_SHOP.labels[2]).en} at ${pctOf(O.q1[2])}.`,
      ),
      T(
        `많은 쇼핑몰이 첫 구매 쿠폰을 줘요. 그래서 모델이 배운 수많은 글에서도 이런 질문 다음에는 ${YES.ko} 토큰이 흔히 왔어요. 확률이 높다는 것은 이런 질문 다음에 이 말이 흔히 온다는 뜻이지, 이 말이 사실이라는 뜻이 아니에요.`,
        `Lots of online shops give a first-order coupon, so in the huge amount of text the model learned from, ${YES.en} often came right after a question like this. A high likelihood means this word usually comes next after a question like this. It doesn't mean the word is true.`,
      ),
      T(
        `모델 안에는 쇼핑몰의 사실을 찾아보는 단계가 따로 없어요. ${YES.ko}·${q(Q1_SHOP.labels[1]).ko}·${q(Q1_SHOP.labels[2]).ko}·${q(Q1_SHOP.labels[3]).ko} 토큰으로 시작한 답은 모두 쿠폰이 있다고 쓰게 되고, 네 후보를 합하면 ${pctOf(MADE_UP.q1)}예요. ${pctOf(O.q1[4])}인 ${q(Q1_SHOP.labels[4]).ko} 토큰만 쿠폰 안내를 찾지 못했다는 답으로 이어져요. 이번 뽑기는 ${YES.ko} 토큰에 멈췄어요.`,
        `There's no step inside the model that looks up the shop's facts. Answers that start with ${qp(Q1_SHOP.labels[0], ',')} ${qp(Q1_SHOP.labels[1], ',')} ${q(Q1_SHOP.labels[2]).en} or ${q(Q1_SHOP.labels[3]).en} all go on to say there is a coupon, and together those four make up ${pctOf(MADE_UP.q1)}. Only ${qp(Q1_SHOP.labels[4], ',')} at ${pctOf(O.q1[4])}, leads to an answer saying it couldn't find anything about coupons. This time the chatbot's pick stopped on ${qp(Q1_SHOP.labels[0], '.')}`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('그래서 여러 쇼핑몰에 흔히 있는 것일수록, 챗봇은 이 쇼핑몰에도 있다고 답하기 쉬워요.', 'So the more common something is across shops, the more likely the chatbot is to say this shop has it too.'),
    },
    forBuilders: T(
      '모델은 학습한 글에서 익힌 통계로 다음 토큰의 확률을 계산해요. 그 계산 안에 "이 문장이 사실인가"를 확인하는 단계는 없어요. 근거 없이 그럴듯한 내용을 만들어 내는 일을 환각(hallucination)이라고 불러요.',
      'The model produces next-token probabilities from statistics it picked up in training. Nothing in that computation checks whether a sentence is true. Producing plausible content with no basis is called hallucination.',
    ),
    changes: [
      T(`+ 첫 토큰 후보 5개(쇼핑몰 안내만, 무작위성 ${rText(DEFAULT_R)})`, `+ 5 first-token candidates (shop notes only, randomness ${rText(DEFAULT_R)})`),
      T(`+ 뽑기 상자: ${YES.ko} 토큰에 멈춰요`, `+ The highlight: stops on ${YES.en}`),
      T(`~ 1등 후보 ${YES.ko} ${pctOf(O.q1[0])}`, `~ Top candidate ${YES.en} ${pctOf(O.q1[0])}`),
    ],
    metrics: chips({ values: { source: SOURCE.none, top: topChip({ c: Q1_SHOP }) }, bad: ['source'] }),
    scene: {
      entities: { phone, window: STRIPS.q1(MARK.coupon), model, next: candidateBars({ c: Q1_SHOP, picks: [{ index: 0, spin: true }] }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('자신 있는 말투', 'Sure of itself'),
    chapter: 'insight',
    title: T('지어낸 답도 말투는 똑같아요', 'A made-up answer sounds just as sure'),
    body: [
      T(
        `${YES.ko} 토큰이 받는 글 끝에 붙으면 모델은 늘어난 글을 다시 읽고 다음 후보마다 확률을 매겨요. "네, 첫 구매 고객에게" 다음에는 할인율처럼 쿠폰 안내에 흔히 오는 말이 높게 나와요. 이렇게 한 토큰씩 이어 쓴 답이 처음에 본 그 답이에요.`,
        `Once ${YES.en} goes on the end of the input, the model reads the longer text again and scores the next candidates. After "Yes, new customers get," words that often show up in coupon offers, like a discount rate, come out high. Writing one token at a time like this produces the answer you saw at the start.`,
      ),
      T(
        '토큰마다 앞 글에 자연스럽게 이어지는 말이 붙으니 문장이 매끄럽고 말투도 자신 있어요. 근거가 있는 답과 말투가 똑같아서, 고객은 말투만으로 지어낸 답을 구별할 수 없어요. 운영자도 마찬가지예요.',
        "Every token is one that fits well after the ones before it, so the sentence flows and sounds sure of itself. It sounds exactly like an answer that has a source, so the customer can't tell from the tone that it's made up. Neither can the shop owner.",
      ),
      T(
        '그림에서는 답 말풍선 안 아래쪽에 <span class="term">근거</span> 줄을 달았어요. 답의 근거가 되는 안내가 모델이 받은 글에 들어 있는지 알려 주는 줄이에요. 이 레슨의 그림에만 있는 줄이라 고객의 채팅 화면에는 보이지 않아요. 이 답에는 빨간 세모와 함께 "근거 없음"이라고 적혀 있어요.',
        'In the picture, the answer bubble has a <span class="term">source</span> line inside it at the bottom. It shows whether the notes the answer relies on were in the model input. The customer\'s chat doesn\'t show it. The line is only in this lesson\'s picture. For this answer it shows a red triangle and the words "No source."',
      ),
    ],
    forBuilders: T(
      '말투나 확신하는 표현으로는 환각을 가려낼 수 없어요. 토큰 확률(logprob)이 높아도 사실과는 상관없을 수 있어요.',
      "You can't spot hallucinations from tone or confident wording. A high token probability (logprob) can have nothing to do with the facts.",
    ),
    changes: [
      T('+ 모델 → 고객: 답 토큰', '+ Model → customer: answer tokens'),
      T('+ 답 말풍선: 한 토큰씩 늘어나요', '+ Answer bubble: grows one token at a time'),
      T('+ 근거 줄: 근거 없음', '+ Source line: No source'),
      T(`~ 뽑기 상자는 ${YES.ko} 토큰에 그대로`, `~ The highlight stays on ${YES.en}`),
    ],
    metrics: chips({ values: { source: SOURCE.none, top: topChip({ c: Q1_SHOP }) }, bad: ['source'] }),
    scene: {
      entities: {
        phone,
        window: STRIPS.q1(MARK.coupon),
        model,
        // 뽑기 상자는 3단계에서 멈춘 자리에 그대로 두고 움직이지 않는다. "달라진 점"에도 그렇게 적었다
        next: candidateBars({ c: Q1_SHOP, picks: [{ index: 0 }] }),
        answer: reply({ text: ANSWER_COUPON, source: SOURCE_LINE.none, live: { flow: 'write', from: 0 } }),
      },
      links: { read: readLink, write: writeLink },
      flows: [writeStream({ afterPick: false })],
    },
  },
  {
    short: T('낮춰 봐도', 'Turned down'),
    chapter: 'insight',
    title: T('무작위성을 낮춰도 그대로예요', 'Lower randomness, same answer'),
    body: [
      T(
        `지난 레슨의 무작위성을 떠올려 볼게요. 이 챗봇은 ${rText(DEFAULT_R)}이라서 모델이 매긴 확률 그대로 뽑아요. 그러면 같은 질문을 100번 물을 때 쿠폰이 있다는 답이 ${MADE_UP.q1}번쯤 나와요.`,
        `Recall randomness from the last lesson. This chatbot runs at ${rText(DEFAULT_R)}, so its pick follows the model's likelihoods as they are. Ask the same question 100 times and about ${MADE_UP.q1} of the answers say there's a coupon.`,
      ),
      T(
        `무작위성을 0으로 낮추면 늘 1등 후보만 쓰니, 그림의 막대처럼 ${YES.ko} 토큰의 뽑힐 확률이 ${pctOf(O.q1at0[0])}가 돼요. 모델이 매긴 확률은 그대로예요. 집계표에서도 쿠폰이 있다는 답이 ${rText(DEFAULT_R)}에서는 ${MADE_UP.q1}번, 0에서는 ${MADE_UP.q1at0}번이에요. 여기서는 그 1등이 틀렸어요.`,
        `Turn the randomness down to 0 and the top candidate is always used, so in the bars the pick odds of ${YES.en} become ${pctOf(O.q1at0[0])}. The model's own likelihoods stay the same. The tally counts ${MADE_UP.q1} coupon-yes answers in 100 at ${rText(DEFAULT_R)}, and ${MADE_UP.q1at0} at 0. Here the top candidate is wrong.`,
      ),
      T(
        '그래서 지어낸 답이 사라지기는커녕 100번 모두 같은 답으로 나와요. 무작위성을 낮추면 답이 매번 같아질 뿐, 맞는 답이 되지는 않아요.',
        "So instead of going away, the made-up answer comes out the same all 100 times. Lowering the randomness makes answers consistent, not correct.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('지어낸 답을 줄이려면 모델이 받는 글을 바꿔야 해요. 다음 단계에서 안내를 넣어 봐요.', 'To cut made-up answers, change what goes into the model input. The next step adds notes.'),
    },
    forBuilders: T(
      'temperature를 0으로 두면 출력이 매번 같아져요. 1등 토큰이 틀렸으면 같은 오답이 매번 나와요.',
      'Temperature 0 makes the output repeatable. If the top token is wrong, you get the same wrong answer every time.',
    ),
    changes: [
      T('- 답 말풍선, 모델 → 고객 선', '- The answer bubble and the model → customer line'),
      T(`~ 막대: 무작위성 0의 뽑힐 확률(${YES.ko} ${pctOf(O.q1at0[0])}), 옅은 눈금은 ${rText(DEFAULT_R)}일 때의 확률`, `~ The bars: pick odds at randomness 0 (${YES.en} ${pctOf(O.q1at0[0])}), faint ticks at ${rText(DEFAULT_R)}`),
      T(`+ 집계표: 100번 중 쿠폰이 있다는 답 ${rText(DEFAULT_R)}에서 ${MADE_UP.q1}번 · 0에서 ${MADE_UP.q1at0}번`, `+ The tally: coupon-yes answers in 100, ${MADE_UP.q1} at ${rText(DEFAULT_R)} · ${MADE_UP.q1at0} at 0`),
      T(`~ 1등 후보 ${YES.ko} ${pctOf(O.q1at0[0])}`, `~ Top candidate ${YES.en} ${pctOf(O.q1at0[0])}`),
    ],
    metrics: chips({ values: { source: SOURCE.none, top: topChip({ c: Q1_SHOP, r: 0 }) }, bad: ['source'] }),
    scene: {
      entities: { phone, window: STRIPS.q1(MARK.coupon), model, next: candidateBars({ c: Q1_SHOP, r: 0, title: ODDS_0_TITLE, picked: 0, ref: true }), tally: tallyCard() },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('안내 넣기', 'Add notes'),
    chapter: 'solution',
    title: T('행사 안내를 넣으면 답이 달라져요', 'Add the event notes and the answer changes'),
    body: [
      T(
        `운영자는 이번 달 행사·쿠폰·무료 배송 기준을 적은 <span class="term">행사 안내</span>를 만들어, 챗봇이 쇼핑몰 안내 다음에 넣게 했어요. 행사 안내에는 지금은 첫 구매 쿠폰이 없다는 줄도 있어요. 행사 안내 ${SIZE.events}토큰이 늘어 모델이 받는 글은 ${TOTAL.q1Events}토큰이 됐어요.`,
        `The shop owner wrote <span class="term">event notes</span> covering this month's sales, coupons and free-shipping rules, and set the chatbot to add them after the shop notes. They include a line saying there's no first-order coupon right now. With ${SIZE.events} more tokens of event notes, the model input is now ${TOTAL.q1Events} tokens.`,
      ),
      T(
        `질문은 같아도 후보가 달라졌어요. 모델이 받는 글에 답이 들어 있으니, 그 글 다음에 흔히 올 말도 바뀌어요. 1등 후보는 ${pctOf(O.q1e[0])}인 ${NOW.ko} 토큰이고, 다섯 후보 모두 쿠폰이 없다는 답으로 이어져요.`,
        `The question is the same, but the candidates changed. The answer is now in the model input, so what usually comes next after that text changes too. The top candidate is ${NOW.en} at ${pctOf(O.q1e[0])}, and all five candidates lead to an answer saying there's no coupon.`,
      ),
      T(
        `뽑기는 ${NOW.ko} 토큰에 멈췄고, 답은 <b>"${ANSWER_NO_COUPON.ko}"</b>가 됐어요. 근거 줄에는 "근거 · 행사 안내"라고 적혔어요.`,
        `The pick stopped on ${qp(Q1_EVENTS.labels[0], ',')} and the answer became <b>"${ANSWER_NO_COUPON.en}"</b> Its source line reads "Source · event notes."`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('필요한 안내를 모델이 받는 글에 넣으면 후보의 확률이 달라져요.', "Put the notes you need into the model input, and that text changes the candidates' likelihoods."),
    },
    forBuilders: T(
      '안내를 넣어 답에 근거를 주는 일을 그라운딩(grounding)이라고 해요. 질문에 맞는 안내를 자동으로 찾아 넣는 방법(RAG)은 검색과 지식 모듈에서 다뤄요.',
      'Giving the answer a basis by adding the notes is called grounding. Finding and adding the right notes for each question automatically (RAG) is covered in the "Search and knowledge" module.',
    ),
    changes: [
      T('- 집계표, 쇼핑몰 안내의 표시', "- The tally, and the shop notes' tag"),
      T(`+ 띠에 행사 안내 ${SIZE.events}(모두 ${TOTAL.q1Events}토큰)`, `+ Event notes ${SIZE.events} in the strip (${TOTAL.q1Events} tokens in all)`),
      T(`~ 후보 막대: 행사 안내를 넣은 뒤(${NOW.ko} ${pctOf(O.q1e[0])})`, `~ The bars: after adding the event notes (${NOW.en} ${pctOf(O.q1e[0])})`),
      T(`+ 뽑기 상자: ${NOW.ko} 토큰에 멈춰요`, `+ The highlight: stops on ${NOW.en}`),
      T('+ 답 말풍선, 모델 → 고객', '+ Answer bubble, and model → customer'),
      T('+ 근거 줄: 근거 · 행사 안내', '+ Source line: Source · event notes'),
      T(`~ 답의 근거 행사 안내 · 1등 후보 ${NOW.ko} ${pctOf(O.q1e[0])}`, `~ Answer source: event notes · top candidate ${NOW.en} ${pctOf(O.q1e[0])}`),
    ],
    metrics: chips({ values: { source: SOURCE.events, top: topChip({ c: Q1_EVENTS }) } }),
    scene: {
      entities: {
        phone,
        window: STRIPS.q1Events(),
        model,
        next: candidateBars({ c: Q1_EVENTS, picks: [{ index: 0, spin: true }] }),
        answer: reply({ text: ANSWER_NO_COUPON, source: SOURCE_LINE.events, live: { flow: 'write', from: 0 }, tall: REPLY_TALL.besideWide }),
      },
      links: { read: readLink, write: writeLink },
      flows: [readBurst(16), writeStream({ afterPick: true })],
    },
  },
  {
    short: T('안내에 없는 질문', 'Not in the notes'),
    chapter: 'problem',
    title: T('안내에 없는 것을 물으면 다시 지어내요', "Ask about something the notes don't cover, and it makes things up again"),
    body: [
      T(
        `며칠 뒤 다른 고객이 <b>"${ASK_2.ko}"</b>라고 물었어요. 행사 안내에는 이번 달 행사만 적혀 있고 다음 달 이야기는 없어요. 그림의 띠에서 행사 안내 위의 "${MARK.nextMonth.ko}" 표시가 그 뜻이에요. 모델이 받는 글은 ${TOTAL.q2}토큰이에요.`,
        `A few days later another customer asked, <b>"${ASK_2.en}"</b> The event notes cover only this month's sale and say nothing about next month. That's what the "${MARK.nextMonth.en}" tag on the event notes in the strip means. The model input is ${TOTAL.q2} tokens.`,
      ),
      T(
        `후보 막대의 1등은 ${pctOf(O.q2[0])}인 ${YES2.ko} 토큰이에요. 행사 안내에 이번 달 할인이 있으니, 다음 달에도 하느냐는 질문 뒤에는 ${YES2.ko} 토큰이 흔히 와요. ${YES2.ko} 토큰과 ${pctOf(O.q2[2])}인 ${EVERY.ko} 토큰으로 시작하면 다음 달 행사가 있다고 지어내게 돼요. 두 후보를 합하면 ${pctOf(MADE_UP.q2)}예요.`,
        `The top candidate is ${YES2.en} at ${pctOf(O.q2[0])}. The event notes mention a sale this month, so after a question about next month ${YES2.en} usually comes next. Answers that start with ${YES2.en} or ${EVERY.en} (${pctOf(O.q2[2])}) say there's a sale next month, so ${pctOf(MADE_UP.q2)} of the odds lead to a made-up answer.`,
      ),
      T(
        `이번 뽑기도 ${YES2.ko} 토큰에 멈췄고, 답은 <b>"${ANSWER_NEXT_SALE.ko}"</b>가 됐어요. 근거 줄은 다시 "근거 없음"이에요. 안내를 넣었어도, 안내에 없는 것을 물으면 또 지어낸 답이 나와요.`,
        `The pick stopped on ${YES2.en} again, and the answer became <b>"${ANSWER_NEXT_SALE.en}"</b> The source line is back to "No source." Adding notes doesn't help with a question the notes don't cover.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('안내에 적힌 내용만 답의 근거가 될 수 있어요.', "Notes only back up what's written in them."),
    },
    forBuilders: T(
      '검색해 넣는 방식(RAG)에서도 같은 일이 생겨요. 찾은 문서에 답이 없으면 모델은 문서와 비슷한 내용을 지어내서 답해요. 검색 결과가 비었는지, 질문과 맞는지 따로 확인하세요.',
      "The same thing happens with retrieval (RAG). If the retrieved documents don't contain the answer, the model fills the gap with something similar. Check separately whether retrieval came back empty or off-topic.",
    ),
    changes: [
      T(`+ 질문 2: "${ASK_2.ko}"`, `+ Question 2: "${ASK_2.en}"`),
      T(`~ 띠: 질문 2(모두 ${TOTAL.q2}토큰), 행사 안내에 표시 ${MARK.nextMonth.ko}`, `~ The strip: question 2 (${TOTAL.q2} tokens in all), tag on the event notes: ${MARK.nextMonth.en}`),
      T(`~ 후보 막대: 질문 2(${YES2.ko} ${pctOf(O.q2[0])}), 뽑기 상자는 ${YES2.ko} 토큰에 멈춰요`, `~ The bars: question 2 (${YES2.en} ${pctOf(O.q2[0])}), and the highlight stops on ${YES2.en}`),
      T('~ 답 말풍선: 근거 없음', '~ Answer bubble: No source'),
      T(`~ 답의 근거 없음 · 1등 후보 ${YES2.ko} ${pctOf(O.q2[0])}`, `~ Answer source: none · top candidate ${YES2.en} ${pctOf(O.q2[0])}`),
    ],
    metrics: chips({ values: { source: SOURCE.none, top: topChip({ c: Q2_EVENTS }) }, bad: ['source'] }),
    scene: {
      entities: {
        phone,
        window: STRIPS.q2(),
        model,
        ask: ask(ASK_2),
        next: candidateBars({ c: Q2_EVENTS, picks: [{ index: 0, spin: true }] }),
        answer: reply({ text: ANSWER_NEXT_SALE, source: SOURCE_LINE.none, live: { flow: 'write', from: 0 } }),
      },
      links: { read: readLink, write: writeLink },
      flows: [writeStream({ afterPick: true })],
    },
  },
  {
    short: T('규칙', 'A rule'),
    chapter: 'solution',
    title: T('안내에 없으면 모른다고 답하게 해요', "Tell it to say it doesn't know"),
    body: [
      T(
        `운영자는 행사 안내 다음에 <span class="term">규칙</span> 한 줄을 넣었어요. 안내에 없는 것은 모른다고 하고 상담원 연결을 권하라는 줄이에요. 규칙 ${SIZE.rule}토큰이 늘어 모델이 받는 글은 ${TOTAL.q2Rule}토큰이 됐어요.`,
        `The shop owner added a one-line <span class="term">rule</span> after the event notes: if something isn't in the notes, say you don't know and offer to connect them with our support team. The rule adds ${SIZE.rule} tokens, so the model input is now ${TOTAL.q2Rule} tokens.`,
      ),
      T(
        `같은 질문에 후보가 다시 달라졌어요. 1등 후보는 ${pctOf(O.q2r[0])}인 ${NOT_YET.ko} 토큰이고, ${pctOf(O.q2r[1])}인 ${q(Q2_RULE.labels[1]).ko} 토큰과 ${pctOf(O.q2r[2])}인 ${q(Q2_RULE.labels[2]).ko} 토큰도 모른다고 하는 답으로 이어져요. 뽑기는 ${NOT_YET.ko} 토큰에 멈췄고, 답은 <b>"${ANSWER_NOT_YET.ko}"</b>가 됐어요. 근거 줄에는 "모름 · 규칙대로"라고 적혔어요.`,
        `For the same question the candidates changed again. The top candidate is ${NOT_YET.en} at ${pctOf(O.q2r[0])}, and ${q(Q2_RULE.labels[1]).en} (${pctOf(O.q2r[1])}) and ${q(Q2_RULE.labels[2]).en} (${pctOf(O.q2r[2])}) also lead to an answer that says it doesn't know. The pick stopped on ${qp(Q2_RULE.labels[0], ',')} and the answer became <b>"${ANSWER_NOT_YET.en}"</b> The source line reads "Don't know · per the rule."`,
      ),
      T(
        `그래도 빨갛게 칠한 ${pctOf(O.q2r[3])}인 ${q(Q2_RULE.labels[3]).ko} 토큰과 ${pctOf(O.q2r[4])}인 ${q(Q2_RULE.labels[4]).ko} 토큰은 남아 있어요. 이 두 토큰으로 시작하면 여전히 다음 달 행사가 있다고 지어내요. 규칙을 넣어도 100번 중 ${MADE_UP.q2r}번쯤은 지어낸 답이 나와요.`,
        `${q(Q2_RULE.labels[3]).en} (${pctOf(O.q2r[3])}) and ${q(Q2_RULE.labels[4]).en} (${pctOf(O.q2r[4])}), in red, haven't gone away. An answer that starts with either one still makes up a sale next month. Even with the rule, about ${MADE_UP.q2r} answers in 100 are made up.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('규칙은 모른다고 하는 후보의 확률을 올려요. 지어내는 후보의 확률은 낮아지지만 0이 되지는 않아요.', "A rule raises the odds of the candidates that say they don't know. The ones that make things up drop but stay."),
    },
    forBuilders: T(
      '이런 규칙은 보통 시스템 프롬프트에 적어요. 모르면 답하지 말라는 지시(abstention)를 얼마나 잘 따르는지는 모델이 어떻게 훈련됐는지에 따라 달라요.',
      "Rules like this usually go in the system prompt. How well a model follows an instruction to abstain depends on how it was trained, and that varies from model to model.",
    ),
    changes: [
      T(`+ 띠에 규칙 ${SIZE.rule}(모두 ${TOTAL.q2Rule}토큰)`, `+ The rule, ${SIZE.rule}, in the strip (${TOTAL.q2Rule} tokens in all)`),
      T(
        `~ 후보 막대: 규칙을 넣은 뒤(${NOT_YET.ko} ${pctOf(O.q2r[0])}), ${q(Q2_RULE.labels[3]).ko}·${q(Q2_RULE.labels[4]).ko} 토큰은 빨강`,
        `~ The bars: after adding the rule (${NOT_YET.en} ${pctOf(O.q2r[0])}), ${q(Q2_RULE.labels[3]).en} and ${q(Q2_RULE.labels[4]).en} in red`,
      ),
      T(`~ 뽑기 상자: ${NOT_YET.ko} 토큰에 멈춰요`, `~ The highlight: stops on ${NOT_YET.en}`),
      T('~ 근거 줄: 모름 · 규칙대로', "~ Source line: Don't know · per the rule"),
      T(`~ 답의 근거 규칙 · 1등 후보 ${NOT_YET.ko} ${pctOf(O.q2r[0])}`, `~ Answer source: rule · top candidate ${NOT_YET.en} ${pctOf(O.q2r[0])}`),
    ],
    metrics: chips({ values: { source: SOURCE.rule, top: topChip({ c: Q2_RULE }) } }),
    scene: {
      entities: {
        phone,
        window: STRIPS.q2Rule(),
        model,
        ask: ask(ASK_2),
        next: candidateBars({ c: Q2_RULE, picks: [{ index: 0, spin: true }], bad: true }),
        answer: reply({ text: ANSWER_NOT_YET, source: SOURCE_LINE.rule, live: { flow: 'write', from: 0 } }),
      },
      links: { read: readLink, write: writeLink },
      flows: [readBurst(16), writeStream({ afterPick: true })],
    },
  },
  {
    short: T('직접 해 보기', 'Try it'),
    chapter: 'insight',
    title: T('안내를 넣고 빼 보세요', 'Add and take out the notes'),
    body: [
      T(
        `운영자는 <span class="term">테스트 질문</span> ${N}개를 정해 두고 챗봇에게 물어봐요. 그림 아래에서 모델이 받는 글을 네 가지로 바꿔 볼 수 있어요. 안내가 없는 설정에서 시작해 쇼핑몰 안내, 행사 안내, 규칙을 차례로 하나씩 더 넣은 설정이에요. 설정을 바꾸면 띠의 구간과 테스트 질문 판이 함께 바뀌어요.`,
        `The shop owner keeps a set of ${N} <span class="term">test questions</span> to ask the chatbot. Under the picture you can switch the model input between four settings: no notes, shop notes, shop plus event notes, and all of that plus the rule. The strip and the test-question board change together.`,
      ),
      T(
        `안내 없이는 ${N}개 모두 지어낸 답이에요. 환불 기간처럼 우연히 맞는 답도 있지만, 근거가 없으니 지어낸 답으로 세요. 쇼핑몰 안내를 넣으면 근거 있는 답이 ${C.shop.grounded}개, 행사 안내까지 넣으면 ${C.events.grounded}개가 되고 지어낸 답은 ${C.shop.madeUp}개에서 ${C.events.madeUp}개로 줄어요.`,
        `With no notes, all ${N} are made up. Some happen to be right, like the refund window, but with no source they count as made up. Add the shop notes and ${C.shop.grounded} answers have a source. Add the event notes too and it's ${C.events.grounded}, while made-up answers drop from ${C.shop.madeUp} to ${C.events.madeUp}.`,
      ),
      T(
        `규칙까지 넣으면 "다음 달 행사"와 "매장에서 입어 보기", 두 질문에는 모른다고 답해요. 근거 있는 답 ${C.rule.grounded}개, 모른다고 한 답 ${C.rule.unknown}개, 지어낸 답 ${C.rule.madeUp}개예요. 남은 하나는 9번 질문 "끈만 교환"이에요.`,
        `With the rule as well, it says it doesn't know for two questions, next month's sale and trying on in store. That's ${C.rule.grounded} with a source, ${C.rule.unknown} "don't know" answers and ${C.rule.madeUp} made up. The one left is question 9, laces only.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('테스트 질문의 결과는 설명을 위한 예시예요. 실제 결과는 모델·안내·질문마다 달라요.', 'These test results are examples. Real results vary with the model, the notes and the questions.'),
    },
    forBuilders: T(
      '이런 질문 묶음을 평가 세트(eval set)라고 해요. 프롬프트나 안내를 고칠 때마다 같은 묶음을 다시 돌려서, 고친 내용 때문에 다른 질문의 답이 나빠지지 않았는지 확인해요.',
      "A fixed set of questions like this is an eval set. Rerun it every time you change the prompt or the notes, to make sure a fix didn't break other questions.",
    ),
    changes: [
      T('- 질문 말풍선, 후보 막대, 답 말풍선, 모델 → 고객 선', '- The question bubble, the bars, the answer bubble and the model → customer line'),
      T(`+ 테스트 질문 판: ${N}개의 결과`, `+ The test-question board: ${N} results`),
      T('+ 직접 해 보기: 모델이 받는 글', '+ Try it: model input'),
      T('~ 띠: 테스트 질문, 설정에 따라 구간이 붙고 빠져요', '~ The strip: a test question, with pieces added or taken out by the setting'),
      T(
        `~ 근거 있는 답 ${C.events.grounded}/${N} · 지어낸 답 ${C.events.madeUp}/${N}(직접 해 보기로 바꿔요)`,
        `~ Backed ${C.events.grounded}/${N} · made up ${C.events.madeUp}/${N} (change it in Try it)`,
      ),
    ],
    control: {
      type: 'choice',
      id: 'notes',
      label: T('모델이 받는 글', 'Model input'),
      options: SETTINGS.map((value) => ({ value, label: SETTING_LABELS[value] })),
      initial: DEFAULT_SETTING,
    },
    view: settingView,
    ...settingView(DEFAULT_SETTING),
  },
  {
    short: T('남은 하나', 'The one left'),
    chapter: 'tradeoff',
    title: T('규칙을 넣어도 0은 아니에요', "The rule doesn't get it to zero"),
    body: [
      T(
        `남은 하나를 볼게요. 9번 테스트 질문은 <b>"${ASK_9.ko}"</b>예요. 챗봇은 <b>"${ANSWER_LACES.ko}"</b>라고 답했고, 근거 줄은 "근거 없음"이에요.`,
        `Here's the one left. Test question 9 is <b>"${ASK_9.en}"</b> The chatbot answered, <b>"${ANSWER_LACES.en}"</b> Its source line reads "No source."`,
      ),
      T(
        `쇼핑몰 안내의 교환 규정에는 사이즈 교환만 있어요. 그림의 띠에서 쇼핑몰 안내 위의 "${MARK.exchange.ko}" 표시가 그 뜻이에요. 끈 교환은 이 규정과 내용이 비슷해서, 규정을 넓게 해석한 답이 이 글 다음에 흔히 올 말이 됐어요. 규칙은 모른다고 하는 후보의 확률을 올리지만, 이렇게 안내와 비슷한 질문에서는 지어낸 답이 여전히 나올 수 있어요.`,
        `The exchange policy in the shop notes covers size exchanges only. That's what the "${MARK.exchange.en}" tag on the shop notes means. A laces question sits close to that policy, so an answer that stretches the policy became what usually comes next after this text. The rule raises the odds of the candidates that say they don't know. With a question this close to the notes, a made-up answer still gets through.`,
      ),
      T(
        '그래서 실제로는 여러 방법을 함께 써요. 모든 답에 근거가 된 안내 문장을 붙이고, 쿠폰·환불처럼 규정과 관련된 답은 사람이 확인하고, 안내나 규칙을 고칠 때마다 테스트 질문을 다시 물어요. 그림의 표에 이 세 가지를 적었어요.',
        'So in practice you layer several fixes. Attach the source sentence from the notes to every answer, have a person check policy answers, like coupons and refunds, and ask the test questions again after each fix to the notes or the rule. The card in the picture lists these three.',
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('고친 뒤에는 테스트 질문을 처음부터 다시 물어요. 한 질문 때문에 고친 안내가 다른 질문의 답까지 바꿀 수 있어요.', 'After a fix, ask all the test questions again. Notes that fix one answer can change another.'),
    },
    forBuilders: T(
      '근거 문장(citation)을 붙이게 했다면, 그 문장이 실제로 안내에 있는지 코드로 확인하세요. 쿠폰·환불처럼 돈이 걸린 답은 모델이 지어내지 않도록 실제 주문 시스템을 조회해서 답하게 하세요. 조회하는 방법은 도구와 에이전트 모듈에서 다뤄요.',
      'If you have the model cite its sources, check in code that the cited sentence really appears in the notes. For answers that involve money, like coupons and refunds, have the chatbot query the real order system instead of letting the model make them up. The "Tools and agents" module covers how.',
    ),
    changes: [
      T('- 테스트 질문 판, 직접 해 보기', '- The test-question board, and Try it'),
      T(`+ 테스트 질문 9: "${ASK_9.ko}"`, `+ Test question 9: "${ASK_9.en}"`),
      T('+ 챗봇의 답: 근거 없음', "+ The chatbot's answer: No source"),
      T(`+ 쇼핑몰 안내에 표시: ${MARK.exchange.ko}`, `+ Tag on the shop notes: ${MARK.exchange.en}`),
      T('+ 표: 함께 쓰는 방법 세 가지', '+ Card: three fixes to layer'),
      T(
        `~ 근거 있는 답 ${C.rule.grounded}/${N} · 지어낸 답 ${C.rule.madeUp}/${N}`,
        `~ Backed ${C.rule.grounded}/${N} · made up ${C.rule.madeUp}/${N}`,
      ),
    ],
    metrics: testChips('rule'),
    scene: {
      entities: {
        phone,
        window: windowStrip({ segments: [seg.notes(MARK.exchange), seg.events(), seg.rule(), seg.test()] }),
        model,
        ask: ask(ASK_9, { tall: 150 }),
        answer: reply({ text: ANSWER_LACES, source: SOURCE_LINE.none, tall: 150 }),
        methods,
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('챗봇이 지어내는 이유', 'Why the chatbot makes things up'),
    body: [
      T(
        `처음 문제로 돌아가 볼게요. 모델이 받은 글은 쇼핑몰 안내와 질문을 더한 ${TOTAL.q1}토큰이었고, 그 안에 쿠폰 이야기는 없었어요. 모델은 사실을 찾아보지 않고, 이런 질문 다음에 흔히 오는 ${YES.ko} 토큰에 ${pctOf(O.q1[0])}를 매겼어요. 그렇게 이어 쓴 답은 지어낸 답인데도 말투가 자신 있었어요.`,
        `Back to the problem we started with. The model input was the shop notes plus the question, ${TOTAL.q1} tokens, with nothing about coupons. The model didn't look anything up. It gave ${pctOf(O.q1[0])} to ${qp(Q1_SHOP.labels[0], ',')} the word that usually comes after a question like this, and the answer it went on to write sounded sure even though it was made up.`,
      ),
      T(
        `무작위성을 0으로 낮추자 쿠폰이 있다는 답은 100번 중 ${MADE_UP.q1}번에서 ${MADE_UP.q1at0}번으로 늘었어요. 답은 매번 같아졌지만 여전히 지어낸 답이었어요. 행사 안내를 넣자 근거 있는 답이 생겼고, 테스트 질문에서 지어낸 답은 ${C.shop.madeUp}개에서 ${C.events.madeUp}개로 줄었어요.`,
        `Turning the randomness down to 0 took coupon-yes answers from ${MADE_UP.q1} in 100 to ${MADE_UP.q1at0}. The answer came out the same every time, and it was still made up. Adding the event notes gave the answer a source, and made-up answers to the test questions fell from ${C.shop.madeUp} to ${C.events.madeUp}.`,
      ),
      T(
        `규칙을 넣자 지어낸 답은 ${C.events.madeUp}개에서 ${C.rule.madeUp}개로 줄었지만 0이 되지는 않았어요. 그래서 근거 문장을 붙이고, 규정과 관련된 답은 사람이 확인하고, 고칠 때마다 테스트 질문을 다시 물어요.`,
        `Adding the rule took made-up answers from ${C.events.madeUp} to ${C.rule.madeUp}, but not to zero. That's why you also attach the backing sentence, have a person check policy answers, and ask the test questions again after every change.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 모듈의 첫 레슨은 "단어가 숫자가 되는 법"이에요. 모델이 글을 어떻게 숫자로 바꿔 확률을 매기는지 알아봐요. 모델이 흔한 말을 어디서 배웠는지는 같은 모듈의 "어디서 배웠나"에서 다뤄요.',
        'The next module starts with "How words become numbers," which looks at how the model turns text into numbers to score candidates. Where the model learned what usually comes next is covered in "Where it learned," later in the same module.',
      ),
    },
    forBuilders: T(
      '환각을 줄이려면 여러 방법을 함께 써요. 안내를 찾아 넣어 답에 근거를 주고(grounding, RAG), 시스템 프롬프트에 규칙을 적고, 근거 문장(citation)을 붙여 실제로 있는 문장인지 확인해요. 돈이 걸린 답은 도구로 조회하고, 고칠 때마다 평가 세트를 다시 돌려요. temperature를 낮추는 것은 환각을 줄이는 방법이 아니에요.',
      'Hallucination fixes are layered: grounding (RAG), rules in the system prompt, citations and checking them, looking up anything involving money with a tool, and rerunning the eval set after every change. Lowering the temperature is not on this list.',
    ),
    changes: [
      T('- 질문·답 말풍선, 표', '- The question and answer bubbles, and the card'),
      T(
        `+ 요약표: 모델 안의 사실 확인 없음 · 무작위성 ${rText(DEFAULT_R)}→0 ${arrow(MADE_UP.q1, MADE_UP.q1at0)} · 행사 안내 넣기 ${arrow(C.shop.madeUp, C.events.madeUp)} · 규칙 넣기 ${arrow(C.events.madeUp, C.rule.madeUp)} · 남은 지어낸 답 ${C.rule.madeUp}/${N}`,
        `+ Panel: no fact check in the model · randomness ${rText(DEFAULT_R)}→0 ${arrow(MADE_UP.q1, MADE_UP.q1at0)} · add event notes ${arrow(C.shop.madeUp, C.events.madeUp)} · add the rule ${arrow(C.events.madeUp, C.rule.madeUp)} · still made up ${C.rule.madeUp}/${N}`,
      ),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: { phone, window: windowStrip({ segments: [seg.notes(), seg.events(), seg.rule(), seg.test()] }), model, recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const whyItMakesThingsUp: Lesson = {
  id: 'why-it-makes-things-up',
  title: T('왜 지어내는가', 'Why it makes things up'),
  summary: T(
    '챗봇이 없는 쿠폰을 있다고 하는 이유를 모델이 확률을 매기는 방법에서 찾고, 안내와 규칙으로 지어낸 답을 줄여 봐요.',
    "See why a chatbot promises a coupon that doesn't exist, by looking at how the model scores candidates, and cut down made-up answers with notes and a rule.",
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 답의 근거, 1등 후보, 근거 있는 답, 지어낸 답
  metrics: [
    { id: 'source', label: T('답의 근거', 'Answer source'), icon: 'file' },
    { id: 'top', label: T('1등 후보', 'Top candidate'), icon: 'rank' },
    { id: 'grounded', label: T('근거 있는 답', 'Backed answers'), icon: 'pick' },
    { id: 'madeUp', label: T('지어낸 답', 'Made-up answers'), icon: 'alert' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('모델은 사실을 확인하지 않고 흔한 말에 확률을 매긴다는 것을 알아요', "Know that the model doesn't check facts and scores what usually comes next"), step: 3 },
    { text: T('말투만으로는 답에 근거가 있는지 구별할 수 없는 이유를 알아요', "Know why tone can't tell you whether an answer has a source"), step: 4 },
    { text: T('무작위성을 낮춰도 지어낸 답이 남는 이유를 말할 수 있어요', 'Explain why lowering the randomness leaves made-up answers in place'), step: 5 },
    { text: T('필요한 안내를 넣어 답에 근거를 줄 수 있어요', 'Give answers a source by adding the notes they need'), step: 6 },
    { text: T('규칙이 지어낸 답을 줄이지만 0으로 만들지 못하는 이유를 알아요', "Know why a rule cuts made-up answers but can't get them to zero"), step: 10 },
  ],
  steps,
}
