// 문서 쪼개기(검색과 지식 모듈의 첫 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/19-chunking.md, 글 규칙은 docs/writing.md 7.21절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점)는 lessons.test.ts에서 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import type { BubbleEntity, StripEntity, Text } from '../../engine/types'
import { CHUNK_METHODS, chunksOf, badEnds, EVAL_SET, fetchedTokens, FAQ_TOKENS, INSTRUCTION_TOKENS, HEADER_TOKENS, scoreOf, STORY_19 } from '../lib/chunks'
import { MATERIALS } from '../lib/material'
import { lessonMeta, nextReadyLessonMeta } from '../modules'
import { layoutScene } from '../../engine/layout'
import { chunking, LESSON_19, sizeView } from './chunking'

const LANGS = ['ko', 'en'] as const
const lesson = chunking
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문과 콜아웃(대조와 의인화를 세는 글) */
const prose = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])].map((t) => plain(t[lang])))
/** 화면에 보이는 글 전부(개발자 노트, 코드 조각, 표 포함) */
const screenText = (lang: 'ko' | 'en') =>
  ([lesson.title, lesson.summary, ...lesson.goals!.map((g) => g.text), ...lesson.metrics.map((m) => m.label)] as (Text | undefined)[])
    .concat(
      lesson.steps.flatMap((s): (Text | undefined)[] => [
        s.short,
        s.title,
        ...s.body,
        ...(s.callout ? [s.callout.text] : []),
        ...(s.forBuilders ? [s.forBuilders] : []),
        ...(s.snippet ? [s.snippet.title, s.snippet.text] : []),
        ...(s.table ? [s.table.caption, ...s.table.head, ...s.table.rows.flat()] : []),
        ...(s.changes ?? []),
      ]),
    )
    .filter((t): t is Text => !!t)
    .map((t) => plain(t[lang]))
const IDS = ['chunks', 'fetched', 'right']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown, lang: 'ko' | 'en' = 'ko') =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined ? null : typeof v === 'string' ? v : v[lang]
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
const { S, F, COUNT, BAD, FETCH, NEXT_READY, EVALS } = LESSON_19

