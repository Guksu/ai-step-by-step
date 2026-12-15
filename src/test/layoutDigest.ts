// 배치 결과의 지문 — 엔진을 고친 묶음이 1 ~ 18강의 그림을 옮기지 않았는지 픽셀 비교보다 빨리, 모든 무대 크기·단계·조작 값·언어에서 본다.
// 장면 데이터가 아니라 배치 결과(맞춤 k · 물건 실루엣과 이름 알약 · 카드 상자 · 선의 꺾은선과 이름 자리)를 잰다 — 새 속성의 기본값이
// 그림을 바꾸면 장면 데이터가 같아도 잡히고, 데이터만 늘고 그림이 같으면 잡히지 않는다
import type { Box, Point } from '../engine/iso'
import { fitScenes, layoutScene } from '../engine/layout'
import type { Scene } from '../engine/types'
import { lessonScenes } from '../course/lib'
import type { Lesson } from '../course/types'
import { LANGS, stepScenes } from './lessonHelpers'

const r = (n: number) => Math.round(n * 100) / 100
const pt = (p: Point) => [r(p.x), r(p.y)]
const box = (b: Box) => [r(b.x), r(b.y), r(b.w), r(b.h)]

/** FNV-1a 32비트 — 의존성 없이 짧은 지문 */
export const fnv = (s: string) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

const sceneDigest = ({ scene, lang, width, height, fit }: { scene: Scene; lang: 'ko' | 'en'; width: number; height: number; fit: ReturnType<typeof fitScenes> }) => {
  const l = layoutScene({ scene, lang, width, height, fit })
  return {
    mode: l.mode,
    order: l.order,
    things: Object.values(l.things).map((t) => [
      t.id,
      t.outlines.map((o) => o.map(pt)),
      t.pill ? box(t.pill.box) : null,
      (t.marks ?? []).map((m) => JSON.stringify(m, (_k, v) => (typeof v === 'number' ? r(v) : v))),
      t.dropTag ? box(t.dropTag.box) : null,
    ]),
    cards: Object.values(l.cards).map((c) => [c.id, box(c.box)]),
    links: Object.values(l.links).map((k) => [k.id, k.pts.map(pt), k.hidden.map(([a, b]) => [r(a), r(b)]), k.label ? box(k.label.box) : null]),
  }
}

/** 레슨 하나 · 무대 크기 하나의 지문(모든 단계 · 조작 값 · 두 언어) */
export const layoutDigest = ({ lesson, width, height }: { lesson: Lesson; width: number; height: number }) => {
  const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
  const parts: unknown[] = [[r(fit.k), r(fit.ox), r(fit.oy), fit.ok]]
  lesson.steps.forEach((step) => {
    for (const { scene } of stepScenes(step)) for (const lang of LANGS) parts.push(sceneDigest({ scene, lang, width, height, fit }))
  })
  return { k: r(fit.k), hash: fnv(JSON.stringify(parts)) }
}
