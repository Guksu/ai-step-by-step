// 고객 응대 챗봇 설계(09)의 글 규칙과 숫자. 설계는 docs/lessons/38-support-bot.md, 글 규칙은 docs/writing.md 7.40절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { PanelEntity, Scene } from '../../engine/types'
import { LANGS } from '../../test/lessonHelpers'
import { DOT, KINDS, RULES, SIGNALS, TARGET, WEEKLY } from '../lib/supportBot'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { LESSON_38, RULE_LABEL, ruleView, supportBot as lesson } from './support-bot'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트 상자와 달라진 점은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['solved', 'handed', 'cost'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const flowCount = ({ s, route, kind = 'prompt' }: { s: Scene; route: string; kind?: string }) =>
  s.flows.filter((f) => f.route[0] === route && f.kind === kind).reduce((a, f) => a + (f.count ?? 0), 0)
const lines = (n: number, id: string) => (step(n).scene.entities[id] as PanelEntity).lines.map((l) => (l.value as { ko: string }).ko)
/** 문의가 세 곳으로 나뉘는 흐름이 있는 장면(2~8단계와 직접 해 보기의 값) */
const SPLITS = [2, 3, 4, 5, 6, 7, 8].map((n) => step(n).scene).concat(RULES.map((r) => ruleView(r).scene))

describe('고객 응대 챗봇 설계: 숫자와 장면', () => {
  it('개발자 과정의 고급, 10단계, 목표는 2·4·5·7·8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'technique', 'solution', 'technique', 'problem', 'tradeoff', 'solution', 'recap'])
    expect([lesson.track, lesson.level]).toEqual(['builder', 'advanced'])
    expect(lessonMeta('support-bot')).toMatchObject({ ready: true, steps: lesson.steps.length, level: lesson.level })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 4, 5, 7, 8])
    expect(LESSON_38.NEXT_READY?.id).toBe('document-qa')
  })

  it('지표 칩(설계 4절): 연결 비율은 3단계부터, 해결률은 5단계부터 나온다. 나쁨 표시는 7단계의 해결률에만 있다', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, null, '10달러'],
      [null, null, '10달러'],
      [null, '50%', '5달러'],
      [null, '10%', '1달러'],
      ['80%', '20%', '3달러'],
      ['80%', '20%', '2달러'],
      ['75%', '20%', '3달러'],
      ['75%', '20%', '3달러'],
      ['75%', '20%', '3달러'],
      ['75%', '20%', '3달러'],
    ])
    expect(lesson.steps.flatMap((s, i) => Object.entries(s.metrics).flatMap(([id, m]) => (m?.tone === 'bad' ? [`${i + 1} ${id}`] : [])))).toEqual(['7 solved'])
  })

  it('점 하나가 문의 10개: 챗봇에 들어온 점은 세 곳으로 빠짐없이 나뉘고, 다시 온 점은 상담원에게 간다', () => {
    for (const s of SPLITS) {
      expect(flowCount({ s, route: 'ask' })).toBe(WEEKLY.length / DOT)
      expect(['find', 'tools', 'staff'].reduce((a, route) => a + flowCount({ s, route }), 0)).toBe(WEEKLY.length / DOT)
      expect(flowCount({ s, route: 'staff', kind: 'bad' })).toBe(flowCount({ s, route: 'ask', kind: 'bad' }))
    }
    expect(lesson.steps.map((s) => flowCount({ s: s.scene, route: 'staff', kind: 'bad' }))).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 0, 0])
    expect(flowCount({ s: ruleView('asked').scene, route: 'staff', kind: 'bad' })).toBe(3)
  })

  it('구성 요소는 점선 자리로 서 있다가 챗봇 → 안내 검색 → 도구 순서로 실제가 된다. 상담원은 처음부터 있다', () => {
    const ghosts = lesson.steps.map((s) => ['bot', 'find', 'tools', 'staff'].filter((id) => s.scene.entities[id].ghost))
    expect(ghosts.slice(0, 5)).toEqual([['bot', 'find', 'tools'], ['find', 'tools'], ['tools'], [], []])
    expect(ghosts.slice(5).flat()).toEqual([])
  })

  it('선택지의 처음 값은 단계의 그림과 같고, 스크린 리더 알림에 지표 칩 세 개의 값이 들어 있다', () => {
    const c = step(8).control as { initial: string }
    expect(ruleView(c.initial).scene).toEqual(step(8).scene)
    for (const r of RULES) {
      const v = ruleView(r)
      for (const x of chipOf(v.metrics)) expect(v.announce.ko).toContain(x!)
    }
    expect(RULES.map((r) => chipOf(ruleView(r).metrics))).toEqual([['75%', '10%', '4달러'], ['75%', '20%', '3달러'], ['55%', '40%', '5달러']])
  })

  it('표의 합이 맞는다: 세 유형 = 200, 신호 네 가지 = 넘긴 40, 해결한 문의 + 넘긴 문의 + 다시 온 문의 = 200(100%)', () => {
    expect(lines(2, 'kinds')).toEqual(['100개', '80개', '20개'])
    expect(Object.values(KINDS).reduce((a, b) => a + b)).toBe(WEEKLY.length)
    expect(lines(5, 'signals')).toEqual(['11개', '9개', '10개', '10개'])
    expect(Object.values(SIGNALS).reduce((a, b) => a + b)).toBe(LESSON_38.SIGNALED.handed)
    expect(lines(7, 'back')).toEqual(['150개 · 75%', '40개 · 20%', '10개 · 5%'])
  })

  it('9단계의 표는 1단계의 요구 사항 세 가지와 짝이고, 지키지 못한 해결률에만 빨간 표시가 있다', () => {
    const needs = (step(1).scene.entities.needs as PanelEntity).lines
    const settle = (step(9).scene.entities.settle as PanelEntity).lines
    needs.forEach((l, i) => expect((settle[i].label as { ko: string }).ko).toBe(`${(l.label as { ko: string }).ko} ${(l.value as { ko: string }).ko}`))
    expect(settle.map((l) => l.status)).toEqual(['made-up', 'grounded', 'grounded'])
    expect(LESSON_38.NOW.solvedShare).toBeLessThan(TARGET.solved)
  })
})

