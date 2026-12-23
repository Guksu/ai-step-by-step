// 한도·재시도·관측(07의 마지막)의 글 규칙과 숫자. 설계는 docs/lessons/34-limits-retries-observability.md, 글 규칙은 docs/writing.md 7.36절.
// 레슨 공통 검사(두 언어 · 배치 · 바뀐 것 · 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { BarsEntity, BubbleEntity, PanelEntity, Scene, TimelineEntity } from '../../engine/types'
import { LANGS, SIZES } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { RATES, WAITS } from '../lib/limits'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { DOT, LESSON_34, limitsRetriesObservability as lesson, rateView } from './limits-retries-observability'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문 · 콜아웃 · 제목 · 목표(만드는 사람에게 상자 · 바뀐 것은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['rejected', 'resent', 'rate', 'late'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const card = <E,>(n: number, id: string) => step(n).scene.entities[id] as E
const inStage = (n: number) => ['phone', 'bot', 'main', 'backup'].filter((id) => step(n).scene.entities[id])
/** 흐름마다 [선, 점의 수, 돌아오는 점의 수] */
const dots = (s: Scene) => s.flows.map((f) => [f.route[0], f.count, f.failAt?.length ?? 0])

describe('한도·재시도·관측 — 숫자와 장면', () => {
  it('만드는 사람 길, 10단계, 목표는 2 · 4 · 5 · 7 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'problem', 'technique', 'insight', 'solution', 'tradeoff', 'problem', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('limits-retries-observability')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 4, 5, 7, 9])
    expect(LESSON_34.NEXT_READY?.id).toBe('what-not-to-share')
  })

  it('지표 칩(설계 4절). 시간은 뜻을 푸는 5단계부터 나오고, 질문 하나를 보는 9단계는 비운다', () => {
    const backup = ['300번', '0번', '100%', '1.2초']
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      ['300번', '0번', '50%', null],
      ['300번', '0번', '50%', null],
      ['1,200번', '900번', '50%', null],
      ['1,482번', '1,387번', '84%', null],
      ['1,482번', '1,387번', '84%', '78초'],
      backup,
      ['2,501번', '828번', '70%', '7.7초'],
      backup,
      [null, null, null, null],
      backup,
    ])
    const bad = lesson.steps.flatMap((s, i) => Object.entries(s.metrics).filter(([, v]) => v?.tone === 'bad').map(([id]) => `${i + 1} ${id}`))
    expect(bad).toEqual(['1 rate', '2 rate', '3 rejected', '3 rate', '5 late', '7 rate'])
  })

  it('대신할 모델은 6단계부터 서고, 한도 배지는 2단계부터 붙는다', () => {
    expect(lesson.steps.map((_, i) => inStage(i + 1).join(' '))).toEqual([...Array(5).fill('phone bot main'), ...Array(5).fill('phone bot main backup')])
    expect(lesson.steps.map((s) => s.scene.entities.main.badges?.length ?? 0)).toEqual([0, ...Array(9).fill(1)])
    expect(step(6).scene.entities.backup.badges).toEqual(step(6).scene.entities.main.badges)
  })

  it('점 하나는 요청 30개: 둘에 하나가 돌아오고, 3단계는 세 번 더 모두 돌아온다', () => {
    expect(DOT).toBe(30)
    expect(dots(step(1).scene)).toEqual([['main', 20, 10]])
    expect(dots(step(3).scene)).toEqual([['main', 20, 10], ...Array(3).fill(['main', 10, 10])])
    // 끝까지 못 받은 95개는 점 셋
    expect(dots(step(4).scene)).toEqual([['main', 20, 10], ['main', 10, 6], ['main', 6, 3]])
    expect(dots(step(6).scene)).toEqual([['main', 20, 10], ['backup', 10, 0]])
    expect(RATES.map((_, i) => dots(rateView(i).scene))).toEqual([
      [['main', 10, 0]],
      [['main', 20, 10], ['backup', 10, 0]],
      [['main', 30, 20], ['backup', 20, 10]],
      [['main', 40, 30], ['backup', 30, 20]],
    ])
  })

  it('다시 가는 점의 수는 앞에서 돌아온 점의 수와 같다', () => {
    for (const n of [3, 4, 5, 6, 7, 8, 10]) {
      const d = dots(step(n).scene)
      d.slice(1).forEach(([, count], i) => expect(count, `step ${n}`).toBe(d[i][2]))
    }
  })

  it('7단계 만져 보기: 처음 값은 단계의 그림과 같고, 두 한도를 합친 10개를 넘으면 답을 받는 몫이 내려간다', () => {
    expect(chipOf(rateView(2).metrics)).toEqual(chipOf(step(7).metrics))
    expect(RATES.map((_, i) => chipOf(rateView(i).metrics)[2])).toEqual(['100%', '100%', '70%', '54%'])
    for (const [i] of RATES.entries()) {
      const [all, ok, no] = (rateView(i).scene.entities.rate as PanelEntity).lines.map((l) => Number((l.value as { en: string }).en.replace(/,/g, '')))
      expect(ok + no).toBe(all)
    }
  })

  it('4단계 막대는 기다리는 시간에 비례하고, 두 배씩 는다', () => {
    const items = card<BarsEntity>(4, 'waits').items
    expect(items.map((x) => x.p * WAITS.at(-1)!)).toEqual(WAITS)
    WAITS.slice(1).forEach((w, i) => expect(w).toBe(WAITS[i] * 2))
  })

  it('8단계 문의의 밑줄은 글 안에 있고, 9단계 시간 줄은 빠진 글자가 없다', () => {
    const doc = card<BubbleEntity>(8, 'complaint')
    for (const lang of LANGS) for (const m of doc.marks!) expect((doc.text as Record<string, string>)[lang]).toContain((m.text as Record<string, string>)[lang])
    expect(card<TimelineEntity>(9, 'trace').rows.map((r) => r.bars.length)).toEqual([2, 2, 1])
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
      for (const lang of LANGS) {
        const { body } = layoutScene({ scene: step(9).scene, lang, width, height, fit }).cards.trace
        expect(body.kind === 'timeline' && body.dropped, `${width} ${lang}`).toEqual([])
      }
    }
  })

  it('넓은 무대에서 챗봇 → 대신할 모델은 상자 뒤로 꺾이지 않는 곧은 선이다', () => {
    for (const [width, height] of SIZES.filter(([w]) => w >= 600)) {
      const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
      expect(layoutScene({ scene: step(6).scene, lang: 'ko', width, height, fit }).links.backup.floor, `${width}`).toHaveLength(2)
    }
  })
})

