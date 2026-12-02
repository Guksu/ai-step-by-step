import { beforeAll, describe, expect, it } from 'vitest'
import { diff } from '../engine/diff'
import { boxesOverlap, polygonHitsBox, polygonsOverlap, segmentHitsBox, type Box, type Point } from '../engine/iso'
import { fitScenes, isHiddenAt, layoutScene, modeFor, pointAlong, type SceneLayout } from '../engine/layout'
import { measureBubble } from '../engine/measure'
import type { Lang, Scene } from '../engine/types'
import { controlValues, lessonScenes } from './lib'
import { ALL_LESSONS, LESSON_STEPS, MODULES } from './modules'
import { loadLesson, READY_LESSON_IDS } from './lessons'
import type { Lesson, Step } from './types'

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/

type Found = { path: string; ko: string; en: string }

/** 객체를 돌며 { ko, en } 꼴의 글을 모두 모은다 */
const collectTexts = (value: unknown, path = ''): Found[] => {
  if (!value || typeof value !== 'object') return []
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
  if (keys.length === 2 && keys.includes('ko') && keys.includes('en')) {
    return [{ path, ko: String(obj.ko), en: String(obj.en) }]
  }
  return keys.flatMap((k) => collectTexts(obj[k], `${path}.${k}`))
}

/** 조작이 있는 단계는 모든 값의 장면을 펼친다 */
const stepScenes = (step: Step): { label: string; scene: Scene; extra: unknown }[] => {
  const base = [{ label: 'scene', scene: step.scene, extra: step.metrics }]
  const c = step.control
  if (!c || !step.view) return base
  return [
    ...base,
    ...controlValues(step).map((v) => {
      const view = step.view!(v)
      const extra = c.type === 'slider' ? [view.metrics, c.format(v as number)] : view.metrics
      return { label: `view(${String(v)})`, scene: view.scene, extra }
    }),
  ]
}

const lessons: Lesson[] = []
beforeAll(async () => {
  for (const id of READY_LESSON_IDS) lessons.push((await loadLesson(id))!)
})

describe('모듈 목록', () => {
  it('9모듈 · 40레슨, id가 겹치지 않는다', () => {
    expect(MODULES).toHaveLength(9)
    expect(ALL_LESSONS).toHaveLength(40)
    expect(new Set(ALL_LESSONS.map((l) => l.id)).size).toBe(40)
  })

  it('"모두" 길은 18레슨이다', () => {
    expect(ALL_LESSONS.filter((l) => l.track === 'everyone')).toHaveLength(18)
  })

  it('준비 표시·단계 수와 레슨 데이터가 맞는다', () => {
    const ready = ALL_LESSONS.filter((l) => l.ready).map((l) => l.id).sort()
    expect(ready).toEqual([...READY_LESSON_IDS].sort())
    for (const l of lessons) expect(LESSON_STEPS[l.id]).toBe(l.steps.length)
  })

  it('목록의 글도 두 벌이고 영어 칸에 한글이 없다', () => {
    for (const t of collectTexts(MODULES)) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
      expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
    }
  })
})

/** 지난 예시(국수집)의 낱말이 남지 않았는지 — 1강의 예시는 온라인 쇼핑몰 고객센터다 */
const OLD_EXAMPLE = /국수|매워|맵게|맵기|비빔|칼국수|만두|noodle|spicy|guksu|kalguksu|dumpling|menu|메뉴/i

describe('레슨 글', () => {
  it.each(READY_LESSON_IDS)('%s: 모든 글에 ko·en이 있고, 영어 칸에 한글이 없다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const everyText = [
      ...collectTexts(lesson),
      ...lesson.steps.flatMap((s, i) => stepScenes(s).flatMap((v) => collectTexts([v.scene, v.extra], `steps[${i}].${v.label}`))),
    ]
    expect(everyText.length).toBeGreaterThan(50)
    for (const t of everyText) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
      expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
      expect(OLD_EXAMPLE.test(t.ko) || OLD_EXAMPLE.test(t.en), `${t.path}: ${t.ko} / ${t.en}`).toBe(false)
    }
    // "모두" 레슨의 한국어 본문에는 영어(코드·약어)가 없다 — 용어 뒤 괄호 한 번만 허용
    if (lesson.track === 'everyone') {
      const strip = (s: string) => s.replace(/<[^>]+>/g, '').replace(/\(([a-z ]+)\)/g, '')
      const forBuilders = new Set(lesson.steps.map((s) => s.forBuilders?.ko))
      for (const t of everyText) {
        if (forBuilders.has(t.ko)) continue
        expect(/[A-Za-z]/.test(strip(t.ko)), `${t.path}: ${t.ko}`).toBe(false)
      }
    }
  })
})

