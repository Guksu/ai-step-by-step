// 문서 질의응답 설계(09)의 글 규칙과 숫자. 설계는 docs/lessons/39-document-qa.md, 글 규칙은 docs/writing.md 7.41절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BubbleEntity, CardEntity, PanelEntity, Scene } from '../../engine/types'
import { LANGS } from '../../test/lessonHelpers'
import { FETCHED, FILTERS, givenOf, ITEMS, LAG, NEED, PAY } from '../lib/documentQa'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { documentQa as lesson, LESSON_39, whereView } from './document-qa'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트 상자와 달라진 점은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const ko = (t: unknown) => (typeof t === 'string' ? t : (t as { ko: string }).ko)
const chipOf = (m: Metrics) => ['docs', 'lag', 'backed', 'leaks'].map((id) => (m[id] ? ko(m[id]!.value) : null))
const flowsOf = (s: Scene, route: string) => s.flows.filter((f) => f.route[0] === route)
const failed = (s: Scene, route: string) => flowsOf(s, route).reduce((a, f) => a + (Array.isArray(f.failAt) ? f.failAt.length : 0), 0)
const flowCount = (s: Scene, route: string) => flowsOf(s, route).reduce((a, f) => a + (f.count ?? 0), 0)
const ghosts = (n: number) => Object.entries(step(n).scene.entities).flatMap(([id, e]) => (e.ghost ? [id] : []))

describe('문서 질의응답 설계: 숫자와 장면', () => {
  it('개발자 과정, 10단계, 목표는 4~8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'problem', 'solution', 'problem', 'solution', 'technique', 'solution', 'tradeoff', 'recap'])
    expect([lesson.track, lesson.level]).toEqual(['builder', 'advanced'])
    expect(lessonMeta('document-qa')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([4, 5, 6, 7, 8])
    expect(LESSON_39.NEXT_READY?.id).toBe('coding-agent')
  })

  it('지표 칩(설계 4절): 색인 지연은 3단계부터, 평가 세트의 두 값은 5단계부터', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      ['1,200개', null, null, null],
      ['1,200개', null, null, null],
      ['1,200개', '24시간 40분', null, null],
      ['1,200개', '6분', null, null],
      ['1,200개', '6분', '65%', '5개'],
      ['1,200개', '6분', '85%', '0개'],
      ['1,200개', '6분', '90%', '0개'],
      ['1,200개', '6분', '90%', '0개'],
      ['1,200개', '6분', '90%', '0개'],
      ['1,200개', '6분', '90%', '0개'],
    ])
    expect(lesson.steps.flatMap((s, i) => Object.entries(s.metrics).flatMap(([id, m]) => (m?.tone === 'bad' ? [`${i + 1}${id}`] : [])))).toEqual(['3lag', '5leaks'])
  })

  it('점선 자리가 단계마다 실제가 된다', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(ghosts)).toEqual([['split', 'store', 'before', 'model'], ['before', 'model'], ['before'], ['before'], ['before'], [], ['team'], [], [], []])
  })

  it('급여 질문: 볼 수 없는 청크만 빨간 점이고, 점의 수가 모델이 받은 수와 맞는다', () => {
    expect(flowsOf(step(5).scene, 'found').map((f) => [f.kind, f.count])).toEqual([['bad', FETCHED]])
    for (const where of FILTERS) {
      const { scene, metrics } = whereView(where)
      const given = givenOf({ item: PAY, filter: where })
      expect(flowCount(scene, 'found') - failed(scene, 'found'), where).toBe(given.length)
      expect(flowsOf(scene, 'found')[0].kind, where).toBe(where === 'before' ? 'chunk' : 'bad')
      const card = scene.entities.where as PanelEntity
      expect(ko(card.lines[0].value)).toBe(`${given.length}개`)
      expect([ko(card.lines[1].value), ko(card.lines[2].value)]).toEqual([ko(metrics.leaks!.value), ko(metrics.backed!.value)])
    }
  })

  it('권한 필터는 검색 전이면 저장소 앞에, 검색 후면 저장소와 모델 사이에 서고, 모델에게 맡기면 점선으로 남는다', () => {
    expect(whereView('before').scene.entities.before.ghost).toBeUndefined()
    expect(whereView('model').scene.entities.before.ghost).toBe(true)
    expect(Object.keys(whereView('after').scene.entities)).toContain('after')
    expect(Object.keys(whereView('after').scene.entities)).not.toContain('before')
    expect(whereView('before').scene).toEqual(step(6).scene)
  })

  it('7단계: 답 스무 개와 다시 쓴 답 3개가 검사를 통과하거나 돌아온다', () => {
    const s = step(7).scene
    expect(flowCount(s, 'write') - failed(s, 'write')).toBe(flowCount(s, 'send'))
    expect(flowCount(s, 'send')).toBe(LESSON_39.DONE.grounded)
    expect(flowCount(s, 'write')).toBe(ITEMS.length + LESSON_39.FLAGGED)
  })

  it('8단계: 근거가 없는 질문마다 직원에게 답 하나, 담당 팀에 질문 하나', () => {
    const s = step(8).scene
    expect(['write', 'send', 'pass'].map((r) => flowCount(s, r))).toEqual([LESSON_39.LEFT, LESSON_39.LEFT, LESSON_39.LEFT])
  })

  it('요구 사항과 현재 값: 네 줄이 모두 체크이고 1단계의 요구 사항과 숫자가 같다', () => {
    const lines = (step(9).scene.entities.settle as PanelEntity).lines
    expect(lines.map((l) => l.status)).toEqual(['grounded', 'grounded', 'grounded', 'grounded'])
    expect(lines.map((l) => ko(l.label))).toEqual(['문서 · 1,200개', `색인 지연 · ${NEED.lag}분`, `근거 있는 답 · ${NEED.rate}%`, `유출된 답 · ${NEED.leaks}개`])
    const need = (step(1).scene.entities.need as PanelEntity).lines.map((l) => ko(l.value))
    expect(need).toEqual(['1,200개 모두', `${NEED.lag}분 안에`, `${NEED.rate}% 이상`, `${NEED.leaks}개`])
  })

  it('색인 배지: 밤마다 → 바뀐 문서를 살피는 간격', () => {
    const badge = (n: number) => ko((step(n).scene.entities.split as CardEntity).badges?.[0].text)
    expect([2, 3, 4, 5, 6].map(badge)).toEqual(['밤마다', '밤마다', '5분마다', '5분마다', '5분마다'])
    expect(LAG.changed).toBeLessThan(NEED.lag)
  })

  it('문서 카드의 밑줄은 글 안에 있고, 본문에 옮긴 답과 같다', () => {
    for (const [n, id] of [[5, 'leak'], [8, 'dontKnow']] as const) {
      const doc = step(n).scene.entities[id] as BubbleEntity
      for (const lang of LANGS) {
        const text = (doc.text as Record<string, string>)[lang]
        expect(text).toContain((doc.marks![0].text as Record<string, string>)[lang])
        expect(bodyOf(n, lang)).toContain(text)
      }
    }
  })
})