describe('문서 쪼개기: 숫자와 장면', () => {
  it('단계 라벨: 1 문제 · 2 준비 · 3 원리 · 4 문제 · 5 장단점 · 6 ~ 8 방법 · 9 해결 · 10 복습', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'setup', 'insight', 'problem', 'tradeoff', 'technique', 'technique', 'technique', 'solution', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('chunking')!.ready).toBe(true)
    expect(lessonMeta('chunking')!.steps).toBe(lesson.steps.length)
  })

  it('숫자는 lib/chunks.ts에서 센다: 맞힌 질문 4 · 6 · 7 · 8 · 9 · 10, 1단계 질문의 가져온 양 600 · 1,200 · 2,400 · 1,200 · 500 · 580, 끊긴 끝 9 · 4 · 2 · 3 · 0 · 0', () => {
    expect(CHUNK_METHODS.map((m) => S[m])).toEqual([4, 6, 7, 8, 9, 10])
    expect(CHUNK_METHODS.map((m) => S[m])).toEqual(CHUNK_METHODS.map((m) => scoreOf(m)))
    expect(CHUNK_METHODS.map((m) => F[m])).toEqual([600, 1200, 2400, 1200, 500, 580])
    expect(CHUNK_METHODS.map((m) => F[m])).toEqual(CHUNK_METHODS.map((m) => fetchedTokens({ method: m, q: 'q1' })))
    expect(CHUNK_METHODS.map((m) => BAD[m])).toEqual(CHUNK_METHODS.map((m) => badEnds(chunksOf(m)).length))
    expect(CHUNK_METHODS.map((m) => BAD[m])).toEqual([9, 4, 2, 3, 0, 0])
    expect(CHUNK_METHODS.map((m) => COUNT[m])).toEqual([10, 5, 3, 6, 8, 8])
    expect(FETCH).toBe(3)
    // 머리글 3개와 지시가 가져온 양에 든다(제목에서 나눈 500 + 20 × 3 + 20)
    expect(F.headers).toBe(F.headings + HEADER_TOKENS * FETCH + INSTRUCTION_TOKENS)
    expect(EVAL_SET).toHaveLength(10)
  })

  it('지표 칩: 청크 수 · 가져온 양 · 맞힌 질문. 1 ~ 4단계는 400(색 없음), 6단계 맞힌 질문 좋아짐, 7단계 둘 다 좋아짐, 8단계 맞힌 질문 좋아짐, 9단계 색 없음, 10단계는 비어 있다', () => {
    expect(lesson.metrics.map((m) => m.id)).toEqual(IDS)
    expect(lesson.metrics.map((m) => m.icon)).toEqual(['scissors', 'file', 'pick'])
    expect(lesson.metrics.map((m) => m.label.ko)).toEqual(['청크 수', '가져온 양', '맞힌 질문'])
    expect(lesson.metrics.map((m) => m.label.en)).toEqual(['Chunks', 'Tokens fetched', 'Right answers'])
    for (const n of [1, 2, 3, 4, 5]) {
      expect(chipsOf(step(n).metrics), `${n}단계`).toEqual(['5개', '1,200토큰', '6 / 10'])
      expect(tonesOf(step(n).metrics), `${n}단계`).toBe(',,')
    }
    expect(chipsOf(step(1).metrics, 'en')).toEqual(['5', '1,200 tokens', '6 / 10'])
    expect(chipsOf(step(6).metrics)).toEqual(['6개', '1,200토큰', '8 / 10'])
    expect(tonesOf(step(6).metrics)).toBe(',,good')
    expect(chipsOf(step(7).metrics)).toEqual(['8개', '500토큰', '9 / 10'])
    expect(tonesOf(step(7).metrics)).toBe(',good,good')
    expect(chipsOf(step(8).metrics)).toEqual(['8개', '580토큰', '10 / 10'])
    expect(tonesOf(step(8).metrics)).toBe(',,good')
    expect(chipsOf(step(9).metrics)).toEqual(['8개', '580토큰', '10 / 10'])
    expect(tonesOf(step(9).metrics)).toBe(',,')
    expect(chipsOf(step(10).metrics)).toEqual([null, null, null])
  })

  it('5단계 직접 해 보기: 200 · 400 · 800. 400과 비교해 200은 가져온 양 좋아짐 · 맞힌 질문 나빠짐, 800은 반대. 1단계 질문은 800에서만 맞는다', () => {
    const s5 = step(5)
    expect(s5.control).toMatchObject({ type: 'choice', id: 'size', initial: '400' })
    const rows = (['200', '400', '800'] as const).map((v) => {
      const view = sizeView(v)
      const answer = view.scene.entities.answer as BubbleEntity
      return { chips: chipsOf(view.metrics), tones: tonesOf(view.metrics), bad: answer.tone === 'bad', announce: view.announce.ko }
    })
    expect(rows.map((r) => r.chips)).toEqual([
      ['10개', '600토큰', '4 / 10'],
      ['5개', '1,200토큰', '6 / 10'],
      ['3개', '2,400토큰', '7 / 10'],
    ])
    expect(rows.map((r) => r.tones)).toEqual([',good,bad', ',,', ',bad,good'])
    expect(rows.map((r) => r.bad)).toEqual([true, true, false])
    expect(rows[0].announce).toContain('청크 10개 가운데 9개의 끝이 문장이나 표 중간')
    expect(rows[2].announce).toContain('사은품까지 들어 있어요')
    // 처음 값의 장면이 단계의 장면이다
    expect(s5.scene).toEqual(sizeView('400').scene)
  })

  it('띠: 자주 묻는 질문 2,000토큰, 절 여덟, 1단계는 괄호 없이 · 2단계부터 괄호. 4단계만 사이즈 표에 "표" 라벨', () => {
    const faqOf = (n: number) => step(n).scene.entities.faq as StripEntity
    expect(faqOf(1).segments.reduce((a, s) => a + (typeof s.size === 'number' ? s.size : 0), 0)).toBe(FAQ_TOKENS)
    expect(faqOf(1).segments).toHaveLength(8)
    expect(faqOf(1).spans).toBeUndefined()
    expect(faqOf(2).spans).toHaveLength(COUNT.fixed400)
    // 2단계는 끊긴 끝을 아직 칠하지 않는다(3단계에서 처음 보인다)
    expect(faqOf(2).spans!.some((s) => s.tone)).toBe(false)
    expect(faqOf(3).spans!.filter((s) => s.tone === 'bad').length).toBeGreaterThan(0)
    const marked = (n: number) => faqOf(n).segments.filter((s) => s.mark).map((s) => s.id)
    expect(marked(4)).toEqual(['sizes'])
    for (const n of [1, 2, 3, 5, 6, 7, 8, 9, 10]) expect(marked(n), `${n}단계`).toEqual([])
    expect(faqOf(6).spans).toHaveLength(COUNT.overlap)
    expect(faqOf(7).spans).toHaveLength(COUNT.headings)
  })
})

