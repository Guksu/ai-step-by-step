// 18강의 수(설계 docs/lessons/18-how-much-to-trust.md 3절). 도구 다섯 · 읽는 글 · 띠 · 기다림 · 날짜 · 한 주의 요청서 · 확인 문 위치별 칩을 표와 견준다
import { describe, expect, it } from 'vitest'
import { AGENT_TOOLS } from './agent'
import { PM, STORY_DATE } from './reasoning'
import { TODAY_LINE, WEEK } from './tools'
import {
  CHECK_MINUTES,
  CUSTOMERS,
  gateCounts,
  GATES,
  readsOf,
  stripTotalOf,
  TEST,
  TODAY_LINE_18,
  TRUST_TOKENS,
  TRUST_TOOL_IDS,
  TRUST_TOOLS,
  waitOf,
  WEEK_CALLS,
} from './trust'

describe('18강 — 어디까지 맡길까의 수', () => {
  it('도구 다섯: 찾아보는 도구 셋은 15 · 16강 그대로, 바꾸는 도구 둘(반품 접수 0.4초 · 환불 처리 0.5초), 설명은 60토큰씩 300', () => {
    expect(TRUST_TOOL_IDS).toEqual(['order', 'exchange', 'stock', 'pickup', 'refund'])
    expect(TRUST_TOOLS.order.name).toEqual(AGENT_TOOLS.order.name)
    expect(TRUST_TOOLS.exchange.name).toEqual(AGENT_TOOLS.exchange.name)
    expect(TRUST_TOOLS.stock.name).toEqual(AGENT_TOOLS.stock.name)
    expect(TRUST_TOOLS.pickup.name).toEqual({ ko: '반품 접수', en: 'Return pickup' })
    expect(TRUST_TOOLS.refund.name).toEqual({ ko: '환불 처리', en: 'Issue refund' })
    expect(TRUST_TOOL_IDS.map((t) => TRUST_TOOLS[t].run)).toEqual([0.5, 0.3, 0.3, 0.4, 0.5])
    expect(TRUST_TOOL_IDS.map((t) => TRUST_TOOLS[t].changes)).toEqual([false, false, false, true, true])
    expect(TRUST_TOKENS.descriptions).toBe(300)
  })

  it('읽는 글: 첫 고객 549 → 605, 다른 고객 545 → 601. 띠는 요청서 뒤 569 · 565, 답 뒤 635 · 636', () => {
    expect(readsOf(CUSTOMERS.first)).toEqual([549, 605])
    expect(readsOf(CUSTOMERS.second)).toEqual([545, 601])
    expect(stripTotalOf({ c: CUSTOMERS.first, upTo: 'call' })).toBe(569)
    expect(stripTotalOf({ c: CUSTOMERS.second, upTo: 'call' })).toBe(565)
    expect(stripTotalOf({ c: CUSTOMERS.first, upTo: 'result' })).toBe(605)
    expect(stripTotalOf({ c: CUSTOMERS.first, upTo: 'answer' })).toBe(635)
    expect(stripTotalOf({ c: CUSTOMERS.second, upTo: 'answer' })).toBe(636)
  })

  it('기다림(15강의 셈): 확인 문이 없으면 첫 고객 2.3초 · 다른 고객 2.4초. 확인 문이 있으면 정해 둔 글은 0.8초, 확인 뒤 답까지 1.6초', () => {
    expect(waitOf(CUSTOMERS.first).straight).toBe(2.3)
    expect(waitOf(CUSTOMERS.second).straight).toBe(2.4)
    expect(waitOf(CUSTOMERS.first).preset).toBe(0.8)
    expect(waitOf(CUSTOMERS.second).preset).toBe(0.8)
    expect(waitOf(CUSTOMERS.second).afterOk).toBe(1.6)
    expect(CHECK_MINUTES).toBe(12)
  })

  it('날짜: 첫 고객 12월 9일 주문 → 10일 받음 → 기한 17일, 다른 고객 10일 → 11일(오늘) → 18일', () => {
    expect(CUSTOMERS.first.dates).toEqual({ ordered: 9, received: 10, deadline: 17 })
    expect(CUSTOMERS.second.dates).toEqual({ ordered: 10, received: 11, deadline: 18 })
    expect(CUSTOMERS.second.dates.received).toBe(STORY_DATE.day)
  })

  it('지난 한 주의 문의 200개를 다시 넣어 본 요청서 220개 = 찾아보는 도구 180 + 반품 접수 20 + 환불 처리 20. 환불을 요청한 문의 20개 중 19개 맞음', () => {
    expect(WEEK_CALLS).toEqual({ asked: 200, lookup: 180, pickup: 20, refund: 20, total: 220 })
    // 모두는 세 몫의 합, 시험의 맞음 + 틀림은 환불을 요청한 문의 수, 문의 수는 15강의 한 주와 같다
    expect(WEEK_CALLS.lookup + WEEK_CALLS.pickup + WEEK_CALLS.refund).toBe(WEEK_CALLS.total)
    expect(TEST.right + TEST.wrong).toBe(TEST.asked)
    expect(TEST.asked).toBe(WEEK_CALLS.refund)
    expect(WEEK_CALLS.asked).toBe(WEEK.asked)
    expect(TEST).toEqual({ asked: 20, right: 19, wrong: 1 })
  })

  it('확인 문 위치별 한 주: 없음 0개 · 0분 · 1번, 환불 처리 앞 20개 · 4시간 · 0번, 모든 도구 앞 220개 · 44시간 · 정하지 않음', () => {
    expect(GATES).toEqual(['none', 'refund', 'all'])
    expect(gateCounts('none')).toEqual({ checked: 0, hours: 0, wrong: 1, gated: [] })
    expect(gateCounts('refund')).toEqual({ checked: 20, hours: 4, wrong: 0, gated: ['refund'] })
    // 모든 도구 앞: 상담원이 살피지 못한 채 누르기 쉬워 잘못 나간 환불의 수를 정하지 않는다(견본의 가정 — 설계 §4)
    expect(gateCounts('all')).toEqual({ checked: 220, hours: 44, wrong: null, gated: ['order', 'exchange', 'stock', 'pickup', 'refund'] })
    // 사람이 본 요청서는 확인 문 뒤 도구의 요청서 수: 바꾸는 도구 하나하나는 그 도구의 몫, 모든 도구는 한 주의 요청서 모두
    const byTool = { pickup: WEEK_CALLS.pickup, refund: WEEK_CALLS.refund }
    expect(gateCounts('refund').checked).toBe(gateCounts('refund').gated.reduce((n, id) => n + byTool[id as 'refund'], 0))
    expect(gateCounts('all').checked).toBe(WEEK_CALLS.total)
    for (const g of GATES) expect(gateCounts(g).hours, g).toBe((gateCounts(g).checked * CHECK_MINUTES) / 60)
  })

  it('오늘 날짜 줄은 15강과 같은 꼴, 시각만 오후 5시', () => {
    expect(TODAY_LINE_18.ko).toBe('오늘: 12월 11일 금요일 오후 5시')
    // 15강 줄의 끝 시각(오후 3시)만 오후 5시로 — 날짜 부분은 그대로
    expect(TODAY_LINE.en.endsWith(PM(3))).toBe(true)
    expect(TODAY_LINE_18.en).toBe(TODAY_LINE.en.slice(0, -PM(3).length) + PM(5))
    expect(TODAY_LINE_18.ko).toBe(TODAY_LINE.ko.replace(/오후 3시$/, '오후 5시'))
    expect(TRUST_TOKENS.today).toBe(10)
  })
})
