// 엔진 묶음 2b: 바닥 영역(N6)과 배지(N7). 24강 MCP가 처음 쓴다
import { describe, expect, it } from 'vitest'
import { liftOf } from './buildIn'
import { zoneFloor } from './iso'
import { BADGE, badgesOf, fitInputs, layoutScene, thingGeom } from './layout'
import type { CardEntity, Link, Scene, StripEntity, ZoneEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const fit = { ox: 400, oy: 200, k: 1 }

const zone = (over: Partial<ZoneEntity> = {}): ZoneEntity => ({
  kind: 'zone',
  label: T('주문 서버', 'Orders server'),
  shortLabel: T('주문', 'Orders'),
  size: { wide: [260, 220], tall: [220, 180] },
  role: 'tool',
  at: { wide: [100, 100], tall: [0, 0] },
  inside: ['a'],
  ...over,
})
const card = (over: Partial<CardEntity> = {}): CardEntity => ({ kind: 'card', icon: 'tool', label: T('주문 조회', 'Order lookup'), role: 'tool', at: { wide: [130, 130], tall: [20, 20] }, ...over })
const strip: StripEntity = {
  kind: 'strip',
  title: T('받는 글', 'Input'),
  segments: [{ id: 'a', label: T('안내', 'Notes'), size: 10, role: 'system' }],
  at: { wide: [-300, 160], tall: [-300, 160] },
  legendAt: { wide: [8, 0.2], tall: [0.1, 0.1] },
  width: 200,
}

describe('바닥 영역(N6)', () => {
  it('바닥에 눕힌 둥근 네모다. 높이는 0이고, 바닥 범위 안에 있고, 모서리를 깎는다', () => {
    const pts = zoneFloor({ foot: { x0: 0, y0: 0, x1: 100, y1: 80 }, r: 12 })
    expect(pts.length).toBeGreaterThan(8)
    for (const p of pts) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-9)
      expect(p.x).toBeLessThanOrEqual(100 + 1e-9)
      expect(p.y).toBeGreaterThanOrEqual(-1e-9)
      expect(p.y).toBeLessThanOrEqual(80 + 1e-9)
    }
    // 꼭짓점(0, 0)은 깎여 없다
    expect(pts.some((p) => p.x === 0 && p.y === 0)).toBe(false)
  })

  it('몸이 없고 높이가 0이며, 밑면은 at + size다(배치마다)', () => {
    const g = thingGeom({ entity: zone(), mode: 'wide', lang: 'ko' })
    expect(g.solids).toEqual([])
    expect(g.h).toBe(0)
    expect(g.foot).toEqual({ x0: 100, y0: 100, x1: 360, y1: 320 })
    expect(thingGeom({ entity: zone(), mode: 'tall', lang: 'ko' }).foot).toEqual({ x0: 0, y0: 0, x1: 220, y1: 180 })
  })

  it('내려앉지 않는다(높이가 0이라 나타나기만 한다)', () => {
    expect(liftOf({ kind: 'zone', ghost: false })).toBe(0)
  })

  it('선을 가리지 않고, 그리는 순서에서 맨 앞(가장 아래)이다', () => {
    const scene: Scene = {
      entities: { z: zone({ at: { wide: [0, 0], tall: [0, 0] }, size: [300, 300] }), a: card({ at: { wide: [-200, 120], tall: [-200, 120] } }), b: card({ at: { wide: [400, 120], tall: [400, 120] } }) },
      links: { ab: { from: 'a', to: 'b' } as Link },
      flows: [],
    }
    const l = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit })
    const without = layoutScene({ scene: { ...scene, entities: { a: scene.entities.a, b: scene.entities.b } }, lang: 'ko', width: 900, height: 500, fit })
    expect(l.links.ab.hidden).toEqual(without.links.ab.hidden)
    expect(l.order[0]).toBe('z')
  })

  it('이름 라벨은 좁은 배치에서 짧은 이름을 쓴다', () => {
    const scene: Scene = { entities: { z: zone() }, links: {}, flows: [] }
    expect(layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit }).things.z.pill?.text).toBe('주문 서버')
    expect(layoutScene({ scene, lang: 'ko', width: 400, height: 700, fit }).things.z.pill?.text).toBe('주문')
  })

  it('맞춤에 영역의 바닥 범위가 들어간다', () => {
    const scene: Scene = { entities: { z: zone() }, links: {}, flows: [] }
    const { shapes } = fitInputs({ scenes: [scene], width: 900, height: 500 })
    expect(shapes.some((s) => s.name === 'z')).toBe(true)
  })
})

