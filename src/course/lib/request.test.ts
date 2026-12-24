import { describe, expect, it } from 'vitest'
import { DATES } from './training'
import {
  ANSWERS,
  ASK_FIRST,
  FIRST_WORDS,
  infoGiven,
  OMIT,
  OMIT_ANSWERS,
  PIECE_TOKENS,
  PIECES,
  QUESTIONS,
  reAsks,
  REQUEST,
  requestLength,
  RESTART,
  STAGES,
} from './request'

describe('10강의 수: 설계 3절의 표', () => {
  it('조각: 부탁 9 · 사실 24 · 목적 14 · 읽는 사람 13 · 형식 15 · 가게 이야기 300', () => {
    expect(PIECE_TOKENS).toEqual({ ask: 9, facts: 24, goal: 14, reader: 13, format: 15, story: 300 })
    expect(PIECES).toEqual(['facts', 'goal', 'reader', 'format'])
  })

  it('프롬프트 길이: 9 → 33 → 60 → 75 → 375', () => {
    expect(STAGES.map((s) => requestLength(s))).toEqual([9, 33, 60, 75, 375])
  })

  it('넣은 정보 0 → 1 → 3 → 4 → 4, 수정 요청 4 → 3 → 1 → 0 → 1(빠진 정보 하나에 한 번, 가게 이야기가 끼어든 답에 한 번)', () => {
    expect(STAGES.map((s) => infoGiven(s))).toEqual([0, 1, 3, 4, 4])
    expect(STAGES.map((s) => reAsks(s))).toEqual([4, 3, 1, 0, 1])
  })

  it('7단계 하나씩 빼기: 없음 75 · 4 · 0, 사실 51 · 3 · 1, 목적 61, 읽는 사람 62, 형식 60', () => {
    expect(OMIT).toEqual(['none', 'facts', 'goal', 'reader', 'format'])
    const nums = OMIT.map((o) => {
      const s = { pieces: PIECES.filter((p) => p !== o) }
      return [requestLength(s), infoGiven(s), reAsks(s)]
    })
    expect(nums).toEqual([
      [75, 4, 0],
      [51, 3, 1],
      [61, 3, 1],
      [62, 3, 1],
      [60, 3, 1],
    ])
  })

  it('답: A 7문장 180 · B 7문장 170 · C 4문장 70 · D 2문장 30 · E 3문장 42, 빼기의 답은 없음 = D, 형식 = C', () => {
    expect(Object.fromEntries(Object.entries(ANSWERS).map(([k, a]) => [k, [a.sentences, a.tokens]]))).toEqual({
      A: [7, 180],
      B: [7, 170],
      C: [4, 70],
      D: [2, 30],
      E: [3, 42],
    })
    expect(OMIT_ANSWERS.none).toBe(ANSWERS.D)
    expect(OMIT_ANSWERS.format).toBe(ANSWERS.C)
  })

  it('답의 문장 수는 글의 문장 수와 같다(두 언어 모두)', () => {
    const count = (t: string) => t.split(/(?<=[.?!])\s+/).filter(Boolean).length
    for (const a of [...Object.values(ANSWERS), ...Object.values(OMIT_ANSWERS)]) {
      expect(count(a.text.ko)).toBe(a.sentences)
      expect(count(a.text.en)).toBe(a.sentences)
    }
  })

  it('날짜는 8강의 DATES에서: A와 "사실을 뺀 답"은 틀린 날(12월 23일), 나머지는 마감(12월 19일)과 다시 보내는 날(1월 2일)', () => {
    expect(RESTART).toEqual({ ko: '1월 2일', en: 'January 2', short: 'Jan 2' })
    expect(ANSWERS.A.text.ko).toContain(DATES.wrong.ko)
    expect(ANSWERS.A.text.en).toContain(DATES.wrong.en)
    expect(OMIT_ANSWERS.facts.text.ko).toContain(DATES.wrong.ko)
    expect(OMIT_ANSWERS.facts.text.en).toContain(DATES.wrong.short)
    for (const a of [ANSWERS.B, ANSWERS.C, ANSWERS.D, ANSWERS.E, OMIT_ANSWERS.goal, OMIT_ANSWERS.reader]) {
      expect(a.text.ko).toContain(DATES.deadline.ko)
      expect(a.text.ko).toContain(RESTART.ko)
    }
    expect(REQUEST.facts.ko).toContain(DATES.deadline.ko)
    expect(REQUEST.facts.en).toContain(DATES.deadline.en)
    expect(REQUEST.facts.en).toContain(RESTART.en)
  })

  it('3단계 첫 단어 후보: 41 · 26 · 12 · 4(그 밖 17) / 44 · 22 · 13 · 4, 합은 100을 넘지 않는다', () => {
    expect(FIRST_WORDS.map((w) => w.pct.ko)).toEqual([41, 26, 12, 4])
    expect(FIRST_WORDS.map((w) => w.pct.en)).toEqual([44, 22, 13, 4])
    for (const lang of ['ko', 'en'] as const) expect(FIRST_WORDS.reduce((a, w) => a + w.pct[lang], 0)).toBeLessThanOrEqual(100)
    expect(100 - FIRST_WORDS.reduce((a, w) => a + w.pct.ko, 0)).toBe(17)
  })

  it('9단계: 먼저 물어보게 하는 부탁은 20토큰이고, 질문 셋은 사실·읽는 사람·형식을 묻고 목적은 묻지 않는다', () => {
    expect(ASK_FIRST.tokens).toBe(20)
    expect(QUESTIONS.map((q) => q.gap)).toEqual(['facts', 'reader', 'format'])
  })
})
