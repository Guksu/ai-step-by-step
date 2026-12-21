// 기억과 압축(05의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/25-memory-compaction.md, 글 규칙은 docs/writing.md 7.27절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 대조 · 조사 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { PanelEntity, StripEntity, Text } from '../../engine/types'
import { FIXED, POINTS, runTask, WINDOW } from '../lib/memory'
import { lessonMeta } from '../modules'
import { LESSON_25, memoryCompaction, pointView } from './memory-compaction'

const lesson = memoryCompaction
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t[lang]))
const IDS = ['filled', 'compactions', 'lost']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined || v === null ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const stripOf = (n: number) => step(n).scene.entities.window as StripEntity
const num = (v: StripEntity['segments'][number]['size']) => (typeof v === 'number' ? v : v.ko)
/** 띠 안의 구간 합(뺀 구간은 빼고) */
const keptSum = (s: StripEntity) => s.segments.filter((g) => !g.dropped).reduce((a, g) => a + num(g.size), 0)
const titleUsed = (s: StripEntity) => Number(/· ([\d,]+) \//.exec(s.title!.ko)?.[1].replace(',', ''))

describe('기억과 압축 — 숫자와 장면', () => {
  it('단계 꼬리표와 목표: 만드는 사람 길, 10단계, 목표는 2 · 4 · 6 · 7 · 8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['setup', 'problem', 'problem', 'technique', 'problem', 'solution', 'tradeoff', 'technique', 'insight', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('memory-compaction')!.ready).toBe(true)
    expect(lessonMeta('memory-compaction')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 4, 6, 7, 8])
  })

  it('지표 칩 = lib 셈(설계 4절)', () => {
    expect(lesson.steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['977 / 1,800', '0번', '0개'],
      ['1,867 / 1,800', '0번', '0개'],
      ['1,774 / 1,800', '0번', '3개'],
      ['622 / 1,800', '1번', '0개'],
      ['1,110 / 1,800', '1번', '1개'],
      ['1,017 / 1,800', '2번', '0개'],
      ['1,017 / 1,800', '2번', '0개'],
      ['1,227 / 1,800', '0번', '0개'],
      [null, null, null],
      [null, null, null],
    ])
    expect(lesson.steps.map((s) => tonesOf(s.metrics))).toEqual([',,', 'bad,,', ',,bad', 'good,,', ',,bad', ',,good', ',,', ',,', ',,', ',,'])
  })

  it('7단계 조절 막대: 50 · 70 · 90%, 처음 70. 칩 · 표 · 알림이 값을 따른다', () => {
    expect(step(7).control).toMatchObject({ type: 'slider', id: 'point', min: 0, max: 2, initial: 1 })
    const want = [
      { p: 50, chips: ['741 / 1,800', '5번', '0개'], tones: ',bad,', lines: ['5번', '0번', '0개'] },
      { p: 70, chips: ['1,017 / 1,800', '2번', '0개'], tones: ',,', lines: ['2번', '0번', '0개'] },
      { p: 90, chips: ['1,617 / 1,800', '0번', '1개'], tones: ',,bad', lines: ['0번', '1번', '1개'] },
    ]
    want.forEach(({ p, chips, tones, lines }, v) => {
      const view = pointView(v)
      expect(POINTS[v]).toBe(p)
      expect(chipsOf(view.metrics), `${p}`).toEqual(chips)
      expect(tonesOf(view.metrics), `${p}`).toBe(tones)
      expect((view.scene.entities.calc as PanelEntity).lines.map((l) => l.value.ko), `${p}`).toEqual(lines)
      expect(view.announce!.ko).toBe(`압축 시점 ${p}%. 압축 ${lines[0]}, 넘침 ${lines[1]}, 잃은 사실 ${lines[2]}.`)
      // 90%만 뺀 조각이 바닥에(고객의 메시지 · 메모 쓰기 · 운동화 주문 조회)
      const dropped = (view.scene.entities.window as StripEntity).segments.filter((g) => g.dropped)
      expect(dropped.map((g) => g.id), `${p}`).toEqual(p === 90 ? ['dropped-message', 'dropped-memo-write', 'dropped-sneakers-order'] : [])
    })
    expect(step(7).scene).toEqual(pointView(1).scene)
  })

  it('띠: 창 1,800, 제목의 채운 양 = 띠 안 구간의 합 = lib', () => {
    const want = [977, 1867, 1774, 622, 1110, 1017, 1017, 1227, 1017, 1097]
    lesson.steps.forEach((s, i) => {
      const strip = s.scene.entities.window as StripEntity
      expect(strip.capacity, `${i + 1}`).toBe(WINDOW)
      expect(strip.dense, `${i + 1}`).toBe(true)
      expect(titleUsed(strip), `${i + 1}`).toBe(want[i])
      expect(keptSum(strip), `${i + 1}`).toBe(want[i])
    })
    // 메모가 있는 단계(6단계부터)는 설정 칸에 메모, 고정 몫이 33 늘어난다
    lesson.steps.forEach((_, i) => expect(stripOf(i + 1).segments.some((g) => g.id === 'memo'), `${i + 1}`).toBe(i >= 5))
    expect(FIXED.memo - FIXED.plain).toBe(33)
  })

  it('요약 구간은 4단계부터(8단계 지우기는 없음), 4단계에서 앞 구간들이 모여 온다(movedFrom)', () => {
    const has = (n: number) => stripOf(n).segments.some((g) => g.id === 'summary' && !g.dropped)
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(has)).toEqual([false, false, false, true, true, true, true, false, true, true])
    const sum = stripOf(4).segments.find((g) => g.id === 'summary')!
    expect(sum.overlay).toBe('summary')
    // 모여 오는 구간은 3단계 띠에 있고 4단계에는 없는 것(요약으로 덮인 앞 왕복)
    expect(sum.movedFrom).toEqual(['sneakers-calls', 'sneakers-results'])
    for (const id of sum.movedFrom!) {
      expect(stripOf(3).segments.some((g) => g.id === id && !g.dropped), id).toBe(true)
      expect(stripOf(4).segments.some((g) => g.id === id), id).toBe(false)
    }
    for (const n of [5, 6, 7, 9, 10]) expect(stripOf(n).segments.find((g) => g.id === 'summary')!.movedFrom, `${n}`).toBeUndefined()
  })

  it('3단계: 고객의 메시지가 띠 시작점 앞 바닥에(뺀 구간), 2단계는 넘침', () => {
    expect(stripOf(3).segments.filter((g) => g.dropped).map((g) => g.id)).toEqual(['dropped-message'])
    expect(keptSum(stripOf(2))).toBeGreaterThan(WINDOW)
  })

  it('8단계: 운동화 · 티셔츠의 도구 결과가 지운 결과(옅은 면), 요청서 구간은 그대로', () => {
    const segs = stripOf(8).segments
    for (const item of ['sneakers', 'tshirt']) {
      const r = segs.find((g) => g.id === `${item}-results`)!
      expect(r.label.ko, item).toBe('지운 결과')
      expect(r.tone).toBe('light')
      expect(segs.some((g) => g.id === `${item}-calls`)).toBe(true)
    }
    expect(segs.find((g) => g.id === 'pants-results')!.label.ko).toBe('도구 결과')
  })

  it('메모: 6단계부터 원기둥, 6단계에 메모 쓰기 · 매번 넣기 선(메모 구간에 닿음)', () => {
    lesson.steps.forEach((s, i) => expect(s.scene.entities.memo !== undefined, `${i + 1}`).toBe(i >= 5))
    expect(step(6).scene.links.memoWrite).toMatchObject({ from: 'model', to: 'memo' })
    expect(step(6).scene.links.memoIn).toMatchObject({ from: 'memo', to: 'window', toAnchor: { segment: 'memo' } })
  })

  it('무거운 카드는 한 단계에 하나(2단계는 없음)', () => {
    const heavy = ['doc', 'panel', 'calc', 'answer']
    lesson.steps.forEach((s, i) => expect(Object.keys(s.scene.entities).filter((k) => heavy.includes(k)), `${i + 1}`).toHaveLength(i === 1 ? 0 : 1))
  })

  it('5단계 요약 카드: 바지 줄에 빨간 표시, 본문이 그 줄을 옮긴다. 4단계 카드는 표시 없음', () => {
    const doc = step(5).scene.entities.doc as { marks: { text: Text; tone: string }[] }
    expect(doc.marks.map((m) => m.tone)).toEqual(['bad'])
    expect(bodyOf(5)).toContain(doc.marks[0].text.ko)
    expect(bodyOf(5, 'en')).toContain(doc.marks[0].text.en)
    expect((step(4).scene.entities.doc as { marks?: unknown }).marks).toBeUndefined()
  })

  it('본문의 수는 계산과 같다', () => {
    const N = LESSON_25.N
    expect(bodyOf(1)).toContain(`${N.s1}토큰`)
    expect(bodyOf(2)).toContain(`1,867토큰, 창을 67토큰`)
    expect(bodyOf(3)).toContain('1,774토큰')
    expect(bodyOf(4)).toContain('1,379토큰')
    expect(bodyOf(4)).toContain('857토큰이 요약 100토큰')
    expect(bodyOf(4)).toContain('622토큰')
    expect(bodyOf(6)).toContain('(31토큰)')
    expect(bodyOf(6)).toContain('(33토큰)')
    expect(bodyOf(7)).toContain('1,529토큰(창의 85%)')
    expect(bodyOf(7)).toContain('1,805토큰')
    expect(bodyOf(8)).toContain('1,227토큰')
    expect(bodyOf(10)).toContain('1,097토큰')
    expect(runTask({ point: 90, memo: true }).frames[5].fillBefore / WINDOW).toBeCloseTo(0.85, 2)
  })

  it('다음 레슨: 마지막 콜아웃은 만드는 사람 길의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_25.NEXT_READY!.title.ko)
    for (let n = 1; n <= 9; n++) expect(bodyOf(n), `${n}`).not.toContain('다음 레슨')
  })
})

