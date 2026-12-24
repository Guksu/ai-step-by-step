// 32강: 프롬프트 캐시. 숫자는 예시이고 설계(docs/lessons/32-prompt-cache.md) 3절의 표에서 온다.
// 읽는 시간은 1강의 두 값(1,200토큰 0.4초, 9,000토큰 1.1초)을 직선으로 이어 구하고, 요청 수와 요금은 30강의 값을 그대로 쓴다
import { MILLION, NOW, PRICE } from './napkin'
import { FIRST_WAIT, READ } from './shop'

/** 띠의 구간(토큰). 앞부분은 도구 설명과 쇼핑몰 안내, 뒷부분은 지난 대화와 질문 */
export const SIZES = { tools: 2000, notes: 6000, past: 980, question: 20 } as const
export const FRONT = SIZES.tools + SIZES.notes
export const REST = SIZES.past + SIZES.question
export const TOTAL = FRONT + REST
/** 6단계에 더하는 "지금 시각" 한 줄 */
export const NOW_TOKENS = 20

/** 한 달 요청(30강: 도구를 쓰는 질문의 두 번째 요청까지) */
export const MONTH_REQUESTS = NOW.requests
export const DAY_REQUESTS = NOW.perDay
/** 안내를 늘리기 전 한 달 읽는 비용(30강) */
export const BEFORE_COST = NOW.readCost

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits

/** 1강 8단계: 긴 대화 9,000토큰을 읽는 1.1초 */
const LONG = { tokens: 9000, seconds: 1.1 } as const
const PER_TOKEN = (LONG.seconds - FIRST_WAIT) / (LONG.tokens - READ)
/** 첫 글자까지(초): 새로 읽는 양에 비례한다. 캐시에서 읽는 시간은 아주 짧아서 계산에 넣지 않는다 */
export const firstAfter = (fresh: number) => round(FIRST_WAIT + (fresh - READ) * PER_TOKEN, 1)

/** 보통 읽기 요금의 몇 배인가(예시): 저장할 때는 4분의 1을 더 내고, 캐시에서 읽을 때는 10분의 1만 낸다 */
export const RATE = { none: 1, store: 1.25, hit: 0.1 } as const

/** 한 달 읽는 비용(달러). 앞부분(front)은 how의 요금으로, 뒷부분은 보통 요금으로 계산한다. 예시 달러는 정수만 쓰므로 반올림한다 */
export const costOf = ({ front, rest, how }: { front: number; rest: number; how: keyof typeof RATE }) => {
  const usd = (tokens: number, rate: number) => (MONTH_REQUESTS * tokens * rate * PRICE.read) / MILLION
  const f = usd(front, RATE[how])
  const r = usd(rest, 1)
  return { front: round(f, 0), rest: round(r, 0), total: round(f + r, 0) }
}

/** 8단계: 바뀐 부분. 캐시는 맨 앞부터 글이 똑같은 부분까지만 쓴다 */
export type Changed = 'question' | 'notes' | 'tools'
export const cachedBefore = (changed: Changed) => ({ question: FRONT, notes: SIZES.tools, tools: 0 })[changed]

/** 9단계: 앞부분을 두 번 읽는 비용이 보통 요금으로 한 번 읽는 비용의 몇 배인가. none: 캐시 없이, reused: 저장한 뒤 꺼내 쓸 때, expired: 저장한 것이 사라져 다시 저장할 때 */
export const TIMES = {
  none: 2 * RATE.none,
  reused: round(RATE.store + RATE.hit, 2),
  expired: 2 * RATE.store,
} as const
/** 마지막으로 쓴 뒤 남아 있는 시간(분, 예시) */
export const KEPT_MINUTES = 5
