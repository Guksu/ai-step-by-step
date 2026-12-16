// 21강 — 섞어 찾고 다시 줄 세우기. 숫자는 견본이고 설계(docs/lessons/21-hybrid-rerank.md) 3절의 표에서 온다.
// 벡터 검색(지난 레슨의 근사 검색)과 키워드 검색이 후보를 4개씩 내고, 합치기가 순위로 한 목록을 만들고, 재순위 모델이 앞의 후보를 다시 줄 세운다.
// 후보 · 합친 점수 · 순서 · 찾은 비율 · 시간 · 가져온 토큰은 손으로 적지 않고 여기서 센다 — 본문 · 칩 · 목록이 몰래 어긋나지 않게
import type { Text } from '../../engine/types'
import { fetchedTokens, NAMED, QUESTIONS, recallOf, searchMs, searchRegions, STORE, US_PER_CHUNK, VECTOR_EVAL, CHUNK_DOTS } from './vectors'

const T = (ko: string, en: string): Text => ({ ko, en })

export type QId = keyof typeof QUESTIONS
export type Searcher = 'vector' | 'keyword'
export type TermId = 'n30412' | 'winter' | 'wide' | 'shoes'

/** 검색기마다 후보 수. 가져올 개수(3)보다 하나 많다 — 5면 번호 질문의 벡터 후보에 패딩 슬립온(5위)이 들어 키워드 검색의 몫이 사라진다(설계 2절) */
export const POOL = 4
/** 가져올 개수(지난 레슨의 처음 값) */
export const FETCH = 3
/** 벡터 검색의 재는 구역 수(지난 레슨 7단계) */
export const PROBES = 2
/** 합치기: 목록마다 1 ÷ (60 + 순위) */
export const RRF_OFFSET = 60
/** 다시 줄 세울 후보 수(8단계에서 고른다) */
export const RERANK_TOP = 5
/** 질문 낱말의 청크 목록에 적힌 청크 수(견본) */
export const KEYWORD_ENTRIES = 40_000
/** 재순위 모델이 후보 하나를 읽는 시간(밀리초, 견본) */
export const RERANK_MS_PER = 20

// ── 키워드 검색 ───────────────────────────────────────────

/** 낱말의 화면 이름 */
export const TERMS: Record<TermId, Text> = {
  n30412: T('30412', '30412'),
  winter: T('겨울', 'winter'),
  wide: T('발볼 넓-', 'wide'),
  shoes: T('신발', 'shoes'),
}

/** 드문 낱말부터: 30412는 한 청크에만, "겨울"은 겨울 상품 · 공지에, "발볼 넓-"은 발볼 상품마다, "신발"은 신발 글에 흔하다 — 그래도 상품 · 번호처럼 거의 모든 글에 나오는 낱말(불용어로 빼는 쪽)보다는 드물다 */
export const RARITY: TermId[] = ['n30412', 'winter', 'wide', 'shoes']

export const QUESTION_TERMS: Record<QId, TermId[]> = {
  number: ['n30412', 'wide'],
  wide: ['winter', 'shoes', 'wide'],
}

/**
 * 청크마다 든 낱말의 무게(견본). 질문과 상관없이 청크에 매인 값이다 — 드문 낱말일수록, 그 청크에 자주 나올수록 크다(BM25의 두 요소).
 * 무게는 낱말끼리 겹치지 않게 골랐다: 30412 > 겨울 > 발볼 넓- > 신발(테스트가 지킨다).
 * 스노 부츠 · 패딩 슬립온의 청크는 겨울 이야기를 "눈길" · "패딩" 같은 다른 낱말로 해서 "겨울" · "신발"이 없다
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

/** 청크에 든 낱말(무게 표의 열쇠) */
export const CHUNK_TERMS: Record<string, TermId[]> = Object.fromEntries(Object.entries(TERM_WEIGHT).map(([id, w]) => [id, Object.keys(w) as TermId[]]))

/** 키워드 점수: 질문 낱말마다 그 청크의 무게를 더한다(소수 한 자리) */
export const keywordScore = ({ q, id }: { q: QId; id: string }) => {
  const w = TERM_WEIGHT[id] ?? {}
  return Math.round(QUESTION_TERMS[q].reduce((a, t) => a + (w[t] ?? 0), 0) * 10) / 10
}

