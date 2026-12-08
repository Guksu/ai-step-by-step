import { it } from 'vitest'
import { fitInputs, fitScenes } from './engine/layout'
import type { FitShape } from './engine/iso'
const placeShape = (s: FitShape, f: { ox: number; oy: number; k: number }) =>
  s.kind === 'rect' ? { kind: 'rect' as const, box: { x: s.at.x * f.k + f.ox + s.dx, y: s.at.y * f.k + f.oy + s.dy, w: s.w, h: s.h }, pts: [] } : { kind: s.kind, pts: s.pts.map((p) => ({ x: p.x * f.k + f.ox, y: p.y * f.k + f.oy })), box: { x: 0, y: 0, w: 0, h: 0 } }
import { lessonScenes } from './course/lib'
import { whereItLearned } from './course/lessons/where-it-learned'
import { stackingLayers } from './course/lessons/stacking-layers'

const SIZES: [number, number][] = [[950, 560], [822, 522], [662, 520], [654, 520], [600, 520], [584, 600], [398, 600], [356, 600], [326, 640], [294, 640]]
it('diag', () => {
  for (const [name, lesson] of [['L8', whereItLearned], ['L7', stackingLayers]] as const) {
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
      const { shapes, groups } = fitInputs({ scenes: lessonScenes(lesson), width, height })
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      const ext: Record<string, number[]> = {}
      for (const s of shapes) {
        const p = placeShape(s.shape, { ox: 0, oy: 0, k: Number(process.env.K ?? 1) })
        const pts = p.kind === 'rect' ? [{ x: p.box.x, y: p.box.y }, { x: p.box.x + p.box.w, y: p.box.y + p.box.h }] : p.pts
        for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y)
          const e = ext[s.name] ?? [Infinity, Infinity, -Infinity, -Infinity]; ext[s.name] = [Math.min(e[0], q.x), Math.min(e[1], q.y), Math.max(e[2], q.x), Math.max(e[3], q.y)] }
      }
      const tops = groups.map((g) => Math.min(...g.cards.map((c) => c.box.y)))
      console.log(name, width, height, 'k', fit.k, 'ok', fit.ok, 'unit', Math.round(x1 - x0), Math.round(y1 - y0), 'cardTops', tops.map(Math.round).join(','))
      if (process.env.EXT && width === Number(process.env.EXT)) for (const [n, e] of Object.entries(ext)) console.log('   ', n, e.map(Math.round).join(' '))
    }
  }
})