describe('한도·재시도·관측 — 글', () => {
  it('숫자가 견본이라고 1단계에서 말한다', () => {
    expect(bodyOf(1)).toContain('견본')
    expect(bodyOf(1, 'en')).toContain('examples')
  })

  it('한도 · 재시도 · 관측은 뜻을 말하는 단계(2 · 3 · 9)부터 쓴다', () => {
    const terms: [number, RegExp, RegExp][] = [
      [2, /한도/, /\blimits?\b/i],
      [3, /재시도/, /\bretr(y|ies|ying)\b/i],
      [9, /관측/, /observability/i],
    ]
    for (const [from, ko, en] of terms) {
      for (let n = 1; n < from; n += 1) {
        expect(bodyOf(n), `step ${n}`).not.toMatch(ko)
        expect(bodyOf(n, 'en'), `step ${n}`).not.toMatch(en)
      }
      for (const lang of LANGS) expect(step(from).body.map((b) => b[lang]).join(' ')).toMatch(/<span class="term">/)
      expect(bodyOf(from)).toMatch(ko)
      expect(bodyOf(from, 'en')).toMatch(en)
    }
  })

  it('본문에는 p95 · 백오프 · 지터 · 트레이스 · 429 같은 말을 쓰지 않는다(만드는 사람에게 상자에만)', () => {
    for (const lang of LANGS) for (const t of proseText(lang)) expect(t).not.toMatch(/\b(p95|p50|API|HTTP|429|backoff|jitter|trace|span)\b|백오프|지터|트레이스|스팬|트래픽|피크/)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })
})
