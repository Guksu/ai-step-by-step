import { describe, expect, it } from 'vitest'
import { keepTop, percentText, reshape, roundPercents, tally } from './sampling'

const FIRST = [0.46, 0.18, 0.14, 0.12, 0.1]
const DIGIT = [0.97, 0.015, 0.01, 0.005]
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('reshape — 새 가능성 ∝ (원래 가능성)^(1 / 무작위 정도)', () => {
  it('1.0이면 그대로, 합은 1', () => {
    const p = reshape({ probs: FIRST, randomness: 1 })
    p.forEach((v, i) => expect(v).toBeCloseTo(FIRST[i], 10))
    expect(sum(reshape({ probs: FIRST, randomness: 0.5 }))).toBeCloseTo(1, 10)
    expect(sum(reshape({ probs: FIRST, randomness: 1.5 }))).toBeCloseTo(1, 10)
  })
  it('0이면 늘 1등만(나머지 0)', () => {
    expect(reshape({ probs: FIRST, randomness: 0 })).toEqual([1, 0, 0, 0, 0])
    expect(reshape({ probs: [0.2, 0.5, 0.3], randomness: 0 })).toEqual([0, 1, 0])
  })
  it('낮추면 1등이 높아지고, 높이면 고르게 펴진다', () => {
    expect(reshape({ probs: FIRST, randomness: 0.5 })[0]).toBeGreaterThan(0.46)
    expect(reshape({ probs: FIRST, randomness: 1.5 })[0]).toBeLessThan(0.46)
    expect(reshape({ probs: FIRST, randomness: 1.5 })[4]).toBeGreaterThan(0.1)
  })
  it('순서는 바뀌지 않는다', () => {
    for (const r of [0.25, 0.5, 1, 1.5, 3]) {
      const p = reshape({ probs: FIRST, randomness: r })
      for (let i = 1; i < p.length; i += 1) expect(p[i]).toBeLessThanOrEqual(p[i - 1])
    }
  })
  it('설계의 수: 숫자 자리 0.5에서 "7"은 99.96%, 1.5에서 88%', () => {
    expect(reshape({ probs: DIGIT, randomness: 0.5 })[0]).toBeCloseTo(0.9996, 4)
    expect(reshape({ probs: DIGIT, randomness: 1.5 })[0]).toBeCloseTo(0.878, 3)
  })
})

describe('roundPercents — 정수 %(또는 step)로 반올림하고, 합이 100이 아니면 가장 큰 값을 맞춘다', () => {
  it('첫 토큰: 0.5 → 74·11·7·5·3, 1.0 → 46·18·14·12·10, 1.5 → 37·19·16·15·13', () => {
    expect(roundPercents({ values: reshape({ probs: FIRST, randomness: 0.5 }) })).toEqual([74, 11, 7, 5, 3])
    expect(roundPercents({ values: reshape({ probs: FIRST, randomness: 1 }) })).toEqual([46, 18, 14, 12, 10])
    expect(roundPercents({ values: reshape({ probs: FIRST, randomness: 1.5 }) })).toEqual([37, 19, 16, 15, 13])
    expect(roundPercents({ values: reshape({ probs: FIRST, randomness: 0 }) })).toEqual([100, 0, 0, 0, 0])
  })
  it('합은 늘 100', () => {
    for (const r of [0, 0.5, 1, 1.5]) {
      expect(sum(roundPercents({ values: reshape({ probs: FIRST, randomness: r }) }))).toBe(100)
      expect(sum(roundPercents({ values: reshape({ probs: DIGIT, randomness: r }), step: 0.5 }))).toBe(100)
    }
  })
  it('숫자 자리는 0.5 단위: 1.0 → 97·1.5·1·0.5, 1.5 → 88·5.5·4·2.5', () => {
    expect(roundPercents({ values: DIGIT, step: 0.5 })).toEqual([97, 1.5, 1, 0.5])
    expect(roundPercents({ values: reshape({ probs: DIGIT, randomness: 1.5 }), step: 0.5 })).toEqual([88, 5.5, 4, 2.5])
    expect(roundPercents({ values: reshape({ probs: DIGIT, randomness: 0.5 }), step: 0.5 })).toEqual([100, 0, 0, 0])
  })
})

describe('percentText — 반올림이 0·100이 되었어도 실제로 0·100이 아니면 "거의"', () => {
  it('글자', () => {
    expect(percentText({ value: 0.9996, rounded: 100 })).toEqual({ ko: '거의 100%', en: 'almost 100%' })
    expect(percentText({ value: 0.0004, rounded: 0 })).toEqual({ ko: '거의 0%', en: 'almost 0%' })
    expect(percentText({ value: 1, rounded: 100 })).toEqual({ ko: '100%', en: '100%' })
    expect(percentText({ value: 0, rounded: 0 })).toEqual({ ko: '0%', en: '0%' })
    expect(percentText({ value: 0.015, rounded: 1.5 })).toEqual({ ko: '1.5%', en: '1.5%' })
  })
})

describe('keepTop — 위에서부터 더해 기준(90%)에 들어간 후보만 남긴다', () => {
  it('"7" 하나로 90%를 넘으면 "7"만', () => {
    expect(keepTop({ percents: [97, 1.5, 1, 0.5], until: 90 })).toEqual([true, false, false, false])
  })
  it('1.5에서는 "7"(88)과 "14"(5.5)가 남는다', () => {
    expect(keepTop({ percents: [88, 5.5, 4, 2.5], until: 90 })).toEqual([true, true, false, false])
  })
  it('순서가 섞여 있어도 큰 것부터 더한다', () => {
    expect(keepTop({ percents: [5, 80, 15], until: 90 })).toEqual([false, true, true])
  })
  it('기준에 딱 닿으면 거기서 멈춘다', () => {
    expect(keepTop({ percents: [60, 30, 10], until: 90 })).toEqual([true, true, false])
  })
})

describe('tally — 100번 물으면(기대값): 횟수 = 가능성 % × 100번 ÷ 100', () => {
  it('정수 %면 횟수는 그 수와 같고 합은 100', () => {
    expect(tally({ percents: [74, 11, 7, 5, 3] })).toEqual([74, 11, 7, 5, 3])
    expect(tally({ percents: [100, 0, 0, 0, 0] })).toEqual([100, 0, 0, 0, 0])
  })
  it('다른 횟수에서도 합이 맞는다', () => {
    expect(sum(tally({ percents: [37, 19, 16, 15, 13], times: 10 }))).toBe(10)
  })
})
