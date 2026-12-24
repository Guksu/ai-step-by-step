// 26강: 위임과 일시 중지. 숫자는 예시이고 설계(docs/lessons/26-delegation-and-pausing.md) 3절의 표에서 온다.
// 같은 쇼핑몰 챗봇에 고객이 눈길에 좋은 겨울 신발을 묻는다. 후보 넷(11강의 겨울 새 상품)의 리뷰 모음은 600토큰씩이라
// 혼자 넷을 한 번에 읽으면 창(25강의 1,800)을 넘는다. 메인 에이전트는 상품을 서브 에이전트들에게 고르게 나눠 맡기고,
// 서브 에이전트는 각자의 창에서 맡은 리뷰를 한 왕복에 한꺼번에 찾아 읽은 뒤 요약(상품 하나에 60)을 돌려준다.
// 기다림은 16강처럼 계산한다. 모델을 호출할 때마다 첫 글자 0.4초 + 쓴 토큰 ÷ 50이 들고, 도구마다 실행 시간이 따로 든다.
// 소수 오차가 나지 않도록 시간은 0.1초 단위의 정수로 계산한다
import type { Text } from '../../engine/types'
import { AGENT_TOKENS } from './agent'
import { WINDOW } from './memory'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { T } from './text'

export { WINDOW }

// ── 토큰 ──────────────────────────────────────────────────

export const DELEGATION_TOKENS = {
  tag: AGENT_TOKENS.tag,
  notes: AGENT_TOKENS.notes,
  today: AGENT_TOKENS.today,
  /** 메인 에이전트의 도구 설명(토큰 수는 16강 그대로이고, 리뷰 찾기와 맡기기로 바꿔 단다) */
  descriptions: AGENT_TOKENS.descriptions,
  question: 40,
  /** 리뷰 찾기 도구 호출과 맡기기 도구 호출(작업 지시)은 둘 다 20 */
  call: AGENT_TOKENS.call,
  handoff: 20,
  /** 상품 하나의 리뷰 모음 */
  review: 600,
  /** 서브 에이전트의 안내와 리뷰 찾기 설명(날짜는 메인 에이전트와 같다) */
  helperNotes: 130,
  helperDescriptions: 50,
  /** 요약은 상품 하나에 60 */
  summary: 60,
  answer: 80,
} as const
const TK = DELEGATION_TOKENS

/** 이름표 셋(설정, 질문 또는 작업 지시, 빈 챗봇 부분) + 설정 + 질문 또는 작업 지시 */
export const LEAD_FIRST = 3 * TK.tag + TK.notes + TK.today + TK.descriptions + TK.question
export const HELPER_FIRST = 3 * TK.tag + TK.helperNotes + TK.today + TK.helperDescriptions + TK.handoff

/** 도구 호출 하나(이름표 + 글) */
const CALL = TK.tag + TK.call
/** 도구 결과 하나(이름표 + 글) */
const result = (n: number) => TK.tag + n

// ── 상품 ──────────────────────────────────────────────────

export const PRODUCT_IDS = ['lined', 'snow', 'hiking', 'sneakers'] as const
export type ProductId = (typeof PRODUCT_IDS)[number]
export const PRODUCTS: Record<ProductId, { name: Text }> = {
  lined: { name: T('털 안감 부츠', 'Fleece-lined boots') },
  snow: { name: T('스노 부츠', 'Snow boots') },
  hiking: { name: T('등산화', 'Hiking boots') },
  sneakers: { name: T('방한 운동화', 'Insulated sneakers') },
}

export const HELPER_COUNTS = [1, 2, 4] as const
export type HelperCount = (typeof HELPER_COUNTS)[number]

// ── 시간(0.1초 단위) ──────────────────────────────────────

const TENTH = 10
const first = FIRST_WAIT * TENTH
const write = (tokens: number) => (tokens * TENTH) / WRITE_SPEED
/** 모델 호출 한 번: 첫 글자 + 쓰기 */
const call = (tokens: number) => first + write(tokens)
/** 리뷰 찾기 도구가 도는 시간 */
export const REVIEW_RUN = 0.6
const reviewRun = REVIEW_RUN * TENTH
const sec = (tenths: number) => Math.round(tenths) / TENTH

/** 서브 에이전트 하나가 상품 m개를 맡을 때: 리뷰 찾기 m개를 한 번에 씀 → 도구 → 요약 */
const helperSteps = (m: number) => {
  const calls = call(TK.call * m)
  const run = reviewRun
  const summary = call(TK.summary * m)
  return { calls, run, summary, all: calls + run + summary }
}

// ── 혼자 ──────────────────────────────────────────────────

