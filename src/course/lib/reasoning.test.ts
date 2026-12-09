import { describe, expect, it } from 'vitest'
import {
  arrivalDay,
  CUES,
  DATE_CANDIDATES,
  dayName,
  PACKET_TOKENS,
  packetsOf,
  REASONING_TOKENS,
  resultsOf,
  rightCount,
  SHIPPING_RULES,
  STORY,
  STORY_DATE,
  TEST_SET,
  WAITS,
  waitOf,
} from './reasoning'
import { FIRST_WAIT, WRITE_SPEED } from './shop'

/** 틀린 칸의 번호(1부터) */
const wrongAt = (results: readonly string[]) => results.flatMap((r, i) => (r === 'wrong' ? [i + 1] : []))

describe('12강의 수 — 설계 3절의 표', () => {
  it('띠의 구간: 배송 규칙 60 · 질문 20 · 풀이 80 · 답 20, 짧은 질문은 풀이 30 · 답 15', () => {
    expect(REASONING_TOKENS).toEqual({ rules: 60, question: 20, reasoning: 80, answer: 20, shortReasoning: 30, shortAnswer: 15 })
  })

  it('지시 셋: 풀이 15 · 답 먼저 15 · 나눠 쓰기 20(두 언어 같은 수)', () => {
    expect(CUES.steps).toMatchObject({ tokens: 15, text: { ko: '답하기 전에 단계별로 풀이를 써요.', en: 'Before answering, write out the steps.' } })
    expect(CUES.answerFirst).toMatchObject({ tokens: 15, text: { ko: '답을 먼저 쓰고, 그 뒤에 풀이를 써요.' } })
    expect(CUES.split).toMatchObject({ tokens: 20, text: { ko: '풀이를 먼저 쓰고 답은 따로 써요. 고객에게는 답만 보여요.' } })
  })

  it('배송 규칙 셋: 2시까지 그날 · 주말 출고 없음, 다음 날 도착 · 일요일 배달 없음, 제주 하루 더', () => {
    expect(SHIPPING_RULES).toHaveLength(3)
    expect(SHIPPING_RULES[0].ko).toContain('오후 2시까지')
    expect(SHIPPING_RULES[0].en).toContain('Nothing ships on Saturday or Sunday')
    expect(SHIPPING_RULES[1].ko).toContain('일요일에는 배달하지 않아요')
    expect(SHIPPING_RULES[2].ko).toBe('제주는 하루 더 걸려요.')
  })

  it('쓰는 속도와 첫 글자까지는 1강 값을 함께 쓴다(초당 50조각, 0.4초)', () => {
    expect(WRITE_SPEED).toBe(50)
    expect(FIRST_WAIT).toBe(0.4)
  })

  it('기다림 = 0.4 + (풀이 + 답) ÷ 50: 0.8 · 2.4 · 0.7 · 1.3초', () => {
    expect(waitOf({ reasoning: 0, answer: 20 })).toBe(0.8)
    expect(waitOf({ reasoning: 80, answer: 20 })).toBe(2.4)
    expect(waitOf({ reasoning: 0, answer: 15 })).toBe(0.7)
    expect(waitOf({ reasoning: 30, answer: 15 })).toBe(1.3)
    expect(WAITS).toEqual({ direct: 0.8, reasoned: 2.4, shortDirect: 0.7, shortReasoned: 1.3 })
  })

  it('패킷 하나가 5토큰: 풀이 80 → 16, 답 20 → 4, 풀이 30 → 6, 답 15 → 3', () => {
    expect(PACKET_TOKENS).toBe(5)
    expect([80, 20, 30, 15].map(packetsOf)).toEqual([16, 4, 6, 3])
  })
})

describe('12강의 달력 — 2026년 12월', () => {
  it('이야기의 날: 12월 11일 금요일 오후 3시. 14일 월요일 · 15일 화요일 · 16일 수요일', () => {
    expect(STORY_DATE).toEqual({ year: 2026, month: 12, day: 11, hour: 15 })
    expect(new Date(Date.UTC(2026, 11, 11)).getUTCDay()).toBe(5)
    expect([7, 11, 13, 14, 15, 16].map((d) => dayName(d).ko)).toEqual(['월', '금', '일', '월', '화', '수'])
    expect(dayName(16).en).toBe('Wed')
  })

  it('규칙대로 센 도착일이 열 질문의 맞는 답과 같다', () => {
    for (const q of TEST_SET) {
      if (!q.order) continue
      expect(arrivalDay(q.order), q.label.ko).toBe(q.right)
    }
  })

  it('이야기의 질문(금 15시 · 제주): 월 14일에 보내 화 15일 도착, 제주 하루 더 → 수 16일', () => {
    expect(arrivalDay({ day: 11, hour: 15, jeju: true })).toBe(16)
    expect(arrivalDay({ day: 11, hour: 15, jeju: false })).toBe(15)
  })

  it('10번(목 16시 · 제주): 일요일 규칙을 빠뜨리면 13일 일요일, 지키면 14일 월요일', () => {
    expect(arrivalDay({ day: 10, hour: 16, jeju: true })).toBe(14)
    expect(arrivalDay({ day: 10, hour: 16, jeju: true, skipSunday: true })).toBe(13)
  })

  it('질문의 시각은 이번 주 안(7일 월요일 ~ 13일 일요일)', () => {
    for (const q of TEST_SET) {
      if (!q.order) continue
      expect(q.order.day).toBeGreaterThanOrEqual(7)
      expect(q.order.day).toBeLessThanOrEqual(13)
    }
  })
})