/** 키워드 검색의 차례: 점수가 0보다 큰 청크만, 점수 내림차순 */
export const keywordRanking = ({ q }: { q: QId }) =>
  CHUNK_DOTS.map((d) => ({ id: d.id, s: keywordScore({ q, id: d.id }) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.id)

// ── 벡터 검색 ─────────────────────────────────────────────

/** 벡터 검색의 차례: 지난 레슨의 근사 검색(구역 2개)이 재는 청크를 가까운 차례로 */
export const vectorRanking = ({ q }: { q: QId }) => searchRegions({ query: QUESTIONS[q], k: CHUNK_DOTS.length, probes: PROBES }).map((d) => d.id)

export const candidatesOf = ({ q, searcher }: { q: QId; searcher: Searcher }) => (searcher === 'vector' ? vectorRanking({ q }) : keywordRanking({ q })).slice(0, POOL)

// ── 합치기 ────────────────────────────────────────────────

export type MergedRow = { id: string; score: number; ranks: Partial<Record<Searcher, number>> }

/** 순위만 쓴다(RRF): 청크마다 목록별로 1 ÷ (60 + 순위)를 더하고 큰 차례로. 목록이 하나면 그 차례 그대로 */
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

// ── 다시 줄 세우기 ────────────────────────────────────────

/** 재순위 점수(견본, 0 ~ 1): 질문과 청크를 함께 읽고 맞는 정도. 발볼 넓은 · 겨울에 맞는 청크가 높다 */
export const RERANK_SCORE: Record<QId, Record<string, number>> = {
  number: { D: 0.94, N1: 0.41, N2: 0.38, A: 0.3, N3: 0.27, J: 0.22 },
  wide: { A: 0.91, D: 0.87, C: 0.52, E: 0.4, B: 0.33, H: 0.08 },
}

/** 앞 top개만 재순위 점수로 다시 줄 세우고 나머지는 그대로 */
export const rerankTop = ({ q, ids, top }: { q: QId; ids: string[]; top: number }) => [
  ...ids.slice(0, top).sort((a, b) => RERANK_SCORE[q][b] - RERANK_SCORE[q][a]),
  ...ids.slice(top),
]

// ── 시간(견본) ────────────────────────────────────────────

/** 벡터 검색: 지난 레슨의 구역 2개(250밀리초) */
export const VECTOR_MS = searchMs({ chunks: STORE.big, probes: PROBES })
/** 키워드 검색: 질문 낱말의 청크 목록 4만 개를 1마이크로초씩(지난 레슨과 같은 견본). 두 질문에 같은 견본 값을 쓴다 — 실제로는 낱말 목록의 길이에 따라 질문마다 다르다(2단계 forBuilders) */
export const KEYWORD_MS = (KEYWORD_ENTRIES * US_PER_CHUNK) / 1000

export type Parts = { vector: boolean; keyword: boolean; rerank: boolean }

/** 켠 검색기는 동시에 돈다(긴 쪽) + 합치기 0 + 다시 줄 세운 후보 × 20 */
export const searchTimeOf = ({ parts, reranked }: { parts: Parts; reranked: number }) =>
  Math.max(parts.vector ? VECTOR_MS : 0, parts.keyword ? KEYWORD_MS : 0) + reranked * RERANK_MS_PER

// ── 조합 ──────────────────────────────────────────────────

/** 9단계의 켜 둔 부품. 합치기는 검색기를 둘 다 켰을 때 켜진다 */
export const COMBOS = ['vector', 'keyword', 'both', 'all'] as const
export type Combo = (typeof COMBOS)[number]
export const partsOf = (c: Combo): Parts => ({ vector: c !== 'keyword', keyword: c !== 'vector', rerank: c === 'all' })

export type Run = {
  candidates: Partial<Record<Searcher, string[]>>
  merged: MergedRow[]
  /** 다시 줄 세운 뒤(끄면 합친 차례) */
  final: string[]
  /** final의 id → 합친 목록의 순위(1부터) */
  was: Record<string, number>
  /** 다시 줄 세운 후보 수(끄면 0) */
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

/** 평가 세트의 두 질문: 찾은 비율 · 가져온 양은 평균, 시간은 질문과 상관없다 */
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
