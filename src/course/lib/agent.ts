// 16강: 에이전트란. 숫자는 예시이고 설계(docs/lessons/16-what-is-an-agent.md) 3절의 표에서 온다.
// 15강과 같은 12월 11일 금요일 오후 3시, 다른 고객이 12월 4일에 산 운동화를 한 치수 큰 것으로 바꿀 수 있는지 묻는다.
// 답하려면 첫 도구 결과(산 사이즈, 받은 날)가 있어야 쓸 수 있는 도구 호출이 둘 더 필요해서 왕복이 이어진다.
// 경우는 "모델이 왕복마다 쓴 것"의 목록(PLANS)으로 적고, 최대 왕복에서 잘라(runLimited) 읽은 글, 읽은 양, 띠, 기다림을 센다.
// 이름표, 안내, 오늘 날짜, 도구 호출의 수와 쓰기 속도, 읽기 시간은 15강(lib/tools.ts)과 1강(lib/shop.ts)의 값을 그대로 쓴다
import type { Text } from '../../engine/types'
import { AM, arrivalDay, dayLong, STORY_DATE } from './reasoning'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { TOOL_TOKENS, TOOLS } from './tools'

// ── 도구 셋 ───────────────────────────────────────────────

export type AgentToolId = 'order' | 'exchange' | 'stock'

/**
 * 주문 조회와 재고 조회는 15강의 도구(이름, 설명 토큰, 실행 초)이고, 교환 확인을 더했다. 15강의 TOOLS에 더하면 15강의 도구 설명 120이 바뀌므로 여기에만 둔다.
 * 이미 받은 주문이라 15강의 "도착일"(도착 예정)과 다르므로, 주문 조회가 돌려주는 날을 이 레슨에서는 "받은 날"로 부른다
 */
export const AGENT_TOOLS: Record<AgentToolId, { name: Text; values: Text; returns: Text; tokens: number; run: number }> = {
  order: { ...TOOLS.order, returns: { ko: '상태, 받은 날', en: 'status, delivery date' } },
  exchange: {
    name: { ko: '교환 확인', en: 'Exchange check' },
    values: { ko: '받은 날, 상품', en: 'delivery date, item' },
    returns: { ko: '교환 기한, 교환한 횟수', en: 'deadline, exchanges made' },
    tokens: 60,
    run: 0.3,
  },
  stock: TOOLS.stock,
}
export const AGENT_TOOL_IDS = ['order', 'exchange', 'stock'] as const

/** 응답하지 않는 도구를 챗봇이 기다리는 초(8단계의 가정) */
export const STUCK_WAIT = 2

export const AGENT_TOKENS = {
  tag: TOOL_TOKENS.tag,
  notes: TOOL_TOKENS.notes,
  today: TOOL_TOKENS.today,
  descriptions: AGENT_TOOLS.order.tokens + AGENT_TOOLS.exchange.tokens + AGENT_TOOLS.stock.tokens,
  question: 30,
  call: TOOL_TOKENS.call,
  answer: 50,
  /** 도구 결과: 주문 조회, 교환 확인, 재고 조회, 응답 없음 */
  results: { order: 40, exchange: 30, stock: 30, none: 15 },
} as const

// ── 경우: 모델이 왕복마다 쓴 것 ───────────────────────────
// 한 왕복에 모델은 도구 호출(하나 또는 둘)이나 답을 쓴다. 도구 호출이면 챗봇이 실행해 도구 결과를 붙이고, 답이면 고객에게 보낸다.
// 막힌 경우는 같은 도구 호출이 끝없이 반복되고(repeat), 최대 왕복에서 잘린다

export type Write =
  | { kind: 'calls'; calls: AgentToolId[]; results: number[]; run: number; none?: true }
  | { kind: 'answer'; tokens: number }
export type Plan = { question: number; writes: Write[]; repeat?: Write }

const call = (t: AgentToolId): Write => ({ kind: 'calls', calls: [t], results: [AGENT_TOKENS.results[t]], run: AGENT_TOOLS[t].run })
/** 재고 조회가 응답하지 않았다: 챗봇이 2초를 기다린 뒤 "응답 없음"을 붙인다 */
const noResponse: Write = { kind: 'calls', calls: ['stock'], results: [AGENT_TOKENS.results.none], run: STUCK_WAIT, none: true }
const answer = (tokens: number = AGENT_TOKENS.answer): Write => ({ kind: 'answer', tokens })

