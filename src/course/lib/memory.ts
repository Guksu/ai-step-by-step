// 25강: 기억과 압축. 숫자는 예시이고 설계(docs/lessons/25-memory-compaction.md) 3절의 표에서 온다.
// 15, 16강과 같은 12월 11일 금요일, 한 고객이 이번 달에 산 세 가지(운동화, 티셔츠, 바지)를 한꺼번에 바꾸려 한다.
// 에이전트는 상품마다 16강처럼 왕복을 세 번(주문 조회 → 교환 확인 → 재고 조회) 하고, 왕복이 끝날 때마다 챗봇이 띠의 채운 양을 본다.
// 모델은 창을 넘은 띠를 읽을 수 없어 요약도 못 하므로, 창을 넘었으면 2강처럼 오래된 것부터 뺀다. 압축 시점을 넘었으면 마지막 왕복만 두고
// 그 앞을 요약 하나로 바꾼다(또는 도구 결과만 지운다). 이 파일은 그 규칙대로 왕복마다의 띠(조각 목록)와 압축, 넘침, 잃은 사실을 센다.
// 이름표, 안내, 오늘 날짜, 도구 설명, 도구 호출의 수는 15, 16강(lib/tools.ts, lib/agent.ts)을 그대로 쓴다
import type { Text } from '../../engine/types'
import { AGENT_TOKENS } from './agent'
import { T } from './text'

// ── 토큰 ──────────────────────────────────────────────────

export const MEMORY_TOKENS = {
  tag: AGENT_TOKENS.tag,
  notes: AGENT_TOKENS.notes,
  today: AGENT_TOKENS.today,
  descriptions: AGENT_TOKENS.descriptions,
  call: AGENT_TOKENS.call,
  /** 고객의 메시지(세 상품과 바꿀 사이즈) */
  message: 90,
  /** 메모(설정 부분에 매번 넣는 글) */
  memo: 30,
  /** 메모 쓰기의 도구 결과("적었어요") */
  memoWritten: 5,
  /** 도구 결과: 이 챗봇의 주문 조회는 배송 기록까지 담은 주문 내역을 돌려준다(16강은 40) */
  results: { order: 250, exchange: 100, stock: 60 },
  summary: 100,
  /** 지운 도구 결과 자리에 남기는 짧은 글 */
  cleared: 5,
  answer: 80,
} as const
const TK = MEMORY_TOKENS

/** 창(예시)과 압축 시점(창에서 채운 비율, %) */
export const WINDOW = 1800
export const POINTS = [50, 70, 90] as const
export type Point = (typeof POINTS)[number]

/** 설정 부분(이름표, 안내, 날짜, 도구 설명) + 띠 끝 빈 챗봇 부분의 이름표. 메모가 있으면 메모와 그 이름표도 더한다 */
const SETUP = TK.notes + TK.today + TK.descriptions
export const FIXED = { plain: TK.tag * 2 + SETUP, memo: TK.tag * 2 + SETUP + TK.memo + TK.tag } as const

// ── 상품, 왕복 ────────────────────────────────────────────

export type ItemId = 'sneakers' | 'tshirt' | 'pants'
export const ITEM_IDS: readonly ItemId[] = ['sneakers', 'tshirt', 'pants']
export const ITEMS: Record<ItemId, { name: Text; size: string }> = {
  sneakers: { name: T('운동화', 'Sneakers'), size: '270' },
  tshirt: { name: T('티셔츠', 'T-shirt'), size: 'L' },
  pants: { name: T('바지', 'Pants'), size: '32' },
}
export type ToolId = 'order' | 'exchange' | 'stock'
const TOOL_IDS: readonly ToolId[] = ['order', 'exchange', 'stock']

