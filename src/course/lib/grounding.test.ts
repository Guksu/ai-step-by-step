import { describe, expect, it } from 'vitest'
import { countResults, shareOf, SETTINGS, settingOf, testResult, type TestQuestion } from './grounding'

// 4강 9단계의 테스트 질문: 답이 있는 곳(쇼핑몰 안내·행사 안내·없음)과 안내와 가까운지(near)만 적으면
// 네 설정의 결과와 세 수가 모두 이 규칙 하나에서 나온다(설계 3절의 표)
const Q: TestQuestion[] = [
  { source: 'shop' },
  { source: 'shop' },
  { source: 'shop' },
  { source: 'shop' },
  { source: 'events' },
  { source: 'events' },
  { source: 'events' },
  { source: null },
  { source: null, near: true },
  { source: null },
]

const results = (setting: (typeof SETTINGS)[number]) => Q.map((q) => testResult({ question: q, setting: settingOf(setting) }))

describe('테스트 질문의 결과: 근거 · 모름 · 지어냄', () => {
  it('네 설정의 순서와 기본값', () => {
    expect(SETTINGS).toEqual(['none', 'shop', 'events', 'rule'])
    expect(settingOf('none')).toEqual({ notes: [], rule: false })
    expect(settingOf('shop')).toEqual({ notes: ['shop'], rule: false })
    expect(settingOf('events')).toEqual({ notes: ['shop', 'events'], rule: false })
    expect(settingOf('rule')).toEqual({ notes: ['shop', 'events'], rule: true })
  })

  it('답이 있는 안내가 들어 있으면 근거 있는 답이다', () => {
    expect(testResult({ question: { source: 'shop' }, setting: settingOf('shop') })).toBe('grounded')
    expect(testResult({ question: { source: 'events' }, setting: settingOf('events') })).toBe('grounded')
  })

  it('안내가 없으면 지어낸다. 우연히 맞는 답도 근거가 없으면 지어낸 답으로 센다', () => {
    expect(testResult({ question: { source: 'shop' }, setting: settingOf('none') })).toBe('made-up')
    expect(testResult({ question: { source: 'events' }, setting: settingOf('shop') })).toBe('made-up')
  })

  it('규칙이 있으면 안내에 없는 질문에 모른다고 한다. 안내와 가까운 질문은 그래도 지어낸다', () => {
    expect(testResult({ question: { source: null }, setting: settingOf('rule') })).toBe('unknown')
    expect(testResult({ question: { source: null, near: true }, setting: settingOf('rule') })).toBe('made-up')
    // 규칙이 없으면 가까운지와 상관없이 지어낸다
    expect(testResult({ question: { source: null }, setting: settingOf('events') })).toBe('made-up')
  })

  it('설계 3절의 표: 0/0/10 · 4/0/6 · 7/0/3 · 7/2/1', () => {
    expect(SETTINGS.map((s) => countResults(results(s)))).toEqual([
      { grounded: 0, unknown: 0, madeUp: 10 },
      { grounded: 4, unknown: 0, madeUp: 6 },
      { grounded: 7, unknown: 0, madeUp: 3 },
      { grounded: 7, unknown: 2, madeUp: 1 },
    ])
    // 어느 질문인지도 표와 같다: 규칙에서 모름은 8·10번, 지어냄은 9번
    const rule = results('rule')
    expect(rule.map((r, i) => (r === 'unknown' ? i + 1 : 0)).filter(Boolean)).toEqual([8, 10])
    expect(rule.map((r, i) => (r === 'made-up' ? i + 1 : 0)).filter(Boolean)).toEqual([9])
  })

  it('세 수의 합은 늘 질문 수다', () => {
    for (const s of SETTINGS) {
      const c = countResults(results(s))
      expect(c.grounded + c.unknown + c.madeUp).toBe(Q.length)
    }
  })
})

describe('shareOf: 그 결과로 가는 후보의 % 합', () => {
  it('지어낸 답으로 가는 후보만 더한다', () => {
    expect(shareOf({ percents: [58, 16, 12, 8, 6], leads: ['made-up', 'made-up', 'made-up', 'made-up', 'unknown'], to: 'made-up' })).toBe(94)
    expect(shareOf({ percents: [61, 17, 14, 5, 3], leads: ['unknown', 'unknown', 'unknown', 'made-up', 'made-up'], to: 'made-up' })).toBe(8)
    expect(shareOf({ percents: [72, 14, 7, 4, 3], leads: ['grounded', 'grounded', 'grounded', 'grounded', 'grounded'], to: 'made-up' })).toBe(0)
  })

  it('후보 수와 결과의 수가 다르면 던진다(데이터를 잘못 적은 것)', () => {
    expect(() => shareOf({ percents: [50, 50], leads: ['made-up'], to: 'made-up' })).toThrow()
  })
})
