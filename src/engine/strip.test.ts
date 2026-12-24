import { describe, expect, it } from 'vitest'
import { allocate, anchoredLength, CAP, capacityLayout, DENSE, legendEntries, minLength, segOverlay, stripTotals, TAGGED, taggedLayout } from './strip'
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
const first = seg('first', 64, { mark: T('사이즈 270', 'Size 270'), tone: 'light' })
const later = seg('later', 2616)
const question = (n: StripSegment['size']) => seg('question', n, { role: 'user' })
const reserved = seg('reserved', 500, { role: 'model', reserved: true })

const L = 340

describe('stripTotals: 띠의 수', () => {
  it('쓴 양 = 밀려나지 않은 구간의 합(답 자리 포함), 남은 자리 = 창 − 쓴 양', () => {
    const t = stripTotals({ entity: strip([notes, seg('past', 371), question({ ko: 9, en: 11 }), reserved]), lang: 'ko' })
    expect(t).toEqual({ used: 1700, capacity: 4000, room: 2300, over: 0, dropped: 0 })
    expect(stripTotals({ entity: strip([notes, seg('past', 371), question({ ko: 9, en: 11 }), reserved]), lang: 'en' }).used).toBe(1700)
  })
  it('창보다 많으면 넘침이 생기고 남은 자리는 0', () => {
    const t = stripTotals({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko' })
    expect(t).toMatchObject({ used: 4012, room: 0, over: 12, dropped: 0 })
  })
  it('밀려난 구간은 쓴 양에 들지 않고 밀려난 양에 든다', () => {
    const t = stripTotals({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko' })
    expect(t).toMatchObject({ used: 3948, room: 52, over: 0, dropped: 64 })
  })
  it('창이 없으면 남은 자리·넘침이 없다', () => {
    const t = stripTotals({ entity: strip([notes], { capacity: undefined }), lang: 'ko' })
    expect(t).toEqual({ used: 820, room: 0, over: 0, dropped: 0 })
  })
})

describe('capacityLayout: 창이 있는 띠의 기하', () => {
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

  it('큰 것끼리는 창 기준 비율이다(남은 자리도 큰 것으로 계산한다)', () => {
    const g = capacityLayout({ entity: strip([notes, seg('past', 371), question(9)]), lang: 'ko', length: L })
    expect(width(g.parts[0]) / width(g.room!)).toBeCloseTo(820 / 2800, 2)
  })

  it('작은 구간은 최소 길이를 받고, 수가 늘면 함께 자란다', () => {
    const w = (n: number) => width(capacityLayout({ entity: strip([notes, seg('q', n)]), lang: 'ko', length: L }).parts[1])
    expect(w(9)).toBeGreaterThanOrEqual(CAP.min)
    expect(w(64)).toBeGreaterThan(w(9))
  })

  it('딱 차면 남은 자리가 없다', () => {
    const g = capacityLayout({ entity: strip([notes, first, seg('later', { ko: 2616, en: 2618 }), reserved]), lang: 'en', length: L })
    expect(g.room).toBeUndefined()
    expect(g.over).toBeUndefined()
    expect(g.parts[g.parts.length - 1].x1).toBeCloseTo(L)
  })

  it('넘치면 넘친 부분이 띠 끝 너머로 나온다(적게 넘쳐도 보이도록 최소 길이를 둔다)', () => {
    const g = capacityLayout({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko', length: L })
    expect(g.room).toBeUndefined()
    expect(g.over).toBeDefined()
    expect(g.over!.size).toBe(12)
    expect(g.over!.x0).toBeCloseTo(L)
    expect(width(g.over!)).toBeGreaterThanOrEqual(CAP.over)
    expect(g.parts[g.parts.length - 1].x1).toBeCloseTo(L)
  })

  it('밀려난 구간은 띠에서 빠져 시작점 앞(−x)에 놓이고, 원래 자리(home)를 안다', () => {
    const g = capacityLayout({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko', length: L })
    expect(g.parts.map((p) => p.id)).toEqual(['notes', 'later', 'question', 'reserved'])
    expect(g.dropped.map((p) => p.id)).toEqual(['first'])
    const d = g.dropped[0]
    expect(d.x1).toBeCloseTo(-CAP.dropGap)
    expect(d.x0).toBeLessThan(d.x1)
    // 원래 자리는 빼기 전 띠에서 안내 구간의 끝이다(가장 오래된 대화는 안내 바로 뒤에 있었다)
    const before = capacityLayout({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko', length: L })
    expect(d.home).toBeCloseTo(before.parts[0].x1)
    expect(d.mark).toBe('사이즈 270')
    expect(d.tone).toBe('light')
    expect(g.room!.size).toBe(52)
    expect(g.dropCapped).toBe(false)
  })

  it('밀려난 구간의 길이는 띠 안에 있을 때와 같다(그래야 빠져나올 때 옮기기만 하면 된다)', () => {
    const inStrip = capacityLayout({ entity: strip([notes, first, later, question(12), reserved]), lang: 'ko', length: L })
    const out = capacityLayout({ entity: strip([notes, { ...first, dropped: true }, later, question(12), reserved]), lang: 'ko', length: L })
    const a = inStrip.parts.find((p) => p.id === 'first')!
    expect(width(out.dropped[0])).toBeCloseTo(width(a), 5)
    expect(out.dropped[0].home).toBeCloseTo(a.x0, 5)
  })

  it('밀려난 큰 구간도 상한 안이면 띠 안에 있을 때의 길이를 그대로 가진다', () => {
    const big = seg('big', 600)
    const inStrip = capacityLayout({ entity: strip([notes, big, seg('rest', 1000)], { capacity: 4000 }), lang: 'ko', length: L })
    const out = capacityLayout({ entity: strip([notes, { ...big, dropped: true }, seg('rest', 1000)], { capacity: 4000 }), lang: 'ko', length: L })
    const a = inStrip.parts.find((p) => p.id === 'big')!
    expect(width(a)).toBeLessThan(L * CAP.dropMax)
    expect(width(out.dropped[0])).toBeCloseTo(width(a), 5)
    expect(out.dropped[0].shrunk).toBeUndefined()
    expect(out.dropCapped).toBe(false)
  })

  it('밀려난 것이 많아도 띠 앞 자리는 띠 길이의 일부까지만 쓰고, 그때는 상한에 걸렸다고 알린다(토큰 수는 글로 적는다)', () => {
    const g = capacityLayout({
      entity: strip([notes, { ...first, dropped: true }, seg('gone', 1976, { dropped: true }), seg('kept', 640), question(12), reserved], { capacity: 2000 }),
      lang: 'ko',
      length: L,
    })
    expect(g.dropped.map((p) => p.id)).toEqual(['first', 'gone'])
    expect(g.dropped[1].x1).toBeCloseTo(-CAP.dropGap)
    expect(g.dropped[0].x1).toBeCloseTo(g.dropped[1].x0)
    expect(-g.dropped[0].x0).toBeLessThanOrEqual(CAP.dropGap + L * CAP.dropMax + 0.01)
    expect(g.dropCapped).toBe(true)
    // 작은 것(첫 대화)은 그대로, 큰 것만 줄었다
    expect(g.dropped[0].shrunk).toBeUndefined()
    expect(g.dropped[1].shrunk).toBe(true)
  })

  it('밀려난 것이 아주 많아 작은 것만으로 상한을 넘어도 상한은 넘지 않는다', () => {
    const many = Array.from({ length: 12 }, (_, i) => seg(`t${i}`, 40, { dropped: true }))
    const g = capacityLayout({ entity: strip([notes, ...many, seg('kept', 500)], { capacity: 2000 }), lang: 'ko', length: L })
    const pile = g.dropped.reduce((a, p) => a + width(p), 0)
    expect(pile).toBeLessThanOrEqual(L * CAP.dropMax + 1e-6)
    expect(g.dropCapped).toBe(true)
  })

  it('넘친 부분의 길이에는 상한(띠 길이에 대한 비율)이 있어서, 아주 많이 넘쳐도 띠 끝 너머로 끝없이 늘지 않는다', () => {
    const g = capacityLayout({ entity: strip([notes, seg('huge', 9000)], { capacity: 2000 }), lang: 'ko', length: L })
    expect(g.over!.size).toBe(7820)
    expect(width(g.over!)).toBeLessThanOrEqual(L * CAP.overMax + 1e-6)
  })

  it('크기가 0인 구간은 길이도 0이다', () => {
    const g = capacityLayout({ entity: strip([notes, seg('zero', 0), seg('past', 371)]), lang: 'ko', length: L })
    expect(width(g.parts[1])).toBe(0)
    expect(g.room!.x1).toBeCloseTo(L)
  })

  it('모두 작은 구간이고 넘치면 띠를 꼭 채운다(남거나 넘치지 않는다)', () => {
    const w = allocate({ sizes: [10, 10, 10], total: 30, length: 1000, min: 400 })
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1000)
    const v = allocate({ sizes: [10, 10, 10], total: 30, length: 60, min: 30 })
    expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(60)
    expect(v[0]).toBeCloseTo(20)
    expect(allocate({ sizes: [0, 0], total: 1, length: 100, min: 30 })).toEqual([0, 0])
  })

  it('창이 baseCapacity보다 크면 작은 구간의 최소 길이가 줄어든다(하한은 띠 길이의 3%)', () => {
    const e = (capacity: number) => strip([notes], { capacity, baseCapacity: 4000 })
    expect(minLength({ entity: e(4000), length: 400 })).toBe(CAP.min)
    expect(minLength({ entity: e(2000), length: 400 })).toBe(CAP.min)
    expect(minLength({ entity: e(8000), length: 400 })).toBeLessThan(CAP.min / 2)
    expect(minLength({ entity: e(16000), length: 400 })).toBeCloseTo(12)
    expect(minLength({ entity: e(16000), length: 280 })).toBeCloseTo(8.4)
    // baseCapacity가 없으면 줄이지 않는다
    expect(minLength({ entity: strip([notes], { capacity: 16000 }), length: 400 })).toBe(CAP.min)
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

describe('legendEntries: 범례 칸', () => {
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
    expect(labels(strip([notes, first, later, reserved]))).toContain('남은 자리 0 room')
    expect(labels(strip([notes, first, later, question(12), reserved]))).toContain('넘침 12 over')
    // 옅은 구간(첫 대화)은 옅은 칸
    expect(labels(strip([notes, first, later, reserved]))).toContain('first 64 light')
    const dropped = labels(strip([notes, { ...first, dropped: true }, { ...later, size: 1200, dropped: true }, question(12), reserved]), 'en')
    expect(dropped).toContain('Dropped 1,264 dropped')
    expect(dropped.some((x) => x.startsWith('first'))).toBe(false)
  })
  it('창을 아직 보이지 않으면 남은 자리 칸이 없다', () => {
    expect(labels(strip([notes], { hideRoom: true })).some((x) => x.includes('room'))).toBe(false)
  })
})

// ── 9강: 이름표 구간, 빈 칸, 묶은 범례(tagged) ────────────────
describe('taggedLayout: 이름표가 붙은 띠(9강)', () => {
  const tag = (id: string, role: StripSegment['role']) => seg(id, 3, { role, tag: true, label: T('이름표', 'Tag') })
  const part = (id: string, size: number, role: StripSegment['role'], label = id, over: Partial<StripSegment> = {}) =>
    seg(id, size, { role, label: T(label, label), ...over })
  const tagged = (segments: StripSegment[]): StripEntity => strip(segments, { capacity: undefined, tagged: true })
  // 설계 3절의 앞 띠(1~6단계)
  const before = tagged([
    tag('tag-setup', 'system'),
    part('notes', 800, 'system', '설정'),
    tag('tag-c1', 'user'),
    part('rule', 30, 'system', '규칙', { tone: 'light' }),
    part('c1', 10, 'user', '고객'),
    tag('tag-b1', 'model'),
    part('b1', 24, 'model', '챗봇'),
    tag('tag-c2', 'user'),
    part('rule2', 30, 'system', '규칙', { tone: 'light' }),
    part('c2', 26, 'user', '고객'),
    tag('tag-b2', 'model'),
    { ...part('empty', 0, 'model', '빈 칸'), empty: true, legend: false },
  ])
  const W = 380

  it('이름표는 수와 상관없이 고정 길이고, 빈 칸도 고정 길이고, 나머지가 남은 길이를 나눠 띠를 꼭 채운다', () => {
    const parts = taggedLayout({ entity: before, lang: 'ko', length: W })
    const len = (id: string) => {
      const p = parts.find((x) => x.id === id)!
      return p.x1 - p.x0
    }
    for (const id of ['tag-setup', 'tag-c1', 'tag-b1', 'tag-c2', 'tag-b2']) expect(len(id)).toBeCloseTo(TAGGED.tag)
    expect(len('empty')).toBeCloseTo(TAGGED.empty)
    expect(parts[0].x0).toBe(0)
    expect(parts[parts.length - 1].x1).toBeCloseTo(W)
    for (let i = 1; i < parts.length; i += 1) expect(parts[i].x0).toBeCloseTo(parts[i - 1].x1)
    // 작은 구간은 TAGGED.min + share/3을, 큰 구간(설정)이 나머지를 받는다
    const rest = W - TAGGED.tag * 5 - TAGGED.empty
    const total = 800 + 30 + 10 + 24 + 30 + 26
    expect(len('c1')).toBeCloseTo(TAGGED.min + ((10 / total) * rest) / 3)
    expect(len('notes')).toBeGreaterThan(len('rule') * 3)
  })

  it('16강 dense: 이름표와 작은 구간의 최소 길이만 DENSE로 줄고(빈 칸은 그대로), dense가 없는 띠는 TAGGED 그대로다', () => {
    const dense: StripEntity = { ...before, dense: true }
    const parts = taggedLayout({ entity: dense, lang: 'ko', length: W })
    const len = (id: string) => {
      const p = parts.find((x) => x.id === id)!
      return p.x1 - p.x0
    }
    for (const id of ['tag-setup', 'tag-c1', 'tag-b1', 'tag-c2', 'tag-b2']) expect(len(id)).toBeCloseTo(DENSE.tag)
    expect(len('empty')).toBeCloseTo(TAGGED.empty)
    expect(parts[parts.length - 1].x1).toBeCloseTo(W)
    const rest = W - DENSE.tag * 5 - TAGGED.empty
    const total = 800 + 30 + 10 + 24 + 30 + 26
    expect(len('c1')).toBeCloseTo(DENSE.min + ((10 / total) * rest) / 3)
    expect(DENSE.tag).toBeLessThan(TAGGED.tag)
    expect(DENSE.min).toBeLessThan(TAGGED.min)
    // 같은 바닥 길이(anchor)의 설정 구간이면 dense 띠가 더 짧다
    const plain = anchoredLength({ entity: before, lang: 'ko', id: 'notes', length: 90 })
    const short = anchoredLength({ entity: dense, lang: 'ko', id: 'notes', length: 90 })
    expect(short).toBeLessThan(plain)
  })

  it('이름표·빈 칸·옮겨 온 자리·채움이 구간에 실린다(그릴 때 쓴다)', () => {
    const moved = tagged([tag('tag-setup', 'system'), part('notes', 800, 'system'), part('rule', 30, 'system', 'rule', { tone: 'light', movedFrom: ['rule', 'rule2'] }), { ...part('empty', 0, 'model'), empty: true, fill: { flow: 'write', pieces: 6 } }])
    const parts = taggedLayout({ entity: moved, lang: 'ko', length: W })
    expect(parts[0].tag).toBe(true)
    expect(parts[2].movedFrom).toEqual(['rule', 'rule2'])
    expect(parts[3].empty).toBe(true)
    expect(parts[3].fill).toEqual({ flow: 'write', pieces: 6 })
    expect(parts[3].size).toBe(0)
  })

  it('12강: 크기가 있는 구간도 채움을 실을 수 있다. 길이는 수에 비례하고, 범례와 합에 그대로 들어간다', () => {
    const writing = tagged([
      tag('tag-setup', 'system'),
      part('rules', 60, 'system', '배송 규칙'),
      tag('tag-bot', 'model'),
      part('reasoning', 80, 'model', '풀이', { tone: 'light', fill: { flow: 'think', pieces: 16 } }),
      part('answer', 20, 'model', '답', { fill: { flow: 'say', pieces: 4 } }),
    ])
    const parts = taggedLayout({ entity: writing, lang: 'ko', length: W })
    const r = parts.find((x) => x.id === 'reasoning')!
    const a = parts.find((x) => x.id === 'answer')!
    expect(r.fill).toEqual({ flow: 'think', pieces: 16 })
    expect(a.fill).toEqual({ flow: 'say', pieces: 4 })
    expect(r.empty).toBeUndefined()
    expect(r.tone).toBe('light')
    expect(r.x1 - r.x0).toBeGreaterThan(a.x1 - a.x0)
    expect(legendEntries({ entity: writing, lang: 'ko' }).map((x) => `${x.label} ${x.value}`)).toEqual(['배송 규칙 60', '풀이 80', '답 20', '이름표 3×2'])
    expect(stripTotals({ entity: writing, lang: 'ko' }).used).toBe(166)
  })

  it('범례의 이름표 예시: 세 역할(설정, 고객, 챗봇)뿐이면 1~14강 그대로고(roles 없음), 다른 역할의 이름표가 있으면 그 역할을 뒤에 덧붙인다(15강의 도구 결과 부분)', () => {
    const tagRow = (e: StripEntity) => legendEntries({ entity: e, lang: 'ko' }).find((x) => x.swatch === 'tag')!
    expect(tagRow(before).roles).toBeUndefined()
    expect('roles' in tagRow(before)).toBe(false)
    const withTool = strip(
      [
        { ...seg('tag-setup', 3, { role: 'system' }), tag: true },
        seg('notes', 200, { role: 'system' }),
        { ...seg('tag-customer', 3, { role: 'user' }), tag: true },
        seg('question', 20, { role: 'user' }),
        { ...seg('tag-bot', 3, { role: 'model' }), tag: true },
        seg('call', 20, { role: 'model', tone: 'light' }),
        { ...seg('tag-result', 3, { role: 'tool' }), tag: true },
        seg('result', 40, { role: 'tool' }),
        { ...seg('tag-bot2', 3, { role: 'model' }), tag: true },
      ],
      { capacity: undefined, tagged: true },
    )
    expect(tagRow(withTool)).toMatchObject({ value: '3×5', roles: ['system', 'user', 'model', 'tool'] })
  })

  it('범례: 이름·역할·면이 같은 구간을 한 줄로 묶고(같은 수면 "30×2", 다르면 합), 이름표는 맨 뒤 한 줄 "3×5", 빈 칸은 없다', () => {
    const rows = legendEntries({ entity: before, lang: 'ko' }).map((x) => `${x.label} ${x.value} ${x.swatch}`)
    expect(rows).toEqual(['설정 800 role', '규칙 30×2 light', '고객 36 role', '챗봇 24 role', '이름표 3×5 tag'])
    expect(legendEntries({ entity: before, lang: 'en' }).at(-1)!.label).toBe('Tags')
    // 범례의 합 = 띠의 합(935)
    expect(stripTotals({ entity: before, lang: 'ko' }).used).toBe(935)
  })

  it('anchoredLength: 정한 구간이 정해 둔 바닥 길이가 되는 띠 길이를 찾는다(taggedLayout과 같은 방식으로 나눈다)', () => {
    for (const want of [70, 130, 300]) {
      const length = anchoredLength({ entity: before, lang: 'ko', id: 'notes', length: want })
      const notes = taggedLayout({ entity: before, lang: 'ko', length }).find((p) => p.id === 'notes')!
      expect(notes.x1 - notes.x0).toBeCloseTo(want, 1)
    }
    // 정해 둔 길이가 길수록 띠도 길다
    expect(anchoredLength({ entity: before, lang: 'ko', id: 'notes', length: 130 })).toBeGreaterThan(anchoredLength({ entity: before, lang: 'ko', id: 'notes', length: 70 }))
  })

  it('anchoredLength: 없는 구간이나 이름표·빈 칸을 정하면 오류다(띠 길이를 거꾸로 구할 수 없다)', () => {
    expect(() => anchoredLength({ entity: before, lang: 'ko', id: 'nope', length: 100 })).toThrow()
    expect(() => anchoredLength({ entity: before, lang: 'ko', id: 'tag-setup', length: 100 })).toThrow()
  })

  it('번갈아 옅은 구간(alternate)은 면이 달라도 이름과 역할이 같으면 한 줄로 묶고, 범례 칸 면은 첫 구간을 따른다(11강 "예시 50×3")', () => {
    const ex = (id: string, tone?: 'light') => part(id, 50, 'data', '예시', { alternate: true, ...(tone ? { tone } : {}) })
    const s = tagged([part('format', 30, 'user', '말로 쓴 형식'), ex('e1'), ex('e2', 'light'), ex('e3'), part('info', 30, 'user', '상품 정보', { tone: 'light' })])
    const rows = legendEntries({ entity: s, lang: 'ko' }).map((x) => `${x.label} ${x.value} ${x.swatch}`)
    expect(rows).toEqual(['말로 쓴 형식 30 role', '예시 50×3 role', '상품 정보 30 light'])
    // alternate가 없으면 9강처럼 면이 다른 구간은 따로 적는다
    const plain = tagged([ex('e1'), { ...ex('e2', 'light'), alternate: undefined }])
    expect(legendEntries({ entity: plain, lang: 'ko' })).toHaveLength(2)
  })

  it('tagged가 아니면 범례를 묶지 않는다(1~8강 그대로)', () => {
    const plain = strip([part('a', 30, 'system', '규칙'), part('b', 30, 'system', '규칙')], { capacity: undefined })
    expect(legendEntries({ entity: plain, lang: 'ko' })).toHaveLength(2)
  })
})

describe('가운데 빈 칸(10강 부탁에서 빠진 정보)', () => {
  const part = (id: string, size: number, over: Partial<StripSegment> = {}) => seg(id, size, { role: 'user', label: T(id, id), ...over })
  const gap = (id: string) => part(id, 0, { empty: true })
  const tagged = (segments: StripSegment[]): StripEntity => strip(segments, { capacity: undefined, tagged: true })
  // 부탁 뒤에 빈 칸 넷이 있고, 그중 둘째와 넷째만 찬 모양
  const mixed = tagged([part('ask', 9, { label: T('부탁', 'Request') }), part('facts', 24, { label: T('사실', 'Facts'), tone: 'light' }), gap('goal'), part('reader', 13, { label: T('읽는 사람', 'Reader'), tone: 'light' }), gap('format')])

  it('빈 칸은 띠 가운데에 있어도 고정 길이이고, 나머지가 남은 길이를 나눠 띠를 꼭 채운다', () => {
    const parts = taggedLayout({ entity: mixed, lang: 'ko', length: 300 })
    const len = (id: string) => {
      const p = parts.find((x) => x.id === id)!
      return p.x1 - p.x0
    }
    expect(len('goal')).toBeCloseTo(TAGGED.empty)
    expect(len('format')).toBeCloseTo(TAGGED.empty)
    expect(parts.find((x) => x.id === 'goal')!.empty).toBe(true)
    expect(parts.at(-1)!.x1).toBeCloseTo(300)
    for (let i = 1; i < parts.length; i += 1) expect(parts[i].x0).toBeCloseTo(parts[i - 1].x1)
  })

  it('빈 칸은 띠의 합에 들지 않는다', () => {
    expect(stripTotals({ entity: mixed, lang: 'ko' }).used).toBe(9 + 24 + 13)
  })

  it('범례: 구간 줄 뒤에 빈 칸을 모두 묶은 한 줄 "빠진 정보: 받지 못함"(단어 값)이 오고, 수의 합에는 들지 않는다', () => {
    const ko = legendEntries({ entity: mixed, lang: 'ko' })
    expect(ko.map((x) => `${x.label} ${x.value} ${x.swatch}`)).toEqual(['부탁 9 role', '사실 24 light', '읽는 사람 13 light', '빠진 정보 받지 못함 gap'])
    expect(ko.at(-1)!.word).toBe(true)
    expect(ko.slice(0, -1).every((x) => !x.word)).toBe(true)
    expect(legendEntries({ entity: mixed, lang: 'en' }).at(-1)).toMatchObject({ label: 'Gaps', value: 'not received', swatch: 'gap' })
  })

  it('빈 칸이 없으면 그 줄도 없고, legend: false인 빈 칸(9강 빈 챗봇 부분)은 세지 않는다', () => {
    const full = tagged([part('ask', 9), part('facts', 24)])
    expect(legendEntries({ entity: full, lang: 'ko' }).some((x) => x.swatch === 'gap')).toBe(false)
    const ninth = tagged([part('ask', 9), { ...gap('next'), legend: false }])
    expect(legendEntries({ entity: ninth, lang: 'ko' }).some((x) => x.swatch === 'gap')).toBe(false)
  })
})

describe('창이 있는 이름표 띠(13강, capacity + tagged)', () => {
  // 13강의 형태: 이름표와 머리글은 고정 길이고, 나머지 구간과 남은 자리가 창 기준으로 길이를 나눈다
  const L = 400
  const windowed = (segments: StripSegment[], over: Partial<StripEntity> = {}) =>
    strip(segments, { capacity: 100000, baseCapacity: 20000, tagged: true, ...over })
  const segs = [
    seg('tag-setup', 3, { role: 'system', tag: true }),
    seg('header-notes', 20, { role: 'system', header: true }),
    seg('notes', 1000, { role: 'system' }),
    seg('header-products', 20, { role: 'system', header: true }),
    seg('products', 30000, { role: 'system' }),
    seg('tag-customer', 3, { role: 'user', tag: true }),
    seg('question', 9, { role: 'user' }),
    seg('tag-chatbot', 3, { role: 'model', tag: true }),
    seg('answer', 20, { role: 'model', fill: { flow: 'say', pieces: 4 }, fadeIn: true, markRow: { wide: 1, tall: 0 } }),
  ]

  it('이름표와 머리글은 고정 길이고, 나머지와 남은 자리가 창 길이를 꼭 채운다', () => {
    const c = capacityLayout({ entity: windowed(segs), lang: 'ko', length: L })
    const len = (id: string) => {
      const p = c.parts.find((x) => x.id === id)!
      return p.x1 - p.x0
    }
    expect(len('tag-setup')).toBe(TAGGED.tag)
    expect(len('header-notes')).toBe(TAGGED.header)
    expect(TAGGED.header).toBeLessThan(TAGGED.tag)
    expect(c.room).toBeDefined()
    expect(c.room!.x1).toBeCloseTo(L, 6)
    expect(c.room!.size).toBe(100000 - 31078)
    expect(c.contentEnd).toBeCloseTo(c.room!.x0, 6)
    // 큰 구간의 길이는 수에 비례한다(상품 + 그 머리글 : 남은 자리 = 30,000 : 68,922). 머리글의 길이는 뒤따르는 자료의 길이에서 뺀다
    expect((len('products') + TAGGED.header) / (c.room!.x1 - c.room!.x0 + TAGGED.header)).toBeCloseTo(30000 / 68922, 6)
    // 작은 구간은 최소 길이(baseCapacity로 줄인 값)를 받는다
    const min = minLength({ entity: windowed(segs), length: L })
    expect(min).toBeCloseTo(12, 6)
    expect(len('question')).toBeGreaterThanOrEqual(min)
    expect(c.dropped).toEqual([])
  })

  it('머리글의 길이는 뒤따르는 자료의 길이에서 빼므로 머리글이 붙어도 다른 구간은 그대로다. 작은 자료의 머리글은 남은 자리에서 뺀다', () => {
    const lens = (list: StripSegment[]) => {
      const c = capacityLayout({ entity: windowed(list), lang: 'ko', length: L })
      const out: Record<string, number> = Object.fromEntries(c.parts.map((p) => [p.id, p.x1 - p.x0]))
      return { ...out, room: c.room!.x1 - c.room!.x0 } as Record<string, number>
    }
    const without = lens(segs.filter((s) => !s.header))
    const withH = lens(segs)
    // 머리글의 토큰(20 × 2)만큼 남은 자리의 수가 줄어 길이가 0.1px 안쪽으로 달라지므로 소수 첫째 자리까지 비교한다
    // 큰 자료(상품)는 자기 길이에서 머리글만큼 줄고, 머리글 + 자료는 머리글이 없을 때와 같다
    expect(withH['products'] + withH['header-products']).toBeCloseTo(without['products'], 1)
    // 작은 자료(안내)는 최소 길이에 가까워 줄이지 않으므로, 그 머리글은 남은 자리에서 뺀다
    expect(withH['notes']).toBeCloseTo(without['notes'], 1)
    expect(withH.room).toBeCloseTo(without.room - TAGGED.header, 1)
    // 다른 구간은 한 픽셀도 바뀌지 않는다
    for (const id of ['tag-setup', 'tag-customer', 'question', 'tag-chatbot', 'answer']) expect(withH[id], id).toBeCloseTo(without[id], 1)
  })

  it('이름표, 머리글, 채움, 표시 줄, 들어오기가 구간에 그대로 실린다', () => {
    const parts = capacityLayout({ entity: windowed(segs), lang: 'ko', length: L }).parts
    expect(parts.find((p) => p.id === 'tag-setup')).toMatchObject({ tag: true })
    expect(parts.find((p) => p.id === 'header-notes')).toMatchObject({ header: true })
    expect(parts.find((p) => p.id === 'answer')).toMatchObject({ fill: { flow: 'say', pieces: 4 }, fadeIn: true })
    const marked = capacityLayout({ entity: windowed(segs.map((s) => (s.id === 'answer' ? { ...s, mark: T('답', 'A') } : s))), lang: 'ko', length: L }).parts
    expect(marked.find((p) => p.id === 'answer')).toMatchObject({ mark: '답', markRow: { wide: 1, tall: 0 } })
  })

  it('tagged가 아닌 창 띠(2강)는 이 값들을 싣지 않는다(1~12강 그대로)', () => {
    const plain = strip([seg('a', 100, { fadeIn: true, markRow: { wide: 1, tall: 0 }, mark: T('m', 'm') })])
    const p = capacityLayout({ entity: plain, lang: 'ko', length: L }).parts[0]
    expect(p).not.toHaveProperty('fadeIn')
    expect(p).not.toHaveProperty('markRow')
  })

  it('범례: 묶은 구간 → 머리글 → 이름표 → 남은 자리', () => {
    const rows = legendEntries({ entity: windowed(segs), lang: 'ko' }).map((r) => `${r.label} ${r.value} ${r.swatch}`)
    expect(rows).toEqual(['notes 1,000 role', 'products 30,000 role', 'question 9 role', 'answer 20 role', '머리글 20×2 header', '이름표 3×3 tag', '남은 자리 68,922 room'])
    expect(legendEntries({ entity: windowed(segs), lang: 'en' }).at(-3)!.label).toBe('Headers')
  })

  it('9강 이름표 띠(창 없음)의 범례는 그대로다', () => {
    const nine = strip(segs.filter((s) => !s.header), { capacity: undefined, tagged: true })
    expect(legendEntries({ entity: nine, lang: 'ko' }).map((r) => r.label)).toEqual(['notes', 'products', 'question', 'answer', '이름표'])
  })
})

describe('가린 구간(17강, masked, maskAfter)', () => {
  const tagged = (segments: StripSegment[]): StripEntity => strip(segments, { capacity: undefined, tagged: true })
  const segs = [
    seg('question', 30, { role: 'user' }),
    seg('phone', 3, { role: 'user', label: T('가린 번호', 'Masked number'), masked: true, maskAfter: 'ask', mark: T('[전화번호]', '[phone number]') }),
    seg('card', 3, { role: 'user', label: T('가린 번호', 'Masked number'), masked: true }),
    seg('answer', 40, { role: 'model' }),
  ]

  it('가린 모양과 나타나는 흐름이 그리는 구간에 덮개(overlay)로 실린다. 가리지 않은 구간에는 없다', () => {
    const parts = taggedLayout({ entity: tagged(segs), lang: 'ko', length: 300 })
    expect(parts.map((p) => [p.id, p.overlay ?? null])).toEqual([
      ['question', null],
      ['phone', { pattern: 'mask', after: 'ask' }],
      ['card', { pattern: 'mask' }],
      ['answer', null],
    ])
  })

  it('데이터의 masked와 maskAfter는 덮개의 다른 이름이다. masked 없이 maskAfter만 있으면 덮개가 없다', () => {
    expect(segOverlay(seg('a', 3, { role: 'user', masked: true }))).toEqual({ pattern: 'mask' })
    expect(segOverlay(seg('a', 3, { role: 'user', masked: true, maskAfter: 'ask' }))).toEqual({ pattern: 'mask', after: 'ask' })
    expect(segOverlay(seg('a', 3, { role: 'user', maskAfter: 'ask' }))).toBeNull()
    expect(segOverlay(seg('a', 3, { role: 'user' }))).toBeNull()
  })

  it('범례: 가린 구간은 예시도 가린 모양(masked)이고, 이름과 역할이 같으면 한 줄 "3×2"로 묶는다', () => {
    const rows = legendEntries({ entity: tagged(segs), lang: 'ko' }).map((e) => `${e.label} ${e.value} ${e.swatch}`)
    expect(rows).toEqual(['question 30 role', '가린 번호 3×2 masked', 'answer 40 role'])
  })

  it('같은 이름이어도 가린 구간과 가리지 않은 구간은 다른 줄이다', () => {
    const mixed = [seg('a', 8, { role: 'user', label: T('번호', 'Number') }), seg('b', 3, { role: 'user', label: T('번호', 'Number'), masked: true })]
    expect(legendEntries({ entity: tagged(mixed), lang: 'ko' }).map((e) => `${e.value} ${e.swatch}`)).toEqual(['8 role', '3 masked'])
  })
})
