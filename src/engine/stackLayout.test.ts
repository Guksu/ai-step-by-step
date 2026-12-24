import { describe, expect, it } from 'vitest'
import { boxesOverlap, project, type Box, type Fit } from './iso'
import { layoutStack, PAPER, spreadLabels, STACK, stackDims, stackFitShapes, stackFlats, stackSlabs, stackSolids, stackTop } from './stackLayout'
import type { Lang, StackEntity } from './types'

const big = (over: Partial<StackEntity> = {}): StackEntity => ({
  kind: 'stack',
  label: { ko: '큰 모델 · 80층', en: 'Big model · 80 layers' },
  layers: 80,
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})
const small = (over: Partial<StackEntity> = {}) => big({ label: { ko: '작은 모델 · 12층', en: 'Small model · 12 layers' }, layers: 12, ...over })

const foot = { x0: 0, y0: 0, x1: STACK.w, y1: STACK.d }
const fit: Fit = { ox: 300, oy: 400, k: 0.74 }
const groups = (e: StackEntity, ends: [number, number]) => [
  { from: 1, to: ends[0], label: { ko: `아래 · 1–${ends[0]}층`, en: `Lower · 1–${ends[0]}` } },
  { from: ends[0] + 1, to: ends[1], label: { ko: `가운데 · ${ends[0] + 1}–${ends[1]}층`, en: `Middle · ${ends[0] + 1}–${ends[1]}` }, active: true as const },
  { from: ends[1] + 1, to: e.layers, label: { ko: `위 · ${ends[1] + 1}–${e.layers}층`, en: `Upper · ${ends[1] + 1}–${e.layers}` } },
]

describe('층을 쌓은 기둥의 몸', () => {
  it('높이는 층 수 × 판 사이라서, 80층은 12층보다 화면에서 여섯 배 넘게 높다', () => {
    expect(stackTop({ layers: 80 })).toBe(80 * STACK.pitch)
    expect(stackTop({ layers: 80 }) / stackTop({ layers: 12 })).toBeCloseTo(80 / 12, 6)
  })

  it('몸은 밑면 위의 상자 하나(맨 위 판까지)이고, 꺼낸 판이 있으면 그 판의 상자를 더한다', () => {
    expect(stackSolids({ entity: big(), foot })).toEqual([{ kind: 'box', ...foot, z0: 0, z1: stackTop({ layers: 80 }) }])
    const s = stackSolids({ entity: big({ pick: 40 }), foot })
    expect(s).toHaveLength(2)
    expect(s[1]).toMatchObject({ x0: STACK.pull, x1: STACK.w + STACK.pull, z0: 39 * STACK.pitch, z1: 40 * STACK.pitch })
  })
})

describe('판', () => {
  it('판 하나가 층 하나다. 아래부터 차례로 놓고, 판 i는 i × 판 사이에서 시작한다', () => {
    const slabs = stackSlabs({ entity: small(), foot, fit })
    expect(slabs).toHaveLength(12)
    slabs.forEach((s, i) => {
      expect(s.layer).toBe(i + 1)
      expect(s.box.z0).toBe(i * STACK.pitch)
      expect(s.box.z1).toBe((i + 1) * STACK.pitch)
      expect(s.off).toBe(false)
    })
  })

  it('자리(slots)가 층 수보다 많으면 넘는 판은 off다. 조절 막대가 층 수를 바꿔도 같은 판들이 이어진다', () => {
    const slabs = stackSlabs({ entity: small({ slots: 80 }), foot, fit })
    expect(slabs).toHaveLength(80)
    expect(slabs.filter((s) => !s.off).map((s) => s.layer)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1))
  })

  it('꺼낸 판은 바닥 +x로 pull만큼 나온다. 화면에서는 오른쪽 아래로 (0.866, 0.5) × pull × k다', () => {
    const slabs = stackSlabs({ entity: big({ pick: 40 }), foot, fit })
    const p = slabs.find((s) => s.picked)!
    expect(p.layer).toBe(40)
    expect(p.box.x0).toBe(STACK.pull)
    expect(p.shift.dx).toBeCloseTo(0.866 * STACK.pull * fit.k, 6)
    expect(p.shift.dy).toBeCloseTo(0.5 * STACK.pull * fit.k, 6)
    expect(slabs.filter((s) => s.picked)).toHaveLength(1)
  })
})