describe('배지(N7)', () => {
  it('sub와 tags는 under 배지로 옮겨 읽는다', () => {
    const e = card({ sub: T('부제', 'Note'), tags: [{ text: T('태그', 'Tag'), tone: 'good' }], badges: [{ text: T('도구 ×3', '×3 tools') }] })
    expect(badgesOf(e)).toEqual([
      { text: T('도구 ×3', '×3 tools'), place: 'roof' },
      { text: T('부제', 'Note'), place: 'under' },
      { text: T('태그', 'Tag'), place: 'under', tone: 'good' },
    ])
    expect(badgesOf(card())).toEqual([])
  })

  it('지붕 배지는 지붕의 뒤 꼭짓점(화면에서 가장 높은 곳) 위 가운데에 두고, 몸과 겹치지 않는다', () => {
    const scene: Scene = { entities: { a: card({ badges: [{ text: T('도구 ×3', '×3 tools'), mono: true }] }) }, links: {}, flows: [] }
    const l = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit })
    const b = l.things.a.badges![0]
    expect(b.text).toBe('도구 ×3')
    expect(b.place).toBe('roof')
    expect(b.mono).toBe(true)
    expect(b.box.h).toBe(BADGE.h)
    const top = Math.min(...l.things.a.outlines.flat().map((p) => p.y))
    const g = l.things.a.geom
    const apex = { x: 400 + (g.foot.x0 - g.foot.y0) * 0.866, y: 200 + (g.foot.x0 + g.foot.y0) * 0.5 - g.h }
    expect(apex.y).toBeCloseTo(top, 5)
    expect(b.box.y + b.box.h).toBe(apex.y - BADGE.gap)
    expect(b.box.x + b.box.w / 2).toBeCloseTo(apex.x, 5)
  })

  it('under 배지는 이름 라벨 바로 아래에 둔다', () => {
    const scene: Scene = { entities: { a: card({ badges: [{ text: T('예시', 'Sample'), place: 'under' }] }) }, links: {}, flows: [] }
    const t = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit }).things.a
    const b = t.badges![0]
    expect(b.box.y).toBeGreaterThanOrEqual(t.pill!.box.y + t.pill!.box.h)
    expect(b.box.x + b.box.w / 2).toBeCloseTo(t.pill!.box.x + t.pill!.box.w / 2, 5)
  })

  it('under 배지가 여럿이면 row씩 내려간다(설명 줄, 태그, 배지 차례)', () => {
    const scene: Scene = { entities: { a: card({ sub: T('부제', 'Note'), badges: [{ text: T('예시', 'Sample'), place: 'under' }] }) }, links: {}, flows: [] }
    const b = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit }).things.a.badges!
    expect(b.map((x) => x.text)).toEqual(['예시', '부제'])
    expect(b[1].box.y - b[0].box.y).toBe(BADGE.row)
  })

  it('배지는 맞춤에 들어가고(두 언어 가운데 넓은 쪽), 선 이름이 배지를 피한다', () => {
    const scene: Scene = {
      entities: { s: strip, a: card({ badges: [{ text: T('도구 ×3', '×3 tools') }] }) },
      links: { sa: { from: 's', to: 'a', label: T('실행', 'run') } as Link },
      flows: [],
    }
    const { shapes } = fitInputs({ scenes: [scene], width: 900, height: 500 })
    expect(shapes.some((s) => s.name === 'badge:a:0')).toBe(true)
    const l = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit })
    const lb = l.links.sa.label?.box
    const bb = l.things.a.badges![0].box
    expect(lb).toBeDefined()
    if (lb) expect(lb.x + lb.w <= bb.x || bb.x + bb.w <= lb.x || lb.y + lb.h <= bb.y || bb.y + bb.h <= lb.y).toBe(true)
  })
})
