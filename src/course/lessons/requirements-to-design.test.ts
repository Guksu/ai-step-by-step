// 요구 사항에서 설계로(09)의 글 규칙과 숫자. 설계는 docs/lessons/37-requirements-to-design.md, 글 규칙은 docs/writing.md 7.39절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { polygonHitsBox } from '../../engine/iso'
import { fitScenes, layoutScene, pointAlong } from '../../engine/layout'
import type { BubbleEntity, PanelEntity, Scene, TimelineEntity } from '../../engine/types'
import { LANGS, SIZES } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { designOf, NEED, QUESTIONS, VOLUMES } from '../lib/requirements'
import { lessonMeta } from '../modules'
import type { Metrics } from '../types'
import { LESSON_37, requirementsToDesign as lesson, volumeView } from './requirements-to-design'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트 상자와 달라진 점은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const ko = (t: unknown) => (typeof t === 'string' ? t : (t as { ko: string }).ko)
const chipOf = (m: Metrics) => ['questions', 'cost', 'first', 'rate'].map((id) => (m[id] ? ko(m[id]!.value) : null))
const badOf = (m: Metrics) => Object.entries(m).flatMap(([id, v]) => (v?.tone === 'bad' ? [id] : []))
const flowCount = (s: Scene, route: string) => s.flows.filter((f) => f.route[0] === route).reduce((a, f) => a + (f.count ?? 0), 0)
const PARTS = ['search', 'router', 'small', 'big'] as const
const realParts = (s: Scene) => PARTS.filter((id) => !s.entities[id].ghost)

describe('요구 사항에서 설계로: 숫자와 장면', () => {
  it('개발자 과정의 고급, 10단계, 목표는 2·4·5·8·9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'insight', 'solution', 'tradeoff', 'solution', 'technique', 'insight', 'recap'])
    expect([lesson.track, lesson.level]).toEqual(['builder', 'advanced'])
    expect(lessonMeta('requirements-to-design')).toMatchObject({ ready: true, steps: lesson.steps.length, level: lesson.level })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 4, 5, 8, 9])
    expect(LESSON_37.NEXT_READY?.id).toBe('support-bot')
  })

  it('지표 칩(설계 4절): 잰 것부터 하나씩 나타나고, 나쁨 표시는 4·6단계뿐(5단계는 예산을 넘어도 줄어든 값이라 표시하지 않는다)', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, null, null, null],
      ['6,000개', null, null, null],
      ['6,000개', '3,312달러', null, null],
      ['6,000개', '3,312달러', '1.9초', '95%'],
      ['6,000개', '504달러', '1.4초', '90%'],
      ['6,000개', '236달러', '1.6초', '90%'],
      ['6,000개', '236달러', '0.8초', '90%'],
      ['6,000개', '236달러', '0.8초', '90%'],
      ['6,000개', '236달러', '0.8초', '90%'],
      ['6,000개', '236달러', '0.8초', '90%'],
    ])
    expect(lesson.steps.map((s) => badOf(s.metrics))).toEqual([[], [], [], ['cost', 'first'], [], ['first'], [], [], [], []])
  })

  it('구성 요소는 점선 자리로 서 있다가 고른 단계부터 실제가 된다', () => {
    expect(lesson.steps.map((s) => realParts(s.scene))).toEqual([[], [], ['big'], ['big'], ['search', 'big'], ...Array.from({ length: 5 }, () => [...PARTS])])
  })

  it('라우터에 들어온 질문은 큰 모델과 작은 모델로 빠짐없이 갈리고, 글의 점은 아홉에서 하나로 준다', () => {
    for (const n of [6, 7, 8, 9]) {
      const s = step(n).scene
      expect([flowCount(s, 'ask'), flowCount(s, 'sort'), flowCount(s, 'hard') + flowCount(s, 'easy')]).toEqual([10, 10, 10])
      expect(flowCount(s, 'hard')).toBe(LESSON_37.HARD_DOTS)
    }
    expect([flowCount(step(3).scene, 'all'), flowCount(step(5).scene, 'picked')]).toEqual([9, 1])
  })

  it('요구 사항과 현재 값 표: 4단계는 둘을 못 지키고, 8단계는 셋 모두 지킨다', () => {
    const status = (n: number) => (step(n).scene.entities.against as PanelEntity).lines.map((l) => l.status)
    expect(status(4)).toEqual(['made-up', 'made-up', 'grounded'])
    expect(status(8)).toEqual(['grounded', 'grounded', 'grounded'])
  })

  it('6단계 표: 하나만 쓰면 비용이나 통과율을 못 지키고, 나눠 보내면 둘 다 지킨다', () => {
    expect((step(6).scene.entities.models as PanelEntity).lines.map((l) => [ko(l.value), l.status])).toEqual([
      ['504달러 · 90%', 'made-up'],
      ['101달러 · 70%', 'made-up'],
      ['236달러 · 90%', 'grounded'],
    ])
  })

  it('선은 아직 고르지 않은 구성 요소의 점선 자리를 지나지 않는다(무대 크기 10개)', () => {
    const scenes = lessonScenes(lesson)
    const crossed = SIZES.flatMap(([width, height]) => {
      const fit = fitScenes({ scenes, width, height })
      return scenes.flatMap((scene, i) => {
        const l = layoutScene({ scene, lang: 'ko', width, height, fit })
        const ghosts = Object.values(l.things).filter((t) => (scene.entities[t.id] as { ghost?: boolean }).ghost)
        return Object.values(l.links).flatMap((link) =>
          Array.from({ length: 41 }, (_, k) => pointAlong({ link, dist: (link.length * k) / 40 })).flatMap((p) =>
            ghosts.filter((t) => t.outlines.some((o) => polygonHitsBox(o, { x: p.x - 1, y: p.y - 1, w: 2, h: 2 }))).map((t) => `${width} 장면 ${i} ${link.id} × ${t.id}`),
          ),
        )
      })
    })
    expect(crossed).toEqual([])
  })

  it('타임라인: 막대가 이어져 1.6초에 끝나고, 첫 글자 표시는 쓰기가 시작되는 때다', () => {
    const rows = (step(7).scene.entities.timeline as TimelineEntity).rows
    rows.slice(1).forEach((r, i) => expect(r.bars[0].from).toBe(rows[i].bars[0].to))
    const write = rows.at(-1)!
    expect([write.bars[0].from, write.mark!.at, write.bars[0].to]).toEqual([LESSON_37.DONE.first, LESSON_37.DONE.first, LESSON_37.SPLIT.first])
  })

  it('조절 막대: 처음 값은 단계의 그림과 같고, 질문 수마다 놓이는 구성 요소가 다르다', () => {
    const c = step(9).control as { initial: number }
    expect(VOLUMES[c.initial]).toBe(QUESTIONS)
    expect(volumeView(c.initial).scene).toEqual(step(9).scene)
    expect(VOLUMES.map((_, i) => realParts(volumeView(i).scene).length)).toEqual([1, 2, 4, 4])
    expect(VOLUMES.map((_, i) => badOf(volumeView(i).metrics))).toEqual([[], [], [], ['cost']])
    expect(volumeView(3).announce.ko).toContain('모두 지키지 못해요')
  })

  it('9단계 상자: 검색 하나로는 3,500개쯤, 구성 요소 셋으로는 7,600개쯤까지', () => {
    expect([LESSON_37.upTo(LESSON_37.SEARCHED), LESSON_37.upTo(LESSON_37.DONE)]).toEqual([3500, 7600])
  })

  it('1단계 문서의 밑줄은 글 안에 있다', () => {
    const doc = step(1).scene.entities.wish as BubbleEntity
    for (const lang of LANGS) expect(doc.text[lang]).toContain(doc.marks![0].text[lang])
  })
})

