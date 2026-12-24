// 29강 회귀와 실패 분석의 계산(설계 docs/lessons/29-regressions.md 3절)
import { describe, expect, it } from 'vitest'
import { failsOf, ITEMS } from './evals'
import { ASK_AGAIN, CAUSES, CHANGED, compare, failedOf, flipChance, MONTH, monthSum, NET, rateOf, RERUNS, RESULTS, RUNS, WOBBLY } from './regressions'

describe('회귀와 실패 분석: 계산', () => {
  it('처음 결과는 평가 세트 레슨의 결과와 같다. 통과율은 70 → 80 → 85%', () => {
    expect(RESULTS.first).toEqual(ITEMS.map((x) => x.pass))
    expect(RUNS.map((r) => rateOf(RESULTS[r]))).toEqual([70, 80, 85])
    expect(RUNS.map((r) => failedOf(RESULTS[r]))).toEqual([[5, 9, 10, 14, 19, 20], [9, 12, 13, 14], [5, 9, 14]])
  })

  it('문항별로 처음과 비교한다: 새로 통과 4, 새로 실패 2 → 새로 통과 3, 새로 실패 0', () => {
    expect(compare({ before: RESULTS.first, after: RESULTS.added })).toEqual({ gained: [5, 10, 19, 20], broke: [12, 13] })
    expect(compare({ before: RESULTS.first, after: RESULTS.fixed })).toEqual({ gained: [10, 19, 20], broke: [] })
    expect(compare({ before: RESULTS.first, after: RESULTS.first })).toEqual({ gained: [], broke: [] })
  })

  it('이유 넷을 합치면 처음의 실패 여섯이고, 가장 큰 묶음이 맨 앞에 온다', () => {
    expect(CAUSES.flatMap((c) => c.items).sort((a, b) => a - b)).toEqual(failedOf(RESULTS.first))
    expect(CAUSES.map((c) => c.items.length)).toEqual([3, 1, 1, 1])
    expect(CAUSES.reduce((n, c) => n + c.items.length, 0)).toBe(failsOf(ITEMS))
  })

  it('다시 묻기: 바뀐 여섯을 다섯 번씩 묻는다. 전과 후의 통과 횟수가 같은 5번만 결과가 들쭉날쭉한 문항이다', () => {
    expect(Object.keys(RERUNS).map(Number)).toEqual(CHANGED.added)
    for (const r of Object.values(RERUNS)) expect([r.before.length, r.after.length]).toEqual([ASK_AGAIN, ASK_AGAIN])
    const passes = (n: number) => [RERUNS[n].before, RERUNS[n].after].map((x) => x.filter(Boolean).length)
    expect(passes(5)).toEqual([2, 2])
    for (const n of [12, 13]) expect(passes(n)).toEqual([5, 0])
    for (const n of [10, 19, 20]) expect(passes(n)).toEqual([0, 5])
    expect(WOBBLY).toEqual([5])
  })

  it('결과가 들쭉날쭉한 문항을 빼면 새로 통과 3, 새로 실패 2 → 새로 통과 3, 새로 실패 0', () => {
    expect(NET.added).toEqual({ gained: [10, 19, 20], broke: [12, 13] })
    expect(NET.fixed).toEqual({ gained: [10, 19, 20], broke: [] })
  })

  it('대화 1,000개: 나빠지는 대화 200, 좋아지는 대화 30. 종류마다 문항이 한 방향으로만 바뀌었다', () => {
    expect(MONTH.map((m) => [m.chats, m.better])).toEqual([[150, false], [50, false], [20, true], [10, true]])
    expect([monthSum(false), monthSum(true)]).toEqual([200, 30])
    for (const m of MONTH) for (const n of m.items) expect((m.better ? NET.added.gained : NET.added.broke).includes(n), m.label.ko).toBe(true)
  })

  it('통과할 확률이 40%인 문항을 두 번 돌리면 결과가 달라질 확률이 48%다', () => {
    expect(flipChance(RERUNS[5].before.filter(Boolean).length / ASK_AGAIN)).toBe(48)
  })
})
