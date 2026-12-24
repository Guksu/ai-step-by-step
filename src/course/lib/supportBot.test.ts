// 38강의 계산. 표는 docs/lessons/38-support-bot.md 3절
import { describe, expect, it } from 'vitest'
import { LIMIT, weekOf } from './guardrails'
import { ALL_STAFF, ASKED, DOT, dotsOf, KINDS, MODEL_COST, runWeek, RULES, SIGNALS, STUCK, SURE, TARGET, type Week, WEEKLY } from './supportBot'
import { WEEK } from './tools'
import { WEEK_CALLS } from './trust'

const row = (w: Week) => [w.handed, w.back, w.solvedShare, w.handedShare, w.cost]

describe('고객 응대 챗봇 설계: 계산', () => {
  it('한 주의 문의는 15강과 18강의 200개이고, 주문을 묻는 80개도 15강 그대로다', () => {
    expect(WEEKLY).toHaveLength(WEEK_CALLS.asked)
    expect(KINDS).toEqual({ notes: 100, order: WEEK.orders, person: 20 })
  })

  it('넘기는 신호 네 가지의 합은 40개. 환불 한도를 넘은 수는 36강의 한 주(하루 합 60달러)에서 온다', () => {
    expect(SIGNALS).toEqual({ asked: ASKED, limit: 9, noNotes: 10, twice: 10 })
    expect(SIGNALS.limit).toBe(weekOf({ mine: true, limit: LIMIT, daily: true }).check)
    expect(Object.values(SIGNALS).reduce((a, b) => a + b)).toBe(40)
    expect(STUCK).toBe(SIGNALS.noNotes + SIGNALS.twice)
    expect(SURE).toBeLessThan(STUCK)
  })

  it('챗봇이 없을 때: 상담원이 200개를 하나에 12분, 10달러씩 받아 모두 40시간, 2,000달러', () => {
    expect([ALL_STAFF.hours, ALL_STAFF.cost, ALL_STAFF.money]).toEqual([40, 10, 2000])
  })

  it('구성 요소를 붙일 때마다: 검색 → 도구 → 신호 → 인계 메모 → 다시 온 것까지', () => {
    const base = { rule: 'asked', note: false, back: false } as const
    expect(row(runWeek({ ...base, parts: ['notes'] }))).toEqual([100, 0, 50, 50, 5])
    expect(row(runWeek({ ...base, parts: ['notes', 'order'] }))).toEqual([20, 0, 90, 10, 1])
    expect(row(runWeek({ rule: 'signals', note: false, back: false }))).toEqual([40, 0, 80, 20, 3])
    expect(row(runWeek({ rule: 'signals', note: true, back: false }))).toEqual([40, 0, 80, 20, 2])
    expect(row(runWeek({ rule: 'signals', note: true, back: true }))).toEqual([40, 10, 75, 20, 3])
  })

  it('넘기는 기준 세 가지: 덜 넘겨도 더 넘겨도 비용이 오른다', () => {
    const weeks = RULES.map((rule) => runWeek({ rule }))
    expect(weeks.map(row)).toEqual([[20, 30, 75, 10, 4], [40, 10, 75, 20, 3], [80, 10, 55, 40, 5]])
    expect(weeks.map((w) => w.hours)).toEqual([16, 12, 20])
    expect(weeks.map((w) => w.money)).toEqual([800, 600, 1000])
  })

  it('요구 사항: 연결 비율과 비용은 지키고 해결률은 지키지 못한다', () => {
    const w = runWeek({ rule: 'signals' })
    expect(w.handedShare).toBeLessThanOrEqual(TARGET.handed)
    expect(w.cost).toBeLessThanOrEqual(TARGET.cost)
    expect(w.solvedShare).toBeLessThan(TARGET.solved)
  })

  it('문의는 빠짐없이 나뉜다: 챗봇에서 끝난 것(안내, 도구) + 상담원에게 넘긴 것 = 200, 점 하나는 10개', () => {
    for (const rule of RULES) {
      const w = runWeek({ rule })
      expect(w.ended.notes + w.ended.order + w.handed).toBe(WEEKLY.length)
      const d = dotsOf(w)
      expect(d.notes + d.order + d.staff).toBe(WEEKLY.length / DOT)
      for (const n of Object.values(d)) expect(Number.isInteger(n)).toBe(true)
    }
  })

  it('모델 비용은 30강의 요금으로 200개에 1달러가 안 된다', () => {
    expect(MODEL_COST).toBeGreaterThan(0.5)
    expect(MODEL_COST).toBeLessThan(1)
  })
})
