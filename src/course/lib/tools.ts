// 15강: 도구 쓰기. 숫자는 예시이고 설계(docs/lessons/15-tool-use.md) 3절의 표에서 온다.
// 12월 11일 금요일 오후 3시, 고객이 어제 주문한 운동화가 언제 오는지 묻는다. 운영자가 도구 둘(주문 조회, 재고 조회)을 붙이자
// 모델은 도구를 호출하고, 챗봇이 실행해 도구 결과를 띠 끝에 붙이고, 모델이 다시 읽고 답한다.
// 본문, 칩, 띠 제목, 범례, 표, 스크린 리더가 읽는 글이 같은 값을 쓰도록 띠의 합, 읽는 양, 왕복, 기다림은 경우마다 여기서 센다.
// 날짜는 12강의 달력(STORY_DATE, arrivalDay)에서, 짐작한 날짜는 8강의 학습 시점(DATES.cutoff)에서 온다
import type { Text } from '../../engine/types'
import { arrivalDay, dayLong, PM, STORY_DATE } from './reasoning'
import { ASK, FIRST_WAIT, WRITE_SPEED } from './shop'
import { DATES } from './training'

// ── 토큰 수(두 언어 같다) ─────────────────────────────────

export type ToolId = 'order' | 'stock'

/** 도구 둘: 이름, 설명(띠에는 쓰지 않고 3단계 표와 본문에서 인용), 넣을 값, 돌려주는 것, 설명의 토큰 수, 실행에 드는 초 */
export const TOOLS: Record<ToolId, { name: Text; values: Text; returns: Text; tokens: number; run: number }> = {
  order: {
    name: { ko: '주문 조회', en: 'Order lookup' },
    values: { ko: '주문한 날, 상품', en: 'date, item' },
    returns: { ko: '상태, 도착일', en: 'status, arrival' },
    tokens: 60,
    run: 0.5,
  },
  stock: {
    name: { ko: '재고 조회', en: 'Stock check' },
    values: { ko: '상품, 사이즈', en: 'item, size' },
    returns: { ko: '남은 수량', en: 'number left' },
    tokens: 60,
    run: 0.3,
  },
}

/** 띠의 구간. call과 result는 도구 호출 하나와 도구 결과 하나(주문 조회), 재고 조회의 도구 결과는 stockResult */
export const TOOL_TOKENS = {
  tag: 3,
  notes: 200,
  today: 10,
  descriptions: TOOLS.order.tokens + TOOLS.stock.tokens,
  question: 20,
  call: 20,
  result: 40,
  stockResult: 30,
  answer: 30,
} as const

/** 지난 한 주의 문의(1단계): 200개 가운데 주문과 배송을 묻는 질문 80개 */
export const WEEK = { asked: 200, orders: 80 } as const

// ── 경우 ──────────────────────────────────────────────────
// none: 도구가 없을 때(1, 2단계). order: 이야기의 질문(4~7, 10단계). refund, both: 8단계 고르기. guess: 9단계(오늘 날짜가 없었다면)

export type CaseId = 'none' | 'order' | 'refund' | 'both' | 'guess'
export type ToolCase = {
  /** 설정 부분에 도구 설명이 있는가 */
  tools: boolean
  /** 설정 부분에 오늘 날짜가 있는가 */
  today: boolean
  question: number
  /** 모델이 쓴 도구 호출(한 번에 쓴다). 각 도구 호출은 call 토큰 */
  calls: ToolId[]
  /** 도구 호출마다의 도구 결과 토큰 */
  results: number[]
  answer: number
}

export const CASES: Record<CaseId, ToolCase> = {
  none: { tools: false, today: true, question: TOOL_TOKENS.question, calls: [], results: [], answer: TOOL_TOKENS.answer },
  order: { tools: true, today: true, question: TOOL_TOKENS.question, calls: ['order'], results: [TOOL_TOKENS.result], answer: TOOL_TOKENS.answer },
  refund: { tools: true, today: true, question: 10, calls: [], results: [], answer: 20 },
  both: { tools: true, today: true, question: 35, calls: ['order', 'stock'], results: [TOOL_TOKENS.result, TOOL_TOKENS.stockResult], answer: 45 },
  guess: { tools: true, today: false, question: TOOL_TOKENS.question, calls: ['order'], results: [15], answer: 15 },
}
export const caseOf = (id: CaseId) => CASES[id]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const setupOf = (c: ToolCase) => TOOL_TOKENS.notes + (c.today ? TOOL_TOKENS.today : 0) + (c.tools ? TOOL_TOKENS.descriptions : 0)
const callsOf = (c: ToolCase) => c.calls.length * TOOL_TOKENS.call

