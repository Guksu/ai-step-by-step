// 26강 위임과 일시 중지의 계산(설계 docs/lessons/26-delegation-and-pausing.md 3절)
import { describe, expect, it } from 'vitest'
import { DELEGATION_TOKENS as TK, HELPER_COUNTS, HELPER_FIRST, LEAD_FIRST, PAUSE_TOOLS, PRODUCT_IDS, runDelegated, runSolo, SPAN, WINDOW } from './delegation'

describe('나눠 맡기기: 토큰', () => {
  it('첫 읽기: 메인 439 = 이름표 셋 + 설정 390 + 질문 40, 서브 219 = 이름표 셋 + 설정 190 + 작업 지시 20', () => {
    expect(LEAD_FIRST).toBe(3 * TK.tag + TK.notes + TK.today + TK.descriptions + TK.question)
    expect(LEAD_FIRST).toBe(439)
    expect(HELPER_FIRST).toBe(219)
    expect(PRODUCT_IDS).toHaveLength(4)
    expect(WINDOW).toBe(1800)
  })

  it('혼자: 도구 호출 넷 531, 리뷰 넷이 붙어 2,943(창을 1,143 넘음), 읽은 양 합 3,382, 넘치지 않았다면 4.6초', () => {
    const s = runSolo()
    expect(s.calls).toBe(531)
    expect(s.filled).toBe(2943)
    expect(s.filled - WINDOW).toBe(1143)
    expect(s.total).toBe(3382)
    expect(s.wait).toBe(4.6)
  })

  it('서브 1 · 2 · 4: 최대 창 사용량 · 메인 띠 · 토큰 합계 · 기다림(동시에 · 차례로)', () => {
    const rows = HELPER_COUNTS.map((k) => {
      const r = runDelegated({ helpers: k })
      return [k, r.each, r.leadCalls, r.helper.peak, r.lead, r.total, r.wait.side, r.wait.line]
    })
    expect(rows).toEqual([
      [1, 4, 462, 2966, 705, 4086, 10.6, 10.6],
      [2, 2, 485, 1594, 731, 4550, 7.8, 12.4],
      [4, 1, 531, 908, 783, 5478, 7.0, 16.0],
    ])
  })

  it('서브 에이전트가 많을수록 기다림은 줄고 토큰 합계는 는다. 하나면 메인 대신 그 하나의 창이 넘친다', () => {
    const r = HELPER_COUNTS.map((k) => runDelegated({ helpers: k }))
    for (let i = 1; i < r.length; i += 1) {
      expect(r[i].total).toBeGreaterThan(r[i - 1].total)
      expect(r[i].wait.side).toBeLessThan(r[i - 1].wait.side)
    }
    expect(r[0].helper.peak).toBeGreaterThan(WINDOW)
    expect(r.slice(1).every((x) => x.helper.peak <= WINDOW)).toBe(true)
    // 혼자 한 번에 읽는 것보다 토큰이 많고 느리다. 창이 넘치지 않게 하려고 맡긴다
    for (const x of r) expect(x.total).toBeGreaterThan(runSolo().total)
    expect(r[2].wait.side).toBeGreaterThan(runSolo().wait)
  })

  it('서브 에이전트의 창: 작업 지시 → 리뷰 찾기 → 리뷰 → 요약. 요약은 상품 하나에 60', () => {
    const h = runDelegated({ helpers: 4 }).helper
    expect(h.calls).toBe(HELPER_FIRST + TK.tag + TK.call)
    expect(h.read).toBe(HELPER_FIRST + TK.tag + TK.call + TK.tag + TK.review)
    expect(h.peak).toBe(h.read + TK.tag + TK.summary)
  })

  it('타임라인: 줄은 메인 + 서브마다, 막대는 0 ~ SPAN 안, 동시에 돌리면 서브 막대가 함께 시작하고 끝은 기다림', () => {
    for (const k of HELPER_COUNTS) {
      const r = runDelegated({ helpers: k })
      expect(r.rows.map((x) => x.id)).toEqual(['lead', ...Array.from({ length: k }, (_, i) => `helper-${i + 1}`)])
      const bars = r.rows.flatMap((x) => x.bars)
      for (const b of bars) {
        expect(b.from).toBeGreaterThanOrEqual(0)
        expect(b.to).toBeGreaterThan(b.from)
        expect(b.to).toBeLessThanOrEqual(SPAN)
      }
      expect(Math.max(...bars.map((b) => b.to))).toBeCloseTo(r.wait.side, 6)
      const starts = r.rows.slice(1).map((x) => x.bars[0].from)
      expect(new Set(starts).size).toBe(1)
    }
  })

  it('멈춤: 서브 에이전트에게는 조회하는 도구만, 주문 넣기는 바로(취소 가능), 환불 처리는 확인 단계에서 멈춘다', () => {
    expect(PAUSE_TOOLS.map((t) => [t.id, t.who, t.changes, t.undo, t.gate])).toEqual([
      ['review', 'helper', false, true, false],
      ['order', 'lead', true, true, false],
      ['refund', 'lead', true, false, true],
    ])
    // 확인 단계는 되돌릴 수 없는 도구에만
    for (const t of PAUSE_TOOLS) expect(t.gate).toBe(!t.undo)
  })
})
