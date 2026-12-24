import { describe, expect, it } from 'vitest'
import {
  computeOf,
  computeText,
  firstOf,
  GATHER,
  groupsOf,
  MODEL_IDS,
  MODELS,
  numbersOf,
  numbersText,
  STRIP_SIZE,
  STRIP_TOTAL,
  type ModelId,
} from './layers'

// 7강의 숫자(설계 docs/lessons/07-stacking-layers.md 3절). 층 수·목록 길이·맞힌 비율·쓰는 속도·후보는 데이터이고,
// 숫자 개수와 토큰당 계산 횟수는 여기서 계산한다. 본문·칩·그림·9단계 스크린 리더 안내·요약표가 모두 이 파일의 값을 쓴다

describe('모델 셋', () => {
  it('설계 3절의 표: 층 수 12 · 32 · 80, 목록 길이 768 · 4,096 · 8,192', () => {
    expect(MODEL_IDS).toEqual(['small', 'medium', 'big'])
    expect(MODEL_IDS.map((id) => MODELS[id].layers)).toEqual([12, 32, 80])
    expect(MODEL_IDS.map((id) => MODELS[id].width)).toEqual([768, 4096, 8192])
  })

  it('맞힌 비율(날짜 질문 24 · 71 · 93, 쉬운 질문 97 · 99 · 99)과 쓰는 속도(150 · 80 · 50)', () => {
    expect(MODEL_IDS.map((id) => MODELS[id].correct)).toEqual([24, 71, 93])
    expect(MODEL_IDS.map((id) => MODELS[id].easy)).toEqual([97, 99, 99])
    expect(MODEL_IDS.map((id) => MODELS[id].speed)).toEqual([150, 80, 50])
  })

  it('층이 많을수록 맞힌 비율은 오르고 쓰는 속도는 내려간다(9단계 본문과 같은 방향)', () => {
    const [s, m, b] = MODEL_IDS.map((id) => MODELS[id])
    expect(s.correct < m.correct && m.correct < b.correct).toBe(true)
    expect(s.speed > m.speed && m.speed > b.speed).toBe(true)
    // 10단계: 작은 모델의 쓰는 속도는 큰 모델의 세 배(150 : 50)
    expect(s.speed / b.speed).toBe(3)
  })
})

describe('숫자 개수와 토큰당 계산 횟수', () => {
  it('숫자 개수 = 12 × 층 수 × 목록 길이²: 84,934,656 · 6,442,450,944 · 64,424,509,440', () => {
    expect(MODEL_IDS.map(numbersOf)).toEqual([84_934_656, 6_442_450_944, 64_424_509_440])
  })

  it('토큰당 계산 횟수 = 2 × 숫자 개수', () => {
    for (const id of MODEL_IDS) expect(computeOf(id)).toBe(2 * numbersOf(id))
  })

  it('본문의 어림: 억에서 반올림한다(0.85억 → 1억, 1.70억 → 2억, 64.4억 → 64억)', () => {
    expect(MODEL_IDS.map((id) => numbersText(id).ko)).toEqual(['약 1억', '약 64억', '약 644억'])
    expect(MODEL_IDS.map((id) => computeText(id).ko)).toEqual(['약 2억', '약 129억', '약 1,288억'])
  })

  it('영어는 유효숫자 두 자리로 million · billion', () => {
    expect(MODEL_IDS.map((id) => numbersText(id).en)).toEqual(['about 85 million', 'about 6.4 billion', 'about 64 billion'])
    expect(MODEL_IDS.map((id) => computeText(id).en)).toEqual(['about 170 million', 'about 13 billion', 'about 130 billion'])
  })

  it('큰 모델의 숫자 개수는 작은 모델의 700배가 넘는다(층 수는 6.7배)', () => {
    expect(numbersOf('big') / numbersOf('small')).toBeGreaterThan(700)
    expect(MODELS.big.layers / MODELS.small.layers).toBeLessThan(7)
  })
})

