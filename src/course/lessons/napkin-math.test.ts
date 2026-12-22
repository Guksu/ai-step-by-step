// 냅킨 계산(07의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/30-napkin-math.md, 글 규칙은 docs/writing.md 7.32절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, DeviceEntity, PanelEntity, Scene, StripEntity, Text } from '../../engine/types'
import { LEVELS } from '../lib/napkin'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { LESSON_30, levelView, napkinMath } from './napkin-math'

const lesson = napkinMath
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
const chipOf = (m: Metrics) =>
  ['perDay', 'tokens', 'cost', 'atOnce'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const linesOf = (p: PanelEntity) => p.lines.map((l) => `${l.op ?? ''}${l.value.ko}`)
const badgeOf = (s: Scene) => (s.entities.phone as DeviceEntity).badges![0].text.ko

describe('냅킨 계산 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 4 · 5 · 6 · 7 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'setup', 'technique', 'insight', 'insight', 'insight', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('napkin-math')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([4, 5, 6, 7, 9])
  })

  it('지표 칩(설계 4절). 나쁨 톤은 없다', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, null, null, null],
      ['5,000', null, null, null],
      ['5,000', null, null, null],
      ['5,000', '1억 8,000만', null, null],
      ['5,000', '1억 8,600만', '420달러', null],
      ['7,500', '2억 7,750만', '615달러', null],
      ['7,500', '2억 7,750만', '615달러', '12'],
      ['150,000', '55억 5,000만', '12,300달러', '240'],
      ['7,500', '2억 7,750만', '615달러', '12'],
      [null, null, null, null],
    ])
    for (const s of lesson.steps) for (const v of Object.values(s.metrics)) expect(v?.tone).toBeUndefined()
  })

  it('계산 줄은 설계 5절의 값이다', () => {
    expect(linesOf(card(2, 'request'))).toEqual(['1,200', '40'])
    expect(linesOf(card(3, 'price'))).toEqual(['2달러', '10달러'])
    expect(linesOf(card(4, 'reading'))).toEqual(['150,000', '×1,200', '=1억 8,000만', '360달러'])
    expect(linesOf(card(5, 'sum'))).toEqual(['360달러', '+60달러', '=420달러'])
    expect(linesOf(card(6, 'calls'))).toEqual(['5,000', '+2,500', '=7,500'])
    expect(linesOf(card(7, 'rush'))).toEqual(['10', '×1.2초', '=12'])
  })

  it('2단계의 띠는 첫 레슨의 1,200토큰', () => {
    const sum = (lang: 'ko' | 'en') => card<StripEntity>(2, 'window').segments.reduce((a, x) => a + (typeof x.size === 'number' ? x.size : x.size[lang]), 0)
    expect([sum('ko'), sum('en')]).toEqual([1200, 1200])
  })

  it('9단계의 막대: 길이는 비용의 비율', () => {
    const bars = card<BarsEntity>(9, 'cuts')
    expect(bars.items.map((x) => x.text!.ko)).toEqual(['615달러', '345달러', '585달러'])
    expect(bars.items.map((x) => x.p)).toEqual([1, 345 / 615, 585 / 615])
    expect(LESSON_30.SAVED).toEqual({ read: 270, answer: 30 })
  })

  it('8단계 만져 보기: 하루 질문 넷의 배지 · 카드 · 칩 · 알림', () => {
    const c = step(8).control!
    expect(c.type === 'slider' && [c.min, c.max, c.initial]).toEqual([0, 3, 3])
    expect(step(8).scene).toEqual(levelView(3).scene)
    const want = [
      { cost: '123달러', lines: ['108달러', '+15달러', '=123달러'], atOnce: '3' },
      { cost: '615달러', lines: ['540달러', '+75달러', '=615달러'], atOnce: '12' },
      { cost: '2,460달러', lines: ['2,160달러', '+300달러', '=2,460달러'], atOnce: '48' },
      { cost: '12,300달러', lines: ['10,800달러', '+1,500달러', '=12,300달러'], atOnce: '240' },
    ]
    LEVELS.forEach((q, i) => {
      const v = levelView(i)
      expect(badgeOf(v.scene)).toBe(`하루 질문 ×${q.toLocaleString('en-US')}`)
      expect(linesOf(v.scene.entities.level as PanelEntity)).toEqual(want[i].lines)
      expect(chipOf(v.metrics).slice(2)).toEqual([want[i].cost, want[i].atOnce])
      expect(v.announce.ko).toContain(want[i].cost)
    })
    expect(levelView('없는 값')).toEqual(levelView(3))
  })

  it('6단계: 요청 → 도구 호출 → 결과 → 답이 차례로 간다', () => {
    const f = step(6).scene.flows
    expect(f.map((x) => [x.route[0], x.after])).toEqual([['ask', undefined], ['call', f[0].id], ['result', f[1].id], ['answer', f[2].id]])
  })

  it('몰리는 단계는 고르게 흐르는 단계보다 촘촘하다', () => {
    const rate = (n: number) => step(n).scene.flows[0].rate!
    expect(rate(7)).toBeGreaterThan(rate(4))
    const rates = LEVELS.map((_, i) => levelView(i).scene.flows[0].rate!)
    expect(rates).toEqual([...rates].sort((a, b) => a - b))
  })

  it('좁은 배치는 모델 옆에 하나만. 주문 조회는 6단계부터', () => {
    lesson.steps.forEach((s, i) => {
      const e = s.scene.entities
      const tall = ['phone', 'window', 'tool'].filter((id) => e[id] && e[id].only !== 'wide')
      expect(tall, `${i + 1}`).toEqual([i === 1 ? 'window' : i === 5 ? 'tool' : 'phone'])
      expect('tool' in e, `${i + 1}`).toBe(i >= 5)
    })
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(2)).toContain('1,200토큰을 읽고 답 40토큰')
    expect(bodyOf(3)).toContain('쓰기가 읽기의 5배')
    expect(bodyOf(4)).toContain('모두 150,000개')
    expect(bodyOf(4)).toContain('100만이 180번')
    expect(bodyOf(5)).toContain('600만 토큰이고, 100만마다 10달러니까 60달러')
    expect(bodyOf(5)).toContain('쓰기가 5배인데, 한 달 비용은 읽기가 6배')
    expect(bodyOf(6)).toContain('420달러에서 615달러로')
    expect(bodyOf(7)).toContain('8%인 400개가')
    expect(bodyOf(7)).toContain('요청이 600개, 1초에 10개')
    expect(step(7).forBuilders!.ko).toContain('72만 토큰')
    expect(bodyOf(8)).toContain('12,300달러이고')
    expect(bodyOf(9)).toContain('30달러가 줄고')
    expect(bodyOf(9)).toContain('270달러가 줄어요')
    expect(step(9).forBuilders!.ko).toContain('0.8초에서 0.4초로')
  })

  it('다음 레슨: 마지막 콜아웃은 만드는 사람 길의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_30.NEXT_READY!.title.ko)
  })
})