/** 처음 읽는 글: 이름표 셋(설정, 고객, 빈 챗봇 부분) + 설정 + 질문 */
const firstRead = (c: ToolCase) => TOOL_TOKENS.tag * 3 + setupOf(c) + c.question

/** 모델이 읽는 양: [처음 읽기] 또는 [처음 읽기, 다시 읽기]. 다시 읽는 글 = 처음 + 도구 호출 + 이름표(도구 결과 부분) + 도구 결과 + 이름표(빈 챗봇 부분) */
export const readsOf = (c: ToolCase): number[] => {
  const first = firstRead(c)
  if (!c.calls.length) return [first]
  return [first, first + callsOf(c) + TOOL_TOKENS.tag + sum(c.results) + TOOL_TOKENS.tag]
}

/** 띠의 합(띠 제목): 다 쓴 띠의 길이로, 마지막 읽기 + 답 */
export const stripTotalOf = (c: ToolCase) => readsOf(c).at(-1)! + c.answer

/** 왕복: 챗봇이 모델이 받는 글을 보내고 모델이 쓴 글을 받아 오는 한 번 */
export const tripsOf = (c: ToolCase) => (c.calls.length ? 2 : 1)

const round1 = (x: number) => Math.round(x * 10) / 10
/** 도구 실행: 도구 호출이 둘이면 챗봇이 한꺼번에 실행해 긴 쪽만큼 */
export const runOf = (c: ToolCase) => Math.max(0, ...c.calls.map((t) => TOOLS[t].run))

/** 기다림(초) = 0.4 × 왕복 + (도구 호출 + 답) ÷ 50 + 도구 실행 */
export const waitOf = (c: ToolCase) => round1(FIRST_WAIT * tripsOf(c) + (callsOf(c) + c.answer) / WRITE_SPEED + runOf(c))

/** 고객 화면에 첫 글자가 뜨기까지(초) = 0.4 × 왕복 + 도구 호출 쓰기 + 도구 실행 */
export const firstWordsOf = (c: ToolCase) => round1(FIRST_WAIT * tripsOf(c) + callsOf(c) / WRITE_SPEED + runOf(c))

/** 기다림 내역(7단계 표): 읽기, 도구 호출 쓰기, 도구 실행, 다시 읽기, 답 쓰기 */
export const waitParts = (c: ToolCase) => ({
  read: FIRST_WAIT,
  call: round1(callsOf(c) / WRITE_SPEED),
  run: runOf(c),
  reread: c.calls.length ? FIRST_WAIT : 0,
  answer: round1(c.answer / WRITE_SPEED),
})

// ── 날짜 ──────────────────────────────────────────────────

/** 주문한 날: 오늘(12월 11일)의 어제 */
export const ORDER_DAY = STORY_DATE.day - 1
const ARRIVES = arrivalDay({ day: ORDER_DAY, hour: 16, jeju: false })

/** 오늘 날짜 구간의 글(띠에는 쓰지 않고 본문에서 인용) */
export const TODAY_LINE: Text = {
  ko: `오늘: 12월 ${STORY_DATE.day}일 ${dayLong(STORY_DATE.day).ko} 오후 3시`,
  en: `Today: ${dayLong(STORY_DATE.day).en}, December ${STORY_DATE.day}, ${PM(3)}`,
}

/** 오늘 날짜가 없었다면(9단계): 모델이 짐작으로 채운 "어제". 8강의 학습 시점(3월) 무렵의 날 */
export const GUESS = { ko: `${DATES.cutoff.ko} 30일`, en: `${DATES.cutoff.en} 30`, short: 'Mar 30' } as const

// ── 글 ────────────────────────────────────────────────────