/** 왕복 한 번에 띠가 느는 양 = 도구 호출 + 이름표(도구 결과 부분) + 도구 결과 + 이름표(다음 빈 챗봇 부분) */
const tripSize = (result: number) => TK.call + TK.tag + result + TK.tag
export const TRIP_SIZE = {
  order: tripSize(TK.results.order),
  exchange: tripSize(TK.results.exchange),
  stock: tripSize(TK.results.stock),
  memo: tripSize(TK.memoWritten),
} as const

export type Trip = { id: string; item: ItemId | 'memo'; tool: ToolId | 'memo'; size: number; result: number }
export const TRIPS: readonly Trip[] = ITEM_IDS.flatMap((item) =>
  TOOL_IDS.map((tool) => ({ id: `${item}-${tool}`, item, tool, size: TRIP_SIZE[tool], result: TK.results[tool] })),
)
const MEMO_TRIP: Trip = { id: 'memo-write', item: 'memo', tool: 'memo', size: TRIP_SIZE.memo, result: TK.memoWritten }

// ── 사실 ──────────────────────────────────────────────────
// 작업을 끝내는 데 필요한 사실: 고객이 정한 사이즈 셋(메시지 안)과 상품마다의 주문 내역(주문 조회의 도구 결과 안).
// 요약은 덮은 조각의 사실을 이어받되 바지 사이즈를 빠뜨린다(5단계의 예시). 지운 도구 결과는 같은 도구를 다시 호출하면 되므로 잃은 것으로 세지 않는다

export type FactId = `size-${ItemId}` | `order-${ItemId}`
const SIZE_FACTS: FactId[] = ITEM_IDS.map((i) => `size-${i}` as const)
export const SUMMARY_MISSES: readonly FactId[] = ['size-pants']

export type Piece =
  | { kind: 'message'; id: 'message'; size: number }
  | ({ kind: 'trip'; cleared?: true } & Trip)
  | { kind: 'summary'; id: string; size: number; facts: FactId[] }

const factsOf = (p: Piece): FactId[] => {
  if (p.kind === 'message') return SIZE_FACTS
  if (p.kind === 'summary') return p.facts
  return p.tool === 'order' && p.item !== 'memo' ? [`order-${p.item}`] : []
}

// ── 돌리기 ────────────────────────────────────────────────

export type Frame = {
  trip: string
  /** 왕복의 도구 결과가 붙은 직후의 채운 양 */
  fillBefore: number
  event: 'none' | 'compact' | 'clear' | 'overflow'
  /** 챗봇이 줄인 뒤의 채운 양 */
  fill: number
  piecesBefore: Piece[]
  pieces: Piece[]
  /** 이 왕복에서 뺀 조각(넘침) */
  dropped: Piece[]
  /** 이 왕복에서 요약이 덮은 조각 id */
  covered: string[]
  /** 여기까지 잃은 사실과 압축, 지우기, 넘침 수 */
  lost: FactId[]
  compactions: number
  clears: number
  overflows: number
}
export type TaskRun = { frames: Frame[]; lost: FactId[]; compactions: number; clears: number; overflows: number }

const sum = (ps: Piece[]) => ps.reduce((a, p) => a + p.size, 0)

/**
 * 왕복 아홉 번을 돌린다. point: 압축 시점(%). 없으면 압축하지 않는다. memo: 첫 왕복 앞에 메모 쓰기 왕복이 있고 설정 부분에 메모가 들어간다.
 * clear: 압축 대신 마지막 왕복을 뺀 도구 결과를 지운 결과로 바꾼다
 */
