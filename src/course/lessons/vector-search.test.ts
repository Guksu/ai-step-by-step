// 벡터 검색(검색과 지식 모듈의 두 번째 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/20-vector-search.md, 글 규칙은 docs/writing.md 7.22절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { BarsEntity, BubbleEntity, MapEntity, Text } from '../../engine/types'
import { SIZES, stepScenes } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { CHUNK_DOTS, distanceOf, measuredIds, QUESTIONS, rankOf, searchMs, STORE, VECTOR_EVAL } from '../lib/vectors'
import { lessonMeta, nextReadyLessonMeta } from '../modules'
import { kView, LESSON_20, vectorSearch } from './vector-search'

const LANGS = ['ko', 'en'] as const
const lesson = vectorSearch
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문과 콜아웃(대조와 의인화를 세는 글) */
const prose = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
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
const IDS = ['fetched', 'time', 'recall']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v[lang]
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const mapOf = (n: number) => step(n).scene.entities.map as MapEntity
const listOf = (n: number) => step(n).scene.entities.list as BarsEntity | undefined
const labelled = (m: MapEntity) => m.dots.filter((d) => d.label && d.id !== 'q' && d.id !== 'q2').map((d) => d.id)
const { MS, RECALL, TOKENS, FETCH, PROBES, KS, D_RANK, D_RANK2, TIMES, LATE_S, NEXT_READY, atK } = LESSON_20
const ALL = CHUNK_DOTS.map((d) => d.id)

