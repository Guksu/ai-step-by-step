// 19강의 수(설계 docs/lessons/19-chunking.md 3절). 절, 문장 자리, 나누는 방법, 끊긴 끝, 가져온 청크, 맞힌 질문, 가져온 양을 표와 비교한다
import { describe, expect, it } from 'vitest'
import {
  badEnds,
  brokenUnits,
  CHUNK_METHODS,
  chunksOf,
  EVAL_SET,
  FAQ_TOKENS,
  fetchedOf,
  fetchedTokens,
  HEADER_TOKENS,
  INSTRUCTION_TOKENS,
  OTHERS,
  rightOf,
  scoreOf,
  sectionOf,
  SECTIONS,
  spansOf,
  storedOf,
  STORE,
  STORY_19,
  unitsOf,
  type ChunkMethod,
} from './chunks'
import { MATERIALS } from './material'

const ids = (m: ChunkMethod, q: string) => fetchedOf({ method: m, q }).faq.map((c) => c.id)

describe('19강: 문서 쪼개기의 수', () => {
  it('자주 묻는 질문 2,000토큰은 절 여덟, 자리가 이어지고 표는 사이즈 표 하나', () => {
    expect(FAQ_TOKENS).toBe(MATERIALS.faq.tokens)
    expect(SECTIONS.map((s) => s.tokens)).toEqual([220, 260, 200, 400, 200, 240, 240, 240])
    let at = 0
    for (const s of SECTIONS) {
      expect(s.from).toBe(at)
      at += s.tokens
      expect(s.to).toBe(at)
    }
    expect(at).toBe(FAQ_TOKENS)
    expect(SECTIONS.filter((s) => s.table).map((s) => s.id)).toEqual(['sizes'])
  })

  it('문장 자리: 절마다 문장이 절을 빈틈없이 덮고, 표는 통째로 한 단위', () => {
    const units = unitsOf()
    let at = 0
    for (const u of units) {
      expect(u.from, `${u.from}`).toBe(at)
      expect(u.to).toBeGreaterThan(u.from)
      at = u.to
    }
    expect(at).toBe(FAQ_TOKENS)
    expect(units.filter((u) => u.kind === 'table')).toEqual([{ from: 680, to: 1080, kind: 'table' }])
    // 사은품 문장은 400토큰째를 가로지른다(앞 절반과 뒤 절반)
    expect(units).toContainEqual({ from: STORY_19.span[0], to: STORY_19.span[1], kind: 'sentence' })
    expect(STORY_19.span[0] < 400 && STORY_19.span[1] > 400).toBe(true)
  })

  it('나누는 방법 여섯: 청크 수 10 · 5 · 3 · 6 · 8 · 8, 겹침은 350마다 시작, 제목은 절과 같다', () => {
    expect(CHUNK_METHODS).toEqual(['fixed200', 'fixed400', 'fixed800', 'overlap', 'headings', 'headers'])
    expect(CHUNK_METHODS.map((m) => chunksOf(m).length)).toEqual([10, 5, 3, 6, 8, 8])
    expect(chunksOf('overlap').map((c) => [c.from, c.to])).toEqual([
      [0, 400],
      [350, 750],
      [700, 1100],
      [1050, 1450],
      [1400, 1800],
      [1750, 2000],
    ])
    expect(chunksOf('headings').map((c) => [c.from, c.to])).toEqual(SECTIONS.map((s) => [s.from, s.to]))
    expect(chunksOf('fixed400').map((c) => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5'])
  })

  it('끊긴 끝(문장이나 표 중간): 9 / 10 · 4 / 5 · 2 / 3 · 3 / 6 · 0 / 8 · 0 / 8. 겹침에서 끝내 끊긴 단위는 표 하나', () => {
    expect(CHUNK_METHODS.map((m) => badEnds(chunksOf(m)).length)).toEqual([9, 4, 2, 3, 0, 0])
    expect(badEnds(chunksOf('fixed400'))).toEqual([400, 800, 1200, 1600])
    expect(badEnds(chunksOf('overlap'))).toEqual([400, 750, 1800])
    expect(brokenUnits(chunksOf('overlap'))).toEqual([{ from: 680, to: 1080, kind: 'table' }])
    expect(brokenUnits(chunksOf('fixed400')).length).toBe(4)
  })

  it('괄호: 끊긴 끝은 tone bad, 고정 400의 자리는 절 안의 비율 .69 · .3 · .6 · .33, 겹침은 줄을 번갈아', () => {
    const sp = spansOf('fixed400')
    expect(sp.map((s) => [s.from, s.to])).toEqual([
      ['orders', 'refunds'],
      ['refunds', 'sizes'],
      ['sizes', 'wrapping'],
      ['wrapping', 'cancel'],
      ['cancel', 'returns'],
    ])
    expect(sp.map((s) => (s.toAt === undefined ? 1 : +s.toAt.toFixed(2)))).toEqual([0.69, 0.3, 0.6, 0.33, 1])
    expect(sp.map((s) => s.tone ?? '')).toEqual(['bad', 'bad', 'bad', 'bad', ''])
    expect(spansOf('overlap').map((s) => s.row ?? 0)).toEqual([0, 1, 0, 1, 0, 1])
    expect(spansOf('headings').every((s) => s.from === s.to && s.fromAt === undefined && s.toAt === undefined)).toBe(true)
    for (const m of CHUNK_METHODS) expect(spansOf(m).length).toBeLessThanOrEqual(10)
  })

  it('저장소: 안내, 자주 묻는 질문, 상품, 공지를 합쳐 48,000토큰. 자주 묻는 질문을 저장하는 양은 겹침 2,250 · 머리글 2,160', () => {
    expect(STORE.map((s) => s.id)).toEqual(['notes', 'faq', 'products', 'notices'])
    expect(STORE.reduce((a, s) => a + MATERIALS[s.id].tokens, 0)).toBe(48000)
    expect(CHUNK_METHODS.map(storedOf)).toEqual([2000, 2000, 2000, 2250, 2000, 2160])
    expect(HEADER_TOKENS).toBe(20)
    expect(INSTRUCTION_TOKENS).toBe(20)
  })

  it('가져오기: 질문마다 청크 3개, 자주 묻는 질문의 청크는 질문과 겹치는 단어가 있는 자리(hits)를 품은 것, 나머지는 다른 자료', () => {
    for (const m of CHUNK_METHODS)
      for (const q of EVAL_SET) {
        const f = fetchedOf({ method: m, q: q.id })
        expect(f.faq.length + f.others.length, `${m} ${q.id}`).toBe(3)
        // 자주 묻는 질문 전체가 오는 일은 없다(800에서도 셋째는 다른 자료)
        expect(f.faq.length, `${m} ${q.id}`).toBeLessThan(chunksOf(m).length)
      }
    // 1단계의 질문: 고정 400은 청크 1(앞 절반)만 오고, 뒤 절반이 든 청크 2는 오지 않는다
    expect(ids('fixed400', 'q1')).toEqual(['c1'])
    expect(ids('fixed200', 'q1')).toEqual(['c2'])
    expect(ids('fixed800', 'q1')).toEqual(['c1'])
    expect(ids('overlap', 'q1')).toEqual(['c1', 'c2'])
    expect(ids('headings', 'q1')).toEqual(['c2'])
    // 표: 질문의 단어("사이즈", "미국")는 절 제목과 제목 행에 있다. 그래서 제목 행이 든 청크만 오고, 미국 9 행(900 ~ 920)은 다음 청크에 있다
    const sizes = sectionOf('sizes')
    const q2 = EVAL_SET.find((q) => q.id === 'q2')!
    expect(q2.hits.every((h) => h >= sizes.from && h < sizes.from + 30)).toBe(true)
    expect(ids('fixed400', 'q2')).toEqual(['c2'])
    expect(ids('fixed200', 'q2')).toEqual(['c4'])
    expect(ids('fixed800', 'q2')).toEqual(['c1'])
    expect(ids('overlap', 'q2')).toEqual(['c2'])
    for (const m of ['fixed200', 'fixed400', 'fixed800', 'overlap'] as const)
      expect(fetchedOf({ method: m, q: 'q2' }).faq.some((c) => c.from <= 900 && 920 <= c.to), m).toBe(false)
    // 열 번째 질문: 답에 두 문장(교환은 한 번까지 + 바꿔 받은 상품은 환불 안 됨)이 다 든다. 고정 200은 "그렇게"로 시작하는 청크 4만 와서 앞 문장이 빠진다
    const q10 = EVAL_SET.find((q) => q.id === 'q10')!
    expect(q10.span).toEqual([585, 640])
    expect(ids('fixed200', 'q10')).toEqual(['c4'])
    expect(chunksOf('fixed200')[3]).toMatchObject({ from: 600, to: 800 })
    expect(fetchedOf({ method: 'headings', q: 'q1' }).others).toEqual(['notesRefund', 'productSneakers'])
  })

  it('사은품 문장의 뒤 절반에는 질문과 겹치는 단어가 없어서 뒤 절반이 든 청크가 가까운 3개에 들지 않는다', () => {
    const words = (t: string) => t.replace(/[^가-힣a-z ]/gi, ' ').split(/\s+/).filter((w) => w.length > 1)
    const back = words(STORY_19.backHalf.ko)
    for (const w of words(STORY_19.ask.ko)) for (const b of back) expect(b.includes(w.slice(0, 2)) || w.includes(b.slice(0, 2)), `${w} · ${b}`).toBe(false)
  })

  it('맞힌 질문: 답 문장이 가져온 청크 안에 이어져 있어야 맞다. 4 · 6 · 7 · 8 · 9 · 10', () => {
    expect(CHUNK_METHODS.map(scoreOf)).toEqual([4, 6, 7, 8, 9, 10])
    const wrong = (m: ChunkMethod) => EVAL_SET.filter((q) => !rightOf({ method: m, q: q.id })).map((q) => q.id)
    expect(wrong('fixed200')).toEqual(['q1', 'q2', 'q3', 'q4', 'q6', 'q10'])
    expect(wrong('fixed400')).toEqual(['q1', 'q2', 'q3', 'q6'])
    expect(wrong('fixed800')).toEqual(['q2', 'q3', 'q6'])
    expect(wrong('overlap')).toEqual(['q2', 'q3'])
    expect(wrong('headings')).toEqual(['q3'])
    expect(wrong('headers')).toEqual([])
    // 다섯, 일곱, 여덟, 아홉 번째 질문은 경계에 걸리지 않아서 어느 방법에서도 맞는다
    for (const m of CHUNK_METHODS) for (const q of ['q5', 'q7', 'q8', 'q9']) expect(rightOf({ method: m, q }), `${m} ${q}`).toBe(true)
  })

  it('가져온 양(1단계의 질문): 600 · 1,200 · 2,400 · 1,200 · 500 · 580. 머리글 방법은 머리글 20 × 3 + 지시 20을 더한다', () => {
    expect(CHUNK_METHODS.map((m) => fetchedTokens({ method: m, q: 'q1' }))).toEqual([600, 1200, 2400, 1200, 500, 580])
    expect(OTHERS.notesRefund.tokens + OTHERS.productSneakers.tokens + SECTIONS[1].tokens).toBe(500)
    expect(fetchedTokens({ method: 'headers', q: 'q1' })).toBe(500 + 3 * HEADER_TOKENS + INSTRUCTION_TOKENS)
    // 800은 400보다 하나 더 맞히고 두 배를 가져온다
    expect(scoreOf('fixed800') - scoreOf('fixed400')).toBe(1)
    expect(fetchedTokens({ method: 'fixed800', q: 'q1' })).toBe(2 * fetchedTokens({ method: 'fixed400', q: 'q1' }))
  })

  it('1단계 질문의 답: 고정 200 · 400은 사은품이 빠진 답, 나머지는 맞는 답', () => {
    for (const m of CHUNK_METHODS) expect(rightOf({ method: m, q: 'q1' }), m).toBe(!['fixed200', 'fixed400'].includes(m))
    expect(STORY_19.right.ko).toContain('사은품')
    expect(STORY_19.wrong.ko).not.toContain('사은품')
  })
})
