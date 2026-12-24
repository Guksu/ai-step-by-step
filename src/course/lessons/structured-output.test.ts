// 구조화 출력(도구와 에이전트 모듈의 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/23-structured-output.md, 글 규칙은 docs/writing.md 7.25절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 대조, 조사, 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { BoardEntity, Flow, PanelEntity, StripEntity, Text } from '../../engine/types'
import { LANGS, SIZES, stepScenes } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { boardOf, filedOf, retriesOf, stripTotalOf, wrongOf } from '../lib/structured'
import { lessonMeta } from '../modules'
import { LESSON_23, schemaView, structuredOutput } from './structured-output'

const lesson = structuredOutput
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문과 콜아웃(개발자 노트 상자와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t[lang]))
const IDS = ['filed', 'wrong', 'retries']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined || v === null ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const flowsOf = (n: number) => step(n).scene.flows
const flow = ({ n, prefix }: { n: number; prefix: string }) => flowsOf(n).find((f) => f.id.startsWith(prefix)) as Flow
/** 띠 제목의 수 */
const titleTotal = (s: StripEntity) => Number(/(\d[\d,]*)토큰/.exec(s.title!.ko)?.[1].replace(',', ''))
const segSum = (s: StripEntity) => s.segments.reduce((a, g) => a + (typeof g.size === 'number' ? g.size : g.size.ko), 0)

describe('구조화 출력: 숫자와 장면', () => {
  it('단계 라벨과 목표: 개발자 과정, 10단계, 목표는 1 · 3 · 5 · 8 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'technique', 'insight', 'technique', 'solution', 'problem', 'solution', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('structured-output')!.ready).toBe(true)
    expect(lessonMeta('structured-output')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals.map((g) => g.step)).toEqual([1, 3, 5, 8, 9])
  })

  it('지표 칩 = lib 계산(설계 4절)', () => {
    expect(lesson.steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['0 / 20', null, '0번'],
      ['17 / 20', null, '0번'],
      ['17 / 20', null, '0번'],
      ['17 / 20', null, '0번'],
      ['20 / 20', null, '0번'],
      ['20 / 20', '2개', '0번'],
      ['19 / 20', '0개', '3번'],
      ['19 / 20', '0개', '3번'],
      ['20 / 20', '0개', '1번'],
      [null, null, null],
    ])
    expect(lesson.steps.map((s) => tonesOf(s.metrics))).toEqual(['bad,,', ',,', ',,', ',,', 'good,,', ',bad,', ',good,', ',,bad', 'good,,', ',,'])
    expect([filedOf({ stage: 'checked' }), wrongOf({ stage: 'shown' }), retriesOf({ stage: 'checked' })]).toEqual([19, 2, 3])
  })

  it('5단계 직접 해 보기: 켬 20 / 20(좋아짐) · 끔 17 / 20, 판 · 흐름 id · 알림이 값을 따른다', () => {
    expect(step(5).control).toMatchObject({ type: 'toggle', id: 'schema', initial: true })
    const on = schemaView(true)
    const off = schemaView(false)
    expect(chipsOf(on.metrics)).toEqual(['20 / 20', null, '0번'])
    expect(tonesOf(on.metrics)).toBe('good,,')
    expect(chipsOf(off.metrics)).toEqual(['17 / 20', null, '0번'])
    expect(tonesOf(off.metrics)).toBe(',,')
    expect((off.scene.entities.board as BoardEntity).cells.filter((c) => c.result === 'off')).toHaveLength(3)
    const ids = (s: typeof on) => s.scene.flows.map((f) => f.id).join()
    expect(ids(on)).not.toBe(ids(off))
    expect(off.scene.flows.find((f) => f.id.startsWith('file'))!.failAt).toEqual([3, 8, 16])
    expect(on.scene.flows.find((f) => f.id.startsWith('file'))!.failAt).toBeUndefined()
    expect(off.announce!.ko).toBe('스키마 강제 끔. 넣은 신청서 17 / 20.')
    expect(on.announce!.en).toBe('Schema on. 20 of 20 forms filed.')
  })

  it('띠 제목의 수 = 구간의 합 = lib(309 · 319 · 359 · 415)', () => {
    const want = [309, 319, 319, 359, 359, 359, 415, 415, 359, 359]
    lesson.steps.forEach((s, i) => {
      const strip = s.scene.entities.window as StripEntity
      expect(titleTotal(strip), `${i + 1}`).toBe(want[i])
      expect(segSum(strip), `${i + 1}`).toBe(want[i])
    })
    expect(stripTotalOf({ stage: 'checked' })).toBe(415)
  })

  it('판의 칸 = boardOf: 2단계 형식이 다름 4 · 9 · 17, 7단계 12번 넣지 못함', () => {
    const cells = (n: number) => (step(n).scene.entities.board as BoardEntity).cells.map((c) => c.result)
    expect(cells(2)).toEqual(boardOf({ stage: 'words' }))
    expect(cells(7)).toEqual(boardOf({ stage: 'checked' }))
    expect(cells(7)[11]).toBe('unknown')
  })

  it('흐름: 1단계 넣기 하나가 튕김, 2단계 넣기 20개 중 3 · 8 · 16번째, 6단계 실패 없음, 9단계 넣기 없음', () => {
    expect(flow({ n: 1, prefix: 'file' })).toMatchObject({ count: 1, failAt: [0], failBounce: true })
    expect(flow({ n: 2, prefix: 'file' })).toMatchObject({ count: 20, failAt: [3, 8, 16], failBounce: true })
    expect(flow({ n: 6, prefix: 'file' }).failAt).toBeUndefined()
    expect(flowsOf(9).some((f) => f.id.startsWith('file'))).toBe(false)
    for (const n of [3, 4, 10]) expect(flowsOf(n), `${n}`).toEqual([])
  })

  it('7단계 차례: 넣기(실패) → 검사 결과 → 다시 읽기 → 다시 쓰기 → 넣기(통과)', () => {
    const f = flowsOf(7)
    const byPrefix = (p: string) => f.find((x) => x.id.startsWith(`${p}-`))!
    expect(byPrefix('file')).toMatchObject({ failAt: [0], failBounce: true })
    expect(byPrefix('check').after).toBe(byPrefix('file').id)
    expect(byPrefix('read2').after).toBe(byPrefix('check').id)
    expect(byPrefix('fill2').after).toBe(byPrefix('read2').id)
    expect(byPrefix('file2').after).toBe(byPrefix('fill2').id)
    expect(byPrefix('file2').failAt).toBeUndefined()
    // 8단계는 같은 흐름을 이어 간다(같은 id)
    expect(flowsOf(8).map((x) => x.id)).toEqual(f.map((x) => x.id))
  })

  it('무거운 카드는 한 단계에 하나', () => {
    const heavy = ['doc', 'board', 'form', 'time', 'panel']
    lesson.steps.forEach((s, i) => expect(Object.keys(s.scene.entities).filter((k) => heavy.includes(k)), `${i + 1}`).toHaveLength(1))
  })

  it('필드 카드: 6단계 두 사이즈 값이 틀림, 9단계 주문 번호 모름, 8단계 계산 줄 1.0 + 0 + 1.0 = 2.0', () => {
    const lines = (n: number, id: string) => (step(n).scene.entities[id] as PanelEntity).lines
    expect(lines(6, 'form').map((l) => l.status)).toEqual(['grounded', 'grounded', 'made-up', 'made-up'])
    expect(lines(9, 'form')[0]).toMatchObject({ status: 'unknown', value: { ko: '모름' } })
    expect(lines(8, 'time').map((l) => [l.op ?? '', l.value.ko])).toEqual([
      ['', '1.0초'],
      ['+', '0.0초'],
      ['+', '1.0초'],
      ['=', '2.0초'],
    ])
    expect((step(4).scene.entities.form as PanelEntity).form).toBe(true)
  })

  it('읽는 양 · 기다림은 lib에서(329 · 385 · 441, 1,211, 1.0 → 2.0 · 3.0초)', () => {
    expect(LESSON_23.READS).toEqual([329, 385, 441])
    expect(LESSON_23.EXTRA_READ).toBe(1211)
    expect(bodyOf(8)).toContain('1,211토큰')
    expect(bodyOf(8)).toContain('385토큰')
    expect(bodyOf(8)).toContain('1.0초에서 2.0초로')
    expect(bodyOf(8)).toContain('3.0초')
  })

  it('다음 레슨: 마지막 콜아웃은 개발자 과정의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_23.NEXT_READY.title.ko)
    for (let n = 1; n <= 9; n++) expect(bodyOf(n), `${n}`).not.toContain('다음 레슨')
  })

  it('배치: 필드 카드 · 계산 줄은 모든 단계 × 10 크기 × 두 언어에서 줄 넷이 다 그려진다', () => {
    const scenes = lessonScenes(lesson)
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes, width, height })
      for (const n of [4, 6, 8, 9]) {
        const id = n === 8 ? 'time' : 'form'
        for (const lang of LANGS) {
          const body = layoutScene({ scene: step(n).scene, lang, width, height, fit }).cards[id].body
          if (body.kind !== 'panel') throw new Error('panel')
          expect(body.rows, `${width} ${lang} ${n}`).toHaveLength(4)
        }
      }
    }
    expect(stepScenes(step(5)).length).toBeGreaterThanOrEqual(2)
  })
})

