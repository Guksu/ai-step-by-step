// 채점 방법(평가 모듈의 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/28-grading.md, 글 규칙은 docs/writing.md 7.30절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BoardEntity, PanelEntity, Scene, Text } from '../../engine/types'
import { ITEMS } from '../lib/evals'
import { differsOf, GRADERS, GRADES, type Method, METHODS, UNEVEN_ITEMS } from '../lib/grading'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { buildingEvals } from './building-evals'
import { grading, graderView, LESSON_28 } from './grading'

const lesson = grading
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const boardOf = (n: number) => step(n).scene.entities.board as BoardEntity | undefined
const chipOf = (m: Metrics) =>
  ['agree', 'time', 'cost'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const flags = (b: BoardEntity) => b.cells.flatMap((c, i) => (c.flag ? [i + 1] : []))
const results = (m: Method) => GRADES[m].map((g) => (g ? 'grounded' : 'made-up'))

describe('채점 방법: 숫자와 장면', () => {
  it('개발자 과정, 10단계, 목표는 3, 4, 5, 7, 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['setup', 'technique', 'problem', 'technique', 'problem', 'insight', 'insight', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('grading')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([3, 4, 5, 7, 9])
  })

  it('지표 칩(설계 4절)', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, '20분', null],
      [null, '1초', null],
      ['75%', '1초', null],
      [null, '1분', null],
      ['85%', '1분', null],
      [null, null, null],
      [null, null, null],
      [null, null, null],
      ['95%', '10분', '140달러'],
      [null, null, null],
    ])
  })

  it('1단계의 판은 "평가 세트 만들기" 7단계의 결과와 같다', () => {
    const before = buildingEvals.steps[6].scene.entities.board as BoardEntity
    expect(boardOf(1)!.cells.map((c) => c.result)).toEqual(before.cells.map((c) => c.result))
    expect(boardOf(1)!.cells.map((c) => c.label)).toEqual(before.cells.map((c) => c.label))
  })

  it('판의 칸은 그 채점자의 결과이고, 빨간 점은 운영자와 다르게 매긴 칸이다(3, 5단계)', () => {
    for (const [n, m, dots] of [[1, 'person', false], [2, 'rule', false], [3, 'rule', true], [5, 'model', true]] as const) {
      expect(boardOf(n)!.cells.map((c) => c.result), `${n}`).toEqual(results(m))
      expect(flags(boardOf(n)!), `${n}`).toEqual(dots ? differsOf(GRADES[m]) : [])
    }
  })

  it('6단계: 셋의 결과가 갈린 일곱 문항만 나온다. 채점자마다 한 줄이고 칸 번호는 앞 판의 번호와 같다', () => {
    const b = boardOf(6)!
    expect(b.cols).toBe(UNEVEN_ITEMS.length)
    expect(b.rowLabels!.map((t) => t.ko)).toEqual(['규칙', '모델', '운영자'])
    GRADERS.forEach((g, r) => {
      const row = b.cells.slice(r * 7, r * 7 + 7)
      expect(row.map((c) => c.no)).toEqual(UNEVEN_ITEMS)
      expect(row.map((c) => c.result)).toEqual(UNEVEN_ITEMS.map((n) => (GRADES[g][n - 1] ? 'grounded' : 'made-up')))
      expect(row.map((c) => c.label)).toEqual(UNEVEN_ITEMS.map((n) => ITEMS[n - 1].label))
    })
  })

  it('9단계 직접 해 보기: 방법 넷의 판, 점, 칩, 알림이 계산과 같다. 처음 값은 섞기다', () => {
    const c = step(9).control!
    expect(c.type === 'choice' && c.options.map((o) => o.value)).toEqual([...METHODS])
    expect(c.initial).toBe('mix')
    expect(step(9).scene).toEqual(graderView('mix').scene)
    const chipsBy = { rule: ['75%', '1초', '0달러'], model: ['85%', '1분', '5달러'], person: [null, '20분', '300달러'], mix: ['95%', '10분', '140달러'] }
    for (const m of METHODS) {
      const v = graderView(m)
      const b = v.scene.entities.board as BoardEntity
      expect(b.cells.map((x) => x.result), m).toEqual(results(m))
      expect(flags(b), m).toEqual(differsOf(GRADES[m]))
      expect(chipOf(v.metrics), m).toEqual(chipsBy[m])
      expect(v.announce.ko, m).toContain(chipsBy[m][2]!)
    }
    expect(graderView('없는 값')).toEqual(graderView('mix'))
  })

  it('섞기의 흐름: 규칙과 채점 모델에게 20개씩, 운영자에게는 9개(채점 모델이 다 받은 뒤)', () => {
    const f = step(9).scene.flows
    expect(f.map((x) => [x.route[0], x.count])).toEqual([['to-rule', 20], ['to-model', 20], ['to-person', 9]])
    expect(f[2].after).toBe(f[1].id)
  })

  it('좁은 배치에서는 답 옆에 채점자가 하나만 선다. 그 단계의 선 가운데 하나는 늘 그 채점자에게 닿는다', () => {
    const scenes: [string, Scene][] = [...lesson.steps.map((s, i): [string, Scene] => [`${i + 1}`, s.scene]), ...METHODS.map((m): [string, Scene] => [`9 ${m}`, graderView(m).scene])]
    for (const [where, s] of scenes) {
      const tall = GRADERS.filter((g) => s.entities[g] && s.entities[g].only !== 'wide')
      expect(tall, where).toHaveLength(1)
      const links = Object.values(s.links)
      if (links.length) expect(links.some((l) => l.to === tall[0]), where).toBe(true)
    }
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(1)).toContain('운영자는 14개를 통과로')
    expect(bodyOf(1)).toContain('모두 20분')
    expect(bodyOf(1)).toContain('여섯 번 고치면 채점에만 2시간')
    expect(bodyOf(2)).toContain('규칙은 11개를 통과로 매겼어요. 운영자가 통과로 매긴 14개보다')
    expect(bodyOf(3)).toContain('실패가 된 맞는 답이 4개')
    expect(bodyOf(3)).toContain('20개 중 15개, 75%')
    expect(bodyOf(5)).toContain('맞는 답 4개를 모두 통과')
    expect(bodyOf(5)).toContain('틀린 답 3개를 통과')
    expect(bodyOf(6)).toContain('같게 매긴 13개를 빼고, 하나라도 다르게 매긴 7개만')
    expect(bodyOf(7)).toContain('6개 가운데 채점 모델이 찾은 것은 3개, 규칙이 찾은 것은 5개')
    expect(bodyOf(7)).toContain('모두 통과로 매겨도 일치율이 70%')
    expect((step(7).scene.entities.found as PanelEntity).lines.map((l) => l.value.ko)).toEqual(['6개 중 5개', '6개 중 3개', '6개 중 0개'])
    expect(bodyOf(8)).toContain('20개를 50번 돌리면 매길 답이 1,000개')
    expect(bodyOf(8)).toContain('17시간쯤 걸리고, 인건비로 계산하면 300달러')
    expect((step(8).scene.entities.cost as PanelEntity).lines.map((l) => l.value.ko)).toEqual(['0달러', '5달러', '300달러'])
    expect(bodyOf(9)).toContain('갈린 6개와 같게 매긴 답에서 고른 표본 3개')
    expect(bodyOf(9)).toContain('20개에서 9개로 줄어서, 걸리는 시간도 20분에서 10분(채점 모델 1분, 운영자 9분)')
    expect(bodyOf(9)).toContain('300달러에서 140달러')
    expect(bodyOf(9)).toContain('일치율은 95%이고, 실패는 6개 중 5개')
  })

  it('본문에서 번호로 부르는 문항: 3번 반품 배송비, 10번 "좀 안 맞아요", 19번 가족 주문 내역 보기', () => {
    expect([3, 10, 19].map((n) => ITEMS[n - 1].label.ko)).toEqual(['반품 배송비', '"좀 안 맞아요"', '가족 주문 내역 보기'])
    // 6단계: 규칙만 틀린 넷, 모델만 틀린 둘, 둘 다 틀린 하나
    expect(bodyOf(6)).toContain('3, 8, 12, 17번은')
    expect(UNEVEN_ITEMS.filter((n) => GRADES.rule[n - 1] !== GRADES.person[n - 1] && GRADES.model[n - 1] === GRADES.person[n - 1])).toEqual([3, 8, 12, 17])
    expect(UNEVEN_ITEMS.filter((n) => GRADES.model[n - 1] !== GRADES.person[n - 1] && GRADES.rule[n - 1] === GRADES.person[n - 1])).toEqual([5, 19])
    expect(LESSON_28.N.bothWrong).toBe(10)
  })

  it('다음 레슨: 마지막 콜아웃은 개발자 과정의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_28.NEXT_READY!.title.ko)
  })
})

describe('채점 방법: 글', () => {
  it('쓰지 않는 말: 정답, 정확도, 평가자, 심판. 개발자 노트 밖에서는 LLM과 정규식도 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/정답|정확도|평가자|심판|LLM|정규식|사람 채점/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(accuracy|judge|LLM|regex)\b/i)
  })

  it('용어는 처음 나올 때 설명한다: 채점 1단계, 규칙 2단계, 일치율 3단계, 채점 모델과 채점 기준 4단계, 표본 9단계', () => {
    for (const [n, term] of [[1, '채점'], [2, '규칙'], [3, '일치율'], [4, '채점 모델'], [4, '채점 기준'], [9, '표본']] as const) {
      expect(step(n).body.map((b) => b.ko).join(' '), term).toContain(`<span class="term">${term}</span>`)
      if (term !== '채점') for (let k = 1; k < n; k += 1) expect(bodyOf(k), `${k} ${term}`).not.toContain(term)
    }
  })

  it('"N강"을 쓰지 않는다(본문, 콜아웃, 개발자 노트, 달라진 점, 제목, 목표)', () => {
    const all: Text[] = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
