import { describe, expect, it } from 'vitest'
import { boxesOverlap } from './iso'
import { layoutMap, mapFlats, mapFloor } from './mapLayout'
import type { MapEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })

// 빽빽한 무리 넷(5강 지도와 같은 꼴): 무리 안의 점은 서로 0.4~0.9 떨어져 이름 칸보다 가깝다
const DOTS = [
  { id: 'a1', label: T('환불', 'refund'), x: 2.0, y: 7.4 },
  { id: 'a2', label: T('반품', 'return'), x: 2.5, y: 7.8 },
  { id: 'a3', label: T('교환', 'exchange'), x: 1.6, y: 8.4 },
  { id: 'b1', label: T('배송', 'delivery'), x: 6.8, y: 7.6 },
  { id: 'b2', label: T('택배', 'parcel'), x: 7.4, y: 8.2 },
  { id: 'b3', label: T('도착', 'arrive'), x: 7.6, y: 7.1 },
  { id: 'c1', label: T('운동화', 'sneakers'), x: 2.2, y: 2.6 },
  { id: 'c2', label: T('신발', 'shoes'), x: 2.8, y: 2.2 },
  { id: 'c3', label: T('샌들', 'sandals'), x: 3.0, y: 3.0 },
  { id: 'd1', label: T('쿠폰', 'coupon'), x: 7.0, y: 2.6 },
  { id: 'd2', label: T('할인', 'discount'), x: 7.6, y: 2.0 },
  { id: 'd3', label: T('무료', 'free'), x: 6.3, y: 4.9 },
  { id: 'd4', label: T('유료', 'paid'), x: 6.8, y: 4.6 },
]

const map = (over: Partial<MapEntity> = {}): MapEntity => ({
  kind: 'map',
  label: T('지도', 'Map'),
  dots: DOTS,
  domain: { x: [1.6, 7.6], y: [2.0, 8.4] },
  size: 240,
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

const foot = { x0: 0, y0: 0, x1: 240, y1: 240 }
const fit = { ox: 420, oy: 60, k: 0.8 }
const none = { polys: [], boxes: [], lines: [] }
const run = (entity: MapEntity, lang: 'ko' | 'en' = 'ko') => layoutMap({ entity, foot, fit, lang, width: 840, height: 400, avoid: none })

describe('낱말 지도의 점 자리', () => {
  it('점은 데이터 좌표 그대로다: 두 점의 바닥 거리는 데이터 거리에 같은 비율을 곱한 값이다(가로·세로 같은 비율)', () => {
    const e = map()
    const p = (d: (typeof DOTS)[number]) => mapFloor({ entity: e, foot, x: d.x, y: d.y })
    const ratio = (a: number, b: number) => Math.hypot(p(DOTS[a]).x - p(DOTS[b]).x, p(DOTS[a]).y - p(DOTS[b]).y) / Math.hypot(DOTS[a].x - DOTS[b].x, DOTS[a].y - DOTS[b].y)
    expect(ratio(0, 1)).toBeCloseTo(ratio(3, 10), 6)
    expect(ratio(6, 12)).toBeCloseTo(ratio(0, 1), 6)
  })

  it('데이터의 y가 크면 판의 뒤쪽(바닥 −y)이다 — 위가 위로 읽힌다', () => {
    const e = map()
    expect(mapFloor({ entity: e, foot, x: 3, y: 8 }).y).toBeLessThan(mapFloor({ entity: e, foot, x: 3, y: 2 }).y)
  })

  it('이름이 겹쳐 옮겨져도 점은 옮기지 않는다', () => {
    const l = run(map())
    for (const d of l.dots) {
      const f = mapFloor({ entity: map(), foot, x: DOTS.find((x) => x.id === d.id)!.x, y: DOTS.find((x) => x.id === d.id)!.y })
      expect(d.c.x).toBeCloseTo(fit.ox + (f.x - f.y) * 0.866 * fit.k, 6)
    }
  })
})

describe('낱말 지도의 이름과 거리 알약', () => {
  const overlaps = (l: ReturnType<typeof run>) => {
    const f = mapFlats(l)
    const out: string[] = []
    for (let i = 0; i < f.length; i += 1) for (let j = i + 1; j < f.length; j += 1) if (boxesOverlap(f[i].box, f[j].box)) out.push(`${f[i].id} × ${f[j].id}`)
    return out
  }

  it('빽빽한 무리에서도 이름끼리 겹치지 않는다(두 언어)', () => {
    expect(overlaps(run(map()))).toEqual([])
    expect(overlaps(run(map(), 'en'))).toEqual([])
  })

  it('한 점에서 거의 같은 쪽으로 가는 긴 선 둘(할인 → 유료·무료)의 알약과 이름이 서로 겹치지 않는다', () => {
    const e = map({ focus: 'd2', near: ['d1', 'd4', 'd3'], lines: [{ from: 'd2', to: 'd1', text: '0.8' }, { from: 'd2', to: 'd4', text: '2.7' }, { from: 'd2', to: 'd3', text: '3.2' }] })
    expect(overlaps(run(e))).toEqual([])
    expect(overlaps(run(e, 'en'))).toEqual([])
  })

  it('좁은 판(세로 배치 172)·작은 배율에서도 이름과 알약이 겹치지 않는다 — 한 칸씩 밀어서 풀리지 않으면 빠짐없이 찾아본다', () => {
    const e = map({ size: 172, focus: 'd2', near: ['d1', 'd4', 'd3'], lines: [{ from: 'd2', to: 'd1', text: '0.8' }, { from: 'd2', to: 'd4', text: '2.7' }, { from: 'd2', to: 'd3', text: '3.2' }] })
    const small = { ox: 150, oy: 40, k: 0.6 }
    for (const lang of ['ko', 'en'] as const) {
      const l = layoutMap({ entity: e, foot: { x0: 0, y0: 0, x1: 172, y1: 172 }, fit: small, lang, width: 300, height: 400, avoid: none })
      expect(overlaps(l)).toEqual([])
    }
  })

  it('같은 장면은 늘 같은 자리(다시 그려도 이름이 움직이지 않는다)', () => {
    const e = map({ focus: 'a2', near: ['a1', 'a3'], lines: [{ from: 'a2', to: 'a1', text: '0.6' }, { from: 'a2', to: 'a3', text: '1.1' }] })
    expect(JSON.stringify(mapFlats(run(e)))).toBe(JSON.stringify(mapFlats(run(e))))
  })

  it('빈자리가 있으면 이름은 점 바로 옆(첫 후보)에 붙는다', () => {
    const l = run(map({ dots: [DOTS[0]] }))
    const d = l.dots[0]
    // 첫 후보: 점의 오른쪽, 세로 가운데가 같다
    expect(d.label.y + d.label.h / 2).toBeCloseTo(d.c.y, 6)
    expect(d.label.x).toBeGreaterThan(d.c.x)
  })
})
