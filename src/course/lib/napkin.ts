// 30강: 어림 계산. 숫자는 예시이고 설계(docs/lessons/30-napkin-math.md) 3절의 표에서 온다.
// 곱셈이 이어지는 레슨이라 한 곳만 고쳐도 어긋나므로 본문, 계산 줄, 칩, 막대가 모두 여기서 계산한 값을 쓴다
import type { Text } from '../../engine/types'
import { FIRST_WAIT, READ, REFUND_TOKENS, WRITE_SPEED } from './shop'
import { fmt, T } from './text'
import { TOOL_TOKENS } from './tools'

// ── 주어진 수 ─────────────────────────────────────────────

/** 하루에 올 것 같은 질문 */
export const QUESTIONS = 5000
export const DAYS = 30
/** 요청 하나: 첫 레슨의 첫 질문(읽기 1,200토큰, 답 40토큰) */
export const READ_TOKENS = READ
export const ANSWER_TOKENS = REFUND_TOKENS
/** 도구를 쓰는 질문에서는 모델이 첫 요청에 답 대신 도구 호출을 보낸다 */
export const CALL_TOKENS = TOOL_TOKENS.call
/** 100만 토큰당 요금(달러, 예시) */
export const PRICE = { read: 2, write: 10 } as const
export const MILLION = 1_000_000
/** 도구를 쓰는 질문의 비율. 주문 조회와 재고 조회를 합쳐 절반(예시) */
export const TOOL_SHARE = 0.5
/** 할인이 시작된 1분에 몰리는 질문의 비율. 하루 질문의 8%(예시) */
export const RUSH_SHARE = 0.08
/** 요청 하나에 걸리는 시간(초): 첫 글자까지 0.4 + 쓰기 0.8. 도구 호출은 더 짧지만 넉넉하게 같은 값으로 계산한다 */
export const SECONDS = FIRST_WAIT + ANSWER_TOKENS / WRITE_SPEED

// ── 한 달 비용 ────────────────────────────────────────────

export type Month = { perDay: number; requests: number; readTokens: number; writeTokens: number; readCost: number; writeCost: number; cost: number }

/** tools: 도구를 쓰는 질문의 비율. 그만큼 모델을 한 번 더 부른다 */
export const monthOf = ({ questions, tools = TOOL_SHARE, read = READ_TOKENS, answer = ANSWER_TOKENS }: { questions: number; tools?: number; read?: number; answer?: number }): Month => {
  const calls = questions * tools
  const perDay = questions + calls
  const requests = perDay * DAYS
  const readTokens = requests * read
  const writeTokens = (questions * answer + calls * CALL_TOKENS) * DAYS
  const readCost = (readTokens / MILLION) * PRICE.read
  const writeCost = (writeTokens / MILLION) * PRICE.write
  return { perDay, requests, readTokens, writeTokens, readCost, writeCost, cost: readCost + writeCost }
}

/** 4~5단계: 질문마다 요청이 하나라고 보고 계산한 첫 어림값 */
export const FIRST_GUESS = monthOf({ questions: QUESTIONS, tools: 0 })
/** 6단계부터: 도구를 쓰는 질문의 두 번째 요청까지 */
export const NOW = monthOf({ questions: QUESTIONS })

/** 9단계: 한쪽을 반으로. 답을 반으로 줄여도 도구 호출은 그대로다 */
export const CUTS = {
  now: NOW,
  read: monthOf({ questions: QUESTIONS, read: READ_TOKENS / 2 }),
  answer: monthOf({ questions: QUESTIONS, answer: ANSWER_TOKENS / 2 }),
} as const

// ── 몰리는 때 ─────────────────────────────────────────────

/** 동시 요청 = 1초에 오는 요청 × 하나에 걸리는 시간. 개수이므로 올림한다 */
export const rushOf = ({ questions }: { questions: number }) => {
  const asked = questions * RUSH_SHARE
  const perMinute = asked * (1 + TOOL_SHARE)
  const perSecond = perMinute / 60
  return { questions: asked, perMinute, perSecond, atOnce: Math.ceil(Number((perSecond * SECONDS).toFixed(6))) }
}
export const RUSH = rushOf({ questions: QUESTIONS })
/** 하루 내내 고르게 온다면 1초에 몇 개인가 */
export const evenPerSecond = (perDay: number) => perDay / (24 * 60 * 60)

/** 8단계 조절 막대: 하루 질문 수 */
export const LEVELS = [1000, 5000, 20_000, 100_000] as const

// ── 큰 수 적기 ────────────────────────────────────────────

/** 한국어는 억과 만, 영어는 million과 billion으로 적는다(칩과 카드는 short: M, B). 만 단위 아래가 0인 수만 들어온다 */
export const big = (n: number, style: 'long' | 'short' = 'long'): Text => {
  const eok = Math.floor(n / 100_000_000)
  const man = Math.round((n % 100_000_000) / 10_000)
  const ko = [eok ? `${fmt(eok)}억` : '', man ? `${fmt(man)}만` : ''].filter(Boolean).join(' ')
  const billions = n >= 1000 * MILLION
  const unit = style === 'short' ? (billions ? 'B' : 'M') : billions ? ' billion' : ' million'
  return T(ko, `${fmt(n / (billions ? 1000 * MILLION : MILLION))}${unit}`)
}
