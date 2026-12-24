// 가드레일과 권한(08)의 글 규칙과 숫자. 설계는 docs/lessons/36-guardrails-permissions.md, 글 규칙은 docs/writing.md 7.38절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BoardEntity, BubbleEntity, PanelEntity, Scene } from '../../engine/types'
import { LANGS } from '../../test/lessonHelpers'
import { COUPON_CALLS, LIMIT, LIMITS, OTHERS, SAME_DAY } from '../lib/guardrails'
import { WEEK_CALLS } from '../lib/trust'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { guardrailsPermissions as lesson, LESSON_36, limitView } from './guardrails-permissions'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['run', 'check', 'block', 'wrong'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const flowCount = (s: Scene, route: string) => s.flows.filter((f) => f.route[0] === route).reduce((a, f) => a + (f.count ?? 0), 0)
const ko = (t: unknown) => (t as { ko: string }).ko

describe('가드레일과 권한: 숫자와 장면', () => {
  it('개발자 과정, 10단계, 목표는 2·3·5·6·8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'solution', 'technique', 'tradeoff', 'problem', 'solution', 'tradeoff', 'technique', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('guardrails-permissions')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 3, 5, 6, 8])
    expect(LESSON_36.NEXT_READY?.id).toBe('requirements-to-design')
  })

  it('지표 칩(설계 4절): 가드레일이 나오는 2단계부터, 오탐은 7단계부터', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, null, null, null],
      ['200개', '20개', '0개', null],
      ['196개', '20개', '4개', null],
      ['196개', '20개', '4개', null],
      ['210개', '6개', '4개', null],
      ['207개', '9개', '4개', null],
      ['207개', '9개', '4개', '17개'],
      ['207개', '9개', '4개', '1개'],
      ['207개', '9개', '10개', '1개'],
      ['207개', '9개', '10개', '1개'],
    ])
    expect(lesson.steps.flatMap((s, i) => (Object.values(s.metrics).some((m) => m?.tone === 'bad') ? [i + 1] : []))).toEqual([7])
  })

  it('가드레일에 들어온 도구 호출은 실행, 확인, 차단으로 빠짐없이 나뉜다', () => {
    const scenes = [2, 3, 4, 6, 9].map((n) => step(n).scene).concat(LIMITS.map((_, i) => limitView(i).scene))
    for (const s of scenes) {
      const blocked = s.flows.reduce((a, f) => a + (Array.isArray(f.failAt) ? f.failAt.length : 0), 0)
      expect(flowCount(s, 'run') + flowCount(s, 'check') + blocked).toBe(flowCount(s, 'call'))
    }
    expect(LIMITS.map((_, i) => flowCount(limitView(i).scene, 'call'))).toEqual(LIMITS.map(() => WEEK_CALLS.refund))
    expect(flowCount(step(9).scene, 'call')).toBe(COUPON_CALLS)
  })

  it('답도 고객과 상담원에게 빠짐없이 나뉘어 간다', () => {
    for (const n of [7, 8]) {
      const s = step(n).scene
      expect([flowCount(s, 'write'), flowCount(s, 'send') + flowCount(s, 'hold')]).toEqual([LESSON_36.STRICT.held, LESSON_36.STRICT.held])
    }
    expect(flowCount(step(8).scene, 'hold')).toBe(LESSON_36.TUNED.held)
  })

  it('조절 막대의 처음 값은 단계의 그림과 같다', () => {
    const c = step(5).control as { initial: number }
    expect(LIMITS[c.initial]).toBe(LIMIT)
    expect(limitView(c.initial).scene).toEqual(step(5).scene)
  })

  it('6단계 표: 네 환불의 금액이 본문과 같고, 첫 것만 바로 실행한다', () => {
    const lines = (step(6).scene.entities.sameDay as PanelEntity).lines
    expect(lines.map((l) => ko(l.value))).toEqual(['바로 실행', '상담원', '상담원', '상담원'])
    SAME_DAY.forEach((a, i) => expect(ko(lines[i].label)).toContain(`${a}달러`))
    expect(bodyOf(6)).toContain(SAME_DAY.map((a) => `${a}달러`).join(', '))
  })

  it('8단계 판: 오탐 칸은 하나, 테두리가 굵은 칸은 이번에 통과한 답이다', () => {
    const cells = (step(8).scene.entities.board as BoardEntity).cells
    expect(cells.filter((c) => c.result === 'made-up')).toHaveLength(LESSON_36.TUNED.wrong)
    expect(cells.filter((c) => c.was !== c.result)).toHaveLength(LESSON_36.STRICT.held - LESSON_36.TUNED.held)
  })

  it('문서 카드의 빨간 밑줄은 글 안에 있다', () => {
    for (const [n, id] of [[1, 'leak'], [7, 'driver']] as const) {
      const doc = step(n).scene.entities[id] as BubbleEntity
      for (const lang of LANGS) expect((doc.text as Record<string, string>)[lang]).toContain((doc.marks![0].text as Record<string, string>)[lang])
    }
  })
})

describe('가드레일과 권한: 글', () => {
  it('숫자가 예시라고 1단계에서 말하고, 새어 나간 수가 3단계에서 차단된 수와 같다', () => {
    expect(bodyOf(1)).toContain('예시')
    expect(bodyOf(1, 'en')).toContain('examples')
    expect(LESSON_36.OWN.block).toBe(OTHERS)
  })

  it('가드레일은 2단계, 권한은 4단계, 오탐은 7단계에서 뜻을 설명하고 그 전에는 본문에 쓰지 않는다', () => {
    expect(bodyOf(1)).not.toContain('가드레일')
    expect(bodyOf(1, 'en')).not.toMatch(/guardrail/i)
    for (const n of [1, 2, 3]) expect(bodyOf(n)).not.toContain('권한')
    for (const n of [1, 2, 3]) expect(bodyOf(n, 'en')).not.toMatch(/permission/i)
    for (const n of [1, 2, 3, 4, 5, 6]) expect(bodyOf(n)).not.toContain('오탐')
    for (const n of [2, 4, 7]) for (const lang of LANGS) expect(step(n).body.map((b) => b[lang]).join(' ')).toMatch(/<span class="term">/)
  })

  it('도구 호출은 1단계에서 뜻을 밝히고, 세션, 정규식, 최소 권한 같은 말은 개발자 노트에만 쓴다', () => {
    expect(bodyOf(1)).toContain('도구 호출(tool call)')
    for (const t of proseText('ko')) expect(t).not.toMatch(/세션|정규식|최소 권한|기본 거부|해커|공격자/)
    for (const t of proseText('en')) expect(t).not.toMatch(/least privilege|deny by default|regular expression|velocity|hacker|attacker/i)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })
})