describe('문서 쪼개기: 글', () => {
  it('이야기: 1단계에서는 사은품 문장 전체를 보이고, 3단계에서는 그 문장이 400토큰째에서 나뉜 것을 센다', () => {
    expect(bodyOf(1)).toContain(`${STORY_19.frontHalf.ko} ${STORY_19.backHalf.ko}`)
    expect(bodyOf(1, 'en')).toContain(`${STORY_19.frontHalf.en} ${STORY_19.backHalf.en}`)
    expect(bodyOf(3)).toContain(`${STORY_19.span[0]}토큰째에서 시작해 ${STORY_19.span[1]}토큰째에서 끝나서`)
    expect(bodyOf(3)).toContain('뒤 절반에는 질문과 겹치는 단어가 없어요')
    // 쇼핑몰 안내도 저장소에 든다는 말은 한 번(2단계)
    expect(bodyOf(2)).toContain(MATERIALS.notes.long.ko)
    expect(lesson.steps.filter((s) => s.body.some((b) => b.ko.includes(`${MATERIALS.notes.long.ko}(`))).length).toBe(1)
    // 2단계의 자료 이름은 모두 "이름(수토큰)" 형식
    for (const m of [MATERIALS.notes, MATERIALS.products, MATERIALS.notices]) expect(bodyOf(2)).toContain(`${m.long.ko}(${m.tokens.toLocaleString('en-US')}토큰)`)
  })

  it('빨간 선은 끊긴 자리에만 있다: 400의 0 · 문서 끝(2,000)의 선은 보통 선, 1,600의 경계 양쪽(청크 4의 끝 · 청크 5의 시작)은 빨강. 겹침도 같다', () => {
    const bars = (n: number) => layoutScene({ scene: step(n).scene, lang: 'ko', width: 950, height: 560, fit: { ox: 300, oy: 200, k: 0.8 } }).things.faq.spans!.bars
    const b = bars(3)
    // 청크 1(0 ~ 400): 시작 선(0)은 보통, 끝 선(400, 사은품 문장 중간)은 빨강
    expect([b[0].cutA, b[0].cutB]).toEqual([undefined, true])
    // 청크 5(1,600 ~ 2,000): 시작 선(1,600, 문장 중간)은 빨강, 끝 선(문서 끝)은 보통
    expect([b[4].cutA, b[4].cutB]).toEqual([true, undefined])
    // 2단계는 끊긴 끝을 칠하지 않는다(괄호만 들인다)
    expect(bars(2).some((x) => x.cutA || x.cutB)).toBe(false)
    // 겹침: 끊긴 끝(400 · 750 · 1,800)만 빨강, 겹친 다음 청크의 시작(350 · 700 · 1,750)은 보통
    const o = bars(6)
    expect(o.map((x) => [Boolean(x.cutA), Boolean(x.cutB)])).toEqual([
      [false, true],
      [false, true],
      [false, false],
      [false, false],
      [false, true],
      [false, false],
    ])
  })

  it('4단계: 질문의 단어가 겹치는 청크 2(제목 행)만 오고, 미국 사이즈 9 행은 다음 청크에 있다. 문서 카드는 청크 2의 끝', () => {
    expect(bodyOf(4)).toContain('챗봇은 청크 2만 가져와요')
    expect(bodyOf(4)).toContain('미국 사이즈 9 행은 다음 청크에 있어요')
    const card = step(4).scene.entities.doc as BubbleEntity
    expect(card.name).toEqual({ ko: '청크 2 · 끝', en: 'Chunk 2 · end' })
    expect(card.text.ko.split('\n')).toHaveLength(3)
    expect(card.text.ko).not.toContain('270 · 9 · 42')
  })

  it('설명 칸(넓은 화면 277px · 320 화면 286px)에서 표와 코드 조각이 옆으로 넘치지 않는다: 표는 세 열, 코드 조각 줄은 짧게(브라우저 측정은 확인 도구가 한다)', () => {
    const tb = step(9).table!
    expect(tb.head).toHaveLength(3)
    // 열 셋의 최소 폭 합이 칸을 넘지 않도록 영어 칸의 끊을 수 없는 단어는 9자 이하로 둔다("question)")
    for (const cell of [...tb.head, ...tb.rows.flat()]) for (const w of cell.en.split(/\s+/)) expect(w.length, w).toBeLessThanOrEqual(9)
    // 코드 조각(고정폭, 줄바꿈 없음): 한 줄이 한국어 20자 · 영어 26자 이하
    const lines = (lang: 'ko' | 'en') => step(8).snippet!.text[lang].split('\n')
    for (const l of lines('ko')) expect(l.length, l).toBeLessThanOrEqual(20)
    for (const l of lines('en')) expect(l.length, l).toBeLessThanOrEqual(26)
  })

  it('영어 이름 하나(Missing part), 복습 패널의 값, 목표 4는 겹침의 실제 효과', () => {
    const answer = step(1).scene.entities.answer as BubbleEntity
    expect(answer.name!.en).toContain('Missing part')
    expect(step(1).short!.en).toBe('Missing part')
    expect(lesson.goals![3].text.ko).toContain('통째로 담기기도')
    expect(lesson.goals![3].text.en).toContain('carry a broken sentence whole')
  })

  it('끊긴 끝은 늘 "청크 n개 가운데 m개의 끝"으로 쓰고, 본문의 수는 lib에서 센 값과 같다', () => {
    expect(bodyOf(3)).toContain(`청크 ${COUNT.fixed400}개 가운데 ${BAD.fixed400}개의 끝이 문장이나 표 중간에 걸려요`)
    expect(bodyOf(5)).toContain(`200이면 청크 ${COUNT.fixed200}개 가운데 ${BAD.fixed200}개의 끝이`)
    expect(bodyOf(6)).toContain(`${COUNT.overlap}개 가운데 ${BAD.overlap}개가 문장이나 표 중간에 걸려요`)
    expect(bodyOf(10)).toContain(`청크 ${COUNT.fixed400}개 가운데 ${BAD.fixed400}개의 끝이`)
    expect(bodyOf(3, 'en')).toContain(`${BAD.fixed400} of the ${COUNT.fixed400} chunks end in the middle of a sentence or a table`)
  })

  it('5단계: 800은 하나 더 맞히는 대신 두 배를 가져온다. 200의 경계는 교환 문장의 뒤 절반으로 청크를 시작해 "그렇게"가 가리키는 말을 잃는다', () => {
    expect(S.fixed800 - S.fixed400).toBe(1)
    expect(F.fixed800 / F.fixed400).toBe(2)
    expect(bodyOf(5)).toContain('400일 때보다 하나 많은')
    expect(bodyOf(5)).toContain('400일 때의 두 배')
    expect(bodyOf(5)).toContain('"그렇게" 하고 가리킨 말은 앞 청크에 남아요')
    expect(step(5).forBuilders!.ko).toContain('이 예시에서는')
  })

  it('8단계: 메타데이터와 머리글을 따로 풀이하고, 지시 "수정일이 다르면 새것을 따라요" 20토큰이 가져온 양에 든다. 콜아웃은 메타데이터 필드로 걸러 내기', () => {
    expect(bodyOf(8)).toContain('메타데이터라고 불러요')
    expect(bodyOf(8)).toContain(`${HEADER_TOKENS}토큰이 머리글이고`)
    expect(bodyOf(8)).toContain(`"수정일이 다르면 새것을 따라요"라는 지시 ${INSTRUCTION_TOKENS}토큰`)
    expect(bodyOf(8)).toContain('새것 쪽으로 기울어요')
    expect(bodyOf(8)).toContain(`${F.headers.toLocaleString('en-US')}토큰이에요`)
    expect(step(8).callout!.kind).toBe('tip')
    expect(step(8).callout!.text.ko).toContain('메타데이터의 필드로 청크를 걸러 낼')
    expect(step(8).callout!.text.en).toContain('filter chunks by their metadata fields')
  })

  it('9단계: 평가 세트의 한계(이 예시 · 적은 문항 · 여러 번), 가까움을 재는 법은 다음 레슨 "벡터 검색", 평가 세트 만들기는 06', () => {
    expect(bodyOf(9)).toContain('이 예시에서 잰 값이에요')
    expect(bodyOf(9)).toContain('여러 번 돌려 보고')
    expect(step(9).callout!.kind).toBe('tip')
    expect(step(9).callout!.text.ko).toContain(`개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요`)
    expect(step(9).callout!.text.en).toContain(`the next lesson on the Builders path, "${NEXT_READY.title.en}."`)
    // "다음 레슨"은 2, 9, 10단계에만 나오고, 셋 다 마지막 버튼과 같은 레슨(개발자 과정의 벡터 검색)을 가리킨다
    for (const n of [1, 3, 4, 5, 6, 7, 8]) {
      const st = step(n)
      const all = [...st.body, ...(st.callout ? [st.callout.text] : []), ...(st.forBuilders ? [st.forBuilders] : [])]
      expect(all.some((t) => t.ko.includes('다음 레슨') || /next lesson/i.test(t.en)), `${n}단계`).toBe(false)
    }
    expect(bodyOf(2)).toContain(`개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요`)
    expect(plain(step(2).body[2].en)).toContain(`the next lesson on the Builders path, "${NEXT_READY.title.en}."`)
    // 표: 이름은 첫 열 제목과 같아 감추고, 가져온 토큰 열은 제목에 단위를 두고 칸에는 수만 쓴다
    const tb = step(9).table!
    expect(tb.captionHidden).toBe(true)
    expect(tb.head[1]).toEqual({ ko: '가져온 토큰(이 질문)', en: 'Tokens fetched (this question)' })
    expect(tb.rows.map((r) => r[1].ko)).toEqual(['600', '1,200', '2,400', '1,200', '500', '580'])
    expect(EVALS.id).toBe('building-evals')
    expect(EVALS.title.ko).toBe('평가 세트 만들기')
    expect(step(9).forBuilders!.ko).toContain(`평가 모듈의 "${EVALS.title.ko}"`)
    expect(step(9).forBuilders!.en).toContain(`"${EVALS.title.en}."`)
    expect(step(9).table!.rows).toHaveLength(CHUNK_METHODS.length)
  })

  it('10단계: 개발자 과정의 다음 레슨은 "벡터 검색"(마지막 버튼과 같은 이름이고 목록에서 가져온다)', () => {
    expect(NEXT_READY).toEqual(nextReadyLessonMeta({ id: 'chunking', track: 'builder' }))
    expect(NEXT_READY.id).toBe('vector-search')
    expect(NEXT_READY.title).toEqual({ ko: '벡터 검색', en: 'Vector search' })
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toBe(`개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`)
    expect(step(10).callout!.text.en).toBe(`On the Builders path, the next lesson is "${NEXT_READY.title.en}."`)
  })

  it('레슨 이름: 화면 글에 "N강" · "lesson N"이 없고, 앞 레슨은 서수(네 번째 · 열세 번째)와 "지난 레슨"으로 부른다', () => {
    for (const t of screenText('ko')) expect(t, t).not.toMatch(/\d+\s*강/)
    for (const t of screenText('en')) expect(t, t).not.toMatch(/\blesson \d+\b/i)
    const ko = screenText('ko').join(' ')
    const en = screenText('en').join(' ')
    for (const name of ['네 번째 레슨', '열세 번째 레슨', '지난 레슨', '다음 레슨']) expect(ko, name).toContain(name)
    for (const name of ['the fourth lesson', 'the thirteenth lesson', 'the last lesson', 'the next lesson']) expect(en.toLowerCase(), name).toContain(name)
  })

  it('대조는 없다(1단계 콜아웃 포함, 18강과 같은 정규식), 수사 의문문이 없다(따옴표 안 질문은 인용)', () => {
    const KO_CONTRAST = /뜻이지|이지 [^.]*아니|뿐[^.]*(지는|지 않|아니)|아니라|아닌|, not |만 하지 않|만이 아니|지 않거든|만 보고[^.]*(못해요|않아요)|뿐, |있지 않고|없고, |은 따로/g
    const EN_CONTRAST = /, not |\bnot [^.]*, but\b|\bIt'?s not\b[^.]*—|doesn't mean|\b(doesn't|isn't|don't)\b[^.]*\.\s+(It|They)\b|isn't the only|\bonly\b[^.]*\.\s+[A-Z][^.]*\bis the\b|is one thing/g
    const contrastSteps = (lang: 'ko' | 'en', re: RegExp) =>
      lesson.steps.flatMap((s, i) => [...s.body, ...(s.callout ? [s.callout.text] : [])].flatMap((t) => (plain(t[lang]).match(re) ?? []).map(() => i + 1)))
    for (const lang of LANGS) {
      const hits = [...new Set(contrastSteps(lang, lang === 'ko' ? KO_CONTRAST : EN_CONTRAST))]
      expect(hits, lang).toEqual([])
    }
    expect(step(1).callout!.kind).toBe('insight')
    for (const t of [...prose('ko'), ...prose('en')]) expect(t.replace(/"[^"]*"/g, '""'), t).not.toMatch(/\?/)
  })

  it('모델 · 챗봇을 사람처럼 쓰지 않는다, 쓰지 않는 말이 없다', () => {
    // 목표의 "~것을 알아요"는 배우는 사람의 일이라 본문 · 콜아웃만 본다
    for (const t of prose('ko')) expect(t, t).not.toMatch(/(모델|챗봇)[이은가는의][^.]*(알아요|기억해요|판단|정해요|마음|믿어요|생각|이해|헷갈려)/)
    for (const t of screenText('ko')) {
      expect(t, t).not.toMatch(/셈이에요|셈이죠|사실상|결국|핵심은|마법|알아서|스스로|그것|는 것이에요/)
    }
    for (const t of screenText('en')) {
      expect(t, t).not.toMatch(/\b(model|chatbot) (knows|remembers|wants|understands|feels|believes|thinks|decides|gets confused)\b/i)
      expect(t, t).not.toMatch(/\blet'?s\b|\bdive\b|\bcrucial\b|\bessentially\b|\bmagic|\bsimply\b/i)
      expect(t, t).not.toMatch(/[‘’“”]/)
    }
  })

  it('한 개념에 한 이름: 청크(풀이 "문서를 나눈 조각" 말고는 조각 · 덩어리 · 자르기 없음), 평가 세트(테스트 세트 · 벤치마크 없음), 저장소(벡터 DB · 색인 없음). "검색"은 1단계 풀이 "검색 증강 생성(RAG)" 한 번만', () => {
    // 다음 레슨의 제목("벡터 검색")은 이름이라 빼고 본다
    const title = (lang: 'ko' | 'en') => `"${NEXT_READY.title[lang]}`
    // 청크를 처음 풀이하는 말 "문서를 나눈 조각"(1단계 본문과 첫 목표)은 빼고 본다
    const ko = screenText('ko').map((t) => t.split(title('ko')).join('"').split('문서를 나눈 조각을 청크라고').join('청크라고'))
    const en = screenText('en').map((t) => t.split(title('en')).join('"'))
    for (const t of ko) expect(t, t).not.toMatch(/조각|덩어리|자르|잘라|잘린|테스트 세트|벤치마크|벡터 ?DB|색인/)
    for (const t of en) expect(t, t).not.toMatch(/\bpieces?\b|\bslices?\b|\btest set|\bbenchmark|vector (DB|database)|\bindex/i)
    // RAG 풀이는 이름 그대로 옮긴 말이라 하나만 둔다. 나머지에서 챗봇이 하는 일은 늘 "가져오기"다
    const koSearch = ko.flatMap((t) => t.match(/검색[^\s)]*/g) ?? [])
    expect(koSearch).toEqual(['검색'])
    expect(ko.join(' ')).toContain('검색 증강 생성(RAG)')
    const enRetrieve = en.flatMap((t) => t.match(/retriev\w*|\bsearch\w*/gi) ?? [])
    expect(enRetrieve).toEqual(['retrieval'])
    expect(en.join(' ')).toContain('retrieval-augmented generation (RAG)')
    expect(bodyOf(1)).toContain('검색 증강 생성(RAG)')
    // 영어 평가 세트는 늘 eval set
    expect(en.join(' ')).not.toMatch(/evaluation set|test questions? set/i)
    expect(en.join(' ')).toContain('eval set')
    // 개발자 과정의 영어 이름은 한 가지로 쓴다
    for (const t of en) expect(t, t).not.toMatch(/builder path|builders' path|Builder path/i)
  })

  it('따옴표로 든 말과 수 바로 뒤에 받침 따라 바뀌는 조사가 없다(9 ~ 18강과 같은 규칙. 수가 바뀌면 조사가 틀린다)', () => {
    // 레슨 제목은 온전한 이름이라 조사를 붙여도 되지만(글쓰기 2절), 이 레슨은 제목 뒤에도 "에서" · "예요"만 쓴다
    const texts = lesson.steps
      .flatMap((s) => [s.title, ...s.body, ...(s.callout ? [s.callout.text] : []), ...(s.changes ?? []), ...(s.forBuilders ? [s.forBuilders] : [])])
      .concat(['200', '400', '800'].map((v) => sizeView(v).announce))
      .map((t) => plain(t.ko))
    const quoted = texts.flatMap((t) => [...t.matchAll(/"[^"]+"[이가을를은는의와과로도만]/g)].map((m) => t.slice(Math.max(0, m.index! - 8), m.index! + m[0].length + 4)))
    expect(quoted).toEqual([])
    const numbers = texts.flatMap((t) => [...t.matchAll(/\d(이에요|예요|이고|과|와|으로|로|을|를|은|는|이|가)(?=[\s.,)]|$)/g)].map((m) => t.slice(Math.max(0, m.index! - 12), m.index! + 6)))
    expect(numbers).toEqual([])
  })

  it('개발자 노트 상자는 모든 단계에, 목표는 2 · 3 · 5 · 7 · 8단계', () => {
    expect(lesson.steps.every((s) => !!s.forBuilders)).toBe(true)
    expect(lesson.goals!.map((g) => g.step)).toEqual([2, 3, 5, 7, 8])
    // 6단계: 겹침의 한계와 앞뒤 청크를 함께 가져오는 방법
    expect(step(6).forBuilders!.ko).toContain('겹침보다 긴 문단이나 표는 겹쳐도 끊기고')
    expect(step(6).forBuilders!.ko).toContain('앞뒤 청크를 함께 가져오는')
    // 2단계: 작은 문서는 통째로 넣는 편이 나을 수 있으니 재 보고 고른다
    expect(step(2).forBuilders!.ko).toContain('통째로 넣는 편이 나을 수 있어요')
  })
})