describe('레슨 데이터', () => {
  it.each(READY_LESSON_IDS)('%s: 목표·지표·선·흐름·범례가 맞는다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    for (const g of lesson.goals) {
      expect(g.step).toBeGreaterThanOrEqual(1)
      expect(g.step).toBeLessThanOrEqual(lesson.steps.length)
    }
    const ids = new Set(lesson.metrics.map((m) => m.id))
    lesson.steps.forEach((step, i) => {
      for (const { label, scene, extra } of stepScenes(step)) {
        const where = `steps[${i}].${label}`
        const m = Array.isArray(extra) ? extra[0] : extra
        for (const k of Object.keys(m as object)) expect(ids.has(k), `${where} metric ${k}`).toBe(true)
        for (const [eid, e] of Object.entries(scene.entities)) {
          expect(e.at.wide, `${where}.${eid}`).toHaveLength(2)
          expect(e.at.tall, `${where}.${eid}`).toHaveLength(2)
        }
        for (const [lid, link] of Object.entries(scene.links)) {
          expect(scene.entities[link.from], `${where}.links.${lid}.from`).toBeDefined()
          expect(scene.entities[link.to], `${where}.links.${lid}.to`).toBeDefined()
          // 점선은 한 가지 뜻(앞으로 나올 자리)만 — 선은 늘 실선이다
          expect(link.style ?? 'solid', `${where}.links.${lid}`).toBe('solid')
        }
        const fids = scene.flows.map((f) => f.id)
        expect(new Set(fids).size).toBe(fids.length)
        for (const f of scene.flows) {
          for (const r of f.route) expect(scene.links[r], `${where} flow ${f.id} → ${r}`).toBeDefined()
          if (f.mode === 'stream') expect((f.rate ?? 0) > 0 || f.follow !== undefined, f.id).toBe(true)
          else expect(f.count, f.id).toBeGreaterThan(0)
          if (f.after) expect(scene.flows.some((g) => g.id === f.after && g.mode === 'burst'), `${where} ${f.id} after`).toBe(true)
          if (f.follow) expect(scene.flows.some((g) => g.id === f.follow), `${where} ${f.id} follow`).toBe(true)
        }
      }
    })
    const kinds = new Set(lesson.steps.flatMap((s) => s.scene.flows.flatMap((f) => [f.kind, f.returnKind].filter(Boolean))))
    for (const k of kinds) expect(lesson.legend).toContain(k)
  })

  it.each(READY_LESSON_IDS)('%s: 부품·선·조작이 들어오면 "바뀐 것"에 + 줄이, 나가면 − 줄이 있다', (id) => {
    const lesson = lessons.find((l) => l.id === id)!
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      const prev = i === 0 ? null : lesson.steps[i - 1]
      const d = diff({ prev: prev?.scene ?? null, next: step.scene })
      const entered = [...d.entities, ...d.links].filter((x) => x.status === 'enter').map((x) => x.id)
      const exited = [...d.entities, ...d.links].filter((x) => x.status === 'exit').map((x) => x.id)
      if (step.control && !prev?.control) entered.push('control')
      if (prev?.control && !step.control) exited.push('control')
      const lines = (step.changes ?? []).map((c) => c.ko.trim()[0])
      if (entered.length && !lines.includes('+')) problems.push(`step ${i + 1}: 들어옴 ${entered.join(',')} — + 줄 없음`)
      if (exited.length && !lines.includes('-')) problems.push(`step ${i + 1}: 나감 ${exited.join(',')} — − 줄 없음`)
    })
    expect(problems).toEqual([])
  })
})

// ── 1강의 단계별 약속(docs/design.md 7절) ─────────────────

