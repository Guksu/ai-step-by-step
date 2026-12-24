// 33강: 모델 고르기. 숫자는 예시이고 설계(docs/lessons/33-choosing-models.md) 3절의 표에서 온다.
// 큰 모델의 결과는 29강에서 고친 뒤의 20문항, 한 달 비용은 32강까지의 챗봇에서 이어진다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import { RECORD_COUNT } from './evals'
import { MILLION, NOW, PRICE, QUESTIONS } from './napkin'
import { costOf as cacheCost, FRONT, NOW_TOKENS, REST } from './promptCache'
import { MONTH, RESULTS } from './regressions'

// ── 평가 세트의 결과 ──────────────────────────────────────

export const BIG_RESULTS = RESULTS.fixed
/** 큰 모델은 통과했지만 작은 모델은 실패한 문항(1부터) */
export const FAILS_ONLY_SMALL = [10, 13, 18, 19, 20]
export const SMALL_RESULTS = BIG_RESULTS.map((p, i) => p && !FAILS_ONLY_SMALL.includes(i + 1))
/** 큰 모델만 쓸 때는 통과했지만 이 결과에서는 실패한 번호 */
export const brokeAgainstBig = (results: boolean[]) => BIG_RESULTS.flatMap((p, i) => (p && !results[i] ? [i + 1] : []))

// ── 난이도 점수 ───────────────────────────────────────────

/** 문항별 난이도(1~5점, 예시). 7단계에서 다루는 13번 "받는 곳 바꾸기"는 말이 쉬워서 2점이다 */
export const SCORES = [1, 1, 1, 2, 3, 1, 1, 2, 4, 4, 1, 2, 2, 3, 1, 2, 2, 3, 5, 5]
/** 대화 기록 1,000개를 난이도 1~5점으로 나눈 수(예시) */
export const CHATS = [400, 300, 150, 100, 50]
/** 나누는 기준: 이 점수부터 큰 모델로 보낸다 */
export const THRESHOLDS = [2, 3, 4, 5] as const
export const START = 3

/** 13번: 말은 쉽지만 주문을 바꿔 달라는 부탁. 8단계의 규칙은 점수와 상관없이 큰 모델로 보낸다 */
export const RISKY_ITEM = 13
const RISKY_CHATS = MONTH.find((m) => m.items.includes(RISKY_ITEM))!.chats
/** 큰 모델로 가는 질문의 비율(%). rule: 주문을 바꿔 달라는 부탁은 늘 큰 모델로 보낸다(이 질문은 2점이라 기준이 3점 이상일 때 옮겨 간다) */
export const bigShare = ({ from, rule = false }: { from: number; rule?: boolean }) => {
  const chats = CHATS.reduce((n, c, i) => (i + 1 >= from ? n + c : n), 0)
  return ((chats + (rule && from > SCORES[RISKY_ITEM - 1] ? RISKY_CHATS : 0)) / RECORD_COUNT) * 100
}
export const resultsOf = ({ from, rule = false }: { from: number; rule?: boolean }) =>
  SCORES.map((s, i) => (s >= from || (rule && i + 1 === RISKY_ITEM) ? BIG_RESULTS[i] : SMALL_RESULTS[i]))

// ── 한 달 비용(달러) ──────────────────────────────────────

/** 32강의 끝: 캐시로 읽는 비용(시각을 뒤로 옮긴 형태)과 30강의 쓰는 비용 */
export const EXACT_BIG_COST = cacheCost({ front: FRONT, rest: REST + NOW_TOKENS, how: 'hit' }).total + NOW.writeCost
/** 계산하기 쉽게 900달러로 둔다(1단계 본문에서 밝힌다) */
export const BIG_COST = 900
/** 작은 모델의 요금은 큰 모델의 5분의 1(예시) */
export const PRICE_CUT = 5
export const SMALL_COST = BIG_COST / PRICE_CUT
/** 나누는 데 읽는 글: 질문과 짧은 안내 200토큰을 작은 모델이 읽는다. 쓰는 것은 점수 하나라 세지 않는다 */
export const ROUTER_TOKENS = 200
export const ROUTER_COST = Math.round((QUESTIONS * 30 * ROUTER_TOKENS * PRICE.read) / PRICE_CUT / MILLION)
/** 나누는 데 걸리는 시간(초, 예시) */
export const ROUTER_SECONDS = 0.2

const dollars = (n: number) => Math.round(n)
export const costOf = (share: number) => ({ big: dollars((BIG_COST * share) / 100), small: dollars((SMALL_COST * (100 - share)) / 100) })
export const monthOf = (o: { from: number; rule?: boolean }) => {
  const share = bigShare(o)
  const { big, small } = costOf(share)
  return { share, big, small, router: ROUTER_COST, cost: big + small + ROUTER_COST }
}
/** 8단계의 구성으로 한 달에 아끼는 비용. 하루 질문 수에 비례한다 */
export const saving = (questions: number) => dollars(((BIG_COST - monthOf({ from: START, rule: true }).cost) * questions) / QUESTIONS)
/** 9단계의 하루 질문 수 */
export const VOLUMES = [100, 2000, QUESTIONS]
