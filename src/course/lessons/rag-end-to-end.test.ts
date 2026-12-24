// RAG 전체 흐름(검색과 지식 모듈의 네 번째 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/22-rag-end-to-end.md, 글 규칙은 docs/writing.md 7.24절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 대조, 조사, 돈)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { TimelineLayout } from '../../engine/timeline'
import type { BubbleEntity, PanelEntity, StripEntity, Text, TimelineEntity } from '../../engine/types'
import { LANGS, SIZES, stepScenes } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { WHY_NAME } from '../lib/checking'
import { RAG_ANSWER, ragRun } from '../lib/rag'
import { lessonMeta } from '../modules'
import { LESSON_22, ragEndToEnd, setupView, stripSum, TIMELINE_TITLE, WINDOW_TITLE } from './rag-end-to-end'

const lesson = ragEndToEnd
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 화면에 보이는 글 전부(개발자 노트, 표, 달라진 점 포함) */
const screenText = (lang: 'ko' | 'en') =>
  ([lesson.title, lesson.summary, ...lesson.goals!.map((g) => g.text), ...lesson.metrics.map((m) => m.label)] as (Text | undefined)[])
    .concat(
      lesson.steps.flatMap((s): (Text | undefined)[] => [
        s.short,
        s.title,
        ...s.body,
        ...(s.callout ? [s.callout.text] : []),
        ...(s.forBuilders ? [s.forBuilders] : []),
        ...(s.table ? [s.table.caption, ...s.table.head, ...s.table.rows.flat()] : []),
        ...(s.changes ?? []),
      ]),
    )
    .filter((t): t is Text => !!t)
    .map((t) => plain(t[lang]))
/** 본문과 콜아웃(개발자 노트, 달라진 점, 표는 빼고) */
const proseText = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t[lang]))
const IDS = ['fetched', 'total', 'recall', 'used']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined || v === null ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const has = (n: number, id: string) => id in step(n).scene.entities
const timelineOf = (n: number) => step(n).scene.entities.timeline as TimelineEntity | undefined
const stripOf = (n: number) => step(n).scene.entities.window as StripEntity | undefined
const { RUN, SAVED, NEXT_READY } = LESSON_22
const F = RUN.full
const N = RUN.noRerank
const M = RUN.more