describe('요구 사항에서 설계로: 글', () => {
  it('숫자가 예시라고 1단계에서 말하고, 요구 사항의 숫자는 2단계부터 나온다', () => {
    expect(bodyOf(1)).toContain('예시')
    expect(bodyOf(1, 'en')).toContain('examples')
    expect(bodyOf(1)).not.toContain(`${NEED.cost}달러`)
    for (const part of [`${NEED.cost}달러`, `${NEED.first}초`, `${NEED.rate}%`]) expect(bodyOf(2)).toContain(part)
  })

  it('더한 구성 요소는 앞 레슨의 제목으로 한 번씩 가리킨다', () => {
    for (const [n, id] of [[3, 'napkin-math'], [5, 'prompt-cache'], [5, 'vector-search'], [6, 'choosing-models'], [7, 'streaming']] as const)
      for (const lang of LANGS) expect(bodyOf(n, lang), id).toContain(lessonMeta(id)!.title[lang])
  })

  it('지나친 말을 하지 않는다: 라우터의 가정과 아직 넘는 비용을 밝히고, 20,000개는 지금 고른 구성 요소 이야기로만 말한다', () => {
    expect(bodyOf(5)).toContain(`${NEED.cost}달러는 아직 넘어요`)
    expect(bodyOf(6)).toContain('놓치지 않는다고 보면')
    expect(bodyOf(9)).toContain('지금 고른 구성 요소를 그대로 쓰면')
  })

  it('개발자 용어는 개발자 노트에만 두고, 통과율을 정확도라고 부르지 않는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/정확도|지연|예산안|임베딩|컨텍스트 창|p95|스펙|아키텍처|트래픽/)
    for (const t of proseText('en')) expect(t).not.toMatch(/latency|embedding|context window|p95|architecture|traffic/i)
  })

  it('영어 request는 모델에 보내는 요청에만 쓰고 담당자의 부탁에는 쓰지 않는다', () => {
    for (const n of [1, 2, 10]) expect([step(n).title.en, bodyOf(n, 'en')].join(' ')).not.toMatch(/request/i)
  })

  it('다른 레슨은 차례가 아니라 제목으로 부른다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })

  it('구성 요소 없는 설계는 designOf의 기본값이다', () => {
    expect(designOf()).toEqual({ search: false, model: 'big', stream: false })
  })
})
