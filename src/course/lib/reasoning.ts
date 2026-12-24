// 12강: 생각할 시간 주기. 숫자는 예시이고 설계(docs/lessons/12-room-to-think.md) 3절의 표에서 온다.
// 12월 11일 금요일 오후 3시, 제주에 사는 고객이 배송 날짜를 묻는다. 쇼핑몰 안내(설정 부분)에 배송 규칙 셋이 있고,
// 챗봇은 바로 14일 월요일이라고 답했다(맞는 답은 16일 수요일). 테스트 질문 열 개 가운데 바로 답하면 다섯, 풀이를 먼저 쓰면 아홉이 맞는다.
// 본문, 칩, 띠, 판, 말풍선, 후보 막대, 스크린 리더용 글이 모두 여기 값을 쓴다. 맞힌 질문의 수는 판의 칸에서 센다(따로 적지 않는다).
// 규칙과 답이 모르는 사이에 어긋나지 않도록, 맞는 답의 날짜는 손으로 적지 않고 테스트가 배송 규칙대로 계산한 값과 비교한다
import type { Text } from '../../engine/types'
import { FIRST_WAIT, WRITE_SPEED } from './shop'

// ── 토큰 수 ───────────────────────────────────────────────

/** 영어 시각("2 p.m.")의 띄어쓰기. 줄 끝에서 수와 p.m.이 갈리지 않도록 줄바꿈하지 않는 공백으로 잇는다 */
export const PM = (h: number) => `${h}\u00a0p.m.`
export const AM = (h: number) => `${h}\u00a0a.m.`

/** 띠의 구간(두 언어 같은 수). 6단계는 단계가 하나인 질문이라 풀이 30, 답 15 */
export const REASONING_TOKENS = { rules: 60, question: 20, reasoning: 80, answer: 20, shortReasoning: 30, shortAnswer: 15 } as const

export type CueId = 'steps' | 'answerFirst' | 'split'

/** 설정 부분에 더하는 지시 셋(4, 8, 9단계) */
export const CUES: Record<CueId, { text: Text; tokens: number }> = {
  steps: { text: { ko: '답하기 전에 단계별로 풀이를 써요.', en: 'Before answering, write out the steps.' }, tokens: 15 },
  answerFirst: { text: { ko: '답을 먼저 쓰고, 그 뒤에 풀이를 써요.', en: 'Write the answer first, then the steps.' }, tokens: 15 },
  split: { text: { ko: '풀이를 먼저 쓰고 답은 따로 써요. 고객에게는 답만 보여요.', en: 'Write the steps first and the answer separately. The customer sees only the answer.' }, tokens: 20 },
}

/** 설정 부분의 배송 규칙(쇼핑몰 안내의 일부) */
export const SHIPPING_RULES: readonly Text[] = [
  {
    ko: '오후 2시까지 주문하면 그날 보내고, 그 뒤 주문은 다음 영업일에 보내요. 토요일과 일요일에는 보내지 않아요.',
    en: `Orders placed by ${PM(2)} ship the same day; later orders ship the next business day. Nothing ships on Saturday or Sunday.`,
  },
  { ko: '보낸 다음 날 도착해요. 일요일에는 배달하지 않아요.', en: "Orders arrive the day after they ship. There's no delivery on Sunday." },
  { ko: '제주는 하루 더 걸려요.', en: 'Jeju takes one extra day.' },
]

// ── 기다림 ────────────────────────────────────────────────

/** 질문 하나의 답이 다 나올 때까지(초): 첫 글자까지 + (풀이 + 답) ÷ 쓰는 속도. 1강의 값을 그대로 쓴다 */
export const waitOf = ({ reasoning, answer }: { reasoning: number; answer: number }) => Math.round((FIRST_WAIT + (reasoning + answer) / WRITE_SPEED) * 10) / 10

const R = REASONING_TOKENS
export const WAITS = {
  direct: waitOf({ reasoning: 0, answer: R.answer }),
  reasoned: waitOf({ reasoning: R.reasoning, answer: R.answer }),
  shortDirect: waitOf({ reasoning: 0, answer: R.shortAnswer }),
  shortReasoned: waitOf({ reasoning: R.shortReasoning, answer: R.shortAnswer }),
} as const

// ── 흐름 ──────────────────────────────────────────────────

/** 쓰기 패킷 하나가 나르는 토큰 수. 챗봇 부분의 풀이 80이 16조각, 답 20이 4조각으로 찬다(토큰 수의 비 4 : 1. 그림의 길이는 띠가 구간을 나누는 방식에 따라 넓은 배치 3.2 : 1, 390 화면 1.7 : 1쯤) */
export const PACKET_TOKENS = 5
export const packetsOf = (tokens: number) => Math.round(tokens / PACKET_TOKENS)


// ── 달력(2026년 12월) ──────────────────────────────────────

export const STORY_DATE = { year: 2026, month: 12, day: 11, hour: 15 } as const

