import { describe, expect, it } from 'vitest'
import {
  CONTEXT_ROWS,
  FOCUS_IDS,
  focusIndex,
  linkCount,
  LINK_TABLE,
  MAP_WORDS,
  mapWordOf,
  MIXED_FROM,
  mixedNearest,
  mixedSpot,
  movedDistance,
  mixedPulls,
  pctText,
  ROW,
  ROW_TO_MAP,
  strengthsOf,
  strongestOf,
  type FocusId,
} from './attention'

// 6강의 숫자(설계 docs/lessons/06-looking-around.md 3절). 세기만 데이터이고 섞인 자리·거리·연결 수는 계산한다 —
// 본문·칩·그림·알리는 글·정산표가 이 파일 하나를 쓴다

describe('낱말 줄', () => {
  it('질문을 일곱 낱말로 나눈다(두 언어), 보는 낱말 "그건"은 6번째, "them?"은 7번째', () => {
    expect(ROW.ko).toEqual(['운동화랑', '양말을', '주문했는데', '운동화만', '왔어요', '그건', '언제 와요?'])
    expect(ROW.en).toEqual(['I ordered', 'sneakers', 'and socks,', 'but only the sneakers', 'came.', 'When do I get', 'them?'])
    expect(focusIndex({ id: 'them', lang: 'ko' })).toBe(5)
    expect(focusIndex({ id: 'them', lang: 'en' })).toBe(6)
  })

  it('9단계의 보는 낱말 넷: 그건 · 왔어요 · 운동화만 · 언제 와요? / them · came · only the sneakers · When do I get', () => {
    expect(FOCUS_IDS).toEqual(['them', 'came', 'only', 'when'])
    expect(FOCUS_IDS.map((id) => ROW.ko[focusIndex({ id, lang: 'ko' })])).toEqual(['그건', '왔어요', '운동화만', '언제 와요?'])
    expect(FOCUS_IDS.map((id) => ROW.en[focusIndex({ id, lang: 'en' })])).toEqual(['them?', 'came.', 'but only the sneakers', 'When do I get'])
  })
})

describe('세기', () => {
  it('설계 3절의 표: 보는 낱말마다 앞의 낱말과 자기를 보는 세기(%)', () => {
    const table: Record<FocusId, { ko: number[]; en: number[] }> = {
      them: { ko: [9, 46, 7, 18, 14, 6], en: [6, 9, 44, 18, 11, 6, 6] },
      came: { ko: [10, 12, 14, 52, 12], en: [14, 10, 12, 52, 12] },
      only: { ko: [48, 20, 22, 10], en: [22, 48, 20, 10] },
      when: { ko: [4, 16, 8, 10, 20, 38, 4], en: [14, 6, 18, 12, 30, 20] },
    }
    for (const id of FOCUS_IDS) for (const lang of ['ko', 'en'] as const) expect(strengthsOf({ id, lang })).toEqual(table[id][lang])
  })

  it('한 낱말이 보는 세기를 모두 더하면 100이고, 세기의 수는 보는 낱말까지의 낱말 수다(뒤의 낱말은 보지 않는다)', () => {
    for (const id of FOCUS_IDS)
      for (const lang of ['ko', 'en'] as const) {
        const s = strengthsOf({ id, lang })
        expect(s.reduce((a, b) => a + b, 0)).toBe(100)
        expect(s).toHaveLength(focusIndex({ id, lang }) + 1)
      }
  })

  it('가장 센 연결: 그건 → 양말을 46 · them → and socks 44, 왔어요 → 운동화만 52, 운동화만 → 운동화랑 48, 언제 와요? → 그건 38', () => {
    expect(strongestOf({ id: 'them', lang: 'ko' })).toEqual({ index: 1, word: '양말을', pct: 46 })
    expect(strongestOf({ id: 'them', lang: 'en' })).toEqual({ index: 2, word: 'and socks,', pct: 44 })
    expect(strongestOf({ id: 'came', lang: 'ko' })).toEqual({ index: 3, word: '운동화만', pct: 52 })
    expect(strongestOf({ id: 'came', lang: 'en' })).toEqual({ index: 3, word: 'but only the sneakers', pct: 52 })
    expect(strongestOf({ id: 'only', lang: 'ko' })).toEqual({ index: 0, word: '운동화랑', pct: 48 })
    expect(strongestOf({ id: 'only', lang: 'en' })).toEqual({ index: 1, word: 'sneakers', pct: 48 })
    expect(strongestOf({ id: 'when', lang: 'ko' })).toEqual({ index: 5, word: '그건', pct: 38 })
    expect(strongestOf({ id: 'when', lang: 'en' })).toEqual({ index: 4, word: 'came.', pct: 30 })
  })

  it('"그건"이 "운동화만"보다 "양말을"을 세게 본다 — 가까이 있는 말이 센 것이 아니다', () => {
    const s = strengthsOf({ id: 'them', lang: 'ko' })
    const f = focusIndex({ id: 'them', lang: 'ko' })
    expect(s[1]).toBeGreaterThan(s[3])
    // "운동화만"(4번째)이 "양말을"(2번째)보다 "그건"에 가깝다
    expect(f - 3).toBeLessThan(f - 1)
  })

  it('세기 글자는 "46%"처럼', () => {
    expect(pctText(46)).toBe('46%')
  })
})

