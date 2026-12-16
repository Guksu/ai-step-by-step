// 21강의 수(설계 docs/lessons/21-hybrid-rerank.md 3절). 후보 · 키워드 점수 · 합치기 · 다시 줄 세우기 · 찾은 비율 · 시간 · 가져온 토큰을 표와 견준다
import { describe, expect, it } from 'vitest'
import {
  CHUNK_TERMS,
  COMBOS,
  evalOf,
  FETCH,
  KEYWORD_ENTRIES,
  KEYWORD_MS,
  keywordRanking,
  keywordScore,
  candidatesOf,
  mergeLists,
  partsOf,
  POOL,
  PROBES,
  QUESTION_TERMS,
  RARITY,
  RERANK_MS_PER,
  RERANK_SCORE,
  RERANK_TOP,
  rerankTop,
  RRF_OFFSET,
  runPipeline,
  searchTimeOf,
  TERM_WEIGHT,
  vectorRanking,
  VECTOR_MS,
  type Parts,
  type QId,
} from './hybrid'
import { fetchedTokens, msText, NAMED, rankOf, QUESTIONS, searchMs, searchRegions, STORE, US_PER_CHUNK, VECTOR_EVAL } from './vectors'

const QS: QId[] = ['number', 'wide']
const r3 = (n: number) => Math.round(n * 1000 * 1000) / 1000
const P = (o: Partial<Parts>): Parts => ({ vector: false, keyword: false, rerank: false, ...o })
const ALL_PARTS: Parts[] = [
  P({ vector: true }),
  P({ keyword: true }),
  P({ vector: true, keyword: true }),
  P({ vector: true, keyword: true, rerank: true }),
  P({ vector: true, rerank: true }),
  P({ keyword: true, rerank: true }),
]

