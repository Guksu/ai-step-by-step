// 스트리밍(07의 만드는 사람 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/31-streaming.md, 글 규칙은 docs/writing.md 7.33절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { TimelineLayout } from '../../engine/timeline'
import type { BubbleEntity, PanelEntity, TimelineEntity } from '../../engine/types'
import { LANGS, SIZES } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { ANSWER_LENGTHS, ASK_ALL } from '../lib/shop'
import { LENGTH_STEPS } from '../lib/streaming'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { questionJourney } from './question-journey'
import { lengthView, LESSON_31, streaming } from './streaming'

const lesson = streaming
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
const chipOf = (m: Metrics) =>
  ['first', 'total', 'written'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const rowsOf = (t: TimelineEntity) => t.rows.map((r) => r.bars.map((b) => [b.from, b.to]))
const flow = (n: number, id: string) => step(n).scene.flows.find((f) => f.id === id)!

describe('스트리밍 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 3 · 4 · 5 · 7 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'insight', 'tradeoff', 'insight', 'insight', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('streaming')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([3, 4, 5, 7, 9])
  })

  it('지표 칩(설계 4절). 나쁨 톤은 1 · 2단계의 첫 글자뿐', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      ['9.0초', '9.0초', '430'],
      ['9.0초', '9.0초', '430'],
      ['0.4초', '9.0초', '430'],
      ['0.4초', '9.0초', '430'],
      ['0.4초', '1.2초', '40'],
      ['0.4초', '6.4초', '300'],
      ['1.7초', '2.3초', '50'],
      ['1.0초', '9.2초', '430'],
      ['0.4초', null, '200'],
      [null, null, null],
    ])
    expect(lesson.steps.map((s) => Object.entries(s.metrics).filter(([, v]) => v?.tone === 'bad').map(([id]) => id))).toEqual([['first'], ['first'], [], [], [], [], [], [], [], []])
  })

  it('시간 줄은 모두 같은 가로축(0 ~ 10초)이고 막대가 셈과 같다', () => {
    for (const n of [2, 3, 5, 8]) expect(card<TimelineEntity>(n, 'time').span).toBe(10)
    expect(rowsOf(card(2, 'time'))).toEqual([[[0, 0.4]], [[0.4, 9]]])
    expect(rowsOf(card(3, 'time'))).toEqual([[[0, 9]], [[0, 0.4], [0.4, 9]]])
    expect(rowsOf(card(8, 'time'))).toEqual([[[0, 0.4], [0.4, 9]], [[0, 1], [1, 9.2]], [[0, 9.2]]])
  })

  it('긴 답은 첫 레슨 9단계의 질문과 글 그대로다', () => {
    const nine = questionJourney.steps[8].scene.entities
    const texts = Object.values(nine).filter((e): e is BubbleEntity => e.kind === 'bubble').map((e) => e.text.ko)
    expect(texts).toContain(ASK_ALL.ko)
    expect(texts).toContain(card<BubbleEntity>(3, 'screen').text.ko.replace(/ …$/, ''))
    expect(card<BubbleEntity>(1, 'ask').text).toEqual(ASK_ALL)
  })

  it('고객 화면은 배치마다 그려진 선의 토큰이 글을 쓴다(넓은 배치는 휴대폰, 좁은 배치는 앱에 닿은 것)', () => {
    for (const s of lesson.steps) {
      for (const [id, route, only] of [['screen', 'show', 'wide'], ['screenTall', 'write', 'tall']] as const) {
        const e = s.scene.entities[id] as BubbleEntity | undefined
        if (!e) continue
        expect(e.only).toBe(only)
        const flows = [e.live!.flow].flat()
        for (const f of flows) expect(s.scene.flows.find((x) => x.id === f)?.route, `${s.short.ko} ${f}`).toEqual([route])
      }
    }
  })

  it('2단계는 앱이 다 모은 뒤에 보내고, 3단계는 오는 대로 보낸다', () => {
    expect(flow(2, 'show-held').after).toBe('write-held')
    expect(card<BubbleEntity>(2, 'screen').live!.whole).toBe(true)
    expect(flow(3, 'show-long').after).toBeUndefined()
    expect(card<BubbleEntity>(3, 'screen').live!.whole).toBeUndefined()
  })

  it('6단계의 멈추기는 답이 오는 도중에 떠나고, 토큰은 멈추기가 모델로 가는 동안까지만 나온다', () => {
    expect(flow(6, 'stop-app').after).toBeUndefined()
    expect(flow(6, 'write-last').after).toEqual(flow(6, 'stop-model').after)
  })

  it('8단계는 문장이 다 온 뒤에야 그 문장이 보인다(넓은 배치는 검사한 뒤, 좁은 배치는 문장의 마지막 토큰에서)', () => {
    for (const i of [1, 2, 3]) expect(flow(8, `show-s${i}`)).toMatchObject({ after: `end-s${i}`, delay: 0.2 })
    expect(card<BubbleEntity>(8, 'screenTall').live).toMatchObject({ flow: ['end-s1', 'end-s2', 'end-s3'], over: [1, 1, 1] })
  })

  it('7단계는 도구 호출이 다 온 뒤 실행하고, 9단계는 마지막 묶음이 닿지 못한다', () => {
    expect(flow(7, 'call-run').after).toBe('call-write')
    expect(flow(9, 'write-cut')).toMatchObject({ count: 9, failAt: [8] })
  })
})

