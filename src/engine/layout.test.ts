import { describe, expect, it } from 'vitest'
import {
  GRID,
  THING,
  cellCorner,
  fitInputs,
  fitScenes,
  bridgePoints,
  isHiddenAt,
  layoutCards,
  layoutScene,
  linkFloor,
  modeFor,
  pointAlong,
  stripParts,
  thingGeom,
} from './layout'
import { boxPolygons, polygonHitsBox, polygonsOverlap } from './iso'
import { textWidth, wrapText } from './measure'
import type { BubbleEntity, CardEntity, DeviceEntity, Link, Scene, StackEntity, StripEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })

const strip = (over: Partial<StripEntity> = {}): StripEntity => ({
  kind: 'strip',
  title: T('받는 글', 'Input'),
  segments: [
    { id: 'notes', label: T('안내', 'Notes'), size: 820, role: 'system' },
    { id: 'past', label: T('지난 대화', 'Past'), size: 371, role: 'data' },
    { id: 'question', label: T('질문', 'Question'), size: { ko: 9, en: 11 }, role: 'user' },
  ],
  at: { wide: [0, 0], tall: [0, 0] },
  legendAt: { wide: [8, 0.2], tall: [0.1, 0.1] },
  width: 380,
  ...over,
})
const model: CardEntity = { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: { wide: [300, 200], tall: [60, 160] } }
const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: { wide: [-150, 200], tall: [180, 260] } }

describe('modeFor와 격자', () => {
  it('폭 600 이상은 wide, 그 아래는 tall', () => {
    expect(modeFor(599)).toBe('tall')
    expect(modeFor(600)).toBe('wide')
  })
  it('카드의 격자: wide 12×6, tall 6×10', () => {
    expect(GRID.wide).toEqual({ cols: 12, rows: 6 })
    expect(GRID.tall).toEqual({ cols: 6, rows: 10 })
    expect(cellCorner({ cell: [3, 2], mode: 'wide', width: 1200, height: 600 })).toEqual({ x: 300, y: 200 })
    expect(cellCorner({ cell: [0.5, 1], mode: 'tall', width: 600, height: 1000 })).toEqual({ x: 50, y: 100 })
  })
})

describe('띠의 구간', () => {
  it('큰 구간끼리는 비율이 그대로다(작은 구간이 자리를 빼앗지 않는다)', () => {
    const parts = stripParts({ entity: strip(), lang: 'ko', length: 260 })
    const w = (id: string) => parts.find((p) => p.id === id)!
    expect((w('notes').x1 - w('notes').x0) / (w('past').x1 - w('past').x0)).toBeCloseTo(820 / 371, 1)
  })

  it('비율대로 나누되 아주 작은 구간도 최소 길이를 받고, 합은 띠 길이다', () => {
    const parts = stripParts({ entity: strip(), lang: 'ko', length: 380 })
    expect(parts.map((p) => p.id)).toEqual(['notes', 'past', 'question'])
    const q = parts[2]
    expect(q.x1 - q.x0).toBeGreaterThanOrEqual(THING.strip.minSeg)
    expect(parts[parts.length - 1].x1).toBeCloseTo(380)
    expect(parts[0].x1 - parts[0].x0).toBeGreaterThan(parts[1].x1 - parts[1].x0)
  })
  it('창이 없는 띠도 구간의 옅은 면(tone)을 그대로 넘긴다(4강 규칙 구간). 창이 있는 띠만 넘겼을 때는 범례만 옅고 띠는 짙었다', () => {
    const e = strip({ segments: [...strip().segments, { id: 'rule', label: T('규칙', 'Rule'), size: 40, role: 'system', tone: 'light' }] })
    const parts = stripParts({ entity: e, lang: 'ko', length: 340 })
    expect(parts.find((p) => p.id === 'rule')!.tone).toBe('light')
    expect(parts.find((p) => p.id === 'notes')!.tone).toBeUndefined()
  })
  it('작은 구간도 수가 늘면 함께 자란다(9단계 답 길이)', () => {
    const widths = [20, 40, 120, 250, 430].map((n) => {
      const e = strip({ segments: [...strip().segments, { id: 'answer', label: T('답', 'Answer'), size: n, role: 'model' }] })
      const a = stripParts({ entity: e, lang: 'ko', length: 340 }).find((p) => p.id === 'answer')!
      return a.x1 - a.x0
    })
    for (let i = 1; i < widths.length; i += 1) expect(widths[i]).toBeGreaterThan(widths[i - 1] + 1)
  })

  it('언어마다 다른 토큰 수를 쓴다', () => {
    expect(stripParts({ entity: strip(), lang: 'en', length: 380 })[2].size).toBe(11)
    expect(stripParts({ entity: strip(), lang: 'ko', length: 380 })[2].size).toBe(9)
  })
})

