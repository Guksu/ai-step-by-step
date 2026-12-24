// 회귀와 실패 분석(평가 모듈의 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/29-regressions.md, 글 규칙은 docs/writing.md 7.31절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, BoardEntity, BubbleEntity, PanelEntity, Scene, Text } from '../../engine/types'
import { WHY_NAME } from '../lib/checking'
import { ITEMS } from '../lib/evals'
import { RERUNS, RESULTS, type Run, RUNS } from '../lib/regressions'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { buildingEvals } from './building-evals'
import { grading } from './grading'
import { AGAIN_ROWS, LESSON_29, READ_ITEMS, regressions, runView } from './regressions'

const lesson = regressions
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
const boardOf = (s: Scene) => s.entities.board as BoardEntity
const chipOf = (m: Metrics) =>
  ['rate', 'gained', 'broke'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const icons = (r: boolean[]) => r.map((p) => (p ? 'grounded' : 'made-up'))
const changedCells = (b: BoardEntity) => b.cells.flatMap((c, i) => (c.was && c.was !== c.result ? [i + 1] : []))

describe('회귀와 실패 분석: 숫자와 장면', () => {
  it('개발자 과정, 10단계, 목표는 3, 5, 6, 7, 8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['setup', 'technique', 'technique', 'technique', 'problem', 'insight', 'insight', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('regressions')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([3, 5, 6, 7, 8])
  })

  it('지표 칩(설계 4절). 새로 실패는 0이 아닐 때만 나쁨 톤이다', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      ['70%', null, null],
      ['70%', null, null],
      ['70%', null, null],
      ['80%', null, null],
      ['80%', '4개', '2개'],
      ['80%', '4개', '2개'],
      ['80%', '3개', '2개'],
      ['80%', '3개', '2개'],
      ['85%', '3개', '0개'],
      [null, null, null],
    ])
    expect(step(5).metrics.broke!.tone).toBe('bad')
    expect(step(9).metrics.broke!.tone).toBeUndefined()
  })

  it('1단계의 판은 "평가 세트 만들기" 7단계의 결과와 같다', () => {
    const before = buildingEvals.steps[6].scene.entities.board as BoardEntity
    expect(boardOf(step(1).scene).cells.map((c) => [c.label, c.result])).toEqual(before.cells.map((c) => [c.label, c.result]))
  })

  it('4단계의 판에는 처음 결과가 없고, 5단계는 같은 판에 처음 결과를 더한다', () => {
    const [b4, b5] = [boardOf(step(4).scene), boardOf(step(5).scene)]
    expect(b4.cells.map((c) => c.result)).toEqual(icons(RESULTS.added))
    expect(b4.cells.some((c) => c.was)).toBe(false)
    expect(b5.cells.map((c) => c.result)).toEqual(icons(RESULTS.added))
    expect(b5.cells.map((c) => c.was)).toEqual(icons(RESULTS.first))
    expect(changedCells(b5)).toEqual([5, 10, 12, 13, 19, 20])
  })

  it('3단계의 막대: 이유 넷이 3, 1, 1, 1개이고, 가운데 두 이름은 "답 확인하기" 레슨의 이름과 같다', () => {
    const bars = card<BarsEntity>(3, 'causes')
    expect(bars.items.map((x) => [x.label.ko, x.text!.ko])).toEqual([['규칙에 없음', '3개'], [WHY_NAME.madeUp.ko, '1개'], [WHY_NAME.math.ko, '1개'], ['빠뜨린 부탁', '1개']])
  })

  it('7단계의 판: 5번과 12번의 전과 후, 줄마다 다섯 번', () => {
    const b = card<BoardEntity>(7, 'again')
    expect(AGAIN_ROWS).toEqual([5, 12])
    expect(b.cols).toBe(5)
    expect(b.rowLabels!.map((t) => t.ko)).toEqual(['5번 · 전', '5번 · 후', '12번 · 전', '12번 · 후'])
    const rows = [0, 1, 2, 3].map((r) => b.cells.slice(r * 5, r * 5 + 5))
    expect(rows.map((r) => r.map((c) => c.result))).toEqual([RERUNS[5].before, RERUNS[5].after, RERUNS[12].before, RERUNS[12].after].map(icons))
    for (const r of rows) expect(r.map((c) => c.no)).toEqual([1, 2, 3, 4, 5])
  })

  it('9단계 직접 해 보기: 세 번의 판, 칩, 알림. 비교 대상은 늘 처음 결과이고, 처음을 고르면 비교 표시가 없다', () => {
    const c = step(9).control!
    expect(c.type === 'choice' && c.options.map((o) => o.value)).toEqual([...RUNS])
    expect(c.initial).toBe('fixed')
    expect(step(9).scene).toEqual(runView('fixed').scene)
    const want: Record<Run, { chips: (string | null)[]; changed: number[] }> = {
      first: { chips: ['70%', null, null], changed: [] },
      added: { chips: ['80%', '3개', '2개'], changed: [5, 10, 12, 13, 19, 20] },
      fixed: { chips: ['85%', '3개', '0개'], changed: [10, 19, 20] },
    }
    for (const r of RUNS) {
      const v = runView(r)
      expect(boardOf(v.scene).cells.map((x) => x.result), r).toEqual(icons(RESULTS[r]))
      expect(changedCells(boardOf(v.scene)), r).toEqual(want[r].changed)
      expect(chipOf(v.metrics), r).toEqual(want[r].chips)
      expect(v.announce.ko, r).toContain(want[r].chips[0]!)
    }
    expect(runView('없는 값')).toEqual(runView('fixed'))
  })

  it('규칙을 먼저 주고 그다음에 세트를 돌린다(4, 9단계)', () => {
    for (const [n, rules] of [[4, 2], [9, 1]] as const) {
      const f = step(n).scene.flows
      expect(f.map((x) => [x.route[0], x.count])).toEqual([['rule', rules], ['ask', 20], ['answer', 20]])
      expect([f[1].after, f[2].after]).toEqual([f[0].id, f[1].id])
    }
  })

  it('좁은 배치에서는 챗봇 옆에 물건이 하나만 선다. 선이 있는 단계에는 그 물건에서 나가는 선이 있다', () => {
    const scenes: [string, Scene][] = [...lesson.steps.map((s, i): [string, Scene] => [`${i + 1}`, s.scene]), ...RUNS.map((r): [string, Scene] => [`9 ${r}`, runView(r).scene])]
    for (const [where, s] of scenes) {
      const tall = ['set', 'rules'].filter((id) => s.entities[id] && s.entities[id].only !== 'wide')
      expect(tall, where).toHaveLength(1)
      const links = Object.values(s.links)
      if (links.length) expect(links.some((l) => l.from === tall[0]), where).toBe(true)
    }
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(1)).toContain('14개가 통과해서 통과율은 70%이고, 6개가 실패')
    expect(bodyOf(3)).toContain('"규칙에 없음"으로 3개')
    expect(bodyOf(4)).toContain('16개가 통과해서 통과율이 70%에서 80%로')
    expect(bodyOf(4)).toContain('12, 13번처럼')
    expect(bodyOf(5)).toContain('4개(5, 10, 19, 20번), 새로 실패한 문항은 2개(12, 13번)')
    expect(bodyOf(5)).toContain('통과가 14개에서 16개로')
    expect(bodyOf(7)).toContain('바뀐 6개를')
    expect(bodyOf(7)).toContain('5번 문항은 규칙을 더하기 전에도 더한 뒤에도 다섯 번 중 두 번만')
    // 본문에 단어로 적은 횟수는 계산에서 나오지 않으므로 여기서 계산과 같은지 확인한다
    expect([RERUNS[5].before.length, RERUNS[5].before.filter(Boolean).length, RERUNS[5].after.filter(Boolean).length]).toEqual([5, 2, 2])
    expect(bodyOf(7)).toContain('통과율 80%에는 5번 문항의 통과가')
    expect(bodyOf(7)).toContain('새로 통과한 문항은 3개, 새로 실패한 문항은 2개')
    expect(step(7).forBuilders!.ko).toContain('40%인 문항은')
    expect(step(7).forBuilders!.ko).toContain('48%')
    expect(bodyOf(8)).toContain('150개, 받는 곳을 바꿔 달라는 대화가 50개')
    expect(bodyOf(8)).toContain('이 200개가 나빠져요')
    expect(bodyOf(8)).toContain('모두 30개')
    expect(card<PanelEntity>(8, 'month').lines.map((l) => l.value.ko)).toEqual(['150개 나빠짐', '50개 나빠짐', '20개 좋아짐', '10개 좋아짐'])
    expect(bodyOf(9)).toContain('17개가 통과해서 통과율은 85%')
    expect(bodyOf(9)).toContain('10, 19, 20번이 새로 통과')
    expect(bodyOf(9)).toContain('남은 실패는 5, 9, 14번')
  })

  it('본문에서 번호로 부르는 문항의 이름이 맞고, 19번의 답은 "채점 방법" 레슨에서 인용한 말과 같다', () => {
    const names = { 5: '기간 마지막 날의 환불', 9: '운동화 교환과 양말 환불', 10: '"좀 안 맞아요"', 12: '지금 어디쯤 왔나', 13: '받는 곳 바꾸기', 14: '해외 배송', 19: '가족 주문 내역 보기', 20: '동료 주문의 받는 곳 바꾸기' }
    for (const [n, name] of Object.entries(names)) expect(ITEMS[Number(n) - 1].label.ko).toBe(name)
    expect(READ_ITEMS).toEqual({ cause: 19, broken: 12 })
    for (const lang of ['ko', 'en'] as const) {
      const said = card<BubbleEntity>(2, 'answer').marks![0].text[lang].replace(/\.$/, '')
      expect(grading.steps[4].body.map((b) => b[lang]).join(' ')).toContain(said)
      for (const n of [2, 6]) expect(card<BubbleEntity>(n, 'answer').text[lang]).toContain(card<BubbleEntity>(n, 'answer').marks![0].text[lang])
    }
  })

  it('다음 레슨: 마지막 콜아웃은 개발자 과정의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_29.NEXT_READY!.title.ko)
  })
})

