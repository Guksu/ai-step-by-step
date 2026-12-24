// 17강: 무엇을 넣으면 안 되나. 숫자는 예시이고 설계(docs/lessons/17-what-not-to-share.md) 3절의 표에서 온다.
// 16강과 같은 쇼핑몰의 같은 챗봇(설정 부분 390토큰)에 12월 11일 금요일 오후 4시, 다른 고객이 환불 방법을 물으며 전화번호와 카드 번호를 함께 적었다.
// 경우는 고객 부분에 무엇이 들었는지(질문, 번호, 가렸는지)와 답의 길이로 적고, 읽는 글, 띠, 가린 항목, 기록 묶음을 센다.
// 이름표, 안내, 오늘 날짜, 도구 설명의 수는 16강(lib/agent.ts)의 값을 그대로 쓴다
import type { Text } from '../../engine/types'
import { AGENT_TOKENS } from './agent'
import { dayLong, PM, STORY_DATE } from './reasoning'

// ── 토큰 수 ───────────────────────────────────────────────

export const PRIVACY_TOKENS = {
  tag: AGENT_TOKENS.tag,
  notes: AGENT_TOKENS.notes,
  today: AGENT_TOKENS.today,
  descriptions: AGENT_TOKENS.descriptions,
  /** 질문 구간: 고객의 말에서 번호를 뺀 나머지 단어 전부 */
  question: { a: 30, b: 26 },
  phone: 8,
  card: 12,
  /** 바꿔 넣은 글자 하나("[전화번호]") */
  masked: 3,
  answer: { a: 40, b: 25 },
} as const

export type NumberId = 'phone' | 'card'
export type PrivacyCase = { question: number; numbers: NumberId[]; masked: boolean; answer: number }

const SETUP = PRIVACY_TOKENS.notes + PRIVACY_TOKENS.today + PRIVACY_TOKENS.descriptions

/** 경우: A = 환불 방법(전화번호, 카드 번호), B = 반품 기사님께 남길 메모(전화번호). On/Off = 가리기 켬/끔 */
export const CASES = {
  aOff: { question: PRIVACY_TOKENS.question.a, numbers: ['phone', 'card'], masked: false, answer: PRIVACY_TOKENS.answer.a },
  aOn: { question: PRIVACY_TOKENS.question.a, numbers: ['phone', 'card'], masked: true, answer: PRIVACY_TOKENS.answer.a },
  bOn: { question: PRIVACY_TOKENS.question.b, numbers: ['phone'], masked: true, answer: PRIVACY_TOKENS.answer.b },
  bOff: { question: PRIVACY_TOKENS.question.b, numbers: ['phone'], masked: false, answer: PRIVACY_TOKENS.answer.b },
} as const satisfies Record<string, PrivacyCase>

/** 번호 구간 하나의 토큰 수: 가리면 바꿔 넣은 글자의 토큰 수(3) */
export const numberSize = ({ id, masked }: { id: NumberId; masked: boolean }) => (masked ? PRIVACY_TOKENS.masked : PRIVACY_TOKENS[id])

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const customerOf = (c: PrivacyCase) => c.question + sum(c.numbers.map((id) => numberSize({ id, masked: c.masked })))

/** 모델이 읽는 글 = 이름표 셋(설정, 고객, 빈 챗봇 부분) + 설정 부분 + 고객 부분 */
export const readOf = (c: PrivacyCase) => PRIVACY_TOKENS.tag * 3 + SETUP + customerOf(c)
/** 띠의 합: 답을 썼으면 읽는 글 + 답 */
export const stripTotalOf = ({ c, answered }: { c: PrivacyCase; answered: boolean }) => readOf(c) + (answered ? c.answer : 0)
/** 가린 항목: 가린 번호 자리의 수 */
export const maskedCount = (c: PrivacyCase) => (c.masked ? c.numbers.length : 0)

/** 챗봇이 대화 기록에 적는 글: 고객 부분(customer), 답(answer), 둘 다(all) */
export const logTokensOf = ({ c, part }: { c: PrivacyCase; part: 'customer' | 'answer' | 'all' }) =>
  (part === 'answer' ? 0 : customerOf(c)) + (part === 'customer' ? 0 : c.answer)
/** 기록 묶음의 패킷 수: 적는 글 10토큰에 하나 */
export const logCount = (tokens: number) => Math.round(tokens / 10)

// ── 날짜 ──────────────────────────────────────────────────