describe('선의 끝점(anchor)과 경로', () => {
  const geom = (e: StripEntity | CardEntity | DeviceEntity, mode: 'wide' | 'tall' = 'wide') => thingGeom({ entity: e, mode, lang: 'ko' })

  it('{ segment }는 그 구간의 앞 변(bottom) 가운데에 닿는다', () => {
    const s = geom(strip())
    const q = s.parts!.find((p) => p.id === 'question')!
    const link: Link = { from: 'model', to: 'window', fromAnchor: 'top', toAnchor: { segment: 'question' } }
    const { pts, toSide } = linkFloor({ link, from: geom(model), to: s, mode: 'wide' })
    const end = pts[pts.length - 1]
    expect(toSide).toBe('bottom')
    expect(end.x).toBeCloseTo((q.x0 + q.x1) / 2)
    expect(end.y).toBeCloseTo(s.foot.y1)
  })

  it('{ segment, at }은 구간 안의 그 비율 자리에 닿는다(15강: 한 구간에 두 선이 닿을 때 끝점을 떼어 놓는다). at이 없으면 가운데다', () => {
    const s = geom(strip())
    const q = s.parts!.find((p) => p.id === 'question')!
    const link: Link = { from: 'model', to: 'window', fromAnchor: 'top', toAnchor: { segment: 'question', at: 0.2 } }
    const end = linkFloor({ link, from: geom(model), to: s, mode: 'wide' }).pts.at(-1)!
    expect(end.x).toBeCloseTo(q.x0 + (q.x1 - q.x0) * 0.2)
    expect(end.y).toBeCloseTo(s.foot.y1)
  })

  it('다리 선의 { segment, at, across }는 구간 지붕의 그 자리다(across는 0이 뒤, 1이 앞이고 없으면 가운데)', () => {
    const s = geom(strip())
    const q = s.parts!.find((p) => p.id === 'question')!
    const bridge = (toAnchor: Link['toAnchor']) => bridgePoints({ link: { from: 'model', to: 'window', fromAnchor: { roof: 0.5 }, toAnchor, over: 30 }, from: geom(model), to: s, mode: 'wide' }).at(-1)!
    const plain = bridge({ segment: 'question' })
    expect(plain.x).toBeCloseTo((q.x0 + q.x1) / 2)
    expect(plain.y).toBeCloseTo((s.foot.y0 + s.foot.y1) / 2)
    const moved = bridge({ segment: 'question', at: 0.8, across: 0.9 })
    expect(moved.x).toBeCloseTo(q.x0 + (q.x1 - q.x0) * 0.8)
    expect(moved.y).toBeCloseTo(s.foot.y0 + (s.foot.y1 - s.foot.y0) * 0.9)
  })

  it('content-end는 띠의 끝 변(right)에 닿는다', () => {
    const s = geom(strip())
    const link: Link = { from: 'model', to: 'window', fromAnchor: { side: 'top', at: 0.8 }, toAnchor: 'content-end' }
    const { pts, toSide } = linkFloor({ link, from: geom(model), to: s, mode: 'wide' })
    expect(toSide).toBe('right')
    expect(pts[pts.length - 1].x).toBeCloseTo(s.foot.x1)
  })

  it('끝점은 배치마다 다르게 줄 수 있다({ wide, tall })', () => {
    const link: Link = { from: 'model', to: 'phone', fromAnchor: { wide: 'left', tall: { side: 'right', at: 0.5 } }, toAnchor: 'right' }
    const wide = linkFloor({ link, from: geom(model), to: geom(phone), mode: 'wide' })
    const tall = linkFloor({ link, from: geom(model, 'tall'), to: geom(phone, 'tall'), mode: 'tall' })
    expect(wide.fromSide).toBe('left')
    expect(tall.fromSide).toBe('right')
  })

  it('auto 도착은 보이는 변(bottom·right)에서 고른다', () => {
    const link: Link = { from: 'phone', to: 'model' }
    const { toSide } = linkFloor({ link, from: geom(phone), to: geom(model), mode: 'wide' })
    expect(['bottom', 'right']).toContain(toSide)
  })

  it('선분은 모두 x축이나 y축에 나란하다(via를 거쳐도)', () => {
    const link: Link = { from: 'phone', to: 'window', fromAnchor: { side: 'left', at: 0.5 }, toAnchor: { segment: 'question' }, via: { tall: [[-30, 90]] } }
    const { pts } = linkFloor({ link, from: geom(phone, 'tall'), to: geom(strip(), 'tall'), mode: 'tall' })
    expect(pts.length).toBeGreaterThan(3)
    for (let i = 1; i < pts.length; i += 1) expect(pts[i].x === pts[i - 1].x || pts[i].y === pts[i - 1].y).toBe(true)
  })
})

