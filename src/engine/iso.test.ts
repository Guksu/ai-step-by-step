import { describe, expect, it } from 'vitest'
import {
  boxPolygons,
  coveredAt,
  fitDrawing,
  hiddenIntervals,
  polygonHitsBox,
  polygonsOverlap,
  project,
  route,
  routeVia,
  sideNormal,
  type Solid,
} from './iso'

describe('project: 바닥 좌표 → 화면', () => {
  const fit = { ox: 100, oy: 50, k: 0.5 }
  it('원점은 (ox, oy)다', () => {
    expect(project({ x: 0, y: 0 }, fit)).toEqual({ x: 100, y: 50 })
  })
  it('+x는 오른쪽 아래, +y는 왼쪽 아래, z는 위로 간다', () => {
    const px = project({ x: 100, y: 0 }, fit)
    expect(px.x).toBeCloseTo(100 + 43.3)
    expect(px.y).toBeCloseTo(75)
    const py = project({ x: 0, y: 100 }, fit)
    expect(py.x).toBeCloseTo(100 - 43.3)
    expect(py.y).toBeCloseTo(75)
    expect(project({ x: 0, y: 0, z: 40 }, fit)).toEqual({ x: 100, y: 30 })
  })
  it('x와 y를 함께 키우면 똑바로 아래로 간다', () => {
    const p = project({ x: 60, y: 60 }, fit)
    expect(p.x).toBeCloseTo(100)
    expect(p.y).toBeCloseTo(80)
  })
  it('바닥의 x축·y축 1만큼은 화면에서 k만큼이다(선의 길이가 축과 상관없다)', () => {
    const a = project({ x: 0, y: 0 }, fit)
    const b = project({ x: 10, y: 0 }, fit)
    const c = project({ x: 0, y: 10 }, fit)
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(5, 2)
    expect(Math.hypot(c.x - a.x, c.y - a.y)).toBeCloseTo(5, 2)
  })
})

describe('상자의 면', () => {
  it('실루엣은 여섯 꼭짓점이고 윗면·왼쪽 앞면·오른쪽 앞면을 낸다', () => {
    const p = boxPolygons({ x0: 0, y0: 0, x1: 10, y1: 20, z0: 0, z1: 5 }, { ox: 0, oy: 0, k: 1 })
    expect(p.silhouette).toHaveLength(6)
    expect(p.top).toHaveLength(4)
    expect(p.front).toHaveLength(4) // +y 면(화면의 왼쪽 앞)
    expect(p.side).toHaveLength(4) // +x 면(화면의 오른쪽 앞)
  })
})

describe('가림: 바닥의 점이 물건 뒤에 숨는가', () => {
  const box: Solid = { kind: 'box', x0: 100, y0: 100, x1: 200, y1: 200, z0: 0, z1: 50 }
  it('물건 바로 뒤(−x·−y 쪽)의 바닥은 높이만큼 가려진다', () => {
    expect(coveredAt({ x: 150, y: 70 }, [box])).toBe(true) // 30 뒤
    expect(coveredAt({ x: 150, y: 40 }, [box])).toBe(false) // 60 뒤라서 높이 50보다 멀다
    expect(coveredAt({ x: 70, y: 150 }, [box])).toBe(true)
  })
  it('물건 앞(+x·+y 쪽)의 바닥은 가려지지 않는다', () => {
    expect(coveredAt({ x: 150, y: 210 }, [box])).toBe(false)
    expect(coveredAt({ x: 210, y: 150 }, [box])).toBe(false)
  })
  it('원기둥도 뒤쪽 바닥을 가린다', () => {
    const cyl: Solid = { kind: 'cylinder', cx: 150, cy: 150, r: 50, z0: 0, z1: 50 }
    expect(coveredAt({ x: 150, y: 80 }, [cyl])).toBe(true)
    expect(coveredAt({ x: 150, y: 220 }, [cyl])).toBe(false)
  })
  it('꺾은선의 가려진 구간을 화면 px로 낸다', () => {
    // y=150 줄을 x 0 → 300으로: 물건 뒤 x 50~100(높이 50만큼)과 몸 아래 100~200이 가려진다
    const hidden = hiddenIntervals({ pts: [{ x: 0, y: 150 }, { x: 300, y: 150 }], solids: [box], k: 2 })
    expect(hidden).toHaveLength(1)
    expect(hidden[0][0]).toBeCloseTo(100, -1)
    expect(hidden[0][1]).toBeCloseTo(400, -1)
  })
})

