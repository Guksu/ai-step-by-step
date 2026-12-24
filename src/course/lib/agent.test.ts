// 16강의 수(설계 docs/lessons/16-what-is-an-agent.md 3절). 토큰 수, 왕복마다 읽은 글, 읽은 양, 띠, 기다림, 날짜를 표와 비교한다
import { describe, expect, it } from 'vitest'
import {
  AGENT_TOKENS,
  AGENT_TOOLS,
  ANSWER_TEXT,
  CALL_TEXT,
  EXCHANGE,
  LIMITS,
  PLANS,
  PRESET,
  RECEIVED,
  RESULT_TEXT,
  runLimited,
  SIZE,
  STUCK_WAIT,
} from './agent'
import { arrivalDay, dayLong, STORY_DATE } from './reasoning'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { TOOL_TOKENS, TOOLS } from './tools'

const run = (plan: keyof typeof PLANS, limit = 99) => runLimited({ plan: PLANS[plan], limit })

describe('16강: 에이전트의 수', () => {
  it('토큰 수(두 언어 같다): 15강의 이름표 · 안내 · 오늘 날짜 · 도구 호출에 도구 설명 180 · 질문 30 · 답 50', () => {
    expect(AGENT_TOKENS).toMatchObject({ tag: TOOL_TOKENS.tag, notes: TOOL_TOKENS.notes, today: TOOL_TOKENS.today, call: TOOL_TOKENS.call, question: 30, answer: 50 })
    expect(AGENT_TOKENS.descriptions).toBe(180)
    expect(AGENT_TOKENS.results).toEqual({ order: 40, exchange: 30, stock: 30, none: 15 })
    expect(Object.keys(AGENT_TOOLS)).toEqual(['order', 'exchange', 'stock'])
    // 주문 조회와 재고 조회는 15강의 도구 그대로(설명 토큰, 실행 초)이고 교환 확인은 새 도구다
    expect([AGENT_TOOLS.order.run, AGENT_TOOLS.exchange.run, AGENT_TOOLS.stock.run]).toEqual([TOOLS.order.run, 0.3, TOOLS.stock.run])
    expect(AGENT_TOOLS.order.name).toEqual(TOOLS.order.name)
    expect(AGENT_TOOLS.stock.name).toEqual(TOOLS.stock.name)
    expect(STUCK_WAIT).toBe(2)
  })

  it('하나씩: 왕복 넷, 읽은 글 429 · 495 · 551 · 607, 읽은 양 2,082, 띠 657, 기다림 4.9초, 첫 글자 3.9초', () => {
    const r = run('oneByOne')
    expect(r.reads).toEqual([429, 495, 551, 607])
    expect(r.readTotal).toBe(2082)
    expect(r.stripTotal).toBe(657)
    expect(r.trips).toBe(4)
    expect(r.endedBy).toBe('answer')
    expect(r.wait).toBe(4.9)
    expect(r.firstWords).toBe(3.9)
    expect(r.parts).toEqual({ read: 1.6, call: 1.2, run: 1.1, answer: 1 })
    expect(r.calls).toBe(3)
    expect(r.executed).toBe(3)
  })

  it('최대 왕복에서 자르면: 2번 924 · 515 · 2.1초, 3번 1,475 · 571 · 3.2초(마지막 도구 호출은 실행 안 함), 4번부터 답', () => {
    expect([2, 3].map((l) => { const r = run('oneByOne', l); return [r.trips, r.readTotal, r.stripTotal, r.wait, r.endedBy, r.calls, r.executed] })).toEqual([
      [2, 924, 515, 2.1, 'limit', 2, 1],
      [3, 1475, 571, 3.2, 'limit', 3, 2],
    ])
    for (const l of [4, 5, 10]) expect(run('oneByOne', l)).toEqual(run('oneByOne'))
    // 한도에서 멈추면 정해 둔 글이 바로 뜨므로 첫 글자까지의 시간이 곧 기다림이다
    expect(run('oneByOne', 2).firstWords).toBe(2.1)
  })

  it('둘을 한 번에(7단계): 왕복 셋, 읽은 글 429 · 495 · 601, 1,525 · 651 · 4.2초', () => {
    const r = run('both')
    expect(r.reads).toEqual([429, 495, 601])
    expect([r.readTotal, r.stripTotal, r.trips, r.wait, r.endedBy]).toEqual([1525, 651, 3, 4.2, 'answer'])
  })

  it('막힘(8 · 9단계): 재고 조회가 응답 없음 15토큰 · 2초. 한도 4 · 5 · 6 · 10 = 6.0 · 8.8 · 11.6 · 22.8초, 한도 2 · 3은 보통과 같다', () => {
    const at = (l: number) => run('stuck', l)
    expect(at(5).reads).toEqual([429, 495, 551, 592, 633])
    expect([4, 5, 6, 10].map((l) => [at(l).readTotal, at(l).stripTotal, at(l).wait])).toEqual([
      [2067, 612, 6],
      [2700, 653, 8.8],
      [3374, 694, 11.6],
      [6480, 858, 22.8],
    ])
    expect(at(10).reads.at(-1)).toBe(838)
    for (const l of [2, 3]) expect(at(l)).toEqual(run('oneByOne', l))
    // 응답 없는 도구를 기다린 시간 = 2.0 × (한도 − 3)
    for (const l of [4, 5, 10]) expect(at(l).stuckWait).toBe(STUCK_WAIT * (l - 3))
    expect(at(5).stuckWait).toBe(4)
    for (const l of LIMITS) expect(at(l).endedBy).toBe('limit')
  })

  it('한 번 막혔다가 다시 실행하자 답이 나온 실행: 왕복 다섯이 필요하다(한도 4는 정해 둔 글, 5부터 답 7.7초)', () => {
    const r = run('onceStuck')
    expect(r.reads).toEqual([429, 495, 551, 592, 648])
    expect([r.trips, r.readTotal, r.wait, r.endedBy]).toEqual([5, 2715, 7.7, 'answer'])
    expect(run('onceStuck', 4)).toEqual(run('stuck', 4))
    expect(run('onceStuck', 10)).toEqual(r)
  })

  it('다른 질문(7단계 표): 환불 기간 왕복 1 · 0.8초, 주문 도착 왕복 2 · 2.3초(읽은 양 904)', () => {
    expect([run('refund').trips, run('refund').wait, run('refund').reads]).toEqual([1, 0.8, [409]])
    expect([run('delivery').trips, run('delivery').wait, run('delivery').readTotal, run('delivery').stripTotal]).toEqual([2, 2.3, 904, 515])
  })

  it('기다림 = 0.4 × 왕복 + (도구 호출 + 답) ÷ 50 + 도구 실행(함께 실행하면 긴 쪽)', () => {
    expect([FIRST_WAIT, WRITE_SPEED]).toEqual([0.4, 50])
    const r = run('oneByOne')
    expect(r.wait).toBeCloseTo(FIRST_WAIT * 4 + (3 * AGENT_TOKENS.call + AGENT_TOKENS.answer) / WRITE_SPEED + 0.5 + 0.3 + 0.3, 5)
  })

  it('날짜: 12월 4일 오전 11시 주문 → 5일 토요일 받음 → 교환 기한 12일 토요일(받은 다음 날부터 7일), 오늘(11일)은 기한 안이고 기한은 내일', () => {
    expect(RECEIVED).toBe(arrivalDay({ day: 4, hour: 11, jeju: false }))
    expect(RECEIVED).toBe(5)
    expect(dayLong(RECEIVED).ko).toBe('토요일')
    expect(EXCHANGE.deadline).toBe(RECEIVED + 7)
    expect(dayLong(EXCHANGE.deadline).ko).toBe('토요일')
    expect(EXCHANGE.deadline - STORY_DATE.day).toBe(1)
  })

  it('도구 호출의 값은 앞 도구 결과에서 온다: 받은 날 12월 5일, 사이즈 250 + 5 = 255. 답의 날짜 · 수는 도구 결과와 같다', () => {
    expect(SIZE.bought).toBe(250)
    expect(SIZE.wanted).toBe(255)
    expect(RESULT_TEXT.order.ko).toContain(`운동화 ${SIZE.bought}`)
    expect(RESULT_TEXT.order.ko).toContain(`12월 ${RECEIVED}일 토요일 받음`)
    expect(CALL_TEXT.exchange.ko).toContain(`받은 날: 12월 ${RECEIVED}일`)
    expect(CALL_TEXT.stock.ko).toContain(`사이즈: ${SIZE.wanted}`)
    expect(RESULT_TEXT.exchange.ko).toContain(`12월 ${EXCHANGE.deadline}일 토요일까지`)
    expect(RESULT_TEXT.exchange.ko).toContain('신지 않은 새 상품만')
    expect(RESULT_TEXT.stock.ko).toContain(`${SIZE.wanted} · 남은 수량 ${SIZE.left}켤레`)
    expect(ANSWER_TEXT.ko).toContain(`12월 ${EXCHANGE.deadline}일 토요일까지`)
    expect(ANSWER_TEXT.ko).toContain(`${SIZE.wanted}도 ${SIZE.left}켤레`)
    expect(ANSWER_TEXT.ko.startsWith('신지 않은 새 상품이면')).toBe(true)
    expect(ANSWER_TEXT.en).toMatch(/unworn/)
    expect(PRESET.en).toContain('support team')
    expect(PRESET.en).not.toMatch(/\bagent\b/)
  })
})
