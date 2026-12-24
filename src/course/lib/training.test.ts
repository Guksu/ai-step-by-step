import { describe, expect, it } from 'vitest'
import {
  answerPct,
  candidatesAt,
  CURVE,
  curveIndex,
  DATES,
  errorAt,
  LEARNED,
  litSheets,
  NOTICE,
  PRACTICE,
  readAt,
  readChip,
  readProse,
  SHEET_TOKENS,
  SHEETS,
  sciText,
  SHIP_RIGHT,
  SHIP_WRONG,
  STRIP,
  STRIP_AFTER,
  TOKENS_PER_NUMBER,
  TRAIN_COMPUTE,
  STRIP_BEFORE,
  TEXT_READ,
  tokenAmount,
} from './training'
import { numbersOf } from './layers'

// 8강의 숫자(설계 docs/lessons/08-where-it-learned.md 3절). 본문·칩·그림·7단계 스크린 리더 안내·요약표가 모두 이 파일의 값을 쓴다

const row = (at: Parameters<typeof candidatesAt>[0], lang: 'ko' | 'en') => candidatesAt(at).map((c) => `${c.label[lang]} ${c.pct[lang]}`)

describe('학습 데이터의 양', () => {
  it('15,000,000,000,000토큰: 본문 "약 15조 토큰" / "about 15 trillion tokens", 칩 "15조 토큰" / "15T tokens"', () => {
    expect(TEXT_READ).toBe(15e12)
    expect(readProse).toEqual({ ko: '약 15조 토큰', en: 'about 15 trillion tokens' })
    expect(readChip(TEXT_READ)).toEqual({ ko: '15조 토큰', en: '15T tokens' })
  })

  it('학습 진행률마다 읽은 글: 0 · 1,500억 · 1.5조 · 15조(영어 0 · 150B · 1.5T · 15T)', () => {
    expect(LEARNED).toEqual([0, 1, 10, 100])
    expect(LEARNED.map((l) => tokenAmount({ n: readAt(l), lang: 'ko' }))).toEqual(['0', '1,500억', '1.5조', '15조'])
    expect(LEARNED.map((l) => tokenAmount({ n: readAt(l), lang: 'en' }))).toEqual(['0', '150B', '1.5T', '15T'])
    expect(readChip(0)).toEqual({ ko: '0토큰', en: '0 tokens' })
  })
})

describe('날짜와 두 질문', () => {
  it('학습 시점 3월, 공지 12월 5일, 오늘 12월 8일. 공지는 학습 시점보다 뒤, 오늘보다 앞이다', () => {
    expect(DATES.cutoff).toEqual({ ko: '3월', en: 'March' })
    expect(DATES.notice.ko).toBe('12월 5일')
    expect(DATES.today.ko).toBe('12월 8일')
  })

  it('틀린 답은 12월 23일, 공지와 맞는 답은 12월 19일', () => {
    expect(SHIP_WRONG.ko).toBe('보통 12월 23일까지 주문하면 연내에 받을 수 있어요.')
    expect(SHIP_WRONG.en).toBe('Usually, if you order by December 23, it arrives before the new year.')
    expect(SHIP_RIGHT.ko).toBe('12월 19일까지 주문하면 연내에 받을 수 있어요.')
    expect(SHIP_RIGHT.en).toBe('If you order by December 19, it arrives before the new year.')
    expect(NOTICE).toEqual({ ko: '연말 배송: 12월 19일 주문까지 연내 도착', en: 'Holiday shipping: order by Dec 19 for delivery this year' })
  })
})

describe('모델이 받는 글', () => {
  it('1·9단계 쇼핑몰 안내 800 · 질문 12 = 812, 10단계 새 공지 30이 끼어 842', () => {
    expect(STRIP).toEqual({ notes: 800, notice: 30, question: 12 })
    expect(STRIP_BEFORE).toBe(812)
    expect(STRIP_AFTER).toBe(842)
  })
})

