// 모델 고르기(07의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/33-choosing-models.md, 글 규칙은 docs/writing.md 7.35절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, BoardEntity, BubbleEntity, PanelEntity, StackEntity } from '../../engine/types'
import { monthOf, saving, THRESHOLDS, VOLUMES } from '../lib/choosing'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { choosingModels as lesson, LESSON_33, thresholdView } from './choosing-models'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['share', 'cost', 'rate'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
/** 굵은 테두리가 붙는(큰 모델만 쓸 때와 결과가 다른) 칸의 번호 */
const changed = (b: BoardEntity) => b.cells.flatMap((c, i) => (c.was !== undefined && c.was !== c.result ? [i + 1] : []))
const inStage = (n: number) => ['phone', 'router', 'small', 'big'].filter((id) => step(n).scene.entities[id])

describe('모델 고르기 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 4 · 5 · 6 · 8 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'problem', 'insight', 'technique', 'insight', 'problem', 'solution', 'tradeoff', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('choosing-models')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([4, 5, 6, 8, 9])
    expect(LESSON_33.NEXT_READY?.id).toBe('limits-retries-observability')
  })

  it('지표 칩(설계 4절). 나쁨 톤은 모두 작은 모델인 3 · 4단계의 통과율뿐', () => {
    const big = ['100%', '900달러', '85%']
    const small = ['0%', '180달러', '60%']
    const split = ['30%', '408달러', '80%']
    const ruled = ['35%', '444달러', '85%']
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([big, big, small, small, split, split, split, ruled, ruled, ruled])
    expect(lesson.steps.flatMap((s, i) => Object.entries(s.metrics).filter(([, v]) => v?.tone === 'bad').map(([id]) => `${i + 1} ${id}`))).toEqual(['3 rate', '4 rate'])
  })

  it('작은 모델은 3단계부터, 나누는 곳은 5단계부터 선다. 큰 모델의 더미가 더 높다', () => {
    expect(lesson.steps.map((_, i) => inStage(i + 1).join(' '))).toEqual([
      ...Array(2).fill('phone big'),
      ...Array(2).fill('phone small big'),
      ...Array(6).fill('phone router small big'),
    ])
    expect(card<StackEntity>(3, 'big').layers).toBeGreaterThan(card<StackEntity>(3, 'small').layers)
  })

  it('점의 수는 두 모델의 몫을 따르고 늘 20개다', () => {
    const dots = (flows: { id: string; count?: number }[]) => ['small', 'big'].map((id) => flows.find((f) => f.id.endsWith(`-${id}`))?.count ?? 0)
    expect(lesson.steps.map((s) => dots(s.scene.flows))).toEqual([[0, 20], [0, 20], [20, 0], [20, 0], [14, 6], [14, 6], [14, 6], [13, 7], [13, 7], [13, 7]])
    expect(THRESHOLDS.map((f) => dots(thresholdView(f).scene.flows))).toEqual([[8, 12], [14, 6], [17, 3], [19, 1]])
  })

  it('판에서 굵은 테두리는 큰 모델만 쓸 때보다 더 틀린 문항이다', () => {
    expect(changed(card(3, 'board'))).toEqual([10, 13, 18, 19, 20])
    expect(THRESHOLDS.map((f) => changed(thresholdView(f).scene.entities.board as BoardEntity))).toEqual([[], [13], [13, 18], [10, 13, 18]])
    expect(changed(card(8, 'board'))).toEqual([])
  })

  it('6단계 만져 보기: 처음 값은 단계의 그림과 같고, 기준을 높일수록 비용과 통과율이 함께 내려간다', () => {
    expect(chipOf(thresholdView(3).metrics)).toEqual(chipOf(step(6).metrics))
    expect(THRESHOLDS.map((f) => chipOf(thresholdView(f).metrics))).toEqual([
      ['60%', '624달러', '85%'],
      ['30%', '408달러', '80%'],
      ['15%', '300달러', '75%'],
      ['5%', '228달러', '70%'],
    ])
  })

  it('5단계 비용 표는 더하면 맞고, 9단계 막대는 아끼는 비용에 비례한다', () => {
    const v = card<PanelEntity>(5, 'cost').lines.map((l) => Number((l.value as { en: string }).en.replace(/[$,]/g, '')))
    expect(v[0] + v[1] + v[2]).toBe(v[3])
    expect(v[3]).toBe(monthOf({ from: 3 }).cost)
    const items = card<BarsEntity>(9, 'saving').items
    expect(items.map((x) => x.p * saving(5000))).toEqual(VOLUMES.map((q) => expect.closeTo(saving(q), 5)))
  })

  it('7단계 문서의 밑줄은 본문이 말하는 틀린 답이다', () => {
    const doc = card<BubbleEntity>(7, 'risky')
    for (const lang of ['ko', 'en'] as const) for (const m of doc.marks!) expect((doc.text as Record<string, string>)[lang]).toContain((m.text as Record<string, string>)[lang])
  })
})

describe('모델 고르기 — 글', () => {
  it('숫자와 요금이 견본이라고 1단계에서 말한다', () => {
    expect(bodyOf(1)).toContain('견본')
    expect(bodyOf(1, 'en')).toContain('examples')
  })

  it('"나누는 곳"과 라우팅은 5단계에서 뜻을 말한 뒤 쓴다', () => {
    for (const n of [1, 2, 3, 4]) {
      expect(bodyOf(n), `step ${n}`).not.toMatch(/나누는 곳|라우팅/)
      expect(bodyOf(n, 'en'), `step ${n}`).not.toMatch(/\brout(er|ing)\b/i)
    }
    expect(step(5).body[0].ko).toContain('<span class="term">라우팅</span>')
    expect(step(5).body[0].en).toContain('<span class="term">routing</span>')
  })

  it('본문에는 LLM · API · 캐스케이드 · 분류기 · 정답률 같은 말을 쓰지 않는다(만드는 사람에게 상자에만)', () => {
    for (const lang of ['ko', 'en'] as const) for (const t of proseText(lang)) expect(t).not.toMatch(/\b(LLM|API|JSON|cascade|classifier)\b|캐스케이드|분류기|정답률/)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })
})
