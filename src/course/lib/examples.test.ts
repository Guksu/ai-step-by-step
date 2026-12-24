import { describe, expect, it } from 'vitest'
import {
  CARD_BUBBLES,
  CARD_RESULTS,
  CARD_STATES,
  cardCounts,
  cardRequest,
  EXAMPLE_COUNTS,
  EXAMPLE_FIRST_WORDS,
  EXAMPLE_SETS,
  EXAMPLE_TOKENS,
  EXAMPLES,
  FIRST_INFO,
  FORMAT_IN_WORDS,
  NO_EXAMPLE_FIRST_WORDS,
  NEW_PRODUCTS,
  stateForCount,
  TRICKY_SET,
  TWO_LINE_FORMAT,
} from './examples'

/** 맞음이 아닌 칸의 번호(1부터) */
const where = (results: readonly string[], kind: string) => results.flatMap((r, i) => (r === kind ? [i + 1] : []))

describe('11강의 수: 설계 3절의 표', () => {
  it('구간별 토큰 수: 말로 쓴 형식 30, 예시 50, 상품 정보 30, 바꾼 형식 30(두 언어 같은 수)', () => {
    expect(EXAMPLE_TOKENS).toEqual({ format: 30, example: 50, info: 30 })
    expect(FORMAT_IN_WORDS.ko).toContain('세 줄로요')
    expect(TWO_LINE_FORMAT.ko).toContain('두 줄로')
    expect(FIRST_INFO.ko.startsWith('털 안감 부츠')).toBe(true)
  })

  it('프롬프트 길이 = 30 + 50 × 예시 수 + 30: 0 → 60, 1 → 110, 2 → 160, 3 → 210, 5 → 310', () => {
    expect(EXAMPLE_COUNTS).toEqual([0, 1, 2, 3, 5])
    expect(EXAMPLE_COUNTS.map(cardRequest)).toEqual([60, 110, 160, 210, 310])
  })

  it('예시 묶음: 하나는 첼시, 둘은 + 방수, 셋은 + 실내 슬리퍼, 다섯은 + 키높이와 레인 부츠. 까다로운 경우는 슬리퍼 자리에 덧신', () => {
    expect(EXAMPLE_SETS).toEqual({ 0: [], 1: ['chelsea'], 2: ['chelsea', 'rain'], 3: ['chelsea', 'rain', 'slipper'], 5: ['chelsea', 'rain', 'slipper', 'platform', 'rainboot'] })
    expect(TRICKY_SET).toEqual(['chelsea', 'rain', 'liner'])
  })

  it('예시의 카드는 세 줄이고 셋째 줄은 "발볼 … · …" / "Fit: … · …" 형식이다(두 언어)', () => {
    for (const [id, e] of Object.entries(EXAMPLES)) {
      expect(e.card.ko.split('\n'), id).toHaveLength(3)
      expect(e.card.en.split('\n'), id).toHaveLength(3)
      expect(e.card.ko.split('\n')[2], id).toMatch(/^발볼 \S+ · /)
      expect(e.card.en.split('\n')[2], id).toMatch(/^Fit: \S+ · /)
      // 카드의 첫 줄은 상품 정보의 첫 단어(상품 이름)이다
      expect(e.info.ko.startsWith(e.card.ko.split('\n')[0]), id).toBe(true)
      expect(e.info.en.startsWith(e.card.en.split('\n')[0]), id).toBe(true)
    }
    // 설계 표의 세 예시와 덧신
    expect(EXAMPLES.chelsea.card.ko).toBe('첼시 부츠\n끈 없이 신고 벗는 소가죽\n발볼 좁음 · 반 치수 크게')
    expect(EXAMPLES.chelsea.card.en).toBe('Chelsea boots\nLeather that slips on with no laces\nFit: narrow · Half size up')
    expect(EXAMPLES.rain.card.en).toBe('Waterproof sneakers\nAn upper that stays dry in the rain\nFit: wide · True to size')
    expect(EXAMPLES.slipper.card.en).toBe('House slippers\nWool lining and a non-slip sole\nFit: regular · One size down')
    expect(EXAMPLES.slipper.card.ko).toBe('실내 슬리퍼\n미끄러지지 않는 바닥과 양털 안감\n발볼 보통 · 한 치수 작게')
    expect(EXAMPLES.liner.card.ko).toBe('덧신\n신발 안에 숨는 얇은 면\n발볼 — · S, M, L 중 고르기')
    expect(EXAMPLES.liner.card.en).toBe('Liner socks\nThin cotton that hides inside your shoes\nFit: — · Pick S, M, or L')
    expect(EXAMPLES.liner.info.ko).toBe('덧신 · 면 · 발볼 정보 없음 · 사이즈 S, M, L')
    // 다섯 예시 묶음은 모두 발볼이 있는 신발이다. 덧신만 발볼이 없다
    for (const id of EXAMPLE_SETS[5]) expect(EXAMPLES[id].card.ko, id).not.toContain('발볼 —')
  })

  it('새 상품 열 개(순서 고정)와 카드의 발볼 · 사이즈', () => {
    expect(NEW_PRODUCTS.map((p) => p.name.ko)).toEqual(['털 안감 부츠', '패딩 슬립온', '등산화', '어린이 장화', '러닝화', '로퍼', '스노 부츠', '방한 운동화', '털 슬리퍼', '털 양말'])
    expect(NEW_PRODUCTS.map((p) => p.name.en)).toEqual([
      'Fleece-lined boots',
      'Padded slip-ons',
      'Hiking boots',
      "Kids' rain boots",
      'Running shoes',
      'Loafers',
      'Snow boots',
      'Insulated sneakers',
      'Fuzzy slippers',
      'Wool socks',
    ])
    expect(NEW_PRODUCTS[0].fit.ko).toBe('발볼 보통 · 정사이즈')
    expect(NEW_PRODUCTS[5].fit.ko).toBe('발볼 좁음 · 정사이즈')
    expect(NEW_PRODUCTS[9].fit.ko).toBe('발볼 — · S, M, L 중 고르기')
    expect(NEW_PRODUCTS[9].fit.en).toBe('Fit: — · Pick S, M, or L')
    expect(NEW_PRODUCTS[0].fit.en).toBe('Fit: regular · True to size')
  })

  it('영어 카드의 셋째 줄은 모두 같은 형식 "Fit: {narrow · wide · regular · —} · {사이즈}"이고, 사이즈 말은 다섯 가지뿐이다', () => {
    const SIZING = ['Half size up', 'One size up', 'One size down', 'True to size', 'Pick S, M, or L']
    const third = [
      ...Object.values(EXAMPLES).map((e) => e.card.en.split('\n')[2]),
      ...NEW_PRODUCTS.map((p) => p.fit.en),
      ...Object.values(CARD_BUBBLES).filter((b) => b.text.en.split('\n').length === 3 && !b.text.en.startsWith('•') && !b.text.en.includes('Features:')).map((b) => b.text.en.split('\n')[2]),
    ]
    for (const t of third) {
      const m = /^Fit: (narrow|wide|regular|—) · (.+)$/.exec(t)
      expect(m, t).not.toBeNull()
      expect(SIZING, t).toContain(m![2])
    }
    // 한국어 덧신 · 털 양말은 "S, M, L"
    expect(Object.values(EXAMPLES).map((e) => e.card.ko).join(' ')).not.toContain('S · M · L')
    expect(NEW_PRODUCTS.map((p) => p.fit.ko).join(' ')).not.toContain('S · M · L')
  })

  it('판의 결과: 칸에서 센다. 0 → 4 · 6 · 0, 1 → 6 · 1 · 3, 2 → 8 · 0 · 2, 3 → 9 · 0 · 1, 5 → 9 · 0 · 1, 덧신 → 10 · 0 · 0, 두 줄 → 2 · 8 · 0', () => {
    const counts = Object.fromEntries(CARD_STATES.map((s) => [s, cardCounts(CARD_RESULTS[s])]))
    expect(counts).toEqual({
      none: { right: 4, format: 6, content: 0 },
      one: { right: 6, format: 1, content: 3 },
      two: { right: 8, format: 0, content: 2 },
      three: { right: 9, format: 0, content: 1 },
      five: { right: 9, format: 0, content: 1 },
      tricky: { right: 10, format: 0, content: 0 },
      twoLine: { right: 2, format: 8, content: 0 },
    })
    for (const s of CARD_STATES) expect(CARD_RESULTS[s], s).toHaveLength(NEW_PRODUCTS.length)
  })

  it('판의 칸: 설계 표의 번호', () => {
    expect(where(CARD_RESULTS.none, 'right')).toEqual([2, 4, 7, 9])
    expect(where(CARD_RESULTS.none, 'format')).toEqual([1, 3, 5, 6, 8, 10])
    expect(where(CARD_RESULTS.one, 'right')).toEqual([2, 3, 4, 5, 7, 9])
    expect(where(CARD_RESULTS.one, 'format')).toEqual([8])
    expect(where(CARD_RESULTS.one, 'content')).toEqual([1, 6, 10])
    expect(where(CARD_RESULTS.two, 'content')).toEqual([6, 10])
    expect(where(CARD_RESULTS.three, 'content')).toEqual([10])
    expect(where(CARD_RESULTS.five, 'content')).toEqual([10])
    expect(where(CARD_RESULTS.twoLine, 'right')).toEqual([4, 9])
  })

  it('예시 수 → 판: 0 none · 1 one · 2 two · 3 three · 5 five', () => {
    expect(EXAMPLE_COUNTS.map(stateForCount)).toEqual(['none', 'one', 'two', 'three', 'five'])
  })

  it('말풍선의 카드: 1단계 1번(형식이 다름), 2단계 5번(글머리 기호 목록), 3~5단계 1번(옮겨 쓴 "반 치수 크게"), 6단계 1번(맞음), 8단계 10번(맞음)', () => {
    const { formatOff, bullets, copied, right, socks } = CARD_BUBBLES
    expect(formatOff.product).toBe(0)
    expect(formatOff.text.ko.split('\n')[1].startsWith('특징:')).toBe(true)
    expect(formatOff.text.en.split('\n')[1].startsWith('Features:')).toBe(true)
    expect(bullets.product).toBe(4)
    expect(bullets.text.ko.split('\n').every((l) => l.startsWith('• '))).toBe(true)
    expect(copied.product).toBe(0)
    expect(copied.text.ko.split('\n')[2]).toBe(`발볼 보통 · ${copied.mark!.ko}`)
    expect(copied.text.en.split('\n')[2]).toBe(`Fit: regular · ${copied.mark!.en}`)
    expect(copied.mark).toEqual({ ko: '반 치수 크게', en: 'Half size up' })
    // 옮겨 쓴 말은 첼시 부츠 예시에 있던 말이다
    expect(EXAMPLES.chelsea.card.ko).toContain(copied.mark!.ko)
    expect(EXAMPLES.chelsea.card.en).toContain(copied.mark!.en)
    // 맞은 카드의 셋째 줄은 상품의 발볼 · 사이즈와 같다
    expect(right.text.ko.split('\n')[2]).toBe(NEW_PRODUCTS[0].fit.ko)
    expect(right.text.en.split('\n')[2]).toBe(NEW_PRODUCTS[0].fit.en)
    expect(socks.product).toBe(9)
    expect(socks.text.ko.split('\n')[2]).toBe(NEW_PRODUCTS[9].fit.ko)
    expect(socks.text.en.split('\n')[2]).toBe(NEW_PRODUCTS[9].fit.en)
    // 맞은 카드의 셋째 줄은 덧신 예시와 같은 형식이다(발볼 —)
    expect(EXAMPLES.liner.card.en.split('\n')[2]).toBe(NEW_PRODUCTS[9].fit.en)
    for (const b of Object.values(CARD_BUBBLES)) expect(b.text.ko.split('\n')[0] === NEW_PRODUCTS[b.product].name.ko || b === bullets).toBe(true)
  })

  it('4단계 첫 단어 후보: 예시 하나 뒤 "털" 82 · 7 · 5 · 3 / "Fleece" 81 · 7 · 5 · 3, 예시 없이 31 · 24 / 30 · 25. 합은 100을 넘지 않는다', () => {
    expect(EXAMPLE_FIRST_WORDS.map((w) => [w.label.ko, w.pct.ko])).toEqual([
      ['털', 82],
      ['특징', 7],
      ['발목', 5],
      ['따뜻한', 3],
    ])
    expect(EXAMPLE_FIRST_WORDS.map((w) => [w.label.en, w.pct.en])).toEqual([
      ['Fleece', 81],
      ['Features', 7],
      ['Ankle', 5],
      ['Warm', 3],
    ])
    expect(NO_EXAMPLE_FIRST_WORDS.map((w) => [w.label.ko, w.pct.ko, w.label.en, w.pct.en])).toEqual([
      ['특징', 31, 'Features', 30],
      ['털', 24, 'Fleece', 25],
    ])
    for (const lang of ['ko', 'en'] as const) {
      expect(EXAMPLE_FIRST_WORDS.reduce((a, w) => a + w.pct[lang], 0)).toBeLessThanOrEqual(100)
      expect(NO_EXAMPLE_FIRST_WORDS.reduce((a, w) => a + w.pct[lang], 0)).toBeLessThanOrEqual(100)
    }
    // 첫 단어는 1번 카드의 첫 단어다
    expect(CARD_BUBBLES.right.text.ko.startsWith(EXAMPLE_FIRST_WORDS[0].label.ko)).toBe(true)
    expect(CARD_BUBBLES.right.text.en.startsWith(EXAMPLE_FIRST_WORDS[0].label.en)).toBe(true)
  })
})
