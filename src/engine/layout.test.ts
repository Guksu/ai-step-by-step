import { describe, expect, it } from 'vitest'
import {
  GRID,
  boxesOverlap,
  distanceToEdge,
  segmentHitsBox,
  cellCenter,
  cellCorner,
  layoutScene,
  linkGeometry,
  modeFor,
  placeLabel,
  pointOnLink,
} from './layout'
import { textWidth, wrapText } from './measure'
import type { Scene } from './types'

describe('modeFor', () => {
  // 560~599에서는 말풍선·모델·후보 막대가 한 줄에 들어가지 않아 선이 부품을 가로지른다 — 그 폭은 세로 배치로
  it('폭 600 이상은 wide, 그 아래는 tall', () => {
    expect(modeFor(599)).toBe('tall')
    expect(modeFor(600)).toBe('wide')
    expect(modeFor(1200)).toBe('wide')
  })
})

describe('격자 → 픽셀', () => {
  it('wide는 12열 × 6행', () => {
    expect(GRID.wide).toEqual({ cols: 12, rows: 6 })
    expect(cellCenter({ cell: [0, 0], mode: 'wide', width: 1200, height: 600 })).toEqual({ x: 50, y: 50 })
    expect(cellCenter({ cell: [11, 5], mode: 'wide', width: 1200, height: 600 })).toEqual({ x: 1150, y: 550 })
    expect(cellCorner({ cell: [3, 2], mode: 'wide', width: 1200, height: 600 })).toEqual({ x: 300, y: 200 })
  })

  it('tall은 6열 × 10행', () => {
    expect(GRID.tall).toEqual({ cols: 6, rows: 10 })
    expect(cellCenter({ cell: [5, 9], mode: 'tall', width: 600, height: 1000 })).toEqual({ x: 550, y: 950 })
    expect(cellCorner({ cell: [1, 1], mode: 'tall', width: 600, height: 1000 })).toEqual({ x: 100, y: 100 })
  })

  it('소수 칸은 칸 사이에 놓인다', () => {
    expect(cellCenter({ cell: [0.5, 0], mode: 'wide', width: 1200, height: 600 })).toEqual({ x: 100, y: 50 })
  })
})

describe('선의 경로', () => {
  const a = { x: 0, y: 0, w: 100, h: 100 }
  const b = { x: 300, y: 0, w: 100, h: 100 }

  it('두 상자의 가장자리 사이를 잇는다 — 화살촉 끝은 도착 부품의 변 위에', () => {
    const g = linkGeometry({ from: a, to: b, offset: 0, gap: 4 })
    expect(g.x1).toBeCloseTo(104)
    expect(g.x2).toBeCloseTo(300)
    expect(g.y1).toBeCloseTo(50)
    expect(g.y2).toBeCloseTo(50)
    expect(g.length).toBeCloseTo(196)
    expect(distanceToEdge({ p: { x: g.x2, y: g.y2 }, box: b })).toBeCloseTo(0)
  })

  it('anchor: top·bottom·left·right는 그 변의 가운데', () => {
    const below = { x: 0, y: 300, w: 100, h: 100 }
    const g = linkGeometry({ from: below, to: a, fromAnchor: 'top', toAnchor: 'bottom', gap: 0 })
    expect([g.x1, g.y1, g.x2, g.y2]).toEqual([50, 300, 50, 100])
    const h = linkGeometry({ from: a, to: b, fromAnchor: 'right', toAnchor: 'left', gap: 0 })
    expect([h.x1, h.y1, h.x2, h.y2]).toEqual([100, 50, 300, 50])
  })

  it('anchor: content-end는 띠의 채워진 끝, 상대가 있는 쪽의 변', () => {
    const strip = { x: 100, y: 0, w: 300, h: 30 }
    const model = { x: 100, y: 200, w: 100, h: 80 }
    const g = linkGeometry({ from: model, to: strip, toAnchor: 'content-end', toContentEnd: 120, gap: 0 })
    expect(g.x2).toBeCloseTo(220)
    expect(g.y2).toBeCloseTo(30)
    // auto 쪽 끝은 그 점을 향해 나간다
    expect(g.y1).toBeCloseTo(200)
  })

  it('한쪽만 auto면 그 끝은 정해진 점을 향한 변에서 나간다', () => {
    const g = linkGeometry({ from: a, to: { x: 300, y: 300, w: 100, h: 100 }, toAnchor: 'top', gap: 0 })
    expect(g.x2).toBe(350)
    expect(g.y2).toBe(300)
    expect(distanceToEdge({ p: { x: g.x1, y: g.y1 }, box: a })).toBeCloseTo(0)
  })

  it('세로로 놓이면 위아래 가장자리에서 시작한다', () => {
    const g = linkGeometry({ from: a, to: { x: 0, y: 300, w: 100, h: 100 }, offset: 0, gap: 0 })
    expect(g.y1).toBeCloseTo(100)
    expect(g.y2).toBeCloseTo(300)
  })

  it('offset은 선을 진행 방향의 수직으로 민다', () => {
    const g = linkGeometry({ from: a, to: b, offset: 10, gap: 0 })
    expect(g.y1).toBeCloseTo(60)
    expect(g.y2).toBeCloseTo(60)
  })

  it('선 위의 점: 가는 길은 출발점에서, 오는 길은 끝에서 잰다', () => {
    const g = linkGeometry({ from: a, to: b, offset: 0, gap: 0 })
    expect(pointOnLink({ geom: g, dist: 0, back: false })).toEqual({ x: 100, y: 50 })
    expect(pointOnLink({ geom: g, dist: 50, back: false })).toEqual({ x: 150, y: 50 })
    expect(pointOnLink({ geom: g, dist: 50, back: true })).toEqual({ x: 250, y: 50 })
    // 길이를 넘으면 끝에 머문다
    expect(pointOnLink({ geom: g, dist: 999, back: false })).toEqual({ x: 300, y: 50 })
  })
})