describe('섞어 찾기 — 후보', () => {
  it('상수: 검색기마다 후보 4개, 가져올 개수 3, 구역 2개, 합치기 60, 다시 줄 세울 후보 5', () => {
    expect([POOL, FETCH, PROBES, RRF_OFFSET, RERANK_TOP]).toEqual([4, 3, 2, 60, 5])
  })

  it('벡터 검색의 후보는 지난 레슨의 근사 검색(구역 2개) 앞 4개 — 번호 질문에는 패딩 슬립온(5위)이 없다', () => {
    expect(candidatesOf({ q: 'number', searcher: 'vector' })).toEqual(['N1', 'N2', 'N3', 'J'])
    expect(candidatesOf({ q: 'wide', searcher: 'vector' })).toEqual(['A', 'C', 'D', 'B'])
    for (const q of QS) expect(vectorRanking({ q }).slice(0, POOL)).toEqual(searchRegions({ query: QUESTIONS[q], k: POOL, probes: PROBES }).map((d) => d.id))
    expect(vectorRanking({ q: 'number' }).indexOf('D') + 1).toBe(rankOf({ query: QUESTIONS.number, id: 'D' }))
    expect(vectorRanking({ q: 'number' })[4]).toBe('D')
  })

  it('키워드 검색의 차례와 후보', () => {
    expect(keywordRanking({ q: 'number' })).toEqual(['D', 'A', 'N1', 'N2', 'N3', 'J', 'F'])
    expect(keywordRanking({ q: 'wide' })).toEqual(['B', 'E', 'C', 'H', 'A', 'N1', 'N2', 'N3', 'J', 'F', 'D'])
    expect(candidatesOf({ q: 'number', searcher: 'keyword' })).toEqual(['D', 'A', 'N1', 'N2'])
    expect(candidatesOf({ q: 'wide', searcher: 'keyword' })).toEqual(['B', 'E', 'C', 'H'])
    expect(keywordRanking({ q: 'number' }).map((id) => keywordScore({ q: 'number', id }))).toEqual([8.6, 2.3, 2.2, 2.1, 2.0, 1.9, 1.8])
    expect(keywordRanking({ q: 'wide' }).map((id) => keywordScore({ q: 'wide', id }))).toEqual([4.1, 3.6, 3.0, 2.8, 2.3, 2.2, 2.1, 2.0, 1.9, 1.8, 1.7])
  })

  it('키워드 점수 = 질문 낱말마다 그 청크의 낱말 무게를 더한 값. 무게는 질문과 상관없이 청크마다 정해져 있다', () => {
    for (const q of QS)
      for (const d of NAMED) {
        const sum = QUESTION_TERMS[q].reduce((a, t) => a + (TERM_WEIGHT[d.id]?.[t] ?? 0), 0)
        expect(keywordScore({ q, id: d.id }), `${q} ${d.id}`).toBe(Math.round(sum * 10) / 10)
      }
    // 같은 청크 · 같은 낱말은 두 질문에서 같은 무게(패딩 슬립온의 발볼 넓-은 두 질문 모두 1.7)
    expect(keywordScore({ q: 'wide', id: 'D' })).toBe(TERM_WEIGHT.D.wide)
    expect(keywordScore({ q: 'number', id: 'D' })).toBe(Math.round((TERM_WEIGHT.D.wide! + TERM_WEIGHT.D.n30412!) * 10) / 10)
    // 청크의 낱말 목록과 무게 표가 같다
    for (const d of NAMED) expect(Object.keys(TERM_WEIGHT[d.id] ?? {}).sort(), d.id).toEqual([...(CHUNK_TERMS[d.id] ?? [])].sort())
  })

  it('키워드 점수의 설명: 질문 낱말이 있어야 점수가 있고, 드문 낱말의 무게가 늘 흔한 낱말보다 크다', () => {
    for (const q of QS)
      for (const d of NAMED) {
        const shares = (CHUNK_TERMS[d.id] ?? []).some((t) => QUESTION_TERMS[q].includes(t))
        expect(keywordScore({ q, id: d.id }) > 0, `${q} ${d.id}`).toBe(shares)
        expect(keywordRanking({ q }).includes(d.id)).toBe(shares)
      }
    expect(RARITY).toEqual(['n30412', 'winter', 'wide', 'shoes'])
    const weights = (t: string) => Object.values(TERM_WEIGHT).flatMap((w) => (w[t as keyof typeof w] !== undefined ? [w[t as keyof typeof w]!] : []))
    for (let i = 0; i < RARITY.length - 1; i += 1) expect(Math.min(...weights(RARITY[i])), RARITY[i]).toBeGreaterThan(Math.max(...weights(RARITY[i + 1])))
    // 30412는 그림의 청크 가운데 패딩 슬립온에만
    expect(NAMED.filter((d) => CHUNK_TERMS[d.id]?.includes('n30412')).map((d) => d.id)).toEqual(['D'])
    // 스노 부츠와 패딩 슬립온에는 "겨울" · "신발"이 없다
    for (const id of ['A', 'D']) for (const t of ['winter', 'shoes'] as const) expect(CHUNK_TERMS[id]).not.toContain(t)
    // 3단계 본문 "질문과 겹치는 낱말이 하나예요": 두 청크는 겨울 신발 질문과 낱말 하나(발볼 넓-)만 함께 가진다
    for (const id of ['A', 'D']) expect(CHUNK_TERMS[id].filter((t) => QUESTION_TERMS.wide.includes(t)), id).toEqual(['wide'])
    // 맞은 낱말 종류가 많은 청크가 앞
    for (const q of QS) {
      const n = (id: string) => (CHUNK_TERMS[id] ?? []).filter((t) => QUESTION_TERMS[q].includes(t)).length
      const r = keywordRanking({ q })
      for (let i = 0; i < r.length - 1; i += 1) expect(n(r[i]), `${q} ${r[i]}`).toBeGreaterThanOrEqual(n(r[i + 1]))
    }
  })
})