/** 혼자: 리뷰 찾기 넷을 한 번에 쓰고 리뷰 넷을 읽은 뒤 답한다(창이 넉넉하다면) */
export const runSolo = () => {
  const n = PRODUCT_IDS.length
  const calls = LEAD_FIRST + n * CALL
  const filled = calls + n * result(TK.review)
  return {
    calls,
    filled,
    /** 읽은 양 합: 첫 읽기 + 리뷰를 붙인 띠 읽기 */
    total: LEAD_FIRST + filled,
    wait: sec(call(TK.call * n) + reviewRun + call(TK.answer)),
  }
}

// ── 나눠 맡기기 ───────────────────────────────────────────

export type TimelineBarData = { id: string; from: number; to: number; role: 'model' | 'tool' }
export type TimelineRowData = { id: string; bars: TimelineBarData[] }

/** 타임라인의 끝(초). 조절 값이 달라도 막대 길이를 비교할 수 있도록 같은 눈금을 쓴다 */
export const SPAN = 11

/** 서브 에이전트 k에게 상품 넷을 고르게 나눠 맡긴다(4 ÷ k개씩) */
export const runDelegated = ({ helpers }: { helpers: HelperCount }) => {
  const k = helpers
  const each = PRODUCT_IDS.length / k
  const leadCalls = LEAD_FIRST + k * (TK.tag + TK.handoff)
  const lead = leadCalls + k * result(TK.summary * each)
  const helperCalls = HELPER_FIRST + each * CALL
  const helperRead = helperCalls + each * result(TK.review)
  const helperPeak = helperRead + TK.tag + TK.summary * each
  const total = LEAD_FIRST + lead + k * (HELPER_FIRST + helperRead)

  const hand = call(TK.handoff * k)
  const h = helperSteps(each)
  const answer = call(TK.answer)
  const side = hand + h.all + answer
  const line = hand + k * h.all + answer

  const helperBars = (start: number, i: number): TimelineBarData[] => [
    { id: `calls-${i}`, from: sec(start), to: sec(start + h.calls), role: 'model' },
    { id: `run-${i}`, from: sec(start + h.calls), to: sec(start + h.calls + h.run), role: 'tool' },
    { id: `summary-${i}`, from: sec(start + h.calls + h.run), to: sec(start + h.all), role: 'model' },
  ]
  const rows: TimelineRowData[] = [
    {
      id: 'lead',
      bars: [
        { id: 'hand', from: 0, to: sec(hand), role: 'model' },
        { id: 'answer', from: sec(hand + h.all), to: sec(side), role: 'model' },
      ],
    },
    ...Array.from({ length: k }, (_, i) => ({ id: `helper-${i + 1}`, bars: helperBars(hand, i + 1) })),
  ]

  return {
    helpers: k,
    each,
    leadCalls,
    /** 요약이 다 붙은 메인 에이전트의 띠(답 전) */
    lead,
    helper: { calls: helperCalls, read: helperRead, peak: helperPeak },
    fullest: Math.max(lead, helperPeak),
    total,
    wait: { side: sec(side), line: sec(line) },
    rows,
  }
}

// ── 멈춤 ──────────────────────────────────────────────────

/** 8단계의 도구 셋: 누가 갖나, 바꾸는 도구인가, 되돌릴 수 있나, 확인 단계에서 멈추나 */
export const PAUSE_TOOLS = [
  { id: 'review', name: T('리뷰 찾기', 'Find reviews'), who: 'helper', changes: false, undo: true, gate: false },
  { id: 'order', name: T('주문 넣기', 'Place order'), who: 'lead', changes: true, undo: true, gate: false },
  { id: 'refund', name: T('환불 처리', 'Issue refund'), who: 'lead', changes: true, undo: false, gate: true },
] as const

// ── 글 ────────────────────────────────────────────────────

export const QUESTION = T('눈길에 안 미끄럽고 따뜻한 겨울 신발 추천해 주세요.', "Can you recommend winter shoes that are warm and don't slip on snow?")
export const HANDOFF_TEXT = T(
  '스노 부츠 리뷰를 읽고 눈길 미끄럼, 따뜻함, 발볼을 세 줄로 알려 줘.',
  'Read the snow boot reviews and report on grip on snow, warmth and fit in three lines.',
)
export const SUMMARY_TEXT = T(
  '스노 부츠: 눈길에 안 미끄럽다는 리뷰가 많음. 영하 10도에도 따뜻함. 발볼 넓게 나옴.',
  'Snow boots: many reviews say they grip well on snow. Warm even at −10°C. Runs wide.',
)
export const FOLLOW_UP = T('스노 부츠로 주문하고, 지난달 산 운동화는 환불해 주세요.', "I'll take the snow boots. And please refund the sneakers I bought last month.")