describe('첫 토큰 후보', () => {
  it('설계 3절: 작은 아니요 52 · 네 40 · 음 8, 중간 네 64 · 아니요 31 · 음 5, 큰 네 88 · 아니요 9 · 음 3', () => {
    const row = (id: ModelId) => firstOf(id).map((c) => `${c.label.ko} ${c.pct}`)
    expect(row('small')).toEqual(['아니요 52', '네 40', '음 8'])
    expect(row('medium')).toEqual(['네 64', '아니요 31', '음 5'])
    expect(row('big')).toEqual(['네 88', '아니요 9', '음 3'])
    expect(firstOf('small').map((c) => c.label.en)).toEqual(['No', 'Yes', 'Hmm'])
  })

  it('후보는 큰 것부터, 합은 100, 맨 위가 틀린 답("아니요")이면 wrong', () => {
    for (const id of MODEL_IDS) {
      const f = firstOf(id)
      expect(f.reduce((a, c) => a + c.pct, 0), id).toBe(100)
      for (let i = 1; i < f.length; i += 1) expect(f[i - 1].pct).toBeGreaterThanOrEqual(f[i].pct)
    }
    expect(firstOf('small')[0]).toMatchObject({ id: 'no', wrong: true })
    expect(firstOf('big')[0]).toMatchObject({ id: 'yes' })
    expect(firstOf('big')[0].wrong).toBeUndefined()
  })
})

describe('층 묶음과 모은 정보', () => {
  it('큰 모델 1–20 · 21–60 · 61–80, 작은 모델 1–4 · 5–8 · 9–12: 맨 위 층까지 빈틈없이 이어진다', () => {
    expect(groupsOf('big').map((g) => [g.from, g.to])).toEqual([
      [1, 20],
      [21, 60],
      [61, 80],
    ])
    expect(groupsOf('small').map((g) => [g.from, g.to])).toEqual([
      [1, 4],
      [5, 8],
      [9, 12],
    ])
    for (const id of ['small', 'big'] as const) {
      const g = groupsOf(id)
      expect(g[0].from).toBe(1)
      expect(g[g.length - 1].to).toBe(MODELS[id].layers)
      for (let i = 1; i < g.length; i += 1) expect(g[i].from).toBe(g[i - 1].to + 1)
    }
  })

  it('묶음 이름은 아래 · 가운데 · 위와 층 범위("가운데 · 21–60층" / "Middle · 21–60")', () => {
    expect(groupsOf('big').map((g) => g.name.ko)).toEqual(['아래 · 1–20층', '가운데 · 21–60층', '위 · 61–80층'])
    expect(groupsOf('small').map((g) => g.name.en)).toEqual(['Lower · 1–4', 'Middle · 5–8', 'Upper · 9–12'])
  })

  it('모은 정보: 아래는 두 모델이 같고, 가운데와 위가 다르다(큰 모델은 두 날짜를 연결하고 작은 모델은 연결하지 못한다)', () => {
    expect(GATHER.small.lower).toEqual(GATHER.big.lower)
    expect(GATHER.big.middle.detail.ko).toContain('11월 28일')
    expect(GATHER.big.middle.detail.ko).toContain('12월 3일')
    expect(GATHER.small.middle.detail.ko).not.toContain('12월 3일')
    expect(GATHER.big.upper.detail.ko).toContain('"네"')
    expect(GATHER.small.upper.detail.ko).toContain('"아니요"')
    // 표에는 "?" 토큰이 모은 정보를 적는다. 아래 층에서는 "?" 곁의 단어를 묶는다(날짜는 날짜 토큰들끼리 묶이므로 적지 않는다)
    expect(GATHER.big.lower.detail.ko).toContain('반품할 수 있나요')
    expect(GATHER.big.lower.detail.en).toContain('return them today')
    for (const lang of ['ko', 'en'] as const) expect(GATHER.big.lower.detail[lang]).not.toMatch(/11월 28일|November 28/)
  })
})

describe('모델이 받는 글', () => {
  it('쇼핑몰 안내 800 · 오늘 날짜 6 · 질문 14 = 820', () => {
    expect(STRIP_SIZE).toEqual({ notes: 800, date: 6, question: 14 })
    expect(STRIP_TOTAL).toBe(820)
  })

  it('쉬운 질문의 맞힌 비율은 두 모델 모두 날짜 질문보다 높다', () => {
    for (const id of MODEL_IDS) expect(MODELS[id].easy).toBeGreaterThan(MODELS[id].correct)
  })
})
