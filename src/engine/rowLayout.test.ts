import { describe, expect, it } from 'vitest'
import { boxesOverlap } from './iso'
import { boxToPoint, labelInk } from './mapLayout'
import { arcWidth, layoutRow, rowCellsOf, rowFitShapes, rowSide, rowStep } from './rowLayout'
import type { Lang, RowEntity } from './types'

const WORDS = {
  ko: ['운동화랑', '양말을', '주문했는데', '운동화만', '왔어요', '그건', '언제 와요?'],
  en: ['I ordered', 'sneakers', 'and socks,', 'but only the sneakers', 'came.', 'When do I get', 'them?'],
}
const STRENGTHS = { ko: [9, 46, 7, 18, 14, 6], en: [6, 9, 44, 18, 11, 6, 6] }

const row = (over: Partial<RowEntity> = {}): RowEntity => ({
  kind: 'row',
  label: { ko: '단어 줄', en: 'Word row' },
  words: WORDS,
  step: { wide: 38, tall: 34 },
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

const fit = { ox: 400, oy: 40, k: 0.7 }
const run = (entity: RowEntity, lang: Lang = 'ko', mode: 'wide' | 'tall' = 'wide') => {
  const side = rowSide(entity, mode)
  return layoutRow({ entity, foot: { x0: 0, y0: 0, x1: side, y1: side }, fit, lang, mode })
}
const focused = (over: Partial<RowEntity> = {}) => row({ focus: { ko: 5, en: 6 }, look: 'strength', strengths: STRENGTHS, ...over })

describe('단어 줄의 칸', () => {
  it('칸은 화면에서 한 세로줄에 위에서 아래로 단어 순서대로 놓이고, 칸 사이는 step × k다', () => {
    const l = run(row())
    const step = rowStep(row(), 'wide') * fit.k
    l.cells.forEach((c, i) => {
      expect(c.c.x).toBeCloseTo(l.cells[0].c.x, 6)
      if (i > 0) expect(c.c.y - l.cells[i - 1].c.y).toBeCloseTo(step, 6)
    })
    expect(l.cells.map((c) => c.text)).toEqual(WORDS.ko)
  })

  it('칸은 바닥의 작은 정사각 받침이고 서로 떨어져 있다. 칸 줄 전체의 밑면 안에 들어간다', () => {
    const e = row()
    const side = rowSide(e, 'wide')
    const l = run(e)
    for (const [i, c] of l.cells.entries()) {
      expect(c.tile.x0).toBeGreaterThanOrEqual(0)
      expect(c.tile.y1).toBeLessThanOrEqual(side + 1e-9)
      if (i > 0) expect(c.tile.x0).toBeGreaterThan(l.cells[i - 1].tile.x1)
    }
  })

  it('보는 단어는 focus, 가장 센 것은 strong, 본 단어는 seen, 보는 단어 뒤는 later다(한국어 "언제 와요?")', () => {
    expect(run(focused()).cells.map((c) => c.state)).toEqual(['seen', 'strong', 'seen', 'seen', 'seen', 'focus', 'later'])
    expect(run(focused(), 'en').cells.map((c) => c.state)).toEqual(['seen', 'seen', 'strong', 'seen', 'seen', 'seen', 'focus'])
  })

  it('보는 단어만 있고 연결이 없으면(2단계) 모두 plain이다. 보는 법(look)이 있을 때만 뒤를 흐리게 한다', () => {
    expect(run(row({ focus: { ko: 5, en: 6 } })).cells.map((c) => c.state)).toEqual(['plain', 'plain', 'plain', 'plain', 'plain', 'focus', 'plain'])
  })
})

describe('이름과 강도 글자', () => {
  it('강도 글자는 본 단어의 이름 뒤에 온다: "양말을 46%", 보는 단어 자신도 "그건 6%"', () => {
    const l = run(focused())
    expect(l.cells.map((c) => c.pct ?? null)).toEqual(['9%', '46%', '7%', '18%', '14%', '6%', null])
  })

  it('강도 없이 같은 굵기(even)거나 numbers: false면 강도 글자가 없다', () => {
    expect(run(row({ focus: { ko: 5, en: 6 }, look: 'even' })).cells.every((c) => !c.pct)).toBe(true)
    expect(run(focused({ numbers: false })).cells.every((c) => !c.pct)).toBe(true)
  })

  it('links로 고른 연결만 긋고 그 단어에만 강도를 붙인다(8단계: 그건 → 양말을)', () => {
    const l = run(focused({ links: { ko: [1], en: [2] } }))
    expect(l.arcs.map((a) => [a.from, a.to, a.tone])).toEqual([[5, 1, 'strong']])
    expect(l.cells.map((c) => c.pct ?? null)).toEqual([null, '46%', null, null, null, null, null])
  })

  it('이름은 칸 줄의 왼쪽에 오른쪽 끝을 맞춰 놓이고, 서로 겹치지 않는다(두 언어, 두 배치)', () => {
    for (const lang of ['ko', 'en'] as Lang[])
      for (const mode of ['wide', 'tall'] as const) {
        const l = run(focused(), lang, mode)
        const right = l.cells[0].label.x + l.cells[0].label.w
        for (const c of l.cells) {
          expect(c.label.x + c.label.w).toBeCloseTo(right, 6)
          // 칸(마름모)의 왼쪽 꼭짓점보다 왼쪽에 있다
          expect(c.label.x + c.label.w).toBeLessThan(c.c.x - (c.tile.x1 - c.tile.x0) * 0.866 * fit.k + 0.01)
        }
        for (let i = 0; i < l.cells.length; i += 1) for (let j = i + 1; j < l.cells.length; j += 1) expect(boxesOverlap(l.cells[i].label, l.cells[j].label, 2)).toBe(false)
      }
  })

  it('k가 가장 작은 좁은 배치(0.54)에서도 이름은 늘 자기 칸에 가장 가깝다(다른 칸은 2px 넘게 더 멀다)', () => {
    for (const k of [0.54, 0.62, 0.74])
      for (const lang of ['ko', 'en'] as Lang[]) {
        const e = focused()
        const side = rowSide(e, 'tall')
        const l = layoutRow({ entity: e, foot: { x0: 0, y0: 0, x1: side, y1: side }, fit: { ox: 300, oy: 40, k }, lang, mode: 'tall' })
        for (const c of l.cells) {
          const ink = labelInk(c.label)
          const own = boxToPoint(ink, c.c)
          for (const o of l.cells) if (o !== c) expect(boxToPoint(ink, o.c), `${lang} ${k} ${c.text} → ${o.text}`).toBeGreaterThan(own + 2)
        }
      }
  })

  it('보는 단어와 가장 센 단어는 굵은 이름이라 폭을 굵게 잰다', () => {
    const cells = rowCellsOf({ entity: focused(), lang: 'ko' })
    expect(cells.filter((c) => c.bold).map((c) => c.text)).toEqual(['양말을', '그건'])
  })
})

describe('연결', () => {
  it('연결은 보는 단어에서 앞의 단어와 자기 자신으로 간다(한국어 6개, 영어 7개). 가장 센 것은 strong이고 맨 나중에 그린다', () => {
    const ko = run(focused())
    expect(ko.arcs).toHaveLength(6)
    expect(ko.arcs[ko.arcs.length - 1]).toMatchObject({ from: 5, to: 1, tone: 'strong', pct: 46 })
    expect(ko.arcs.filter((a) => a.tone === 'strong')).toHaveLength(1)
    expect(run(focused(), 'en').arcs).toHaveLength(7)
  })

  it('굵기는 강도에 따라 늘고(가장 센 것이 확실히 굵다), 6%도 2px 이상이다', () => {
    expect(arcWidth(46)).toBeGreaterThan(arcWidth(18) * 1.8)
    expect(arcWidth(6)).toBeGreaterThanOrEqual(2)
    const l = run(focused())
    const w = (to: number) => l.arcs.find((a) => a.to === to)!.width
    expect(w(1)).toBeGreaterThan(w(3))
    expect(w(3)).toBeGreaterThan(w(4))
    expect(w(4)).toBeGreaterThan(w(0))
  })

  it('연결은 이름과 반대로 칸 줄의 오른쪽에만 있다. 화면 점이 칸 줄보다 왼쪽으로 가지 않는다', () => {
    for (const lang of ['ko', 'en'] as Lang[]) {
      const l = run(focused({ all: true }), lang)
      const x = l.cells[0].c.x
      for (const a of l.arcs) for (const p of a.pts) expect(p.x).toBeGreaterThan(x - 0.5)
    }
  })

  it('한 단어에서 나간 곡선은 먼 단어일수록 더 멀리 솟는다(서로 엇갈리지 않고 포개진다)', () => {
    const l = run(focused())
    const peak = (to: number) => Math.max(...l.arcs.find((a) => a.to === to)!.pts.map((p) => p.x))
    expect(peak(0)).toBeGreaterThan(peak(1))
    expect(peak(1)).toBeGreaterThan(peak(2))
    expect(peak(3)).toBeGreaterThan(peak(4))
  })

  // 칸 실루엣(마름모)의 화면 반폭: 밑면 한 변 × 0.866 × k. 칸 줄이 곧게 아래로 놓여 모든 칸의 가운데 x가 같다
  const half = (l: ReturnType<typeof run>, k = fit.k) => (l.cells[0].tile.x1 - l.cells[0].tile.x0) * 0.866 * k
  const variants = () =>
    (['ko', 'en'] as Lang[]).flatMap((lang) => (['wide', 'tall'] as const).flatMap((mode) => [run(focused(), lang, mode), run(focused({ all: true }), lang, mode)]))

  it('바로 옆 칸으로 가는 곡선도 칸 밖으로 칸 폭 하나 넘게 솟는다(가장 센 연결이 이웃 칸이어도 보인다)', () => {
    for (const l of variants()) {
      const edge = l.cells[0].c.x + half(l)
      for (const a of l.arcs.filter((x) => x.from !== x.to)) {
        const peak = Math.max(...a.pts.map((p) => p.x))
        expect(peak - edge, `${a.from}→${a.to}`).toBeGreaterThanOrEqual(2 * half(l) - 0.01)
      }
    }
  })

  it('곡선은 칸의 오른쪽 꼭짓점에서 나가고 들어오며, 어느 칸의 실루엣에도 들어가지 않는다', () => {
    for (const l of variants()) {
      const edge = l.cells[0].c.x + half(l)
      for (const a of l.arcs) {
        expect(a.pts[0].x).toBeCloseTo(edge, 6)
        expect(a.pts[a.pts.length - 1].x).toBeCloseTo(edge, 6)
        for (const p of a.pts) expect(p.x).toBeGreaterThan(edge - 0.01)
      }
    }
  })

  it('자기 자신을 보는 고리는 칸 오른쪽 밖으로 칸 폭 하나 넘게 나간다("그건 6%"가 보인다)', () => {
    for (const l of variants()) {
      const self = l.arcs.filter((a) => a.from === a.to && a.tone !== 'faint')
      expect(self).toHaveLength(1)
      const edge = l.cells[0].c.x + half(l)
      expect(Math.max(...self[0].pts.map((p) => p.x)) - edge).toBeGreaterThanOrEqual(2 * half(l) - 0.01)
    }
  })

  it('모두 보기: 일곱 단어면 연결 28개(n(n+1)/2)를 모두 옅게 긋고 강도 글자는 없다. 뒤의 단어도 옅게 하지 않는다', () => {
    const l = run(row({ all: true, focus: { ko: 5, en: 6 } }))
    expect(l.arcs).toHaveLength(28)
    expect(l.arcs.every((a) => a.tone === 'faint')).toBe(true)
    expect(l.cells.every((c) => !c.pct)).toBe(true)
    expect(l.cells[6].state).toBe('plain')
  })

  it('모두 보기 위에 보는 단어의 연결을 강도에 맞춘 굵기로 얹을 수 있다(6단계, 강도 글자 없이)', () => {
    const l = run(focused({ all: true, numbers: false }))
    expect(l.arcs.filter((a) => a.tone === 'faint')).toHaveLength(28)
    expect(l.arcs.filter((a) => a.tone !== 'faint')).toHaveLength(6)
    expect(l.cells.every((c) => !c.pct)).toBe(true)
  })
})

describe('맞춤에 넣는 조각', () => {
  it('두 언어의 이름 칸(px)과 연결 곡선을 맞춤에 넣는다', () => {
    const e = focused()
    const side = rowSide(e, 'wide')
    const shapes = rowFitShapes({ entity: e, foot: { x0: 0, y0: 0, x1: side, y1: side }, mode: 'wide' })
    expect(shapes.filter((s) => s.shape.kind === 'rect')).toHaveLength(14)
    expect(shapes.filter((s) => s.shape.kind === 'line')).toHaveLength(13)
  })
})
