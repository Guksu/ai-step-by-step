// 하이브리드 검색과 재순위화(검색과 지식 모듈의 세 번째 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/21-hybrid-rerank.md, 글 규칙은 docs/writing.md 7.23절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BarsEntity, CardEntity, Link, PanelEntity, Text } from '../../engine/types'
import { COMBOS, FETCH, KEYWORD_MS, POOL, RERANK_TOP, VECTOR_MS } from '../lib/hybrid'
import { lessonMeta } from '../modules'
import { CARD_NAME, comboFlowCounts, hybridRerank, LESSON_21, PARTS_LABEL, partsView, Q_NAME } from './hybrid-rerank'

const lesson = hybridRerank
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
const IDS = ['fetched', 'time', 'recall']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const listOf = (n: number) => step(n).scene.entities.list as BarsEntity | undefined
const { RUN, EVAL, EVAL_TOP, TOPS, NEXT_READY } = LESSON_21

describe('하이브리드 검색과 재순위화: 숫자와 장면', () => {
  it('단계 라벨과 목표: 개발자 과정, 10단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'technique', 'problem', 'setup', 'technique', 'problem', 'solution', 'tradeoff', 'insight', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('hybrid-rerank')!.ready).toBe(true)
    expect(lessonMeta('hybrid-rerank')!.steps).toBe(lesson.steps.length)
    for (const g of lesson.goals!) expect(g.step).toBeGreaterThanOrEqual(1)
  })

  it('숫자는 lib/hybrid.ts에서 센다: 후보 4개씩, 가져올 3개, 재순위화 앞 5개, 벡터 250 · 키워드 40밀리초', () => {
    expect([POOL, FETCH, RERANK_TOP]).toEqual([4, 3, 5])
    expect([Math.round(VECTOR_MS), KEYWORD_MS]).toEqual([250, 40])
    expect(TOPS).toEqual([3, 5, 6])
    // 8단계 표: 3개 310밀리초 75%, 5개 350밀리초 100%, 6개 370밀리초 100%
    expect(TOPS.map((n) => [Math.round(EVAL_TOP[n].ms), EVAL_TOP[n].recall])).toEqual([
      [310, 0.75],
      [350, 1],
      [370, 1],
    ])
    // 9단계 표: 벡터 0/1, 키워드 1/0, 벡터 + 키워드 1/0.5, 셋 다 1/1
    expect(COMBOS.map((c) => [EVAL[c].byQ.number.recall, EVAL[c].byQ.wide.recall])).toEqual([
      [0, 1],
      [1, 0],
      [1, 0.5],
      [1, 1],
    ])
    expect(COMBOS.map((c) => Math.round(EVAL[c].ms))).toEqual([250, 40, 250, 350])
  })

  it('지표 칩: 4 · 10단계는 "—", 9단계(셋 다)는 비교할 것이 없어 색이 없다', () => {
    expect(chipsOf(step(4).metrics)).toEqual([null, null, null])
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null])
    expect(chipsOf(step(1).metrics)).toEqual(['380토큰', '250밀리초', '0%'])
    expect(tonesOf(step(1).metrics)).toBe(',,bad')
    expect(tonesOf(step(2).metrics)).toBe(',good,good')
    expect(tonesOf(step(3).metrics)).toBe('bad,good,bad')
    expect(tonesOf(step(7).metrics)).toBe('good,bad,good')
    expect(chipsOf(step(8).metrics)).toEqual(['405토큰', '310밀리초', '75%'])
    expect(tonesOf(step(9).metrics)).toBe(',,')
  })

  it('3단계: 놓친 두 청크는 선 아래에 키워드 검색의 순위(5위, 11위)와 함께 나온다', () => {
    const items = listOf(3)!.items
    expect(items.filter((i) => i.mark === 'miss').map((i) => i.text!.ko.split(' · ')[0])).toEqual(['5위', '11위'])
    expect(LESSON_21.KW_RANK).toEqual({ A: 5, D: 11 })
  })

  it('합친 목록(5 · 6단계)에만 줄 끝 라벨이 있고, 라벨은 찾은 검색기와 그 목록의 순위다', () => {
    for (const n of [5, 6]) {
      const items = listOf(n)!.items
      // 값 칸을 비우면 엔진이 "0%"를 적으므로, 그 청크가 든 목록 수(×1, ×2)를 적는다
      expect(items.every((i) => (i.tags ?? []).length > 0 && i.text?.ko === `×${i.tags!.length}` && i.text.en === i.text.ko)).toBe(true)
      for (const i of items) for (const t of i.tags!) expect(t.text.ko).toMatch(/^(벡터|키워드) [1-4]$/)
    }
    for (const n of [1, 2, 3, 7, 8]) expect(listOf(n)!.items.every((i) => !i.tags)).toBe(true)
    // 5단계: 패딩 슬립온은 키워드 검색 1위로 합친 목록 3위
    const d = listOf(5)!.items.find((i) => i.id === 'mn-D')!
    expect(d.tags!.map((t) => t.text.ko)).toEqual(['키워드 1'])
    expect(LESSON_21.mergedRank(RUN.bothNum, 'D')).toBe(3)
  })

  it('6 → 7단계만 줄 id를 함께 써서 줄이 옮겨 간다(was는 합친 목록의 순위)', () => {
    const prefixes = lesson.steps.map((s) => (s.scene.entities.list as BarsEntity | undefined)?.items[0].id?.split('-')[0] ?? null)
    expect(prefixes).toEqual(['vn', 'kn', 'kw', null, 'mn', 'w', 'w', 'w3', null, null])
    const s7 = listOf(7)!.items
    expect(s7.map((i) => i.was)).toEqual(s7.map((i) => LESSON_21.mergedRank(RUN.bothWide, i.id!.slice(2))))
    // 7단계: 6개를 모두 재순위화해서 스노 부츠와 패딩 슬립온이 앞 3개에 든다
    expect(s7.slice(0, FETCH).filter((i) => i.mark === 'hit')).toHaveLength(2)
    // 8단계: 앞 3개만 재순위화한다. 나머지 값은 "—"이고, 패딩 슬립온은 선 아래에 있다
    const s8 = listOf(8)!.items
    expect(s8.slice(3).every((i) => i.text!.ko === '—')).toBe(true)
    expect(s8.find((i) => i.id === 'w3-D')!.mark).toBe('miss')
  })

  it('9단계 켜 둔 요소: 꺼 둔 요소는 회색(dead), 선은 켠 검색기에서만 나가고, 재순위 모델로 가는 묶음은 4 · 4 · 6 · 5', () => {
    expect(COMBOS.map((c) => comboFlowCounts(c).toRerank)).toEqual([4, 4, 6, 5])
    const dead = (c: string) =>
      Object.entries(partsView(c).scene.entities)
        .filter(([, e]) => (e as CardEntity).state === 'dead')
        .map(([id]) => id)
        .sort()
    expect(dead('vector')).toEqual(['keyword', 'merge', 'rerank'])
    expect(dead('keyword')).toEqual(['merge', 'rerank', 'vector'])
    expect(dead('both')).toEqual(['rerank'])
    expect(dead('all')).toEqual([])
    expect(Object.keys(partsView('vector').scene.links!)).not.toContain('kwOut')
    expect(Object.keys(partsView('keyword').scene.links!)).not.toContain('vecOut')
    expect(Object.keys(partsView('all').scene.links!)).toEqual(['vecOut', 'kwOut', 'toRerank', 'rerankOut'])
    // 모르는 값은 처음 값(셋 다)
    expect(partsView('zzz').metrics).toEqual(partsView('all').metrics)
  })

  it('9단계: 재순위 모델 카드가 없는 좁은 배치에서도 패널 넷째 줄로 켜졌는지 알 수 있다("벡터 + 키워드"와 "셋 다"가 구분된다)', () => {
    expect(PARTS_LABEL).toEqual({ ko: '켜 둔 요소', en: 'Parts on' })
    for (const c of COMBOS) {
      const ents = partsView(c).scene.entities
      // 재순위 모델 카드는 넓은 배치에만, 패널은 두 배치 모두
      expect((ents.rerank as CardEntity).only).toBe('wide')
      const panel = ents.evalPanel as PanelEntity
      expect(panel.only).toBeUndefined()
      expect(panel.lines).toHaveLength(4)
      expect(panel.lines[3].label).toEqual(CARD_NAME.rerank)
      expect(panel.lines[3].value).toEqual(c === 'all' ? { ko: '켜짐', en: 'on' } : { ko: '꺼짐', en: 'off' })
    }
    const lines = (c: string) => JSON.stringify((partsView(c).scene.entities.evalPanel as PanelEntity).lines)
    expect(lines('both')).not.toBe(lines('all'))
  })

  it('7단계 "네 칸 내려갔어요": 겨울 신상품 공지의 합친 순위와 재순위화한 순위의 차가 4', () => {
    const drop = RUN.allWide.final.indexOf('B') + 1 - RUN.allWide.was.B
    expect(drop).toBe(4)
    expect(bodyOf(7)).toContain('네 칸 내려갔어요')
    expect(bodyOf(7, 'en')).toContain('drops four places')
  })

  it('어느 질문인지는 목록 제목 앞의 질문 이름으로 알 수 있다(질문 말풍선과 선 이름은 없다)', () => {
    const titleOf = (s: (typeof lesson.steps)[number]) => (s.scene.entities.list as BarsEntity | undefined)?.title ?? null
    expect(lesson.steps.map((s) => titleOf(s)?.ko ?? null)).toEqual([
      '번호 질문 · 벡터 검색',
      '번호 질문 · 키워드 검색',
      '겨울 신발 질문 · 키워드 검색',
      null,
      '번호 질문 · 합친 목록',
      '겨울 신발 질문 · 합친 목록',
      '겨울 신발 질문 · 재순위화한 목록',
      '겨울 신발 질문 · 앞 3개만 재순위화',
      null,
      null,
    ])
    expect(titleOf(lesson.steps[7])!.en).toBe('Winter question · top 3 reranked')
    // 선 이름은 답 선과 나란히 지나 자리를 찾지 못해 그려지지 않으므로 달지 않는다
    for (const s of lesson.steps) expect((s.scene.links?.ask as Link | undefined)?.label).toBeUndefined()
    for (const s of lesson.steps) expect(Object.values(s.scene.entities).some((e) => e.kind === 'bubble' && (e as { from?: string }).from === 'user')).toBe(false)
    expect(Q_NAME.number.ko).toBe('번호 질문')
  })

  it('다음 레슨: 개발자 과정에서는 "RAG 전체 흐름"', () => {
    expect(NEXT_READY.id).toBe('rag-end-to-end')
    expect(step(10).callout!.text.ko).toBe(`개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`)
    expect(step(10).callout!.text.en).toContain(`"${NEXT_READY.title.en}."`)
  })
})