describe('구조화 출력: 글', () => {
  it('"스키마"는 4단계 본문에서 처음 풀고, 옛 이름 "틀"은 쓰지 않는다', () => {
    const hits = lesson.steps.flatMap((s, i) => (s.body.some((b) => b.ko.includes('스키마')) ? [i + 1] : []))
    expect(hits[0]).toBe(4)
    expect(bodyOf(4)).toContain('스키마라고 해요')
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/틀(?![린림렸리])/)
  })

  it('모델에게 다시 요청하는 일은 "재시도" 하나로 쓰고, 고객에게 묻는 일과 한 문장에 섞지 않는다', () => {
    for (const t of proseText('ko')) {
      expect(t, t).not.toMatch(/다시 묻/)
      for (const s of t.split(/(?<=요\.)\s/)) expect(s.includes('재시도') && s.includes('고객에게'), s).toBe(false)
    }
  })

  it('의인화하지 않는다: 모델에 이해 · 지키다 · 따르다 · 판단을 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/모델(이|은|는) (스키마|형식)[을를]? ?(이해|지키|지켜|따르|따라)|모델(이|은|는) [^.]{0,8}판단/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/model (understands|obeys|follows|decides|judges)/i)
  })

  it('영어 칸에서 처리를 "step"이라 부르지 않는다(9단계를 가리키는 "Step 9"만)', () => {
    for (const t of proseText('en')) for (const m of t.matchAll(/\bsteps?\b/gi)) expect(t.slice(m.index!, m.index! + 7), t).toMatch(/^Step \d/)
  })

  it('"N강"을 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강/)
  })

  it('쓰지 않는 말: 양식 · 폼 · 제출 · 접수(본문 · 콜아웃) · 파싱 · 밸리데이션', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/양식|폼|제출|접수|파싱|밸리데이션|검증/)
  })
})
