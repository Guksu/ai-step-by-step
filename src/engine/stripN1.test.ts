// N1(docs/builder-engine.md 3절): 띠의 청크 괄호, 덮개 셋, 창 띠의 dense·dropped·movedFrom.
// 1~18강은 이 값들을 쓰지 않는다. 값이 없으면 지금 그대로인 것은 배치 해시 테스트가 확인한다
import { describe, expect, it } from 'vitest'
import { CAP, capacityLayout, DENSE, legendEntries, segOverlay, SPANS, spanRanges, spansHeight, spansReadable, TAGGED } from './strip'
import type { StripEntity, StripSegment, StripSpan } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const seg = (id: string, size: StripSegment['size'], over: Partial<StripSegment> = {}): StripSegment => ({ id, label: T(id, id), size, role: 'data', ...over })
const strip = (segments: StripSegment[], over: Partial<StripEntity> = {}): StripEntity => ({
  kind: 'strip',
  segments,
  tagged: true,
  at: { wide: [0, 0], tall: [0, 0] },
  legendAt: { wide: [0, 0], tall: [0, 0] },
  ...over,
})
const L = 400

describe('청크 괄호(spans)', () => {
  const doc = [seg('p1', 500), seg('p2', 500), seg('p3', 500), seg('p4', 500)]
  const parts = capacityLayout({ entity: strip(doc, { capacity: 2000, hideRoom: true }), lang: 'ko', length: L }).parts
  const at = (id: string) => parts.find((p) => p.id === id)!

  it('괄호의 바닥 범위는 시작 구간과 끝 구간의 경계이고, fromAt과 toAt은 구간 안의 자리다', () => {
    const spans: StripSpan[] = [
      { id: 'a', from: 'p1', to: 'p2' },
      { id: 'b', from: 'p2', to: 'p3', fromAt: 0.5, toAt: 0.25, row: 1, tone: 'bad', label: T('청크 2', 'Chunk 2') },
    ]
    const r = spanRanges({ spans, parts })
    expect(r[0]).toEqual({ id: 'a', x0: at('p1').x0, x1: at('p2').x1, row: 0 })
    expect(r[1].x0).toBeCloseTo(at('p2').x0 + (at('p2').x1 - at('p2').x0) * 0.5, 6)
    expect(r[1].x1).toBeCloseTo(at('p3').x0 + (at('p3').x1 - at('p3').x0) * 0.25, 6)
    expect(r[1]).toMatchObject({ row: 1, tone: 'bad', label: T('청크 2', 'Chunk 2') })
  })

  it('겹친 괄호(겹침)는 범위가 서로 걸친다', () => {
    const r = spanRanges({ spans: [{ id: 'a', from: 'p1', to: 'p2' }, { id: 'b', from: 'p2', to: 'p3', row: 1 }], parts })
    expect(r[1].x0).toBeLessThan(r[0].x1)
  })

  it('좁은 배치(tall)는 두 줄로 번갈지 않고 한 줄에 놓는다', () => {
    const r = spanRanges({ spans: [{ id: 'a', from: 'p1', to: 'p2' }, { id: 'b', from: 'p2', to: 'p3', row: 1 }], parts, mode: 'tall' })
    expect(r.map((x) => x.row)).toEqual([0, 0])
  })

  it('괄호 묶음의 높이는 없으면 0, 한 줄이면 18, 두 줄이면 32다. 표시 라벨이 그만큼 더 뜬다', () => {
    expect(spansHeight([])).toBe(0)
    expect(spansHeight([{ row: 0 }, { row: 0 }])).toBe(18)
    expect(spansHeight([{ row: 0 }, { row: 1 }])).toBe(32)
  })

  it('괄호는 많아야 10개이고, 넘으면 오류다(괄호 20개는 좁은 무대에서 읽히지 않는다)', () => {
    const many = (n: number): StripSpan[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, from: 'p1', to: 'p1' }))
    expect(SPANS.max).toBe(10)
    expect(() => spanRanges({ spans: many(10), parts })).not.toThrow()
    expect(() => spanRanges({ spans: many(11), parts })).toThrow(/10/)
  })

  it('없는 구간을 가리키면 오류다', () => {
    expect(() => spanRanges({ spans: [{ id: 'x', from: 'p1', to: 'nope' }], parts })).toThrow(/nope/)
  })

  it('화면 위 길이(바닥 길이 × k)가 12px보다 짧은 괄호가 하나라도 있으면 읽히지 않는다고 본다', () => {
    expect(SPANS.minPx).toBe(12)
    const r = [{ id: 'a', x0: 0, x1: 30, row: 0 as const }, { id: 'b', x0: 30, x1: 50, row: 0 as const }]
    expect(spansReadable({ ranges: r, k: 0.6 })).toBe(true) // 20 × 0.6 = 12
    expect(spansReadable({ ranges: r, k: 0.59 })).toBe(false)
    expect(spansReadable({ ranges: [], k: 0.5 })).toBe(true)
  })
})