describe('하이브리드 검색과 재순위화: 글', () => {
  it('1단계 본문은 번호 질문을, 3단계 본문은 겨울 신발 질문을 이름 지어 소개한다', () => {
    expect(bodyOf(1)).toContain('번호 질문이라고 부를게요')
    expect(bodyOf(3)).toContain('겨울 신발 질문이라고 부를게요')
    expect(bodyOf(1, 'en')).toContain('the number question')
    expect(bodyOf(3, 'en')).toContain('the winter question')
  })

  it('4단계 forBuilders(개발자 노트)에는 청크 200만 개의 오픈마켓이 나온다', () => {
    expect(plain(step(4).forBuilders!.ko)).toContain('청크 200만 개의 오픈마켓')
    expect(plain(step(4).forBuilders!.en)).toContain('2 million chunks')
  })

  it('"벡터"는 "벡터 검색"으로만 쓴다(조작 값 이름 "벡터 + 키워드" 따위의 따옴표 안은 예외)', () => {
    const bad = screenText('ko')
      .map((t) => t.replace(/"[^"]*"/g, '').replace(/“[^”]*”/g, ''))
      .filter((t) => /벡터(?! 검색)/.test(t))
    // 9단계 표의 첫 열은 조작 값의 이름 그대로다
    expect(bad.filter((t) => !['벡터', '벡터 + 키워드'].includes(t))).toEqual([])
  })

  it('합칠 때는 순위로 점수를 매긴다고 풀어 쓰고, "합친 점수" 같은 이름을 새로 만들지 않는다', () => {
    const merge = [5, 6].flatMap((n) => step(n).body.map((b) => plain(b.ko)))
    for (const t of merge) expect(t).not.toMatch(/합친 점수|합치기 점수|몫/)
    expect(bodyOf(5)).toContain('순위가 높은 청크에 점수를 더 많이 주고')
    expect(bodyOf(6)).toContain('순위로만 점수를 매기고')
  })

  it('영어 칸에서 파이프라인의 한 부분을 "step"이라 부르지 않는다("step"은 레슨의 단계에만)', () => {
    for (const t of screenText('en')) expect(t).not.toMatch(/\b(search|searching|merge|merging|rerank|reranking|retrieval|fetch|fetching) steps?\b|\bsteps? (of|in) the pipeline\b/i)
  })

  it('카드 이름은 하나씩만 쓴다: 벡터 검색 · 키워드 검색 · 합치기 · 재순위 모델', () => {
    expect(Object.values(CARD_NAME).map((t) => t.ko)).toEqual(['벡터 검색', '키워드 검색', '합치기', '재순위 모델'])
    for (const t of screenText('ko')) expect(t).not.toMatch(/리랭커|재정렬/)
  })
})
