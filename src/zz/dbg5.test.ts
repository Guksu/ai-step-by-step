import { it } from 'vitest'
import { fitScenes } from '../engine/layout'
import { lessonScenes } from '../course/lib'
import { teachingByExample as L } from '../course/lessons/teaching-by-example'
import type { Scene, StripEntity, StripSegment } from '../engine/types'
const segs = (s: Scene, f: (x: StripSegment) => StripSegment): Scene => ({ ...s, entities: { ...s.entities, window: { ...(s.entities.window as StripEntity), segments: (s.entities.window as StripEntity).segments.map(f) } } })
it('dbg', () => {
  const all = lessonScenes(L)
  const s3 = all[2]
  const s9 = all[13]
  const variants: Record<string, Scene> = {
    s3: s3,
    s3none: segs(s3, (x) => ({ ...x, mark: undefined })),
    s3left: segs(s3, (x) => (x.mark ? { ...x, markSide: 'left' } : x)),
    s9: s9,
    s9norow: segs(s9, (x) => ({ ...x, markRow: undefined })),
    s9fmtonly: segs(s9, (x) => (x.id === 'format' ? x : { ...x, mark: undefined })),
    s9exonly: segs(s9, (x) => (x.id === 'format' ? { ...x, mark: undefined } : x)),
    s9last: segs(s9, (x) => (x.id === 'ex-chelsea' ? { ...x, mark: undefined } : x.id === 'ex-liner' ? { ...x, mark: { ko: '세 줄 그대로', en: 'Still three lines' } } : x.id === 'format' ? { ...x, markRow: undefined } : x)),
  }
  for (const [n, s] of Object.entries(variants)) console.log('V', n, [[356, 600], [294, 640], [398, 600], [326, 640], [600, 520], [584, 600]].map(([w, h]) => { const f = fitScenes({ scenes: [s], width: w, height: h }); return `${w}:${f.k.toFixed(2)}${f.ok ? '' : '!'}` }).join(' '))
})