const short = (d: number) => ({ ko: `12월 ${d}일`, en: `Dec ${d}` })
const long = (d: number) => ({ ko: `12월 ${d}일 ${dayLong(d).ko}`, en: `December ${d}, a ${dayLong(d).en}` })

/** 도구 호출의 값 이름 */
export const VALUE_NAME = {
  date: { ko: '주문한 날', en: 'Order date' },
  item: { ko: '상품', en: 'Item' },
  size: { ko: '사이즈', en: 'Size' },
} as const

const join = (...parts: Text[]): Text => ({ ko: parts.map((p) => p.ko).join(' · '), en: parts.map((p) => p.en).join(' · ') })
const kv = (k: Text, v: Text): Text => ({ ko: `${k.ko}: ${v.ko}`, en: `${k.en}: ${v.en}` })
const SNEAKERS = { ko: '운동화', en: 'sneakers' }

/** 도구 호출(모델이 쓴 글) */
export const CALLS = {
  order: join(TOOLS.order.name, kv(VALUE_NAME.date, short(ORDER_DAY)), kv(VALUE_NAME.item, SNEAKERS)),
  stock: join(TOOLS.stock.name, kv(VALUE_NAME.item, SNEAKERS), kv(VALUE_NAME.size, { ko: '250', en: '250' })),
  guess: join(TOOLS.order.name, kv(VALUE_NAME.date, { ko: GUESS.ko, en: GUESS.short }), kv(VALUE_NAME.item, SNEAKERS)),
}

/** 도구 결과(도구가 돌려준 글) */
export const RESULTS = {
  order: {
    ko: `운동화 270 · 12월 ${ORDER_DAY}일 오후 4시 주문 · 12월 ${STORY_DATE.day}일 보냄 · ${long(ARRIVES).ko} 도착 예정`,
    en: `Sneakers, size 270 · Ordered Dec ${ORDER_DAY}, ${PM(4)} · Shipped Dec ${STORY_DATE.day} · Arrives ${dayLong(ARRIVES).en.slice(0, 3)}, Dec ${ARRIVES}`,
  },
  stock: { ko: '운동화 250 · 남은 수량 3켤레', en: 'Sneakers, size 250 · 3 pairs left' },
  none: { ko: `${GUESS.ko} 주문 없음`, en: `No order on ${GUESS.short}` },
} as const

/** 질문과 답 */
export const STORY = {
  ask: { ko: '어제 주문한 운동화 언제 와요?', en: 'I ordered sneakers yesterday. When will they arrive?' },
  noTool: { ko: '주문 내역은 제가 볼 수 없어요. 상담원을 연결해 드릴까요?', en: "I can't see order details. Shall I connect you to our support team?" },
  answer: { ko: `오늘 보냈고, 내일 ${long(ARRIVES).ko}에 도착해요.`, en: `It shipped today and arrives tomorrow, ${long(ARRIVES).en}.` },
  bothAsk: {
    ko: '어제 주문한 운동화 언제 와요? 같은 걸로 250도 있어요?',
    en: 'I ordered sneakers yesterday. When will they arrive? Do you have the same ones in size 250?',
  },
  bothAnswer: {
    ko: `내일 ${long(ARRIVES).ko}에 도착해요. 같은 운동화 250도 3켤레 남아 있어요.`,
    en: `They arrive tomorrow, ${long(ARRIVES).en}. We also have 3 pairs left in size 250.`,
  },
  /** 8단계 환불 기간: 첫 레슨의 질문(10토큰)과 13강의 맞는 답 */
  refundAsk: ASK,
  refundAnswer: { ko: '받은 날부터 7일 안에 하면 돼요.', en: 'You have 7 days from delivery.' },
  guessAnswer: { ko: '어제 주문하신 내역이 없어요.', en: "I can't find an order from yesterday." },
  guessMark: { ko: '내역이 없어요', en: "can't find an order" },
} as const satisfies Record<string, Text>

/** 도착 예정일(본문과 표에서 인용) */
export const ARRIVAL = { day: ARRIVES, short: short(ARRIVES), long: long(ARRIVES) }
export const ORDERED = { short: short(ORDER_DAY) }
