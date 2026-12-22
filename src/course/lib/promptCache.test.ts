// 32강의 셈. 표는 docs/lessons/32-prompt-cache.md 3절. 1강의 읽는 시간 · 30강의 요청 수와 이어지는지도 본다
import { describe, expect, it } from 'vitest'
import { monthOf, QUESTIONS } from './napkin'
import { cachedBefore, costOf, FRONT, firstAfter, MONTH_REQUESTS, NOW_TOKENS, REST, SIZES, TIMES, TOTAL } from './promptCache'

describe('프롬프트 캐시 — 셈', () => {
  it('요청 하나는 9,000토큰: 앞부분 8,000 + 뒷부분 1,000. 한 달 요청은 30강의 225,000개', () => {
    expect([SIZES.tools, SIZES.notes, SIZES.past, SIZES.question]).toEqual([2000, 6000, 980, 20])
    expect([FRONT, REST, TOTAL]).toEqual([8000, 1000, 9000])
    expect(MONTH_REQUESTS).toBe(monthOf({ questions: QUESTIONS }).requests)
    expect(MONTH_REQUESTS).toBe(225_000)
  })

  it('첫 글자까지: 새로 읽는 양에 비례한다. 1강의 1,200토큰 0.4초 · 9,000토큰 1.1초와 같다', () => {
    expect([1200, 9000, 1000, 1020, 7020, 9020].map(firstAfter)).toEqual([0.4, 1.1, 0.4, 0.4, 0.9, 1.1])
  })

  it('한 달 읽는 비용: 캐시 없이 4,050달러(3,600 + 450), 캐시로 810달러(360 + 450)', () => {
    expect(costOf({ front: FRONT, rest: REST, how: 'none' })).toEqual({ front: 3600, rest: 450, total: 4050 })
    expect(costOf({ front: FRONT, rest: REST, how: 'hit' })).toEqual({ front: 360, rest: 450, total: 810 })
  })

  it('맨 앞에 시각(20토큰)을 적으면 요청마다 새로 저장해 4,961달러, 뒤로 옮기면 819달러', () => {
    expect(NOW_TOKENS).toBe(20)
    expect(costOf({ front: FRONT + NOW_TOKENS, rest: REST, how: 'store' })).toEqual({ front: 4511, rest: 450, total: 4961 })
    expect(costOf({ front: FRONT + NOW_TOKENS, rest: REST, how: 'none' }).total).toBe(4059)
    expect(costOf({ front: FRONT, rest: REST + NOW_TOKENS, how: 'hit' })).toEqual({ front: 360, rest: 459, total: 819 })
  })

  it('바뀐 구간의 앞까지만 캐시에서 읽는다', () => {
    expect((['question', 'notes', 'tools'] as const).map(cachedBefore)).toEqual([8000, 2000, 0])
  })

  it('앞부분을 두 번 읽는 비용: 캐시 없이 2배, 꺼내 쓰면 1.35배, 사라지면 2.5배', () => {
    expect(TIMES).toEqual({ none: 2, reused: 1.35, expired: 2.5 })
  })
})
