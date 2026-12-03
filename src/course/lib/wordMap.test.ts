import { describe, expect, it } from 'vitest'
import { distance, distanceText, nearest, WORD_IDS, wordOf, WORDS, type WordId } from './wordMap'

// 5강의 낱말 지도. 좌표만 데이터로 두고 거리는 계산한다 — 무대·칩·본문의 모든 거리가 여기서 나온다(설계 3절)

describe('낱말 지도의 데이터', () => {
  it('낱말 13개, 두 언어 이름과 좌표(0~10)', () => {
    expect(WORDS).toHaveLength(13)
    expect(new Set(WORD_IDS).size).toBe(13)
    for (const w of WORDS) {
      expect(w.label.ko.length).toBeGreaterThan(0)
      expect(w.label.en.length).toBeGreaterThan(0)
      expect(w.x).toBeGreaterThanOrEqual(0)
      expect(w.x).toBeLessThanOrEqual(10)
      expect(w.y).toBeGreaterThanOrEqual(0)
      expect(w.y).toBeLessThanOrEqual(10)
    }
  })

  it('설계 3절의 표와 같은 이름·좌표, 묶음 순서(돌려받기 · 배송 · 상품 · 가격)', () => {
    const table: [WordId, string, string, number, number][] = [
      ['refund', '환불', 'refund', 2.0, 7.4],
      ['return', '반품', 'return', 2.5, 7.8],
      ['exchange', '교환', 'exchange', 1.6, 8.4],
      ['delivery', '배송', 'delivery', 6.8, 7.6],
      ['parcel', '택배', 'parcel', 7.4, 8.2],
      ['arrive', '도착', 'arrive', 7.6, 7.1],
      ['sneakers', '운동화', 'sneakers', 2.2, 2.6],
      ['shoes', '신발', 'shoes', 2.8, 2.2],
      ['sandals', '샌들', 'sandals', 3.0, 3.0],
      ['coupon', '쿠폰', 'coupon', 7.0, 2.6],
      ['discount', '할인', 'discount', 7.6, 2.0],
      ['free', '무료', 'free', 6.3, 4.9],
      ['paid', '유료', 'paid', 6.8, 4.6],
    ]
    expect(WORDS.map((w) => [w.id, w.label.ko, w.label.en, w.x, w.y])).toEqual(table)
    expect(WORDS.map((w) => w.group)).toEqual(['back', 'back', 'back', 'ship', 'ship', 'ship', 'goods', 'goods', 'goods', 'price', 'price', 'price', 'price'])
  })
})

describe('거리 — 좌표의 직선거리를 소수 한 자리로', () => {
  it('설계 3절의 가까운 셋', () => {
    const near = (id: WordId) => nearest({ id, count: 3 }).map((n) => [wordOf(n.id).label.ko, n.d])
    expect(near('return')).toEqual([
      ['환불', 0.6],
      ['교환', 1.1],
      ['배송', 4.3],
    ])
    expect(near('parcel')).toEqual([
      ['배송', 0.8],
      ['도착', 1.1],
      ['무료', 3.5],
    ])
    expect(near('shoes')).toEqual([
      ['운동화', 0.7],
      ['샌들', 0.8],
      ['쿠폰', 4.2],
    ])
    expect(near('discount')).toEqual([
      ['쿠폰', 0.8],
      ['유료', 2.7],
      ['무료', 3.2],
    ])
    expect(near('free')).toEqual([
      ['유료', 0.6],
      ['쿠폰', 2.4],
      ['도착', 2.6],
    ])
  })

  it('6단계의 먼 쪽 둘: 반품–택배 4.9, 반품–쿠폰 6.9', () => {
    expect(distance('return', 'parcel')).toBe(4.9)
    expect(distance('return', 'coupon')).toBe(6.9)
  })

  it('10단계: 무료–유료 0.6은 반품–환불 0.6과 같다', () => {
    expect(distance('free', 'paid')).toBe(0.6)
    expect(distance('return', 'refund')).toBe(0.6)
    expect(distance('free', 'paid')).toBe(distance('return', 'refund'))
  })

  it('거리는 양쪽이 같고 자기 자신과는 0이다', () => {
    for (const a of WORD_IDS) {
      expect(distance(a, a)).toBe(0)
      for (const b of WORD_IDS) expect(distance(a, b)).toBe(distance(b, a))
    }
  })

  it('가까운 순서는 반올림 전의 거리로 정하고, 자기 자신은 들지 않는다', () => {
    for (const id of WORD_IDS) {
      const all = nearest({ id, count: 12 })
      expect(all).toHaveLength(12)
      expect(all.map((n) => n.id)).not.toContain(id)
      for (let i = 1; i < all.length; i += 1) expect(all[i].d).toBeGreaterThanOrEqual(all[i - 1].d)
    }
  })

  it('9단계: 반품·택배·신발은 가까운 둘이 같은 묶음이고 셋째부터 훌쩍 멀어진다. 할인은 쿠폰 하나만 가깝다', () => {
    for (const id of ['return', 'parcel', 'shoes'] as WordId[]) {
      const [a, b, c] = nearest({ id, count: 3 })
      const g = wordOf(id).group
      expect(wordOf(a.id).group).toBe(g)
      expect(wordOf(b.id).group).toBe(g)
      expect(wordOf(c.id).group).not.toBe(g)
      expect(c.d).toBeGreaterThan(b.d * 3)
    }
    // 할인: 쿠폰 0.8 다음은 같은 가격 묶음의 유료 2.7 · 무료 3.2 — 둘째부터 멀어진다(본문이 그렇게 말한다)
    const [a, b, c] = nearest({ id: 'discount', count: 3 })
    expect([a.id, b.id, c.id]).toEqual(['coupon', 'paid', 'free'])
    expect(b.d).toBeGreaterThan(a.d * 3)
  })

  it('거리 글자는 소수 한 자리(0.6 · 4.9 · 6.9)', () => {
    expect(distanceText(0.6)).toBe('0.6')
    expect(distanceText(4)).toBe('4.0')
    expect(distanceText(distance('return', 'coupon'))).toBe('6.9')
  })
})
