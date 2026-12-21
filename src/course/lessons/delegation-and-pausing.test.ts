// 나눠 맡기기와 멈춤(05의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/26-delegation-and-pausing.md, 글 규칙은 docs/writing.md 7.28절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 대조 · 조사 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { CardEntity, StripEntity, Text, TimelineEntity, ZoneEntity } from '../../engine/types'
import { HELPER_COUNTS, LEAD_FIRST, WINDOW } from '../lib/delegation'
import { lessonMeta } from '../modules'
import { countView, delegationAndPausing, LESSON_26, RUNS } from './delegation-and-pausing'

const lesson = delegationAndPausing
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t[lang]))
const IDS = ['fullest', 'total', 'wait', 'checked']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined || v === null ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const stripOf = (n: number) => step(n).scene.entities.window as StripEntity | undefined
const num = (v: StripEntity['segments'][number]['size']) => (typeof v === 'number' ? v : v.ko)
const sumOf = (s: StripEntity) => s.segments.reduce((a, g) => a + num(g.size), 0)

describe('나눠 맡기기와 멈춤 — 숫자와 장면', () => {
  it('단계 꼬리표와 목표: 만드는 사람 길, 10단계, 목표는 3 · 5 · 6 · 7 · 8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['setup', 'problem', 'technique', 'technique', 'tradeoff', 'technique', 'tradeoff', 'solution', 'insight', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('delegation-and-pausing')!.ready).toBe(true)
    expect(lessonMeta('delegation-and-pausing')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals.map((g) => g.step)).toEqual([3, 5, 6, 7, 8])
  })

  it('지표 칩 = lib 셈(설계 4절)', () => {
    expect(lesson.steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['531 / 1,800', '439토큰', null, '0번'],
      ['2,943 / 1,800', '3,382토큰', null, '0번'],
      ['531 / 1,800', '439토큰', null, '0번'],
      ['908 / 1,800', null, null, '0번'],
      ['908 / 1,800', '5,478토큰', null, '0번'],
      ['908 / 1,800', '5,478토큰', '7.0초', '0번'],
      ['908 / 1,800', '5,478토큰', '7.0초', '0번'],
      [null, null, null, '1번'],
      [null, null, null, null],
      [null, null, null, null],
    ])
    expect(lesson.steps.map((s) => tonesOf(s.metrics))).toEqual([',,,', 'bad,,,', 'good,,,', ',,,', ',bad,,', ',,,', ',bad,,', ',,,', ',,,', ',,,'])
  })

  it('7단계 조절 막대: 1 · 2 · 4, 처음 4. 칩 · 배지 · 시간 줄이 값을 따른다', () => {
    expect(step(7).control).toMatchObject({ type: 'slider', id: 'helpers', min: 0, max: 2, initial: 2 })
    const want = [
      { k: 1, chips: ['2,966 / 1,800', '4,086토큰', null, '0번'], tones: 'bad,,,', stack: undefined, rows: 0 },
      { k: 2, chips: ['1,594 / 1,800', '4,550토큰', '7.8초', '0번'], tones: ',,,', stack: 2, rows: 3 },
      { k: 4, chips: ['908 / 1,800', '5,478토큰', '7.0초', '0번'], tones: ',bad,,', stack: 3, rows: 5 },
    ]
    want.forEach(({ k, chips, tones, stack, rows }, v) => {
      const view = countView(v)
      expect(HELPER_COUNTS[v]).toBe(k)
      expect(chipsOf(view.metrics), `${k}`).toEqual(chips)
      expect(tonesOf(view.metrics), `${k}`).toBe(tones)
      const helpers = view.scene.entities.helpers as CardEntity
      expect(helpers.stack, `${k}`).toBe(stack)
      expect(helpers.badges!.map((b) => b.text.ko), `${k}`).toEqual([`×${k}`])
      // 하나는 창이 넘쳐 끝나지 못한다 — 시간 줄 · 기다림이 없다
      const tl = view.scene.entities.timeline as TimelineEntity | undefined
      expect(tl?.rows.length ?? 0, `${k}`).toBe(rows)
      expect(view.announce.ko).toBe(
        k === 1
          ? `보조 에이전트 1. 가장 찬 창 2,966토큰으로 넘침, 토큰 합 4,086.`
          : `보조 에이전트 ${k}. 가장 찬 창 ${chips[0]!.split(' ')[0]}토큰, 토큰 합 ${chips[1]!.replace('토큰', '')}, 기다림 ${chips[2]}.`,
      )
    })
    expect(step(7).scene).toEqual(countView(2).scene)
  })

  it('띠: 창 1,800, 구간의 합 = lib(넘침은 2단계만)', () => {
    const want = [531, 2943, 531, null, 783, 783, 783, 475, 783, 783 + 80]
    lesson.steps.forEach((_, i) => {
      const strip = stripOf(i + 1)
      if (want[i] === null) return expect(strip, `${i + 1}`).toBeUndefined()
      expect(strip!.capacity, `${i + 1}`).toBe(WINDOW)
      expect(strip!.dense, `${i + 1}`).toBe(true)
      expect(sumOf(strip!), `${i + 1}`).toBe(want[i])
      expect(sumOf(strip!) > WINDOW, `${i + 1}`).toBe(i === 1)
    })
    // 넘침 없는 1단계 띠 = 지휘 에이전트의 첫 읽기 + 도구 호출 넷
    expect(LEAD_FIRST + 4 * 23).toBe(531)
  })

  it('구간 id는 모든 단계 · 조절 값에서 겹치지 않는다', () => {
    const strips = [...lesson.steps.flatMap((_, i) => stripOf(i + 1) ?? []), ...HELPER_COUNTS.map((_, i) => countView(i).scene.entities.window as StripEntity)]
    for (const s of strips) {
      const ids = s.segments.map((g) => g.id)
      expect(new Set(ids).size, ids.join(' ')).toBe(ids.length)
    }
  })

  it('맡기기 구간의 크기와 요약 구간의 크기는 보조 에이전트 수를 따른다(lib)', () => {
    HELPER_COUNTS.forEach((k, v) => {
      const segs = (countView(v).scene.entities.window as StripEntity).segments
      expect(num(segs.find((g) => g.id === 'hands')!.size), `${k}`).toBe(RUNS[k].leadCalls - LEAD_FIRST)
      expect(num(segs.find((g) => g.id === 'summaries')!.size), `${k}`).toBe(RUNS[k].lead - RUNS[k].leadCalls)
    })
  })

  it('4단계: 바닥 영역 안에 보조 에이전트 둘, 배지는 저마다의 창', () => {
    const e = step(4).scene.entities
    const zone = e.zone as ZoneEntity
    expect(zone.inside).toEqual(['helper-snow', 'helper-hiking'])
    for (const id of zone.inside!) expect((e[id] as CardEntity).badges!.map((b) => b.text.ko)).toEqual(['908 / 1,800'])
    expect(RUNS[4].helper.peak).toBe(908)
  })

  it('6단계 시간 줄: 넓은 배치는 다섯 줄, 좁은 배치는 넷(보조 3 · 4를 합침)', () => {
    const e = step(6).scene.entities
    const wide = e.timeline as TimelineEntity
    const tall = e.timelineTall as TimelineEntity
    expect([wide.only, tall.only]).toEqual(['wide', 'tall'])
    expect(wide.rows.map((r) => r.id)).toEqual(['lead', 'helper-1', 'helper-2', 'helper-3', 'helper-4'])
    expect(tall.rows.map((r) => r.id)).toEqual(['lead', 'helper-1', 'helper-2', 'helper-34'])
    expect(tall.rows[3].bars).toEqual(wide.rows[4].bars)
    expect(wide.rows[3].bars).toEqual(wide.rows[4].bars)
  })

  it('8단계: 환불 구간에 "확인 기다림", 상담원은 넓은 배치에만, 확인 선은 환불 → 상담원', () => {
    const segs = stripOf(8)!.segments
    expect(segs.find((g) => g.id === 'refund')!.mark!.ko).toBe('확인 기다림')
    expect(segs.find((g) => g.id === 'order')!.mark).toBeUndefined()
    expect((step(8).scene.entities.staff as CardEntity).only).toBe('wide')
    expect(step(8).scene.links.check).toMatchObject({ from: 'window', to: 'staff', fromAnchor: { segment: 'refund' } })
  })

  it('본문의 수는 계산과 같다', () => {
    const { N } = LESSON_26
    expect(bodyOf(1)).toContain('띠는 지금 531토큰')
    expect(bodyOf(2)).toContain('이름표까지 2,412토큰')
    expect(bodyOf(2)).toContain('2,943토큰, 창을 1,143토큰')
    expect(bodyOf(4)).toContain('1,800토큰 창에 908토큰')
    expect(bodyOf(5)).toContain('리뷰 넷(2,412토큰)이 요약 넷(252토큰)')
    expect(bodyOf(5)).toContain('783토큰')
    expect(bodyOf(5)).toContain('5,478토큰으로, 혼자 읽을 때(3,382)')
    expect(bodyOf(6)).toContain('기다림은 7.0초')
    expect(bodyOf(6)).toContain('16.0초')
    expect(bodyOf(6)).toContain('4.6초')
    expect(bodyOf(6)).toContain('2.4초 느려져요')
    expect(bodyOf(7)).toContain('2,966토큰')
    expect(bodyOf(7)).toContain('보조 에이전트마다 1,594토큰(창의 89%), 기다림 7.8초, 토큰 합 4,550')
    expect(Math.round((RUNS[2].helper.peak / WINDOW) * 100)).toBe(89)
    expect(bodyOf(10)).toContain('863토큰')
    expect(N.side).toBeLessThan(N.line)
    expect(N.soloWait).toBeLessThan(N.side)
  })

  it('다음 레슨: 마지막 콜아웃은 만드는 사람 길의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_26.NEXT_READY!.title.ko)
    for (let n = 1; n <= 9; n++) expect(bodyOf(n), `${n}`).not.toContain('다음 레슨')
  })
})