describe('섞은 자리(5단계)', () => {
  it('지도의 낱말 9개와 좌표(설계 3절)', () => {
    expect(MAP_WORDS.map((w) => [w.id, w.label.ko, w.label.en, w.x, w.y])).toEqual([
      ['sneakers', '운동화', 'sneakers', 2.4, 3.0],
      ['socks', '양말', 'socks', 4.6, 3.4],
      ['gloves', '장갑', 'gloves', 5.4, 2.6],
      ['order', '주문', 'order', 6.0, 6.0],
      ['get', '받다', 'get', 6.6, 5.8],
      ['come', '오다', 'come', 7.0, 5.0],
      ['them', '그건', 'them', 7.6, 7.4],
      ['this', '이거', 'this', 8.2, 7.8],
      ['that', '저거', 'that', 7.0, 8.2],
    ])
  })

  it('줄의 낱말 → 지도 낱말', () => {
    expect(ROW_TO_MAP.ko).toEqual(['sneakers', 'socks', 'order', 'sneakers', 'come', 'them', null])
    expect(ROW_TO_MAP.en).toEqual(['order', 'sneakers', 'socks', 'sneakers', 'come', 'get', 'them'])
    expect(mapWordOf('socks').label.ko).toBe('양말')
  })

  it('섞은 자리는 본 낱말 자리의 세기 평균: 한국어 (4.62, 3.94), 영어 (4.65, 4.01)', () => {
    const ko = mixedSpot('ko')
    const en = mixedSpot('en')
    expect(ko.x).toBeCloseTo(4.62, 2)
    expect(ko.y).toBeCloseTo(3.94, 2)
    expect(en.x).toBeCloseTo(4.65, 2)
    expect(en.y).toBeCloseTo(4.01, 2)
  })

  it('섞은 자리에서 가까운 셋: 양말 0.5 · 장갑 1.5 · 운동화 2.4 / socks 0.6 · gloves 1.6 · order 2.4', () => {
    expect(mixedNearest({ lang: 'ko', count: 3 }).map((n) => [n.id, n.d])).toEqual([
      ['socks', 0.5],
      ['gloves', 1.5],
      ['sneakers', 2.4],
    ])
    expect(mixedNearest({ lang: 'en', count: 3 }).map((n) => [n.id, n.d])).toEqual([
      ['socks', 0.6],
      ['gloves', 1.6],
      ['order', 2.4],
    ])
  })

  it('처음 자리("그건" 7.6, 7.4)에서 옮겨 간 거리: 4.6 / 4.5', () => {
    expect(MIXED_FROM).toEqual({ x: 7.6, y: 7.4 })
    expect(movedDistance('ko')).toBe(4.6)
    expect(movedDistance('en')).toBe(4.5)
  })
})

describe('당기는 선(5단계)', () => {
  it('섞인 지도 낱말마다 세기를 더한다(같은 낱말이 두 번 나오면 합친다), 자기("그건")는 빼고 센 것부터', () => {
    expect(mixedPulls('ko')).toEqual([
      { id: 'socks', pct: 46 },
      { id: 'sneakers', pct: 27 },
      { id: 'come', pct: 14 },
      { id: 'order', pct: 7 },
    ])
    expect(mixedPulls('en')).toEqual([
      { id: 'socks', pct: 44 },
      { id: 'sneakers', pct: 27 },
      { id: 'come', pct: 11 },
      { id: 'order', pct: 6 },
      { id: 'get', pct: 6 },
    ])
  })
})

describe('같은 말, 다른 세기(7단계)', () => {
  it('두 줄: 보는 낱말 "배가" / "case."와 세기(합 100)', () => {
    expect(CONTEXT_ROWS.a.words).toEqual({ ko: ['과일', '세트에', '배가', '빠졌어요'], en: ['Phone', 'cracked.', 'Need a new', 'case.'] })
    expect(CONTEXT_ROWS.b.words).toEqual({ ko: ['많이', '먹어서', '배가', '아파요'], en: ['Out of', 'water.', 'Ordered a', 'case.'] })
    expect(CONTEXT_ROWS.a.focus).toEqual({ ko: 2, en: 3 })
    expect(CONTEXT_ROWS.b.focus).toEqual({ ko: 2, en: 3 })
    expect(CONTEXT_ROWS.a.strengths).toEqual({ ko: [58, 30, 12], en: [60, 14, 16, 10] })
    expect(CONTEXT_ROWS.b.strengths).toEqual({ ko: [22, 62, 16], en: [12, 62, 16, 10] })
    for (const r of [CONTEXT_ROWS.a, CONTEXT_ROWS.b])
      for (const lang of ['ko', 'en'] as const) {
        expect(r.strengths[lang].reduce((a, b) => a + b, 0)).toBe(100)
        expect(r.strengths[lang]).toHaveLength(r.focus[lang] + 1)
        expect(r.words.ko).toHaveLength(r.words.en.length)
      }
  })
})

describe('연결 수(10단계)', () => {
  it('낱말이 n개면 연결은 n(n+1)/2개(앞의 낱말과 자기 자신): 7 → 28 · 14 → 105 · 28 → 406 · 827 → 342,378', () => {
    expect(linkCount(7)).toBe(28)
    expect(LINK_TABLE).toEqual([
      { words: 7, links: 28 },
      { words: 14, links: 105 },
      { words: 28, links: 406 },
      { words: 827, links: 342378 },
    ])
  })

  it('글이 두 배가 되면 연결은 약 네 배', () => {
    for (const n of [7, 14]) expect(linkCount(n * 2) / linkCount(n)).toBeGreaterThan(3.5)
    expect(linkCount(28) / linkCount(14)).toBeLessThan(4)
  })
})
