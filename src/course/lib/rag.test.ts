// 22강 lib: 경우 셋의 청크, 토큰, 시간이 21강의 검색과 1강의 예시에서 오는지 확인한다(설계 3절, 12절)
import { describe, expect, it } from 'vitest'
import { CITE, WHY_NAME } from './checking'
import { HEADER_TOKENS, INSTRUCTION_TOKENS } from './chunks'
import { partsOf, QUESTION_TERMS, runPipeline } from './hybrid'
import {
  CASE_IDS,
  CITE_TOKENS,
  CUE_TOKENS,
  FETCH_MORE,
  NEEDED,
  QUESTION_TOKENS,
  RAG_ANSWER,
  RAG_ANSWER_TOKENS,
  RAW_TERMS,
  READ_MS,
  REWRITE_MS,
  REWRITTEN,
  ragCite,
  ragRun,
  SPAN,
  TAG_TOKENS,
  timelineRows,
  TL_ROWS,
  WHY_PART,
  WRITE_MS_PER_TOKEN,
} from './rag'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { fetchedTokens, NAMED, VECTOR_EVAL } from './vectors'

const dot = (id: string) => NAMED.find((d) => d.id === id)!

describe('22강 lib: 경우 셋', () => {
  it('가져온 청크는 21강 runPipeline의 final 앞 n개다', () => {
    expect(ragRun('full').fetched).toEqual(['A', 'D', 'C'])
    expect(ragRun('noRerank').fetched).toEqual(['B', 'C', 'A'])
    expect(ragRun('more').fetched).toEqual(['B', 'C', 'A', 'E', 'D', 'H'])
    expect(ragRun('full').fetched).toEqual(runPipeline({ q: 'wide', parts: partsOf('all') }).final.slice(0, 3))
    expect(ragRun('more').fetched).toEqual(runPipeline({ q: 'wide', parts: partsOf('both') }).final.slice(0, FETCH_MORE))
  })

  it('재현율 · 답에 쓴 청크(필요한 청크는 겨울 신발 질문의 A · D)', () => {
    expect(NEEDED).toEqual(VECTOR_EVAL[0].needed)
    expect(CASE_IDS.map((id) => ragRun(id).recall)).toEqual([1, 0.5, 1])
    expect(CASE_IDS.map((id) => ragRun(id).usedNeeded)).toEqual([2, 1, 1])
  })

  it('쓴 청크 ⊆ 가져온 청크. more에서 D는 다섯째이고 가져온 6개 가운데 넷은 필요한 청크가 아니다', () => {
    for (const id of CASE_IDS) for (const u of ragRun(id).used) expect(ragRun(id).fetched).toContain(u)
    const more = ragRun('more')
    expect(more.fetched.indexOf('D')).toBe(4)
    expect(more.fetched.filter((c) => !NEEDED.includes(c))).toHaveLength(4)
  })

  it('가져온 양 · 읽는 글 · 답 · 띠의 합', () => {
    expect(CASE_IDS.map((id) => ragRun(id).fetchedTokens)).toEqual([380, 430, 840])
    for (const id of CASE_IDS) expect(ragRun(id).fetchedTokens).toBe(fetchedTokens(ragRun(id).fetched.map(dot)))
    expect(CASE_IDS.map((id) => ragRun(id).chunkSegment.reduce((a, b) => a + b, 0))).toEqual([360, 410, 820])
    expect(ragRun('more').chunkSegment).toEqual([170, 120, 120, 120, 120, 170])
    expect(CASE_IDS.map((id) => ragRun(id).readTokens)).toEqual([424, 474, 884])
    expect(CASE_IDS.map((id) => ragRun(id).answerTokens)).toEqual([60, 30, 30])
    expect(CASE_IDS.map((id) => ragRun(id).stripTotal)).toEqual([484, 504, 914])
    expect(TAG_TOKENS * 3 + CUE_TOKENS + 360 + QUESTION_TOKENS).toBe(424)
    expect(CUE_TOKENS).toBe(INSTRUCTION_TOKENS + CITE.cue.tokens)
    expect(CITE_TOKENS).toBe(CITE.tag)
    expect(HEADER_TOKENS).toBe(20)
  })

  it('시간: 다듬기 300 · 검색 = 21강 run.ms(정수로) · 읽기 400 · 쓰기 = 답 × 20', () => {
    expect(REWRITE_MS).toBe(300)
    expect(READ_MS).toBe(FIRST_WAIT * 1000)
    expect(WRITE_MS_PER_TOKEN).toBe(1000 / WRITE_SPEED)
    expect(CASE_IDS.map((id) => ragRun(id).ms)).toEqual([
      { rewrite: 300, search: 350, read: 400, write: 1200 },
      { rewrite: 300, search: 250, read: 400, write: 600 },
      { rewrite: 300, search: 250, read: 400, write: 600 },
    ])
    // 21강의 검색 시간은 소수(벡터 검색 250.016)라 반올림한다
    expect(Math.round(runPipeline({ q: 'wide', parts: partsOf('all') }).ms)).toBe(350)
    expect(CASE_IDS.map((id) => ragRun(id).total)).toEqual([2250, 1550, 1550])
    expect(CASE_IDS.map((id) => ragRun(id).firstToken)).toEqual([1050, 950, 950])
    for (const id of CASE_IDS) expect(Number.isInteger(ragRun(id).total)).toBe(true)
  })

  it('7 · 8단계: 전체 · 답 · 답에 쓴 청크가 같고 재현율만 다르다', () => {
    const a = ragRun('noRerank')
    const b = ragRun('more')
    expect([a.total, a.answer, a.usedNeeded]).toEqual([b.total, b.answer, b.usedNeeded])
    expect(a.recall).not.toBe(b.recall)
  })

  it('7단계의 줄어든 700 = 검색 100 + 쓰기 600', () => {
    const f = ragRun('full')
    const n = ragRun('noRerank')
    expect(f.total - n.total).toBe(700)
    expect(f.ms.search - n.ms.search).toBe(100)
    expect(f.ms.write - n.ms.write).toBe(600)
  })

  it('타임라인: 줄 넷, 막대는 앞 막대 끝에서 시작하고 마지막 끝 = 전체 ≤ SPAN, 막대 글자 = 길이', () => {
    for (const id of CASE_IDS) {
      const rows = timelineRows({ id })
      expect(rows.map((r) => r.id)).toEqual([...TL_ROWS])
      let at = 0
      for (const r of rows) {
        const b = r.bars[0]
        expect(b.from).toBe(at)
        expect(b.label!.ko).toBe((b.to - b.from).toLocaleString('en-US'))
        at = b.to
      }
      expect(at).toBe(ragRun(id).total)
      expect(at).toBeLessThanOrEqual(SPAN)
    }
    const two = timelineRows({ id: 'full', upTo: 'search' })
    expect(two.map((r) => r.bars.length)).toEqual([1, 1, 0, 0])
    expect(timelineRows({ id: 'full', mark: true })[3].mark?.at).toBe(1050)
  })

  it('단어: 마지막 말에는 winter가 없고 다듬은 질문에는 있다', () => {
    expect(RAW_TERMS).not.toContain('winter')
    expect(QUESTION_TERMS.wide).toContain('winter')
    expect(REWRITTEN).toEqual(VECTOR_EVAL[0].ask)
  })

  it('출처 표시: 14강 citeName 형식("상품: 이름"), 대괄호 안 빈칸은 U+00A0', () => {
    expect(ragCite('A')).toEqual({ ko: '[상품: 스노 부츠]', en: '[Product: Snow boots]' })
    expect(ragCite('D').ko).toBe('[상품: 패딩 슬립온]')
  })

  it('답: 맞는 답은 출처 표시 둘(A · D), 빠진 답은 한 문장 · 출처 표시 하나(A), 토큰 40 · 20', () => {
    expect(RAG_ANSWER_TOKENS).toEqual({ right: 40, missing: 20 })
    expect(RAG_ANSWER.right.cites).toEqual(['A', 'D'])
    expect(RAG_ANSWER.missing.cites).toEqual(['A'])
    for (const lang of ['ko', 'en'] as const) {
      expect(RAG_ANSWER.missing.text[lang].match(/\[/g)).toHaveLength(1)
      expect(RAG_ANSWER.missing.text[lang].match(/[.]/g)).toHaveLength(1)
      expect(RAG_ANSWER.right.text[lang]).toContain(ragCite('D')[lang])
    }
    expect(ragRun('full').used).toEqual(RAG_ANSWER.right.cites)
    expect(ragRun('more').used).toEqual(RAG_ANSWER.missing.cites)
  })

  it('9단계 표의 키가 14강 틀린 이유 다섯과 같다', () => {
    expect(Object.keys(WHY_PART).sort()).toEqual(Object.keys(WHY_NAME).sort())
  })
})