describe('덮개 셋(overlay, overlayAfter)', () => {
  it('overlay를 덮개로 읽고, overlayAfter는 기다릴 흐름이다. 17강의 masked와 maskAfter는 그대로 mask다', () => {
    expect(segOverlay({ overlay: 'cache', overlayAfter: 'ask' })).toEqual({ pattern: 'cache', after: 'ask' })
    expect(segOverlay({ overlay: 'poison' })).toEqual({ pattern: 'poison' })
    expect(segOverlay({ masked: true, maskAfter: 'ask' })).toEqual({ pattern: 'mask', after: 'ask' })
    expect(segOverlay({})).toBeNull()
  })

  it('이름표 띠의 구간에 덮개가 실리고, 범례는 덮개마다 줄과 예시가 다르다', () => {
    const e = strip([seg('notes', 600, { role: 'system', overlay: 'cache' }), seg('date', 10, { role: 'system' }), seg('review', 200, { overlay: 'poison' }), seg('old', 300, { role: 'model', overlay: 'summary' }), seg('notes2', 600, { role: 'system' })])
    const parts = capacityLayout({ entity: { ...e, capacity: 4000 }, lang: 'ko', length: L }).parts
    expect(parts.find((p) => p.id === 'notes')!.overlay).toEqual({ pattern: 'cache' })
    const rows = legendEntries({ entity: e, lang: 'ko' }).map((r) => `${r.label} ${r.swatch}`)
    expect(rows).toEqual(['notes cache', 'date role', 'review poison', 'old summary', 'notes2 role'])
  })
})

describe('창 띠(capacity + tagged)의 dense, dropped, movedFrom', () => {
  const tags = (n: number) => Array.from({ length: n }, (_, i) => seg(`tag${i}`, 3, { role: i % 2 ? 'model' : 'user', tag: true }))
  const turns = [...tags(1), seg('ask1', 30, { role: 'user' }), ...tags(1).map((s) => ({ ...s, id: 't2' })), seg('ans1', 40, { role: 'model' }), seg('ask2', 20, { role: 'user' })]

  it('dense면 이름표가 DENSE 길이, 없으면 13강 그대로 TAGGED 길이다. 둘 다 창 길이를 꼭 채운다', () => {
    const base = strip(turns, { capacity: 1000 })
    const plain = capacityLayout({ entity: base, lang: 'ko', length: L })
    const dense = capacityLayout({ entity: { ...base, dense: true }, lang: 'ko', length: L })
    const len = (c: typeof plain, id: string) => c.parts.find((p) => p.id === id)!.x1 - c.parts.find((p) => p.id === id)!.x0
    expect(len(plain, 'tag0')).toBe(TAGGED.tag)
    expect(len(dense, 'tag0')).toBe(DENSE.tag)
    for (const c of [plain, dense]) expect(c.room!.x1).toBeCloseTo(L, 6)
    // 작은 구간의 최소 길이도 DENSE까지 줄어든다(창이 작아 minLength가 DENSE.min보다 크면)
    expect(len(dense, 'ask2')).toBeLessThan(len(plain, 'ask2'))
  })

  it('밀려난 구간은 띠에서 빠져 시작점 앞(−x)에 놓이고, 길이와 원래 자리(home)는 빼기 전 띠에서 잰다', () => {
    const all = strip(turns, { capacity: 1000 })
    const before = capacityLayout({ entity: all, lang: 'ko', length: L })
    const gone = strip(turns.map((s) => (s.id === 'ask1' ? { ...s, dropped: true as const } : s)), { capacity: 1000 })
    const c = capacityLayout({ entity: gone, lang: 'ko', length: L })
    const was = before.parts.find((p) => p.id === 'ask1')!
    expect(c.parts.some((p) => p.id === 'ask1')).toBe(false)
    expect(c.dropped).toHaveLength(1)
    expect(c.dropped[0].home).toBeCloseTo(was.x0, 6)
    expect(c.dropped[0].x1 - c.dropped[0].x0).toBeCloseTo(was.x1 - was.x0, 6)
    expect(c.dropped[0].x1).toBeCloseTo(-CAP.dropGap, 6)
    expect(c.dropCapped).toBe(false)
    // 범례 끝에 밀려남 한 줄(합)이 온다
    expect(legendEntries({ entity: gone, lang: 'ko' }).at(-1)).toMatchObject({ label: '밀려남', value: '30', swatch: 'dropped' })
  })

  it('밀려난 것이 많으면 더미는 상한까지만 그린다(2강과 같은 규칙)', () => {
    const big = strip([seg('a', 600), seg('b', 300, { dropped: true }), seg('c', 300, { dropped: true }), seg('d', 50)], { capacity: 1300 })
    const c = capacityLayout({ entity: big, lang: 'ko', length: L })
    const total = c.dropped.reduce((a, p) => a + (p.x1 - p.x0), 0)
    expect(total).toBeLessThanOrEqual(L * CAP.dropMax + 1e-6)
    expect(c.dropCapped).toBe(true)
  })

  it('옮겨 온 구간(movedFrom)이 창 띠의 구간에 실린다. 요약 하나로 여럿이 모인다', () => {
    const e = strip([seg('summary', 120, { role: 'model', overlay: 'summary', movedFrom: ['ans1', 'ask1'] }), seg('ask2', 20, { role: 'user' })], { capacity: 1000 })
    const p = capacityLayout({ entity: e, lang: 'ko', length: L }).parts.find((x) => x.id === 'summary')!
    expect(p.movedFrom).toEqual(['ans1', 'ask1'])
    expect(p.overlay).toEqual({ pattern: 'summary' })
  })
})