describe('문서 질의응답 설계: 글', () => {
  it('숫자가 예시라고 1단계에서 말한다', () => {
    expect(bodyOf(1)).toContain('예시')
    expect(bodyOf(1, 'en')).toContain('examples')
  })

  it('색인은 2단계에서 뜻을 풀고, 저장소를 색인이라고 부르지 않는다', () => {
    expect(step(2).body[0].ko).toMatch(/<span class="term">색인<\/span>/)
    expect(step(2).body[0].en).toMatch(/<span class="term">indexing<\/span>/)
    for (const t of proseText('ko')) expect(t).not.toMatch(/색인에(서)? |색인 안/)
    for (const t of proseText('en')) expect(t).not.toMatch(/\b(an|the) index\b/i)
  })

  it('개발자 용어는 개발자 노트에만 둔다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/메타데이터|해시|임베딩|사전 필터|증분|접근 제어|동기화/)
    for (const t of proseText('en')) expect(t).not.toMatch(/metadata|hash|embedding|pre-?filter|incremental|access control|sync/i)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })

  it('모델이 규칙을 모두 지킨다거나 유출을 모두 막는다고 말하지 않고, 0개가 평가 세트에서 잰 값이라고 적는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/항상 맞|모두 막아|절대/)
    expect(bodyOf(9)).toContain(`유출된 답 0개도 ${ITEMS.length}문항에서 잰 값`)
  })
})
