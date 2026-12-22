// 33강의 셈. 표는 docs/lessons/33-choosing-models.md 3절. 29강의 고친 뒤 결과 · 32강의 한 달 비용과 이어지는지도 본다
import { describe, expect, it } from 'vitest'
import { BIG_COST, BIG_RESULTS, bigShare, brokeAgainstBig, CHATS, costOf, EXACT_BIG_COST, FAILS_ONLY_SMALL, monthOf, resultsOf, ROUTER_COST, saving, SCORES, SMALL_COST, SMALL_RESULTS, THRESHOLDS, VOLUMES } from './choosing'
import { ITEMS, RECORD_COUNT } from './evals'
import { MODELS } from './layers'
import { MONTH, rateOf, RESULTS } from './regressions'

describe('모델 고르기 — 셈', () => {
  it('큰 모델은 29강의 고친 뒤 결과(85%), 작은 모델은 다섯을 더 틀려 60%', () => {
    expect(BIG_RESULTS).toEqual(RESULTS.fixed)
    expect([rateOf(BIG_RESULTS), rateOf(SMALL_RESULTS)]).toEqual([85, 60])
    expect(FAILS_ONLY_SMALL).toEqual([10, 13, 18, 19, 20])
    expect(brokeAgainstBig(SMALL_RESULTS)).toEqual(FAILS_ONLY_SMALL)
  })

  it('한 달 비용: 32강의 읽기 819 + 쓰기 75 = 894를 900으로 두고, 작은 모델은 5분의 1', () => {
    expect(EXACT_BIG_COST).toBe(894)
    expect([BIG_COST, SMALL_COST, ROUTER_COST]).toEqual([900, 180, 12])
  })

  it('대화 1,000개의 어려움: 쉬운 것(1 · 2점)이 700개', () => {
    expect(CHATS).toEqual([400, 300, 150, 100, 50])
    expect(CHATS.reduce((a, b) => a + b, 0)).toBe(RECORD_COUNT)
    expect(SCORES).toHaveLength(ITEMS.length)
  })

  it('가르는 기준마다 큰 모델 몫 · 비용 · 통과율', () => {
    expect(THRESHOLDS.map((from) => [bigShare({ from }), monthOf({ from }).cost, rateOf(resultsOf({ from }))])).toEqual([
      [60, 624, 85],
      [30, 408, 80],
      [15, 300, 75],
      [5, 228, 70],
    ])
    expect(brokeAgainstBig(resultsOf({ from: 3 }))).toEqual([13])
  })

  it('주문을 바꿔 달라는 부탁을 늘 큰 모델로: 5%가 옮겨 가 35%, 444달러, 85%', () => {
    expect(MONTH.find((m) => m.items.includes(13))!.chats).toBe(50)
    expect(monthOf({ from: 3, rule: true })).toEqual({ share: 35, big: 315, small: 117, router: 12, cost: 444 })
    expect(resultsOf({ from: 3, rule: true })).toEqual(BIG_RESULTS)
  })

  it('비용은 셋의 합이고 모두 정수', () => {
    for (const from of THRESHOLDS) {
      const m = monthOf({ from })
      expect(m.big + m.small + m.router).toBe(m.cost)
      for (const v of Object.values(m)) expect(Number.isInteger(v)).toBe(true)
    }
    expect(costOf(30)).toEqual({ big: 270, small: 126 })
  })

  it('하루 질문 수마다 한 달에 아끼는 비용(반올림)', () => {
    expect(VOLUMES.map(saving)).toEqual([9, 182, 456])
  })

  it('작은 모델은 세 배 빨리 쓴다(7강의 값)', () => {
    expect(MODELS.small.speed / MODELS.big.speed).toBe(3)
  })
})