describe('1강 — 단계별로 지킬 것', () => {
  const lesson = () => lessons.find((l) => l.id === 'question-journey')!
  const step = (n: number) => lesson().steps[n - 1]
  const readChip = (s: { metrics: Step['metrics'] }, lang: Lang) => {
    const v = s.metrics.read?.value
    return v === undefined ? undefined : typeof v === 'string' ? v : v[lang]
  }

  it('띠 제목의 수는 칩 "읽은 양"과 같다(답이 붙은 단계는 "+ 답 N"으로 나눠 적는다)', () => {
    lesson().steps.forEach((s, i) => {
      for (const { scene, extra } of stepScenes(s)) {
        const w = scene.entities.window
        const m = (Array.isArray(extra) ? extra[0] : extra) as Step['metrics']
        if (!w || w.kind !== 'strip' || w.ghost || !m.read) continue
        for (const lang of ['ko', 'en'] as const) {
          const chip = readChip({ metrics: m }, lang)!.replace(/조각| tokens/, '')
          expect(w.title![lang], `step ${i + 1}`).toContain(` · ${chip}`)
          const hasAnswer = w.segments.some((x) => x.id === 'answer')
          expect(/\+/.test(w.title![lang]), `step ${i + 1}`).toBe(hasAnswer)
        }
      }
    })
  })

  it('3단계: 질문은 받는 글의 질문 구간(끝)에 닿는다', () => {
    expect(step(3).scene.links.ask.toAnchor).toEqual({ segment: 'question' })
  })

  it('8단계: 읽기 묶음이 먼저, 쓰기·끝에 붙이기는 그 뒤. 띠에 답 구간이 없고 말풍선은 "…"에서 시작한다', () => {
    const s = step(8).scene
    const w = s.entities.window
    expect(w.kind === 'strip' && w.segments.some((x) => x.id === 'answer')).toBe(false)
    const read = s.flows.find((f) => f.id === 'read')!
    expect(read.mode).toBe('burst')
    for (const f of s.flows.filter((f) => f.id !== 'read')) expect(f.after, f.id).toBe('read')
    const answer = s.entities.answer
    expect(answer.kind === 'bubble' && answer.live).toEqual({ flow: 'write', from: 0 })
    expect(read.count!).toBeGreaterThan(step(4).scene.flows.find((f) => f.id === 'read')!.count!)
  })

  it('6·9단계: 끝에 붙인 조각이 다시 모델로 읽힌다(한 바퀴에 한 조각), 쓰기는 그 바퀴를 따른다', () => {
    for (const n of [6, 9]) {
      const flows = step(n).scene.flows
      const append = flows.find((f) => f.id === 'append')!
      expect(append.route).toEqual(['append', 'read'])
      expect(append.max).toBe(1)
      expect(flows.find((f) => f.id === 'write')!.follow).toBe('append')
    }
  })

  it('7·10단계: 답이 끝나 흐름이 없다', () => {
    expect(step(7).scene.flows).toEqual([])
    expect(step(10).scene.flows).toEqual([])
  })

  it('9단계 조절 막대: 빈도는 같고, 조각 수 막대·띠의 답 구간이 자라고, 첫 글자까지는 그대로다', () => {
    const s = step(9)
    const values = controlValues(s) as number[]
    expect(values.length).toBeGreaterThan(2)
    const views = values.map((v) => s.view!(v))
    expect(new Set(views.map((v) => JSON.stringify(v.scene.flows))).size).toBe(1)
    expect(new Set(views.map((v) => JSON.stringify(v.metrics.first))).size).toBe(1)
    const bars = views.map((v) => {
      const a = v.scene.entities.answer
      return a.kind === 'bubble' ? a.pieces!.total / a.pieces!.max : 0
    })
    for (let i = 1; i < bars.length; i += 1) expect(bars[i]).toBeGreaterThan(bars[i - 1])
    const answerSize = views.map((v) => {
      const w = v.scene.entities.window
      return w.kind === 'strip' ? Number(w.segments.find((x) => x.id === 'answer')!.size) : 0
    })
    for (let i = 1; i < answerSize.length; i += 1) expect(answerSize[i]).toBeGreaterThan(answerSize[i - 1])
  })

  it('9단계 말풍선: 한 문장 답은 "+N조각"이 없고, 앞부분만 적은 긴 답은 남은 조각 수를 보인다', () => {
    const s = step(9)
    const more = (v: number, lang: Lang) => {
      const a = s.view!(v).scene.entities.answer
      return a.kind === 'bubble' ? measureBubble({ entity: a, lang, mode: 'wide', maxWidth: 400 }).more : undefined
    }
    for (const lang of LANGS) {
      expect(more(1, lang), lang).toBeUndefined()
      expect(more(5, lang), lang).toMatch(/\+[\d,]+/)
    }
  })

  it('3단계 본문은 "컨텍스트 창"이라는 말을 쓰지 않는다', () => {
    for (const p of step(3).body) expect(p.ko).not.toContain('컨텍스트 창')
  })

  it('10단계 제목은 시간만 말하고, 정산표의 세 경우를 본문에도 적는다', () => {
    expect(step(10).title.ko).not.toContain('돈')
    expect(step(10).title.en.toLowerCase()).not.toContain('money')
    const body = step(10).body.map((p) => p.ko).join(' ')
    for (const n of ['0.4', '0.8', '1.2', '1.1', '1.9', '8.6', '9.0']) expect(body).toContain(n)
  })
})

