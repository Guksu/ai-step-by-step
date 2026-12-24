// 코딩 에이전트 설계(시스템 설계 모듈의 마지막)의 글 규칙과 숫자. 설계는 docs/lessons/40-coding-agent.md, 글 규칙은 docs/writing.md 7.42절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, BoardEntity, PanelEntity, Scene, ZoneEntity } from '../../engine/types'
import { afterIds } from '../../engine/packets'
import { LANGS } from '../../test/lessonHelpers'
import { ACCESS, accessOf, STORY_FAILS, TASKS, TRY_LIMIT } from '../lib/coding'
import { lessonMeta, nextReadyLessonMeta } from '../modules'
import type { Metrics } from '../types'
import { accessView, codingAgent as lesson, LESSON_40 } from './coding-agent'

const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문, 콜아웃, 제목, 목표(개발자 노트 상자와 달라진 점은 빼고) */
const proseText = (lang: 'ko' | 'en') =>
  [...lesson.steps.flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]), ...lesson.goals.map((g) => g.text)].map((t) => plain(t[lang]))
const chipOf = (m: Metrics) =>
  ['rate', 'tokens', 'people'].map((id) => {
    const v = m[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const flowsOn = (s: Scene, route: string) => s.flows.filter((f) => f.route[0] === route)
const statuses = (s: Scene, id: string) => (s.entities[id] as PanelEntity).lines.map((l) => l.status)

describe('코딩 에이전트 설계: 숫자와 장면', () => {
  it('개발자 과정의 마지막 레슨, 10단계, 목표는 2·3·5·7·8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'technique', 'problem', 'solution', 'problem', 'solution', 'tradeoff', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('coding-agent')).toMatchObject({ ready: true, steps: lesson.steps.length })
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 3, 5, 7, 8])
    expect(nextReadyLessonMeta({ id: 'coding-agent', track: 'builder' })).toBeNull()
  })

  it('지표 칩(설계 4절): 사람 개입은 3단계부터, 성공률과 토큰은 재기 시작한 4단계부터', () => {
    expect(lesson.steps.map((s) => chipOf(s.metrics))).toEqual([
      [null, null, null],
      [null, null, null],
      [null, null, '1번'],
      ['95%', '95,000', '1번'],
      ['95%', '32,600', '1번'],
      ['65%', '32,600', '1번'],
      ['85%', '39,700', '1번'],
      ['85%', '39,700', '1번'],
      ['85%', '39,700', '1번'],
      ['85%', '39,700', '1번'],
    ])
    expect(lesson.steps.flatMap((s, i) => (Object.values(s.metrics).some((m) => m?.tone === 'bad') ? [i + 1] : []))).toEqual([4, 6])
  })

  it('모델과 테스트는 1단계에 점선이고, 영역은 3단계에만 서서 코드 복사본과 테스트를 담는다', () => {
    const e = step(1).scene.entities
    expect(['model', 'tests', 'code', 'dev'].map((id) => !!e[id].ghost)).toEqual([true, true, false, false])
    lesson.steps.forEach((s, i) => expect(!!s.scene.entities.zone, `${i + 1}`).toBe(i === 2))
    expect((step(3).scene.entities.zone as ZoneEntity).inside).toEqual(['code', 'tests'])
  })

  it('루프는 시도마다 점 하나: 실패한 시도는 빨간 점으로, 마지막은 통과로 돌아온다', () => {
    const tries = flowsOn(step(2).scene, 'edit')
    expect(tries.map((f) => f.failAt?.length ?? 0)).toEqual(STORY_FAILS.map((n) => (n ? 1 : 0)))
    for (const f of tries) expect(f).toMatchObject({ route: ['edit', 'test'], bounce: true })
    expect(statuses(step(2).scene, 'tries')).toEqual(['made-up', 'made-up', 'grounded'])
  })

  it('막대: 두 단계가 같은 눈금을 쓰고, 4단계 읽기의 합이 본문과 같다', () => {
    const texts = (n: number) => (step(n).scene.entities.reads as BarsEntity).items.map((it) => it.text!.ko)
    expect(texts(4)).toEqual(['20,000', '23,000', '26,000', '29,000'])
    expect(texts(5)).toEqual(['2,000', '5,000', '8,000', '8,600', '9,200'])
    expect(bodyOf(4)).toContain('98,000토큰')
    for (const n of [4, 5]) for (const it of (step(n).scene.entities.reads as BarsEntity).items) expect(it.p * 30_000).toBeCloseTo(Number(it.text!.ko.replace(',', '')))
  })

  it('판과 점: 숨겨 둔 테스트에서 돌아오는 빨간 점의 수가 판의 실패와 같다', () => {
    for (const [n, r] of [[6, LESSON_40.CLEARED], [7, LESSON_40.LOCKED]] as const) {
      const cells = (step(n).scene.entities.board as BoardEntity).cells
      const [grade] = flowsOn(step(n).scene, 'grade')
      expect(cells).toHaveLength(TASKS.length)
      expect(grade.count).toBe(TASKS.length)
      expect(grade.failAt).toEqual(cells.flatMap((c, i) => (c.result === 'made-up' ? [i] : [])))
      expect(cells.filter((c) => c.result === 'grounded')).toHaveLength(r.solved)
    }
    const changed = (n: number) => (step(n).scene.entities.board as BoardEntity).cells.filter((c) => c.was !== c.result).length
    expect([changed(6), changed(7)]).toEqual([LESSON_40.FLIPPED, LESSON_40.RECOVERED])
    expect([LESSON_40.FLIPPED, LESSON_40.NARROW, LESSON_40.RECOVERED]).toEqual([6, 1, 4])
  })

  it('직접 해 보기: 처음 값은 단계의 그림과 같고, 사람에게 가는 점의 수가 그 과제의 개입 수다', () => {
    const c = step(8).control as { initial: string; options: { value: string }[] }
    expect(c.options.map((o) => o.value)).toEqual([...ACCESS])
    expect(accessView(c.initial).scene).toEqual(step(8).scene)
    for (const access of ACCESS) {
      const { scene, metrics } = accessView(access)
      const a = accessOf({ access })
      expect(flowsOn(scene, 'review').reduce((n, f) => n + (f.count ?? 0), 0), access).toBe(a.story)
      expect(chipOf(metrics)[2]).toBe(`${a.people}번`)
    }
    // 바로 반영에만 사람을 거치지 않는 선이 있고, 잘못된 수정에 빨간 세모가 붙는다
    expect(ACCESS.map((a) => !!accessView(a).scene.links.ship)).toEqual([false, false, false, true])
    expect(ACCESS.map((a) => statuses(accessView(a).scene, 'access'))).toEqual([
      // 확인 없이 나간 수정이 없으면 잘못된 수정도 세지 않는다("—", 체크 없음)
      ['made-up', undefined, undefined],
      ['made-up', undefined, undefined],
      ['grounded', undefined, undefined],
      ['grounded', undefined, 'made-up'],
    ])
  })

  it('반영은 맨 나중이다: 고친 코드가 고객에게 가는 점은 확인과 루프가 모두 끝난 뒤에 나간다', () => {
    const scenes = [...[3, 4, 5, 10].map((n) => step(n).scene), ...ACCESS.map((a) => accessView(a).scene)]
    for (const { flows } of scenes) {
      const last = flows.filter((f) => ['merge', 'ship'].includes(f.route[0]))
      expect(last).toHaveLength(1)
      const waited = new Set<string>()
      const walk = (id: string) => afterIds(flows.find((f) => f.id === id)!).forEach((x) => (waited.add(x), walk(x)))
      walk(last[0].id)
      expect([...waited].sort()).toEqual(flows.filter((f) => f !== last[0]).map((f) => f.id).sort())
    }
    // 고칠 때마다 확인: 한 번 고칠 때마다 그 앞에 확인이 하나 있다
    const ask = accessView('ask').scene
    expect(ask.flows.map((f) => f.route[0])).toEqual([...STORY_FAILS.flatMap(() => ['review', 'edit']), 'review', 'merge'])
  })

  it('9단계의 요구 사항과 현재 값은 셋 모두 체크다', () => {
    expect(statuses(step(9).scene, 'settle')).toEqual(['grounded', 'grounded', 'grounded'])
  })
})