describe('괄호', () => {
  it('묶음마다 괄호 하나를 기둥 오른쪽 모서리에서 gap만큼 오른쪽에 세운다. 위·아래 끝은 묶음의 첫 판 바닥과 끝 판 지붕이다', () => {
    const e = big({ groups: groups(big(), [20, 60]) })
    const l = layoutStack({ entity: e, foot, fit, lang: 'ko' })
    const corner = (z: number) => project({ x: foot.x1, y: foot.y0, z }, fit)
    expect(l.brackets).toHaveLength(3)
    l.brackets.forEach((b, i) => {
      const g = e.groups![i]
      expect(b.x).toBeCloseTo(corner(0).x + STACK.gap, 6)
      expect(b.y0).toBeCloseTo(corner(g.to * STACK.pitch).y, 6)
      expect(b.y1).toBeCloseTo(corner((g.from - 1) * STACK.pitch).y, 6)
    })
    expect(l.brackets.map((b) => b.active)).toEqual([false, true, false])
    expect(l.brackets.map((b) => b.text)).toEqual(['아래 · 1–20층', '가운데 · 21–60층', '위 · 61–80층'])
  })

  it('80층 기둥의 이름은 자기 괄호 가운데 높이에 그대로 놓인다(벌릴 이유가 없다)', () => {
    const l = layoutStack({ entity: big({ groups: groups(big(), [20, 60]) }), foot, fit, lang: 'en' })
    for (const b of l.brackets) expect(b.label.y + b.label.h / 2).toBeCloseTo((b.y0 + b.y1) / 2, 6)
  })

  it('12층 기둥처럼 묶음이 낮으면 이름끼리 겹치지 않게 벌리되 순서(위가 위)는 지키고, 선으로 자기 괄호에 잇는다', () => {
    for (const k of [0.5, 0.62, 0.8]) {
      const l = layoutStack({ entity: small({ groups: groups(small(), [4, 8]) }), foot, fit: { ...fit, k }, lang: 'ko' })
      const labels = l.brackets.map((b) => b.label)
      for (let i = 1; i < labels.length; i += 1) {
        expect(boxesOverlap(labels[i - 1], labels[i])).toBe(false)
        expect(labels[i].y).toBeLessThan(labels[i - 1].y)
      }
      for (const b of l.brackets) {
        expect(b.lead.a.y).toBeCloseTo((b.y0 + b.y1) / 2, 6)
        expect(b.lead.b.y).toBeCloseTo(b.label.y + b.label.h / 2, 6)
      }
    }
  })

  it('꺼낸 판 하나의 괄호("한 층")는 꺼낸 판의 오른쪽 모서리 옆에 세운다', () => {
    const e = big({ pick: 40, groups: [{ from: 40, to: 40, label: { ko: '한 층', en: 'One layer' }, active: true }] })
    const l = layoutStack({ entity: e, foot, fit, lang: 'ko' })
    const corner = project({ x: foot.x1 + STACK.pull, y: foot.y0, z: 0 }, fit)
    expect(l.brackets[0].x).toBeCloseTo(corner.x + STACK.gap, 6)
  })
})

describe('이름 벌리기', () => {
  it('겹치지 않으면 그대로 두고, 겹치면 원래 두려던 자리의 평균을 지키며 최소 간격으로 벌린다', () => {
    expect(spreadLabels({ want: [100, 50, 0], gap: 18 })).toEqual([100, 50, 0])
    const s = spreadLabels({ want: [30, 20, 10], gap: 18 })
    expect(s[0] - s[1]).toBeCloseTo(18, 6)
    expect(s[1] - s[2]).toBeCloseTo(18, 6)
    expect((s[0] + s[1] + s[2]) / 3).toBeCloseTo(20, 6)
  })
})

describe('올라가기', () => {
  it('앞 모서리를 따라 맨 아래 판 가운데에서 맨 위 판 가운데까지 가고, 판 수만큼 멈춘다', () => {
    const e = big({ climb: { kind: 'prompt', seconds: 4.5 } })
    const l = layoutStack({ entity: e, foot, fit, lang: 'ko' })
    const at = (z: number) => project({ x: foot.x1, y: foot.y1, z }, fit)
    expect(l.climb!.from.y).toBeCloseTo(at(STACK.pitch / 2).y, 6)
    expect(l.climb!.to.y).toBeCloseTo(at(stackTop({ layers: 80 }) - STACK.pitch / 2).y, 6)
    expect(l.climb!.stops).toBe(80)
    expect(l.climb!.seconds).toBe(4.5)
  })

  it('올라가기가 없으면 없다', () => {
    expect(layoutStack({ entity: big(), foot, fit, lang: 'ko' }).climb).toBeUndefined()
  })
})