describe('스트리밍 — 만져 보기', () => {
  it('답 길이 다섯, 처음 값은 40토큰이고 그 장면은 단계의 장면과 같다', () => {
    const c = step(5).control!
    expect(c).toMatchObject({ type: 'slider', min: 0, max: 4, step: 1, initial: LESSON_31.LENGTH_START })
    expect(LENGTH_STEPS[LESSON_31.LENGTH_START]).toBe(40)
    expect(lengthView(LESSON_31.LENGTH_START).scene).toEqual(step(5).scene)
  })

  it('길이를 늘리면 한꺼번에의 빈 화면만 길어진다. 글은 첫 레슨의 답', () => {
    const views = LENGTH_STEPS.map((_, i) => lengthView(i))
    expect(views.map((v) => chipOf(v.metrics))).toEqual([
      ['0.4초', '0.8초', '20'],
      ['0.4초', '1.2초', '40'],
      ['0.4초', '2.8초', '120'],
      ['0.4초', '5.4초', '250'],
      ['0.4초', '9.0초', '430'],
    ])
    expect(views.map((v) => (v.scene.entities.time as TimelineEntity).rows[0].bars[0].to)).toEqual([0.8, 1.2, 2.8, 5.4, 9])
    expect(views.map((v) => (v.scene.entities.screen as BubbleEntity).text)).toEqual(ANSWER_LENGTHS.map(({ text, partial }) => (partial ? { ko: `${text.ko} …`, en: `${text.en} …` } : text)))
    expect(views[4].announce!.ko).toBe('답 길이 430토큰. 첫 글자는 한꺼번에 보내면 9.0초, 흘려보내면 0.4초. 전체는 둘 다 9.0초.')
  })
})

describe('스트리밍 — 시간 줄의 글자', () => {
  it.each(SIZES)('%i×%i: 막대의 시간이 두 언어 · 길이 다섯 모두에서 빠지지 않는다', (width, height) => {
    const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
    const scenes = [step(2).scene, step(3).scene, step(8).scene, ...LENGTH_STEPS.map((_, i) => lengthView(i).scene)]
    const dropped = scenes.flatMap((scene, i) =>
      LANGS.flatMap((lang) => (layoutScene({ scene, lang, width, height, fit }).cards.time.body as TimelineLayout).dropped.map((d) => `${i} ${lang} ${d}`)),
    )
    expect(dropped).toEqual([])
  })
})

describe('스트리밍 — 글', () => {
  it('본문의 수가 칩 · 표와 같다', () => {
    expect(bodyOf(1)).toContain('9.0초 동안')
    expect(bodyOf(2)).toContain('8.6초')
    expect(bodyOf(6)).toContain('300토큰을 썼어요')
    expect(card<PanelEntity>(6, 'stop').lines.map((l) => l.value.ko)).toEqual(['300', '130'])
    expect(bodyOf(8)).toContain('1.0초에 떠요')
    expect(bodyOf(9)).toContain('200토큰만')
  })

  it('처음 읽는 사람을 위한 풀이와 견본이라는 말이 있다', () => {
    expect(bodyOf(1)).toContain('견본')
    expect(bodyOf(2)).toContain('토큰(모델이 글을 읽고 쓰는 조각)')
    expect(bodyOf(3)).toContain('실제보다 느리게')
    expect(bodyOf(7)).toContain('어느 도구(주문 조회처럼 앱이 실행하는 프로그램)')
    expect(step(2).body[0].ko).toContain('<span class="term">챗봇 앱</span>')
  })

  it('이름을 하나로 쓴다: 체감 · 서버 · 요청서 · 끝 표시는 본문에 없다. 약어는 만드는 사람에게 상자에만', () => {
    for (const t of proseText('ko')) expect(/체감|서버|요청서|끝 표시|SSE|TTFT|JSON|API/.test(t), t).toBe(false)
    for (const t of proseText('en')) expect(/\b[Ss]erver\b|end token|SSE|TTFT|JSON|\bAPI\b/.test(t), t).toBe(false)
  })

  it('흘려보내면 모델이 빨라진다고 하지 않고, 멈추면 늘 돈이 준다고 하지 않는다', () => {
    expect(bodyOf(4)).toContain('모델이 빨라지지는 않아요')
    expect(step(6).forBuilders!.ko).toContain('회사마다 달라서')
    expect(bodyOf(6)).not.toMatch(/비용|요금/)
  })

  it('물음표로 끝나는 제목이 없다', () => {
    for (const s of lesson.steps) expect(s.title.ko.endsWith('?')).toBe(false)
  })
})