const scene: Scene = {
  entities: {
    phone,
    model,
    window: strip(),
    ask: { kind: 'bubble', from: 'user', name: T('고객', 'Customer'), text: T('환불 며칠까지 돼요?', 'Refund days?'), at: { wide: [0.2, 4], tall: [0.1, 6.5] } } as BubbleEntity,
  },
  links: {
    write: { from: 'model', to: 'phone', fromAnchor: 'left', toAnchor: 'right', label: T('답 토큰', 'answer') },
  },
  flows: [],
}

describe('layoutScene', () => {
  const fit = fitScenes({ scenes: [scene], width: 900, height: 540 })
  const l = layoutScene({ scene, lang: 'ko', width: 900, height: 540, fit })

  it('물건은 앞 모서리(x + y)가 작은 것부터 그린다', () => {
    const depths = l.order.map((id) => l.things[id].depth)
    expect([...depths].sort((a, b) => a - b)).toEqual(depths)
    expect(l.order[l.order.length - 1]).toBe('model')
  })

  it('선의 가려진 구간: 모델의 뒤(left 변)에서 나가는 선은 처음이 모델에 가려진다', () => {
    const w = l.links.write
    expect(w.hidden.length).toBeGreaterThan(0)
    expect(w.hidden[0][0]).toBeCloseTo(0, 0)
    expect(isHiddenAt(w, 1)).toBe(true)
    expect(isHiddenAt(w, w.length - 2)).toBe(false)
    expect(w.visible).toBeGreaterThan(0.6)
  })

  it('선 위의 점은 꺾은선을 따라간다', () => {
    const w = l.links.write
    expect(pointAlong({ link: w, dist: 0 })).toMatchObject(w.pts[0])
    expect(pointAlong({ link: w, dist: w.length })).toMatchObject(w.pts[w.pts.length - 1])
  })

  it('이름 라벨은 물건 아래에 두고, 띠에는 이름 라벨 대신 범례 카드를 둔다', () => {
    expect(l.things.phone.pill?.text).toBe('고객')
    expect(l.things.window.pill).toBeUndefined()
    expect(l.cards['window:legend']).toBeDefined()
  })

  it('맞춤은 같은 장면 목록이면 같다(단계가 바뀌어도 그림이 움직이지 않는다)', () => {
    expect(fitScenes({ scenes: [scene], width: 900, height: 540 })).toEqual(fit)
    expect(fit.k).toBeGreaterThanOrEqual(0.5)
    expect(fit.k).toBeLessThanOrEqual(0.8)
  })
})

describe('다리 선(over): 물건 위로 넘어가 지붕에 내려앉는다', () => {
  const bridged: Scene = {
    entities: { window: strip(), model },
    links: {
      read: { from: 'window', to: 'model', fromAnchor: { roof: 0.9 }, toAnchor: { roof: 0.3 }, over: 40 },
      append: { from: 'model', to: 'window', fromAnchor: { roof: 0.75 }, toAnchor: { segment: 'question' }, over: 40 },
    },
    flows: [],
  }
  const fit = fitScenes({ scenes: [bridged], width: 900, height: 540 })
  const l = layoutScene({ scene: bridged, lang: 'ko', width: 900, height: 540, fit })

  it('올라가고, 건너고, 내려가는 네 점이다. 오르고 내리는 선분은 화면에서 곧게 세로다', () => {
    const r = l.links.read
    expect(r.over).toBe(true)
    expect(r.pts).toHaveLength(4)
    expect(r.pts[1].x).toBeCloseTo(r.pts[0].x, 6)
    expect(r.pts[1].y).toBeLessThan(r.pts[0].y)
    expect(r.pts[3].x).toBeCloseTo(r.pts[2].x, 6)
    expect(r.pts[3].y).toBeGreaterThan(r.pts[2].y)
  })

  it('물건 위에 그리므로 가려진 구간이 없고 바닥 꺾은선도 없다', () => {
    expect(l.links.read.hidden).toEqual([])
    expect(l.links.read.visible).toBe(1)
    expect(l.links.read.floor).toEqual([])
  })

  it('끝점은 지붕이다: 모델 지붕(높이 70)과 띠 질문 구간의 지붕(높이 26) 바로 위', () => {
    const m = l.things.model.geom.foot
    const roof = { x: m.x0 + (m.x1 - m.x0) * 0.3, y: (m.y0 + m.y1) / 2, z: THING.card.h }
    const P = (q: { x: number; y: number; z: number }) => ({ x: fit.ox + (q.x - q.y) * 0.866 * fit.k, y: fit.oy + (q.x + q.y) * 0.5 * fit.k - q.z * fit.k })
    const end = l.links.read.pts[3]
    expect(end.x).toBeCloseTo(P(roof).x, 4)
    // 둥근 테두리만큼 조금 위에서 멈춘다
    expect(P(roof).y - end.y).toBeGreaterThan(0)
    expect(P(roof).y - end.y).toBeLessThan(12)
    const q = l.things.window.geom.parts!.find((p) => p.id === 'question')!
    const s = l.things.window.geom.foot
    const qRoof = P({ x: (q.x0 + q.x1) / 2, y: (s.y0 + s.y1) / 2, z: THING.strip.h })
    expect(l.links.append.pts[3].x).toBeCloseTo(qRoof.x, 4)
  })

  it('다리의 높이는 두 끝 가운데 높은 쪽에 over를 더한 값이다', () => {
    const r = l.links.read
    const rise = (r.pts[3].y - r.pts[2].y) / fit.k
    expect(rise).toBeGreaterThan(40 - 12 / fit.k)
    expect(rise).toBeLessThanOrEqual(40.01)
  })
})