describe('RAG 전체 흐름: 숫자와 장면', () => {
  it('단계 라벨과 목표: 개발자 과정, 10단계, 목표는 2 · 5 · 6 · 8 · 9단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'technique', 'setup', 'technique', 'technique', 'insight', 'tradeoff', 'problem', 'insight', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('rag-end-to-end')!.ready).toBe(true)
    expect(lessonMeta('rag-end-to-end')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals!.map((g) => g.step)).toEqual([2, 5, 6, 8, 9])
  })

  it('LESSON_22의 수는 lib에서 온다(2,250 · 1,550 · 1,550, 줄어든 700 = 검색 100 + 쓰기 600)', () => {
    for (const id of ['full', 'noRerank', 'more'] as const) expect(RUN[id]).toEqual(ragRun(id))
    expect([F.total, N.total, M.total]).toEqual([2250, 1550, 1550])
    expect(SAVED).toEqual({ total: 700, search: 100, write: 600 })
  })

  it('지표 칩: 1~6단계는 켬 · 3개 그대로 색 없이, 7 · 8단계는 켬 · 3개와 비교한 색, 10단계는 모두 —', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(chipsOf(step(n).metrics)).toEqual(['380토큰', '2,250밀리초', '100%', '2 / 2'])
      expect(tonesOf(step(n).metrics)).toBe(',,,')
    }
    expect(chipsOf(step(7).metrics)).toEqual(['430토큰', '1,550밀리초', '50%', '1 / 2'])
    expect(tonesOf(step(7).metrics)).toBe('bad,good,bad,bad')
    expect(chipsOf(step(8).metrics)).toEqual(['840토큰', '1,550밀리초', '100%', '1 / 2'])
    expect(tonesOf(step(8).metrics)).toBe('bad,good,,bad')
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null, null])
  })

  it('9단계 조작 값 셋: 칩 · 타임라인 · 답 · 알림이 그 경우를 따르고, 처음 값은 켬 · 3개', () => {
    const control = step(9).control!
    expect(control.type).toBe('choice')
    expect(control.initial).toBe('full')
    expect(chipsOf(step(9).metrics)).toEqual(chipsOf(setupView('full').metrics))
    for (const [id, r] of [['full', F], ['noRerank', N], ['more', M]] as const) {
      const v = setupView(id)
      const tl = v.scene.entities.timeline as TimelineEntity
      expect(tl.rows.at(-1)!.bars[0].to).toBe(r.total)
      expect((v.scene.entities.answer as BubbleEntity).text).toEqual(RAG_ANSWER[r.answer].text)
      expect(v.announce.ko).toContain(`전체 ${r.total.toLocaleString('en-US')}밀리초`)
      expect(v.announce.en).toContain(`Total ${r.total.toLocaleString('en-US')} ms`)
      // 흐름 id에 값을 넣어 값을 바꾸면 처음부터 흐른다
      for (const f of v.scene.flows) expect(f.id.endsWith(`-${id}`)).toBe(true)
    }
    expect(tonesOf(setupView('full').metrics)).toBe(',,,')
  })

  it('물체가 나오는 단계: 띠는 1 · 4 ~ 9단계, 타임라인은 2 ~ 9단계, 답은 1 · 5 ~ 9단계, 문서 카드는 2단계, 요약표는 10단계', () => {
    const steps = (id: string) => lesson.steps.map((_, i) => i + 1).filter((n) => has(n, id))
    expect(steps('window')).toEqual([1, 4, 5, 6, 7, 8, 9])
    expect(steps('timeline')).toEqual([2, 3, 4, 5, 6, 7, 8, 9])
    expect(steps('answer')).toEqual([1, 5, 6, 7, 8, 9])
    expect(steps('asked')).toEqual([2])
    expect(steps('panel')).toEqual([10])
    // 타임라인과 띠가 함께 있으면 넓은 배치 600, 654에 자리가 없어서 휴대폰은 두 배치 모두 두지 않는다
    for (const s of lesson.steps) expect('phone' in s.scene.entities).toBe(false)
    for (const n of lesson.steps.map((_, i) => i + 1)) {
      expect(has(n, 'search')).toBe(true)
      expect(has(n, 'rewrite')).toBe(true)
    }
  })

  it('좁은 배치의 다듬기 카드는 띠가 없는 단계(2 · 3 · 10)에만 있다', () => {
    lesson.steps.forEach((s, i) => {
      const only = (s.scene.entities.rewrite as { only?: string }).only
      expect(only, `${i + 1}단계`).toBe(s.scene.entities.window ? 'wide' : undefined)
    })
  })

  it('좁은 배치의 큰 카드는 한 단계에 하나(타임라인 · 답 · 요약표)', () => {
    for (const [i, s] of lesson.steps.entries()) {
      const tall = ['timeline', 'answer', 'panel'].filter((id) => {
        const e = s.scene.entities[id] as { only?: string } | undefined
        return e && e.only !== 'wide'
      })
      expect(tall.length, `${i + 1}단계 ${tall}`).toBeLessThanOrEqual(1)
    }
  })

  it('타임라인: 줄 이름 넷은 2단계부터 늘, 막대는 단계마다 하나씩 늘고, 앞 막대가 끝난 자리에서 시작한다', () => {
    expect(TIMELINE_TITLE.ko).toBe('질문 하나의 시간 · 밀리초')
    const bars = [2, 3, 4, 5, 6, 7, 8].map((n) => timelineOf(n)!.rows.filter((r) => r.bars.length).length)
    expect(bars).toEqual([1, 2, 3, 4, 4, 4, 4])
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
      const tl = timelineOf(n)!
      expect(tl.rows.map((r) => r.label.ko)).toEqual(['다듬기', '검색', '읽기', '쓰기'])
      let at = 0
      for (const r of tl.rows.filter((x) => x.bars.length)) {
        expect(r.bars[0].from).toBe(at)
        at = r.bars[0].to
        // 막대 글자는 그 막대의 길이
        expect(r.bars[0].label!.ko).toBe((r.bars[0].to - r.bars[0].from).toLocaleString('en-US'))
      }
    }
    expect(timelineOf(6)!.rows[3].mark).toEqual({ at: F.firstToken, text: { ko: '첫 글자', en: 'First token' } })
    expect([2, 3, 4, 5, 7, 8, 9].every((n) => timelineOf(n)!.rows.every((r) => !r.mark))).toBe(true)
    expect(timelineOf(7)!.rows.map((r) => r.bars[0]?.to)).toEqual([300, 550, 950, 1550])
  })

  it('띠 제목의 수 = 구간의 합 = lib(4단계 424 · 5단계 484 · 7단계 504 · 8단계 914)', () => {
    for (const [n, total] of [[4, F.readTokens], [5, F.stripTotal], [7, N.stripTotal], [8, M.stripTotal]] as const) {
      const s = stripOf(n)!
      expect(stripSum(s)).toBe(total)
      expect(s.title).toEqual(WINDOW_TITLE(total))
    }
    expect([F.readTokens, F.stripTotal, N.stripTotal, M.stripTotal]).toEqual([424, 484, 504, 914])
  })

  it('8단계만 띠의 패딩 슬립온 구간에 표시가 있다', () => {
    const marked = (n: number) => stripOf(n)?.segments.filter((g) => g.mark).map((g) => g.id) ?? []
    expect(marked(8)).toEqual(['c-D'])
    for (const n of [1, 4, 5, 6, 7, 9]) expect(marked(n)).toEqual([])
  })

  it('8단계 표: 띠에 놓인 순서대로 청크 6개, 필요한 청크 둘 가운데 출처 표시는 스노 부츠에만', () => {
    const t = step(8).table!
    expect(t.rows.map((r) => r[0].ko)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(t.rows.map((r) => r[2].ko)).toEqual(['—', '—', '예', '—', '예', '—'])
    expect(t.rows.map((r) => r[3].ko)).toEqual(['—', '—', '예', '—', '—', '—'])
    expect(t.captionHidden).toBeUndefined()
  })

  it('9단계 표: 틀린 이유 다섯은 열네 번째 레슨의 이름 그대로', () => {
    const t = step(9).table!
    expect(t.rows.map((r) => r[0])).toEqual(LESSON_22.WHY_ORDER.map((w) => WHY_NAME[w]))
    expect(t.head.map((h) => h.ko)).toEqual(['틀린 이유', '먼저 볼 곳', '알려 주는 것'])
  })

  it('10단계 요약표의 값은 lib에서 온다', () => {
    const p = step(10).scene.entities.panel as PanelEntity
    expect(p.lines.map((l) => l.value.ko)).toEqual(['300밀리초, 질문 하나로', '350밀리초, 청크 3개', '400밀리초, 424토큰', '1,200밀리초, 출처 표시 2개', '2,250밀리초'])
    expect(p.title!.ko).toBe('RAG 전체 흐름')
  })

  it('다음 레슨: 검색과 지식 모듈이 여기서 끝나므로 도구와 에이전트 모듈의 "도구 쓰기"', () => {
    expect(NEXT_READY.id).toBe('tool-use')
    expect(step(10).callout!.text.ko).toBe(`검색과 지식 모듈은 여기까지예요. 다음 레슨은 도구와 에이전트 모듈의 "${NEXT_READY.title.ko}"예요.`)
    expect(step(10).callout!.text.en).toContain(`"${NEXT_READY.title.en}"`)
  })

  it('배치: 타임라인의 막대 글자 · 표시는 모든 단계 · 조작 값 × 10 크기 × 두 언어에서 빠지지 않는다', () => {
    const scenes = lessonScenes(lesson)
    const dropped: string[] = []
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes, width, height })
      lesson.steps.forEach((s, i) => {
        for (const { label, scene } of stepScenes(s)) {
          for (const lang of LANGS) {
            const l = layoutScene({ scene, lang, width, height, fit })
            for (const c of Object.values(l.cards)) {
              const body = c.body as TimelineLayout
              if (body.kind === 'timeline' && body.dropped.length) dropped.push(`${width} ${lang} ${i + 1}단계 ${label}: ${body.dropped}`)
            }
          }
        }
      })
    }
    expect(dropped).toEqual([])
  }, 60_000)
})

