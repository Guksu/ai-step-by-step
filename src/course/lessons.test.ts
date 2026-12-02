import { describe, expect, it } from 'vitest'
import { boxesOverlap, distanceToEdge, layoutScene, segmentHitsBox, type Box } from '../engine/layout'
import { diff } from '../engine/diff'
import type { Lang, Scene } from '../engine/types'
import { ALL_LESSONS, MODULES } from './modules'
import { LESSONS } from './lessons'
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
  const values: (number | boolean | string)[] =
    c.type === 'slider'
      ? Array.from({ length: Math.floor((c.max - c.min) / c.step) + 1 }, (_, i) => c.min + i * c.step)
      : c.type === 'toggle'
        ? [true, false]
        : c.options.map((o) => o.value)
  return [
    ...base,
    ...values.map((v) => {
      const view = step.view!(v)
      const extra = c.type === 'slider' ? [view.metrics, c.format(v as number)] : view.metrics
      return { label: `view(${String(v)})`, scene: view.scene, extra }
    }),
  ]
}

const lessons = Object.values(LESSONS)

describe('모듈 목록', () => {
  it('9모듈 · 40레슨, id가 겹치지 않는다', () => {
    expect(MODULES).toHaveLength(9)
    expect(ALL_LESSONS).toHaveLength(40)
    expect(new Set(ALL_LESSONS.map((l) => l.id)).size).toBe(40)
  })

  it('"모두" 길은 18레슨이다', () => {
    expect(ALL_LESSONS.filter((l) => l.track === 'everyone')).toHaveLength(18)
  })

  it('준비 표시와 레슨 데이터가 맞는다', () => {
    const ready = ALL_LESSONS.filter((l) => l.ready).map((l) => l.id).sort()
    expect(ready).toEqual(Object.keys(LESSONS).sort())
  })

  it('목록의 글도 두 벌이고 영어 칸에 한글이 없다', () => {
    for (const t of collectTexts(MODULES)) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
      expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
    }
  })
})

