import { it } from 'vitest'
import { fitScenes } from '../engine/layout'
import { lessonScenes } from '../course/lib'
import { teachingByExample as L } from '../course/lessons/teaching-by-example'
it('dbg', () => {
  const s = lessonScenes(L)
  for (const [w, h0] of [[356, 600], [294, 640]]) for (const d of [0, 100, 200]) console.log('H', w, d, s.map((x, i) => { const f = fitScenes({ scenes: [x], width: w, height: h0 + d }); return `${i}:${f.k.toFixed(2)}${f.ok ? '' : '!'}` }).join(' '))
})