export const runTask = ({ point, memo, clear = false }: { point?: Point; memo: boolean; clear?: boolean }): TaskRun => {
  const fixed = memo ? FIXED.memo : FIXED.plain
  const kept: FactId[] = memo ? SIZE_FACTS : []
  let pieces: Piece[] = [{ kind: 'message', id: 'message', size: TK.message + TK.tag }, ...(memo ? [{ kind: 'trip' as const, ...MEMO_TRIP }] : [])]
  const lost: FactId[] = []
  const counts = { compactions: 0, clears: 0, overflows: 0 }
  const fillOf = (ps: Piece[]) => fixed + sum(ps)
  const lose = ({ gone, rest }: { gone: FactId[]; rest: Piece[] }) => {
    const still = new Set([...kept, ...rest.flatMap(factsOf)])
    for (const f of gone) if (!still.has(f) && !lost.includes(f)) lost.push(f)
  }
  const frames: Frame[] = TRIPS.map((trip) => {
    const piecesBefore: Piece[] = [...pieces, { kind: 'trip', ...trip }]
    const fillBefore = fillOf(piecesBefore)
    let next = piecesBefore
    let event: Frame['event'] = 'none'
    const dropped: Piece[] = []
    let covered: string[] = []
    const limit = point === undefined ? WINDOW : (WINDOW * point) / 100
    if (fillBefore > WINDOW) {
      // 넘침: 모델이 넘친 띠를 읽을 수 없어 요약도 못 하므로, 오래된 것부터 통째로 뺀다.
      // 창 바로 밑에서 멈추면 다음 왕복에 또 넘치므로, 압축 시점이 있으면 그 아래로 내려갈 때까지 뺀다. 마지막 왕복(지금 쓰는 도구 결과)은 남긴다
      event = 'overflow'
      counts.overflows += 1
      const target = point === undefined ? WINDOW : limit - 1
      while (fillOf(next) > target && next.length > 1) {
        dropped.push(next[0])
        next = next.slice(1)
      }
      lose({ gone: dropped.flatMap(factsOf), rest: next })
    } else if (point !== undefined && fillBefore >= limit && next.length > 2 && sum(next.slice(0, -1)) > TK.summary) {
      const last = next.at(-1)!
      const old = next.slice(0, -1)
      if (clear) {
        const clearable = (p: Piece) => p.kind === 'trip' && !p.cleared && p.result > TK.cleared
        if (old.some(clearable)) {
          event = 'clear'
          counts.clears += 1
          next = [...old.map((p) => (clearable(p) && p.kind === 'trip' ? { ...p, cleared: true as const, size: p.size - p.result + TK.cleared } : p)), last]
        }
      } else {
        event = 'compact'
        counts.compactions += 1
        covered = old.map((p) => p.id)
        const facts = [...new Set(old.flatMap(factsOf))]
        const summary: Piece = { kind: 'summary', id: `summary-${counts.compactions}`, size: TK.summary, facts: facts.filter((f) => !SUMMARY_MISSES.includes(f)) }
        next = [summary, last]
        lose({ gone: facts, rest: next })
      }
    }
    pieces = next
    return { trip: trip.id, fillBefore, event, fill: fillOf(next), piecesBefore, pieces: next, dropped, covered, lost: [...lost], ...counts }
  })
  return { frames, lost: [...lost], ...counts }
}

// ── 글 ────────────────────────────────────────────────────

export const MESSAGE = T(
  '이번 달에 산 운동화, 티셔츠, 바지를 바꾸고 싶어요. 운동화는 270, 티셔츠는 L, 바지는 32로요.',
  "I'd like to exchange the sneakers, T-shirt, and pants I bought this month: sneakers in 270, the T-shirt in L, and the pants in 32.",
)
/** 4, 5단계의 요약. 바지 사이즈가 없다(SUMMARY_MISSES) */
export const SUMMARY_TEXT = T(
  '고객이 운동화, 티셔츠, 바지 교환을 원함. 운동화는 270으로 교환 가능, 재고 있음. 티셔츠는 L로, 주문 내역 확인함. 바지도 교환 원함.',
  'Customer wants to exchange sneakers, a T-shirt and pants. Sneakers: 270 OK, in stock. T-shirt: L, order found. Pants: wants an exchange too.',
)
export const MEMO_TEXT = T('운동화 270 · 티셔츠 L · 바지 32', 'Sneakers 270 · T-shirt L · Pants 32')
export const ASK_AGAIN = T('바꾸실 바지 사이즈를 알려 주시겠어요?', 'What size would you like for the pants?')
