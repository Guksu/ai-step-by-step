import { it } from 'vitest'
import { fitInputs, TIGHT_BELOW } from './engine/layout'
import { fitDrawing, type FitShape } from './engine/iso'
import { lessonScenes } from './course/lib'
import { whereItLearned } from './course/lessons/where-it-learned'

const bb = (s: FitShape, f: { ox: number; oy: number; k: number }) => {
  if (s.kind === 'rect') return { x: s.at.x * f.k + f.ox + s.dx, y: s.at.y * f.k + f.oy + s.dy, w: s.w, h: s.h }
  const xs = s.pts.map((p) => p.x * f.k + f.ox), ys = s.pts.map((p) => p.y * f.k + f.oy)
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}
it('group detail', () => {
  const [width, height, gi, k] = [Number(process.env.W), Number(process.env.H), Number(process.env.G), Number(process.env.K)]
  const { shapes, groups } = fitInputs({ scenes: lessonScenes(whereItLearned), width, height })
  const g = groups[gi]
  const all = fitDrawing({ width, height, margin: width < TIGHT_BELOW ? 12 : 24, shapes: shapes.map((s) => s.shape), cards: [], groups: [{ shapes: g.shapes, cards: [] }] })
  console.log('nocard fit', all)
  const f = { ox: all.ox, oy: all.oy, k }
  for (const i of g.shapes) { const b = bb(shapes[i].shape, f); console.log('shape', shapes[i].name, [b.x, b.y, b.x + b.w, b.y + b.h].map(Math.round).join(' ')) }
  for (const c of g.cards) console.log('card', c.name, [c.box.x, c.box.y, c.box.x + c.box.w, c.box.y + c.box.h].map(Math.round).join(' '))
})