describe('12강의 시험 질문 열 개', () => {
  it('칸 이름은 설계 표의 순서 그대로', () => {
    expect(TEST_SET.map((q) => q.label.ko)).toEqual(['교환 신청', '반품 기간', '배송 조회', '수 10시', '토요일', '목 16시', '금 15시 · 제주', '금 15시', '토 · 제주', '목 16시 · 제주'])
    expect(TEST_SET.map((q) => q.steps)).toEqual(['one', 'one', 'one', 'two', 'two', 'two', 'many', 'many', 'many', 'many'])
  })

  it('바로 답함은 6 ~ 10번이 틀려 5 / 10, 풀이 먼저는 10번만 틀려 9 / 10, 답 먼저는 바로 답함과 같다', () => {
    expect(wrongAt(resultsOf('direct'))).toEqual([6, 7, 8, 9, 10])
    expect(wrongAt(resultsOf('reasoned'))).toEqual([10])
    expect(resultsOf('answerFirst')).toEqual(resultsOf('direct'))
    expect(rightCount('direct')).toBe(5)
    expect(rightCount('reasoned')).toBe(9)
    expect(rightCount('answerFirst')).toBe(5)
  })

  it('틀린 답의 날짜: 6번 금 · 7번 월 · 8번 월 · 9번 화 · 10번 토, 풀이 먼저의 10번은 일', () => {
    expect(TEST_SET.slice(5).map((q) => (q.direct === 'right' ? null : dayName(q.direct).ko))).toEqual(['금', '월', '월', '화', '토'])
    expect(dayName(TEST_SET[9].reasoned as number).ko).toBe('일')
  })

  it('단계가 하나인 1 ~ 3번은 날짜가 아니라 글로 답한다(1번 반품 기간은 1 · 3강의 7일)', () => {
    expect(TEST_SET.slice(0, 3).every((q) => !q.order && q.direct === 'right' && q.reasoned === 'right')).toBe(true)
    expect(TEST_SET[1].answer.ko).toBe('받은 날부터 7일')
    expect(TEST_SET[0].ask?.ko).toBe('교환은 어디서 신청해요?')
  })

  it('7번이 이야기의 질문이다', () => {
    expect(TEST_SET[6].ask).toEqual(STORY.ask)
    expect(TEST_SET[6].right).toBe(16)
  })
})

describe('12강의 이야기와 후보', () => {
  it('질문 · 틀린 답 · 풀이 · 맞는 답은 설계 표 그대로', () => {
    expect(STORY.ask).toEqual({ ko: '제주에 사는데, 지금 주문하면 언제 받아요?', en: 'I live in Jeju. If I order now, when will it arrive?' })
    expect(STORY.wrong).toEqual({ ko: '12월 14일 월요일에 받아요.', en: "It'll arrive December 14, a Monday." })
    expect(STORY.right).toEqual({ ko: '12월 16일 수요일에 받아요.', en: "It'll arrive December 16, a Wednesday." })
    // 영어도 날짜가 요일 앞 — "December" 바로 다음 토큰이 날짜다(3단계 본문의 "the single date token after 'December'")
    for (const t of [STORY.wrong, STORY.right]) expect(t.en).toMatch(/December \d+,/)
    // 설계 3절의 풀이를 말풍선에 들게 줄였다 — 셈의 세 걸음은 그대로(설계 8절)
    for (const w of ['금요일 오후 3시', '2시가 지났어요', '월요일 14일에 보내고', '화요일 15일에 도착', '제주는 하루 더']) expect(STORY.reasoning.ko).toContain(w)
    for (const w of ['3\u00a0p.m. Friday', 'past the 2\u00a0p.m. cutoff', 'ships Monday the 14th', 'arrives Tuesday the 15th', 'Jeju takes one extra day']) expect(STORY.reasoning.en).toContain(w)
  })

  it('답 먼저(8단계): 14일 월요일에 받는다면서 월요일에 보낸다 — 어긋난 두 곳이 글에 그대로 있다', () => {
    expect(STORY.answerFirst.ko.startsWith(STORY.wrong.ko)).toBe(true)
    expect(STORY.answerFirst.en.startsWith(STORY.wrong.en)).toBe(true)
    for (const lang of ['ko', 'en'] as const) for (const m of STORY.answerFirstMarks) expect(STORY.answerFirst[lang]).toContain(m[lang])
  })

  it('3단계 후보: 14일 36 · 12일 27 · 15일 17 · 16일 9(합 100 이하, 뽑힌 것 14일)', () => {
    expect(DATE_CANDIDATES.direct.map((c) => [c.label.ko, c.label.en, c.pct])).toEqual([
      ['14일', '14', 36],
      ['12일', '12', 27],
      ['15일', '15', 17],
      ['16일', '16', 9],
    ])
    expect(DATE_CANDIDATES.direct.reduce((a, c) => a + c.pct, 0)).toBeLessThanOrEqual(100)
  })

  it('5단계 후보: 16일 92 · 15일 4 · 17일 2 · 14일 1', () => {
    expect(DATE_CANDIDATES.reasoned.map((c) => [c.label.ko, c.pct])).toEqual([
      ['16일', 92],
      ['15일', 4],
      ['17일', 2],
      ['14일', 1],
    ])
    expect(DATE_CANDIDATES.reasoned.reduce((a, c) => a + c.pct, 0)).toBeLessThanOrEqual(100)
  })

  it('영어 시각은 줄바꿈하지 않는 띄어쓰기로 잇는다("2 p.m."이 줄 끝에서 갈리지 않게)', () => {
    for (const t of [STORY.reasoning, STORY.answerFirst, SHIPPING_RULES[0], ...TEST_SET.map((q) => q.label)]) expect(t.en).not.toMatch(/\d [ap]\.m\./)
    expect(STORY.reasoning.en).toContain('2\u00a0p.m.')
  })
})
