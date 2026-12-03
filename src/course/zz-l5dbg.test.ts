import { it } from 'vitest'
import { fitScenes, layoutScene } from '../engine/layout'
import { lessonScenes } from './lib'
import { wordsAsNumbers as lesson } from './lessons/words-as-numbers'
it('dbg', () => {
  for (const [w, h] of [[294, 640], [326, 640]]) for (const lang of ['ko', 'en'] as const) {
    const fit = fitScenes({ scenes: lessonScenes(lesson), width: w, height: h })
    const l = layoutScene({ scene: lesson.steps[5].scene, lang, width: w, height: h, fit })
    const m = l.things.map.map!
    const p = m.dots.find((d) => d.id === 'parcel')!
    console.log('DBG', w, lang, 'parcel c', p.c.x.toFixed(0), p.c.y.toFixed(0), 'label', JSON.stringify(p.label), 'others', m.dots.filter((d) => Math.hypot(d.c.x - p.c.x, d.c.y - p.c.y) < 50).map((d) => `${d.id}(${d.c.x.toFixed(0)},${d.c.y.toFixed(0)}) L${d.label.x.toFixed(0)},${d.label.y.toFixed(0)},${d.label.w.toFixed(0)}`).join(' '), 'model pill', JSON.stringify(l.things.model.pill?.box), 'lines', Object.values(l.links).map((g) => g.id + ':' + g.pts.map((q) => `${q.x.toFixed(0)},${q.y.toFixed(0)}`).join(' ')).join(' | '))
  }
})
