import { it } from 'vitest'
import { layoutCards, sceneFor } from './engine/layout'
import { lessonScenes } from './course/lib'
import { whereItLearned } from './course/lessons/where-it-learned'

it('cards', () => {
  const [width, height] = [Number(process.env.W ?? 356), Number(process.env.H ?? 600)]
  const scenes = lessonScenes(whereItLearned)
  scenes.forEach((whole, i) => {
    for (const lang of ['ko', 'en'] as const) {
      const cs = layoutCards({ scene: sceneFor(whole, 'tall'), lang, mode: 'tall', width, height })
      console.log(i, lang, cs.map((c) => `${c.id}@${Math.round(c.box.x)},${Math.round(c.box.y)} ${Math.round(c.box.w)}x${Math.round(c.box.h)}`).join(' | '))
    }
  })
})