describe('나눠 맡기기와 멈춤 — 글', () => {
  it('"보조 에이전트"는 3단계에서 처음 풀이한다(1 · 2단계 본문에 없다)', () => {
    for (const n of [1, 2]) expect(bodyOf(n), `${n}`).not.toContain('보조 에이전트')
    expect(step(3).body[1].ko).toContain('<span class="term">보조 에이전트</span>')
  })

  it('쓰지 않는 말(본문 · 콜아웃 · 제목 · 목표): 일꾼 · 오케스트레이터 · 서브에이전트 · 병렬', () => {
    const ko = [...proseText('ko'), ...lesson.steps.map((s) => s.title.ko), ...lesson.goals.map((g) => g.text.ko)]
    for (const t of ko) expect(t, t).not.toMatch(/일꾼|오케스트레이터|서브에이전트|병렬/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(worker|orchestrator|subagent|parallel)/i)
  })

  it('요청서 · 도구 호출(7.20): 본문은 1단계에서 한 번 "요청서, 곧 도구 호출(tool call)", 그 뒤 "도구 호출"', () => {
    expect(bodyOf(1)).toContain('요청서, 곧 도구 호출(tool call)')
    expect(proseText('ko').join(' ').match(/요청서/g)).toHaveLength(1)
  })

  it('"N강"을 쓰지 않는다(본문 · 콜아웃 · 상자 · 바뀐 것 · 제목 · 목표)', () => {
    const all = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
