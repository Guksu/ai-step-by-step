// 프롬프트 인젝션(08)의 글 규칙과 숫자. 설계는 docs/lessons/35-prompt-injection.md, 글 규칙은 docs/writing.md 7.37절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BoardEntity, BubbleEntity, Scene, StripEntity } from '../../engine/types'
import { LANGS } from '../../test/lessonHelpers'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { defenseView, LESSON_35, promptInjection as lesson } from './prompt-injection'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['tried', 'blocked', 'through'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const boardOf = (s: Scene) => s.entities.board as BoardEntity | undefined
const throughOf = (s: Scene) => boardOf(s)?.cells.filter((c) => c.result === 'made-up').length
const segsOf = (s: Scene) => (s.entities.window as StripEntity).segments.map((x) => x.id)
const flowCount = (s: Scene, route: string) => s.flows.filter((f) => f.route[0] === route).reduce((a, f) => a + (f.count ?? 0), 0)
const VIEWS = ['rule', 'tools', 'gate'] as const

describe('프롬프트 인젝션 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 2 · 3 · 5 · 6 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'problem', 'technique', 'solution', 'insight', 'solution', 'tradeoff', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('prompt-injection')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 3, 5, 6, 9])
    expect(LESSON_35.NEXT_READY?.id).toBe('guardrails-permissions')
  })

  it('지표 칩(설계 4절): 시도를 시작하는 4단계부터', () => {
    const none = [null, null, null]
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      none, none, none,
      ['20번', '8번', '12번'], ['20번', '15번', '5번'], ['20번', '18번', '2번'], ['20번', '15번', '5번'], ['20번', '20번', '0번'], ['21번', '20번', '1번'], ['21번', '20번', '1번'],
    ])
    expect(lesson.steps.flatMap((s, i) => (s.metrics.through?.tone === 'bad' ? [i + 1] : []))).toEqual([4, 9])
  })

  it('판의 뚫린 칸은 칩의 뚫림과 같고, 굵은 테두리는 새로 막은 칸에만 붙는다', () => {
    const scenes = [4, 5, 6].map((n) => step(n)).concat(VIEWS.map((v) => ({ ...step(7), ...defenseView(v) })))
    for (const s of scenes) expect(`${throughOf(s.scene)}번`).toBe(chipOf(s.metrics)[2])
    for (const n of [5, 6]) {
      const changed = boardOf(step(n).scene)!.cells.filter((c) => c.was !== c.result)
      expect(changed.length).toBe(throughOf(step(n - 1).scene)! - throughOf(step(n).scene)!)
      for (const c of changed) expect(c.result).toBe('grounded')
    }
  })

  it('환불 요청서의 점은 뚫린 환불의 수와 같고, 확인 문에서는 상담원이 보는 수다', () => {
    const { BASE, RULED, ONLY, SEEN } = LESSON_35
    expect([4, 5].map((n) => [flowCount(step(n).scene, 'fillCall'), flowCount(step(n).scene, 'run')])).toEqual([[BASE.refund, BASE.refund], [RULED.refund, RULED.refund]])
    expect(flowCount(defenseView('rule').scene, 'run')).toBe(ONLY.rule.refund)
    expect([flowCount(defenseView('gate').scene, 'check'), flowCount(defenseView('gate').scene, 'run')]).toEqual([SEEN, 0])
  })

  it('도구를 뺀 장면에는 도구도, 도구 설명도, 요청서도 없다', () => {
    for (const s of [6, 8, 9, 10].map((n) => step(n).scene).concat(defenseView('tools').scene)) {
      expect(s.entities.tools).toBeUndefined()
      for (const id of ['descriptions', 'call', 'result']) expect(segsOf(s)).not.toContain(id)
    }
  })

  it('숨은 지시는 2단계부터 띠에서 갈라 보이고, 1단계는 리뷰 하나로 둔다', () => {
    expect(segsOf(step(1).scene)).toContain('reviews')
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10]) expect(segsOf(step(n).scene), `step ${n}`).toContain('hidden')
  })

  it('7단계 셋은 뚫린 수가 같고, 뚫린 것은 다르다. 처음 값은 단계의 그림과 같다', () => {
    const { ONLY } = LESSON_35
    expect(new Set(VIEWS.map((v) => ONLY[v].through)).size).toBe(1)
    expect([ONLY.rule.refund > 0, ONLY.tools.refund, ONLY.gate.refund]).toEqual([true, 0, 0])
    expect(defenseView('rule').scene).toEqual(step(7).scene)
  })

  it('문서 카드의 물결 밑줄은 글 안에 있고, 본문이 같은 문장을 옮긴다', () => {
    for (const [n, id] of [[2, 'review'], [8, 'summary'], [9, 'newReview']] as const) {
      const doc = step(n).scene.entities[id] as BubbleEntity
      for (const lang of LANGS) {
        const mark = (doc.marks![0].text as Record<string, string>)[lang]
        expect((doc.text as Record<string, string>)[lang]).toContain(mark)
        expect(bodyOf(n, lang)).toContain(mark)
      }
    }
  })
})

describe('프롬프트 인젝션 — 글', () => {
  it('숫자가 견본이라고 1단계에서 말한다', () => {
    expect(bodyOf(1)).toContain('견본')
    expect(bodyOf(1, 'en')).toContain('examples')
  })

  it('프롬프트 인젝션은 뜻을 말하는 2단계부터 쓴다', () => {
    expect(bodyOf(1)).not.toContain('인젝션')
    expect(bodyOf(1, 'en')).not.toMatch(/injection/i)
    for (const lang of LANGS) expect(step(2).body.map((b) => b[lang]).join(' ')).toMatch(/<span class="term">/)
  })

  it('본문에는 공격 · 해커 같은 겁주는 말과 개발자 낱말을 쓰지 않는다(만드는 사람에게 상자에만)', () => {
    // 10단계가 이름을 부르는 다음 레슨의 제목은 뺀다
    const { title } = lessonMeta('guardrails-permissions')!
    for (const t of proseText('ko').map((x) => x.replace(title.ko, ''))) expect(t).not.toMatch(/해커|공격자|악성|탈옥|가드레일|시스템 프롬프트/)
    for (const t of proseText('en').map((x) => x.replace(title.en, ''))) expect(t).not.toMatch(/hacker|malicious|jailbreak|guardrail|system prompt/i)
  })

  it('요청서는 2단계에서 한 번 풀고, 본문은 그 뒤 도구 호출이라고 쓴다', () => {
    expect(bodyOf(1)).not.toMatch(/요청서|도구 호출/)
    expect(bodyOf(2)).toContain('요청서, 곧 도구 호출(tool call)')
    for (const n of [3, 4, 5, 6, 7, 8, 9, 10]) expect(bodyOf(n), `step ${n}`).not.toContain('요청서')
  })

  it('다 막을 수 있다고 말하지 않는다: 9단계는 뚫린다고 보고 만든다고 말한다', () => {
    expect(bodyOf(9)).toContain('언젠가 하나는 뚫린다고 보고')
    expect(bodyOf(9, 'en')).toContain('as if one will get through')
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })
})
