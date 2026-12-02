import { describe, expect, it } from 'vitest'
import {
  GRID,
  THING,
  cellCorner,
  fitScenes,
  isHiddenAt,
  layoutCards,
  layoutScene,
  linkFloor,
  modeFor,
  pointAlong,
  stripParts,
  thingGeom,
} from './layout'
import { textWidth, wrapText } from './measure'
import type { BubbleEntity, CardEntity, DeviceEntity, Link, Scene, StripEntity } from './types'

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

describe('modeFor·격자', () => {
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
  it('작은 구간도 수가 늘면 함께 자란다(9단계 답 길이)', () => {
    const widths = [20, 40, 120, 250, 430].map((n) => {
      const e = strip({ segments: [...strip().segments, { id: 'answer', label: T('답', 'Answer'), size: n, role: 'model' }] })
      const a = stripParts({ entity: e, lang: 'ko', length: 340 }).find((p) => p.id === 'answer')!
      return a.x1 - a.x0
    })
    for (let i = 1; i < widths.length; i += 1) expect(widths[i]).toBeGreaterThan(widths[i - 1] + 1)
  })

  it('언어마다 다른 조각 수를 쓴다', () => {
    expect(stripParts({ entity: strip(), lang: 'en', length: 380 })[2].size).toBe(11)
    expect(stripParts({ entity: strip(), lang: 'ko', length: 380 })[2].size).toBe(9)
  })
})

describe('선의 끝점(anchor)과 길', () => {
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

  it('마디는 모두 x축이나 y축에 나란하다(via를 거쳐도)', () => {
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
    write: { from: 'model', to: 'phone', fromAnchor: 'left', toAnchor: 'right', label: T('답 조각', 'answer') },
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

  it('이름 알약은 물건 아래에, 띠는 이름 알약 대신 범례 카드를 둔다', () => {
    expect(l.things.phone.pill?.text).toBe('고객')
    expect(l.things.window.pill).toBeUndefined()
    expect(l.cards['window:legend']).toBeDefined()
  })

  it('맞춤은 같은 장면 목록이면 같다(단계가 바뀌어도 그림이 흔들리지 않는다)', () => {
    expect(fitScenes({ scenes: [scene], width: 900, height: 540 })).toEqual(fit)
    expect(fit.k).toBeGreaterThanOrEqual(0.5)
    expect(fit.k).toBeLessThanOrEqual(0.8)
  })
})

describe('layoutCards — 카드끼리 겹치지 않게 쌓는다', () => {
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
