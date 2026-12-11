// 15강의 수(설계 docs/lessons/15-tool-use.md 3절). 토큰 수 · 읽는 양 · 기다림 · 날짜를 표와 견준다
import { describe, expect, it } from 'vitest'
import { arrivalDay, dayLong, STORY_DATE } from './reasoning'
import { DATES } from './training'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { CASES, caseOf, firstWordsOf, GUESS, ORDER_DAY, readsOf, RESULTS, stripTotalOf, TOOL_TOKENS, TOOLS, tripsOf, waitOf, WEEK } from './tools'

describe('15강 — 도구 쓰기의 수', () => {
  it('토큰 수(두 언어 같다)', () => {
    expect(TOOL_TOKENS).toMatchObject({ tag: 3, notes: 200, today: 10, question: 20, call: 20, result: 40, answer: 30 })
    expect([TOOLS.order.tokens, TOOLS.stock.tokens]).toEqual([60, 60])
    expect(TOOL_TOKENS.descriptions).toBe(120)
    expect([TOOLS.order.run, TOOLS.stock.run]).toEqual([0.5, 0.3])
    expect(WEEK).toEqual({ asked: 200, orders: 80 })
  })

  it('경우 다섯: 도구 없음 · 주문 도착 · 환불 기간 · 도착 + 재고 · 날짜 없음', () => {
    expect(Object.keys(CASES)).toEqual(['none', 'order', 'refund', 'both', 'guess'])
    expect(CASES.both.calls).toEqual(['order', 'stock'])
    expect(CASES.refund.calls).toEqual([])
    expect(CASES.guess.today).toBe(false)
    expect(CASES.none.tools).toBe(false)
  })

  it('띠의 합(이름표 포함): 269 · 455 · 369 · 535 · 405', () => {
    expect(['none', 'order', 'refund', 'both', 'guess'].map((id) => stripTotalOf(caseOf(id as keyof typeof CASES)))).toEqual([269, 455, 369, 535, 405])
  })

  it('모델이 읽는 양: 처음 읽기 · 다시 읽기', () => {
    expect(readsOf(CASES.none)).toEqual([239])
    expect(readsOf(CASES.order)).toEqual([359, 425])
    expect(readsOf(CASES.refund)).toEqual([349])
    expect(readsOf(CASES.both)).toEqual([374, 490])
    expect(readsOf(CASES.guess)).toEqual([349, 390])
  })

  it('왕복 · 기다림 · 첫 글자까지: 기다림 = 0.4 × 왕복 + (요청서 + 답) ÷ 50 + 도구 실행(함께 실행하면 긴 쪽)', () => {
    expect(FIRST_WAIT).toBe(0.4)
    expect(WRITE_SPEED).toBe(50)
    expect(['none', 'order', 'refund', 'both', 'guess'].map((id) => tripsOf(CASES[id as keyof typeof CASES]))).toEqual([1, 2, 1, 2, 2])
    expect(['none', 'order', 'refund', 'both', 'guess'].map((id) => waitOf(CASES[id as keyof typeof CASES]))).toEqual([1.0, 2.3, 0.8, 3.0, 2.0])
    expect(['none', 'order', 'both'].map((id) => firstWordsOf(CASES[id as keyof typeof CASES]))).toEqual([0.4, 1.7, 2.1])
  })

  it('날짜: 주문한 날은 오늘 − 1(12월 10일), 도착 예정은 열두 번째 레슨의 배송 규칙대로 센 날(12일 토요일)', () => {
    expect(ORDER_DAY).toBe(STORY_DATE.day - 1)
    expect(arrivalDay({ day: ORDER_DAY, hour: 16, jeju: false })).toBe(12)
    expect(RESULTS.order.ko).toContain(`12월 12일 ${dayLong(12).ko} 도착 예정`)
    expect(RESULTS.order.ko).toContain(`12월 ${ORDER_DAY}일 오후 4시 주문`)
    expect(RESULTS.order.ko).toContain(`12월 ${STORY_DATE.day}일 보냄`)
  })

  it('짐작한 날짜는 여덟 번째 레슨의 배운 시점(3월) 언저리이고, 그날의 주문은 없다', () => {
    expect(GUESS.ko.startsWith(DATES.cutoff.ko)).toBe(true)
    expect(GUESS.en.startsWith(DATES.cutoff.en)).toBe(true)
    expect(RESULTS.none.ko).toBe(`${GUESS.ko} 주문 없음`)
  })
})