describe.each(lessons.map((l) => [l.id, l] as const))('레슨 %s', (_id, lesson: Lesson) => {
  const everyText = [
    ...collectTexts(lesson),
    ...lesson.steps.flatMap((s, i) => stepScenes(s).flatMap((v) => collectTexts([v.scene, v.extra], `steps[${i}].${v.label}`))),
  ]

  it('모든 글에 ko·en이 있다', () => {
    expect(everyText.length).toBeGreaterThan(50)
    for (const t of everyText) {
      expect(t.ko.trim(), t.path).not.toBe('')
      expect(t.en.trim(), t.path).not.toBe('')
    }
  })

  it('영어 칸에 한글이 없다', () => {
    for (const t of everyText) expect(HANGUL.test(t.en), `${t.path}: ${t.en}`).toBe(false)
  })

  it('"모두" 레슨의 한국어 본문에는 영어(코드·약어)가 없다 — 용어 뒤 괄호 한 번만 허용', () => {
    if (lesson.track !== 'everyone') return
    const strip = (s: string) =>
      s
        .replace(/<[^>]+>/g, '')
        .replace(/\(([a-z ]+)\)/g, '') // 토큰(token)처럼 용어 뒤 괄호
    const forBuilders = new Set(lesson.steps.map((s) => s.forBuilders?.ko))
    for (const t of everyText) {
      if (forBuilders.has(t.ko)) continue
      expect(/[A-Za-z]/.test(strip(t.ko)), `${t.path}: ${t.ko}`).toBe(false)
    }
  })

  it('목표의 단계가 범위 안이다', () => {
    for (const g of lesson.goals) {
      expect(g.step).toBeGreaterThanOrEqual(1)
      expect(g.step).toBeLessThanOrEqual(lesson.steps.length)
    }
  })

  it('지표는 레슨이 정한 칩만 쓴다', () => {
    const ids = new Set(lesson.metrics.map((m) => m.id))
    for (const step of lesson.steps) for (const v of stepScenes(step)) {
      const m = Array.isArray(v.extra) ? v.extra[0] : v.extra
      for (const k of Object.keys(m as object)) expect(ids.has(k), k).toBe(true)
    }
  })

  it('선과 흐름은 있는 부품·선만 가리키고, 부품마다 wide·tall 자리가 있다', () => {
    lesson.steps.forEach((step, i) => {
      for (const { label, scene } of stepScenes(step)) {
        const where = `steps[${i}].${label}`
        for (const [id, e] of Object.entries(scene.entities)) {
          expect(e.at.wide, `${where}.${id}`).toHaveLength(2)
          expect(e.at.tall, `${where}.${id}`).toHaveLength(2)
        }
        for (const [id, link] of Object.entries(scene.links)) {
          expect(scene.entities[link.from], `${where}.links.${id}.from`).toBeDefined()
          expect(scene.entities[link.to], `${where}.links.${id}.to`).toBeDefined()
        }
        for (const flow of scene.flows) for (const r of flow.route) expect(scene.links[r], `${where} flow ${r}`).toBeDefined()
      }
    })
  })

  it('흐름마다 id가 있고 꼴에 맞는 값이 있다(stream은 rate, burst는 count)', () => {
    for (const step of lesson.steps) for (const { scene } of stepScenes(step)) {
      const ids = scene.flows.map((f) => f.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const f of scene.flows) {
        if (f.mode === 'stream') expect(f.rate, f.id).toBeGreaterThan(0)
        else expect(f.count, f.id).toBeGreaterThan(0)
      }
    }
  })

  it('장면에 부품·선이 들어오면 "바뀐 것"에 + 줄이, 나가면 − 줄이 있다', () => {
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      const d = diff({ prev: i === 0 ? null : lesson.steps[i - 1].scene, next: step.scene })
      const entered = [...d.entities, ...d.links].filter((x) => x.status === 'enter').map((x) => x.id)
      const exited = [...d.entities, ...d.links].filter((x) => x.status === 'exit').map((x) => x.id)
      const lines = (step.changes ?? []).map((c) => c.ko.trim()[0])
      if (entered.length && !lines.includes('+')) problems.push(`step ${i + 1}: 들어옴 ${entered.join(',')} — + 줄 없음`)
      if (exited.length && !lines.includes('-')) problems.push(`step ${i + 1}: 나감 ${exited.join(',')} — − 줄 없음`)
    })
    expect(problems).toEqual([])
  })

  it('범례는 흐름에 나오는 패킷 종류를 모두 담는다', () => {
    const kinds = new Set(lesson.steps.flatMap((s) => s.scene.flows.flatMap((f) => [f.kind, f.returnKind].filter(Boolean))))
    for (const k of kinds) expect(lesson.legend).toContain(k)
  })

  // 무대 크기: 넓은 배치(폭 600 이상, 높이 360~520)와 좁은 배치(폭 600 미만, 높이 520).
  // 1920·1440·1200·1024 화면의 실제 무대(950×520·822×468·582×520·654×399)와 가장자리 값(600·360)을 함께 본다
  const SIZES: [number, number][] = [
    [1000, 360],
    [950, 520],
    [822, 468],
    [700, 360],
    [662, 374],
    [654, 399],
    [600, 360],
    [600, 520],
    [598, 520],
    [582, 520],
    [440, 520],
    [398, 520],
    [356, 520],
    [326, 520],
  ]
  const LANGS: Lang[] = ['ko', 'en']

  it.each(SIZES)('%i×%i 무대: 부품·라벨이 겹치지 않고, 선이 남의 부품을 가로지르지 않고, 화살촉이 변 위에 있다', (width, height) => {
    const problems: string[] = []
    lesson.steps.forEach((step, i) => {
      for (const { label, scene } of stepScenes(step)) for (const lang of LANGS) {
        const where = `${lang} step ${i + 1} ${label}`
        const l = layoutScene({ scene, lang, width, height })
        const items: [string, Box][] = [
          ...Object.entries(l.boxes).map(([id, b]) => [id, b] as [string, Box]),
          ...Object.entries(l.links)
            .filter(([, g]) => g.label)
            .map(([id, g]) => [`label:${id}`, g.label!.box] as [string, Box]),
        ]
        for (const [id, b] of items) {
          if (b.x < 0 || b.y < 0 || b.x + b.w > width + 0.5 || b.y + b.h > height + 0.5) {
            problems.push(`${where}: ${id} 무대 밖 ${JSON.stringify(b)}`)
          }
        }
        for (let a = 0; a < items.length; a += 1)
          for (let b = a + 1; b < items.length; b += 1)
            if (boxesOverlap(items[a][1], items[b][1])) problems.push(`${where}: ${items[a][0]} × ${items[b][0]}`)
        for (const [id, g] of Object.entries(l.links)) {
          const link = scene.links[id]
          if (g.length < 24) problems.push(`${where}: 선 ${id}가 너무 짧다 (${Math.round(g.length)})`)
          // 선은 자기 양 끝이 아닌 부품을 가로지르지 않는다(다른 선의 라벨도)
          for (const [other, b] of items) {
            if (other === link.from || other === link.to || other === `label:${id}`) continue
            if (segmentHitsBox({ a: { x: g.x1, y: g.y1 }, b: { x: g.x2, y: g.y2 }, box: b, inset: 1 }))
              problems.push(`${where}: 선 ${id}가 ${other}를 가로지른다`)
          }
          // 화살촉 끝은 가리키는 부품(선이 닿는 사각형)의 변 위에 있다
          const target = l.boxes[link.to].anchor
          const d = distanceToEdge({ p: { x: g.x2, y: g.y2 }, box: target })
          if (d > 1) problems.push(`${where}: 선 ${id}의 화살촉이 ${link.to}의 변에서 ${d.toFixed(1)}px 떨어졌다`)
        }
      }
    })
    expect(problems).toEqual([])
  })
})

describe('1강 9단계 — 답 길이 막대', () => {
  const step = LESSONS['question-journey'].steps[8]
  const c = step.control
  const values = c && c.type === 'slider' ? Array.from({ length: c.max - c.min + 1 }, (_, i) => c.min + i) : []

  it('패킷의 빈도는 값과 상관없이 같다 — 빨라 보이면 안 된다', () => {
    const flows = values.map((v) => JSON.stringify(step.view!(v).scene.flows))
    expect(values.length).toBeGreaterThan(2)
    expect(new Set(flows).size).toBe(1)
  })

  it('말풍선은 줄 수를 고정하지 않고, 값이 커지면 말풍선과 띠의 답 구간이 함께 자란다', () => {
    const heights = values.map((v) => {
      const scene = step.view!(v).scene
      const answer = scene.entities.answer
      expect(answer.kind === 'bubble' && answer.maxLines).toBeFalsy()
      const l = layoutScene({ scene, lang: 'ko', width: 822, height: 468 })
      const strip = l.boxes.window.body
      const seg = strip.kind === 'strip' ? strip.segments.find((s) => s.role === 'model')!.w : 0
      return { h: l.boxes.answer.h, seg }
    })
    for (let i = 1; i < heights.length; i += 1) {
      expect(heights[i].h).toBeGreaterThanOrEqual(heights[i - 1].h)
      expect(heights[i].seg).toBeGreaterThan(heights[i - 1].seg)
    }
    expect(heights[heights.length - 1].h).toBeGreaterThan(heights[0].h)
  })
})
