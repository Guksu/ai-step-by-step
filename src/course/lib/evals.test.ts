// 27강 평가 세트 만들기의 계산(설계 docs/lessons/27-building-evals.md 3절)
import { describe, expect, it } from 'vitest'
import { countsByType, failsOf, ITEM_TYPES, ITEMS, OLD_ITEMS, passRate, passesOf, RECORD_COUNT, spreadOf, STORY_ITEM } from './evals'

describe('평가 세트: 문항', () => {
  it('테스트 질문은 10개이고 모두 통과한다. 평가 세트는 대화 기록 1,000개에서 고른 20개(유형 넷 × 5)다', () => {
    expect(OLD_ITEMS).toHaveLength(10)
    expect(passRate(OLD_ITEMS)).toBe(100)
    expect(RECORD_COUNT).toBe(1000)
    expect(ITEMS).toHaveLength(20)
    expect(ITEM_TYPES.map((t) => ITEMS.filter((x) => x.type === t).length)).toEqual([5, 5, 5, 5])
  })

  it('칸은 유형 순서로 이어진다. 구분선으로 묶은 구역 하나가 유형 하나다', () => {
    expect(ITEMS.map((x) => x.type)).toEqual(ITEM_TYPES.flatMap((t) => Array.from({ length: 5 }, () => t)))
  })

  it('어려운 사례는 여섯이다(환불 1, 교환 2, 거절 3)', () => {
    expect(ITEMS.flatMap((x, i) => (x.hard ? [i] : []))).toEqual([4, 8, 9, 17, 18, 19])
  })

  it('통과 14, 실패 6이라 통과율은 70%다. 실패 여섯 중 다섯이 어려운 사례이고 나머지 하나는 배송의 쉬운 문항이다', () => {
    expect(passesOf(ITEMS)).toBe(14)
    expect(failsOf(ITEMS)).toBe(6)
    expect(passRate(ITEMS)).toBe(70)
    const fails = ITEMS.filter((x) => !x.pass)
    expect(fails.filter((x) => x.hard)).toHaveLength(5)
    expect(fails.filter((x) => !x.hard).map((x) => x.type)).toEqual(['shipping'])
  })

  it('유형별 통과: 환불 4, 교환 3, 배송 4, 거절 3', () => {
    expect(countsByType(ITEMS)).toEqual({ refund: 4, exchange: 3, shipping: 4, refuse: 3 })
  })

  it('이야기의 문항(운동화 교환 + 양말 환불)은 교환 유형의 어려운 사례이고 실패한다', () => {
    expect(ITEMS[STORY_ITEM]).toMatchObject({ type: 'exchange', hard: true, pass: false })
  })

  it('이름은 겹치지 않는다', () => {
    for (const lang of ['ko', 'en'] as const) expect(new Set(ITEMS.map((x) => x.label[lang])).size).toBe(ITEMS.length)
  })
})

describe('평가 세트: 통과율의 범위', () => {
  it('통과율 70%: 문항 20개면 50~90%, 100개면 61~79%, 400개면 66~74%', () => {
    expect([20, 100, 400].map((n) => spreadOf({ rate: 70, n }))).toEqual([
      { from: 50, to: 90 },
      { from: 61, to: 79 },
      { from: 66, to: 74 },
    ])
  })

  it('범위는 0~100%를 넘지 않는다', () => {
    expect(spreadOf({ rate: 95, n: 10 }).to).toBe(100)
    expect(spreadOf({ rate: 5, n: 10 }).from).toBe(0)
  })
})