describe('벡터 검색: 숫자와 장면', () => {
  it('단계 라벨: 1 문제 · 2 준비 · 3 ~ 5 원리 · 6 방법 · 7 해결 · 8 장단점 · 9 문제 · 10 복습', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'insight', 'insight', 'technique', 'solution', 'tradeoff', 'problem', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('vector-search')!.ready).toBe(true)
    expect(lessonMeta('vector-search')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals!.map((g) => g.step)).toEqual([3, 5, 7, 8, 9])
  })

  it('숫자는 lib/vectors.ts에서 센다: 시간 0.4 · 2,000 · 125 · 250밀리초, 재현율 100 · 50 · 100 · 0%, 가져온 양 380 · 430 · 380토큰, 배수 8, 늦어지는 시간 2초', () => {
    expect(MS).toEqual({ now: '0.4', big: '2,000', one: '125', two: '250' })
    expect(RECALL).toEqual({ exact: 1, one: 0.5, two: 1, number: 0 })
    expect(TOKENS).toEqual({ three: 380, one: 430, number: 380 })
    expect(LESSON_20.EXACT3.map((d) => d.id)).toEqual(['A', 'C', 'D'])
    expect(LESSON_20.ONE3.map((d) => d.id)).toEqual(['A', 'C', 'B'])
    expect(LESSON_20.TWO3.map((d) => d.id)).toEqual(['A', 'C', 'D'])
    expect(LESSON_20.NUM3.map((d) => d.id)).toEqual(['N1', 'N2', 'N3'])
    expect(D_RANK2).toBe(5)
    expect(D_RANK).toBe(3)
    expect(D_RANK).toBe(rankOf({ query: QUESTIONS.wide, id: 'D' }))
    // 7단계의 "8분의 1"과 1단계의 "2초"는 lib의 시간에서 나온다
    expect(TIMES).toBe(8)
    expect(TIMES).toBe(Math.round(searchMs({ chunks: STORE.big }) / searchMs({ chunks: STORE.big, probes: PROBES })))
    expect(LATE_S).toBe(searchMs({ chunks: STORE.big }) / 1000)
    expect(LATE_S).toBe(2)
    expect(D_RANK2).toBe(rankOf({ query: QUESTIONS.number, id: 'D' }))
    expect(CHUNK_DOTS).toHaveLength(47)
    expect([FETCH, PROBES]).toEqual([3, 2])
    expect(STORE.big).toBe(STORE.marketProducts * STORE.perProduct)
  })

  it('지표 칩: 가져온 양 · 검색 시간 · 재현율. 2 · 3 · 10단계는 비어 있고, 1 · 5단계 시간 나빠짐, 6단계 시간 좋아짐 · 재현율 나빠짐, 7단계 시간 좋아짐, 9단계 재현율 나빠짐', () => {
    expect(lesson.metrics.map((m) => m.id)).toEqual(IDS)
    expect(lesson.metrics.map((m) => m.label.ko)).toEqual(['가져온 양', '검색 시간', '재현율'])
    expect(lesson.metrics.map((m) => m.label.en)).toEqual(['Tokens fetched', 'Search time', 'Recall'])
    expect(chipsOf(step(1).metrics)).toEqual(['380토큰', '2,000밀리초', null])
    expect(tonesOf(step(1).metrics)).toBe(',bad,')
    expect(chipsOf(step(1).metrics, 'en')).toEqual(['380 tokens', '2,000 ms', null])
    for (const n of [2, 3, 10]) expect(chipsOf(step(n).metrics), `${n}단계`).toEqual([null, null, null])
    expect(chipsOf(step(4).metrics)).toEqual(['380토큰', '0.4밀리초', '100%'])
    expect(tonesOf(step(4).metrics)).toBe(',,')
    expect(chipsOf(step(5).metrics)).toEqual(['380토큰', '2,000밀리초', '100%'])
    expect(tonesOf(step(5).metrics)).toBe(',bad,')
    expect(chipsOf(step(6).metrics)).toEqual(['430토큰', '125밀리초', '50%'])
    expect(tonesOf(step(6).metrics)).toBe(',good,bad')
    expect(chipsOf(step(7).metrics)).toEqual(['380토큰', '250밀리초', '100%'])
    expect(tonesOf(step(7).metrics)).toBe(',good,')
    expect(chipsOf(step(8).metrics)).toEqual(['380토큰', '250밀리초', '100%'])
    expect(tonesOf(step(8).metrics)).toBe(',,')
    expect(chipsOf(step(9).metrics)).toEqual(['380토큰', '250밀리초', '0%'])
    expect(tonesOf(step(9).metrics)).toBe(',,bad')
  })

  it('8단계 직접 해 보기: 1 · 3 · 5 · 10. 3과 비교해 1은 가져온 양 좋아짐 · 재현율 나빠짐, 5 · 10은 가져온 양 나빠짐. 1이면 선이 첫 줄 아래, 10이면 좁은 배치 4줄', () => {
    const s8 = step(8)
    expect(s8.control).toMatchObject({ type: 'choice', id: 'k', initial: '3' })
    expect(KS).toEqual([1, 3, 5, 10])
    const rows = KS.map((k) => {
      const v = kView(String(k))
      const l = v.scene.entities.list as BarsEntity
      const a = v.scene.entities.answer as BubbleEntity
      return { chips: chipsOf(v.metrics), tones: tonesOf(v.metrics), cut: l.cutAfter, n: l.items.length, max: l.maxRows, bad: a.tone === 'bad', announce: v.announce.ko }
    })
    expect(rows.map((r) => r.chips)).toEqual([
      ['140토큰', '250밀리초', '50%'],
      ['380토큰', '250밀리초', '100%'],
      ['670토큰', '250밀리초', '100%'],
      ['1,320토큰', '250밀리초', '100%'],
    ])
    expect(rows.map((r) => r.tones)).toEqual(['good,,bad', ',,', 'bad,,', 'bad,,'])
    expect(rows.map((r) => r.cut)).toEqual([1, 3, undefined, undefined])
    expect(rows.map((r) => r.n)).toEqual([4, 4, 5, 10])
    expect(rows[3].max).toEqual({ wide: 5, tall: 4 })
    expect(rows.map((r) => r.bad)).toEqual([true, false, false, false])
    expect(rows[0].announce).toBe('가져올 개수 1. 가져온 양 140토큰, 재현율 50%. 답에서 패딩 슬립온이 빠졌어요.')
    // 1이면 패딩 슬립온은 선 아래의 놓친 줄
    const l1 = kView('1').scene.entities.list as BarsEntity
    expect(l1.items.find((x) => x.id === 'D')!.mark).toBe('miss')
    // 지도의 청크 이름은 1이나 3이면 가져온 청크에만 달고, 5나 10이면 질문 점을 덮으므로 달지 않는다
    expect(labelled(kView('1').scene.entities.map as MapEntity)).toEqual(['A'])
    expect(labelled(kView('3').scene.entities.map as MapEntity)).toEqual(['A', 'C', 'D'])
    for (const k of ['5', '10']) expect(labelled(kView(k).scene.entities.map as MapEntity), k).toEqual([])
    // 처음 값의 장면이 단계의 장면이다
    expect(s8.scene).toEqual(kView('3').scene)
    // 표는 lib에서 계산한 값과 같다
    expect(s8.table!.rows.map((r) => r[1].ko)).toEqual(KS.map((k) => atK(k).tokens.toLocaleString('en-US')))
  })

  it('지도의 점: 2단계는 47개, 3 ~ 8 · 10단계는 47개 + 질문, 9단계는 47개 + 번호 질문. 흐린 점은 그 단계에서 재지 않은 점만(5단계는 없음)', () => {
    expect(mapOf(2).shown).toEqual(ALL)
    for (const n of [3, 4, 5, 6, 7, 8, 10]) expect(mapOf(n).shown, `${n}단계`).toEqual(['q', ...ALL])
    expect(mapOf(9).shown).toEqual(['q2', ...ALL])
    for (const n of [2, 3, 4, 5, 10]) expect(mapOf(n).faint, `${n}단계`).toBeUndefined()
    const unmeasured = ({ q, probes, focus }: { q: { x: number; y: number }; probes: number; focus?: string }) => {
      const m = measuredIds({ query: q, probes })
      return ALL.filter((id) => !m.includes(id) && id !== focus)
    }
    expect(mapOf(6).faint).toEqual(unmeasured({ q: QUESTIONS.wide, probes: 1, focus: 'D' }))
    expect(mapOf(7).faint).toEqual(unmeasured({ q: QUESTIONS.wide, probes: PROBES }))
    expect(mapOf(8).faint).toEqual(unmeasured({ q: QUESTIONS.wide, probes: PROBES }))
    expect(mapOf(9).faint).toEqual(unmeasured({ q: QUESTIONS.number, probes: PROBES, focus: 'D' }))
    // 보는 점은 재지 않았어도 흐리지 않는다
    for (const n of [6, 9]) expect(mapOf(n).focus).toBe('D')
    expect(mapOf(6).regions!.lit).toHaveLength(1)
    for (const n of [7, 8, 9]) expect(mapOf(n).regions!.lit, `${n}단계`).toHaveLength(PROBES)
    expect(mapOf(9).regions!.lit).toEqual([[1, 2], [1, 3]])
    // 4단계의 지도 이름은 지금 저장소, 5단계부터 200만
    expect(mapOf(2).label.ko).toBe('청크 지도')
    expect(mapOf(4).label).toEqual({ ko: '청크 지도 · 416개', en: 'Chunk map · 416' })
    for (const n of [5, 6, 7, 8, 9, 10]) expect(mapOf(n).label, `${n}단계`).toEqual({ ko: '청크 지도 · 200만 개', en: 'Chunk map · 2 million' })
  })

  it('저장소는 1 ~ 3단계에만, 모델은 10단계에서 빠진다, 휴대폰은 1 · 8 · 9단계', () => {
    const has = (id: string) => lesson.steps.map((s, i) => (s.scene.entities[id] ? i + 1 : 0)).filter(Boolean)
    expect(has('store')).toEqual([1, 2, 3])
    expect(has('model')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(has('phone')).toEqual([1, 8, 9])
    expect(has('list')).toEqual([4, 6, 7, 8, 9])
    expect(has('panel')).toEqual([10])
  })

  it('목록: 4 · 7 · 8단계는 번호가 있고, 6 · 9단계는 번호 없이 선 아래에 놓친 줄이 있다. 7단계의 패딩 슬립온은 맞음 표시만', () => {
    for (const n of [4, 7, 8]) expect(listOf(n)!.numbered, `${n}단계`).toBe(true)
    for (const n of [6, 9]) {
      expect(listOf(n)!.numbered, `${n}단계`).toBeUndefined()
      expect(listOf(n)!.cutAfter).toBe(FETCH)
      expect(listOf(n)!.items.at(-1)).toMatchObject({ id: 'D', mark: 'miss' })
    }
    const d7 = listOf(7)!.items.find((x) => x.id === 'D')!
    expect(d7.mark).toBe('hit')
    expect(Object.keys(d7).sort()).toEqual(['id', 'label', 'mark', 'p', 'text'])
    // 9단계: 패딩 슬립온 줄에는 순위와 거리를 적고, 막대 길이는 0보다 크다
    const d9 = listOf(9)!.items.at(-1)!
    expect(d9.text).toEqual({ ko: '5위 · 1.7', en: '#5 · 1.7' })
    expect(d9.p).toBeGreaterThan(0)
    const d6 = listOf(6)!.items.at(-1)!
    expect(d6.text).toEqual({ ko: '3위 · 0.9', en: '#3 · 0.9' })
    // 목록 제목에는 단계마다 무엇을 쟀는지 적는다
    expect(listOf(6)!.title).toEqual({ ko: '구역 1개에서 가까운 순서', en: 'Closest in 1 region' })
    for (const n of [7, 9]) expect(listOf(n)!.title, `${n}단계`).toEqual({ ko: '구역 2개에서 가까운 순서', en: 'Closest in 2 regions' })
    expect((kView('5').scene.entities.list as BarsEntity).title).toEqual({ ko: '구역 2개 · 가져올 개수 5', en: '2 regions · fetching 5' })
    for (const n of [4, 6, 7, 8, 9]) for (const x of listOf(n)!.items) expect(x.p).toBeGreaterThanOrEqual(0)
  })
})

