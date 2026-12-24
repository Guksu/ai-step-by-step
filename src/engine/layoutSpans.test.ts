// N1 청크 괄호의 배치: 괄호의 바닥 범위를 화면의 판과 끝 선으로 옮기기, 12px 기준으로 접기, 표시 라벨 올리기, 맞춤에 넣는 조각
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

  it('괄호가 읽히면(12px 이상) 괄호마다 판과 두 끝 선을 그린다. 판은 지붕 위 rise(+ 줄) px에 둔다', () => {
    const t = at({ e: doc({ spans }), k: 0.6 })
    expect(t.spans!.collapsed).toBe(false)
    expect(t.spans!.bars).toHaveLength(3)
    const [b1, b2] = t.spans!.bars
    expect(b1.a.y).toBeCloseTo(b1.roofA.y - SPANS.rise, 6)
    expect(b2.a.y).toBeCloseTo(b2.roofA.y - SPANS.rise - SPANS.row, 6)
    expect(b2.tone).toBe('bad')
    // 이름은 넓은 배치에만 있다
    expect(b1.label?.text).toBe('청크 1')
    expect(at({ e: doc({ spans }), k: 0.6, width: 390 }).spans!.bars[0].label).toBeUndefined()
  })

  it('12px보다 짧은 괄호가 하나라도 있으면 옅은 판 하나로 접고, 끊긴 자리(bad)의 선만 남긴다', () => {
    const tiny: StripEntity['spans'] = [{ id: 'a', from: 'p1', to: 'p1', toAt: 0.05 }, { id: 'b', from: 'p1', to: 'p4', fromAt: 0.05, tone: 'bad' }]
    const t = at({ e: doc({ spans: tiny }), k: 0.6 })
    expect(t.spans!.collapsed).toBe(true)
    expect(t.spans!.bars).toHaveLength(1)
    expect(t.spans!.bars[0].label).toBeUndefined()
    // 접힌 판은 괄호 전체 범위(첫 시작부터 마지막 끝까지)다
    const g = thingGeom({ entity: doc({ spans: tiny }), mode: 'wide', lang: 'ko' })
    const whole = at({ e: doc({ spans: tiny }), k: 0.6 }).spans!.bars[0]
    expect(whole.x0).toBeCloseTo(g.spans![0].x0, 6)
    expect(whole.x1).toBeCloseTo(g.spans![1].x1, 6)
    expect(t.spans!.cuts).toHaveLength(1)
  })

  it('괄호가 있으면 표시 라벨이 괄호 묶음 높이만큼 더 뜬다(한 줄 18, 두 줄 32)', () => {
    const y = (e: StripEntity) => at({ e, k: 0.6 }).marks![0].box.y
    expect(y(doc({ spans: [spans[0]] })) - y(doc())).toBeCloseTo(-18, 6)
    expect(y(doc({ spans })) - y(doc())).toBeCloseTo(-32, 6)
    // 좁은 배치는 한 줄이라 18이다
    const ty = (e: StripEntity) => at({ e, k: 0.6, width: 390 }).marks![0].box.y
    expect(ty(doc({ spans })) - ty(doc())).toBeCloseTo(-18, 6)
  })

  it('겹친 괄호: 다른 괄호 안에 떨어진 끝은 겹친 부분이 그대로 보이도록 안으로 들이지 않고, 맞붙거나 떨어진 끝은 그대로 들인다', () => {
    const over: StripEntity['spans'] = [
      { id: 'c1', from: 'p1', to: 'p2', toAt: 0.6 },
      { id: 'c2', from: 'p2', fromAt: 0.4, to: 'p3', row: 1 },
      { id: 'c3', from: 'p4', to: 'p4' },
    ]
    const k = 0.6
    const t = at({ e: doc({ spans: over }), k })
    const g = thingGeom({ entity: doc({ spans: over }), mode: 'wide', lang: 'ko' })
    const [b1, b2, b3] = t.spans!.bars
    const [r1, r2, r3] = g.spans!
    const inset = SPANS.inset / k
    // 바닥 x 1은 화면에서 k px이므로, 끝의 화면 거리를 바닥 길이로 되돌려 비교한다(iso 투영의 x 성분: 바닥 x가 늘면 화면 x도 는다)
    const dx = (p: { x: number }, q: { x: number }) => p.x - q.x
    const base = at({ e: doc({ spans: [{ id: 'z', from: 'p1', to: 'p4' }] }), k }).spans!.bars[0]
    const unit = dx(base.roofB, base.roofA) / (r3.x1 - r1.x0 - 2 * inset)
    expect(dx(b1.roofB, b1.roofA) / unit).toBeCloseTo(r1.x1 - r1.x0 - inset, 4)
    expect(dx(b2.roofB, b2.roofA) / unit).toBeCloseTo(r2.x1 - r2.x0 - inset, 4)
    // c2의 끝(p3 끝)과 c3의 시작(p4 시작)은 맞붙으므로 둘 다 들인다
    expect(dx(b3.roofB, b3.roofA) / unit).toBeCloseTo(r3.x1 - r3.x0 - 2 * inset, 4)
    // 겹친 부분(넓은 배치는 두 줄이라 따로 칠하지 않는다)
    expect(t.spans!.overlaps).toEqual([])
  })

  it('좁은 배치는 한 줄이라 겹친 부분을 따로 칠한다(바닥 범위). 겹침이 없거나 접히면 칠하지 않는다', () => {
    const over: StripEntity['spans'] = [
      { id: 'c1', from: 'p1', to: 'p2', toAt: 0.6 },
      { id: 'c2', from: 'p2', fromAt: 0.4, to: 'p3' },
    ]
    const t = at({ e: doc({ spans: over }), k: 0.6, width: 390 })
    const g = thingGeom({ entity: doc({ spans: over }), mode: 'tall', lang: 'ko' })
    expect(t.spans!.overlaps).toHaveLength(1)
    const o = t.spans!.overlaps[0]
    expect(o.x0).toBeCloseTo(g.spans![1].x0, 6)
    expect(o.x1).toBeCloseTo(g.spans![0].x1, 6)
    // 칠한 부분은 괄호 판 위에 있다. 겹친 두 끝(c2의 시작, c1의 끝)은 들이지 않으므로 칠한 부분의 두 끝과 같다
    const [b1, b2] = t.spans!.bars
    expect(o.a.x).toBeCloseTo(b2.a.x, 6)
    expect(o.a.y).toBeCloseTo(b2.a.y, 6)
    expect(o.b.x).toBeCloseTo(b1.b.x, 6)
    expect(o.b.y).toBeCloseTo(b1.b.y, 6)
    const apart: StripEntity['spans'] = [{ id: 'a', from: 'p1', to: 'p1' }, { id: 'b', from: 'p2', to: 'p3' }]
    expect(at({ e: doc({ spans: apart }), k: 0.6, width: 390 }).spans!.overlaps).toEqual([])
    const tiny: StripEntity['spans'] = [{ id: 'a', from: 'p1', to: 'p1', toAt: 0.05 }, { id: 'b', from: 'p1', fromAt: 0.02, to: 'p4' }]
    expect(at({ e: doc({ spans: tiny }), k: 0.6, width: 390 }).spans!.overlaps).toEqual([])
  })

  it('좁은 배치의 겹친 부분이 화면에서 8px보다 짧으면 겹친 범위의 가운데를 중심으로 8px까지 늘려 칠한다(2~4px은 보이지 않는다)', () => {
    const over: StripEntity['spans'] = [
      { id: 'c1', from: 'p1', to: 'p2', toAt: 0.52 },
      { id: 'c2', from: 'p2', fromAt: 0.48, to: 'p3' },
    ]
    const k = 0.6
    const t = at({ e: doc({ spans: over }), k, width: 390 })
    const g = thingGeom({ entity: doc({ spans: over }), mode: 'tall', lang: 'ko' })
    const [o] = t.spans!.overlaps
    const len = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y)
    expect(g.spans![0].x1 - g.spans![1].x0).toBeLessThan(8 / k)
    expect(len).toBeCloseTo(8, 2)
    expect((o.x0 + o.x1) / 2).toBeCloseTo((g.spans![1].x0 + g.spans![0].x1) / 2, 6)
    // 한 괄호가 다른 둘을 품어도 겹친 부분마다 이름(React key)이 다르다
    const wrap: StripEntity['spans'] = [
      { id: 'w', from: 'p1', to: 'p4' },
      { id: 'a', from: 'p2', to: 'p2' },
      { id: 'b', from: 'p3', to: 'p3' },
    ]
    const keys = at({ e: doc({ spans: wrap }), k, width: 390 }).spans!.overlaps.map((x) => x.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('빨간 선은 끊긴 자리(cuts)에 있는 끝에만 그린다. 끊긴 괄호라도 시작 선은 보통 선이고, 끊긴 자리에서 시작하는 다음 괄호의 시작 선은 빨갛다', () => {
    // c2(tone bad)는 p2 가운데서 시작해 p3 가운데서 끊긴다. c3은 바로 그 자리에서 시작한다
    const cut: StripEntity['spans'] = [
      { id: 'c1', from: 'p1', to: 'p2', toAt: 0.5 },
      { id: 'c2', from: 'p2', fromAt: 0.5, to: 'p3', toAt: 0.5, tone: 'bad' },
      { id: 'c3', from: 'p3', fromAt: 0.5, to: 'p4' },
    ]
    const t = at({ e: doc({ spans: cut }), k: 0.6 })
    const [b1, b2, b3] = t.spans!.bars
    expect(t.spans!.cuts.map((c) => c.x)).toEqual([b2.x1])
    expect([b1.cutA, b1.cutB]).toEqual([undefined, undefined])
    expect([b2.cutA, b2.cutB]).toEqual([undefined, true])
    expect([b3.cutA, b3.cutB]).toEqual([true, undefined])
    // 겹친 괄호: 끊긴 끝(c1의 끝)은 빨갛고, 그 끝을 품은 다음 괄호의 시작(더 앞)은 보통 선이다
    const over: StripEntity['spans'] = [
      { id: 'c1', from: 'p1', to: 'p2', toAt: 0.6, tone: 'bad' },
      { id: 'c2', from: 'p2', fromAt: 0.4, to: 'p3', row: 1 },
    ]
    const [o1, o2] = at({ e: doc({ spans: over }), k: 0.6 }).spans!.bars
    expect([o1.cutA, o1.cutB, o2.cutA, o2.cutB]).toEqual([undefined, true, undefined, undefined])
  })

  it('무대 밖으로 나가지 않도록 맞춤이 괄호 끝과 이름 자리를 본다', () => {
    const names = (e: StripEntity) => fitInputs({ scenes: [scene(e)], width: 822, height: 522 }).shapes.map((s) => s.name)
    expect(names(doc()).some((n) => n.startsWith('span:'))).toBe(false)
    const withSpans = names(doc({ spans }))
    expect(withSpans.filter((n) => n.startsWith('span:doc:c1')).length).toBeGreaterThan(0)
    expect(withSpans.some((n) => n.startsWith('spanlabel:doc:c1'))).toBe(true)
  })
})
