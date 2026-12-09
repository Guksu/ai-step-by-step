import { it } from 'vitest'
import { fitScenes, layoutScene } from '../engine/layout'
import { lessonScenes } from '../course/lib'
import { teachingByExample as L } from '../course/lessons/teaching-by-example'
import { beingSpecific as B } from '../course/lessons/being-specific'
it('dbg', () => {
  for (const [w, h] of [[356, 600], [294, 640]]) for (const [les, n] of [[L, 9], [B, 9]] as const) {
    const fit = fitScenes({ scenes: lessonScenes(les), width: w, height: h })
    for (const lang of ['ko', 'en'] as const) {
      const l = layoutScene({ scene: les.steps[n].scene, lang, width: w, height: h, fit })
      console.log('D', w, les.id, lang, Object.values(l.cards).map((c) => `${c.id} ${Math.round(c.box.w)}x${Math.round(c.box.h)}`).join(' | '))
    }
  }
})
