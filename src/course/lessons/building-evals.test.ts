// 평가 세트 만들기(평가 모듈의 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/27-building-evals.md, 글 규칙은 docs/writing.md 7.29절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BoardEntity, PanelEntity, Text } from '../../engine/types'
import { ITEMS, OLD_ITEMS } from '../lib/evals'
import { lessonMeta } from '../modules'
import { buildingEvals, LESSON_27, TYPE_NAME } from './building-evals'
import { TEST_QUESTIONS } from './why-it-makes-things-up'

const lesson = buildingEvals
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const boardOf = (n: number) => step(n).scene.entities.board as BoardEntity | undefined
const chipOf = (n: number) =>
  ['items', 'types', 'rate'].map((id) => {
    const v = step(n).metrics[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })

describe('평가 세트 만들기: 숫자와 장면', () => {
  it('개발자 과정, 10단계, 목표는 3, 4, 5, 7, 8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['setup', 'problem', 'technique', 'technique', 'technique', 'technique', 'insight', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('building-evals')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([3, 4, 5, 7, 8])
  })

  it('지표 칩은 lib의 계산과 같다(설계 4절). 통과율이 내려간 것이 나빠진 것으로 읽히지 않도록 통과율에는 톤이 없다', () => {
    expect(lesson.steps.map((_, i) => chipOf(i + 1))).toEqual([
      ['10개', null, '100%'],
      ['10개', null, '100%'],
      ['20개', null, null],
      ['20개', '4개', null],
      ['20개', '4개', null],
      ['20개', '4개', null],
      ['20개', '4개', '70%'],
      ['20개', '4개', '50 ~ 90%'],
      ['21개', '4개', null],
      [null, null, null],
    ])
    for (const s of lesson.steps) for (const m of Object.values(s.metrics)) expect(m?.tone).toBeUndefined()
  })

  it('테스트 질문의 이름은 "왜 지어내는가" 레슨의 판과 같다', () => {
    expect(OLD_ITEMS.map((x) => x.label)).toEqual(TEST_QUESTIONS.map((x) => x.label))
    expect(boardOf(1)!.cells.every((c) => c.result === 'grounded')).toBe(true)
  })

  it('4단계: 테스트 질문은 환불, 교환, 배송이 둘씩이고 나머지가 넷이다. 거절은 없다', () => {
    const count = (re: RegExp) => OLD_ITEMS.filter((x) => re.test(x.label.ko)).length
    expect([count(/환불|반품/), count(/교환/), count(/배송 기간|무료 배송/), count(/쿠폰|행사|매장/)]).toEqual([2, 2, 2, 4])
    expect(bodyOf(4)).toContain('환불, 교환, 배송이 둘씩이고, 나머지 넷은')
  })

  it('판은 1, 3, 4, 6, 7, 9단계에 나온다. 6단계까지는 빈칸이고 7단계의 칸은 문항의 결과다', () => {
    expect(lesson.steps.flatMap((_, i) => (boardOf(i + 1) ? [i + 1] : []))).toEqual([1, 3, 4, 6, 7, 9])
    for (const n of [3, 4, 6]) expect(boardOf(n)!.cells.every((c) => c.result === 'pending'), `${n}`).toBe(true)
    expect(boardOf(7)!.cells.map((c) => c.result)).toEqual(ITEMS.map((x) => (x.pass ? 'grounded' : 'made-up')))
  })

  it('유형 구분선: 유형 넷이 각각 자기 유형의 칸을 덮는다(4, 6, 7단계)', () => {
    for (const n of [4, 6, 7]) {
      const g = boardOf(n)!.groups!
      expect(g.map((x) => [x.from, x.to]), `${n}`).toEqual([[0, 4], [5, 9], [10, 14], [15, 19]])
      for (const x of g) for (const it of ITEMS.slice(x.from, x.to + 1)) expect(TYPE_NAME[it.type]).toEqual(x.label)
    }
  })

  it('빨간 점은 어려운 사례다(6단계부터)', () => {
    for (const n of [3, 4]) expect(boardOf(n)!.cells.some((c) => c.flag), `${n}`).toBe(false)
    for (const n of [6, 7]) expect(boardOf(n)!.cells.map((c) => c.flag), `${n}`).toEqual(ITEMS.map((x) => x.hard))
  })

  it('9단계: 21번째 칸만 새로 붙은 빈칸이고, 앞의 20칸은 7단계와 같다. 유형 구분선은 없다', () => {
    const cells = boardOf(9)!.cells
    expect(cells).toHaveLength(21)
    expect(cells.slice(0, 20)).toEqual(boardOf(7)!.cells)
    expect(cells[20].result).toBe('pending')
    expect(boardOf(9)!.groups).toBeUndefined()
  })

  it('좁은 배치에서는 평가 세트 옆에 하나만 선다. 선이 닿는 물건은 늘 그려진다', () => {
    lesson.steps.forEach((s, i) => {
      const e = s.scene.entities
      const tall = ['record', 'model'].filter((id) => e[id] && e[id].only !== 'wide')
      expect(tall, `${i + 1}`).toHaveLength(1)
      for (const l of Object.values(s.scene.links)) for (const id of [l.from, l.to]) expect(id === 'set' || tall.includes(id), `${i + 1} ${id}`).toBe(true)
    })
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(3)).toContain('대화 1,000개를 읽고 문항 20개')
    expect(bodyOf(6)).toContain('20개를 고를 때 6개를')
    expect(bodyOf(7)).toContain('14개가 통과하고 6개가 실패해서 통과율은 70%')
    expect(bodyOf(7)).toContain('14번 칸의 해외 배송')
    expect(ITEMS[13].label.ko).toBe('해외 배송')
    expect(bodyOf(7)).toContain('실패 6개 가운데 5개가 어려운 사례')
    expect(bodyOf(7)).toContain('환불 4개, 교환 3개, 배송 4개, 거절 3개가 통과했어요')
    expect(bodyOf(8)).toContain('70%가 65%나 75%가 돼요')
    expect(bodyOf(8)).toContain('50%에서 90% 사이')
    expect(bodyOf(8)).toContain('100개면 61%에서 79%, 400개면 66%에서 74%')
    expect((step(8).scene.entities.spread as PanelEntity).lines.map((l) => l.value.ko)).toEqual(['50 ~ 90%', '61 ~ 79%', '66 ~ 74%'])
    expect(bodyOf(9)).toContain('21번째 칸')
  })

  it('다음 레슨: 마지막 콜아웃은 개발자 과정의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_27.NEXT_READY!.title.ko)
  })
})

describe('평가 세트 만들기: 글', () => {
  it('첫 문장이 테스트 질문 판과 평가 세트를 잇는다(7.20)', () => {
    expect(plain(step(1).body[0].ko)).toMatch(/^"왜 지어내는가" 레슨의 테스트 질문 판이 평가 세트\(eval set\)예요\./)
  })

  it('쓰지 않는 말: 정답, 테스트 세트, 벤치마크, 카테고리', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/정답|테스트 세트|벤치마크|카테고리/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(test sets?|benchmarks?|categor(y|ies))\b/i)
  })

  it('어려운 사례는 6단계에서 처음 설명한다(1~5단계 본문에 없다)', () => {
    for (const n of [1, 2, 3, 4, 5]) expect(bodyOf(n), `${n}`).not.toContain('어려운 사례')
    expect(step(6).body[0].ko).toContain('<span class="term">어려운 사례</span>')
  })

  it('"N강"을 쓰지 않는다(본문, 콜아웃, 개발자 노트, 달라진 점, 제목, 목표)', () => {
    const all: Text[] = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
