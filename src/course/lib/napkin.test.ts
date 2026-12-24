// 30강 어림 계산의 숫자(설계 docs/lessons/30-napkin-math.md 3절)
import { describe, expect, it } from 'vitest'
import { ANSWER_TOKENS, big, CALL_TOKENS, CUTS, evenPerSecond, FIRST_GUESS, LEVELS, monthOf, NOW, PRICE, QUESTIONS, READ_TOKENS, RUSH, rushOf, SECONDS } from './napkin'
import { FIRST_WAIT, READ, WRITE_SPEED } from './shop'
import { TOOL_TOKENS } from './tools'

describe('어림 계산: 숫자', () => {
  it('요청 하나는 첫 레슨의 값을 쓴다: 읽기 1,200토큰, 쓰기 40토큰, 1.2초. 도구 호출은 도구 레슨의 20토큰', () => {
    expect([READ_TOKENS, ANSWER_TOKENS]).toEqual([1200, 40])
    expect(SECONDS).toBeCloseTo(1.2)
    expect(READ_TOKENS).toBe(READ)
    expect(SECONDS).toBe(FIRST_WAIT + ANSWER_TOKENS / WRITE_SPEED)
    expect(CALL_TOKENS).toBe(TOOL_TOKENS.call)
    expect(PRICE).toEqual({ read: 2, write: 10 })
  })

  it('질문마다 한 번: 360 + 60 = 420달러. 토큰 하나는 쓰기가 5배, 비용은 읽기가 6배', () => {
    expect(FIRST_GUESS).toEqual({ perDay: 5000, requests: 150_000, readTokens: 180_000_000, writeTokens: 6_000_000, readCost: 360, writeCost: 60, cost: 420 })
    expect(PRICE.write / PRICE.read).toBe(5)
    expect(FIRST_GUESS.readCost / FIRST_GUESS.writeCost).toBe(6)
  })

  it('도구를 쓰는 질문은 두 번: 하루 7,500개, 540 + 75 = 615달러', () => {
    expect(NOW).toEqual({ perDay: 7500, requests: 225_000, readTokens: 270_000_000, writeTokens: 7_500_000, readCost: 540, writeCost: 75, cost: 615 })
  })

  it('몰리는 1분: 요청 600개, 1초에 10개, 12개가 겹친다. 고르게 오면 1초에 0.1개도 안 된다', () => {
    expect(RUSH).toEqual({ questions: 400, perMinute: 600, perSecond: 10, atOnce: 12 })
    expect(evenPerSecond(NOW.perDay)).toBeLessThan(0.1)
    expect(evenPerSecond(NOW.perDay)).toBeGreaterThan(0.08)
  })

  it('하루 질문 수를 바꾸면 비용은 같은 배로 는다. 달러는 모두 정수', () => {
    expect(LEVELS.map((questions) => [questions, monthOf({ questions }).cost, rushOf({ questions }).atOnce])).toEqual([
      [1000, 123, 3],
      [5000, 615, 12],
      [20_000, 2460, 48],
      [100_000, 12_300, 240],
    ])
    for (const questions of LEVELS) {
      const m = monthOf({ questions })
      for (const v of [m.readCost, m.writeCost, m.cost]) expect(Number.isInteger(v), `${questions}`).toBe(true)
      expect(m.cost / NOW.cost).toBeCloseTo(questions / QUESTIONS)
    }
  })

  it('줄이기: 읽는 글 반은 270달러, 답 반은 30달러가 준다', () => {
    expect(CUTS.now.cost).toBe(NOW.cost)
    expect([CUTS.read.cost, CUTS.answer.cost]).toEqual([345, 585])
  })

  it('큰 수는 두 언어로: 1억 8,000만 / 180 million, 55억 5,000만 / 5.55 billion', () => {
    expect(big(180_000_000)).toEqual({ ko: '1억 8,000만', en: '180 million' })
    expect(big(6_000_000)).toEqual({ ko: '600만', en: '6 million' })
    expect(big(277_500_000)).toEqual({ ko: '2억 7,750만', en: '277.5 million' })
    expect(big(5_550_000_000)).toEqual({ ko: '55억 5,000만', en: '5.55 billion' })
    expect(big(200_000_000)).toEqual({ ko: '2억', en: '200 million' })
    expect(big(180_000_000, 'short').en).toBe('180M')
    expect(big(5_550_000_000, 'short').en).toBe('5.55B')
  })
})
