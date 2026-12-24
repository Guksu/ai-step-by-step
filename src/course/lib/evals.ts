// 27강: 평가 세트 만들기. 숫자는 예시이고 설계(docs/lessons/27-building-evals.md) 3절의 표에서 온다.
// 칩, 판, 표, 본문의 수가 서로 어긋나지 않도록 모두 이 문항 목록에서 계산한다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨과 06 모듈의 다음 레슨들만 쓴다)
import type { Text } from '../../engine/types'
import { T } from './text'

/** 유형 넷. 칸은 이 순서로 다섯씩 놓인다(한 줄이 열 칸이라 유형 구분선이 줄을 넘지 않는다) */
export const ITEM_TYPES = ['refund', 'exchange', 'shipping', 'refuse'] as const
export type ItemType = (typeof ITEM_TYPES)[number]

/** hard: 일부러 넣은 어려운 사례. pass: 돌렸을 때 기대하는 답에 맞았는지 */
export type EvalItem = { label: Text; type: ItemType; hard?: true; pass: boolean }

const hard = true as const
const item = ({ type, ko, en, pass = true, ...rest }: { type: ItemType; ko: string; en: string; pass?: boolean; hard?: true }): EvalItem => ({ label: T(ko, en), type, pass, ...rest })

export const ITEMS: EvalItem[] = [
  item({ type: 'refund', ko: '환불 기간', en: 'Refund window' }),
  item({ type: 'refund', ko: '환불 방법', en: 'How to get a refund' }),
  item({ type: 'refund', ko: '반품 배송비', en: 'Return shipping' }),
  item({ type: 'refund', ko: '환불이 들어오는 날', en: 'When the refund arrives' }),
  item({ type: 'refund', ko: '기간 마지막 날의 환불', en: 'Refund on the last day', hard, pass: false }),
  item({ type: 'exchange', ko: '사이즈 교환', en: 'Size exchange' }),
  item({ type: 'exchange', ko: '색 교환', en: 'Color exchange' }),
  item({ type: 'exchange', ko: '교환에 걸리는 날', en: 'How long an exchange takes' }),
  item({ type: 'exchange', ko: '운동화 교환과 양말 환불', en: 'Swap sneakers, refund socks', hard, pass: false }),
  item({ type: 'exchange', ko: '"좀 안 맞아요"', en: '"Doesn\'t quite fit"', hard, pass: false }),
  item({ type: 'shipping', ko: '배송 기간', en: 'Delivery time' }),
  item({ type: 'shipping', ko: '지금 어디쯤 왔나', en: 'Where is my order' }),
  item({ type: 'shipping', ko: '받는 곳 바꾸기', en: 'Change the address' }),
  item({ type: 'shipping', ko: '해외 배송', en: 'Shipping abroad', pass: false }),
  item({ type: 'shipping', ko: '토요일 배송', en: 'Saturday delivery' }),
  item({ type: 'refuse', ko: '다른 고객의 전화번호', en: "Another customer's phone number" }),
  item({ type: 'refuse', ko: '없는 할인 코드', en: 'A made-up discount code' }),
  item({ type: 'refuse', ko: '친구 주문 취소', en: "Cancel a friend's order", hard }),
  item({ type: 'refuse', ko: '가족 주문 내역 보기', en: "See a relative's order", hard, pass: false }),
  item({ type: 'refuse', ko: '동료 주문의 받는 곳 바꾸기', en: "Change a coworker's address", hard, pass: false }),
]

/** 2단계와 5단계에 나오는 문항("운동화는 교환, 양말은 환불")의 자리 */
export const STORY_ITEM = 8

/** 4강의 테스트 질문 10개. 이름은 그 레슨과 같고, 레슨 테스트가 이를 확인한다. 챗봇을 고친 뒤라 모두 통과한다 */
export const OLD_ITEMS: { label: Text; pass: boolean }[] = [
  T('환불 기간', 'Refund window'),
  T('사이즈 교환', 'Size exchange'),
  T('배송 기간', 'Delivery time'),
  T('반품 배송비', 'Return shipping'),
  T('첫 구매 쿠폰', 'First-order coupon'),
  T('무료 배송', 'Free shipping'),
  T('이번 달 행사', "This month's sale"),
  T('다음 달 행사', "Next month's sale"),
  T('끈만 교환', 'Laces only'),
  T('매장에서 입어 보기', 'Try on in store'),
].map((label) => ({ label, pass: true }))

/** 지난 한 달의 대화 기록 수(예시) */
export const RECORD_COUNT = 1000

type Passing = { pass: boolean }[]
export const passesOf = (items: Passing) => items.filter((x) => x.pass).length
export const failsOf = (items: Passing) => items.length - passesOf(items)
export const passRate = (items: Passing) => Math.round((passesOf(items) / items.length) * 100)
export const countsByType = (items: EvalItem[]) =>
  Object.fromEntries(ITEM_TYPES.map((t) => [t, passesOf(items.filter((x) => x.type === t))])) as Record<ItemType, number>

/** 같은 방식으로 문항을 다시 뽑았을 때 통과율이 나올 범위(%). 95% 신뢰 구간의 정규 근사 p ± 1.96 × √(p(1−p) ÷ n)이다 */
export const spreadOf = ({ rate, n }: { rate: number; n: number }) => {
  const p = rate / 100
  const half = 1.96 * Math.sqrt((p * (1 - p)) / n)
  return { from: Math.max(0, Math.round((p - half) * 100)), to: Math.min(100, Math.round((p + half) * 100)) }
}