describe('다리 선을 한 배치에서만(over의 false)', () => {
  // 5강: 넓은 배치에서는 지도가 모델 뒤라 바닥 선이 보이는 변에 닿고, 좁은 배치에서는 지도가 모델 앞이라 다리 선이 필요하다
  const scene: Scene = {
    entities: { window: strip(), model },
    links: { read: { from: 'window', to: 'model', fromAnchor: { wide: 'right', tall: { roof: 0.9 } }, toAnchor: { wide: 'left', tall: { roof: 0.3 } }, over: { wide: false, tall: 30 } } },
    flows: [],
  }
  it('false인 배치는 바닥 선, 숫자인 배치는 다리 선이다', () => {
    const wide = layoutScene({ scene, lang: 'ko', width: 900, height: 540, fit: fitScenes({ scenes: [scene], width: 900, height: 540 }) })
    const tall = layoutScene({ scene, lang: 'ko', width: 390, height: 600, fit: fitScenes({ scenes: [scene], width: 390, height: 600 }) })
    expect(wide.links.read.over).toBe(false)
    expect(wide.links.read.floor.length).toBeGreaterThan(1)
    expect(tall.links.read.over).toBe(true)
    expect(tall.links.read.pts).toHaveLength(4)
  })
})

describe('선 이름을 한 배치에서만(labelOnly)', () => {
  const scene: Scene = {
    entities: { window: strip(), model },
    links: { read: { from: 'window', to: 'model', fromAnchor: { roof: 0.9 }, toAnchor: { roof: 0.3 }, over: 40, label: T('읽기', 'read'), labelOnly: 'wide' } },
    flows: [],
  }
  it('그 배치에서는 이름을 그리고, 다른 배치에서는 선만 그린다', () => {
    const wide = layoutScene({ scene, lang: 'ko', width: 900, height: 540, fit: fitScenes({ scenes: [scene], width: 900, height: 540 }) })
    const tall = layoutScene({ scene, lang: 'ko', width: 390, height: 700, fit: fitScenes({ scenes: [scene], width: 390, height: 700 }) })
    expect(wide.links.read.label?.text).toBe('읽기')
    expect(tall.links.read).toBeDefined()
    expect(tall.links.read.label).toBeUndefined()
  })
})

describe('선 이름을 선에 바짝 붙이기(labelSnug)', () => {
  const link = { from: 'window', to: 'model', fromAnchor: { roof: 0.9 }, toAnchor: { roof: 0.3 }, label: T('읽기', 'read') } as const
  const lay = (snug: boolean) => {
    const scene: Scene = { entities: { window: strip(), model }, links: { read: { ...link, ...(snug ? { labelSnug: true as const } : {}) } }, flows: [] }
    return layoutScene({ scene, lang: 'ko', width: 390, height: 700, fit: fitScenes({ scenes: [scene], width: 390, height: 700 }) }).links.read
  }
  // 라벨(양끝이 반원)과 선 사이의 보이는 틈
  const gap = (l: ReturnType<typeof lay>) => {
    const b = l.label!.box
    const r = b.h / 2
    let best = Infinity
    for (let k = 0; k <= 40; k += 1) {
      const c = { x: b.x + r + ((b.w - b.h) * k) / 40, y: b.y + r }
      for (let i = 1; i < l.pts.length; i += 1) {
        const [a, q] = [l.pts[i - 1], l.pts[i]]
        const L = (q.x - a.x) ** 2 + (q.y - a.y) ** 2 || 1
        const u = Math.max(0, Math.min(1, ((c.x - a.x) * (q.x - a.x) + (c.y - a.y) * (q.y - a.y)) / L))
        best = Math.min(best, Math.hypot(c.x - a.x - u * (q.x - a.x), c.y - a.y - u * (q.y - a.y)))
      }
    }
    return best - r
  }

  it('라벨의 실제 모양으로 틈을 재서 선에서 6만큼 떨어진 자리에 둔다. 상자 모서리로 재는 기본보다 가깝다', () => {
    const plain = lay(false)
    const snug = lay(true)
    expect(snug.label).toBeDefined()
    expect(gap(snug)).toBeGreaterThan(5)
    expect(gap(snug)).toBeLessThan(7)
    expect(gap(plain)).toBeGreaterThan(gap(snug) + 3)
  })
})

