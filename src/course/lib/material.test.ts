import { describe, expect, it } from 'vitest'
import { NEW_PRODUCTS } from './examples'
import {
  AMOUNTS,
  CANDIDATES,
  COLUMNS,
  MATERIALS,
  MATERIAL_IDS,
  materialOf,
  PICKED_PRODUCTS,
  POSITIONS,
  PRODUCT_FACTS,
  QUESTIONS,
  QUOTE,
  relevantOf,
  relevantPct,
  resultsOf,
  rightCount,
  SHOP_NOTES_TEXT,
  STORY,
  WINDOW,
} from './material'
import { ASK } from './shop'

describe('13강 자료(설계 3절)', () => {
  it('자료 다섯: 토큰과 테스트 질문에 쓰이는 토큰', () => {
    expect(MATERIAL_IDS).toEqual(['notes', 'faq', 'products', 'notices', 'reviews'])
    expect(MATERIAL_IDS.map((id) => MATERIALS[id].tokens)).toEqual([1000, 2000, 30000, 15000, 12000])
    expect(MATERIAL_IDS.map((id) => MATERIALS[id].relevant)).toEqual([1000, 2000, 1000, 0, 0])
    expect(MATERIAL_IDS.map((id) => MATERIALS[id].name.ko)).toEqual(['안내', '자주 묻는 질문', '상품', '공지', '후기'])
    expect(MATERIAL_IDS.map((id) => MATERIALS[id].name.en)).toEqual(['Notes', 'FAQ', 'Products', 'Notices', 'Reviews'])
    expect(WINDOW).toBe(100000)
    // 고른 상품 넷(한 구간), 테스트 질문의 상품 다섯은 200토큰씩
    expect(PICKED_PRODUCTS).toBe(800)
  })

  it('자료 양 네 가지: 넣은 자료 · 자료 양 · 쓰이는 비율', () => {
    expect(AMOUNTS).toEqual(['notes', 'picked', 'products', 'all'])
    expect(AMOUNTS.map(materialOf)).toEqual([1000, 3800, 33000, 60000])
    expect(AMOUNTS.map(relevantOf)).toEqual([1000, 3800, 4000, 4000])
    expect(AMOUNTS.map(relevantPct)).toEqual([100, 100, 12, 7])
    // 다 넣어도 창에 들어간다
    expect(materialOf('all')).toBeLessThan(WINDOW)
  })

  it('테스트 질문 열 개: 칸마다 결과, 맞힌 수 3 · 9 · 8 · 5 · 8 · 10', () => {
    expect(QUESTIONS).toHaveLength(10)
    expect(COLUMNS).toEqual(['notes', 'picked', 'products', 'all', 'headers', 'quote'])
    expect(COLUMNS.map(rightCount)).toEqual([3, 9, 8, 5, 8, 10])
    const wrong = (c: (typeof COLUMNS)[number]) => resultsOf(c).flatMap((r, i) => (r === 'wrong' ? [i + 1] : []))
    expect(wrong('notes')).toEqual([4, 5, 6, 7, 8, 9, 10])
    expect(wrong('picked')).toEqual([10])
    expect(wrong('products')).toEqual([7, 8])
    expect(wrong('all')).toEqual([1, 2, 3, 7, 8])
    expect(wrong('headers')).toEqual([7, 8])
    expect(wrong('quote')).toEqual([])
    expect(QUESTIONS.map((q) => q.label.ko)).toEqual(['환불 기간', '배송', '고객센터', '선물 포장', '교환 횟수', '러닝화 무게', '방수 부츠 세탁', '털 안감 부츠 사이즈', '어린이 운동화', '덧신 묶음'])
  })

  it('답이 든 곳: 안내만 넣으면 안내에 답이 있는 질문만 맞는다', () => {
    QUESTIONS.forEach((q, i) => expect(q.results.notes === 'right', `${i + 1}`).toBe(q.source === 'notes'))
    // 답이 지난 공지나 후기에만 있는 질문은 없다
    for (const q of QUESTIONS) expect(['notes', 'faq', 'products']).toContain(q.source)
  })

  it('이야기의 질문은 1강의 ASK, 인용은 쇼핑몰 안내의 글 그대로', () => {
    expect(STORY.ask).toEqual(ASK)
    for (const lang of ['ko', 'en'] as const) {
      expect(SHOP_NOTES_TEXT[lang]).toContain(QUOTE.text[lang])
      expect(STORY.quoted[lang].split('\n')).toEqual([QUOTE.line[lang], STORY.right[lang]])
      expect(QUOTE.line[lang]).toContain(`"${QUOTE.text[lang]}"`)
    }
    expect(STORY.right.ko).toBe('받은 날부터 7일 안에 하면 돼요.')
    expect(STORY.wrong.ko).toBe('받은 날부터 14일 안에 하면 돼요.')
    expect(STORY.right.en).toBe('You have 7 days from delivery.')
    expect(STORY.wrong.en).toBe('You have 14 days from delivery.')
    expect(QUOTE.line.ko).toBe('안내: "환불은 받은 날부터 7일 안에."')
    expect(QUOTE.line.en).toBe('Shop notes: "Refunds within 7 days of delivery."')
  })

  it('후보 막대: 14일 46 · 7일 38 · 10일 7 · 30일 4(합 95), 위치별 막대: 앞 91 · 가운데 58 · 끝 86', () => {
    expect(CANDIDATES.map((c) => [c.label.ko, c.label.en, c.pct])).toEqual([
      ['14일', '14', 46],
      ['7일', '7', 38],
      ['10일', '10', 7],
      ['30일', '30', 4],
    ])
    expect(CANDIDATES.reduce((a, c) => a + c.pct, 0)).toBe(95)
    expect(POSITIONS.map((p) => [p.label.ko, p.label.en, p.pct])).toEqual([
      ['앞', 'Start', 91],
      ['가운데', 'Middle', 58],
      ['끝', 'End', 86],
    ])
  })

  it('털 안감 부츠와 털 슬리퍼의 사이즈 조언은 열한 번째 레슨의 상품 데이터와 같다', () => {
    const fit = (ko: string) => NEW_PRODUCTS.find((p) => p.name.ko === ko)!.fit
    const tail = (t: { ko: string; en: string }) => ({ ko: t.ko.split(' · ').at(-1)!, en: t.en.split(' · ').at(-1)! })
    expect(PRODUCT_FACTS.boots.name).toEqual(NEW_PRODUCTS.find((p) => p.name.ko === '털 안감 부츠')!.name)
    expect(PRODUCT_FACTS.slippers.name).toEqual(NEW_PRODUCTS.find((p) => p.name.ko === '털 슬리퍼')!.name)
    expect(PRODUCT_FACTS.boots.size).toEqual(tail(fit('털 안감 부츠')))
    expect(PRODUCT_FACTS.slippers.size).toEqual(tail(fit('털 슬리퍼')))
    expect(PRODUCT_FACTS.boots.size.ko).toBe('정사이즈')
    expect(PRODUCT_FACTS.slippers.size.ko).toBe('한 치수 작게')
  })
})
