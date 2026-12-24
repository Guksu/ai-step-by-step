// 17강의 수(설계 docs/lessons/17-what-not-to-share.md 3절). 토큰 수, 읽는 글, 띠, 가린 항목, 기록 묶음, 지우는 날을 표와 비교한다
import { describe, expect, it } from 'vitest'
import { AGENT_TOKENS } from './agent'
import {
  ASKED,
  CASES,
  deleteDay,
  logCount,
  logTokensOf,
  maskedCount,
  MASK_TEXT,
  NUMBERS,
  PRIVACY_TOKENS,
  QUESTION_A,
  QUESTION_B,
  ANSWER_B,
  ANSWER_B_OFF,
  readOf,
  RETENTION_DAYS,
  stripTotalOf,
  TODAY_LINE_17,
} from './privacy'
import { REFUND_ANSWER, STORY_DATE } from './index'
import { TODAY_LINE } from './tools'

describe('17강: 무엇을 넣으면 안 되나의 수', () => {
  it('토큰 수(두 언어 같다): 설정 부분은 16강과 같은 챗봇(안내 200 · 오늘 날짜 10 · 도구 설명 180)', () => {
    expect(PRIVACY_TOKENS).toEqual({ tag: 3, notes: 200, today: 10, descriptions: 180, question: { a: 30, b: 26 }, phone: 8, card: 12, masked: 3, answer: { a: 40, b: 25 } })
    expect(PRIVACY_TOKENS.notes + PRIVACY_TOKENS.today + PRIVACY_TOKENS.descriptions).toBe(AGENT_TOKENS.notes + AGENT_TOKENS.today + AGENT_TOKENS.descriptions)
  })

  it('읽는 글 = 이름표 셋 + 설정 390 + 고객 부분: 끔 449 · 켬 435 · 다른 고객 428', () => {
    expect(readOf(CASES.aOff)).toBe(449)
    expect(readOf(CASES.aOn)).toBe(435)
    expect(readOf(CASES.bOn)).toBe(428)
    expect(readOf(CASES.bOff)).toBe(433)
  })

  it('띠 = 읽는 글 + 답(답 전이면 읽는 글): 489 · 475 · 435 · 453', () => {
    expect(stripTotalOf({ c: CASES.aOff, answered: true })).toBe(489)
    expect(stripTotalOf({ c: CASES.aOn, answered: true })).toBe(475)
    expect(stripTotalOf({ c: CASES.aOn, answered: false })).toBe(435)
    expect(stripTotalOf({ c: CASES.bOn, answered: true })).toBe(453)
  })

  it('가린 항목: 켬이면 번호마다 하나(A 2 · B 1), 끔이면 0', () => {
    expect([CASES.aOff, CASES.aOn, CASES.bOn, CASES.bOff].map(maskedCount)).toEqual([0, 2, 1, 0])
  })

  it('기록 묶음 = 적는 글 ÷ 10: 고객 부분 + 답(끔 90 → 9 · 켬 76 → 8), 답 전 고객 부분(36 → 4), 답만(40 → 4)', () => {
    expect(logTokensOf({ c: CASES.aOff, part: 'all' })).toBe(90)
    expect(logTokensOf({ c: CASES.aOn, part: 'all' })).toBe(76)
    expect(logTokensOf({ c: CASES.aOn, part: 'customer' })).toBe(36)
    expect(logTokensOf({ c: CASES.aOn, part: 'answer' })).toBe(40)
    expect([90, 76, 36, 40].map(logCount)).toEqual([9, 8, 4, 4])
  })

  it('대화 기록은 30일: 12월 11일 오후 4시에 받은 글은 1월 10일에 지운다(날짜는 달력으로 계산한다)', () => {
    expect(RETENTION_DAYS).toBe(30)
    expect(ASKED).toEqual({ year: STORY_DATE.year, month: 12, day: STORY_DATE.day, hour: 16 })
    const d = new Date(Date.UTC(ASKED.year, ASKED.month - 1, ASKED.day + RETENTION_DAYS))
    expect(deleteDay()).toEqual({ month: d.getUTCMonth() + 1, day: d.getUTCDate() })
    expect(deleteDay()).toEqual({ month: 1, day: 10 })
  })

  it('오늘 날짜는 15강의 줄과 형식이 같고 시각만 이 레슨의 오후 4시로 다르다', () => {
    expect(TODAY_LINE_17.ko).toBe('오늘: 12월 11일 금요일 오후 4시')
    expect(TODAY_LINE_17.en).toBe('Today: Friday, December 11, 4 p.m.')
    expect(TODAY_LINE_17.ko.replace('4시', '3시')).toBe(TODAY_LINE.ko)
  })

  it('번호 예시는 실제로 쓰이지 않는 번호(가운데 0000)이고, 질문 글에 번호가 그대로 들어간다', () => {
    expect(NUMBERS).toEqual({ phoneA: '010-0000-1234', card: '1234-5678-9012-3456', phoneB: '010-0000-5678' })
    expect(QUESTION_A.ko).toContain(NUMBERS.phoneA)
    expect(QUESTION_A.ko).toContain(NUMBERS.card)
    expect(QUESTION_A.en).toContain(NUMBERS.card)
    expect(QUESTION_B.ko).toContain(NUMBERS.phoneB)
    expect(QUESTION_B.en).toContain(NUMBERS.phoneB)
  })

  it('답 A는 첫 레슨의 답 그대로, 답 B는 메모 안에 바꿔 넣은 글자가 그대로 남고, 끄면 그 자리에 번호가 들어간다', () => {
    expect(CASES.aOn.answer).toBe(PRIVACY_TOKENS.answer.a)
    expect(REFUND_ANSWER.ko.startsWith('받은 날부터 7일 안에')).toBe(true)
    expect(ANSWER_B.ko).toContain(MASK_TEXT.phone.ko)
    expect(ANSWER_B.en).toContain(MASK_TEXT.phone.en)
    expect(ANSWER_B_OFF.ko).toBe(ANSWER_B.ko.replace(MASK_TEXT.phone.ko, NUMBERS.phoneB))
    expect(ANSWER_B_OFF.en).toBe(ANSWER_B.en.replace(MASK_TEXT.phone.en, NUMBERS.phoneB))
    expect(MASK_TEXT).toEqual({ phone: { ko: '[전화번호]', en: '[phone number]' }, card: { ko: '[카드 번호]', en: '[card number]' } })
  })
})