describe('맞춤에 넣는 조각', () => {
  /** 맞춤에 넣는 조각(단위 좌표 + px)을 그 맞춤에서의 화면 상자로 바꾼다 */
  const rectAt = (s: { at: { x: number; y: number }; dx: number; dy: number; w: number; h: number }, f: Fit): Box => ({
    x: f.ox + s.at.x * f.k + s.dx,
    y: f.oy + s.at.y * f.k + s.dy,
    w: s.w,
    h: s.h,
  })
  const inside = (a: Box, b: Box) => a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.w <= b.x + b.w + 0.01 && a.y + a.h <= b.y + b.h + 0.01

  it('괄호 이름은 k 0.5~0.8의 어느 맞춤에서도 맞춤에 넣는 조각 안에 들어간다(두 언어)', () => {
    for (const e of [big({ groups: groups(big(), [20, 60]) }), small({ groups: groups(small(), [4, 8]) }), big({ pick: 40, groups: [{ from: 40, to: 40, label: { ko: '한 층', en: 'One layer' } }] })]) {
      const shapes = stackFitShapes({ entity: e, foot })
      const rects = shapes.flatMap((s) => (s.shape.kind === 'rect' ? [s.shape] : []))
      for (const k of [0.5, 0.56, 0.62, 0.68, 0.74, 0.8])
        for (const lang of ['ko', 'en'] as Lang[]) {
          const f = { ox: 200, oy: 300, k }
          for (const b of layoutStack({ entity: e, foot, fit: f, lang }).brackets) {
            expect(
              rects.some((r) => inside(b.label, rectAt(r, f))),
              `${e.layers} ${k} ${lang} ${b.text}`,
            ).toBe(true)
          }
        }
    }
  })

  it('이름 칸(flats)은 괄호마다 하나다', () => {
    const l = layoutStack({ entity: big({ groups: groups(big(), [20, 60]) }), foot, fit, lang: 'ko' })
    expect(stackFlats(l).map((f) => f.id)).toEqual(['stacklabel:0', 'stacklabel:1', 'stacklabel:2'])
  })
})

// ── 8강: 학습 데이터(paper), 읽은 부분(lit), 수정(fix) ─────────

describe('학습 데이터(8강)', () => {
  const pile = (over: Partial<StackEntity> = {}): StackEntity =>
    big({ label: { ko: '읽은 글 · 15조 토큰', en: 'Text read · 15T tokens' }, layers: 20, paper: true, ...over })
  const pf = { x0: 0, y0: 0, x1: PAPER.w, y1: PAPER.d }

  it('학습 데이터는 밑면이 넓고 종이가 얇다. 7강의 층을 쌓은 기둥의 치수는 그대로다', () => {
    expect(stackDims(pile())).toEqual(PAPER)
    expect(stackDims(big())).toEqual({ w: STACK.w, d: STACK.d, pitch: STACK.pitch })
    expect(PAPER.pitch).toBeLessThan(STACK.pitch)
    expect(PAPER.w).toBeGreaterThan(STACK.w)
    expect(stackSolids({ entity: pile(), foot: pf })).toEqual([{ kind: 'box', ...pf, z0: 0, z1: 20 * PAPER.pitch }])
    // 80층 기둥 옆의 낮은 더미다
    expect(stackTop({ layers: 20, pitch: PAPER.pitch })).toBeLessThan(stackTop({ layers: 80 }) / 4)
  })

  it('읽은 부분은 아래부터 lit장이다. 0이면 없고, 20이면 모두다', () => {
    const litOf = (lit?: number) => stackSlabs({ entity: pile(lit === undefined ? {} : { lit }), foot: pf, fit }).map((s) => s.lit)
    expect(litOf()).toEqual(Array(20).fill(false))
    expect(litOf(0)).toEqual(Array(20).fill(false))
    expect(litOf(2)).toEqual([true, true, ...Array(18).fill(false)])
    expect(litOf(20)).toEqual(Array(20).fill(true))
    // 종이 사이는 PAPER.pitch다
    expect(stackSlabs({ entity: pile(), foot: pf, fit })[3].box).toMatchObject({ z0: 3 * PAPER.pitch, z1: 4 * PAPER.pitch })
  })

  it('수정: 왼쪽 모서리를 맨 위에서 맨 아래로 내려간다(판마다 멈춘다). 올라가기와 다른 모서리라 둘이 함께 보인다', () => {
    const l = layoutStack({ entity: big({ fix: { seconds: 3 }, climb: { kind: 'prompt', seconds: 4 } }), foot, fit, lang: 'ko' })
    const left = (z: number) => project({ x: foot.x0, y: foot.y1, z }, fit)
    expect(l.fixGuide).toEqual({ a: left(stackTop({ layers: 80 })), b: left(0) })
    expect(l.fall).toMatchObject({ stops: 80, seconds: 3, delay: 0 })
    // 아래로 가므로 끝의 화면 y가 더 크다
    expect(l.fall!.to.y).toBeGreaterThan(l.fall!.from.y)
    expect(l.fall!.from.x).toBeCloseTo(l.fall!.to.x, 6)
    // 올라가기의 앞 모서리와 x가 다르다
    expect(Math.abs(l.fall!.from.x - l.climb!.from.x)).toBeGreaterThan(40)
    // 수정이 없으면 그리지 않는다(1~7강 그대로)
    const plain = layoutStack({ entity: big(), foot, fit, lang: 'ko' })
    expect(plain.fixGuide).toBeUndefined()
    expect(plain.fall).toBeUndefined()
  })
})
