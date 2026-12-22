// 28강 채점 방법의 셈(설계 docs/lessons/28-grading.md 3절)
import { describe, expect, it } from 'vitest'
import { ITEMS } from './evals'
import { agreementOf, ALL_PASS, COST, differsOf, DIFFERS, foundOf, GRADES, METHODS, passCount, PERSON_HOURS, READ_COUNT, SAMPLE_ITEMS, SECONDS, SPLIT_ITEMS, UNEVEN_ITEMS } from './grading'

const by = <V,>(f: (g: boolean[]) => V) => METHODS.map((m) => f(GRADES[m]))

describe('채점 방법 — 셈', () => {
  it('운영자의 채점은 평가 세트 레슨의 결과 그대로', () => {
    expect(GRADES.person).toEqual(ITEMS.map((x) => x.pass))
  })

  it('통과로 매긴 수 · 일치율 · 찾은 실패(규칙 · 모델 · 사람 · 섞기)', () => {
    expect(by(passCount)).toEqual([11, 17, 14, 15])
    expect(by(agreementOf)).toEqual([75, 85, 100, 95])
    expect(by(foundOf)).toEqual([5, 3, 6, 5])
  })

  it('모두 통과로만 매겨도 일치율 70%, 찾은 실패 0', () => {
    expect([agreementOf(ALL_PASS), foundOf(ALL_PASS)]).toEqual([70, 0])
  })

  it('갈린 문항: 규칙과 모델은 여섯, 셋을 함께 보면 일곱(10번은 둘이 똑같이 틀림)', () => {
    expect(SPLIT_ITEMS).toEqual([3, 5, 8, 12, 17, 19])
    expect(UNEVEN_ITEMS).toEqual([3, 5, 8, 10, 12, 17, 19])
    expect(differsOf(GRADES.rule)).toEqual(DIFFERS.rule)
    expect(differsOf(GRADES.model)).toEqual(DIFFERS.model)
    expect(differsOf(GRADES.mix)).toEqual([10])
  })

  it('표본 셋은 규칙과 모델이 같게 매긴 답이고 10번이 없다. 운영자가 읽는 답은 9개', () => {
    expect(SAMPLE_ITEMS).toHaveLength(3)
    for (const n of SAMPLE_ITEMS) expect(UNEVEN_ITEMS).not.toContain(n)
    expect(READ_COUNT).toBe(9)
  })

  it('20개에 걸린 시간 · 답 1,000개의 비용(정수 견본 달러)', () => {
    expect(METHODS.map((m) => SECONDS[m])).toEqual([1, 60, 1200, 600])
    expect(METHODS.map((m) => COST[m])).toEqual([0, 5, 300, 140])
    expect(PERSON_HOURS).toBe(17)
  })
})
