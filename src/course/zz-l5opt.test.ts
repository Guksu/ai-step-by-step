import { it } from 'vitest'
import { polygonHitsBox, polygonsOverlap, segmentHitsBox, type Box } from '../engine/iso'
import { fitScenes, layoutScene, pointAlong } from '../engine/layout'
import { lessonScenes } from './lib'
import { wordsAsNumbers as lesson } from './lessons/words-as-numbers'
const AT = (globalThis as any).__L5AT
const MS = (globalThis as any).__L5MS
const MODE = process.env.L5MODE ?? 'tall'
const faults = (w: number, h: number) => {
  const scenes = lessonScenes(lesson)
  const fit = fitScenes({ scenes, width: w, height: h })
  let n = 0
  const why: string[] = []
  for (const si of [0, 1, 3, 7]) {
    const scene = lesson.steps[si].scene
    for (const lang of ['ko', 'en'] as const) {
      const l = layoutScene({ scene, lang, width: w, height: h, fit })
      const things = Object.values(l.things)
      const flats: [string, Box][] = [
        ...things.filter((t) => t.pill).map((t) => [`pill:${t.id}`, t.pill!.box] as [string, Box]),
        ...things.flatMap((t) => (t.marks ?? []).map((m) => [`mark:${t.id}`, m.box] as [string, Box])),
        ...Object.values(l.cards).map((c) => [c.id, c.box] as [string, Box]),
      ]
      for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) if (things[i].outlines.some((a) => things[j].outlines.some((b) => polygonsOverlap(a, b, 12)))) { n++; why.push(`${things[i].id}×${things[j].id}`) }
      for (const t of things) for (const [id, b] of flats) if (!id.endsWith(t.id) && t.outlines.some((o) => polygonHitsBox(o, b))) { n++; why.push(`${id}×${t.id}`) }
      for (const g of Object.values(l.links)) {
        const a = pointAlong({ link: g, dist: g.length - 12 }), b = g.pts[g.pts.length - 1]
        for (const [id, box] of flats) if (segmentHitsBox({ a, b, box, inset: -2 })) { n++; why.push(`arrow ${g.id}/${id}`) }
        for (const [id, box] of flats) for (let i = 1; i < g.pts.length; i++) if (segmentHitsBox({ a: g.pts[i - 1], b: g.pts[i], box, inset: 1 })) { n++; why.push(`${id} covers ${g.id}`); break }
      }
    }
  }
  return { k: fit.k, ok: fit.ok, n, why: [...new Set(why)].join(',') }
}
it('opt', () => {
  const base: any = { model: [...AT.model[MODE]], window: [...AT.window[MODE]], phone: [...AT.phone[MODE]], map: [...AT.map[MODE]] }
  let rnd = 7
  const r = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647 }
  const res: string[] = []
  for (let it = 0; it < Number(process.env.N ?? 200); it++) {
    const c: any = {}
    for (const k of Object.keys(base)) c[k] = (base as any)[k].map((v: number) => v + Math.round((r() - 0.5) * Number(process.env.R ?? 60)))
    if (it === 0) Object.assign(c, base)
    for (const k of Object.keys(c)) AT[k][MODE] = c[k]
    if (MODE === 'wide') { MS.wide = Number(process.env.MSW ?? 300) }
    const [a, b, d] = MODE === 'wide' ? [faults(950, 560), faults(822, 522), faults(600, 520)] : [faults(356, 600), faults(326, 640), faults(294, 640)]
    const e = MODE === 'wide' ? faults(662, 520) : a
    const score = MODE === 'wide' ? (a.k < 0.74 ? 100 : 0) + (b.k < 0.74 ? 100 : 0) + (e.k < 0.74 ? 100 : 0) + (a.n + b.n + d.n + e.n) * 10 - d.k * 50 - e.k * 50 - b.k * 50 : (a.k < 0.62 ? 100 : 0) + a.n * 10 + b.n * 3 + d.n * 3 - b.k * 50 - d.k * 50
    res.push(`${score.toFixed(1)} ${JSON.stringify(c)} k=${a.k.toFixed(2)}/${b.k.toFixed(2)}/${e.k.toFixed(2)}/${d.k.toFixed(2)} n=${a.n}/${b.n}/${d.n} ${a.why}|${b.why}|${d.why}`)
  }
  res.sort((x, y) => parseFloat(x) - parseFloat(y))
  console.log('OPT\n' + res.slice(0, 12).join('\n'))
}, 600000)