describe('섞어 찾기 — 합치기와 다시 줄 세우기', () => {
  it('합치기: 목록마다 1 ÷ (60 + 순위)를 더한다(× 1,000)', () => {
    const num = runPipeline({ q: 'number', parts: P({ vector: true, keyword: true }) }).merged
    expect(num.map((m) => m.id)).toEqual(['N1', 'N2', 'D', 'A', 'N3', 'J'])
    expect(num.map((m) => r3(m.score))).toEqual([32.266, 31.754, 16.393, 16.129, 15.873, 15.625])
    expect(num.map((m) => m.ranks)).toEqual([{ vector: 1, keyword: 3 }, { vector: 2, keyword: 4 }, { keyword: 1 }, { keyword: 2 }, { vector: 3 }, { vector: 4 }])
    const wide = runPipeline({ q: 'wide', parts: P({ vector: true, keyword: true }) }).merged
    expect(wide.map((m) => m.id)).toEqual(['B', 'C', 'A', 'E', 'D', 'H'])
    expect(wide.map((m) => r3(m.score))).toEqual([32.018, 32.002, 16.393, 16.129, 15.873, 15.625])
    expect(wide.map((m) => m.ranks)).toEqual([{ vector: 4, keyword: 1 }, { vector: 2, keyword: 3 }, { vector: 1 }, { keyword: 2 }, { vector: 3 }, { keyword: 4 }])
  })

  it('목록이 하나면 합친 차례는 그 목록 그대로', () => {
    for (const q of QS)
      for (const searcher of ['vector', 'keyword'] as const) {
        const list = candidatesOf({ q, searcher })
        expect(mergeLists({ lists: { [searcher]: list } }).map((m) => m.id)).toEqual(list)
      }
  })

  it('동점이 없다: 두 질문 × 조합 여섯의 합친 목록과 다시 줄 세운 점수가 모두 엄격한 내림차순', () => {
    for (const q of QS)
      for (const parts of ALL_PARTS) {
        const run = runPipeline({ q, parts })
        for (let i = 0; i < run.merged.length - 1; i += 1) expect(run.merged[i].score).toBeGreaterThan(run.merged[i + 1].score)
        const scored = run.merged.map((m) => RERANK_SCORE[q][m.id])
        expect(new Set(scored).size).toBe(scored.length)
      }
  })

  it('재순위 점수: 0 ~ 1, 모든 조합의 후보에 있다, 필요한 청크가 다른 후보보다 높다', () => {
    for (const q of QS) {
      const cands = new Set(ALL_PARTS.flatMap((parts) => runPipeline({ q, parts }).merged.map((m) => m.id)))
      for (const id of cands) {
        expect(RERANK_SCORE[q][id], `${q} ${id}`).toBeGreaterThan(0)
        expect(RERANK_SCORE[q][id]).toBeLessThan(1)
      }
      const needed = VECTOR_EVAL.find((e) => e.id === q)!.needed
      const low = Math.min(...needed.map((id) => RERANK_SCORE[q][id]))
      for (const id of cands) if (!needed.includes(id)) expect(RERANK_SCORE[q][id], `${q} ${id}`).toBeLessThan(low)
    }
  })

  it('다시 줄 세우기는 앞 top개만 바꾸고 나머지는 그대로', () => {
    const merged = ['B', 'C', 'A', 'E', 'D', 'H']
    expect(rerankTop({ q: 'wide', ids: merged, top: 3 })).toEqual(['A', 'C', 'B', 'E', 'D', 'H'])
    expect(rerankTop({ q: 'wide', ids: merged, top: 5 })).toEqual(['A', 'D', 'C', 'E', 'B', 'H'])
    expect(rerankTop({ q: 'wide', ids: merged, top: 6 })).toEqual(['A', 'D', 'C', 'E', 'B', 'H'])
    expect(rerankTop({ q: 'number', ids: ['N1', 'N2', 'D', 'A', 'N3', 'J'], top: 5 })).toEqual(['D', 'N1', 'N2', 'A', 'N3', 'J'])
  })

  it('옮긴 자리(was): 합친 목록의 순위', () => {
    const all = P({ vector: true, keyword: true, rerank: true })
    const wide = runPipeline({ q: 'wide', parts: all, top: 6 })
    expect(wide.final.map((id) => wide.was[id])).toEqual([3, 5, 2, 4, 1, 6])
    const num = runPipeline({ q: 'number', parts: all })
    expect(num.final.map((id) => num.was[id])).toEqual([3, 1, 2, 4, 5, 6])
    const moved = (r: typeof wide) => r.final.filter((id, i) => r.was[id] !== i + 1).length
    expect([moved(wide), moved(num)]).toEqual([4, 3])
    // 앞 3개만: 스노 부츠 ↑2, 겨울 신상품 공지 ↓2, 털 안감 부츠는 그대로
    const w3 = runPipeline({ q: 'wide', parts: all, top: 3 })
    expect(w3.final).toEqual(['A', 'C', 'B', 'E', 'D', 'H'])
    expect(w3.final.map((id) => w3.was[id])).toEqual([3, 2, 1, 4, 5, 6])
  })
})

