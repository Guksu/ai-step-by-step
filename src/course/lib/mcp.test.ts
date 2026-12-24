// 24강의 수(설계 docs/lessons/24-mcp.md 3절). 서버, 도구, 설명 토큰, 읽는 양, 띠의 합, 연결 수, 잘못 고른 도구 호출을 표와 비교한다
import { describe, expect, it } from 'vitest'
import { TOOL_TOKENS } from './tools'
import {
  CALL_TEXT,
  DESC_PER_TOOL,
  descTokensOf,
  readsOf,
  REVIEW_TEXT,
  SERVER_COUNTS,
  SERVERS,
  serversFor,
  stripTotalOf,
  TOKENS,
  TOOLS_PER_SERVER,
  toolsOf,
  WIRING,
  WRONG_PICKS,
  wrongPicksOf,
  ASKED,
} from './mcp'

describe('24강: MCP의 수', () => {
  it('토큰 수는 15강 그대로(두 언어 같다)', () => {
    expect(TOKENS).toEqual({ tag: 3, notes: 200, today: 10, question: 20, call: 20, result: 40, answer: 30 })
    expect(TOKENS.notes).toBe(TOOL_TOKENS.notes)
    expect(TOKENS.question).toBe(TOOL_TOKENS.question)
    expect(TOKENS.result).toBe(TOOL_TOKENS.result)
    expect(DESC_PER_TOOL).toBe(60)
    expect(TOOLS_PER_SERVER).toBe(3)
  })

  it('서버 여덟, 서버마다 도구 셋. 조절 막대는 1 · 2 · 4 · 8', () => {
    expect(SERVERS).toHaveLength(8)
    for (const s of SERVERS) expect(s.tools).toHaveLength(TOOLS_PER_SERVER)
    expect(SERVERS.map((s) => s.id)).toEqual(['orders', 'stock', 'coupons', 'reviews', 'suppliers', 'accounts', 'docs', 'calendar'])
    expect(SERVER_COUNTS).toEqual([1, 2, 4, 8])
    expect(serversFor(2).map((s) => s.id)).toEqual(['orders', 'stock'])
    // 발주 조회(거래처)는 주문 조회(주문)와 이름이 비슷하다(7단계)
    expect(SERVERS[0].tools[0].ko).toBe('주문 조회')
    expect(SERVERS[4].tools[0].ko).toBe('발주 조회')
  })

  it('도구 수 · 설명 토큰(설계 3절 표)', () => {
    expect(SERVER_COUNTS.map((n) => toolsOf({ servers: n }))).toEqual([3, 6, 12, 24])
    expect(SERVER_COUNTS.map((n) => descTokensOf({ servers: n }))).toEqual([180, 360, 720, 1440])
  })

  it('읽는 양: 처음 = 이름표 셋 + 안내 + 날짜 + 설명 + 질문, 다시 읽기 = 처음 + 도구 호출 + 이름표 둘 + 도구 결과', () => {
    expect(SERVER_COUNTS.map((n) => readsOf({ servers: n })[0])).toEqual([419, 599, 959, 1679])
    expect(readsOf({ servers: 2 })).toEqual([599, 665])
    expect(readsOf({ servers: 8 })).toEqual([1679, 1745])
    expect(readsOf({ servers: 8 })[0] - readsOf({ servers: 2 })[0]).toBe(1080)
  })

  it('띠의 합(답까지) = 다시 읽기 + 답(15강과 같은 계산)', () => {
    expect(stripTotalOf({ servers: 2 })).toBe(695)
    expect(stripTotalOf({ servers: 8 })).toBe(1775)
    expect(stripTotalOf({ servers: 1 })).toBe(515)
  })

  it('연결 수: 직접 연결하면 8곳(쇼핑몰 6 · 사내 챗봇 2), 주문 조회가 바뀌면 2곳 수정. MCP는 1곳', () => {
    expect(WIRING.hand).toEqual({ shop: 6, helper: 2, total: 8, fix: 2 })
    expect(WIRING.mcp).toEqual({ shop: 2, helper: 2, fix: 1 })
  })

  it('잘못 고른 도구 호출: 주문 질문 20개 가운데 서버 8에서만 2개', () => {
    expect(ASKED).toBe(20)
    expect(SERVER_COUNTS.map((n) => wrongPicksOf({ servers: n }))).toEqual([0, 0, 0, 2])
    expect(WRONG_PICKS).toBe(2)
  })

  it('글: 도구 호출은 15강과 같은 형식이고, 리뷰 글에 지시처럼 보이는 문장이 섞여 있다', () => {
    expect(CALL_TEXT.ko).toContain('주문 조회')
    expect(REVIEW_TEXT.text.ko).toContain(REVIEW_TEXT.planted.ko)
    expect(REVIEW_TEXT.text.en).toContain(REVIEW_TEXT.planted.en)
  })
})
