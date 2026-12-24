import { describe, expect, it } from 'vitest'
import type { PerLang, StripSegment } from '../../engine/types'
import { dropOldest, windowSegments } from './window'

const S = (id: string) => (size: PerLang<number>): StripSegment => ({ id, label: { ko: id, en: id }, size, role: 'data' })

describe('dropOldest: 창에 맞을 때까지 가장 오래된 턴부터 통째로 뺀다', () => {
  it('넘친 만큼이 아니라 턴 단위로 뺀다', () => {
    expect(dropOldest({ window: 100, fixed: 50, turns: [30, 20, 10] })).toEqual({ count: 1, dropped: 30 })
    expect(dropOldest({ window: 1000, fixed: 50, turns: [30, 20, 10] })).toEqual({ count: 0, dropped: 0 })
    expect(dropOldest({ window: 55, fixed: 50, turns: [30, 20, 10] })).toEqual({ count: 3, dropped: 60 })
  })
})

describe('windowSegments: 덜어 낸 대화를 구간 두세 개로 묶는다', () => {
  const make = (window: number, turns: PerLang<number[]>, fixed: PerLang<number> = 50) =>
    windowSegments({ window, fixed, turns, head: ({ size, dropped }) => ({ ...S('head')(size), ...(dropped ? { dropped: true as const } : {}) }), gone: (n) => ({ ...S('gone')(n), dropped: true }), rest: S('rest') })

  it('빼지 않으면 앞부분 + 나머지', () => {
    expect(make(1000, [30, 20, 10]).map((s) => [s.id, s.size, !!s.dropped])).toEqual([
      ['head', 30, false],
      ['rest', 30, false],
    ])
  })
  it('앞부분만 빠지면 gone 없이 head만 밀려난다', () => {
    expect(make(100, [30, 20, 10]).map((s) => [s.id, s.size, !!s.dropped])).toEqual([
      ['head', 30, true],
      ['rest', 30, false],
    ])
  })
  it('더 빠지면 그 뒤에서 빠진 것이 gone 하나로 묶인다', () => {
    expect(make(65, [30, 20, 10]).map((s) => [s.id, s.size, !!s.dropped])).toEqual([
      ['head', 30, true],
      ['gone', 20, true],
      ['rest', 10, false],
    ])
  })
  it('언어마다 크기가 다르면 { ko, en }으로, 빼는 수가 다르면 던진다', () => {
    const segs = make(65, { ko: [30, 20, 10], en: [30, 20, 12] }, { ko: 50, en: 48 })
    expect(segs.map((s) => s.size)).toEqual([30, 20, { ko: 10, en: 12 }])
    expect(() => make(62, { ko: [30, 20, 10], en: [30, 20, 13] })).toThrow()
  })
})