const weekday = (day: number) => new Date(Date.UTC(STORY_DATE.year, STORY_DATE.month - 1, day)).getUTCDay()
const SHORT_DAYS: readonly Text[] = [
  { ko: '일', en: 'Sun' },
  { ko: '월', en: 'Mon' },
  { ko: '화', en: 'Tue' },
  { ko: '수', en: 'Wed' },
  { ko: '목', en: 'Thu' },
  { ko: '금', en: 'Fri' },
  { ko: '토', en: 'Sat' },
]
const LONG_DAYS: readonly Text[] = [
  { ko: '일요일', en: 'Sunday' },
  { ko: '월요일', en: 'Monday' },
  { ko: '화요일', en: 'Tuesday' },
  { ko: '수요일', en: 'Wednesday' },
  { ko: '목요일', en: 'Thursday' },
  { ko: '금요일', en: 'Friday' },
  { ko: '토요일', en: 'Saturday' },
]
/** 12월 그날의 요일(짧은 이름, 긴 이름) */
export const dayName = (day: number): Text => SHORT_DAYS[weekday(day)]
export const dayLong = (day: number): Text => LONG_DAYS[weekday(day)]

export type Order = { day: number; hour: number; jeju: boolean }

/**
 * 배송 규칙 셋대로 계산한 도착일(12월의 날). 시각은 정각으로 보고, 오후 2시(14)까지를 그날 출고로 친다.
 * skipSunday: 10번 질문의 풀이처럼 일요일 규칙을 빠뜨린 계산
 */
export const arrivalDay = ({ day, hour, jeju, skipSunday = false }: Order & { skipSunday?: boolean }) => {
  const business = (d: number) => weekday(d) >= 1 && weekday(d) <= 5
  let ship = day
  if (!business(day) || hour > 14) {
    ship = day + 1
    while (!business(ship)) ship += 1
  }
  let arrive = ship + 1 + (jeju ? 1 : 0)
  if (!skipSunday && weekday(arrive) === 0) arrive += 1
  return arrive
}

// ── 테스트 질문 열 개 ───────────────────────────────────────

export type AnswerMode = 'direct' | 'reasoned' | 'answerFirst'
export type StepCount = 'one' | 'two' | 'many'
/** 'right' 또는 틀린 답의 날(12월) */
export type Outcome = 'right' | number

export type DateQuestion = {
  /** 판의 칸 이름 */
  label: Text
  /** 답을 내기까지 거쳐야 할 단계의 수 */
  steps: StepCount
  ask?: Text
  /** 맞는 답(글) */
  answer: Text
  /** 날짜를 묻는 질문의 주문 시각과 맞는 도착일 */
  order?: Order
  right?: number
  direct: Outcome
  reasoned: Outcome
}

/** 이야기의 질문과 답(7번 질문) */
export const STORY = {
  ask: { ko: '제주에 사는데, 지금 주문하면 언제 받아요?', en: 'I live in Jeju. If I order now, when will it arrive?' },
  // "December" 다음의 날짜 토큰이 답을 정하므로(3단계 본문) 영어도 날짜를 요일 앞에 둔다
  wrong: { ko: '12월 14일 월요일에 받아요.', en: "It'll arrive December 14, a Monday." },
  // 설계 3절의 풀이를 말풍선에 들도록 줄였다(좁은 배치에서 답까지 네 줄). 계산의 세 단계(2시 지남 → 월 14일 보냄 → 화 15일 도착, 제주 하루 더)는 그대로다
  reasoning: {
    ko: '금요일 오후 3시라 2시가 지났어요. 월요일 14일에 보내고 화요일 15일에 도착해요. 제주는 하루 더 걸려요.',
    en: `It's ${PM(3)} Friday, past the ${PM(2)} cutoff, so it ships Monday the 14th and arrives Tuesday the 15th. Jeju takes one extra day.`,
  },
  right: { ko: '12월 16일 수요일에 받아요.', en: "It'll arrive December 16, a Wednesday." },
  // 8단계: 답을 먼저 쓰고 풀이를 뒤에 쓴다. 답은 바로 쓴 답과 같고, 뒤의 풀이는 월요일에 보낸다고 해 답과 어긋난다
  answerFirst: {
    ko: '12월 14일 월요일에 받아요.\n금요일 오후 3시라 2시가 지났어요. 그래서 월요일 14일에 보내요.',
    en: `It'll arrive December 14, a Monday.\nIt's ${PM(3)} Friday, past the ${PM(2)} cutoff, so it ships Monday the 14th.`,
  },
  answerFirstMarks: [
    { ko: '14일 월요일에 받아요', en: 'arrive December 14, a Monday' },
    { ko: '월요일 14일에 보내요', en: 'ships Monday the 14th' },
  ],
} as const satisfies Record<string, Text | readonly Text[]>

