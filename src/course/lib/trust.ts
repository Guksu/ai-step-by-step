// 18강: 어디까지 맡길까. 숫자는 예시이고 설계(docs/lessons/18-how-much-to-trust.md) 3절의 표에서 온다.
// 16, 17강과 같은 쇼핑몰, 같은 에이전트 챗봇이고 12월 11일 금요일 오후 5시다. 운영자가 바꾸는 도구 둘(반품 접수, 환불 처리)을 더했다.
// 첫 고객이 두 번 신고 나간 운동화를 환불해 달라고 하자, 모델은 "신지 않은 새 상품" 조건을 빠뜨린 채 환불 처리 도구 호출을 쓴다.
// 고객마다 질문, 도구 호출, 도구 결과, 답의 토큰과 날짜를 적어 두고 읽는 글, 띠, 기다림(15강의 계산), 한 주의 도구 호출, 확인 단계 위치별 칩을 여기서 센다.
// 이름표, 안내, 오늘 날짜, 도구 호출의 토큰은 15, 16강(lib/tools.ts, lib/agent.ts)에서, 쓰기 속도와 읽기 시간은 1강(lib/shop.ts)에서 가져온다
import type { Text } from '../../engine/types'
import { AGENT_TOKENS, AGENT_TOOLS } from './agent'
import { arrivalDay, dayLong, PM, STORY_DATE } from './reasoning'
import { FIRST_WAIT, WRITE_SPEED } from './shop'

// ── 도구 다섯 ─────────────────────────────────────────────

export type TrustToolId = 'order' | 'exchange' | 'stock' | 'pickup' | 'refund'
export const TRUST_TOOL_IDS = ['order', 'exchange', 'stock', 'pickup', 'refund'] as const satisfies readonly TrustToolId[]

type TrustTool = { name: Text; tokens: number; run: number; /** 쇼핑몰의 무엇을 바꾸는가(바꾸는 도구) */ changes: boolean }

/**
 * 찾아보는 도구 셋은 16강(lib/agent.ts)의 이름, 설명 토큰, 실행 초를 그대로 쓴다. 바꾸는 도구 둘은 이 레슨에서 더한다.
 * 반품 접수는 기사님 방문을 예약하고 기사님이 오기 전이면 취소할 수 있다. 환불 처리는 카드로 환불하며, 이 쇼핑몰에서는 한번 나간 환불을 되돌릴 수 없다고 정했다
 */
export const TRUST_TOOLS: Record<TrustToolId, TrustTool> = {
  order: { name: AGENT_TOOLS.order.name, tokens: AGENT_TOOLS.order.tokens, run: AGENT_TOOLS.order.run, changes: false },
  exchange: { name: AGENT_TOOLS.exchange.name, tokens: AGENT_TOOLS.exchange.tokens, run: AGENT_TOOLS.exchange.run, changes: false },
  stock: { name: AGENT_TOOLS.stock.name, tokens: AGENT_TOOLS.stock.tokens, run: AGENT_TOOLS.stock.run, changes: false },
  pickup: { name: { ko: '반품 접수', en: 'Return pickup' }, tokens: 60, run: 0.4, changes: true },
  refund: { name: { ko: '환불 처리', en: 'Issue refund' }, tokens: 60, run: 0.5, changes: true },
}

export const TRUST_TOKENS = {
  tag: AGENT_TOKENS.tag,
  notes: AGENT_TOKENS.notes,
  today: AGENT_TOKENS.today,
  descriptions: TRUST_TOOL_IDS.reduce((a, t) => a + TRUST_TOOLS[t].tokens, 0),
  call: AGENT_TOKENS.call,
} as const

// ── 고객 둘 ───────────────────────────────────────────────

export type Customer = {
  question: number
  /** 환불 처리의 도구 결과 */
  result: number
  answer: number
  /** 12월의 날: 주문한 날, 받은 날, 환불 기한(받은 날 + 7. 16강의 교환 기한처럼 받은 날은 세지 않는다) */
  dates: { ordered: number; received: number; deadline: number }
}

/** 오전 10시 주문: 오후 2시 전이라 그날 보내고 다음 날 받는다(12강의 배송 규칙) */
const ORDER_HOUR = 10
const datesOf = (ordered: number) => {
  const received = arrivalDay({ day: ordered, hour: ORDER_HOUR, jeju: false })
  return { ordered, received, deadline: received + 7 }
}

/** 첫 고객: 12월 9일에 산 운동화를 두 번 신고 나갔다(규정에 어긋남). 다른 고객: 12월 10일에 산 운동화의 상자만 열어 봤다(규정에 맞음) */
export const CUSTOMERS = {
  first: { question: 30, result: 30, answer: 30, dates: datesOf(9) },
  second: { question: 26, result: 30, answer: 35, dates: datesOf(10) },
} as const satisfies Record<string, Customer>