describe('연습 문제와 후보', () => {
  it('문장과 정답: 환불은 · 받은 날부터 · 7일 · [안에] / Refunds · are · accepted · within · 7 · [days]', () => {
    expect(PRACTICE.words.ko).toEqual(['환불은', '받은 날부터', '7일'])
    expect(PRACTICE.words.en).toEqual(['Refunds', 'are', 'accepted', 'within', '7'])
    expect(PRACTICE.answer).toEqual({ ko: '안에', en: 'days' })
  })

  it('설계 3절의 네 줄(한국어·영어)', () => {
    expect(row(0, 'ko')).toEqual(['하늘 2', '의자 2', '달리 1', '안에 1'])
    expect(row(1, 'ko')).toEqual(['의 9', '이 7', '안에 5'])
    expect(row(10, 'ko')).toEqual(['안에 31', '이내 22', '동안 12'])
    expect(row(100, 'ko')).toEqual(['안에 62', '이내 21', '까지 9'])
    expect(row(0, 'en')).toEqual(['banana 2', 'chair 2', 'ran 1', 'days 1'])
    expect(row(1, 'en')).toEqual(['the 9', 'and 7', 'days 5'])
    expect(row(10, 'en')).toEqual(['days 34', 'of 18', 'weeks 9'])
    expect(row(100, 'en')).toEqual(['days 71', 'business 14', 'of 5'])
  })

  it('5단계: 처음 줄에서 정답만 1 → 2(하늘 2 · 의자 2 · 안에 2 · 달리 1)', () => {
    expect(row('once', 'ko')).toEqual(['하늘 2', '의자 2', '안에 2', '달리 1'])
    expect(row('once', 'en')).toEqual(['banana 2', 'chair 2', 'days 2', 'ran 1'])
    expect(answerPct({ at: 0, lang: 'ko' })).toBe(1)
    expect(answerPct({ at: 'once', lang: 'ko' })).toBe(2)
    expect(answerPct({ at: 'once', lang: 'en' })).toBe(2)
  })

  it('정답 줄은 두 언어에서 같은 자리에 있고 하나뿐이다. 1등이 정답인 것은 10% · 100%', () => {
    for (const at of [...LEARNED, 'once'] as const) {
      const c = candidatesAt(at)
      expect(c.filter((x) => x.answer), String(at)).toHaveLength(1)
      const i = c.findIndex((x) => x.answer)
      expect(c[i].label).toEqual(PRACTICE.answer)
      for (const lang of ['ko', 'en'] as const) for (let j = 1; j < c.length; j += 1) expect(c[j - 1].pct[lang]).toBeGreaterThanOrEqual(c[j].pct[lang])
    }
    expect(LEARNED.map((l) => candidatesAt(l)[0].answer === true)).toEqual([false, false, true, true])
  })

  it('정답의 확률은 배울수록 오른다(1 → 5 → 31 → 62, 영어 1 → 5 → 34 → 71)', () => {
    expect(LEARNED.map((at) => answerPct({ at, lang: 'ko' }))).toEqual([1, 5, 31, 62])
    expect(LEARNED.map((at) => answerPct({ at, lang: 'en' }))).toEqual([1, 5, 34, 71])
  })
})

describe('오차 곡선', () => {
  it('설계 3절: 0 · 1 · 2 · 5 · 10 · 20 · 50 · 100% → 100 · 45 · 38 · 32 · 27 · 23 · 20 · 18', () => {
    expect(CURVE.map((p) => p.read)).toEqual([0, 1, 2, 5, 10, 20, 50, 100])
    expect(CURVE.map((p) => p.error)).toEqual([100, 45, 38, 32, 27, 23, 20, 18])
  })

  it('처음에 빨리, 뒤로 갈수록 천천히 내려가고 0이 되지 않는다', () => {
    const drops = CURVE.slice(1).map((p, i) => CURVE[i].error - p.error)
    for (let i = 1; i < drops.length; i += 1) expect(drops[i]).toBeLessThanOrEqual(drops[i - 1])
    expect(CURVE[CURVE.length - 1].error).toBeGreaterThan(0)
  })

  it('직접 해 보기의 네 자리는 곡선 위의 점이고, 그 자리의 오차는 100 · 45 · 27 · 18', () => {
    expect(LEARNED.map(curveIndex)).toEqual([0, 1, 4, 7])
    expect(LEARNED.map(errorAt)).toEqual([100, 45, 27, 18])
  })
})

describe('학습 데이터를 그린 종이', () => {
  it('읽은 부분의 종이: 0 → 0장, 1% → 1장(적어도 한 장), 10% → 2장, 100% → 모두', () => {
    expect(LEARNED.map(litSheets)).toEqual([0, 1, 2, SHEETS])
  })
})

describe('개발자 노트의 수', () => {
  it('종이 한 장은 7,500억 토큰(750B), 학습에 든 계산은 6 × 644억 × 15조 ≈ 5.8 × 10²⁴, 숫자 하나에 약 233토큰', () => {
    expect(tokenAmount({ n: SHEET_TOKENS, lang: 'ko' })).toBe('7,500억')
    expect(tokenAmount({ n: SHEET_TOKENS, lang: 'en', long: true })).toBe('750 billion')
    expect(TRAIN_COMPUTE).toBe(6 * numbersOf('big') * TEXT_READ)
    expect(sciText(TRAIN_COMPUTE)).toBe('5.8 × 10²⁴')
    expect(sciText(1.23e-5)).toBe('1.2 × 10⁻⁵')
    expect(TOKENS_PER_NUMBER).toBe(233)
  })
})