describe('고객 응대 챗봇 설계: 글', () => {
  it('숫자가 예시이고 주마다 같은 수라는 가정을 1단계에서, 점 하나가 문의 10개라는 것은 좁은 배치에서도 점이 보이는 2단계에서 말한다', () => {
    expect(bodyOf(1)).toContain('예시')
    expect(bodyOf(1, 'en')).toContain('examples')
    expect(bodyOf(1)).toContain('주마다 같은 수')
    expect(bodyOf(1)).not.toContain('점 하나')
    expect(bodyOf(2)).toContain('점 하나는 문의 10개')
  })

  it('가정을 밝힌다: 4단계는 모두 해결한다고 가정하고, 5단계에서 1달러가 그렇게 나온 값이라고 밝힌다. 8단계는 해결하지 못한 문의가 모두 다시 온다고 가정한다', () => {
    expect(bodyOf(4)).toContain('모두 해결한다고 가정한')
    expect(bodyOf(5)).toContain('건당 1달러는 모두 해결한다고 가정한 값이고')
    expect(bodyOf(8)).toContain('모두 다시 온다고 가정했어요')
    expect(bodyOf(8)).toContain('모두 30개가 돌아와서')
  })

  it('인계 메모는 6단계에서 뜻을 풀고, 그 전 본문에는 나오지 않는다', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      expect(bodyOf(n)).not.toContain('메모')
      expect(bodyOf(n, 'en')).not.toMatch(/handoff note/i)
    }
    for (const lang of LANGS) expect(step(6).body.map((b) => b[lang]).join(' ')).toMatch(/<span class="term">/)
  })

  it('요구 사항에는 "지키다, 지키지 못하다"를 쓴다. 1단계에서 "요구 사항에서 설계로" 레슨을 가리킨다', () => {
    expect(bodyOf(1)).toContain(lessonMeta('requirements-to-design')!.title.ko)
    for (const t of proseText('ko')) expect(t).not.toMatch(/요구[^.]*(맞췄|맞춘|만족|충족|위반)/)
    expect(bodyOf(9)).toContain('요구 사항을 지키지 못했어요')
  })

  it('RAG는 3단계에서, 도구 호출은 4단계에서 원어와 함께 쓴다. 상담원 연결과 해결률을 다른 이름으로 부르지 않는다', () => {
    expect(bodyOf(3)).toContain('검색 증강 생성(RAG)')
    expect(bodyOf(4)).toContain('도구 호출(tool call)')
    for (const t of proseText('ko')) expect(t).not.toMatch(/에스컬레이션|이관|티켓|병목|신뢰도|자동화율/)
    for (const t of proseText('en')) expect(t).not.toMatch(/escalat|ticket|router|deflect|bottleneck|confidence score|schema|\brequests?\b/i)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다. 직접 해 보기의 이름은 본문과 같다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
    expect(bodyOf(8)).toContain(RULE_LABEL.ko)
  })
})