describe('기억과 압축 — 글', () => {
  it('"압축"은 4단계에서 처음 풀이한다(1 ~ 3단계 본문에 없다)', () => {
    for (const n of [1, 2, 3]) expect(bodyOf(n), `${n}`).not.toContain('압축')
    expect(bodyOf(4)).toMatch(/^압축\(compaction\)은 창이 차기 전에/)
  })

  it('모델은 기억하지 않는다: 모델이 잊다 · 기억하다를 쓰지 않는다(3단계의 "잊은 게 아니라 보지 못했어요"만)', () => {
    const ko = [...proseText('ko'), ...lesson.steps.map((st) => st.title.ko), ...lesson.goals.map((g) => g.text.ko)]
    for (const t of ko) expect(t.replace('잊은 게 아니라 보지 못했어요', ''), t).not.toMatch(/잊|기억해|기억하/)
    for (const t of proseText('en')) expect(t.replace("didn't forget it", ''), t).not.toMatch(/\b(forget|forgot|forgets|remembers?)\b/i)
  })

  it('쓰지 않는 말(본문 · 콜아웃): 메모리 · 장기 기억 · 컨텍스트 편집 · 삭제 · 덜어 내다', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/메모리|장기 기억|컨텍스트 편집|삭제|덜어/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/context editing|long-term memory|\bdelet/i)
  })

  it('요청서 · 도구 호출(7.20): 본문은 1단계에서 한 번 "요청서, 곧 도구 호출(tool call)", 그 뒤 "도구 호출"', () => {
    expect(bodyOf(1)).toContain('요청서, 곧 도구 호출(tool call)')
    const prose = proseText('ko').join(' ')
    expect(prose.match(/요청서/g)).toHaveLength(1)
  })

  it('"N강"을 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강/)
  })
  it('구간 id는 모든 단계 · 조절 값에서 겹치지 않는다', () => {
    const strips = [...lesson.steps.map((_, i) => stripOf(i + 1)), ...POINTS.map((_, i) => pointView(i).scene.entities.window as StripEntity)]
    for (const s of strips) {
      const ids = s.segments.map((g) => g.id)
      expect(new Set(ids).size, ids.join(' ')).toBe(ids.length)
    }
  })

  it('"N강"을 쓰지 않는다(본문 · 콜아웃 · 상자 · 바뀐 것 · 제목 · 목표)', () => {
    const all = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
