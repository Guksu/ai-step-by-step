// 21강: 하이브리드 검색과 재순위화. 숫자는 예시이고 설계(docs/lessons/21-hybrid-rerank.md) 3절의 표에서 온다.
// 벡터 검색(지난 레슨의 근사 검색)과 키워드 검색에서 후보를 4개씩 받아 순위로 한 목록을 만들고, 재순위 모델로 앞쪽 후보의 순서를 다시 매긴다.
// 본문, 칩, 목록의 숫자가 서로 어긋나지 않도록 후보, 합친 점수, 순서, 재현율, 시간, 가져온 토큰은 손으로 적지 않고 여기서 계산한다
import type { Text } from '../../engine/types'
import { fetchedTokens, NAMED, QUESTIONS, recallOf, searchMs, searchRegions, STORE, US_PER_CHUNK, VECTOR_EVAL, CHUNK_DOTS } from './vectors'

const T = (ko: string, en: string): Text => ({ ko, en })

export type QId = keyof typeof QUESTIONS
export type Searcher = 'vector' | 'keyword'
export type TermId = 'n30412' | 'winter' | 'wide' | 'shoes'

/** 검색기마다 후보 수. 가져올 개수(3)보다 하나 많다. 5로 하면 번호 질문의 벡터 후보에 패딩 슬립온(5위)이 들어서 키워드 검색이 하는 일이 드러나지 않는다(설계 2절) */
export const POOL = 4
/** 가져올 개수(지난 레슨의 처음 값) */
export const FETCH = 3
/** 벡터 검색에서 재는 구역 수(지난 레슨 7단계) */
export const PROBES = 2
/** 합치기: 목록마다 1 ÷ (60 + 순위) */
export const RRF_OFFSET = 60
/** 재순위화할 후보 수(8단계에서 고른다) */
export const RERANK_TOP = 5
/** 질문 단어의 청크 목록에 적힌 청크 수(예시) */
export const KEYWORD_ENTRIES = 40_000
/** 재순위 모델이 후보 하나를 읽는 시간(밀리초, 예시) */
export const RERANK_MS_PER = 20

// ── 키워드 검색 ───────────────────────────────────────────

/** 단어의 화면 이름 */
export const TERMS: Record<TermId, Text> = {
  n30412: T('30412', '30412'),
  winter: T('겨울', 'winter'),
  wide: T('발볼 넓-', 'wide'),
  shoes: T('신발', 'shoes'),
}

/**
 * 드문 단어부터: 30412는 한 청크에만, "겨울"은 겨울 상품과 공지에, "발볼 넓-"은 발볼 상품마다 나오고, "신발"은 신발 글에 흔하다.
 * 그래도 "신발"은 "상품", "번호"처럼 거의 모든 글에 나와 불용어로 빼는 단어보다는 드물다
 */
export const RARITY: TermId[] = ['n30412', 'winter', 'wide', 'shoes']

export const QUESTION_TERMS: Record<QId, TermId[]> = {
  number: ['n30412', 'wide'],
  wide: ['winter', 'shoes', 'wide'],
}

/**
 * 청크마다 든 단어의 가중치(예시). 질문과 상관없이 청크마다 정해진 값이고, 드문 단어일수록, 그 청크에 자주 나올수록 크다(BM25의 두 요소).
 * 가중치는 단어끼리 겹치지 않게 골랐다: 30412 > 겨울 > 발볼 넓- > 신발(테스트에서 확인한다).
 * 스노 부츠와 패딩 슬립온의 청크에는 겨울에 신는다는 내용이 "눈길", "패딩" 같은 다른 단어로 적혀 있어서 "겨울"과 "신발"이 없다
 */