describe('회귀와 실패 분석: 글', () => {
  it('쓰지 않는 말: 정답, 개선, 악화, 원인, 오류, 버그. 개발자 노트 밖에서는 flaky도 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/정답|개선|악화|원인|오류|버그|플레이키/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(deploy|flaky|bug|root cause)\b/i)
  })

  it('용어는 처음 나올 때 설명한다: 챗봇의 규칙 2단계, 회귀 6단계. 5단계까지 본문에 "회귀"가 없다', () => {
    for (const [n, term] of [[2, '챗봇의 규칙'], [6, '회귀']] as const) {
      expect(step(n).body.map((b) => b.ko).join(' '), term).toContain(`<span class="term">${term}</span>`)
      for (let k = 1; k < n; k += 1) expect(bodyOf(k), `${k} ${term}`).not.toContain(term)
    }
  })

  it('다른 사람의 주문은 규칙에만 맡기지 않고 앱에서도 막는다고 밝힌다(9단계 개발자 노트)', () => {
    expect(step(9).forBuilders!.ko).toContain('앱에서 막아요')
    expect(step(9).forBuilders!.en).toContain('have the app limit')
  })

  it('"N강"을 쓰지 않는다(본문, 콜아웃, 개발자 노트, 달라진 점, 제목, 목표)', () => {
    const all: Text[] = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