export type PlanId = 'oneByOne' | 'both' | 'stuck' | 'onceStuck' | 'refund' | 'delivery'
export const PLANS: Record<PlanId, Plan> = {
  /** 이야기(1~6단계, 10단계): 주문 조회 → 교환 확인 → 재고 조회 → 답 */
  oneByOne: { question: AGENT_TOKENS.question, writes: [call('order'), call('exchange'), call('stock'), answer()] },
  /** 7단계: 두 번째 왕복에 교환 확인과 재고 조회를 한 번에 호출한다. 챗봇이 함께 실행해 긴 쪽만큼 */
  both: {
    question: AGENT_TOKENS.question,
    writes: [
      call('order'),
      { kind: 'calls', calls: ['exchange', 'stock'], results: [AGENT_TOKENS.results.exchange, AGENT_TOKENS.results.stock], run: Math.max(AGENT_TOOLS.exchange.run, AGENT_TOOLS.stock.run) },
      answer(),
    ],
  },
  /** 8단계(가정): 재고 조회가 계속 응답하지 않는다 */
  stuck: { question: AGENT_TOKENS.question, writes: [call('order'), call('exchange')], repeat: noResponse },
  /** 9단계 표: 재고 조회가 한 번 응답하지 않았고, 다시 실행하자 응답했다. 왕복이 다섯 필요하다 */
  onceStuck: { question: AGENT_TOKENS.question, writes: [call('order'), call('exchange'), noResponse, call('stock'), answer()] },
  /** 7단계 표: 환불 기간(첫 레슨의 질문 10토큰, 15강의 답 20). 도구 호출 없이 답한다 */
  refund: { question: 10, writes: [answer(20)] },
  /** 7단계 표: 15강의 주문 도착 질문(질문 20, 도구 결과 40, 답 30) */
  delivery: { question: TOOL_TOKENS.question, writes: [call('order'), answer(TOOL_TOKENS.answer)] },
}

/** 9단계 직접 해 보기: 최대 왕복의 값 */
export const LIMITS = [2, 3, 4, 5, 10] as const
/** 최대 왕복: 운영자가 정한 값(3단계부터)과 15강 챗봇의 값 */
export const LIMIT = { set: 5, before: 2 } as const

const round1 = (x: number) => Math.round(x * 10) / 10
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

export type AgentRun = {
  /** 왕복마다 모델이 읽은 글 */
  reads: number[]
  /** 읽은 양 = reads의 합 */
  readTotal: number
  /** 다 끝난 띠(이름표 포함) = 마지막 읽기 + 그 뒤에 모델이 쓴 것(답, 또는 실행하지 않은 도구 호출) */
  stripTotal: number
  trips: number
  endedBy: 'answer' | 'limit'
  /** 모델이 쓴 도구 호출 수(실행하지 않은 것 포함)와 챗봇이 실행한 도구 호출 수 */
  calls: number
  executed: number
  wait: number
  firstWords: number
  /** 기다림 내역(6단계 표) */
  parts: { read: number; call: number; run: number; answer: number }
  /** 응답하지 않는 도구를 기다린 초 */
  stuckWait: number
}