/** 6단계: 단계가 하나인 질문(1번)의 풀이와 답 */
export const SHORT = {
  ask: { ko: '교환은 어디서 신청해요?', en: 'Where do I request an exchange?' },
  reasoning: {
    ko: '교환을 어디서 신청하는지 묻는 질문이에요. 안내에는 주문 내역에서 신청한다고 적혀 있어요.',
    en: 'This asks where to request an exchange. The shop notes say to request it from the order history.',
  },
  // 풀이 줄이 길어져 326 무대에서 줄이 늘지 않도록 영어 답은 "one"으로 받는다
  answer: { ko: '주문 내역에서 교환을 신청할 수 있어요.', en: 'You can request one from your order history.' },
} as const satisfies Record<string, Text>

const q = (o: DateQuestion): DateQuestion => o
export const TEST_SET: readonly DateQuestion[] = [
  q({ label: { ko: '교환 신청', en: 'Exchanges' }, steps: 'one', ask: SHORT.ask, answer: { ko: '주문 내역에서', en: 'Order history' }, direct: 'right', reasoned: 'right' }),
  q({ label: { ko: '반품 기간', en: 'Return window' }, steps: 'one', answer: { ko: '받은 날부터 7일', en: '7 days from delivery' }, direct: 'right', reasoned: 'right' }),
  q({ label: { ko: '배송 조회', en: 'Tracking' }, steps: 'one', answer: { ko: '주문 내역에서', en: 'Order history' }, direct: 'right', reasoned: 'right' }),
  q({ label: { ko: '수 10시', en: `Wed ${AM(10)}` }, steps: 'two', answer: { ko: '목요일', en: 'Thursday' }, order: { day: 9, hour: 10, jeju: false }, right: 10, direct: 'right', reasoned: 'right' }),
  q({ label: { ko: '토요일', en: 'Saturday' }, steps: 'two', answer: { ko: '화요일', en: 'Tuesday' }, order: { day: 12, hour: 11, jeju: false }, right: 15, direct: 'right', reasoned: 'right' }),
  q({ label: { ko: '목 16시', en: `Thu ${PM(4)}` }, steps: 'two', answer: { ko: '토요일', en: 'Saturday' }, order: { day: 10, hour: 16, jeju: false }, right: 12, direct: 11, reasoned: 'right' }),
  q({ label: { ko: '금 15시 · 제주', en: `Fri ${PM(3)} · Jeju` }, steps: 'many', ask: STORY.ask, answer: { ko: '수요일 16일', en: 'Wednesday the 16th' }, order: { day: 11, hour: 15, jeju: true }, right: 16, direct: 14, reasoned: 'right' }),
  q({ label: { ko: '금 15시', en: `Fri ${PM(3)}` }, steps: 'many', answer: { ko: '화요일', en: 'Tuesday' }, order: { day: 11, hour: 15, jeju: false }, right: 15, direct: 14, reasoned: 'right' }),
  q({ label: { ko: '토 · 제주', en: 'Sat · Jeju' }, steps: 'many', answer: { ko: '수요일', en: 'Wednesday' }, order: { day: 12, hour: 11, jeju: true }, right: 16, direct: 15, reasoned: 'right' }),
  // 풀이를 써도 틀린다: 제주 하루 더를 더한 날이 일요일인데 일요일 규칙을 빠뜨렸다
  q({ label: { ko: '목 16시 · 제주', en: `Thu ${PM(4)} · Jeju` }, steps: 'many', answer: { ko: '월요일', en: 'Monday' }, order: { day: 10, hour: 16, jeju: true }, right: 14, direct: 12, reasoned: 13 }),
]

/** 방식마다 열 칸의 결과. 답 먼저는 답이 바로 쓴 답과 같으므로 바로 답함과 같은 칸이 맞는다 */
export const resultsOf = (mode: AnswerMode): ('right' | 'wrong')[] =>
  TEST_SET.map((t) => ((mode === 'reasoned' ? t.reasoned : t.direct) === 'right' ? 'right' : 'wrong'))
export const rightCount = (mode: AnswerMode) => resultsOf(mode).filter((r) => r === 'right').length

// ── 후보 막대 ─────────────────────────────────────────────

/** "12월 " 뒤의 날짜 토큰 후보(%). 3단계는 바로 답할 때(14일이 뽑힌다), 5단계는 풀이를 쓴 뒤(16일) */
export const DATE_CANDIDATES: Record<'direct' | 'reasoned', { label: Text; pct: number }[]> = {
  direct: [
    { label: { ko: '14일', en: '14' }, pct: 36 },
    { label: { ko: '12일', en: '12' }, pct: 27 },
    { label: { ko: '15일', en: '15' }, pct: 17 },
    { label: { ko: '16일', en: '16' }, pct: 9 },
  ],
  reasoned: [
    { label: { ko: '16일', en: '16' }, pct: 92 },
    { label: { ko: '15일', en: '15' }, pct: 4 },
    { label: { ko: '17일', en: '17' }, pct: 2 },
    { label: { ko: '14일', en: '14' }, pct: 1 },
  ],
}