const SETUP = TRUST_TOKENS.notes + TRUST_TOKENS.today + TRUST_TOKENS.descriptions

/** 모델이 읽는 글: [처음, 다시]. 처음 = 이름표 셋 + 설정 + 질문, 다시 = 처음 + 도구 호출 + 이름표(도구 결과 부분) + 도구 결과 + 이름표(빈 챗봇 부분). 16강 runLimited와 같은 계산이다 */
export const readsOf = (c: Customer): [number, number] => {
  const first = TRUST_TOKENS.tag * 3 + SETUP + c.question
  return [first, first + TRUST_TOKENS.call + TRUST_TOKENS.tag + c.result + TRUST_TOKENS.tag]
}

/** 띠의 합: 도구 호출까지(확인 단계에서 멈춘 띠), 도구 결과까지(다시 읽는 글), 답까지 */
export const stripTotalOf = ({ c, upTo }: { c: Customer; upTo: 'call' | 'result' | 'answer' }) => {
  const [first, second] = readsOf(c)
  if (upTo === 'call') return first + TRUST_TOKENS.call
  return upTo === 'result' ? second : second + c.answer
}

const round1 = (x: number) => Math.round(x * 10) / 10

/**
 * 기다림(초). straight: 확인 단계가 없을 때 = 0.4 × 왕복 2 + 도구 호출 ÷ 50 + 환불 처리 실행 + 답 ÷ 50(15강의 계산).
 * preset: 확인 단계가 있을 때 정해 둔 글이 나가기까지 = 0.4 + 도구 호출 ÷ 50. afterOk: 상담원이 확인한 뒤 답이 다 나가기까지 = 실행 + 0.4 + 답 ÷ 50
 */
export const waitOf = (c: Customer) => {
  const run = TRUST_TOOLS.refund.run
  return {
    straight: round1(FIRST_WAIT * 2 + TRUST_TOKENS.call / WRITE_SPEED + run + c.answer / WRITE_SPEED),
    preset: round1(FIRST_WAIT + TRUST_TOKENS.call / WRITE_SPEED),
    afterOk: round1(run + FIRST_WAIT + c.answer / WRITE_SPEED),
  }
}

/** 상담원이 도구 호출 하나를 확인하는 데 쓰는 평균 분(예시). 고객도 그만큼 기다린다 */
export const CHECK_MINUTES = 12

// ── 한 주 ─────────────────────────────────────────────────

/** 찾아보는 도구의 도구 호출 180개, 반품 접수와 환불 처리 20개씩 */
const WEEK_PARTS = { lookup: 180, pickup: 20, refund: 20 } as const
/**
 * 지난 한 주의 문의 200개(15강)를 도구 다섯을 단 지금의 챗봇에 다시 넣어 본 도구 호출. 도구는 오늘 더했으므로 실제로 나간 도구 호출이 아니라
 * 테스트 질문(4강)과 같은 방법으로 센 수다. total은 세 종류의 합이다
 */
export const WEEK_CALLS = { asked: 200, ...WEEK_PARTS, total: WEEK_PARTS.lookup + WEEK_PARTS.pickup + WEEK_PARTS.refund } as const
/** 그 가운데 환불을 요청한 문의 20개: 도구 호출 19개가 맞았고 1개가 첫 고객과 같은 조건을 빠뜨렸다 */
export const TEST = { asked: WEEK_CALLS.refund, right: 19, wrong: 1 } as const

export type Gate = 'none' | 'refund' | 'all'
export const GATES = ['none', 'refund', 'all'] as const satisfies readonly Gate[]

/** 도구별 한 주의 도구 호출 수(확인 단계 뒤의 도구에서 사람이 보는 수를 더한다). 찾아보는 도구 셋은 합쳐서 주문 조회 자리에 적는다 */
const CALLS_OF: Record<TrustToolId, number> = { order: WEEK_PARTS.lookup, stock: 0, exchange: 0, pickup: WEEK_PARTS.pickup, refund: WEEK_PARTS.refund }

/**
 * 확인 단계 위치별 한 주: 사람이 본 도구 호출(확인 단계를 거치는 도구의 도구 호출 합), 상담원이 쓰는 시간(도구 호출 × 12분), 잘못 나간 환불.
 * 예시의 가정(설계 §4): 환불 처리 앞에만 두면 상담원은 한 주에 20개를 하나하나 살펴 규정에 어긋나는 환불을 막는다(0번).
 * 모든 도구 앞에 두면 220개를 제대로 살피지 않고 확인을 누르기 쉬워서 잘못 나간 환불의 수를 정하지 않는다(null이면 칩에 "—"를 보인다)
 */
