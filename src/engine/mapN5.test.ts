// N5 지도 확장(벡터 검색): 질문 점, 이름 없는 점, 닿는 거리 고리, 칸(근사 색인).
// 새 속성이 없으면 5·6강의 지도 그대로다(배치 해시 테스트가 확인한다). 여기서는 새 속성만 본다
import { describe, expect, it } from 'vitest'
import { boxesOverlap } from './iso'
import { layoutMap, MAP, mapFlats, mapFloor, mapRingRadius } from './mapLayout'
import type { MapDot, MapEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })

/** 이름 없는 청크 점 n개(정해진 수열이라 늘 같은 그림이다) */
const faintDots = (n: number): MapDot[] => {
  let seed = 11
  const r = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  return Array.from({ length: n }, (_, i) => ({ id: `f${i}`, x: 0.3 + r() * 9.4, y: 0.3 + r() * 9.4 }))
}

const NAMED: MapDot[] = [
  { id: 'q', label: T('질문', 'Question'), x: 5, y: 5 },
  { id: 'c1', label: T('청크 1', 'Chunk 1'), x: 5.8, y: 5.5 },
  { id: 'c2', label: T('청크 2', 'Chunk 2'), x: 4.2, y: 4.1 },
  { id: 'c3', label: T('청크 3', 'Chunk 3'), x: 6.2, y: 3.9 },
  { id: 'c4', label: T('청크 4', 'Chunk 4'), x: 2.0, y: 8.0 },
]