/** 최대 왕복 limit에서 경우를 돌린다. 한도에 닿은 왕복에 모델이 또 도구 호출을 쓰면 챗봇은 실행하지 않고 정해 둔 글을 보낸다(바로 뜬다) */
export const runLimited = ({ plan, limit }: { plan: Plan; limit: number }): AgentRun => {
  const writeAt = (i: number) => plan.writes[i] ?? plan.repeat!
  const first = AGENT_TOKENS.tag * 3 + AGENT_TOKENS.notes + AGENT_TOKENS.today + AGENT_TOKENS.descriptions + plan.question
  const reads: number[] = []
  let read = first
  let callTokens = 0
  let calls = 0
  let executed = 0
  let run = 0
  let stuckWait = 0
  for (let i = 0; i < limit; i += 1) {
    reads.push(read)
    const w = writeAt(i)
    if (w.kind === 'answer') {
      const parts = { read: round1(FIRST_WAIT * reads.length), call: round1(callTokens / WRITE_SPEED), run: round1(run), answer: round1(w.tokens / WRITE_SPEED) }
      return {
        reads,
        readTotal: sum(reads),
        stripTotal: read + w.tokens,
        trips: reads.length,
        endedBy: 'answer',
        calls,
        executed,
        wait: round1(parts.read + parts.call + parts.run + parts.answer),
        firstWords: round1(parts.read + parts.call + parts.run),
        parts,
        stuckWait,
      }
    }
    const written = w.calls.length * AGENT_TOKENS.call
    callTokens += written
    calls += w.calls.length
    if (i === limit - 1) {
      // 한도: 이 도구 호출은 실행하지 않는다
      const wait = round1(FIRST_WAIT * reads.length + callTokens / WRITE_SPEED + run)
      return {
        reads,
        readTotal: sum(reads),
        stripTotal: read + written,
        trips: reads.length,
        endedBy: 'limit',
        calls,
        executed,
        wait,
        firstWords: wait,
        parts: { read: round1(FIRST_WAIT * reads.length), call: round1(callTokens / WRITE_SPEED), run: round1(run), answer: 0 },
        stuckWait,
      }
    }
    executed += w.calls.length
    run += w.run
    if (w.none) stuckWait += w.run
    // 다음에 읽는 글 = 지금 + 도구 호출 + 이름표(도구 결과 부분) + 도구 결과 + 이름표(빈 챗봇 부분)
    read += written + AGENT_TOKENS.tag + sum(w.results) + AGENT_TOKENS.tag
  }
  throw new Error('limit must be at least 1')
}

export const runOf = ({ plan, limit = 99 }: { plan: PlanId; limit?: number }) => runLimited({ plan: PLANS[plan], limit })

// ── 날짜 ──────────────────────────────────────────────────

const ORDER = { day: 4, hour: 11 } as const
/** 받은 날: 12월 4일 오전 11시 주문 → 오후 2시 전이라 그날 보내고 다음 날 받음(12강의 배송 규칙) */
export const RECEIVED = arrivalDay({ day: ORDER.day, hour: ORDER.hour, jeju: false })
/**
 * 교환 기한: 받은 날부터 7일. 기간을 날로 셀 때 첫날을 넣지 않는 관례대로 다음 날부터 세므로, 5일에 받으면 12일까지다.
 * 기한은 교환 확인 도구의 코드가 계산하고, 모델은 도구 결과의 날짜를 옮겨 쓴다(12강: 날짜 계산은 도구 코드가 가장 확실하다)
 */
export const EXCHANGE = { deadline: RECEIVED + 7, made: 0 } as const
export const SIZE = { bought: 250, wanted: 255, left: 2 } as const

const short = (d: number) => ({ ko: `12월 ${d}일`, en: `Dec ${d}` })
const long = (d: number) => ({ ko: `12월 ${d}일 ${dayLong(d).ko}`, en: `December ${d}, a ${dayLong(d).en}` })
const dayShortEn = (d: number) => dayLong(d).en.slice(0, 3)

// ── 글 ────────────────────────────────────────────────────

export const AGENT_VALUE_NAME = {
  ordered: { ko: '주문한 날', en: 'Order date' },
  received: { ko: '받은 날', en: 'Delivery date' },
  item: { ko: '상품', en: 'Item' },
  size: { ko: '사이즈', en: 'Size' },
} as const

const join = (...parts: Text[]): Text => ({ ko: parts.map((p) => p.ko).join(' · '), en: parts.map((p) => p.en).join(' · ') })
const kv = ({ k, v }: { k: Text; v: Text }): Text => ({ ko: `${k.ko}: ${v.ko}`, en: `${k.en}: ${v.en}` })
const SNEAKERS = { ko: '운동화', en: 'sneakers' }

/** 질문(고객) */
export const QUESTION: Text = { ko: '12월 4일에 산 운동화가 작아요. 한 치수 큰 걸로 바꿀 수 있어요?', en: 'The sneakers I bought on December 4 are too small. Can I exchange them for one size up?' }

