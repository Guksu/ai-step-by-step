import { it } from 'vitest'
import { fitScenes, fitInputs } from '../engine/layout'
import { lessonScenes } from './lib'
import { wordsAsNumbers as lesson } from './lessons/words-as-numbers'
it('fit bounds', () => {
  for (const [w, h] of [[356, 600], [294, 640]]) {
    const sc = lessonScenes(lesson)
    const f = fitScenes({ scenes: sc, width: w, height: h })
    const { shapes } = fitInputs({ scenes: sc, width: w, height: h })
    const ext = shapes.map(({ name, shape: s }: any) => {
      const xs: number[] = s.kind === 'rect' ? [f.ox + f.k * s.at.x + s.dx, f.ox + f.k * s.at.x + s.dx + s.w] : s.pts.map((p: any) => f.ox + f.k * p.x)
      return { name, l: Math.min(...xs), r: Math.max(...xs) }
    })
    const ey = shapes.map(({ name, shape: s }: any) => {
      const ys: number[] = s.kind === 'rect' ? [f.oy + f.k * s.at.y + s.dy, f.oy + f.k * s.at.y + s.dy + s.h] : s.pts.map((p: any) => f.oy + f.k * p.y)
      return { name, t: Math.min(...ys), b: Math.max(...ys) }
    })
    ey.sort((a, b) => a.t - b.t); console.log(`FIT ${w} TOP`, ey.slice(0, 4).map((e) => `${e.name}:${e.t.toFixed(0)}`).join(' '))
    ey.sort((a, b) => b.b - a.b); console.log(`FIT ${w} BOTTOM`, ey.slice(0, 4).map((e) => `${e.name}:${e.b.toFixed(0)}`).join(' '))
    const { groups } = fitInputs({ scenes: sc, width: w, height: h }) as any
    console.log(`FIT ${w} CARDS`, [...new Set(groups.flatMap((g: any) => g.cards.map((c: any) => `${c.name}:${c.box.y.toFixed(0)}-${(c.box.y + c.box.h).toFixed(0)}`)))].join(' '))
    ext.sort((a, b) => a.l - b.l)
    console.log(`FIT ${w} k=${f.k.toFixed(3)} LEFT`, ext.slice(0, 4).map((e) => `${e.name}:${e.l.toFixed(0)}`).join(' '))
    ext.sort((a, b) => b.r - a.r)
    console.log(`FIT ${w} RIGHT`, ext.slice(0, 4).map((e) => `${e.name}:${e.r.toFixed(0)}`).join(' '))
  }
})
it('fit modes', () => {
  for (const [w, h] of [[356, 600], [294, 640], [326, 640], [584, 600], [398, 600]]) {
    const sc = lessonScenes(lesson)
    const a = fitScenes({ scenes: sc, width: w, height: h }).k
    const bw = fitScenes({ scenes: sc, width: w, height: 5000 }).k
    const bh = fitScenes({ scenes: sc, width: 5000, height: h }).k
    const noCards = fitScenes({ scenes: sc.map((s) => ({ ...s, entities: Object.fromEntries(Object.entries(s.entities).filter(([, e]: any) => !['bubble', 'card', 'table', 'blank', 'recap', 'tokens', 'list', 'legend'].includes(e.kind))) })), width: w, height: h }).k
    console.log(`MODE ${w}x${h} k=${a.toFixed(3)} widthOnly=${bw.toFixed(3)} heightOnly=${bh.toFixed(3)} noCards=${noCards.toFixed(3)}`)
  }
})
