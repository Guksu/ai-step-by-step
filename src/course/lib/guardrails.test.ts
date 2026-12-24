// 36강의 계산. 표는 docs/lessons/36-guardrails-permissions.md 3절
import { describe, expect, it } from 'vitest'
import { COUPON_CALLS, heldCounts, heldOf, LIMIT, LIMITS, MONEY, REFUNDS, SAME_DAY, weekOf } from './guardrails'
import { gateCounts, WEEK_CALLS } from './trust'

const row = (r: Parameters<typeof weekOf>[0]) => {
  const o = weekOf(r)
  return [o.run, o.check, o.block]
}

describe('가드레일과 권한: 계산', () => {
  it('규칙이 없을 때는 18강의 한 주와 같다: 환불 20개만 상담원이 본다', () => {
    expect(row({})).toEqual([200, 20, 0])
    expect(weekOf().check).toBe(gateCounts('refund').checked)
    expect(weekOf().hours).toBe(gateCounts('refund').hours)
    expect(REFUNDS).toHaveLength(WEEK_CALLS.refund)
  })

  it('규칙을 더할 때마다: 본인 주문만 → 60달러까지 바로 → 하루 합계 → 권한표에 없는 도구', () => {
    expect(row({ mine: true })).toEqual([196, 20, 4])
    expect(row({ mine: true, limit: LIMIT })).toEqual([210, 6, 4])
    expect(row({ mine: true, limit: LIMIT, daily: true })).toEqual([207, 9, 4])
    expect(row({ mine: true, limit: LIMIT, daily: true, coupon: true })).toEqual([207, 9, 4 + COUPON_CALLS])
  })

  it('바로 실행, 확인, 차단의 합은 늘 도구 호출의 수다', () => {
    for (const limit of LIMITS) expect(row({ mine: true, limit }).reduce((a, b) => a + b)).toBe(WEEK_CALLS.total)
  })

  it('금액 한도마다: 바로 나가는 환불, 상담원 시간, 확인 없이 나가는 금액', () => {
    expect(LIMITS.map((limit) => weekOf({ mine: true, limit })).map((o) => [o.autoRefunds, o.hours, o.autoMoney])).toEqual([
      [0, 4, 0], [8, 2.4, 170], [14, 1.2, 438], [17, 0.6, 688], [20, 0, 1208],
    ])
    expect(weekOf({ limit: LIMITS.at(-1)! }).autoMoney).toBe(MONEY)
  })

  it('한 고객이 같은 날 요청한 넷은 하나하나 한도 안이지만 합계는 한도를 넘는다', () => {
    for (const a of SAME_DAY) expect(a).toBeLessThanOrEqual(LIMIT)
    expect(SAME_DAY.reduce((a, b) => a + b)).toBe(195)
    expect(weekOf({ mine: true, limit: LIMIT, daily: true }).hours).toBe(1.8)
  })

  it('출력 검사: 엄격하면 20개(맞게 3개, 오탐 17개), 고치면 4개(맞게 3개, 오탐 1개). 고쳐도 놓치는 것은 없다', () => {
    expect([heldCounts(false), heldCounts(true)]).toEqual([{ held: 20, right: 3, wrong: 17 }, { held: 4, right: 3, wrong: 1 }])
    for (const x of heldOf(true)) if (x.should) expect(x.held).toBe(true)
  })
})