describe('layoutCards: 카드끼리 겹치지 않게 쌓는다', () => {
  it('같은 세로 줄의 카드는 밀려 내려가고, 무대 아래로 넘치면 위로 당겨진다', () => {
    const tall: Scene = {
      entities: {
        a: { kind: 'bubble', from: 'user', text: T('가 나 다 라 마 바 사 아 자 차 카 타 파 하', 'a b c d e f g h i j k l m n o p'), at: { wide: [0, 4], tall: [0.1, 8] } },
        b: { kind: 'bubble', from: 'ai', text: T('하나 둘 셋 넷 다섯 여섯 일곱 여덟', 'one two three four five six seven eight'), at: { wide: [0, 4], tall: [0.1, 8.5] } },
      },
      links: {},
      flows: [],
    }
    const cs = layoutCards({ scene: tall, lang: 'ko', mode: 'tall', width: 300, height: 600 })
    const [a, b] = cs.sort((p, q) => p.box.y - q.box.y)
    expect(b.box.y).toBeGreaterThanOrEqual(a.box.y + a.box.h + 8 - 0.01)
    expect(b.box.y + b.box.h).toBeLessThanOrEqual(600 - 12 + 0.01)
  })
})

describe('글 너비 어림', () => {
  it('한글은 라틴보다 넓다', () => {
    expect(textWidth({ text: '가나다', size: 13 })).toBeGreaterThan(textWidth({ text: 'abc', size: 13 }))
  })
  it('wrapText는 최대 폭 안에서 띄어쓰기로 줄을 바꾼다', () => {
    const lines = wrapText({ text: '받은 날부터 7일 안에 신청하면 돼요.', size: 13, maxWidth: 80 })
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(textWidth({ text: line, size: 13 })).toBeLessThanOrEqual(80)
  })
})

describe('기준 구간으로 길이를 정한 띠(9강 anchor)', () => {
  it('anchor가 있으면 엔진이 띠 길이를 계산한다. 그 구간이 배치마다 정한 바닥 길이가 되고, width는 쓰지 않는다', () => {
    const e = strip({ tagged: true, width: 999, anchor: { id: 'notes', length: { wide: 130, tall: 70 } } })
    for (const [mode, want] of [['wide', 130], ['tall', 70]] as const) {
      const g = thingGeom({ entity: e, mode, lang: 'ko' })
      const notes = g.parts!.find((p) => p.id === 'notes')!
      expect(notes.x1 - notes.x0).toBeCloseTo(want, 1)
      expect(g.foot.x1 - g.foot.x0).toBeLessThan(999)
    }
  })
})

