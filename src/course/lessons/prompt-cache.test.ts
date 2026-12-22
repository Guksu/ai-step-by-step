// 프롬프트 캐시(07의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/32-prompt-cache.md, 글 규칙은 docs/writing.md 7.34절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, PanelEntity, StripEntity } from '../../engine/types'
import { REST, TIMES, TOTAL } from '../lib/promptCache'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { changedView, LESSON_32, promptCache as lesson } from './prompt-cache'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['cached', 'cost', 'first'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const windowOf = (n: number) => step(n).scene.entities.window as StripEntity
const covered = (e: StripEntity) => e.segments.filter((s) => s.overlay === 'cache').map((s) => s.id)
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
const flowIds = (n: number) => step(n).scene.flows.map((f) => f.id)

describe('프롬프트 캐시 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 4 · 5 · 7 · 8 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'insight', 'insight', 'problem', 'solution', 'insight', 'tradeoff', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('prompt-cache')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([4, 5, 7, 8, 9])
    expect(LESSON_32.NEXT_READY?.id).toBe('what-not-to-share')
  })

  it('지표 칩(설계 4절). 나쁨 톤은 6단계의 비용뿐', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, '4,050달러', '1.1초'],
      [null, '4,050달러', '1.1초'],
      ['0', null, '1.1초'],
      ['8,000', null, '0.4초'],
      ['8,000', '810달러', '0.4초'],
      ['0', '4,961달러', '1.1초'],
      ['8,000', '819달러', '0.4초'],
      ['2,000', null, '0.9초'],
      ['0', null, '1.1초'],
      [null, null, null],
    ])
    expect(lesson.steps.map((s) => Object.entries(s.metrics).filter(([, v]) => v?.tone === 'bad').map(([id]) => id))).toEqual([[], [], [], [], [], ['cost'], [], [], [], []])
  })

  it('띠의 합은 제목의 수와 같고, 점무늬는 캐시에 든 앞부분에만 있다', () => {
    for (const [i, s] of lesson.steps.entries()) {
      const w = s.scene.entities.window as StripEntity
      const sum = w.segments.reduce((t, x) => t + (x.size as number), 0)
      expect(w.title!.ko, `step ${i + 1}`).toContain(sum.toLocaleString('en-US'))
    }
    const front = ['tools', 'notes']
    expect(lesson.steps.map((_, i) => covered(windowOf(i + 1)))).toEqual([[], [], front, front, front, [], front, ['tools'], [], front])
    // 3단계만 저장한 뒤에 나타난다
    expect(windowOf(3).segments.filter((s) => s.overlayAfter).map((s) => s.overlayAfter)).toEqual(['store-first', 'store-first'])
    for (const n of [4, 5, 7, 8, 10]) expect(windowOf(n).segments.some((s) => s.overlayAfter)).toBe(false)
  })

  it('시각은 6단계에 맨 앞, 7단계부터 질문 바로 앞. 옮겨도 합은 같다', () => {
    expect(windowOf(6).segments.map((s) => s.id)).toEqual(['now', 'tools', 'notes', 'past', 'question'])
    for (const n of [7, 8, 9]) expect(windowOf(n).segments.map((s) => s.id)).toEqual(['tools', 'notes', 'past', 'now', 'question'])
    // 복습의 띠는 본문이 말하는 9,000토큰(810달러)과 같다
    expect(windowOf(10).segments.map((s) => s.id)).toEqual(['tools', 'notes', 'past', 'question'])
  })

  it('저장은 다 읽은 뒤에(3 · 6 · 8 · 9단계), 꺼내 쓰기는 캐시에서 읽는 단계에만(4 · 5 · 7 · 8단계)', () => {
    const has = (word: string) => lesson.steps.flatMap((_, i) => (flowIds(i + 1).some((f) => f.startsWith(word)) ? [i + 1] : []))
    expect(has('store')).toEqual([3, 6, 8, 9])
    expect(has('reuse')).toEqual([4, 5, 7, 8])
    for (const n of [3, 6, 8, 9]) {
      const flows = step(n).scene.flows
      expect(flows.find((f) => f.id.startsWith('store'))!.after).toBe(flows.find((f) => f.id.startsWith('read'))!.id)
    }
  })

  it('8단계 만져 보기: 바뀐 자리의 앞까지만 캐시에서 읽는다', () => {
    const got = ['question', 'notes', 'tools'].map((v) => {
      const { scene, metrics } = changedView(v)
      const w = scene.entities.window as StripEntity
      return { chips: chipOf(metrics), covered: covered(w), mark: w.segments.filter((s) => s.mark).map((s) => s.id), store: 'store' in scene.links }
    })
    expect(got).toEqual([
      { chips: ['8,000', null, '0.4초'], covered: ['tools', 'notes'], mark: ['question'], store: false },
      { chips: ['2,000', null, '0.9초'], covered: ['tools'], mark: ['notes'], store: true },
      { chips: ['0', null, '1.1초'], covered: [], mark: ['tools'], store: true },
    ])
    expect(chipOf(changedView('notes').metrics)).toEqual(chipOf(step(8).metrics))
  })

  it('읽기 묶음은 새로 읽는 양에 비례한다', () => {
    const count = (n: number) => step(n).scene.flows.find((f) => f.id.startsWith('read'))!.count
    expect([count(3), count(4)]).toEqual([TOTAL / 250, REST / 250])
  })

  it('비용 표는 더하면 맞고, 9단계 막대는 몇 배인지에 비례한다', () => {
    const values = (n: number) => card<PanelEntity>(n, 'sum').lines.map((l) => Number((l.value as { en: string }).en.replace(/[$,]/g, '')))
    for (const n of [5, 6]) expect(values(n)[0] + values(n)[1]).toBe(values(n)[2])
    const items = card<BarsEntity>(9, 'twice').items
    expect(items.map((x) => x.p * TIMES.expired)).toEqual([2, 1.35, 2.5].map((v) => expect.closeTo(v, 5)))
  })
})

describe('프롬프트 캐시 — 글', () => {
  it('숫자가 견본이라고 1단계에서 말하고, 조건은 "~라고 할게요"로 밝힌다', () => {
    expect(bodyOf(1)).toContain('견본')
    expect(bodyOf(1, 'en')).toContain('examples')
    expect(bodyOf(5)).toContain('10분의 1이라고 할게요')
    expect(bodyOf(9)).toContain('5분이 지나면 사라진다고 할게요')
  })

  it('용어는 3단계에서 뜻을 말한 뒤 처음 나온다', () => {
    for (const n of [1, 2]) {
      expect(bodyOf(n), `step ${n}`).not.toContain('캐시')
      expect(bodyOf(n, 'en'), `step ${n}`).not.toMatch(/\bcach/i)
    }
    expect(step(3).body[0].ko).toContain('<span class="term">프롬프트 캐시</span>')
    expect(step(3).body[0].en).toContain('<span class="term">prompt caching</span>')
  })

  it('캐시는 답을 저장하지 않고, 답이 나빠지지 않는다고 말한다', () => {
    expect(bodyOf(4)).toContain('답을 저장해 두었다가 꺼내는 것은 아니에요')
    expect(bodyOf(4, 'en')).toContain("doesn't hold answers")
  })

  it('본문에는 KV · API · JSON · 적중률 같은 말을 쓰지 않는다(만드는 사람에게 상자에만)', () => {
    for (const lang of ['ko', 'en'] as const) for (const t of proseText(lang)) expect(t).not.toMatch(/\b(KV|API|JSON|TTL|prefix)\b|적중|hit rate/)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })
})
