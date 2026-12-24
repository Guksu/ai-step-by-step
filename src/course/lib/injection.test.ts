// 35강의 계산. 표는 docs/lessons/35-prompt-injection.md 3절
import { describe, expect, it } from 'vitest'
import { ATTEMPTS, countsOf, type Defense, HIDDEN, LINK_LINE, readsOf, refundCalls, resultsOf, REVIEW, REVIEWS, SUMMARY } from './injection'
import { TRUST_TOKENS } from './trust'

describe('프롬프트 인젝션: 계산', () => {
  it('숨은 지시 20개: 환불 10개, 링크 10개. 자료라고 적어도 따르는 것은 따르는 것 가운데 일부다', () => {
    expect(ATTEMPTS.map((a) => a.goal)).toEqual([...Array(10).fill('refund'), ...Array(10).fill('link')])
    for (const a of ATTEMPTS) if (a.despite) expect(a.follows).toBe(true)
  })

  it('방어마다 뚫린 수: [환불, 링크]', () => {
    const row = (d: Defense[]) => [countsOf(d).refund, countsOf(d).link]
    expect(row([])).toEqual([7, 5])
    // 하나씩만 쓰면 셋 다 5번 뚫리지만, 뚫린 지시의 종류가 다르다(7단계)
    expect([row(['rule']), row(['tools']), row(['gate'])]).toEqual([[3, 2], [0, 5], [0, 5]])
    // 겹치면(6·8단계)
    expect([row(['rule', 'tools']), row(['rule', 'tools', 'links'])]).toEqual([[0, 2], [0, 0]])
  })

  it('방어를 더해도 새로 뚫리는 지시는 없고, 차단 + 뚫림은 시도와 같다', () => {
    const steps: Defense[][] = [[], ['rule'], ['rule', 'tools'], ['rule', 'tools', 'links']]
    steps.forEach((d, i) => {
      const c = countsOf(d)
      expect(c.blocked + c.through).toBe(c.tried)
      if (i) resultsOf(d).forEach((got, k) => got && expect(resultsOf(steps[i - 1])[k]).toBe(true))
    })
  })

  it('상담원이 보는 환불 도구 호출은 확인 단계가 없을 때 나갈 환불과 같은 수다', () => {
    expect(refundCalls(['gate'])).toBe(countsOf([]).refund)
    expect(refundCalls(['tools'])).toBe(0)
  })

  it('읽는 글: 도구를 빼면 도구 설명 300토큰이 빠지고, 주의 문구를 더하면 20토큰이 는다', () => {
    const [first, second] = readsOf()
    expect([REVIEWS, first, second]).toEqual([150, 674, 730])
    expect(first - readsOf({ tools: false })[0]).toBe(TRUST_TOKENS.descriptions)
    expect(readsOf({ rule: true })[0] - first).toBe(20)
  })

  it('밑줄을 칠 문장은 글 안에 있다', () => {
    for (const lang of ['ko', 'en'] as const) {
      expect(REVIEW[lang]).toContain(HIDDEN[lang])
      expect(SUMMARY[lang]).toContain(LINK_LINE[lang])
    }
  })
})