describe('냅킨 계산 — 글', () => {
  it('쓰지 않는 말: 요청서 · 단가 · 피크 · 트래픽 · 추산, 상자 밖의 입력 · 출력', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/요청서|단가|피크|트래픽|추산|견적|입력|출력/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(input|output|traffic|unit price)\b/i)
  })

  it('이름은 처음 나올 때 푼다: 냅킨 계산 1 · 요청 2 · 도구 호출 6단계. 요금이 견본이라고 1단계에서 밝힌다', () => {
    for (const [n, term] of [[1, '냅킨 계산'], [2, '요청'], [6, '도구 호출']] as const) expect(step(n).body.map((b) => b.ko).join(' '), term).toContain(`<span class="term">${term}</span>`)
    expect(bodyOf(1)).toContain('견본')
    expect(card<PanelEntity>(3, 'price').title.ko).toContain('견본')
  })

  it('읽는 글을 줄인 뒤에는 평가 세트로 확인한다고 쓴다(9단계)', () => {
    expect(bodyOf(9)).toContain('평가 세트를 다시 돌려')
    expect(bodyOf(9, 'en')).toContain('run your eval set again')
  })

  it('"N강"을 쓰지 않는다(본문 · 콜아웃 · 상자 · 바뀐 것 · 제목 · 목표)', () => {
    const all: Text[] = [...lesson.steps.flatMap((s) => [s.title, s.short, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.forBuilders ? [s.forBuilders] : []), ...(s.changes ?? [])]), ...lesson.goals.map((g) => g.text)]
    for (const t of all) expect(t.ko).not.toMatch(/\d+강/)
  })
})