/** 도구 호출(모델이 쓴 글). 교환 확인의 받은 날과 재고 조회의 사이즈는 주문 조회의 도구 결과에서 온다 */
export const CALL_TEXT: Record<AgentToolId, Text> = {
  order: join(AGENT_TOOLS.order.name, kv({ k: AGENT_VALUE_NAME.ordered, v: short(ORDER.day) }), kv({ k: AGENT_VALUE_NAME.item, v: SNEAKERS })),
  exchange: join(AGENT_TOOLS.exchange.name, kv({ k: AGENT_VALUE_NAME.received, v: short(RECEIVED) }), kv({ k: AGENT_VALUE_NAME.item, v: SNEAKERS })),
  stock: join(AGENT_TOOLS.stock.name, kv({ k: AGENT_VALUE_NAME.item, v: SNEAKERS }), kv({ k: AGENT_VALUE_NAME.size, v: { ko: String(SIZE.wanted), en: String(SIZE.wanted) } })),
}

/** 도구 결과(도구가 돌려준 글) */
export const RESULT_TEXT = {
  order: {
    ko: `운동화 ${SIZE.bought} · 12월 ${ORDER.day}일 오전 ${ORDER.hour}시 주문 · ${long(RECEIVED).ko} 받음`,
    en: `Sneakers, size ${SIZE.bought} · Ordered Dec ${ORDER.day}, ${AM(ORDER.hour)} · Delivered ${dayShortEn(RECEIVED)}, Dec ${RECEIVED}`,
  },
  exchange: {
    ko: `${long(EXCHANGE.deadline).ko}까지 교환 가능 · 신지 않은 새 상품만 · 교환 ${EXCHANGE.made}번`,
    en: `Exchange by ${dayShortEn(EXCHANGE.deadline)}, Dec ${EXCHANGE.deadline} · Unworn items only · ${EXCHANGE.made} exchanges so far`,
  },
  stock: { ko: `운동화 ${SIZE.wanted} · 남은 수량 ${SIZE.left}켤레`, en: `Sneakers, size ${SIZE.wanted} · ${SIZE.left} pairs left` },
  none: { ko: '재고 조회 응답 없음', en: 'Stock check: no response' },
} as const satisfies Record<string, Text>

/** 교환 확인의 설명(띠에는 쓰지 않고 2단계 본문이 인용) */
export const EXCHANGE_NOTE: Text = {
  ko: '받은 날과 상품으로 교환 기한과 교환한 횟수를 알려 줘요. 교환은 받은 날부터 7일 안, 신지 않은 새 상품만, 한 주문에 한 번까지예요.',
  en: 'Gives the exchange deadline and how many exchanges were made, from the delivery date and item. Exchanges are allowed within 7 days of delivery, for unworn items, once per order.',
}

/** 답(4단계 이후). 14강의 "빠뜨린 조건"과 같은 실수를 하지 않도록 신지 않은 새 상품만이라는 조건을 옮긴다 */
export const ANSWER_TEXT: Text = {
  ko: `신지 않은 새 상품이면 내일 ${long(EXCHANGE.deadline).ko}까지 교환할 수 있고, ${SIZE.wanted}도 ${SIZE.left}켤레 남아 있어요. 주문 내역에서 교환을 신청해 주세요.`,
  en: `If they're unworn, you can exchange them until tomorrow, ${long(EXCHANGE.deadline).en}, and we have ${SIZE.left} pairs left in size ${SIZE.wanted}. Please request the exchange from your order history.`,
}

/** 정해 둔 글: 최대 왕복에 닿으면 챗봇이 보내는, 운영자가 미리 써 둔 글(모델이 쓴 글이 아니다) */
export const PRESET: Text = { ko: '확인할 것이 많아 상담원을 연결해 드릴게요.', en: "There's a lot to check, so I'll connect you to our support team." }

export const DATES_16 = { ordered: short(ORDER.day), received: short(RECEIVED), deadline: short(EXCHANGE.deadline), deadlineLong: long(EXCHANGE.deadline), today: STORY_DATE.day }
