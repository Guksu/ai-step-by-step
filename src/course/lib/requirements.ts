// 37강: 요구 사항에서 설계로. 숫자는 예시이고 설계(docs/lessons/37-requirements-to-design.md) 3절의 표에서 온다.
// 요금, 답의 길이, 읽는 시간, 캐시, 라우터, 한도는 모두 앞 레슨의 값이고, 여기서 정하는 것은 하루 질문 수와 요구 사항 세 가지, 이 기능의 글 크기뿐이다.
// 단계마다 손으로 적으면 구성 요소 하나를 더할 때 다른 요구 사항을 못 지키게 되는 것을 놓치므로, 설계별 비용, 첫 글자까지 걸리는 시간, 통과율은 같은 함수 하나로 계산한다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import { PRICE_CUT, ROUTER_SECONDS, ROUTER_TOKENS } from './choosing'
import { MODELS } from './layers'
import { LIMIT_PER_MINUTE } from './limits'
import { ANSWER_TOKENS, DAYS, MILLION, PRICE, RUSH_SHARE } from './napkin'
import { firstAfter, KEPT_MINUTES, RATE } from './promptCache'
import { WRITE_SPEED } from './shop'

const round = (n: number, digits = 0) => Math.round(n * 10 ** digits) / 10 ** digits

// ── 요구 사항 ──────────────────────────────────────────────────

/** 상품 페이지를 하루에 여는 횟수. 열 번에 한 번 질문이 온다고 본다(예시) */
export const VISITS = 60_000
export const ASK_ONE_IN = 10
export const QUESTIONS = VISITS / ASK_ONE_IN
/** 한 달 비용(달러), 첫 글자까지(초), 평가 세트 통과율(%) */
export const NEED = { questions: QUESTIONS, cost: 300, first: 1.5, rate: 90 } as const
export type Need = 'cost' | 'first' | 'rate'

// ── 요청 하나가 읽는 글(토큰) ─────────────────────────────

export const SIZES = { rules: 200, info: 380, question: 20, review: 100 } as const
/** 상품 하나에 달린 리뷰(평균, 예시)와 검색이 고르는 리뷰 */
export const REVIEWS = 84
export const PICKED = 6
const readWith = (reviews: number) => SIZES.rules + SIZES.info + SIZES.question + reviews * SIZES.review
export const READ_ALL = readWith(REVIEWS)
export const READ_PICKED = readWith(PICKED)
/** 상품 하나의 리뷰에서만 찾으니 청크 저장소 전체를 찾을 때(22강 0.25초)보다 조금 짧게 둔다 */
export const SEARCH_SECONDS = 0.2

// ── 평가 세트 ─────────────────────────────────────────────

/**
 * 스무 문항의 종류. hard: 라우터가 큰 모델로 보내는 어려운 질문.
 * needs: small은 작은 모델도 통과, big은 큰 모델만, all은 큰 모델이 리뷰를 모두 읽어야 통과, order는 이 기능이 갖지 않은 글(고객의 주문)이 있어야 통과
 */
export type ItemKind = { id: 'info' | 'review' | 'none' | 'weigh' | 'count' | 'compare'; count: number; hard: boolean; needs: 'small' | 'big' | 'all' | 'order' }
export const ITEM_KINDS: ItemKind[] = [
  { id: 'info', count: 7, hard: false, needs: 'small' },
  { id: 'review', count: 5, hard: false, needs: 'small' },
  { id: 'none', count: 2, hard: false, needs: 'small' },
  { id: 'weigh', count: 4, hard: true, needs: 'big' },
  { id: 'count', count: 1, hard: true, needs: 'all' },
  { id: 'compare', count: 1, hard: true, needs: 'order' },
]
export const ITEMS: ItemKind[] = ITEM_KINDS.flatMap((k) => Array.from({ length: k.count }, () => k))
export const kindCount = (id: ItemKind['id']) => ITEM_KINDS.find((k) => k.id === id)!.count
/** 큰 모델로 가는 질문의 비율(%). 평가 세트를 실제 질문과 같은 비율로 골랐다고 본다 */
export const HARD_SHARE = (ITEMS.filter((k) => k.hard).length / ITEMS.length) * 100

// ── 설계 ──────────────────────────────────────────────────

export type Design = { search: boolean; model: 'big' | 'small' | 'split'; stream: boolean }
export const designOf = (d: Partial<Design> = {}): Design => ({ search: false, model: 'big', stream: false, ...d })

export type Result = { requests: number; readCost: number; writeCost: number; routerCost: number; cost: number; first: number; passed: number; rate: number }

const passes = ({ item, design }: { item: ItemKind; design: Design }) => {
  const byBig = design.model === 'big' || (design.model === 'split' && item.hard)
  if (item.needs === 'small') return true
  if (item.needs === 'big') return byBig
  return item.needs === 'all' && byBig && !design.search
}

