import { it } from 'vitest'
import { fitScenes, layoutScene } from '../engine/layout'
import { boxToPoint, labelInk } from '../engine/mapLayout'
import { boxesOverlap } from '../engine/iso'
import { lessonScenes, controlValues } from './lib'
import { wordsAsNumbers as lesson0 } from './lessons/words-as-numbers'

const SIZES: [number, number][] = [[950, 560], [822, 522], [662, 520], [654, 520], [600, 520], [584, 600], [398, 600], [356, 600], [326, 640], [294, 640]]
it('l5 diag', () => {
  const lesson = lesson0
  const only = process.env.SZ ? process.env.SZ.split(',').map(Number) : null
  for (const [width, height] of SIZES) {
    if (only && !only.includes(width)) continue
    const t0 = performance.now()
    const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
    let faults = 0
    const ex: string[] = []
    let mapW = 0, mapH = 0
    lesson.steps.forEach((st, i) => {
      if (i < 3) return
      const scenes = [{ l: '', s: st.scene }, ...(st.view ? controlValues(st).map((v) => ({ l: String(v), s: st.view!(v).scene })) : [])]
      for (const { l: label, s: scene } of scenes)
        for (const lang of ['ko', 'en'] as const) {
          const lay = layoutScene({ scene, lang, width, height, fit })
          const t = lay.things.map
          if (!t?.map) continue
          const xs = t.outlines.flat().map((p) => p.x), ys = t.outlines.flat().map((p) => p.y)
          mapW = Math.max(...xs) - Math.min(...xs); mapH = Math.max(...ys) - Math.min(...ys)
          for (const d of t.map.dots) {
            const ink = labelInk(d.label)
            const own = boxToPoint(ink, d.c)
            for (const o of t.map.dots) if (o !== d && boxToPoint(ink, o.c) < own + 1) { faults++; if (ex.length < 6) ex.push(`${lang} s${i + 1}${label} ${d.id}<${o.id}`) }
            for (const o of t.map.dots) if (boxesOverlap(ink, { x: o.c.x - o.rx, y: o.c.y - o.ry, w: o.rx * 2, h: o.ry * 2 })) { faults++; if (ex.length < 6) ex.push(`${lang} s${i + 1}${label} ${d.id} covers ${o.id}`) }
          }
        }
    })
    console.log(`${width}x${height} k=${fit.k.toFixed(2)} ok=${fit.ok} map ${mapW.toFixed(0)}x${mapH.toFixed(0)} (${((mapW / width) * 100).toFixed(0)}% w) faults=${faults} ${ex.join(' | ')} ${(performance.now() - t0).toFixed(0)}ms`)
  }
}, 120000)