describe('코딩 에이전트 설계: 글', () => {
  it('요구 사항 세 가지와 예시라는 말이 1단계에 있고, 한도가 2단계에 있다', () => {
    for (const w of ['80% 이상', '40,000개까지', '1번까지', '예시']) expect(bodyOf(1)).toContain(w)
    expect(bodyOf(1, 'en')).toContain('examples')
    expect(bodyOf(2)).toContain(`${TRY_LIMIT}번을 고쳐도`)
  })

  it('샌드박스와 변경 사항은 3단계에서 뜻을 풀고 그 전에는 쓰지 않는다', () => {
    for (const n of [1, 2]) {
      expect(bodyOf(n)).not.toMatch(/샌드박스|변경 사항/)
      expect(bodyOf(n, 'en')).not.toMatch(/sandbox|set of changes/i)
    }
    for (const lang of LANGS) expect(step(3).body.map((b) => b[lang]).join(' ').match(/<span class="term">/g)).toHaveLength(2)
  })

  it('앞 레슨은 제목으로 부르고, 순서나 번호로 부르지 않는다', () => {
    for (const [n, id] of [[1, 'requirements-to-design'], [6, 'support-bot'], [9, 'requirements-to-design'], [2, 'what-is-an-agent'], [3, 'prompt-injection'], [4, 'building-evals'], [5, 'memory-compaction'], [7, 'guardrails-permissions'], [9, 'regressions']] as const) {
      for (const lang of LANGS) expect(bodyOf(n, lang), `${n}`).toContain(lessonMeta(id)!.title[lang])
    }
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강|번째 레슨/)
    for (const t of proseText('en')) expect(t).not.toMatch(/lesson \d+/i)
  })

  it('성공률이라고 쓰고(통과율, 정확도를 섞지 않는다), 개발자 용어는 개발자 노트에만 둔다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/통과율|정확도|컨테이너|브랜치|풀 리퀘스트|보상 해킹|커밋/)
    for (const t of proseText('en')) expect(t).not.toMatch(/pass rate|accuracy|container|branch|pull request|reward hacking|commit/i)
  })

  it('검토에서 바로잡은 사실: 고치기 전의 코드, 옛 테스트 결과, 남은 실패, 평균과 한 과제, 되돌릴 수 없는 것', () => {
    expect(bodyOf(2)).toContain('신고된 경우를 확인하는 테스트')
    expect(bodyOf(4)).toContain('고치기 전의 코드를 복사')
    expect(bodyOf(5)).not.toContain('언제든 나와요')
    expect(TASKS.length - LESSON_40.LOCKED.solved).toBe(LESSON_40.LOCKED.stopped + LESSON_40.NARROW)
    for (const w of ['실패는 3개', '숨겨 둔 테스트로 찾아낼 수 있어요']) expect(bodyOf(7)).toContain(w)
    for (const w of ['과제 20개의 평균', '과제 20개 가운데 18개', '틀린 답은 되돌릴 수 없어요', '같다고 가정했어요']) expect(bodyOf(8)).toContain(w)
  })

  it('이름: 환불 기간 / return window, 에이전트를 바꿀 때마다(고칠 때마다는 권한 이름에만)', () => {
    const all = JSON.stringify(lesson)
    expect(all).not.toMatch(/환불 기한|deadline|\d tries/)
    for (const n of [9, 10]) {
      expect(`${step(n).title.ko} ${bodyOf(n)}`).not.toContain('고칠 때마다')
      expect(bodyOf(n)).toContain('에이전트를 바꿀 때마다')
      expect(bodyOf(n, 'en')).toContain('whenever the agent changes')
    }
  })

  it('마지막 콜아웃에서 과정을 마무리하고 해 볼 일을 말한다', () => {
    expect(step(10).callout!.kind).toBe('tip')
    expect(step(10).callout!.text.ko).toContain('이 강의의 마지막 레슨')
    expect(step(10).callout!.text.en).toContain('last lesson')
  })
})