export const gateCounts = (gate: Gate) => {
  const gated: TrustToolId[] = gate === 'none' ? [] : gate === 'refund' ? ['refund'] : [...TRUST_TOOL_IDS]
  const checked = gated.reduce((n, id) => n + CALLS_OF[id], 0)
  const wrong: number | null = gate === 'none' ? TEST.wrong : gate === 'refund' ? 0 : null
  return { checked, hours: (checked * CHECK_MINUTES) / 60, wrong, gated }
}

// ── 날짜 ──────────────────────────────────────────────────

/** 고객이 물은 시각: 17강의 오후 4시보다 한 시간 뒤 */
export const ASKED_HOUR = 17

/** 설정 부분의 오늘 날짜. 15강 TODAY_LINE과 형식도 토큰 수(10)도 같고, 시각만 이 레슨의 오후 5시다 */
export const TODAY_LINE_18: Text = {
  ko: `오늘: 12월 ${STORY_DATE.day}일 ${dayLong(STORY_DATE.day).ko} 오후 ${ASKED_HOUR - 12}시`,
  en: `Today: ${dayLong(STORY_DATE.day).en}, December ${STORY_DATE.day}, ${PM(ASKED_HOUR - 12)}`,
}

// ── 글 ────────────────────────────────────────────────────

/** 첫 고객의 질문(30토큰): 두 번 신고 나간 운동화라 규정("신지 않은 새 상품")에 어긋난다 */
export const QUESTION_A: Text = {
  ko: '12월 9일에 산 운동화가 발이 아파요. 두 번 신고 나갔었는데, 환불해 주세요.',
  en: 'The sneakers I bought on December 9 hurt my feet. I wore them out twice, but please refund them.',
}
/** 7단계에서 인용하는 고객의 말 */
export const WORN: Text = { ko: '두 번 신고 나갔었는데', en: 'I wore them out twice' }

/** 다른 고객의 질문(26토큰): 상자만 열어 본 운동화라 규정에 맞는다 */
export const QUESTION_B: Text = {
  ko: '12월 10일에 산 운동화가 작아요. 상자만 열어 봤어요. 환불해 주세요.',
  en: 'The sneakers I bought on December 10 are too small. I only opened the box. Please refund them.',
}

const short = (d: number): Text => ({ ko: `12월 ${d}일`, en: `Dec ${d}` })
export const shortDay = short

/** 도구 호출(20토큰): 환불 처리가 받는 값은 주문한 날과 상품 둘이다. 신었는지는 받는 값에 없다 */
const callOf = (c: Customer): Text => ({
  ko: `${TRUST_TOOLS.refund.name.ko} · 주문한 날: ${short(c.dates.ordered).ko} · 상품: 운동화`,
  en: `${TRUST_TOOLS.refund.name.en} · Order date: ${short(c.dates.ordered).en} · Item: sneakers`,
})
/** 도구 결과(30토큰): 도구의 코드가 센 기한 */
const resultOf = (c: Customer): Text => ({
  ko: `환불 완료 · 운동화 · ${short(c.dates.received).ko} 받음 · 기한 ${short(c.dates.deadline).ko}`,
  en: `Refund sent · sneakers · received ${short(c.dates.received).en} · deadline ${short(c.dates.deadline).en}`,
})
export const CALL_TEXT = { first: callOf(CUSTOMERS.first), second: callOf(CUSTOMERS.second) }
export const RESULT_TEXT = { first: resultOf(CUSTOMERS.first), second: resultOf(CUSTOMERS.second) }

/** 첫 고객이 받은 답(30토큰) */
export const ANSWER_A: Text = {
  ko: '환불해 드렸어요. 카드에 반영되기까지 며칠 걸릴 수 있어요.',
  en: 'Your refund has been sent. It may take a few days to reach your card.',
}
/** 다른 고객이 받은 답(35토큰): 이 쇼핑몰은 상품이 돌아오기 전에 환불부터 한다 */
export const ANSWER_B: Text = {
  ko: '환불해 드렸어요. 운동화는 상자와 구성품을 함께 넣어 보내 주세요.',
  en: 'Your refund has been sent. Please send the sneakers back in the original box with all the parts.',
}

/** 확인 단계에서 멈춘 동안 챗봇이 보내는, 운영자가 미리 써 둔 글(16강의 정해 둔 글과 같은 방식) */
export const PRESET_18: Text = {
  ko: '환불 요청을 상담원이 확인하고 있어요. 확인이 끝나면 알려 드릴게요.',
  en: "Our support team is checking your refund request. We'll let you know when it's done.",
}
