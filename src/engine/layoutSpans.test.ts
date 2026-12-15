// N1 청크 괄호의 배치: 괄호의 바닥 범위 → 화면 판 · 끝 금, 12px 셈의 접기, 표시 알약의 올림, 맞춤에 드는 조각
import { describe, expect, it } from 'vitest'
import { fitInputs, layoutScene, thingGeom } from './layout'
import { SPANS } from './strip'
import type { Scene, StripEntity, StripSegment } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const seg = (id: string, size: number, over: Partial<StripSegment> = {}): StripSegment => ({ id, label: T(id, id), size, role: 'data', ...over })
const doc = (over: Partial<StripEntity> = {}): StripEntity => ({
  kind: 'strip',
  tagged: true,
  segments: [seg('p1', 500, { mark: T('질문', 'Q') }), seg('p2', 500), seg('p3', 500), seg('p4', 500)],
  at: { wide: [0, 0], tall: [0, 0] },
  legendAt: { wide: [8, 0.2], tall: [0.1, 0.1] },
  width: 380,
  ...over,
})
const scene = (e: StripEntity): Scene => ({ entities: { doc: e }, links: {}, flows: [] })
const spans: StripEntity['spans'] = [
  { id: 'c1', from: 'p1', to: 'p2', label: T('청크 1', 'Chunk 1') },
  { id: 'c2', from: 'p2', to: 'p3', fromAt: 0.5, row: 1, tone: 'bad' },
  { id: 'c3', from: 'p3', to: 'p4', toAt: 0.5 },
]
const at = ({ e, k, width = 822 }: { e: StripEntity; k: number; width?: number }) =>
  layoutScene({ scene: scene(e), lang: 'ko', width, height: 522, fit: { ox: 200, oy: 200, k } }).things.doc

describe('청크 괄호의 배치(N1)', () => {
  it('thingGeom이 괄호의 바닥 범위를 띠 자리만큼 옮겨 싣는다. 괄호가 없으면 싣지 않는다', () => {
    const g = thingGeom({ entity: doc({ spans, at: { wide: [3, 0], tall: [0, 0] } }), mode: 'wide', lang: 'ko' })
    const p1 = g.parts!.find((p) => p.id === 'p1')!
    expect(g.spans![0].x0).toBeCloseTo(p1.x0, 6)
    expect(g.spans!.map((s) => s.row)).toEqual([0, 1, 0])
    expect(thingGeom({ entity: doc(), mode: 'wide', lang: 'ko' }).spans).toBeUndefined()
  })

  it('괄호가 읽히면(12px 이상) 괄호마다 판과 두 끝 금을 그린다. 판은 지붕 위 rise(+ 줄) px', () => {
    const t = at({ e: doc({ spans }), k: 0.6 })
    expect(t.spans!.collapsed).toBe(false)
    expect(t.spans!.bars).toHaveLength(3)
    const [b1, b2] = t.spans!.bars
    expect(b1.a.y).toBeCloseTo(b1.roofA.y - SPANS.rise, 6)
    expect(b2.a.y).toBeCloseTo(b2.roofA.y - SPANS.rise - SPANS.row, 6)
    expect(b2.tone).toBe('bad')
    // 이름은 넓은 배치만
    expect(b1.label?.text).toBe('청크 1')
    expect(at({ e: doc({ spans }), k: 0.6, width: 390 }).spans!.bars[0].label).toBeUndefined()
  })

  it('12px보다 짧은 괄호가 하나라도 있으면 옅은 판 하나로 접고, 끊긴 자리(bad)의 눈금만 남긴다', () => {
    const tiny: StripEntity['spans'] = [{ id: 'a', from: 'p1', to: 'p1', toAt: 0.05 }, { id: 'b', from: 'p1', to: 'p4', fromAt: 0.05, tone: 'bad' }]
    const t = at({ e: doc({ spans: tiny }), k: 0.6 })
    expect(t.spans!.collapsed).toBe(true)
    expect(t.spans!.bars).toHaveLength(1)
    expect(t.spans!.bars[0].label).toBeUndefined()
    // 접힌 판은 괄호 전체 범위(첫 시작 ~ 마지막 끝)
    const g = thingGeom({ entity: doc({ spans: tiny }), mode: 'wide', lang: 'ko' })
    const whole = at({ e: doc({ spans: tiny }), k: 0.6 }).spans!.bars[0]
    expect(whole.x0).toBeCloseTo(g.spans![0].x0, 6)
    expect(whole.x1).toBeCloseTo(g.spans![1].x1, 6)
    expect(t.spans!.cuts).toHaveLength(1)
  })

  it('괄호가 있으면 표시 알약이 괄호 묶음 높이만큼 더 뜬다(한 줄 18, 두 줄 32)', () => {
    const y = (e: StripEntity) => at({ e, k: 0.6 }).marks![0].box.y
    expect(y(doc({ spans: [spans[0]] })) - y(doc())).toBeCloseTo(-18, 6)
    expect(y(doc({ spans })) - y(doc())).toBeCloseTo(-32, 6)
    // 좁은 배치는 한 줄 — 18
    const ty = (e: StripEntity) => at({ e, k: 0.6, width: 390 }).marks![0].box.y
    expect(ty(doc({ spans })) - ty(doc())).toBeCloseTo(-18, 6)
  })

  it('맞춤이 괄호 끝 · 이름 자리를 본다(무대 밖으로 나가지 않게)', () => {
    const names = (e: StripEntity) => fitInputs({ scenes: [scene(e)], width: 822, height: 522 }).shapes.map((s) => s.name)
    expect(names(doc()).some((n) => n.startsWith('span:'))).toBe(false)
    const withSpans = names(doc({ spans }))
    expect(withSpans.filter((n) => n.startsWith('span:doc:c1')).length).toBeGreaterThan(0)
    expect(withSpans.some((n) => n.startsWith('spanlabel:doc:c1'))).toBe(true)
  })
})
