import { describe, expect, it } from 'vitest'
import { CAP, capacityLayout, legendEntries, stripTotals } from './strip'
import type { StripEntity, StripSegment } from './types'

const T = (ko: string, en: string) => ({ ko, en })

const seg = (id: string, size: StripSegment['size'], over: Partial<StripSegment> = {}): StripSegment => ({
  id,
  label: T(id, id),
  size,
  role: 'data',
  ...over,
})

const strip = (segments: StripSegment[], over: Partial<StripEntity> = {}): StripEntity => ({
  kind: 'strip',
  segments,
  capacity: 4000,
  at: { wide: [0, 0], tall: [0, 0] },
  legendAt: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

// 2강의 숫자(docs/lessons/02-tokens-and-memory.md 3절)
const notes = seg('notes', { ko: 820, en: 818 }, { role: 'system' })
const first = seg('first', 64, { mark: T('사이즈 270', 'Size 270 mm') })
const later = seg('later', 2607)
const question = (n: StripSegment['size']) => seg('question', n, { role: 'user' })
const reserved = seg('reserved', 500, { role: 'model', reserved: true })

const L = 340

describe('stripTotals — 띠의 수', () => {
  it('쓴 양 = 밀려나지 않은 구간의 합(답 자리 포함), 남은 자리 = 창 − 쓴 양', () => {
    const t = stripTotals({ entity: strip([notes, seg('past', 371), question({ ko: 9, en: 11 }), reserved]), lang: 'ko' })
    expect(t).toEqual({ used: 1700, capacity: 4000, room: 2300, over: 0, dropped: 0 })
    expect(stripTotals({ entity: strip([notes, seg('past', 371), question({ ko: 9, en: 11 }), reserved]), lang: 'en' }).used).toBe(1700)
  })
  it('창보다 많으면 넘침이 생기고 남은 자리는 0', () => {
    const t = stripTotals({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko' })
    expect(t).toMatchObject({ used: 4003, room: 0, over: 3, dropped: 0 })
  })
  it('밀려난 구간은 쓴 양에 들지 않고 밀려난 양에 든다', () => {
    const t = stripTotals({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko' })
    expect(t).toMatchObject({ used: 3939, room: 61, over: 0, dropped: 64 })
  })
  it('창이 없으면 남은 자리·넘침이 없다', () => {
    const t = stripTotals({ entity: strip([notes], { capacity: undefined }), lang: 'ko' })
    expect(t).toEqual({ used: 820, room: 0, over: 0, dropped: 0 })
  })
})

describe('capacityLayout — 창이 있는 띠의 기하', () => {
  const width = (p: { x0: number; x1: number }) => p.x1 - p.x0

  it('띠 전체 길이가 창이다: 구간 + 남은 자리 = 띠 길이', () => {
    const g = capacityLayout({ entity: strip([notes, seg('past', 371), question(9)]), lang: 'ko', length: L })
    expect(g.parts.map((p) => p.id)).toEqual(['notes', 'past', 'question'])
    expect(g.room).toBeDefined()
    expect(g.room!.x0).toBeCloseTo(g.parts[2].x1)
    expect(g.room!.x1).toBeCloseTo(L)
    expect(g.room!.size).toBe(2800)
    expect(g.over).toBeUndefined()
    expect(g.contentEnd).toBeCloseTo(g.parts[2].x1)
  })

  it('큰 것끼리는 창 기준 비율이다(남은 자리도 큰 것으로 셈한다)', () => {
    const g = capacityLayout({ entity: strip([notes, seg('past', 371), question(9)]), lang: 'ko', length: L })
    expect(width(g.parts[0]) / width(g.room!)).toBeCloseTo(820 / 2800, 2)
  })

  it('작은 구간은 최소 길이를 받고, 수가 늘면 함께 자란다', () => {
    const w = (n: number) => width(capacityLayout({ entity: strip([notes, seg('q', n)]), lang: 'ko', length: L }).parts[1])
    expect(w(9)).toBeGreaterThanOrEqual(CAP.min)
    expect(w(64)).toBeGreaterThan(w(9))
  })

  it('딱 차면 남은 자리가 없다', () => {
    const g = capacityLayout({ entity: strip([notes, first, later, question({ ko: 9, en: 11 }), reserved]), lang: 'en', length: L })
    expect(g.room).toBeUndefined()
    expect(g.over).toBeUndefined()
    expect(g.parts[g.parts.length - 1].x1).toBeCloseTo(L)
  })

  it('넘치면 띠 끝 너머로 넘친 조각이 삐져나온다(작은 수도 보이게 최소 길이)', () => {
    const g = capacityLayout({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko', length: L })
    expect(g.room).toBeUndefined()
    expect(g.over).toBeDefined()
    expect(g.over!.size).toBe(3)
    expect(g.over!.x0).toBeCloseTo(L)
    expect(width(g.over!)).toBeGreaterThanOrEqual(CAP.over)
    expect(g.parts[g.parts.length - 1].x1).toBeCloseTo(L)
  })

  it('밀려난 구간은 띠에서 빠져 시작점 앞(−x)에 놓이고, 떠난 자리(home)를 안다', () => {
    const g = capacityLayout({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko', length: L })
    expect(g.parts.map((p) => p.id)).toEqual(['notes', 'later', 'question', 'reserved'])
    expect(g.dropped.map((p) => p.id)).toEqual(['first'])
    const d = g.dropped[0]
    expect(d.x1).toBeCloseTo(-CAP.dropGap)
    expect(d.x0).toBeLessThan(d.x1)
    // 떠난 자리는 안내 구간의 끝(가장 오래된 대화는 안내 바로 뒤에 있었다)
    expect(d.home).toBeCloseTo(g.parts[0].x1)
    expect(d.mark).toBe('사이즈 270')
    expect(g.room!.size).toBe(61)
  })

  it('밀려난 구간의 길이는 띠 안에 있을 때와 같다(빠져나오는 움직임이 옮기기만 하게)', () => {
    const inStrip = capacityLayout({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko', length: L })
    const out = capacityLayout({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko', length: L })
    const a = inStrip.parts.find((p) => p.id === 'first')!
    expect(width(out.dropped[0])).toBeCloseTo(width(a), 0)
  })

  it('밀려난 것이 많아도 띠 앞 자리는 띠 길이의 일부까지만 쓴다(수는 범례가 말한다)', () => {
    const g = capacityLayout({
      entity: strip([notes, { ...first, dropped: true }, seg('gone', 1968, { dropped: true }), seg('kept', 639), question(12), reserved], { capacity: 2000 }),
      lang: 'ko',
      length: L,
    })
    expect(g.dropped.map((p) => p.id)).toEqual(['first', 'gone'])
    expect(g.dropped[1].x1).toBeCloseTo(-CAP.dropGap)
    expect(g.dropped[0].x1).toBeCloseTo(g.dropped[1].x0)
    expect(-g.dropped[0].x0).toBeLessThanOrEqual(CAP.dropGap + L * CAP.dropMax + 0.01)
    expect(g.dropped[1].home).toBeCloseTo(g.dropped[0].home + width(g.dropped[0]))
  })

  it('답 자리 구간은 reserved를 그대로 가진다', () => {
    const g = capacityLayout({ entity: strip([notes, reserved]), lang: 'ko', length: L })
    expect(g.parts[1].reserved).toBe(true)
  })

  it('창을 아직 보이지 않으면(hideRoom) 남은 자리를 그리지 않되 구간 길이는 같다', () => {
    const shown = capacityLayout({ entity: strip([notes, seg('past', 371), question(9)]), lang: 'ko', length: L })
    const hidden = capacityLayout({ entity: strip([notes, seg('past', 371), question(9)], { hideRoom: true }), lang: 'ko', length: L })
    expect(hidden.room).toBeUndefined()
    expect(hidden.parts).toEqual(shown.parts)
  })

  it('창 크기를 바꿔도 띠 길이는 같고 비율만 바뀐다', () => {
    const end = (capacity: number) => capacityLayout({ entity: strip([notes, first, later, question(12), reserved], { capacity }), lang: 'ko', length: L }).contentEnd
    expect(end(16000)).toBeLessThan(end(8000))
    expect(end(8000)).toBeLessThan(L)
    expect(end(16000)).toBeGreaterThan(0)
  })
})

describe('legendEntries — 범례 칸', () => {
  const labels = (e: StripEntity, lang: 'ko' | 'en' = 'ko') => legendEntries({ entity: e, lang }).map((x) => `${x.label} ${x.value} ${x.swatch}`)

  it('창이 없는 띠는 구간만(1강과 같다)', () => {
    expect(labels(strip([notes, seg('past', 371)], { capacity: undefined }))).toEqual(['notes 820 role', 'past 371 role'])
  })
  it('창이 있으면 남은 자리, 답 자리는 빗금 칸', () => {
    expect(labels(strip([notes, seg('past', 371), question(9), reserved]))).toEqual([
      'notes 820 role',
      'past 371 role',
      'question 9 role',
      'reserved 500 reserved',
      '남은 자리 2,300 room',
    ])
  })
  it('딱 차면 남은 자리 0, 넘치면 넘침 N, 밀려나면 밀려남 N(합)', () => {
    expect(labels(strip([notes, first, later, question(9), reserved]))).toContain('남은 자리 0 room')
    expect(labels(strip([notes, first, later, question(12), reserved]))).toContain('넘침 3 over')
    const dropped = labels(strip([notes, { ...first, dropped: true }, { ...later, size: 1200, dropped: true }, question(12), reserved]), 'en')
    expect(dropped).toContain('Dropped 1,264 dropped')
    expect(dropped.some((x) => x.startsWith('first'))).toBe(false)
  })
  it('창을 아직 보이지 않으면 남은 자리 칸이 없다', () => {
    expect(labels(strip([notes], { hideRoom: true })).some((x) => x.includes('room'))).toBe(false)
  })
})