// ── 배치: 모든 단계·언어·조작 값·무대 크기에서 ─────────────
// 무대 크기는 실제 화면의 그림 칸이다: 1920·1440(넓음), 1280·1024(좁은 넓음), 1200 언저리(세로 배치의 가장 넓은 것),
// 768·390·360·320(세로 배치)

const SIZES: [number, number][] = [
  [950, 560],
  [822, 522],
  [662, 520],
  [654, 520],
  [600, 520],
  [584, 600],
  [398, 600],
  [356, 600],
  [326, 640],
  [294, 640],
]
const LANGS: Lang[] = ['ko', 'en']

const ARROW = 12

/** 꺾은선의 한 점에서 가장 가까운 거리 */
const distToPolyline = (p: Point, pts: Point[]) => {
  let best = Infinity
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t))
  }
  return best
}

const problemsOf = ({ l, scene, where }: { l: SceneLayout; scene: Scene; where: string }) => {
  const problems: string[] = []
  const { width, height } = l
  const things = Object.values(l.things)
  const flats: [string, Box][] = [
    ...Object.values(l.cards).map((c) => [c.id, c.box] as [string, Box]),
    ...things.filter((t) => t.pill).map((t) => [`pill:${t.id}`, t.pill!.box] as [string, Box]),
    ...Object.values(l.links)
      .filter((g) => g.label)
      .map((g) => [`label:${g.id}`, g.label!.box] as [string, Box]),
  ]
  for (const [id, b] of flats) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > width + 0.5 || b.y + b.h > height + 0.5) problems.push(`${where}: ${id} 무대 밖`)
  }
  for (const t of things) {
    for (const o of t.outlines) for (const p of o) if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) problems.push(`${where}: ${t.id} 무대 밖`)
    for (const [id, b] of flats) if (t.outlines.some((o) => polygonHitsBox(o, b))) problems.push(`${where}: ${id} × 물건 ${t.id}`)
  }
  // 물건끼리 화면에서 겹치지 않는다(둥근 모서리로 양쪽이 6px씩 부푸므로 12px 띄운다)
  for (let i = 0; i < things.length; i += 1)
    for (let j = i + 1; j < things.length; j += 1) {
      const a = things[i]
      const b = things[j]
      if (a.outlines.some((pa) => b.outlines.some((pb) => polygonsOverlap(pa, pb, 12)))) problems.push(`${where}: 물건 ${a.id} × ${b.id}`)
    }
  for (let i = 0; i < flats.length; i += 1)
    for (let j = i + 1; j < flats.length; j += 1) if (boxesOverlap(flats[i][1], flats[j][1])) problems.push(`${where}: ${flats[i][0]} × ${flats[j][0]}`)

  const links = Object.values(l.links)
  for (const g of links) {
    const link = scene.links[g.id]
    // 선은 자기 양 끝이 아닌 물건의 바닥을 지나지 않는다(바닥 좌표에서)
    for (const t of things) {
      if (t.id === link.from || t.id === link.to || t.entity.ghost) continue
      const f = t.geom.foot
      const box = { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 }
      for (let i = 1; i < g.floor.length; i += 1) if (segmentHitsBox({ a: g.floor[i - 1], b: g.floor[i], box, inset: 0.5 })) problems.push(`${where}: 선 ${g.id}가 ${t.id}의 바닥을 지난다`)
    }
    if (g.visible < 0.6) problems.push(`${where}: 선 ${g.id}가 ${Math.round(g.visible * 100)}%만 보인다`)
    if (!g.over && !['bottom', 'right'].includes(g.toSide)) problems.push(`${where}: 선 ${g.id}의 화살촉이 보이지 않는 변(${g.toSide})에 닿는다`)
    // 화살촉(끝 12px)은 물건에도, 카드·알약에도 가리지 않는다
    for (let d = g.length - ARROW; d <= g.length; d += 2) {
      if (isHiddenAt(g, d)) {
        problems.push(`${where}: 선 ${g.id}의 화살촉이 물건에 가린다`)
        break
      }
    }
    const a = pointAlong({ link: g, dist: g.length - ARROW })
    const b = g.pts[g.pts.length - 1]
    for (const [id, box] of flats) if (segmentHitsBox({ a, b, box, inset: -2 })) problems.push(`${where}: 선 ${g.id}의 화살촉을 ${id}가 가린다`)
    // 카드·알약이 선을 덮지 않는다(자기 라벨은 선 옆에 붙는다)
    for (const [id, box] of flats) {
      if (id === `label:${g.id}`) continue
      for (let i = 1; i < g.pts.length; i += 1) if (segmentHitsBox({ a: g.pts[i - 1], b: g.pts[i], box, inset: 1 })) problems.push(`${where}: ${id}가 선 ${g.id}를 덮는다`)
    }
    // 라벨은 자기 선에 가장 가깝다(어느 선의 이름인지 헷갈리지 않게)
    if (g.label) {
      const c = { x: g.label.box.x + g.label.box.w / 2, y: g.label.box.y + g.label.box.h / 2 }
      const own = distToPolyline(c, g.pts)
      for (const o of links) if (o.id !== g.id && distToPolyline(c, o.pts) < own - 0.5) problems.push(`${where}: 라벨 ${g.id}가 선 ${o.id}에 더 가깝다`)
    }
  }
  // 두 선이 끝점을 함께 쓰지 않는다(화면에서 14px 이상 떨어진다)
  const ends = links.flatMap((g) => [
    { id: `${g.id}:from`, p: g.pts[0] },
    { id: `${g.id}:to`, p: g.pts[g.pts.length - 1] },
  ])
  for (let i = 0; i < ends.length; i += 1)
    for (let j = i + 1; j < ends.length; j += 1) {
      if (ends[i].id.split(':')[0] === ends[j].id.split(':')[0]) continue
      if (Math.hypot(ends[i].p.x - ends[j].p.x, ends[i].p.y - ends[j].p.y) < 14) problems.push(`${where}: ${ends[i].id}와 ${ends[j].id}가 붙어 있다`)
    }
  return problems
}

describe('1강 배치', () => {
  it.each(SIZES)('%i×%i 무대: 겹침·가림·무대 밖·끝점이 없고, 맞춤이 성립한다', (width, height) => {
    const lesson = lessons.find((l) => l.id === 'question-journey')!
    const scenes = lessonScenes(lesson)
    const fit = fitScenes({ scenes, width, height })
    expect(fit.ok, `${width}×${height} 맞춤`).toBe(true)
    expect(fit.k).toBeGreaterThanOrEqual(0.5)
    expect(fit.k).toBeLessThanOrEqual(0.8)
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      for (const { label, scene } of stepScenes(step)) for (const lang of LANGS) {
        const l = layoutScene({ scene, lang, width, height, fit })
        expect(l.mode).toBe(modeFor(width))
        problems.push(...problemsOf({ l, scene, where: `${width}x${height} ${lang} step ${i + 1} ${label}` }))
      }
    })
    expect([...new Set(problems)]).toEqual([])
  })
})