describe('섞어 찾기 — 조합', () => {
  it('켜 둔 부품 넷: 합치기는 검색기를 둘 다 켰을 때만', () => {
    expect(COMBOS).toEqual(['vector', 'keyword', 'both', 'all'])
    expect(COMBOS.map(partsOf)).toEqual([P({ vector: true }), P({ keyword: true }), P({ vector: true, keyword: true }), P({ vector: true, keyword: true, rerank: true })])
  })

  it('조합 넷의 결과(가져온 3개 · 질문별 비율 · 평균 비율 · 평균 토큰 · 시간)', () => {
    const rows = COMBOS.map((c) => {
      const e = evalOf({ parts: partsOf(c) })
      return { c, num: e.byQ.number.fetched, wide: e.byQ.wide.fetched, rn: e.byQ.number.recall, rw: e.byQ.wide.recall, recall: e.recall, tokens: e.tokens, ms: msText(e.ms) }
    })
    expect(rows).toEqual([
      { c: 'vector', num: ['N1', 'N2', 'N3'], wide: ['A', 'C', 'D'], rn: 0, rw: 1, recall: 0.5, tokens: 380, ms: '250' },
      { c: 'keyword', num: ['D', 'A', 'N1'], wide: ['B', 'E', 'C'], rn: 1, rw: 0, recall: 0.5, tokens: 405, ms: '40' },
      { c: 'both', num: ['N1', 'N2', 'D'], wide: ['B', 'C', 'A'], rn: 1, rw: 0.5, recall: 0.75, tokens: 405, ms: '250' },
      { c: 'all', num: ['D', 'N1', 'N2'], wide: ['A', 'D', 'C'], rn: 1, rw: 1, recall: 1, tokens: 380, ms: '350' },
    ])
  })

  it('재순위 모델은 후보 밖을 올리지 못한다: 벡터 검색 + 다시 줄 세우기는 번호 질문 0%, 키워드 검색 + 다시 줄 세우기는 겨울 신발 질문 0%', () => {
    const v = evalOf({ parts: P({ vector: true, rerank: true }) })
    expect([v.byQ.number.recall, v.byQ.wide.recall, v.recall, msText(v.ms)]).toEqual([0, 1, 0.5, '330'])
    const k = evalOf({ parts: P({ keyword: true, rerank: true }) })
    expect([k.byQ.number.recall, k.byQ.wide.recall, k.recall, msText(k.ms)]).toEqual([1, 0, 0.5, '120'])
  })

  it('다시 줄 세울 후보 3 · 5 · 6: 시간 310 · 350 · 370, 평균 비율 75 · 100 · 100%', () => {
    const all = P({ vector: true, keyword: true, rerank: true })
    expect([3, 5, 6].map((top) => evalOf({ parts: all, top })).map((e) => [msText(e.ms), e.recall, e.tokens])).toEqual([
      ['310', 0.75, 405],
      ['350', 1, 380],
      ['370', 1, 380],
    ])
  })

  it('시간: 벡터 검색은 지난 레슨의 구역 2개, 키워드 검색 40, 동시에 돌면 긴 쪽, 합치기 0, 다시 줄 세우기는 후보마다 20', () => {
    expect(VECTOR_MS).toBe(searchMs({ chunks: STORE.big, probes: PROBES }))
    expect(msText(VECTOR_MS)).toBe('250')
    expect(KEYWORD_MS).toBe((KEYWORD_ENTRIES * US_PER_CHUNK) / 1000)
    expect(KEYWORD_MS).toBe(40)
    expect(RERANK_MS_PER).toBe(20)
    expect(searchTimeOf({ parts: P({ vector: true, keyword: true }), reranked: 0 })).toBe(VECTOR_MS)
    expect(searchTimeOf({ parts: P({ keyword: true }), reranked: 0 })).toBe(KEYWORD_MS)
    expect(searchTimeOf({ parts: P({ vector: true, keyword: true, rerank: true }), reranked: 6 })).toBe(VECTOR_MS + 120)
  })

  it('토큰: 지난 레슨의 가져온 양과 같은 셈(상품 380 · 공지가 하나면 430)', () => {
    const byId = (ids: string[]) => ids.map((id) => NAMED.find((d) => d.id === id)!)
    for (const q of QS)
      for (const parts of ALL_PARTS) {
        const run = runPipeline({ q, parts })
        expect(run.tokens).toBe(fetchedTokens(byId(run.fetched)))
        expect(run.fetched).toEqual(run.final.slice(0, FETCH))
      }
    expect(runPipeline({ q: 'wide', parts: P({ keyword: true }) }).tokens).toBe(430)
  })

  it('평가 세트는 지난 레슨 그대로(번호 질문 D, 겨울 신발 질문 A · D), 시간은 질문과 상관없다', () => {
    expect(VECTOR_EVAL.map((e) => [e.id, e.needed])).toEqual([
      ['wide', ['A', 'D']],
      ['number', ['D']],
    ])
    for (const parts of ALL_PARTS) {
      const e = evalOf({ parts })
      expect(e.byQ.number.ms).toBe(e.byQ.wide.ms)
      expect(e.ms).toBe(e.byQ.wide.ms)
    }
  })

  it('후보를 4개로 둔 까닭: 5개면 벡터 검색 + 다시 줄 세우기만으로 번호 질문을 찾는다', () => {
    const five = vectorRanking({ q: 'number' }).slice(0, POOL + 1)
    expect(five).toContain('D')
    expect(rerankTop({ q: 'number', ids: five, top: five.length }).slice(0, FETCH)).toContain('D')
    expect(candidatesOf({ q: 'number', searcher: 'vector' })).not.toContain('D')
  })
})