describe('route: 축에 나란한 꺾은선', () => {
  it('같은 방향으로 나가고 들어가면 Z자, 옆 위치가 같으면 곧은 선이다', () => {
    const z = route({ start: { p: { x: 0, y: 200 }, side: 'top' }, end: { p: { x: 100, y: 40 }, side: 'bottom' } })
    expect(z).toEqual([
      { x: 0, y: 200 },
      { x: 0, y: 120 },
      { x: 100, y: 120 },
      { x: 100, y: 40 },
    ])
    const bent = route({ start: { p: { x: 0, y: 200 }, side: 'top' }, end: { p: { x: 100, y: 40 }, side: 'bottom' }, bend: 150 })
    expect(bent[1]).toEqual({ x: 0, y: 150 })
    const straight = route({ start: { p: { x: 50, y: 200 }, side: 'top' }, end: { p: { x: 50, y: 40 }, side: 'bottom' } })
    expect(straight).toEqual([
      { x: 50, y: 200 },
      { x: 50, y: 40 },
    ])
  })
  it('수직이면 ㄱ자다', () => {
    const l = route({ start: { p: { x: 100, y: 200 }, side: 'top' }, end: { p: { x: 0, y: 30 }, side: 'right' } })
    expect(l).toEqual([
      { x: 100, y: 200 },
      { x: 100, y: 30 },
      { x: 0, y: 30 },
    ])
  })
  it('마주 보면 ㄷ자로 돌아 들어간다(bend는 돌아 나가는 끝이다)', () => {
    const u = route({ start: { p: { x: 300, y: 10 }, side: 'right' }, end: { p: { x: 310, y: 290 }, side: 'right' }, bend: 360 })
    expect(u).toEqual([
      { x: 300, y: 10 },
      { x: 360, y: 10 },
      { x: 360, y: 290 },
      { x: 310, y: 290 },
    ])
  })
  it('도착하는 방향은 도착 변의 바깥 방향의 반대다', () => {
    expect(sideNormal('right')).toEqual({ x: 1, y: 0 })
    expect(sideNormal('top')).toEqual({ x: 0, y: -1 })
  })
})

describe('polygonHitsBox', () => {
  const tri = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 0, y: 100 },
  ]
  it('볼록 다각형과 사각형이 겹치는지', () => {
    expect(polygonHitsBox(tri, { x: 10, y: 10, w: 10, h: 10 })).toBe(true)
    // 빗변 밖(바운딩 상자 안이지만 겹치지 않는다)
    expect(polygonHitsBox(tri, { x: 70, y: 70, w: 20, h: 20 })).toBe(false)
  })
})

describe('fitDrawing: 레슨 단위 맞춤', () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ]
  it('여백 24 안에서 k를 0.8까지 키운다', () => {
    const f = fitDrawing({ width: 400, height: 400, shapes: [{ kind: 'poly', pts: square }], cards: [] })
    expect(f.k).toBeCloseTo(0.8)
    expect(f.ok).toBe(true)
    // 가운데에 둔다
    expect(f.ox + 40).toBeCloseTo(200, 0)
    expect(f.oy + 40).toBeCloseTo(200, 0)
  })
  it('무대가 좁으면 k를 줄이되 0.5 아래로는 내리지 않는다', () => {
    const f = fitDrawing({ width: 112, height: 400, shapes: [{ kind: 'poly', pts: square }], cards: [] })
    expect(f.k).toBeCloseTo(0.64, 2)
    const tiny = fitDrawing({ width: 60, height: 60, shapes: [{ kind: 'poly', pts: square }], cards: [] })
    expect(tiny.k).toBe(0.5)
    expect(tiny.ok).toBe(false)
  })
  it('카드 칸을 피해 자리를 잡는다', () => {
    const card = { x: 0, y: 0, w: 200, h: 400 }
    const f = fitDrawing({ width: 400, height: 400, shapes: [{ kind: 'poly', pts: square }], cards: [card] })
    expect(f.ok).toBe(true)
    expect(f.ox).toBeGreaterThanOrEqual(200)
  })
  it('같은 입력이면 같은 답이라 단계가 바뀌어도 그림이 움직이지 않는다', () => {
    const a = fitDrawing({ width: 500, height: 300, shapes: [{ kind: 'poly', pts: square }], cards: [{ x: 0, y: 200, w: 100, h: 100 }] })
    const b = fitDrawing({ width: 500, height: 300, shapes: [{ kind: 'poly', pts: square }], cards: [{ x: 0, y: 200, w: 100, h: 100 }] })
    expect(a).toEqual(b)
  })
  it('라벨처럼 크기가 px로 정해진 것도 넣어 맞춘다', () => {
    const f = fitDrawing({
      width: 400,
      height: 400,
      shapes: [{ kind: 'poly', pts: square }, { kind: 'rect', at: { x: 50, y: 100 }, dx: -40, dy: 10, w: 80, h: 28 }],
      cards: [],
    })
    expect(f.oy + 100 * f.k + 38).toBeLessThanOrEqual(400 - 24 + 0.01)
  })
})

describe('routeVia: 지나는 점을 거치는 꺾은선', () => {
  it('첫 선분은 나가는 방향, 끝 선분은 들어오는 방향을 따르고, 선분은 모두 축에 나란하다', () => {
    const pts = route2()
    expect(pts).toEqual([
      { x: 175, y: 300 },
      { x: -20, y: 300 },
      { x: -20, y: 85 },
      { x: 90, y: 85 },
      { x: 90, y: 50 },
    ])
    for (let i = 1; i < pts.length; i += 1) expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true)
  })
})

function route2() {
  return routeVia({ start: { p: { x: 175, y: 300 }, side: 'left' }, end: { p: { x: 90, y: 50 }, side: 'bottom' }, via: [{ x: -20, y: 85 }] })
}

describe('polygonsOverlap', () => {
  const sq = (x: number, y: number) => [
    { x, y },
    { x: x + 10, y },
    { x: x + 10, y: y + 10 },
    { x, y: y + 10 },
  ]
  it('떨어진 두 다각형은 겹치지 않고, 틈이 margin보다 작으면 겹친 것으로 본다', () => {
    expect(polygonsOverlap(sq(0, 0), sq(20, 0))).toBe(false)
    expect(polygonsOverlap(sq(0, 0), sq(5, 5))).toBe(true)
    expect(polygonsOverlap(sq(0, 0), sq(14, 0), 6)).toBe(true)
  })
})
