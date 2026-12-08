import { it } from 'vitest'
import { fitInputs, TIGHT_BELOW } from './engine/layout'
import { fitDrawing } from './engine/iso'
import { lessonScenes } from './course/lib'
import { whereItLearned } from './course/lessons/where-it-learned'

const SIZES: [number, number][] = [[950, 560], [822, 522], [662, 520], [600, 520], [584, 600], [398, 600], [356, 600], [326, 640], [294, 640]]
it('per group', () => {
  for (const [width, height] of SIZES) {
    const { shapes, groups } = fitInputs({ scenes: lessonScenes(whereItLearned), width, height })
    const ks = groups.map((g) => {
      const f = fitDrawing({ width, height, margin: width < TIGHT_BELOW ? 12 : 24, shapes: shapes.map((s) => s.shape), cards: [], groups: [{ shapes: g.shapes, cards: g.cards.map((c) => c.box) }] })
      return f.ok ? f.k : 0
    })
    console.log(width, ks.join(' '), '| cards:', groups.map((g) => [...new Set(g.cards.map((c) => c.name))].join('+')).join(' '))
  }
})