export const TERM_WEIGHT: Record<string, Partial<Record<TermId, number>>> = {
  D: { n30412: 6.9, wide: 1.7 },
  A: { wide: 2.3 },
  N1: { wide: 2.2 },
  N2: { wide: 2.1 },
  N3: { wide: 2.0 },
  J: { wide: 1.9 },
  F: { wide: 1.8 },
  B: { winter: 2.5, shoes: 1.6 },
  E: { winter: 2.4, shoes: 1.2 },
  C: { winter: 3.0 },
  H: { winter: 2.8 },
}

/** 청크에 든 단어(가중치 표의 키) */
export const CHUNK_TERMS: Record<string, TermId[]> = Object.fromEntries(Object.entries(TERM_WEIGHT).map(([id, w]) => [id, Object.keys(w) as TermId[]]))

/** 키워드 점수: 질문 단어마다 그 청크의 가중치를 더한다(소수 한 자리) */
export const keywordScore = ({ q, id }: { q: QId; id: string }) => {
  const w = TERM_WEIGHT[id] ?? {}
  return Math.round(QUESTION_TERMS[q].reduce((a, t) => a + (w[t] ?? 0), 0) * 10) / 10
}

/** 키워드 검색의 순서: 점수가 0보다 큰 청크만, 점수 내림차순 */
export const keywordRanking = ({ q }: { q: QId }) =>
  CHUNK_DOTS.map((d) => ({ id: d.id, s: keywordScore({ q, id: d.id }) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id)

// ── 벡터 검색 ─────────────────────────────────────────────

/** 벡터 검색의 순서: 지난 레슨의 근사 검색(구역 2개)으로 재는 청크를 가까운 순서로 */
export const vectorRanking = ({ q }: { q: QId }) => searchRegions({ query: QUESTIONS[q], k: CHUNK_DOTS.length, probes: PROBES }).map((d) => d.id)

export const candidatesOf = ({ q, searcher }: { q: QId; searcher: Searcher }) => (searcher === 'vector' ? vectorRanking({ q }) : keywordRanking({ q })).slice(0, POOL)

// ── 합치기 ────────────────────────────────────────────────

export type MergedRow = { id: string; score: number; ranks: Partial<Record<Searcher, number>> }

/** 순위만 쓴다(RRF): 청크마다 목록별로 1 ÷ (60 + 순위)를 더하고 큰 순서로 늘어놓는다. 목록이 하나면 그 순서 그대로다 */
export const mergeLists = ({ lists }: { lists: Partial<Record<Searcher, string[]>> }): MergedRow[] => {
  const rows = new Map<string, MergedRow>()
  for (const s of ['vector', 'keyword'] as const) {
    const list = lists[s]
    if (!list) continue
    list.forEach((id, i) => {
      const row = rows.get(id) ?? { id, score: 0, ranks: {} }
      row.score += 1 / (RRF_OFFSET + i + 1)
      row.ranks[s] = i + 1
      rows.set(id, row)
    })
  }
  return [...rows.values()].sort((a, b) => b.score - a.score)
}

// ── 재순위화 ────────────────────────────────────────

/** 재순위 점수(예시, 0~1): 질문과 청크를 함께 읽고 얼마나 맞는지 매긴 값. 발볼이 넓고 겨울에 신기 좋은 청크가 높다 */
export const RERANK_SCORE: Record<QId, Record<string, number>> = {
  number: { D: 0.94, N1: 0.41, N2: 0.38, A: 0.3, N3: 0.27, J: 0.22 },
  wide: { A: 0.91, D: 0.87, C: 0.52, E: 0.4, B: 0.33, H: 0.08 },
}

/** 앞 top개만 재순위 점수로 순서를 다시 매기고 나머지는 그대로 둔다 */
export const rerankTop = ({ q, ids, top }: { q: QId; ids: string[]; top: number }) => [
  ...ids.slice(0, top).sort((a, b) => RERANK_SCORE[q][b] - RERANK_SCORE[q][a]),
  ...ids.slice(top),
]

// ── 시간(예시) ────────────────────────────────────────────

/** 벡터 검색: 지난 레슨의 구역 2개(250밀리초) */
export const VECTOR_MS = searchMs({ chunks: STORE.big, probes: PROBES })
/** 키워드 검색: 질문 단어의 청크 목록 4만 개를 1마이크로초씩(지난 레슨과 같은 예시). 실제로는 단어 목록의 길이에 따라 질문마다 다르지만, 두 질문에 같은 예시 값을 쓴다 */
export const KEYWORD_MS = (KEYWORD_ENTRIES * US_PER_CHUNK) / 1000

export type Parts = { vector: boolean; keyword: boolean; rerank: boolean }

/** 켠 검색기는 동시에 돌므로 긴 쪽의 시간만 센다. 합치기는 0, 재순위화는 후보마다 20밀리초를 더한다 */
export const searchTimeOf = ({ parts, reranked }: { parts: Parts; reranked: number }) =>
  Math.max(parts.vector ? VECTOR_MS : 0, parts.keyword ? KEYWORD_MS : 0) + reranked * RERANK_MS_PER

// ── 조합 ──────────────────────────────────────────────────

/** 9단계의 켜 둔 요소. 합치기는 검색기를 둘 다 켰을 때 켜진다 */
export const COMBOS = ['vector', 'keyword', 'both', 'all'] as const
export type Combo = (typeof COMBOS)[number]
export const partsOf = (c: Combo): Parts => ({ vector: c !== 'keyword', keyword: c !== 'vector', rerank: c === 'all' })

export type Run = {
  candidates: Partial<Record<Searcher, string[]>>
  merged: MergedRow[]
  /** 재순위화한 뒤의 순서(재순위 모델을 끄면 합친 순서) */
  final: string[]
  /** final의 id → 합친 목록의 순위(1부터) */
  was: Record<string, number>
  /** 재순위화한 후보 수(끄면 0) */
  reranked: number
  fetched: string[]
  recall: number
  tokens: number
  ms: number
}

const neededOf = (q: QId) => VECTOR_EVAL.find((e) => e.id === q)!.needed
const dotOf = (id: string) => NAMED.find((d) => d.id === id)!

export const runPipeline = ({ q, parts, top = RERANK_TOP }: { q: QId; parts: Parts; top?: number }): Run => {
  const candidates: Run['candidates'] = {
    ...(parts.vector ? { vector: candidatesOf({ q, searcher: 'vector' }) } : {}),
    ...(parts.keyword ? { keyword: candidatesOf({ q, searcher: 'keyword' }) } : {}),
  }
  const merged = mergeLists({ lists: candidates })
  const ids = merged.map((m) => m.id)
  const reranked = parts.rerank ? Math.min(top, ids.length) : 0
  const final = parts.rerank ? rerankTop({ q, ids, top: reranked }) : ids
  const fetched = final.slice(0, FETCH)
  return {
    candidates,
    merged,
    final,
    was: Object.fromEntries(ids.map((id, i) => [id, i + 1])),
    reranked,
    fetched,
    recall: recallOf({ fetched: fetched.map((id) => ({ id })), needed: neededOf(q) }),
    tokens: fetchedTokens(fetched.map(dotOf)),
    ms: searchTimeOf({ parts, reranked }),
  }
}

/** 평가 세트의 두 질문: 재현율과 가져온 양은 평균이고, 시간은 질문과 상관없다 */
export const evalOf = ({ parts, top }: { parts: Parts; top?: number }) => {
  const byQ = Object.fromEntries(VECTOR_EVAL.map((e) => [e.id, runPipeline({ q: e.id, parts, ...(top ? { top } : {}) })])) as Record<QId, Run>
  const runs = Object.values(byQ)
  return {
    byQ,
    recall: runs.reduce((a, r) => a + r.recall, 0) / runs.length,
    tokens: runs.reduce((a, r) => a + r.tokens, 0) / runs.length,
    ms: byQ.wide.ms,
  }
}