describe('벡터 검색: 글', () => {
  it('1단계: 200만의 근거(상품 10만 개 × 20개쯤)와 후기를 넣는 이유, 시간은 예시', () => {
    expect(bodyOf(1)).toContain('입점 상품 100,000개의 설명과 후기')
    expect(bodyOf(1)).toContain('"발볼이 넓게 나왔어요"')
    expect(bodyOf(1)).toContain('청크가 20개쯤 나와서, 저장소의 청크는 200만 개쯤으로 늘어요')
    expect(bodyOf(1)).toContain('2,000밀리초가 걸려서, 답의 첫 글자가 2초 늦게 떠요')
    expect(step(1).forBuilders!.ko).toContain('계산한 예시예요')
    expect(step(1).forBuilders!.ko).toContain('p50과 p95')
    expect(bodyOf(5)).toContain('지도의 점은 그대로 두고 시간만 200만 개를 기준으로 계산했어요')
  })

  it('4단계: 가까운 셋의 거리, 코사인은 화살표 길이 1로 풀고 "정규화"는 개발자 노트 상자에만. 대조 문장은 긍정으로', () => {
    expect(bodyOf(4)).toContain('스노 부츠(0.6), 털 안감 부츠(0.7), 패딩 슬립온(0.9)')
    expect(bodyOf(4)).toContain('화살표의 길이를 모두 1로 맞추면 코사인 유사도로 매긴 순서와 거리로 매긴 순서가 같아요')
    expect(bodyOf(4)).toContain('발볼은 보통이에요')
    expect(screenText('ko').filter((t) => t.includes('정규화'))).toEqual([step(4).forBuilders!.ko])
    expect(step(4).callout!.text.ko).toBe('재현율은 질문에 필요한 청크 가운데 챗봇이 실제로 가져온 비율이에요.')
    expect(step(4).forBuilders!.ko).toContain('평균해서')
  })

  it('6 · 7단계: 구역 하나를 재면 패딩 슬립온을 놓치고, 구역 둘을 재면 가져온 3개에 든다', () => {
    expect(bodyOf(6)).toContain('구역 경계 너머에 있어서 재지 않았고')
    expect(bodyOf(7)).toContain('패딩 슬립온이 가져온 3개에 들어와서')
    expect(step(7).table!.rows.map((r) => r.map((c) => c.ko))).toEqual([
      ['정확 검색', '2,000', '100%'],
      ['구역 1개', '125', '50%'],
      ['구역 2개', '250', '100%'],
    ])
  })

  it('지도의 이름은 보는 점(focus)과 질문 점을 덮지 않을 만큼만: 6 · 9단계는 청크 이름 없음', () => {
    expect(labelled(mapOf(6))).toEqual([])
    expect(labelled(mapOf(9))).toEqual([])
  })

  // 공통 배치 폭에 414폭 휴대폰의 무대(380×600, 브라우저에서 잰 폭)를 더한다. 한 번에 돌면 느린 기계에서 제한 시간(5초)을 넘기므로 폭마다 테스트를 하나씩 둔다
  it.each([...SIZES, [380, 600]])('배치 %i×%i: 지도의 이름 상자는 보는 점(focus)과 질문 점의 윗면을 조금도 덮지 않는다(모든 단계 · 조작 값 × 두 언어)', (width, height) => {
    const hits: string[] = []
    const area = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
      Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
    const fit = fitScenes({ scenes: lessonScenes(lesson), width, height })
    lesson.steps.forEach((st, i) => {
      for (const { label, scene } of stepScenes(st)) {
        if (!scene.entities.map) continue
        for (const lang of LANGS) {
          const m = layoutScene({ scene, lang, width, height, fit }).things.map.map!
          const keys = m.dots.filter((d) => d.state === 'focus' || d.state === 'query')
          for (const d of m.dots.filter((x) => !x.bare))
            for (const k of keys) {
              if (k === d) continue
              const face = { x: k.c.x - k.rx, y: k.c.y - k.ry, w: k.rx * 2, h: k.ry * 2 }
              const a = area(d.label, face)
              if (a > 0) hits.push(`${width}×${height} ${lang} ${i + 1}단계 ${label}: ${d.id} 이름 × ${k.id}(${k.state}) ${a.toFixed(1)}`)
            }
        }
      }
    })
    expect(hits).toEqual([])
  })

  it('9단계 그림: 번호 질문 점은 발볼 청크 사이에 놓이고, 가까운 3개는 다른 상품의 발볼 청크(D가 아님)', () => {
    const q2 = QUESTIONS.number
    const near = [...CHUNK_DOTS].sort((a, b) => distanceOf(a, q2) - distanceOf(b, q2)).slice(0, FETCH)
    expect(near.map((d) => d.id)).toEqual(['N1', 'N2', 'N3'])
    for (const d of near) {
      expect(d.name!.ko, d.id).toContain('발볼 넓은')
      expect(d.id).not.toBe('D')
    }
    expect(LESSON_20.NUM3.map((d) => d.id)).toEqual(near.map((d) => d.id))
    // 정확 검색으로 모두 재도 재현율은 0%
    expect(RECALL.number).toBe(0)
  })

  it('9단계: 번호 질문은 30412가 든 청크를 못 찾는다. 순위는 "지도 점 47개 가운데 5위"이고, 정확 검색으로도 "가져올 3개"에 들지 못한다', () => {
    expect(VECTOR_EVAL[1].ask).toEqual({ ko: '상품 번호 30412 발볼 넓어요?', en: 'Does product 30412 run wide?' })
    expect(VECTOR_EVAL[1].needed).toEqual(['D'])
    expect(bodyOf(9)).toContain('뜻이 거의 없는 번호는 점의 자리를 거의 바꾸지 못해요. 그래서 질문 점은 발볼을 다룬 청크들 사이에 놓였고, 다른 상품의 발볼 청크가 더 가까워요')
    expect(bodyOf(9)).toContain('지도 점 47개 가운데 5위예요')
    expect(bodyOf(9)).toContain('질문 점에서 1.7 떨어져')
    expect(bodyOf(9)).toContain(`정확 검색으로 모두 재도 가져올 ${FETCH}개에 들지 못해요`)
    expect(bodyOf(9, 'en')).toContain('number 5 of the 47 dots on the map')
    expect(bodyOf(9, 'en')).toContain('1.7 away from the question point')
    expect(bodyOf(9)).toContain('어느 청크에도 30412는 없어요')
    expect(step(9).forBuilders!.ko).toContain('흔히 놓쳐요')
    expect(step(9).callout!.text.ko).toBe(`열네 번째 레슨의 출처 대조처럼 글자를 비교하는 검색을 벡터 검색과 함께 쓰는 방법은 개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요.`)
    expect(step(9).callout!.text.en).toBe(`Mixing in the exact-text match from the fourteenth lesson is covered in the next lesson on the Builders path, "${NEXT_READY.title.en}."`)
  })

  it('10단계: 개발자 과정의 다음 레슨은 "하이브리드 검색과 재순위화"(마지막 버튼과 같은 이름이고 목록에서 가져온다)', () => {
    expect(NEXT_READY).toEqual(nextReadyLessonMeta({ id: 'vector-search', track: 'builder' }))
    expect(NEXT_READY.id).toBe('hybrid-rerank')
    // 누구나 과정을 골랐거나 과정을 고르지 않은 사람은 개발자 레슨을 건너뛰고 도구와 에이전트 모듈의 도구 쓰기로 간다
    for (const track of ['everyone', null] as const) expect(nextReadyLessonMeta({ id: 'vector-search', track })!.id).toBe('tool-use')
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toBe(`개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`)
    expect(step(10).callout!.text.en).toBe(`On the Builders path, the next lesson is "${NEXT_READY.title.en}."`)
    // 요약표의 값은 앞 단계의 수와 같다
    const recap = step(10).scene.entities.panel as { lines: { value: Text }[] }
    expect(recap.lines.map((l) => l.value.ko)).toEqual(['청크와 질문을 같은 모델로', '짧을수록 뜻이 비슷해요', '모두 재요, 2,000밀리초', '구역 2개만 재요, 250밀리초', '3개, 380토큰'])
  })

  it('영어 본문의 수도 lib에서 온다: 2초 · 1/8 · 0.4 · 2,000 · 125 · 250 ms · 50%', () => {
    expect(bodyOf(1, 'en')).toContain(`${LATE_S} seconds late`)
    expect(bodyOf(7, 'en')).toContain(`1/${TIMES} of the time exact search takes`)
    expect(bodyOf(7)).toContain(`정확 검색의 ${TIMES}분의 1 수준이에요`)
    expect(bodyOf(1)).toContain(`${LATE_S}초 늦게 떠요`)
    expect(bodyOf(4, 'en')).toContain('takes 0.4 ms')
    expect(bodyOf(5, 'en')).toContain('take 2,000 ms')
    expect(bodyOf(6, 'en')).toContain('drops to 125 ms')
    expect(bodyOf(6, 'en')).toContain('Recall drops to 50%')
    expect(bodyOf(6, 'en')).toContain('rise a little to 430')
    expect(bodyOf(7, 'en')).toContain('Search time is 250 ms')
  })

  it('2단계에서는 오픈마켓 상품을 넣기 전 저장소(416개)로 시작한다고 말하고, 6단계에서는 430토큰의 이유를 말한다', () => {
    expect(bodyOf(2)).toContain('오픈마켓 상품을 넣기 전인 지난 레슨의 저장소(청크 416개)로 먼저 봐요. 그 가운데 47개를 점으로 그렸어요.')
    expect(bodyOf(2, 'en')).toContain('before the marketplace goes in')
    expect(step(2).changes!.map((c) => c.ko)).toContain('~ 저장소 이름: 청크 416개(오픈마켓 상품을 넣기 전)')
    expect(bodyOf(6)).toContain('150토큰짜리 공지라서, 가져온 양은 430토큰으로')
  })

  it('재현율의 두 뜻: 근사 검색의 recall@k(평가 세트 없이 정확 검색과 비교)와 이 레슨의 재현율(필요한 청크)을 5 · 7단계 개발자 노트에서 구분한다', () => {
    for (const n of [5, 7]) {
      const fb = step(n).forBuilders!
      expect(fb.ko, `${n}단계`).toContain('recall@k')
      expect(fb.ko, `${n}단계`).toMatch(/이 레슨의 재현율은[^.]*평가 세트에 적어 둔 필요한 청크/)
      expect(fb.en, `${n}단계`).toContain('recall@k')
      expect(fb.en, `${n}단계`).toMatch(/recall in this lesson[^.]*needed chunks/i)
    }
    // recall@k는 개발자 노트 상자에만
    for (const s of lesson.steps) for (const t of [...s.body, ...(s.callout ? [s.callout.text] : [])]) expect(plain(t.ko)).not.toContain('recall@k')
  })

  it('레슨 이름: "N강" · "lesson N"이 없고, 앞 레슨은 서수와 "지난 레슨"으로 부른다', () => {
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b/i)
    const ko = screenText('ko').join(' ')
    const en = screenText('en').join(' ').toLowerCase()
    for (const name of ['다섯 번째 레슨', '열세 번째 레슨', '열네 번째 레슨', '지난 레슨']) expect(ko, name).toContain(name)
    for (const name of ['the fifth lesson', 'the thirteenth lesson', 'the fourteenth lesson', 'the last lesson']) expect(en, name).toContain(name)
  })

  it('대조는 없다(18 · 19강과 같은 정규식), 수사 의문문이 없다(따옴표 안 질문은 인용)', () => {
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, |있지 않고|없고, |은 따로/g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b|is one thing/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson.steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    for (const lang of LANGS) expect([...new Set(contrastSteps(lang, lang === 'ko' ? KO_CONTRAST : EN_CONTRAST))], lang).toEqual([])
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
  })

  it('모델 · 챗봇을 사람처럼 쓰지 않는다, 쓰지 않는 말이 없다', () => {
    for (const t of prose('ko')) expect(t, t).not.toMatch(/(모델|챗봇)[이은가는의][^.]*(알아요|기억해요|판단|정해요|마음|믿어요|생각|이해|헷갈려)/)
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|알아서|스스로|그것|는 것이에요/)
    for (const t of screenText('en')) {
      expect(t, t).not.toMatch(/\b(model|chatbot) (knows|remembers|wants|understands|feels|believes|thinks|decides|gets confused)\b/i)
      expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b|\bjust\b/i)
      expect(t, t).not.toMatch(/[‘’“”]/)
    }
  })

  it('한 개념에 한 이름: 거리는 "재다"로 쓴다("측정" 없음), "숫자 목록"은 2단계에만, "벡터"는 2단계 풀이와 이름 "벡터 검색"에만, 본문에 소문자 k가 없다', () => {
    const ko = screenText('ko')
    for (const t of ko) expect(t, t).not.toMatch(/측정|조각|덩어리|벡터 ?DB|유사도 검색|볼 구역/)
    // 구역 몇 개를 재는지는 "재는 구역 수"(영어 regions measured)
    expect(ko.join(' ')).toContain('재는 구역 수')
    expect(screenText('en').join(' ')).toContain('regions measured')
    expect(lesson.steps.map((s, i) => (s.body.some((b) => b.ko.includes('숫자 목록')) ? i + 1 : 0)).filter(Boolean)).toEqual([2])
    expect(ko.filter((t) => t.includes('숫자 목록'))).toHaveLength(1)
    const vectorOutside = lesson.steps.flatMap((s, i) => (i === 1 ? [] : [s.title, ...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t.ko).split('벡터 검색').join('')))
    for (const t of vectorOutside) expect(t, t).not.toContain('벡터')
    expect(bodyOf(2)).toContain('수학에서는 벡터라고 불러요')
    for (const lang of LANGS) for (const t of lesson.steps.flatMap((s) => s.body.map((b) => plain(b[lang])))) expect(t, t).not.toMatch(/\bk\b/)
    // 영어의 재현율은 늘 recall로, 개발자 과정의 영어 이름은 한 가지로 쓴다
    for (const t of screenText('en')) expect(t, t).not.toMatch(/hit rate|builder path|builders' path/i)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다(상품 번호 30412, p50, p95, 화살표 길이 1은 바뀌지 않는 글이라 뺀다)', () => {
    const texts = lesson.steps
      .flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])])
      .concat(KS.map((k) => kView(String(k)).announce))
      .map((t) => plain(t.ko).split('30412').join('번호').replace(/p\d+/g, 'p').split('1로 맞추면').join('하나로 맞추면'))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('개발자 노트는 모든 단계에 있다. 2단계에는 평면 그림의 한계, 5단계에는 정확 검색으로 충분한 크기를 적는다', () => {
    expect(lesson.steps.every((s) => !!s.forBuilders)).toBe(true)
    expect(step(2).forBuilders!.ko).toContain('그림의 거리와 실제 거리는 조금 다를 수 있어요')
    expect(step(5).forBuilders!.ko).toContain('정확 검색으로도 흔히 충분해요')
    expect(step(5).title.en).toBe('The bigger the store, the longer measuring every chunk takes')
  })
})