describe('창이 있는 띠(2강): 물건의 몸·끝점·표시', () => {
  const capped = (over: Partial<StripEntity> = {}): StripEntity =>
    strip({
      width: 340,
      capacity: 4000,
      segments: [
        { id: 'notes', label: T('안내', 'Notes'), size: 820, role: 'system' },
        { id: 'first', label: T('처음', 'First'), size: 64, role: 'data', mark: T('사이즈 270', 'Size 270 mm') },
        { id: 'later', label: T('그 뒤', 'Later'), size: 2607, role: 'data' },
        { id: 'question', label: T('질문', 'Question'), size: 12, role: 'user' },
        { id: 'reserved', label: T('답 자리', 'Answer room'), size: 500, role: 'model', reserved: true },
      ],
      ...over,
    })
  const dropFirst = (e: StripEntity): StripEntity => ({ ...e, segments: e.segments.map((s) => (s.id === 'first' ? { ...s, dropped: true as const } : s)) })

  it('창이 없는 띠는 1강 그대로다(구간 = stripParts, 넘침·밀려남·표시 없음)', () => {
    const g = thingGeom({ entity: strip(), mode: 'wide', lang: 'ko' })
    expect(g.parts).toEqual(stripParts({ entity: strip(), lang: 'ko', length: 380 }).map((p) => ({ ...p, x0: p.x0, x1: p.x1 })))
    expect(g.solids).toHaveLength(1)
    expect(g.strip).toBeUndefined()
  })

  it('넘치면 띠 끝 너머의 넘친 부분도 몸이다(맞춤과 가림에 들어간다). 바닥(foot)은 창 길이 그대로다', () => {
    const g = thingGeom({ entity: capped(), mode: 'wide', lang: 'ko' })
    expect(g.foot.x1 - g.foot.x0).toBeCloseTo(340)
    expect(g.strip!.over!.x0).toBeCloseTo(g.foot.x1)
    expect(g.solids).toHaveLength(2)
  })

  it('밀려난 구간은 띠 앞(−x) 바닥의 몸이고, 띠 시작에 붙은 바닥 좌표로 옮겨진다', () => {
    const e = dropFirst(capped())
    const g = thingGeom({ entity: e, mode: 'wide', lang: 'ko' })
    const d = g.strip!.dropped[0]
    expect(d.x1).toBeLessThan(g.foot.x0)
    expect(d.home).toBeGreaterThan(g.foot.x0)
    expect(g.solids).toHaveLength(2)
    expect(g.parts!.some((p) => p.id === 'first')).toBe(false)
  })

  it('hideRoom이면 바닥은 구간이 끝나는 곳까지다(빈 창을 아직 그리지 않는다)', () => {
    const e = capped({ segments: capped().segments.slice(0, 1), hideRoom: true })
    const g = thingGeom({ entity: e, mode: 'wide', lang: 'ko' })
    expect(g.foot.x1).toBeCloseTo(g.parts![0].x1)
  })

  it('창이 있는 띠의 { roof }는 남은 자리(빈 칸)에서 읽기가 나가지 않도록 내용(구간) 위에서 잰다', () => {
    const e = capped({ segments: capped().segments.slice(0, 1) })
    const scene2: Scene = { entities: { window: e, model }, links: { read: { from: 'window', to: 'model', fromAnchor: { roof: 1 }, toAnchor: { roof: 0.3 }, over: 40 } }, flows: [] }
    const fit = fitScenes({ scenes: [scene2], width: 900, height: 540 })
    const l = layoutScene({ scene: scene2, lang: 'ko', width: 900, height: 540, fit })
    const g = l.things.window.geom
    const end = { x: g.parts![0].x1, y: (g.foot.y0 + g.foot.y1) / 2, z: THING.strip.h }
    const P = (q: { x: number; y: number; z: number }) => ({ x: fit.ox + (q.x - q.y) * 0.866 * fit.k, y: fit.oy + (q.x + q.y) * 0.5 * fit.k - q.z * fit.k })
    expect(l.links.read.pts[0].x).toBeCloseTo(P(end).x, 4)
  })

  it('표시(mark)는 구간 지붕 위에 뜨고, 짧은 세로 선이 그 구간 지붕 가운데를 가리킨다', () => {
    const scene2: Scene = { entities: { window: capped() }, links: {}, flows: [] }
    const fit = fitScenes({ scenes: [scene2], width: 900, height: 540 })
    const l = layoutScene({ scene: scene2, lang: 'ko', width: 900, height: 540, fit })
    const marks = l.things.window.marks!
    expect(marks).toHaveLength(1)
    const m = marks[0]
    expect(m.text).toBe('사이즈 270')
    expect(m.dropped).toBe(false)
    const g = l.things.window.geom
    const p = g.parts!.find((x) => x.id === 'first')!
    const P = (q: { x: number; y: number; z: number }) => ({ x: fit.ox + (q.x - q.y) * 0.866 * fit.k, y: fit.oy + (q.x + q.y) * 0.5 * fit.k - q.z * fit.k })
    const roof = P({ x: (p.x0 + p.x1) / 2, y: (g.foot.y0 + g.foot.y1) / 2, z: THING.strip.h })
    expect(m.tip.x).toBeCloseTo(roof.x, 4)
    expect(m.tip.y).toBeCloseTo(roof.y, 4)
    expect(m.box.y + m.box.h).toBeLessThan(m.tip.y - 10)
    expect(m.box.x).toBeLessThanOrEqual(m.tip.x)
    expect(m.box.x + m.box.w).toBeGreaterThanOrEqual(m.tip.x)
    // 자기 띠의 몸과 겹치지 않는다
    for (const o of l.things.window.outlines) expect(polygonHitsBox(o, m.box)).toBe(false)
  })

  it('밀려난 구간의 표시는 함께 옮겨지고, 띠 안의 원래 자리에서 온 거리(from)를 안다', () => {
    const scene2: Scene = { entities: { window: dropFirst(capped()) }, links: {}, flows: [] }
    const fit = fitScenes({ scenes: [scene2], width: 900, height: 540 })
    const l = layoutScene({ scene: scene2, lang: 'ko', width: 900, height: 540, fit })
    const m = l.things.window.marks![0]
    const d = l.things.window.geom.strip!.dropped[0]
    expect(m.dropped).toBe(true)
    // 바닥 x로만 옮겨졌다: 화면에서 (0.866, 0.5)·k 방향
    const dist = d.home - d.x0
    expect(m.from!.dx).toBeCloseTo(dist * 0.866 * fit.k, 4)
    expect(m.from!.dy).toBeCloseTo(dist * 0.5 * fit.k, 4)
  })

  it('밀려난 구간은 화면에서 띠의 첫 구간과 겹치지 않는다(앞 물건의 윗면이 자기 뒤 바닥을 높이만큼 덮는다)', () => {
    const e = dropFirst(capped())
    const g = thingGeom({ entity: e, mode: 'wide', lang: 'ko' })
    const fit = { ox: 400, oy: 200, k: 0.8 }
    const box = (x0: number, x1: number) => boxPolygons({ x0, x1, y0: g.foot.y0, y1: g.foot.y1, z0: 0, z1: THING.strip.h }, fit).silhouette
    const d = g.strip!.dropped[0]
    const first = g.parts![0]
    // 둥근 테두리가 양쪽으로 3~4px 부푼다
    expect(polygonsOverlap(box(d.x0, d.x1), box(first.x0, first.x1), 8)).toBe(false)
  })

  it('맞춤은 표시 라벨도 무대 안에 넣는다', () => {
    const scene2: Scene = { entities: { window: dropFirst(capped()), model }, links: {}, flows: [] }
    const fit = fitScenes({ scenes: [scene2], width: 700, height: 500 })
    const l = layoutScene({ scene: scene2, lang: 'en', width: 700, height: 500, fit })
    const b = l.things.window.marks![0].box
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.y).toBeGreaterThanOrEqual(0)
    expect(b.x + b.w).toBeLessThanOrEqual(700)
  })
})