const map = (over: Partial<MapEntity> = {}): MapEntity => ({
  kind: 'map',
  label: T('청크 지도', 'Chunk map'),
  dots: NAMED,
  domain: { x: [0, 10], y: [0, 10] },
  size: 260,
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

const foot = { x0: 0, y0: 0, x1: 260, y1: 260 }
const fit = { ox: 420, oy: 60, k: 0.8 }
const none = { polys: [], boxes: [], lines: [] }
const run = (entity: MapEntity, over: { lang?: 'ko' | 'en'; mode?: 'wide' | 'tall' } = {}) =>
  layoutMap({ entity, foot, fit, lang: over.lang ?? 'ko', width: 840, height: 480, avoid: none, ...(over.mode ? { mode: over.mode } : {}) })

describe('N5 질문 점', () => {
  it('query 점은 질문 상태이고 보통 점보다 크다(마름모로 그린다)', () => {
    const l = run(map({ query: 'q', near: ['c1', 'c2'] }))
    const q = l.dots.find((d) => d.id === 'q')!
    expect(q.state).toBe('query')
    expect(q.rx).toBe(MAP.query)
    expect(q.ry).toBeCloseTo(MAP.query * MAP.ratio, 6)
    // 이름 자리를 찾을 때 보통 점처럼 피하므로, 다른 이름이 질문 점을 덮지 않는다
    const qBox = { x: q.c.x - q.rx, y: q.c.y - q.ry, w: q.rx * 2, h: q.ry * 2 }
    for (const f of mapFlats(l)) expect(boxesOverlap(f.box, qBox, 0), f.id).toBe(false)
  })

  it('없는 점을 질문으로 적으면 오류다', () => {
    expect(() => run(map({ query: '없음' }))).toThrow(/query/)
  })
})

describe('N5 이름 없는 점', () => {
  it('label이 없는 점은 점만 그린다. 이름 칸이 없어 mapFlats에도 들어가지 않는다', () => {
    const l = run(map({ dots: [...NAMED, ...faintDots(8)], faint: faintDots(8).map((d) => d.id) }))
    expect(mapFlats(l).map((f) => f.id).sort()).toEqual(NAMED.map((d) => `maplabel:${d.id}`).sort())
    // faint가 아니어도 이름이 없으면 점만 그린다
    const l2 = run(map({ dots: [...NAMED, { id: 'x', x: 8, y: 2 }] }))
    expect(l2.dots.find((d) => d.id === 'x')!.bare).toBe(true)
  })

  it('60점까지 그리고(이름 없는 점은 자리 찾기를 늘리지 않는다), 넘으면 오류다', () => {
    const dots = [...NAMED, ...faintDots(55)]
    const t0 = performance.now()
    const l = run(map({ dots, query: 'q', near: ['c1', 'c2', 'c3'], faint: faintDots(55).map((d) => d.id) }))
    expect(performance.now() - t0).toBeLessThan(2000)
    expect(l.dots).toHaveLength(60)
    expect(() => run(map({ dots: [...NAMED, ...faintDots(56)] }))).toThrow(/60/)
  })

  it('좁은 배치에 질문 점이 있으면 질문·focus·near 점만 이름을 단다', () => {
    const e = map({ query: 'q', near: ['c1', 'c2'] })
    const tall = run(e, { mode: 'tall' })
    expect(mapFlats(tall).map((f) => f.id).sort()).toEqual(['maplabel:c1', 'maplabel:c2', 'maplabel:q'])
    // 넓은 배치에서는 이름 있는 점 모두에 단다
    expect(mapFlats(run(e, { mode: 'wide' }))).toHaveLength(NAMED.length)
    // 질문 점이 없는 지도(5·6강)는 좁은 배치에서도 그대로다
    expect(mapFlats(run(map(), { mode: 'tall' }))).toHaveLength(NAMED.length)
  })
})

describe('N5 닿는 거리 고리', () => {
  it('반지름은 두 점의 데이터 거리에 판 비율을 곱한 값이고(바닥), 화면에서는 가로 1.2247배, 세로 0.7071배의 타원이다', () => {
    const e = map({ query: 'q', reach: { from: 'q', to: 'c3' } })
    const l = run(e)
    const ring = l.ring!
    const dataDist = Math.hypot(6.2 - 5, 3.9 - 5)
    const a = mapFloor({ entity: e, foot, x: 5, y: 5 })
    const b = mapFloor({ entity: e, foot, x: 6.2, y: 3.9 })
    expect(ring.r).toBeCloseTo(Math.hypot(b.x - a.x, b.y - a.y), 6)
    expect(ring.r).toBeCloseTo(mapRingRadius({ entity: e, size: 260, dist: dataDist }), 6)
    expect(ring.rx).toBeCloseTo(ring.r * fit.k * Math.SQRT2 * 0.866, 4)
    expect(ring.ry).toBeCloseTo(ring.r * fit.k * Math.SQRT2 * 0.5, 4)
    // 가운데는 from 점이다
    const q = l.dots.find((d) => d.id === 'q')!
    expect(ring.c).toEqual(q.c)
    // 고리는 to 점을 지난다. 바닥에서 to 점까지의 거리가 반지름이다
    const to = l.dots.find((d) => d.id === 'c3')!
    const nx = (to.c.x - ring.c.x) / ring.rx
    const ny = (to.c.y - ring.c.y) / ring.ry
    expect(Math.hypot(nx, ny)).toBeCloseTo(1, 3)
  })

  it('판 밖으로 나가는 고리는 판 윗면으로 자른다(자르는 모양이 판 윗면이다)', () => {
    const l = run(map({ dots: [...NAMED, { id: 'far', x: 9.8, y: 0.2 }], query: 'q', reach: { from: 'q', to: 'far' } }))
    expect(l.ring!.clip).toEqual(l.top)
    // 이 고리는 판 한 변의 반(130)보다 크다. 판 밖으로 나간 부분은 그리지 않고, 맞춤도 늘리지 않는다(판의 모양만 본다)
    expect(l.ring!.r).toBeGreaterThan(130)
  })

  it('없는 점을 잇는 고리는 오류이고, 고리가 없으면 ring이 없다', () => {
    expect(() => run(map({ reach: { from: 'q', to: '없음' } }))).toThrow(/reach/)
    expect(run(map()).ring).toBeUndefined()
  })

  it('이름은 고리 선을 되도록 피하고(가벼운 벌점), 이름끼리는 겹치지 않는다', () => {
    const l = run(map({ query: 'q', near: ['c1', 'c2', 'c3'], reach: { from: 'q', to: 'c3' } }))
    const f = mapFlats(l)
    for (let i = 0; i < f.length; i += 1) for (let j = i + 1; j < f.length; j += 1) expect(boxesOverlap(f[i].box, f[j].box)).toBe(false)
  })
})

describe('N5 칸(근사 색인)', () => {
  it('cols × rows: 안쪽 선은 (cols − 1) + (rows − 1)개이고 판 윗면 위에 놓인다', () => {
    const l = run(map({ regions: { cols: 4, rows: 3 } }))
    expect(l.regions!.lines).toHaveLength(3 + 2)
    const xs = l.top.map((p) => p.x)
    const ys = l.top.map((p) => p.y)
    for (const [a, b] of l.regions!.lines)
      for (const p of [a, b]) {
        expect(p.x).toBeGreaterThanOrEqual(Math.min(...xs) - 0.01)
        expect(p.x).toBeLessThanOrEqual(Math.max(...xs) + 0.01)
        expect(p.y).toBeGreaterThanOrEqual(Math.min(...ys) - 0.01)
        expect(p.y).toBeLessThanOrEqual(Math.max(...ys) + 0.01)
      }
  })

  it('켠 칸은 그 칸의 바닥 네모를 판 윗면 높이에 놓은 모양이다', () => {
    const l = run(map({ regions: { cols: 2, rows: 2, lit: [[1, 0]] } }))
    const cell = l.regions!.lit[0]
    // 열 1(바닥 +x 쪽 반), 행 0(바닥 −y 쪽 반)이라 첫 꼭짓점은 바닥 (130, 0)이다
    const z = MAP.h
    const P = (x: number, y: number) => ({ x: fit.ox + (x - y) * 0.866 * fit.k, y: fit.oy + (x + y) * 0.5 * fit.k - z * fit.k })
    expect(cell[0].x).toBeCloseTo(P(130, 0).x, 6)
    expect(cell[0].y).toBeCloseTo(P(130, 0).y, 6)
    expect(cell[2].x).toBeCloseTo(P(260, 130).x, 6)
    expect(cell[2].y).toBeCloseTo(P(260, 130).y, 6)
  })

  it('칸이 8을 넘거나, 켠 칸이 판 밖이면 오류다', () => {
    expect(() => run(map({ regions: { cols: 9, rows: 2 } }))).toThrow(/regions/)
    expect(() => run(map({ regions: { cols: 2, rows: 0 } }))).toThrow(/regions/)
    expect(() => run(map({ regions: { cols: 2, rows: 2, lit: [[2, 0]] } }))).toThrow(/regions/)
  })

  it('칸이 없으면 regions가 없다', () => {
    expect(run(map()).regions).toBeUndefined()
  })
})