export const resultOf = ({ design, questions }: { design: Design; questions: number }): Result => {
  const requests = questions * DAYS
  const read = design.search ? READ_PICKED : READ_ALL
  const usd = (tokens: number, price: number) => (requests * tokens * price) / MILLION
  /** 큰 모델로 가는 비율에는 요금을 그대로, 나머지에는 작은 모델의 요금(5분의 1)을 적용한다 */
  const bigShare = { big: 1, small: 0, split: HARD_SHARE / 100 }[design.model]
  const mix = bigShare + (1 - bigShare) / PRICE_CUT
  const readCost = usd(read, PRICE.read) * mix
  const writeCost = usd(ANSWER_TOKENS, PRICE.write) * mix
  const routerCost = design.model === 'split' ? usd(ROUTER_TOKENS, PRICE.read) / PRICE_CUT : 0
  /** 나눠 보낼 때는 더 오래 걸리는 쪽(큰 모델로 가는 질문)으로 계산한다 */
  const speed = design.model === 'small' ? (WRITE_SPEED * MODELS.small.speed) / MODELS.big.speed : WRITE_SPEED
  const before = (design.search ? SEARCH_SECONDS : 0) + (design.model === 'split' ? ROUTER_SECONDS : 0) + firstAfter(read)
  const passed = ITEMS.filter((item) => passes({ item, design })).length
  return {
    requests,
    readCost,
    writeCost,
    routerCost,
    cost: round(readCost + writeCost + routerCost),
    // 다 쓴 뒤에 보여 주면 첫 글자도 그때 뜬다
    first: round(before + (design.stream ? 0 : ANSWER_TOKENS / speed), 1),
    passed,
    rate: (passed / ITEMS.length) * 100,
  }
}

/** 지키지 못한 요구 사항 */
export const brokenOf = (r: Pick<Result, Need>): Need[] => [
  ...(r.cost > NEED.cost ? (['cost'] as const) : []),
  ...(r.first > NEED.first ? (['first'] as const) : []),
  ...(r.rate < NEED.rate ? (['rate'] as const) : []),
]

/** 구성 요소마다 만들고 관리하는 수고의 크기(순서만 쓴다): 스트리밍 < 검색 < 나눠 보내기. 작은 모델 하나로 바꾸면 구성 요소가 늘지 않는다 */
const effort = (d: Design) => (d.stream ? 1 : 0) + (d.search ? 2 : 0) + (d.model === 'split' ? 4 : 0)
/** 손이 덜 가는 설계부터 */
export const DESIGNS: Design[] = [false, true]
  .flatMap((search) => (['big', 'small', 'split'] as const).flatMap((model) => [false, true].map((stream): Design => ({ search, model, stream }))))
  .sort((a, b) => effort(a) - effort(b))

/** 6 ~ 8단계에서 고른 설계 */
export const CHOSEN = designOf({ search: true, model: 'split', stream: true })
/** 요구 사항을 모두 지키는 가장 단순한 설계. 없으면 고른 설계 그대로 두고 fits가 거짓이다 */
export const pickFor = (questions: number) => {
  const design = DESIGNS.find((d) => !brokenOf(resultOf({ design: d, questions })).length)
  return { fits: !!design, design: design ?? CHOSEN, result: resultOf({ design: design ?? CHOSEN, questions }) }
}

/** 9단계 조절 막대: 하루 질문 수 */
export const VOLUMES = [500, 2000, QUESTIONS, 20_000]
export const MANY = VOLUMES[3]

// ── 5단계: 캐시를 넣는다면 ────────────────────────────────

/** 상품 수(예시). 질문이 상품마다 고르게 온다고 볼 때 같은 상품의 질문이 다시 오는 간격(시간) */
export const PRODUCTS = 1000
export const EVERY_HOURS = 24 / (QUESTIONS / PRODUCTS)
export const KEPT = KEPT_MINUTES
/** 리뷰를 모두 넣고 앞부분(질문을 뺀 전부)을 요청마다 새로 저장할 때의 한 달 비용 */
export const CACHED_COST = (() => {
  const { requests, writeCost } = resultOf({ design: designOf(), questions: QUESTIONS })
  const front = READ_ALL - SIZES.question
  return round((requests * (front * RATE.store + SIZES.question) * PRICE.read) / MILLION + writeCost)
})()

// ── 8단계 상자: 행사 날의 1분(30강의 8%, 34강의 한도) ─────

export const RUSH_MINUTE = (() => {
  const questions = QUESTIONS * RUSH_SHARE
  const big = (questions * HARD_SHARE) / 100
  // 작은 모델은 분류 요청(질문마다 하나)과 쉬운 질문의 답을 함께 받는다
  return { questions, big, small: questions + (questions - big), limit: LIMIT_PER_MINUTE }
})()
