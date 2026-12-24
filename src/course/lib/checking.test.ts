import { describe, expect, it } from 'vitest'
import {
  ANSWERS,
  BIG_DAY,
  checkedBy,
  citeText,
  DAY,
  FAQ_TEXT,
  FLAGGED,
  matchAnswer,
  MATH_QUESTION,
  METHODS,
  minutesFor,
  missedBy,
  NOTES_TEXT,
  NOTICE_MONTHS,
  POLICY,
  PRODUCTS,
  replyText,
  TODAY,
  WRONG,
  type DayAnswer,
  type Flag,
} from './checking'
import { NOTICES, PRODUCT_FACTS, QUESTIONS, SHOP_NOTES_TEXT, STORY } from './material'
import { arrivalDay, dayLong, SHIPPING_RULES } from './reasoning'
import { ASK } from './shop'

const LANGS = ['ko', 'en'] as const
const quotes = (a: DayAnswer) => a.sentences.filter((s) => s.cite)

describe('14강 하루의 답(설계 3절)', () => {
  it('답 20개, 틀림 3 · 5 · 10 · 12 · 16, 규정 관련 답 1 · 6 · 10 · 14 · 16', () => {
    expect(DAY).toBe(20)
    expect(WRONG).toEqual([3, 5, 10, 12, 16])
    expect(POLICY).toEqual([1, 6, 10, 14, 16])
    expect(ANSWERS.flatMap((a) => (a.wrong ? [a.wrong] : []))).toEqual(['madeUp', 'otherProduct', 'oldNotice', 'math', 'droppedCondition'])
  })

  it('칸 이름은 지난 레슨과 열두 번째 레슨의 이름을 그대로 쓴다', () => {
    const L = ANSWERS.map((a) => a.label.ko)
    expect(L).toEqual([
      '환불 기간', '배송', '선물 포장', '고객센터', '털 안감 부츠 사이즈', '교환 횟수', '방수 부츠 세탁', '고맙다는 말', '러닝화 무게', '환불 기간',
      '어린이 운동화', '금 15시', '덧신 묶음', '교환 신청', '상품 물어봄', '신은 상품 환불', '고객센터', '배송', '선물 포장', '방수 부츠 손질',
    ])
    expect(ANSWERS[0].label).toBe(QUESTIONS[0].label)
    // "Fri 3 p.m."의 수와 p.m. 사이는 줄바꿈하지 않는 공백(U+00A0)이다
    expect(ANSWERS[11].label.en).toBe('Fri 3\u00a0p.m.')
  })

  it('인용문은 20번 말고 모두 출처 표시가 가리키는 자료에 글자 그대로 있고, 20번은 없다(두 언어)', () => {
    ANSWERS.forEach((a, i) => {
      for (const s of quotes(a))
        for (const lang of LANGS) {
          const inSource = citeText(s.cite!)[lang].includes(s.quote![lang])
          expect(inSource, `${i + 1} ${lang}`).toBe(i + 1 !== 20)
        }
    })
    // 20번: 자료는 "젖은 천으로 닦아요", 인용문은 "젖은 수건으로 닦아요"로 한 단어가 다르다
    expect(PRODUCTS.rainBoots.text.ko).toContain('젖은 천으로 닦아요')
    expect(ANSWERS[19].sentences[0].quote!.ko).toBe('젖은 수건으로 닦아요.')
  })

  it('대조에 걸린 답은 데이터에 규칙을 적용해 구한다: 3 · 5 · 8 · 10 · 15 · 20과 그 이유(두 언어가 같다)', () => {
    const want: Record<number, Flag[]> = { 3: ['noCite'], 5: ['otherProduct'], 8: ['noCite', 'noCite'], 10: ['oldNotice'], 15: ['noCite'], 20: ['notInSource'] }
    ANSWERS.forEach((a, i) => {
      for (const lang of LANGS) expect(matchAnswer(a, lang), `${i + 1} ${lang}`).toEqual(want[i + 1] ?? [])
    })
    expect(FLAGGED).toEqual([3, 5, 8, 10, 15, 20])
  })

  it('12 · 16번은 출처 표시가 맞아도 틀렸다: 12번은 계산 실수(맞는 답은 화요일), 16번은 인용문 바로 다음 조건을 빠뜨림', () => {
    // 12번: 열두 번째 레슨의 "금 15시"(제주 아님)와 같은 질문이다. 배송 규칙대로 계산하면 화요일이다
    expect(MATH_QUESTION.order).toEqual({ day: TODAY.day, hour: TODAY.hour, jeju: false })
    const right = arrivalDay(MATH_QUESTION.order!)
    expect(dayLong(right).ko).toBe('화요일')
    expect(replyText(ANSWERS[11]).ko).toContain('월요일')
    expect(replyText(ANSWERS[11]).ko).not.toContain('화요일')
    expect(quotes(ANSWERS[11]).map((s) => s.quote)).toContainEqual(SHIPPING_RULES[0])
    // 16번: 인용문 다음 문장이 "신지 않은 새 상품만."이고, 답에는 그 말이 없다
    const quote = ANSWERS[15].sentences[0].quote!.ko
    const after = NOTES_TEXT.ko.slice(NOTES_TEXT.ko.indexOf(quote) + quote.length).trim()
    expect(after.startsWith('신지 않은 새 상품만.')).toBe(true)
    expect(replyText(ANSWERS[15]).ko).not.toContain('신지 않은')
  })

  it('확인 방법 넷: 확인한 답 5 · 6 · 20 · 10, 놓친 틀린 답 3 · 2 · 0 · 1', () => {
    expect(METHODS.map((m) => checkedBy(m).length)).toEqual([5, 6, 20, 10])
    expect(METHODS.map((m) => missedBy(m))).toEqual([[3, 5, 12], [12, 16], [], [12]])
    expect(checkedBy('both')).toEqual([1, 3, 5, 6, 8, 10, 14, 15, 16, 20])
    // 맞았는데 대조에 걸린 답
    expect(FLAGGED.filter((n) => !WRONG.includes(n))).toEqual([8, 15, 20])
  })

  it('시간(답 하나 1분): 20개 20분, 대조에 걸린 답만 6분, 하루 2,000개면 2,000분(33시간 넘음)과 600분', () => {
    expect(minutesFor('all')).toBe(20)
    expect(minutesFor('flagged')).toBe(6)
    expect(minutesFor('policy')).toBe(5)
    expect(minutesFor('all', BIG_DAY)).toBe(2000)
    expect(minutesFor('flagged', BIG_DAY)).toBe(600)
    expect(Math.floor(2000 / 60)).toBe(33)
  })

  it('말풍선의 글: 문장마다 [출처 표시]. 10번은 "받은 날부터 14일 … [공지 · 2024년 12월]"', () => {
    // 대괄호 안은 줄바꿈하지 않는 공백이라 출처 표시가 두 줄로 갈리지 않는다
    expect(replyText(ANSWERS[9])).toEqual({ ko: '받은 날부터 14일 안에 하면 돼요. [공지\u00a0·\u00a02024년\u00a012월]', en: 'You have 14 days from delivery. [Notice\u00a0·\u00a0Dec\u00a02024]' })
    for (const a of ANSWERS)
      for (const lang of ['ko', 'en'] as const) for (const tag of replyText(a)[lang].match(/\[[^\]]*\]/g) ?? []) expect(tag, tag).not.toContain(' ')
    expect(replyText(ANSWERS[9], false)).toEqual(STORY.wrong)
    expect(replyText(ANSWERS[0], false)).toEqual(STORY.right)
    expect(ANSWERS[0].ask).toEqual(ASK)
    expect(replyText(ANSWERS[2]).ko).toBe('주문할 때 선물 포장을 고를 수 있어요. [자주\u00a0묻는\u00a0질문] 포장지는 세 가지 중에 골라요.')
    // 포장지 이야기는 자료 어디에도 없다
    for (const t of [NOTES_TEXT, FAQ_TEXT, ...NOTICES, ...Object.values(PRODUCTS).map((p) => p.text)]) expect(t.ko).not.toContain('포장지')
  })

  it('자료의 글은 지난 레슨의 자료와 같다: 안내의 앞줄, 공지의 연월, 상품 값', () => {
    for (const lang of LANGS) expect(NOTES_TEXT[lang].startsWith(SHOP_NOTES_TEXT[lang])).toBe(true)
    NOTICE_MONTHS.forEach((m, i) => expect(NOTICES[i].ko).toContain(`${m.year}년`))
    expect(NOTICES[0].ko).toContain(`${NOTICE_MONTHS[0].month}월`)
    expect(PRODUCTS.runners.text.ko).toContain(PRODUCT_FACTS.runners.value.ko)
    expect(PRODUCTS.slippers.text.ko).toContain(PRODUCT_FACTS.slippers.size.ko)
    expect(PRODUCT_FACTS.boots.size.ko).toBe('정사이즈')
    expect(PRODUCTS.boots.text.ko).toContain('정사이즈')
    expect(PRODUCTS.kids.text.ko).toMatch(/130.*230/)
    expect(PRODUCT_FACTS.rainBoots.value.ko).toContain('젖은 천으로 닦')
    expect(PRODUCTS.liners.name).toEqual(PRODUCT_FACTS.liners.listed)
  })
})
