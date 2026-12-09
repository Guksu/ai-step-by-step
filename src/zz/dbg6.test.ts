import { it } from 'vitest'
import { fitScenes } from '../engine/layout'
import { lessonScenes } from '../course/lib'
import { teachingByExample as L } from '../course/lessons/teaching-by-example'
import type { Scene } from '../engine/types'
const mv = (s: Scene, pos: Record<string, [number, number]>): Scene => ({ ...s, entities: Object.fromEntries(Object.entries(s.entities).map(([k, e]) => [k, pos[k] ? { ...e, at: { ...e.at, tall: pos[k] } } : e])) })
it('dbg', () => {
  const base = lessonScenes(L)
  const res: [number, string][] = []
  for (const wx of [-240, -200, -160]) for (const wy of [-40, 0, 40]) for (const [mx, my] of [[196, 94], [196, 134], [236, 94], [160, 120]]) for (const [px, py] of [[10, 190], [-30, 210], [40, 230]]) {
    const pos = { window: [wx, wy] as [number, number], model: [mx, my] as [number, number], phone: [px, py] as [number, number] }
    const scenes = base.map((s) => mv(s, pos))
    const ks = [[356, 600], [294, 640]].map(([w, h]) => { const f = fitScenes({ scenes, width: w, height: h }); return f.ok ? f.k : 0 })
    res.push([Math.min(...ks), JSON.stringify(pos) + ' ' + ks.join('/')])
  }
  res.sort((a, b) => b[0] - a[0])
  console.log('B', res.slice(0, 10).map((r) => `${r[0].toFixed(2)} ${r[1]}`).join('\nB '))
}, 900000)
