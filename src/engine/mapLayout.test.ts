import { describe, expect, it } from 'vitest'
import { boxesOverlap } from './iso'
import { boxToPoint, insideConvex, labelInk, labelTextAnchor, layoutMap, mapFlats, mapFloor, nearerDot } from './mapLayout'
import type { MapEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })

// 빽빽한 무리 넷(5강 지도와 같은 모양): 무리 안의 점은 서로 0.4~0.9 떨어져 이름 칸보다 가깝다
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

describe('단어 지도의 점 자리', () => {
  it('점은 데이터 좌표 그대로다: 두 점의 바닥 거리는 데이터 거리에 같은 비율을 곱한 값이다(가로·세로 같은 비율)', () => {
    const e = map()
    const p = (d: (typeof DOTS)[number]) => mapFloor({ entity: e, foot, x: d.x, y: d.y })
    const ratio = (a: number, b: number) => Math.hypot(p(DOTS[a]).x - p(DOTS[b]).x, p(DOTS[a]).y - p(DOTS[b]).y) / Math.hypot(DOTS[a].x - DOTS[b].x, DOTS[a].y - DOTS[b].y)
    expect(ratio(0, 1)).toBeCloseTo(ratio(3, 10), 6)
    expect(ratio(6, 12)).toBeCloseTo(ratio(0, 1), 6)
  })

  it('위쪽이 위로 읽히도록 데이터의 y가 크면 판의 뒤쪽(바닥 −y)에 놓는다', () => {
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

describe('단어 지도의 이름(거리는 이름 뒤에 온다)', () => {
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

  it('한 점에서 거의 같은 쪽으로 가는 긴 선 둘(할인 → 유료·무료)이 있어도 이름끼리 겹치지 않는다', () => {
    const e = map({ focus: 'd2', near: ['d1', 'd4', 'd3'], lines: [{ from: 'd2', to: 'd1', text: '0.8' }, { from: 'd2', to: 'd4', text: '2.7' }, { from: 'd2', to: 'd3', text: '3.2' }] })
    expect(overlaps(run(e))).toEqual([])
    expect(overlaps(run(e, 'en'))).toEqual([])
  })

  it('세로 배치의 가장 작은 배율(0.54)에서도 거리를 단 이름끼리 겹치지 않는다. 한 칸씩 밀어서 풀리지 않으면 빠짐없이 찾아본다', () => {
    const e = map({ focus: 'd2', near: ['d1', 'd4', 'd3'], lines: [{ from: 'd2', to: 'd1', text: '0.8' }, { from: 'd2', to: 'd4', text: '2.7' }, { from: 'd2', to: 'd3', text: '3.2' }] })
    const small = { ox: 150, oy: 40, k: 0.54 }
    for (const lang of ['ko', 'en'] as const) {
      const l = layoutMap({ entity: e, foot, fit: small, lang, width: 300, height: 400, avoid: none })
      expect(overlaps(l)).toEqual([])
    }
  })

  it('같은 장면이면 늘 같은 자리다(다시 그려도 이름이 움직이지 않는다)', () => {
    const e = map({ focus: 'a2', near: ['a1', 'a3'], lines: [{ from: 'a2', to: 'a1', text: '0.6' }, { from: 'a2', to: 'a3', text: '1.1' }] })
    expect(JSON.stringify(mapFlats(run(e)))).toBe(JSON.stringify(mapFlats(run(e))))
  })

  it('빈 곳이 있으면 이름은 점 바로 옆(첫 후보)에 붙는다', () => {
    const l = run(map({ dots: [DOTS[0]] }))
    const d = l.dots[0]
    // 첫 후보는 점의 오른쪽이고, 세로 가운데가 같다
    expect(d.label.y + d.label.h / 2).toBeCloseTo(d.c.y, 6)
    expect(d.label.x).toBeGreaterThan(d.c.x)
  })

  it('거리 선의 끝 단어는 이름 뒤에 거리를 달고, 그만큼 이름 칸이 넓다. 보는 단어와 다른 단어에는 거리가 없다', () => {
    const e = map({ focus: 'a2', near: ['a1', 'a3'], lines: [{ from: 'a2', to: 'a1', text: '0.6' }, { from: 'a2', to: 'a3', text: '1.1' }] })
    const l = run(e)
    const by = (id: string) => l.dots.find((d) => d.id === id)!
    expect(by('a1').dist).toBe('0.6')
    expect(by('a3').dist).toBe('1.1')
    expect(by('a2').dist).toBeUndefined()
    expect(by('b1').dist).toBeUndefined()
    const plain = run(map({ focus: 'a2', near: ['a1', 'a3'] }))
    expect(by('a1').label.w).toBeGreaterThan(plain.dots.find((d) => d.id === 'a1')!.label.w)
  })

  it('이름은 자기 점에 가장 가깝고(다른 점은 1px 넘게 더 멀다), 어느 점도 덮지 않는다(두 언어, 선이 있을 때와 없을 때)', () => {
    const lined = map({ focus: 'd2', near: ['d1', 'd4', 'd3'], lines: [{ from: 'd2', to: 'd1', text: '0.8' }, { from: 'd2', to: 'd4', text: '2.7' }, { from: 'd2', to: 'd3', text: '3.2' }] })
    for (const e of [map(), lined])
      for (const lang of ['ko', 'en'] as const) {
        const l = run(e, lang)
        for (const d of l.dots) {
          const ink = labelInk(d.label)
          const own = boxToPoint(ink, d.c)
          for (const o of l.dots) {
            if (o === d) continue
            expect(boxToPoint(ink, o.c), `${lang} ${d.id} → ${o.id}`).toBeGreaterThanOrEqual(own + 1)
            expect(boxesOverlap(ink, { x: o.c.x - o.rx, y: o.c.y - o.ry, w: o.rx * 2, h: o.ry * 2 }), `${lang} ${d.id} 이 ${o.id}를 덮는다`).toBe(false)
          }
        }
      }
  })
})

describe('이름 자리의 판정', () => {
  it('nearerDot: 자기 점보다 가깝거나 거의 같은 거리(2px 안)의 다른 점을 찾는다', () => {
    const box = { x: 10, y: 0, w: 40, h: 16 }
    const own = { x: 4, y: 8 }
    expect(nearerDot({ box, own, others: [{ id: 'far', c: { x: 80, y: 8 } }] })).toBeNull()
    expect(nearerDot({ box, own, others: [{ id: 'close', c: { x: 30, y: 22 } }] })).toBe('close')
    expect(nearerDot({ box, own, others: [{ id: 'tie', c: { x: 56, y: 8 } }] })).toBe('tie')
  })

  it('labelTextAnchor: 글자는 이름 칸에서 자기 점에 가까운 쪽 끝에 붙는다. 실제 글자가 어림보다 좁아도 점에서 멀어지지 않는다', () => {
    const box = { x: 100, y: 0, w: 60, h: 16 }
    // 점이 칸 왼쪽(이름이 점 오른쪽)에 있으면 왼쪽 끝에 붙인다
    expect(labelTextAnchor({ box, own: { x: 92, y: 8 } })).toEqual({ x: 102, anchor: 'start' })
    // 점이 칸 오른쪽(이름이 점 왼쪽)에 있으면 오른쪽 끝에 붙인다
    expect(labelTextAnchor({ box, own: { x: 168, y: 8 } })).toEqual({ x: 158, anchor: 'end' })
    // 점 위·아래 가운데면 가운데에 둔다
    expect(labelTextAnchor({ box, own: { x: 130, y: 24 } })).toEqual({ x: 130, anchor: 'middle' })
    // 점 위·아래지만 칸이 한쪽으로 치우쳤으면 점에 가까운 끝에 붙인다
    expect(labelTextAnchor({ box, own: { x: 106, y: 24 } })).toEqual({ x: 102, anchor: 'start' })
    expect(labelTextAnchor({ box, own: { x: 150, y: -8 } })).toEqual({ x: 158, anchor: 'end' })
  })

  it('insideConvex: 꼭짓점이 시계 방향이든 반대 방향이든 안팎을 같게 판정한다', () => {
    const cw = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]
    const ccw = [...cw].reverse()
    for (const poly of [cw, ccw]) {
      expect(insideConvex(poly, { x: 5, y: 5 }, 0)).toBe(true)
      expect(insideConvex(poly, { x: 11, y: 5 }, 0)).toBe(false)
      // 허용 폭 안이면 변 바깥 1px도 안으로 본다
      expect(insideConvex(poly, { x: 10.5, y: 5 }, 1)).toBe(true)
    }
  })
})

describe('옮겨 가는 점과 처음 자리(6강)', () => {
  it('faint 점은 옅게(dim) 그리고 이름이 없다. 배치 점검의 이름 칸에도 들어가지 않는다', () => {
    const l = run(map({ focus: 'd2', faint: ['a1'] }))
    const a1 = l.dots.find((d) => d.id === 'a1')!
    expect(a1.state).toBe('dim')
    expect(a1.bare).toBe(true)
    expect(a1.label.w).toBe(0)
    expect(mapFlats(l).map((f) => f.id)).not.toContain('maplabel:a1')
    expect(mapFlats(l)).toHaveLength(DOTS.length - 1)
  })

  it('from이 있는 점은 출발 자리까지의 화면 차이(px)를 가진다', () => {
    const dots = [...DOTS, { id: 'm', label: T('섞은 뒤', 'mixed'), x: 4, y: 5, from: { x: 2.0, y: 7.4 } }]
    const l = run(map({ dots, focus: 'm', faint: ['a1'] }))
    const m = l.dots.find((d) => d.id === 'm')!
    const a1 = l.dots.find((d) => d.id === 'a1')!
    expect(m.from!.x).toBeCloseTo(a1.c.x - m.c.x, 6)
    expect(m.from!.y).toBeCloseTo(a1.c.y - m.c.y, 6)
  })

  it('당기는 선(pulls): 옮겨 간 점에서 섞인 단어마다 점 가장자리끼리 잇고, 강도가 클수록 굵게 긋는다. 가장 센 것 하나만 strong이다', () => {
    const dots = [...DOTS, { id: 'm', label: T('섞은 뒤', 'mixed'), x: 4, y: 5, from: { x: 2.0, y: 7.4 } }]
    const pulls = { from: 'm', to: [{ id: 'b1', pct: { ko: 46, en: 44 } }, { id: 'c1', pct: 27 }, { id: 'd1', pct: { ko: 7, en: 0 } }] }
    const l = run(map({ dots, focus: 'm', faint: ['a1'], pulls }))
    const m = l.dots.find((d) => d.id === 'm')!
    expect(l.pulls.map((p) => p.to)).toEqual(['b1', 'c1', 'd1'])
    for (const p of l.pulls) {
      const q = l.dots.find((d) => d.id === p.to)!
      expect(Math.hypot(p.a.x - m.c.x, p.a.y - m.c.y)).toBeCloseTo(m.rx * 0.8 + 1, 6)
      expect(Math.hypot(p.b.x - q.c.x, p.b.y - q.c.y)).toBeCloseTo(q.rx * 0.8 + 1, 6)
    }
    const w = l.pulls.map((p) => p.width)
    expect(w[0]).toBeGreaterThan(w[1])
    expect(w[1]).toBeGreaterThan(w[2])
    expect(w[2]).toBeGreaterThanOrEqual(1)
    expect(l.pulls.filter((p) => p.strong).map((p) => p.to)).toEqual(['b1'])
    expect(run(map({ dots, focus: 'm', faint: ['a1'], pulls }), 'en').pulls).toHaveLength(2)
  })

  it('당기는 선이 있는 두 점 사이의 거리 선은 굵은 당기는 선과 포개지지 않도록 글자만 남기고 긋지 않는다', () => {
    const dots = [...DOTS, { id: 'm', label: T('섞은 뒤', 'mixed'), x: 4, y: 5, from: { x: 2.0, y: 7.4 } }]
    const pulls = { from: 'm', to: [{ id: 'b1', pct: 46 }] }
    const l = run(map({ dots, focus: 'm', pulls, lines: [{ from: 'm', to: 'b1', text: '0.9' }] }))
    expect(l.lines).toHaveLength(0)
    expect(l.dots.find((d) => d.id === 'b1')!.dist).toBe('0.9')
    expect(run(map({ lines: [{ from: 'a1', to: 'b1', text: '1.0' }] })).pulls).toEqual([])
  })
})