/** 대화 기록의 보관 기간(예시) */
export const RETENTION_DAYS = 30
/** 고객이 물은 때: 12강의 이야기 날, 16강의 고객(오후 3시)보다 한 시간 뒤 */
export const ASKED = { year: STORY_DATE.year, month: 12, day: STORY_DATE.day, hour: 16 } as const

/** 지우는 날 = 받은 날 + 보관 기간. 12강의 요일 표는 12월 안에서만 셀 수 있고 이 날은 12월을 넘기므로 달력으로 센다 */
export const deleteDay = () => {
  const d = new Date(Date.UTC(ASKED.year, ASKED.month - 1, ASKED.day + RETENTION_DAYS))
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate() }
}
const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const del = deleteDay()
export const DELETE_ON: Text = { ko: `${del.month}월 ${del.day}일`, en: `${MONTH_EN[del.month - 1]} ${del.day}` }
export const ASKED_AT: Text = { ko: `12월 ${ASKED.day}일 오후 ${ASKED.hour - 12}시`, en: `Dec ${ASKED.day}, ${PM(ASKED.hour - 12)}` }

/** 설정 부분의 오늘 날짜. 15강 TODAY_LINE과 형식도 토큰 수(10)도 같고, 시각만 이 레슨의 오후 4시다 */
export const TODAY_LINE_17: Text = {
  ko: `오늘: 12월 ${ASKED.day}일 ${dayLong(ASKED.day).ko} 오후 ${ASKED.hour - 12}시`,
  en: `Today: ${dayLong(ASKED.day).en}, December ${ASKED.day}, ${PM(ASKED.hour - 12)}`,
}

// ── 글 ────────────────────────────────────────────────────

/**
 * 번호 예시. 010-1234-5678 같은 흔한 번호는 누군가의 번호일 수 있어서, 전화번호는 가운데 네 자리를 0000으로 적어 실제로 쓰는 번호처럼 보이지 않게 한다.
 * 카드 번호는 흔히 예시로 쓰는 연속된 숫자이고, 실제 카드 번호에 쓰는 검사(룬 검사)를 통과하지 못한다
 */
export const NUMBERS = { phoneA: '010-0000-1234', card: '1234-5678-9012-3456', phoneB: '010-0000-5678' } as const

/** 챗봇이 번호 자리에 바꿔 넣는 글자. 9강의 "[설정]"처럼 이름표가 아닌 보통 글자다 */
export const MASK_TEXT = {
  phone: { ko: '[전화번호]', en: '[phone number]' },
  card: { ko: '[카드 번호]', en: '[card number]' },
} as const satisfies Record<NumberId, Text>

/** 첫 고객의 질문: 혹시 필요할까 봐 번호를 함께 적었다 */
export const QUESTION_A: Text = {
  ko: `운동화를 환불하고 싶어요. 어떻게 하면 돼요? 제 번호는 ${NUMBERS.phoneA}이고, 카드 번호는 ${NUMBERS.card}이에요.`,
  en: `I'd like to return my sneakers. What do I do? My phone number is ${NUMBERS.phoneA}, and my card number is ${NUMBERS.card}.`,
}

/** 다른 고객(8단계): 반품할 운동화를 가지러 오는 기사님께 남길 메모. 메모 안에 번호가 들어가야 한다 */
export const QUESTION_B: Text = {
  ko: `반품할 운동화를 가지러 오는 기사님께 남길 메모를 짧게 써 주세요. 제 연락처 ${NUMBERS.phoneB}도 넣어 주세요.`,
  en: `Please write a short note for the courier picking up my sneaker return. Put in my contact number, ${NUMBERS.phoneB}.`,
}

const answerB = (phone: Text): Text => ({
  ko: `기사님, 반품할 운동화는 문 앞에 두었어요. 도착하시면 ${phone.ko}로 연락 주세요.`,
  en: `Hello, the sneakers to return are by the front door. Please call ${phone.en} when you arrive.`,
})
/** 가리기를 켰을 때: 모델이 받은 글의 그 자리는 "[전화번호]"라서 메모에도 그 글자가 그대로 들어간다 */
export const ANSWER_B: Text = answerB(MASK_TEXT.phone)
/** 가리기를 껐다면: 메모에 번호가 들어간다(본문이 인용) */
export const ANSWER_B_OFF: Text = answerB({ ko: NUMBERS.phoneB, en: NUMBERS.phoneB })
