// 낱말 지도(5강). 모델이 토큰마다 가진 숫자 목록을 두 숫자로 줄여 그린 견본 지도다.
// 좌표만 데이터로 두고 거리는 여기서 계산한다 — 무대의 점·거리 알약, 지표 칩, 본문의 거리가 모두 이 파일에서 나와 서로 어긋날 수 없다.
// 숫자는 견본이다(설계 docs/lessons/05-words-as-numbers.md 3절). 지도의 가로·세로에는 이름이 없다.
import type { Text } from '../../engine/types'

export const WORD_IDS = ['refund', 'return', 'exchange', 'delivery', 'parcel', 'arrive', 'sneakers', 'shoes', 'sandals', 'coupon', 'discount', 'free', 'paid'] as const
export type WordId = (typeof WORD_IDS)[number]

/** 묶음은 본문만 말한다(그림에는 묶음 이름·묶음 색을 그리지 않는다). 순서는 5단계에 점이 나타나는 순서 */
export type WordGroup = 'back' | 'ship' | 'goods' | 'price'

export type MapWord = { id: WordId; label: Text; x: number; y: number; group: WordGroup }

const w = (id: WordId, ko: string, en: string, x: number, y: number, group: WordGroup): MapWord => ({ id, label: { ko, en }, x, y, group })

/** 13개 낱말. 묶음 순서(돌려받기 · 배송 · 상품 · 가격)로 적는다 */
export const WORDS: MapWord[] = [
  w('refund', '환불', 'refund', 2.0, 7.4, 'back'),
  w('return', '반품', 'return', 2.5, 7.8, 'back'),
  w('exchange', '교환', 'exchange', 1.6, 8.4, 'back'),
  w('delivery', '배송', 'delivery', 6.8, 7.6, 'ship'),
  w('parcel', '택배', 'parcel', 7.4, 8.2, 'ship'),
  w('arrive', '도착', 'arrive', 7.6, 7.1, 'ship'),
  w('sneakers', '운동화', 'sneakers', 2.2, 2.6, 'goods'),
  w('shoes', '신발', 'shoes', 2.8, 2.2, 'goods'),
  w('sandals', '샌들', 'sandals', 3.0, 3.0, 'goods'),
  w('coupon', '쿠폰', 'coupon', 7.0, 2.6, 'price'),
  w('discount', '할인', 'discount', 7.6, 2.0, 'price'),
  w('free', '무료', 'free', 6.3, 4.9, 'price'),
  w('paid', '유료', 'paid', 6.8, 4.6, 'price'),
]

export const wordOf = (id: WordId): MapWord => {
  const found = WORDS.find((x) => x.id === id)
  if (!found) throw new Error(`낱말 지도에 없는 낱말: ${id}`)
  return found
}

/** 반올림하기 전의 직선거리 — 가까운 순서는 이 값으로 정한다(0.84와 0.85가 둘 다 0.8로 보여도 순서는 갈린다) */
const rawDistance = (a: WordId, b: WordId) => {
  const p = wordOf(a)
  const q = wordOf(b)
  return Math.hypot(p.x - q.x, p.y - q.y)
}

/** 두 낱말 사이의 거리(소수 한 자리). 단위는 없다 — 견본 지도 위의 길이다 */
export const distance = (a: WordId, b: WordId) => Math.round(rawDistance(a, b) * 10) / 10

/** 거리 글자: 늘 소수 한 자리("4.0") */
export const distanceText = (d: number) => d.toFixed(1)

/** 가까운 낱말 count개(자기 자신은 빼고, 가까운 것부터) */
export const nearest = ({ id, count }: { id: WordId; count: number }): { id: WordId; d: number }[] =>
  WORDS.filter((x) => x.id !== id)
    .map((x) => ({ id: x.id, raw: rawDistance(id, x.id) }))
    .sort((p, q) => p.raw - q.raw)
    .slice(0, count)
    .map((x) => ({ id: x.id, d: Math.round(x.raw * 10) / 10 }))
