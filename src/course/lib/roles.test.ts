import { describe, expect, it } from 'vitest'
import { conversationTokens, INPUT, inputTokens, partTokens, ruleCount, RULES_KEPT, setupTokens, TAG_COUNT, TOKENS } from './roles'

const sums = (input: 'before' | 'after') => INPUT[input].map((part) => partTokens({ part }))

describe('9강의 수: 설계 3절의 표', () => {
  it('앞(1~6단계): 설정 803 · 고객 1 43 · 챗봇 1 27 · 고객 2 59 · 빈 챗봇 부분 3 = 935', () => {
    expect(sums('before')).toEqual([803, 43, 27, 59, 3])
    expect(inputTokens({ input: 'before' })).toBe(935)
  })
  it('뒤(7단계부터): 833 · 13 · 27 · 29 · 3 = 905. 두 번 붙던 규칙이 한 번이 되어 30이 준다', () => {
    expect(sums('after')).toEqual([833, 13, 27, 29, 3])
    expect(inputTokens({ input: 'after' })).toBe(905)
    expect(inputTokens({ input: 'before' }) - inputTokens({ input: 'after' })).toBe(TOKENS.rule)
    expect([ruleCount('before'), ruleCount('after')]).toEqual([2, 1])
  })
  it('칩: 설정 803 → 833, 대화 132 → 72', () => {
    expect([setupTokens('before'), conversationTokens('before')]).toEqual([803, 132])
    expect([setupTokens('after'), conversationTokens('after')]).toEqual([833, 72])
  })
  it('이름표는 부분마다 3토큰이고 부분은 다섯이다. 이름표를 빼고 센 앞 띠(1·2단계)는 920', () => {
    expect([TOKENS.tag, TAG_COUNT]).toEqual([3, 5])
    expect(inputTokens({ input: 'before', tags: false })).toBe(920)
    expect(inputTokens({ input: 'before' }) - inputTokens({ input: 'before', tags: false })).toBe(TOKENS.tag * TAG_COUNT)
  })
  it('규칙 준수 12 / 20 → 19 / 20', () => {
    expect(RULES_KEPT).toEqual({ before: 12, after: 19, of: 20 })
  })
})