describe('3강: 창이 없는 띠의 표시, 휴대폰의 짧은 이름', () => {
  const fit = { ox: 300, oy: 120, k: 0.7 }
  it('창이 없는 띠에도 구간 표시(mark)를 붙일 수 있다: 쇼핑몰 안내의 "7일"', () => {
    const e = strip({ segments: [{ id: 'notes', label: T('안내', 'Notes'), size: 820, role: 'system', mark: T('7일', '7 days') }, { id: 'question', label: T('질문', 'Question'), size: 9, role: 'user' }] })
    const l = layoutScene({ scene: { entities: { window: e }, links: {}, flows: [] }, lang: 'ko', width: 822, height: 522, fit })
    const marks = l.things.window.marks ?? []
    expect(marks.map((m) => [m.seg, m.text])).toEqual([['notes', '7일']])
    // 세로 선은 그 구간 지붕 가운데를 가리킨다
    const notes = l.things.window.geom.parts![0]
    const tip = { x: fit.ox + (((notes.x0 + notes.x1) / 2 - 25) * 0.866) * fit.k, y: fit.oy + (((notes.x0 + notes.x1) / 2 + 25) * 0.5 - 26) * fit.k }
    expect(marks[0].tip.x).toBeCloseTo(tip.x, 0)
    expect(marks[0].tip.y).toBeCloseTo(tip.y, 0)
  })
  it('표시가 없는 창 없는 띠(1강)는 표시 목록이 없다', () => {
    const l = layoutScene({ scene: { entities: { window: strip() }, links: {}, flows: [] }, lang: 'ko', width: 822, height: 522, fit })
    expect(l.things.window.marks).toBeUndefined()
  })
  it('표시를 놓는 쪽(markSide): left면 라벨이 세로 선의 왼쪽으로, right(기본)면 오른쪽으로 뻗는다. 배치마다 다르게 줄 수 있다', () => {
    const e = strip({
      segments: [
        { id: 'notes', label: T('안내', 'Notes'), size: 820, role: 'system', mark: T('7일', '7 days'), markSide: { wide: 'left', tall: 'right' } },
        { id: 'question', label: T('질문', 'Question'), size: 9, role: 'user', mark: T('질문', 'Q') },
      ],
    })
    const scene = { entities: { window: e }, links: {}, flows: [] }
    const at = (w: number, h: number) => {
      const marks = layoutScene({ scene, lang: 'ko', width: w, height: h, fit: { ox: w / 2, oy: 160, k: 0.6 } }).things.window.marks!
      return Object.fromEntries(marks.map((m) => [m.seg, m]))
    }
    const wide = at(822, 522)
    // 넓은 배치에서는 왼쪽으로 뻗어서, 라벨의 오른쪽 끝이 세로 선에서 lead(10)만큼 오른쪽에 있다
    expect(wide.notes.box.x + wide.notes.box.w).toBeCloseTo(wide.notes.tip.x + 10, 4)
    // 표시 쪽을 정하지 않은 구간은 늘 오른쪽으로 뻗어서, 라벨의 왼쪽 끝이 세로 선에서 lead만큼 왼쪽에 있다
    expect(wide.question.box.x).toBeCloseTo(wide.question.tip.x - 10, 4)
    const tall = at(356, 600)
    expect(tall.notes.box.x).toBeCloseTo(tall.notes.tip.x - 10, 4)
  })
  it('표시의 줄(markRow): 1이면 한 줄(30), 2면 두 줄(60) 위로 띄운다. 맞춤도 그만큼 높게 잰다(이름표 띠. 9강 6단계, 10강 9단계)', () => {
    const seg = (row?: 0 | 1 | 2) => ({ id: 'q', label: T('질문', 'Question'), size: 9, role: 'user' as const, mark: T('질문', 'Q'), ...(row === undefined ? {} : { markRow: row }) })
    const box = (row?: 0 | 1 | 2) => layoutScene({ scene: { entities: { window: { ...strip({ segments: [seg(row)] }), tagged: true } }, links: {}, flows: [] }, lang: 'ko', width: 822, height: 522, fit: { ox: 411, oy: 200, k: 0.6 } }).things.window.marks![0]
    const base = box()
    expect(box(0).box.y).toBeCloseTo(base.box.y, 4)
    expect(box(1).box.y).toBeCloseTo(base.box.y - 30, 4)
    expect(box(2).box.y).toBeCloseTo(base.box.y - 60, 4)
    expect(box(2).tip).toEqual(base.tip)
    const fitH = (row: 0 | 1 | 2) => (fitInputs({ scenes: [{ entities: { window: { ...strip({ segments: [seg(row)] }), tagged: true } }, links: {}, flows: [] }], width: 822, height: 522 }).shapes.find((x) => x.name === 'mark:window:q')!.shape as { h: number }).h
    expect(fitH(2) - fitH(0)).toBe(60)
  })
  it('층을 쌓은 기둥의 짧은 이름도 좁은 배치의 이름 라벨에만 쓴다', () => {
    const s: StackEntity = { kind: 'stack', label: T('큰 모델 · 80층', 'Big model · 80 layers'), shortLabel: T('큰 모델 · 80층', 'Big · 80 layers'), layers: 80, at: { wide: [0, 0], tall: [0, 0] } }
    const scene = { entities: { s }, links: {}, flows: [] }
    expect(layoutScene({ scene, lang: 'en', width: 822, height: 522, fit }).things.s.pill?.text).toBe('Big model · 80 layers')
    expect(layoutScene({ scene, lang: 'en', width: 356, height: 600, fit }).things.s.pill?.text).toBe('Big · 80 layers')
    expect(layoutScene({ scene, lang: 'ko', width: 356, height: 600, fit }).things.s.pill?.text).toBe('큰 모델 · 80층')
    // 짧은 이름이 없으면 좁은 배치에서도 원래 이름을 쓴다
    const plain: StackEntity = { ...s, shortLabel: undefined }
    expect(layoutScene({ scene: { entities: { s: plain }, links: {}, flows: [] }, lang: 'en', width: 356, height: 600, fit }).things.s.pill?.text).toBe('Big model · 80 layers')
  })
  it('층을 쌓은 기둥에 shortBelow가 있으면 넓은 배치라도 무대가 그보다 좁을 때 짧은 이름을 쓴다(더 넓은 무대에서는 원래 이름)', () => {
    const s: StackEntity = { kind: 'stack', label: T('모은 글 · 15조 토큰', 'Text collected · 15T tokens'), shortLabel: T('모은 글', 'Text collected'), shortBelow: 654, layers: 20, at: { wide: [0, 0], tall: [0, 0] } }
    const scene = { entities: { s }, links: {}, flows: [] }
    const text = (width: number, height: number) => layoutScene({ scene, lang: 'en', width, height, fit }).things.s.pill?.text
    expect(text(654, 520)).toBe('Text collected · 15T tokens')
    expect(text(600, 520)).toBe('Text collected')
    expect(text(356, 600)).toBe('Text collected')
    // 맞춤도 같은 글자로 잰다. 600 무대의 라벨 자리는 짧은 이름의 폭이다
    const pill = (width: number) => fitInputs({ scenes: [scene], width, height: 520 }).shapes.find((x) => x.name === 'pill:s')!.shape
    expect((pill(600) as { w: number }).w).toBeLessThan((pill(654) as { w: number }).w)
  })
  it('휴대폰의 짧은 이름은 좁은 배치의 이름 라벨에만 쓴다', () => {
    const p: DeviceEntity = { ...phone, label: T('고객 A', 'Customer A'), shortLabel: T('A', 'A') }
    const scene = { entities: { p }, links: {}, flows: [] }
    expect(layoutScene({ scene, lang: 'en', width: 822, height: 522, fit }).things.p.pill?.text).toBe('Customer A')
    expect(layoutScene({ scene, lang: 'en', width: 356, height: 600, fit }).things.p.pill?.text).toBe('A')
  })
})