describe('RAG 전체 흐름: 글', () => {
  it('1단계에서 검색 증강 생성(RAG)을 한 번 풀어 쓴다', () => {
    expect(bodyOf(1)).toContain('검색 증강 생성(RAG)')
    expect(bodyOf(1, 'en')).toContain('retrieval-augmented generation (RAG)')
    expect(screenText('ko').filter((t) => t.includes('검색 증강 생성'))).toHaveLength(1)
  })

  it('본문의 수는 lib에서 온다', () => {
    expect(bodyOf(1)).toContain('2,250밀리초')
    expect(bodyOf(2)).toContain('300밀리초')
    expect(bodyOf(3)).toContain('350밀리초')
    expect(bodyOf(4)).toContain('424토큰')
    expect(bodyOf(4)).toContain('1,050밀리초')
    expect(bodyOf(5)).toContain('1,200밀리초')
    expect(bodyOf(5)).toContain('2개 가운데 2개')
    expect(bodyOf(6)).toContain('시작되는 1,050밀리초')
    expect(bodyOf(7)).toContain('700밀리초')
    expect(bodyOf(7)).toContain('600밀리초')
    expect(bodyOf(7)).toContain('2개 가운데 1개')
    expect(bodyOf(8)).toContain('2개 가운데 1개')
    expect(bodyOf(8)).toContain('914토큰')
    // 8단계에서는 토큰이 늘었다고 말한다(가져온 양 430 → 840, 읽는 글 474 → 884)
    expect(bodyOf(8)).toContain('430토큰에서 840토큰으로')
    expect(bodyOf(8)).toContain('474토큰에서 884토큰으로')
    expect(bodyOf(8, 'en')).toContain('from 430 to 840')
    expect(bodyOf(8, 'en')).toContain('from 474 to 884')
  })

  it('6단계: 첫 글자가 언제 뜨는지를 스트리밍할 때와 하지 않을 때로 나눠 말한다', () => {
    expect(bodyOf(6)).toContain('스트리밍으로 보내면')
    expect(bodyOf(6)).toContain('스트리밍하지 않으면')
  })

  it('8단계의 이유는 이 예시에 한정해서 말하고 "가운데 자리"를 쓰지 않는다', () => {
    expect(bodyOf(8)).toContain('이 예시에서는')
    expect(bodyOf(8)).not.toContain('가운데 자리')
    expect(bodyOf(8, 'en')).not.toMatch(/middle/)
  })

  it('9단계 본문: 재현율은 평가 세트의 질문으로만 잴 수 있다는 것과 8단계의 해결책(재순위 켬 + 3개)을 말한다', () => {
    expect(bodyOf(9)).toContain('평가 세트의 질문')
    expect(bodyOf(9)).toContain('재순위 모델을 켜고 3개를 가져오면')
  })

  it('옛 제목의 "한 바퀴"는 화면 어디에도 없다', () => {
    expect(screenText('ko').filter((t) => t.includes('한 바퀴'))).toEqual([])
  })

  it('영어 칸에서 RAG의 구성 요소를 "step"이라 부르지 않는다("step"은 레슨의 단계에만)', () => {
    for (const t of screenText('en')) expect(t).not.toMatch(/\b(rewrite|rewriting|search|searching|read|reading|write|writing|retrieval|fetch|fetching) steps?\b|\bsteps? (of|in) the pipeline\b/i)
  })

  it('쓰지 않는 말: 생성 · 처리 · 지연 · 레이턴시 · 리트리버 · 쿼리 · 타임라인 · 재작성(본문과 콜아웃)', () => {
    const prose = proseText('ko').map((t) => t.replace('검색 증강 생성(RAG)', ''))
    for (const t of prose) expect(t).not.toMatch(/생성|처리|지연|레이턴시|리트리버|쿼리|병목|응답 시간|시간 줄|근거 표시|재작성/)
  })

  it('본문에는 k를 쓰지 않고 "가져올 개수"라고 쓴다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/(?<![A-Za-z])k(?![A-Za-z])/)
  })

  it('의인화하지 않는다: 모델 · 작은 모델 · 챗봇에 판단 · 생각 · 이해 · 무시 · 잊다를 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/판단|생각해|이해해|무시|잊/)
    for (const t of proseText('en')) expect(t).not.toMatch(/\b(ignores?|forgets?|thinks?|understands?)\b/i)
  })
})