describe('segmentHitsBox', () => {
  const box = { x: 100, y: 100, w: 50, h: 50 }
  it('사각형을 가로지르는 선분', () => {
    expect(segmentHitsBox({ a: { x: 0, y: 125 }, b: { x: 300, y: 125 }, box })).toBe(true)
    expect(segmentHitsBox({ a: { x: 0, y: 0 }, b: { x: 300, y: 300 }, box })).toBe(true)
  })
  it('비켜 가거나 닿기 전에 끝나는 선분', () => {
    expect(segmentHitsBox({ a: { x: 0, y: 90 }, b: { x: 300, y: 90 }, box })).toBe(false)
    expect(segmentHitsBox({ a: { x: 0, y: 125 }, b: { x: 99, y: 125 }, box })).toBe(false)
    // 안쪽으로 줄이면 변에 닿는 정도는 지나가는 것이 아니다
    expect(segmentHitsBox({ a: { x: 0, y: 100.5 }, b: { x: 300, y: 100.5 }, box, inset: 1 })).toBe(false)
  })
})

describe('placeLabel', () => {
  it('가운데가 비어 있으면 가운데 옆에 둔다', () => {
    const geom = linkGeometry({ from: { x: 0, y: 0, w: 10, h: 10 }, to: { x: 400, y: 0, w: 10, h: 10 }, offset: 0, gap: 0 })
    const box = placeLabel({ geom, size: { w: 60, h: 18 }, obstacles: [], bounds: { w: 600, h: 300 } })
    expect(box.x + box.w / 2).toBeCloseTo(205, 0)
    expect(boxesOverlap(box, { x: 0, y: 4.5, w: 600, h: 1 })).toBe(false) // 선과 겹치지 않는다
  })

  it('가운데에 장애물이 있으면 피한다', () => {
    const geom = linkGeometry({ from: { x: 0, y: 100, w: 10, h: 10 }, to: { x: 400, y: 100, w: 10, h: 10 }, offset: 0, gap: 0 })
    const obstacle = { x: 150, y: 60, w: 120, h: 100 }
    const box = placeLabel({ geom, size: { w: 60, h: 18 }, obstacles: [obstacle], bounds: { w: 600, h: 300 } })
    expect(boxesOverlap(box, obstacle)).toBe(false)
  })
})

describe('글 너비 어림', () => {
  it('한글은 라틴보다 넓다', () => {
    expect(textWidth({ text: '가나다', size: 13 })).toBeGreaterThan(textWidth({ text: 'abc', size: 13 }))
  })

  it('wrapText는 최대 폭 안에서 띄어쓰기로 줄을 바꾼다', () => {
    const lines = wrapText({ text: '조금 매워요. 덜 맵게도 해 드려요.', size: 13, maxWidth: 80 })
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(textWidth({ text: line, size: 13 })).toBeLessThanOrEqual(80)
  })

  it('한 낱말이 폭보다 길면 글자 단위로 자른다', () => {
    const lines = wrapText({ text: 'aaaaaaaaaaaaaaaaaaaaaaaa', size: 13, maxWidth: 40 })
    expect(lines.length).toBeGreaterThan(1)
  })
})

describe('layoutScene', () => {
  const scene: Scene = {
    entities: {
      phone: { kind: 'device', label: { ko: '손님', en: 'Guest' }, at: { wide: [1, 2.5], tall: [1, 1.5] } },
      model: {
        kind: 'card',
        icon: 'model',
        label: { ko: '모델', en: 'Model' },
        role: 'model',
        at: { wide: [10, 2.5], tall: [1, 7] },
      },
    },
    links: { up: { from: 'phone', to: 'model', label: { ko: '읽을 글', en: 'input' } }, down: { from: 'model', to: 'phone' } },
    flows: [],
  }

  it('부품마다 상자, 선마다 경로를 낸다. 마주 보는 두 선은 서로 비켜 선다', () => {
    const l = layoutScene({ scene, lang: 'ko', width: 800, height: 480 })
    expect(l.mode).toBe('wide')
    expect(Object.keys(l.boxes)).toEqual(['phone', 'model'])
    const up = l.links.up
    const down = l.links.down
    expect(up.length).toBeGreaterThan(300)
    expect(Math.abs(up.y1 - down.y2)).toBeGreaterThan(8)
    // 휴대폰의 선은 아래 이름이 아니라 몸에 닿는다
    expect(l.boxes.phone.anchor.h).toBe(112)
    expect(up.label).toBeDefined()
    expect(l.links.down.label).toBeUndefined()
  })

  it('상자는 무대 밖으로 나가지 않는다', () => {
    const l = layoutScene({ scene, lang: 'ko', width: 340, height: 520 })
    for (const box of Object.values(l.boxes)) {
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.w).toBeLessThanOrEqual(340)
    }
  })
})
