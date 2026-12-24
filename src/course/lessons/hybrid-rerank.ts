// 21강: 하이브리드 검색과 재순위화(개발자 과정의 세 번째 레슨). 설계는 docs/lessons/21-hybrid-rerank.md(이야기, 숫자, 장면, 10단계)에, 글 규칙은 docs/writing.md 7.20절, 7.22절, 7.23절에 있다.
// 지난 레슨 끝에서 벡터 검색은 번호 질문의 패딩 슬립온을 놓쳤다. 이 레슨에서는 키워드 검색을 더하고(하이브리드 검색), 두 목록을 순위로 합치고, 재순위 모델로 순서를 다시 매긴다.
// 숫자는 예시다. 후보, 키워드 점수, 합친 순서, 재순위 점수, 재현율, 시간, 가져온 토큰은 lib/hybrid.ts에서 센다
import type { BarItem, BarsEntity, BarTag, BubbleEntity, CardEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, Text } from '../../engine/types'
import { askBurst, bubble, fmt, model as shopModel, packetsOf, T } from '../lib'
import {
  type Combo,
  COMBOS,
  evalOf,
  FETCH,
  KEYWORD_ENTRIES,
  KEYWORD_MS,
  keywordRanking,
  keywordScore,
  partsOf,
  type Parts,
  POOL,
  type QId,
  RERANK_MS_PER,
  RERANK_SCORE,
  RERANK_TOP,
  runPipeline,
  type Run,
  type Searcher,
  VECTOR_MS,
  vectorRanking,
} from '../lib/hybrid'
import { barP, distanceOf, distText, msText, NAMED, QUESTIONS, rankOf, VECTOR_EVAL } from '../lib/vectors'
import { nextLessonMeta, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const ON = { vector: true, keyword: true, rerank: true } satisfies Parts
const P = (o: Partial<Parts>): Parts => ({ vector: false, keyword: false, rerank: false, ...o })

/** 단계마다 쓰는 실행 결과 */
const RUN = {
  vecNum: runPipeline({ q: 'number', parts: P({ vector: true }) }),
  kwNum: runPipeline({ q: 'number', parts: P({ keyword: true }) }),
  kwWide: runPipeline({ q: 'wide', parts: P({ keyword: true }) }),
  vecWide: runPipeline({ q: 'wide', parts: P({ vector: true }) }),
  bothNum: runPipeline({ q: 'number', parts: P({ vector: true, keyword: true }) }),
  bothWide: runPipeline({ q: 'wide', parts: P({ vector: true, keyword: true }) }),
  /** 7단계: 합친 후보 6개 모두 */
  allWide: runPipeline({ q: 'wide', parts: ON, top: 6 }),
  /** 8단계 그림: 앞 3개만 */
  top3Wide: runPipeline({ q: 'wide', parts: ON, top: 3 }),
}
/** 8단계: 재순위화할 후보 수 */
const TOPS = [3, RERANK_TOP, 6] as const
const EVAL_TOP = Object.fromEntries(TOPS.map((n) => [n, evalOf({ parts: ON, top: n })])) as Record<(typeof TOPS)[number], ReturnType<typeof evalOf>>
const EVAL = Object.fromEntries(COMBOS.map((c) => [c, evalOf({ parts: partsOf(c) })])) as Record<Combo, ReturnType<typeof evalOf>>

const pct = (r: number) => `${Math.round(r * 100)}%`
const MS = {
  vector: msText(VECTOR_MS),
  keyword: msText(KEYWORD_MS),
  rerankAll: msText(RUN.allWide.ms),
  rerankAdd: msText(RUN.allWide.reranked * RERANK_MS_PER),
  per: String(RERANK_MS_PER),
}
/** 번호 질문에서 패딩 슬립온의 벡터 검색 순위와 거리(지난 레슨과 같다) */
const D_RANK = rankOf({ query: QUESTIONS.number, id: 'D' })
const dot = (id: string) => NAMED.find((d) => d.id === id)!
const D_DIST = distText(distanceOf(dot('D'), QUESTIONS.number))
/** 겨울 신발 질문의 키워드 검색 순위 */
const KW_RANK = { A: keywordRanking({ q: 'wide' }).indexOf('A') + 1, D: keywordRanking({ q: 'wide' }).indexOf('D') + 1 }
const mergedRank = (run: Run, id: string) => run.merged.findIndex((m) => m.id === id) + 1

/** 개발자 과정의 다음 레슨(RAG 전체 흐름) */
const NEXT_READY = nextReadyLessonMeta({ id: 'hybrid-rerank', track: 'builder' })!
/** 목록의 바로 다음 레슨(준비 여부와 상관없이) */
export const NEXT = nextLessonMeta('hybrid-rerank')!

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')
const ASK = { number: VECTOR_EVAL[1].ask, wide: VECTOR_EVAL[0].ask }
/** 두 평가 질문의 화면 이름(1단계와 3단계에서 소개한다) */
export const Q_NAME: Record<QId, Text> = { number: T('번호 질문', 'The number question'), wide: T('겨울 신발 질문', 'The winter question') }
const ANSWER = {
  notFound: T('말씀하신 상품 번호를 찾지 못했어요. 상담원에게 연결해 드릴게요.', "I couldn't find that product number. Let me connect you to an agent."),
  notFoundShoes: T('말씀하신 신발을 찾지 못했어요. 상담원에게 연결해 드릴게요.', "I couldn't find shoes like that. Let me connect you to an agent."),
  number: T('상품 번호 30412는 패딩 슬립온이에요. 발볼 넓게 나왔고, 정사이즈로 고르세요.', 'Product 30412 is the padded slip-ons. They run wide, and true to size is the right pick.'),
  missing: T('스노 부츠가 발볼 넓게 나왔어요. 반 치수 크게 고르세요.', 'The snow boots run wide. Go half a size up.'),
  right: T(
    '스노 부츠와 패딩 슬립온이 발볼 넓게 나왔어요. 스노 부츠는 반 치수 크게, 패딩 슬립온은 정사이즈로 고르세요.',
    'The snow boots and the padded slip-ons both run wide. Go half a size up for the boots and true to size for the slip-ons.',
  ),
}
type AnswerId = keyof typeof ANSWER
/** 답의 토큰 수(예시). 쓰기 묶음의 패킷 수를 정한다 */
const ANSWER_TOKENS: Record<AnswerId, number> = { notFound: 25, notFoundShoes: 25, number: 30, missing: 20, right: 40 }
const ANSWER_NAME: Partial<Record<AnswerId, Text>> = { notFound: T('못 찾음', 'Not found'), notFoundShoes: T('못 찾음', 'Not found'), missing: T('빠진 답', 'Missing part') }

const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const nameOf = (id: string) => dot(id).name!
const lower = (id: string) => nameOf(id).en.toLowerCase()
const tokensOf = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const msOf = (s: string) => T(`${s}밀리초`, `${s} ms`)
export const PARTS_LABEL = T('켜 둔 요소', 'Parts on')
const COMBO_LABEL: Record<Combo, Text> = {
  vector: T('벡터', 'Vector'),
  keyword: T('키워드', 'Keyword'),
  both: T('벡터 + 키워드', 'Vector + keyword'),
  all: T('셋 다', 'All three'),
}

// ── 자리 ──────────────────────────────────────────────────
// 넓은 배치는 두 줄이다(설계 13-3). 아래 줄은 휴대폰 → 벡터 검색 · 키워드 검색 → 합치기, 위 줄은 재순위 모델 → 모델.
// 순위 목록과 패널은 왼쪽 위, 답 말풍선은 오른쪽 위에 둔다. 600×520 무대에는 카드 다섯, 목록, 답까지 두면 자리가 없어서 질문 말풍선은 두지 않는다.
// 어느 질문인지는 목록 제목 앞의 질문 이름(LIST_Q)으로 알린다. 질문 선과 답 선이 나란히 지나 이름 자리가 없으므로 선에는 이름을 달지 않는다.
// 이름 라벨은 카드 앞 꼭짓점 아래에 붙으므로, 들어오는 선은 앞면 가운데로 축을 따라 곧게 들어가야 라벨 밑을 지나지 않는다.
// 좁은 배치에는 모델, 휴대폰, 답이 없다. 합치기를 가운데에 두고 키워드 검색은 앞(+y 축, 곧은 선), 벡터 검색은 왼쪽 뒤(다리 선)에 둔다.
// 재순위 모델은 벡터 검색과 같은 왼쪽 뒤 자리에 둔다. 7, 8, 10단계에서는 검색기를, 9단계에서는 재순위 모델을 넓은 배치에만 그리므로 둘이 한 장면에 함께 나오지 않는다.
// 9단계에서 재순위 모델을 켰는지는 두 배치 모두 패널의 넷째 줄에 적는다

const AT: Record<string, Placement> = {
  // 모델과 휴대폰의 좁은 배치 자리는 쓰지 않는다(only: 'wide')
  model: { wide: [-360, -160], tall: [0, 0] },
  rerank: { wide: [-120, -320], tall: [-290, 0] },
  merge: { wide: [0, 0], tall: [0, 0] },
  vector: { wide: [-200, 200], tall: [-220, 20] },
  keyword: { wide: [200, -200], tall: [0, 320] },
  phone: { wide: [-520, 80], tall: [0, 0] },
  list: { wide: [0.2, 0.15], tall: [0.1, 9.9] },
  answer: { wide: [9.9, 0.15], tall: [0.12, 8.6] },
  panel: { wide: [0.2, 0.3], tall: [0.12, 9.9] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
}

// ── 지표 ──────────────────────────────────────────────────
// 지난 레슨과 같은 셋: 가져온 양, 검색 시간, 재현율. 8단계와 9단계는 평가 세트 두 질문의 평균이다(가져온 양도 평균. writing.md 7.23)

type Tone = 'good' | 'bad'
type ChipIn = { fetched?: number | null; ms?: string | null; recall?: number | null; tones?: { fetched?: Tone; ms?: Tone; recall?: Tone } }
const chips = ({ fetched = null, ms = null, recall = null, tones = {} }: ChipIn): Metrics => ({
  fetched: fetched === null ? null : { value: tokensOf(fetched), ...(tones.fetched ? { tone: tones.fetched } : {}) },
  time: ms === null ? null : { value: msOf(ms), ...(tones.ms ? { tone: tones.ms } : {}) },
  recall: recall === null ? null : { value: pct(recall), ...(tones.recall ? { tone: tones.recall } : {}) },
})
const noChips: Metrics = { fetched: null, time: null, recall: null }

// ── 그림 요소 ─────────────────────────────────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone, only: 'wide' }
/** 다섯을 두 줄로 세우면 목록이 그림을 덮으므로 모델은 넓은 배치에만 둔다. 좁은 배치에는 검색 카드 넷과 순위 목록만 그린다(모델이 받는 청크는 목록의 선으로 구분한다) */
const model = { ...shopModel, at: AT.model, only: 'wide' as const }
export const CARD_NAME = {
  vector: T('벡터 검색', 'Vector search'),
  keyword: T('키워드 검색', 'Keyword search'),
  merge: T('합치기', 'Merge'),
  rerank: T('재순위 모델', 'Reranker'),
}
/** 꺼 둔 카드는 회색(state: dead)으로 그린다. 점선(ghost)은 "아직 나오지 않은 자리"를 뜻하므로 쓰지 않는다 */
const card = ({ id, on = true, wideOnly = false }: { id: keyof typeof CARD_NAME; on?: boolean; wideOnly?: boolean }): CardEntity => ({
  kind: 'card',
  icon: ({ vector: 'near', keyword: 'search', merge: 'merge', rerank: 'sort' } as const)[id],
  label: CARD_NAME[id],
  role: ({ vector: 'data', keyword: 'tool', merge: 'system', rerank: 'model' } as const)[id],
  at: AT[id],
  ...(on ? {} : { state: 'dead' as const }),
  ...(wideOnly ? { only: 'wide' as const } : {}),
})

/**
 * 목록 제목 앞의 질문 이름. 질문 말풍선이 없으므로 어느 질문의 목록인지 여기에 적는다. 넓은 배치에서 카드 다섯, 목록, 답 말풍선에 질문 말풍선까지 두면 무대에 들어가지 않고,
 * 휴대폰 → 모델 선에 이름을 달면 나란히 지나는 답 선 때문에 이름이 들어갈 자리가 없다(엔진은 자리가 없으면 이름을 그리지 않는다). 좁은 배치에도 보인다
 */
const LIST_Q: Record<QId, Text> = { number: T('번호 질문', 'Number question'), wide: T('겨울 신발 질문', 'Winter question') }

const reply = ({ answer, live }: { answer: AnswerId; live: NonNullable<BubbleEntity['live']> }): BubbleEntity => {
  const name = ANSWER_NAME[answer]
  return {
    ...bubble({
      from: 'ai',
      name: name ? T(`${CHATBOT.ko} · ${name.ko}`, `${CHATBOT.en} · ${name.en}`) : CHATBOT,
      text: ANSWER[answer],
      maxWidth: { wide: 200, tall: 330 },
      at: AT.answer,
      live,
    }),
    ...(name ? { tone: 'bad' as const } : {}),
    only: 'wide',
  }
}

// ── 선 ────────────────────────────────────────────────────

const LINKS: Record<string, Link> = {
  ask: {
    from: 'phone',
    to: 'model',
    fromAnchor: { side: 'right', at: 0.65 },
    toAnchor: { side: 'bottom', at: 0.5 },
  },
  write: { from: 'model', to: 'phone', fromAnchor: { side: 'bottom', at: 0.15 }, toAnchor: { side: 'right', at: 0.25 } },
  // 넓은 배치: 모델의 아래 면은 질문 선과 답 선이 쓰고, 그 오른쪽 끝으로 들어오면 선이 모델 이름 라벨에 바짝 붙는다(패킷이 라벨 모서리를 지난다).
  // 그래서 벡터 검색의 오른쪽 면에서 나가 앞으로 돌아, 모델의 오른쪽 면 가운데로 −x 축을 따라 곧게 들어간다
  vecDirect: {
    from: 'vector',
    to: 'model',
    fromAnchor: { wide: 'right', tall: 'auto' },
    toAnchor: { wide: { side: 'right', at: 0.5 }, tall: 'auto' },
    via: { wide: [[-60, 200], [-60, -160]] },
  },
  kwDirect: { from: 'keyword', to: 'model' },
  // 좁은 배치: 벡터 검색은 합치기의 왼쪽 뒤에 있어 다리 선으로 건너간다(검색기 둘을 다 합치기 앞에 두면 294 폭에 들어가지 않는다).
  // 지붕의 오른쪽 끝에서 떠나야 선이 제 옆면 위로 그어지지 않는다
  vecOut: {
    from: 'vector',
    to: 'merge',
    over: { wide: false, tall: 18 },
    fromAnchor: { wide: 'auto', tall: { roof: 0.95, across: 0.1 } },
    toAnchor: { wide: 'auto', tall: { roof: 0.3, across: 0.3 } },
  },
  kwOut: { from: 'keyword', to: 'merge' },
  mergeOut: { from: 'merge', to: 'model' },
  // 넓은 배치: 합치기에서 곧장 오른쪽 위로 오르면 재순위 모델의 이름 라벨 밑을 지나므로, 왼쪽 위로 먼저 꺾어 아랫변으로 곧게 들어간다
  toRerank: {
    from: 'merge',
    to: 'rerank',
    fromAnchor: { wide: 'left', tall: 'auto' },
    toAnchor: { wide: { side: 'bottom', at: 0.6 }, tall: 'auto' },
    via: { wide: [[-80, 0]] },
  },
  // 같은 아랫변에서 나가되, 들어오는 선과 떨어진 왼쪽 끝에서 출발한다
  rerankOut: { from: 'rerank', to: 'model', fromAnchor: { wide: { side: 'bottom', at: 0.1 }, tall: 'auto' }, toAnchor: { wide: 'right', tall: 'auto' } },
}
const links = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, LINKS[id]]))

// ── 흐름 ──────────────────────────────────────────────────

type Pipe = {
  /** 검색기 → (합치기) 묶음: [선, 패킷 수] */
  searchers: [string, number][]
  /** 검색기 뒤로 이어지는 묶음(순서대로): [선, 패킷 수] */
  then: [string, number][]
  answer?: AnswerId
  ask?: boolean
}
/** 질문 → 검색기 묶음(동시에, 키워드 검색이 먼저 닿는다) → 뒤의 묶음 → 답 */
const flowsOf = ({ searchers, then, answer, ask = true }: Pipe): { flows: Flow[]; live?: NonNullable<BubbleEntity['live']> } => {
  const flows: Flow[] = []
  if (ask) flows.push(askBurst(4))
  const first = searchers.map(([route, count]): Flow => ({
    id: `c-${route}`,
    route: [route],
    kind: 'chunk',
    mode: 'burst',
    count,
    gap: 40,
    ...(ask ? { after: 'ask' } : {}),
    // 벡터 검색이 더 오래 걸리므로 키워드 묶음보다 늦게 떠난다
    ...(route.startsWith('vec') ? { delay: 0.4 } : {}),
  }))
  flows.push(...first)
  let prev: string[] = first.map((f) => f.id)
  for (const [route, count] of then) {
    const f: Flow = { id: `c-${route}`, route: [route], kind: 'chunk', mode: 'burst', count, gap: 40, ...(prev.length ? { after: prev.length === 1 ? prev[0] : prev } : {}) }
    flows.push(f)
    prev = [f.id]
  }
  if (!answer) return { flows }
  const n = packetsOf(ANSWER_TOKENS[answer])
  const write: Flow = { id: 'write', route: ['write'], kind: 'token', mode: 'burst', count: n, gap: 34, after: prev.length === 1 ? prev[0] : prev }
  flows.push(write)
  return { flows, live: { flow: write.id, from: 0, over: n } }
}

// ── 순위 목록 ─────────────────────────────────────────────

const TAG: Record<Searcher, { ko: string; en: string; sko: string; sen: string; role: 'data' | 'tool' }> = {
  vector: { ko: '벡터', en: 'Vector', sko: '벡', sen: 'V', role: 'data' },
  keyword: { ko: '키워드', en: 'Keyword', sko: '키', sen: 'K', role: 'tool' },
}
/** 합친 목록의 줄 끝 라벨: 찾은 검색기와 그 목록의 순위("벡터 4", 좁은 배치 "벡4") */
const tagsOf = (ranks: Partial<Record<Searcher, number>>): BarTag[] =>
  (['vector', 'keyword'] as const).flatMap((s) => {
    const r = ranks[s]
    if (r === undefined) return []
    const t = TAG[s]
    return [{ text: T(`${t.ko} ${r}`, `${t.en} ${r}`), short: T(`${t.sko}${r}`, `${t.sen}${r}`), role: t.role }]
  })

const markOf = ({ id, fetched, q: qid }: { id: string; fetched: string[]; q: QId }): 'hit' | 'miss' | undefined => {
  const needed = VECTOR_EVAL.find((e) => e.id === qid)!.needed
  return needed.includes(id) ? (fetched.includes(id) ? 'hit' : 'miss') : undefined
}

const list = (over: Partial<BarsEntity> & { items: BarItem[] }): BarsEntity => ({ kind: 'bars', maxRows: { wide: 5, tall: 5 }, at: AT.list, numbered: true, cutAfter: FETCH, ...over })
const score2 = (n: number) => T(n.toFixed(2), n.toFixed(2))

/**
 * 합친 목록(5, 6단계): 줄 끝 라벨에 검색기와 순위가 있으므로, 값 칸에는 순위를 또 적지 않고 그 청크가 든 목록 수를 적는다.
 * 글이 없으면 엔진이 막대 비율(p)을 "0%"로 적으므로 값 칸은 비울 수 없다
 */
const listsText = (n: number) => T(`×${n}`, `×${n}`)
const mergedList = ({ run, q: qid, prefix }: { run: Run; q: QId; prefix: string }) =>
  list({
    title: T('합친 목록', 'Merged list'),
    bars: false,
    items: run.merged.map((m) => ({ id: `${prefix}-${m.id}`, label: nameOf(m.id), p: 0, text: listsText(Object.keys(m.ranks).length), tags: tagsOf(m.ranks), ...withMark(markOf({ id: m.id, fetched: run.fetched, q: qid })) })),
  })
const withMark = (mark: 'hit' | 'miss' | undefined) => (mark ? { mark } : {})

/** 재순위화한 목록(7, 8단계): 값은 재순위 점수이고, 재순위화하지 않은 줄은 "—"로 적는다. 이 목록에서 볼 것은 재순위 점수와 옮겨 간 칸(↑, ↓)이다.
 *  검색기 라벨까지 달면 좁은 배치에서 줄이 두 줄로 내려가 목록이 그림을 덮으므로 달지 않는다 */
const rerankedList = ({ run, q: qid, prefix, title }: { run: Run; q: QId; prefix: string; title: Text }) =>
  list({
    title,
    bars: false,
    items: run.final.map((id, i) => {
      return {
        id: `${prefix}-${id}`,
        label: nameOf(id),
        p: 0,
        text: i < run.reranked ? score2(RERANK_SCORE[qid][id]) : T('—', '—'),
        was: run.was[id],
        ...withMark(markOf({ id, fetched: run.fetched, q: qid })),
      }
    }),
  })

// ── 9단계: 켜 둔 요소 ──────────────────────────────────────

const isCombo = (v: ControlValue): v is Combo => typeof v === 'string' && (COMBOS as readonly string[]).includes(v)

/** 9단계 묶음의 패킷 수: 검색기마다 후보 4개, 재순위 모델로 가는 묶음은 합친 목록(재순위 모델을 켜면 앞 5개), 모델로는 가져올 3개 */
export const comboFlowCounts = (c: Combo) => {
  const parts = partsOf(c)
  const merged = runPipeline({ q: 'number', parts }).merged.length
  return {
    vecOut: parts.vector ? POOL : 0,
    kwOut: parts.keyword ? POOL : 0,
    toRerank: parts.rerank ? Math.min(RERANK_TOP, merged) : merged,
    rerankOut: FETCH,
  }
}

const evalPanel = (c: Combo): PanelEntity => {
  const e = EVAL[c]
  return {
    kind: 'panel',
    title: T('평가 세트의 재현율', 'Recall on the eval set'),
    lines: [
      { label: Q_NAME.number, value: T(pct(e.byQ.number.recall), pct(e.byQ.number.recall)) },
      { label: Q_NAME.wide, value: T(pct(e.byQ.wide.recall), pct(e.byQ.wide.recall)) },
      { label: T('평균', 'Average'), value: T(pct(e.recall), pct(e.recall)), strong: true },
      // 좁은 배치에는 재순위 모델 카드가 없어서 "벡터 + 키워드"와 "셋 다"가 같아 보인다. 그래서 켜졌는지를 패널에 적는다
      { label: CARD_NAME.rerank, value: partsOf(c).rerank ? T('켜짐', 'on') : T('꺼짐', 'off'), word: true },
    ],
    width: { wide: 280, tall: 330 },
    stackTight: true,
    at: AT.panel,
  }
}

export const partsView = (value: ControlValue) => {
  const c: Combo = isCombo(value) ? value : 'all'
  const parts = partsOf(c)
  const e = EVAL[c]
  const n = comboFlowCounts(c)
  const both = parts.vector && parts.keyword
  const { flows } = flowsOf({
    ask: false,
    searchers: [...(parts.vector ? [['vecOut', n.vecOut] as [string, number]] : []), ...(parts.keyword ? [['kwOut', n.kwOut] as [string, number]] : [])],
    then: [
      ['toRerank', n.toRerank],
      ['rerankOut', n.rerankOut],
    ],
  })
  const scene: Scene = {
    entities: {
      vector: card({ id: 'vector', on: parts.vector }),
      keyword: card({ id: 'keyword', on: parts.keyword }),
      merge: card({ id: 'merge', on: both }),
      rerank: card({ id: 'rerank', on: parts.rerank, wideOnly: true }),
      model,
      evalPanel: evalPanel(c),
    },
    links: links(...(parts.vector ? ['vecOut'] : []), ...(parts.keyword ? ['kwOut'] : []), 'toRerank', 'rerankOut'),
    flows,
  }
  // 좋아짐/나빠짐은 처음 값(셋 다)과 비교한다
  const all = EVAL.all
  const tones: ChipIn['tones'] = {
    ...(e.tokens > all.tokens ? { fetched: 'bad' as const } : {}),
    ...(e.ms < all.ms ? { ms: 'good' as const } : {}),
    ...(e.recall < all.recall ? { recall: 'bad' as const } : {}),
  }
  const announce = T(
    `${PARTS_LABEL.ko}: ${COMBO_LABEL[c].ko}. 재현율 ${pct(e.recall)}, 검색 시간 ${msText(e.ms)}밀리초, 가져온 양 ${fmt(e.tokens)}토큰.`,
    `${PARTS_LABEL.en}: ${COMBO_LABEL[c].en}. Recall ${pct(e.recall)}, search time ${msText(e.ms)} ms, ${fmt(e.tokens)} tokens fetched.`,
  )
  return { scene, metrics: chips({ fetched: e.tokens, ms: msText(e.ms), recall: e.recall, tones }), announce }
}

// ── 10단계 요약표 ─────────────────────────────────────────

const recap: PanelEntity = {
  kind: 'panel',
  title: T('하이브리드 검색과 재순위화', 'Hybrid search and reranking'),
  lines: [
    { label: CARD_NAME.vector, value: T(`뜻이 가까운 청크, ${MS.vector}밀리초`, `Close in meaning, ${MS.vector} ms`), word: true },
    { label: CARD_NAME.keyword, value: T(`같은 단어가 든 청크, ${MS.keyword}밀리초`, `Same words, ${MS.keyword} ms`), word: true },
    { label: CARD_NAME.merge, value: T('순위로 매긴 점수를 더해요', 'Adds points by rank'), word: true },
    { label: T('재순위화', 'Reranking'), value: T(`앞 ${RERANK_TOP}개, ${RERANK_TOP * RERANK_MS_PER}밀리초`, `Top ${RERANK_TOP}, ${RERANK_TOP * RERANK_MS_PER} ms`), word: true },
    { label: T('가져올 개수', 'Chunks to fetch'), value: T(`${FETCH}개, ${fmt(EVAL.all.tokens)}토큰`, `${FETCH}, ${fmt(EVAL.all.tokens)} tokens`), word: true },
  ],
  width: { wide: 330, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 단계 장면 ─────────────────────────────────────────────

const vecNum = RUN.vecNum
const vecNumList = list({
  title: T('벡터 검색', 'Vector search'),
  numbered: undefined,
  items: [
    ...vecNum.fetched.map((id) => {
      const d = distanceOf(dot(id), QUESTIONS.number)
      return { id: `vn-${id}`, label: nameOf(id), p: barP(d), text: T(distText(d), distText(d)) }
    }),
    { id: 'vn-D', label: nameOf('D'), p: barP(distanceOf(dot('D'), QUESTIONS.number)), text: T(`${D_RANK}위 · ${D_DIST}`, `#${D_RANK} · ${D_DIST}`), mark: 'miss' as const },
  ],
})

const kwList = ({ qid, prefix, rows, missed = [] }: { qid: QId; prefix: string; rows: string[]; missed?: string[] }) => {
  const top = keywordScore({ q: qid, id: keywordRanking({ q: qid })[0] })
  const fetched = rows.slice(0, FETCH)
  const rankOfKw = (id: string) => keywordRanking({ q: qid }).indexOf(id) + 1
  return list({
    title: T('키워드 검색', 'Keyword search'),
    ...(missed.length ? { numbered: undefined, bars: false as const } : {}),
    items: [
      ...rows.map((id) => {
        const s = keywordScore({ q: qid, id })
        return { id: `${prefix}-${id}`, label: nameOf(id), p: s / top, text: T(s.toFixed(1), s.toFixed(1)), ...withMark(markOf({ id, fetched, q: qid })) }
      }),
      ...missed.map((id) => {
        const s = keywordScore({ q: qid, id }).toFixed(1)
        return { id: `${prefix}-${id}`, label: nameOf(id), p: 0, text: T(`${rankOfKw(id)}위 · ${s}`, `#${rankOfKw(id)} · ${s}`), mark: 'miss' as const }
      }),
    ],
  })
}

const sceneOf = ({ q: qid, entities, linkIds, pipe }: { q: QId; entities: Scene['entities']; linkIds: string[]; pipe: Pipe }): Scene => {
  const f = flowsOf(pipe)
  const ents = { ...entities }
  if (pipe.answer && f.live) ents.answer = reply({ answer: pipe.answer, live: f.live })
  const ls = links(...linkIds)
  const list = ents.list as BarsEntity | undefined
  if (list?.title) ents.list = { ...list, title: T(`${LIST_Q[qid].ko} · ${list.title.ko}`, `${LIST_Q[qid].en} · ${list.title.en.charAt(0).toLowerCase()}${list.title.en.slice(1)}`) }
  return { entities: ents, links: ls, flows: f.flows }
}

const fetchedNames = (ids: string[], lang: 'ko' | 'en') =>
  lang === 'ko' ? ids.map((id) => nameOf(id).ko).join(', ') : ids.map(lower).join(', the ').replace(/, the ([^,]+)$/, ' and the $1')

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('상품 번호', 'Product number'),
    chapter: 'problem',
    title: T('벡터 검색만으로는 상품 번호를 못 찾아요', "Vector search alone can't find a product number"),
    body: [
      T(
        `지난 레슨 끝에서 한 고객이 <b>${q(ASK.number).ko}</b>라고 물었어요. 이 질문을 번호 질문이라고 부를게요. 30412는 ${nameOf('D').ko}의 번호이고, ${nameOf('D').ko} 청크에 그대로 적혀 있어요.`,
        `At the end of the last lesson, a customer asked, <b>${q(ASK.number).en}</b> We'll call this the number question. The number 30412 belongs to the ${lower('D')}, and it's written right there in their chunk.`,
      ),
      T(
        `벡터 검색은 질문 점에서 가까운 청크를 가져와요. 질문 점이 발볼을 다룬 청크들 사이에 놓여서, 가까운 ${FETCH}개는 발볼 넓은 샌들, 구두, 등산화예요. ${nameOf('D').ko}은 ${D_DIST} 떨어진 ${D_RANK}위라서 가져올 ${FETCH}개에 들지 못했고, 챗봇은 상담원에게 연결하겠다고 답했어요. 재현율은 ${pct(vecNum.recall)}예요.`,
        `Vector search fetches the chunks closest to the question point. The question point lands among the wide-fit chunks, so the ${FETCH} closest are the ${fetchedNames(vecNum.fetched, 'en')}. The ${lower('D')} are number ${D_RANK}, ${D_DIST} away, outside the chunks to fetch, and the chatbot handed the customer to an agent. Recall is ${pct(vecNum.recall)}.`,
      ),
      T(
        '이 레슨에서는 글자로 찾는 검색을 하나 더 쓰고, 두 검색의 결과를 합친 뒤 후보의 순서를 다시 매겨요(재순위화). 청크는 지난 레슨처럼 200만 개이고, 수는 모두 설명을 위한 예시예요.',
        'This lesson adds a second search that matches text, then merges the two results and reranks them. The store still holds 2 million chunks, and all the numbers are examples.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('임베딩은 글의 뜻을 나타내므로, 뜻이 거의 없는 번호는 질문 점의 자리를 거의 바꾸지 못해요.', 'An embedding carries the meaning of the text, and a number with almost no meaning barely moves the question point.'),
    },
    forBuilders: T(
      '벡터 검색은 상품 번호, 주문 번호, 상품 이름, 드문 단어가 든 질문을 흔히 놓쳐요. 실제 질문 기록에서 답을 찾지 못한 질문을 모아 평가 세트에 더해 두면, 이 레슨의 방법을 적용한 뒤 나아졌는지 잴 수 있어요. 번호처럼 형식이 정해진 값은 열아홉 번째 레슨의 메타데이터로 저장해 두고 골라낼 수도 있어요.',
      'Vector search often misses product numbers, order numbers, product names and rare words. Collect the questions that ended in "not found" in real logs and add them to the eval set, and you can measure whether the methods in this lesson help. Text with a fixed shape, like a number, can also be filtered with the metadata from the nineteenth lesson.',
    ),
    changes: [
      T("+ 고객의 휴대폰 · 벡터 검색 · 모델", "+ The customer's phone · vector search · model"),
      T('+ 목록 "번호 질문 · 벡터 검색": 가까운 3개와 선 아래의 놓친 패딩 슬립온', '+ List "Number question · vector search": the 3 closest, and the missed padded slip-ons below the line'),
      T("+ 말풍선: 챗봇의 못 찾음 답", "+ Bubble: the chatbot's not-found answer"),
      T('+ 휴대폰 → 모델: 질문, 벡터 검색 → 모델: 청크, 모델 → 휴대폰: 답 토큰', '+ Phone → model: question, vector search → model: chunks, model → phone: answer tokens'),
    ],
    metrics: chips({ fetched: vecNum.tokens, ms: MS.vector, recall: vecNum.recall, tones: { recall: 'bad' } }),
    scene: sceneOf({
      q: 'number', entities: { phone, vector: card({ id: 'vector' }), model, list: vecNumList },
      linkIds: ['ask', 'vecDirect', 'write'],
      pipe: { searchers: [['vecDirect', FETCH]], then: [], answer: 'notFound' },
    }),
  },
  {
    short: T('키워드 검색', 'Keyword search'),
    chapter: 'technique',
    title: T('키워드 검색은 30412가 든 청크를 1위로 찾아요', 'Keyword search puts the chunk with 30412 first'),
    body: [
      T(
        '키워드 검색은 질문의 단어가 글자 그대로 든 청크를 찾아요. 열네 번째 레슨의 출처 대조처럼 글자를 비교하는 방식이에요. 단어마다 그 단어가 든 청크의 목록을 미리 만들어 두고, 질문이 오면 질문에 든 단어의 목록만 읽어요.',
        "Keyword search finds chunks that contain the question's words exactly as written. It matches text the way the exact-text match in the fourteenth lesson did. For each word, it keeps a list of the chunks that contain it, and when a question comes in, it reads only the lists for the question's words.",
      ),
      T(
        `드문 단어가 든 청크일수록, 질문의 단어가 자주 나오는 청크일수록 점수가 높아요. 그림의 청크 가운데 30412가 든 것은 ${nameOf('D').ko} 하나라서, 이 청크가 ${keywordScore({ q: 'number', id: 'D' })}점으로 1위예요. 앞의 ${FETCH}개를 가져오면 재현율은 ${pct(RUN.kwNum.recall)}예요.`,
        `A chunk scores higher when it has rare words from the question, and when those words show up often in it. Among the chunks in the picture, only the ${lower('D')} contain 30412, so that chunk comes first with a score of ${keywordScore({ q: 'number', id: 'D' })}. Fetching the top ${FETCH} brings recall to ${pct(RUN.kwNum.recall)}.`,
      ),
      T(
        `질문 단어가 든 청크는 ${KEYWORD_ENTRIES / 10000}만 개쯤이라 검색 시간은 ${MS.keyword}밀리초예요. 이번에는 벡터 검색을 꺼 두었고, 꺼 둔 요소는 회색으로 그렸어요.`,
        `About ${fmt(KEYWORD_ENTRIES)} chunks contain the question's words, so search time is ${MS.keyword} ms. Vector search is turned off for now, and parts that are off are drawn in gray.`,
      ),
    ],
    callout: { kind: 'tip', text: T('키워드 검색은 뜻을 보지 않아서, 질문과 같은 단어가 든 청크만 찾아요.', "Keyword search doesn't look at meaning, so it finds only chunks that share the question's words.") },
    forBuilders: T(
      '키워드 검색에는 흔히 BM25를 써요. 드문 단어일수록, 한 청크에 자주 나오는 단어일수록 점수를 높게 주되, 여러 번 나온다고 점수가 끝없이 오르지는 않게 해요. "상품", "번호"처럼 거의 모든 청크에 나오는 단어는 점수가 거의 없어서, 불용어 목록을 만들어 아예 빼기도 해요. 단어마다 그 단어가 든 청크의 목록을 적어 둔 구조를 역색인(inverted index)이라고 해요. 한국어는 "넓어요", "넓음"처럼 형태가 바뀌는 단어가 많아서, 형태소 분석기로 기본형을 맞춰 두어야 같은 단어로 찾을 수 있어요.',
      'Keyword search often uses BM25. It scores rare words higher and words that repeat in a chunk higher, and keeps repeats from raising the score without limit. Words found in almost every chunk, like "product" and "number," score close to nothing, and some systems drop them with a stop-word list. The structure that maps a word to its list of chunks is called an inverted index. Korean words change form a lot, so a morphological analyzer brings them to a base form before matching.',
    ),
    changes: [
      T('+ 키워드 검색, 키워드 검색 → 모델', '+ Keyword search, and the keyword search → model line'),
      T('~ 벡터 검색: 꺼 둠(회색)', '~ Vector search: turned off (gray)'),
      T('- 벡터 검색 → 모델 선, 못 찾음 답', '- The vector search → model line, and the not-found answer'),
      T('~ 목록 "번호 질문 · 키워드 검색": 키워드 점수 순 4줄, 앞 3개 아래에 선', '~ List "Number question · keyword search": 4 rows by keyword score, line after the top 3'),
      T(`~ 지표 칩: 검색 시간 ${MS.keyword}밀리초(좋아짐) · 재현율 ${pct(RUN.kwNum.recall)}(좋아짐)`, `~ Metric chips: ${MS.keyword} ms (better) · recall ${pct(RUN.kwNum.recall)} (better)`),
    ],
    metrics: chips({ fetched: RUN.kwNum.tokens, ms: MS.keyword, recall: RUN.kwNum.recall, tones: { ms: 'good', recall: 'good' } }),
    scene: sceneOf({
      q: 'number', entities: { phone, vector: card({ id: 'vector', on: false }), keyword: card({ id: 'keyword' }), model, list: kwList({ qid: 'number', prefix: 'kn', rows: keywordRanking({ q: 'number' }).slice(0, POOL) }) },
      linkIds: ['ask', 'kwDirect'],
      pipe: { searchers: [['kwDirect', FETCH]], then: [] },
    }),
  },
  {
    short: T('키워드의 한계', 'Keyword gap'),
    chapter: 'problem',
    title: T('키워드 검색만으로는 겨울 신발 질문을 놓쳐요', 'Keyword search alone misses the winter question'),
    body: [
      T(
        `이번에는 지난 레슨의 첫 질문을 키워드 검색으로 찾아요. 고객은 <b>${q(ASK.wide).ko}</b>라고 물었어요. 이 질문은 겨울 신발 질문이라고 부를게요.`,
        `This time, keyword search takes the first question from the last lesson. The customer asked, <b>${q(ASK.wide).en}</b> We'll call it the winter question.`,
      ),
      T(
        `앞에 온 청크는 ${fetchedNames(RUN.kwWide.fetched, 'ko')}예요. "겨울", "신발" 같은 질문 단어가 든 글이에요. 필요한 청크인 ${nameOf('A').ko}와 ${nameOf('D').ko}은 ${KW_RANK.A}위와 ${KW_RANK.D}위로 밀렸어요. 두 청크에는 발볼이 넓다고 적혀 있지만, 겨울에 신는다는 내용은 "눈길", "패딩" 같은 다른 단어로 적혀 있어서 질문과 겹치는 단어가 하나예요.`,
        `The chunks at the top are the ${fetchedNames(RUN.kwWide.fetched, 'en')}, which contain question words like "winter" and "shoes." The needed chunks, the ${lower('A')} and the ${lower('D')}, fall to number ${KW_RANK.A} and number ${KW_RANK.D}. Those two say the fit is wide and talk about winter with other words, like snow and padding, so each shares one word with the question.`,
      ),
      T(
        `재현율은 ${pct(RUN.kwWide.recall)}로 떨어졌고, 모델이 받은 글에 맞는 신발이 없어서 챗봇은 상담원에게 연결하겠다고 답했어요. ${nameOf('B').ko}는 ${dot('B').tokens}토큰짜리 공지라서 가져온 양은 ${fmt(RUN.kwWide.tokens)}토큰이에요. 지난 레슨의 벡터 검색은 이 질문에 필요한 두 청크를 다 찾았어요.`,
        `Recall drops to ${pct(RUN.kwWide.recall)}, and with no matching shoes in the text it got, the chatbot handed the customer to an agent. The ${lower('B')} is a ${dot('B').tokens}-token notice, so ${fmt(RUN.kwWide.tokens)} tokens are fetched. In the last lesson, vector search found both chunks for this question.`,
      ),
    ],
    callout: { kind: 'insight', text: T('벡터 검색은 뜻으로, 키워드 검색은 글자로 찾아서 둘은 서로 다른 청크를 놓쳐요.', 'Vector search finds by meaning and keyword search finds by text, so each one misses different chunks.') },
    forBuilders: T(
      '같은 뜻을 다른 단어로 쓰면 키워드 검색은 찾지 못해요. 동의어 목록으로 질문 단어를 늘리는 방법이 있지만, 목록을 계속 관리해야 해요. 공지처럼 질문 단어를 되풀이하는 글이 앞에 오면 출처 메타데이터로 걸러 내거나 점수를 낮춰요.',
      'When the same meaning uses different words, keyword search misses it. A synonym list can widen the question words, but it needs constant upkeep. When notices that repeat the question words rise to the top, filter them by source metadata or lower their score.',
    ),
    changes: [
      T('+ 말풍선: 못 찾음 답, 모델 → 휴대폰 선', '+ Bubble: a not-found answer, and the model → phone line'),
      T('~ 목록 "겨울 신발 질문 · 키워드 검색": 앞 3개와 선 아래의 놓친 스노 부츠 · 패딩 슬립온', '~ List "Winter question · keyword search": the top 3, and the missed snow boots and padded slip-ons below the line'),
      T(`~ 지표 칩: 가져온 양 ${fmt(RUN.kwWide.tokens)}토큰(나빠짐) · 재현율 ${pct(RUN.kwWide.recall)}(나빠짐)`, `~ Metric chips: ${fmt(RUN.kwWide.tokens)} tokens (worse) · recall ${pct(RUN.kwWide.recall)} (worse)`),
    ],
    metrics: chips({ fetched: RUN.kwWide.tokens, ms: MS.keyword, recall: RUN.kwWide.recall, tones: { fetched: 'bad', ms: 'good', recall: 'bad' } }),
    scene: sceneOf({
      q: 'wide',
      entities: {
        phone,
        vector: card({ id: 'vector', on: false }),
        keyword: card({ id: 'keyword' }),
        model,
        list: kwList({ qid: 'wide', prefix: 'kw', rows: RUN.kwWide.fetched, missed: ['A', 'D'] }),
      },
      linkIds: ['ask', 'kwDirect', 'write'],
      pipe: { searchers: [['kwDirect', FETCH]], then: [], answer: 'notFoundShoes' },
    }),
  },
  {
    short: T('함께 돌리기', 'Run both'),
    chapter: 'setup',
    title: T('두 검색기를 동시에 돌려요', 'Run both searchers at the same time'),
    body: [
      T(
        `다시 번호 질문으로 돌아와서, 이번에는 두 검색기를 함께 써요. 챗봇은 같은 질문을 벡터 검색과 키워드 검색에 동시에 보내고, 검색기마다 앞의 청크 ${POOL}개를 후보로 받아요. 이렇게 두 검색을 함께 쓰는 방법을 하이브리드 검색이라고 불러요.`,
        `Back to the number question, now with both searchers. The chatbot sends the same question to vector search and keyword search at once, and each searcher hands back its top ${POOL} chunks as candidates. Using both searches together like this is called hybrid search.`,
      ),
      T(
        `두 검색을 동시에 돌리므로, 검색 시간은 더 오래 걸리는 벡터 검색의 ${MS.vector}밀리초 그대로예요. 하나씩 차례로 돌리면 ${MS.keyword}밀리초가 더 들어요. 두 후보 목록은 합치기 카드로 모이고, 어떻게 합치는지는 다음 단계에서 봐요. 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.`,
        `Since the two run at the same time, search time stays at the ${MS.vector} ms vector search takes. Running them one after the other would add ${MS.keyword} ms. The two candidate lists meet at the merge card, and the next step shows how they're merged. The picture runs slower than this so you can follow it.`,
      ),
    ],
    callout: { kind: 'tip', text: T('키워드 검색은 질문 단어의 목록만 읽어서, 벡터 검색보다 먼저 끝나요.', "Keyword search reads only the lists for the question's words, so it finishes before vector search.") },
    forBuilders: T(
      `두 검색은 비동기로 함께 호출하고, 둘 다 돌아오면 합쳐요. 검색기마다 후보는 흔히 20~100개를 받아요. 청크 200만 개의 오픈마켓에는 발볼 넓은 청크가 수천 개라서, 실제로는 ${nameOf('D').ko}이 벡터 검색의 앞 100개에도 들기 어려워요. 그림은 점이 47개뿐이라 ${D_RANK}위이고, 그래서 후보를 ${POOL}개만 받게 했어요. 검색기마다 메타데이터 필터를 따로 걸 수도 있어요.`,
      `Call the two searches asynchronously and merge when both return. Each searcher usually returns 20 to 100 candidates. In a marketplace of 2 million chunks there are thousands of wide-fit chunks, so in practice the ${lower('D')} rarely make even the top 100 of vector search. The picture has only 47 dots, where they come in at number ${D_RANK}, which is why each searcher hands back ${POOL} candidates here. Each searcher can also take its own filters (metadata).`,
    ),
    changes: [
      T('~ 벡터 검색: 다시 켬', '~ Vector search: turned back on'),
      T('+ 합치기, 벡터 검색 → 합치기 · 키워드 검색 → 합치기: 후보 4개씩, 합치기 → 모델', '+ Merge, vector search → merge and keyword search → merge: 4 candidates each, merge → model'),
      T('- 목록 · 답 말풍선, 키워드 검색 → 모델 선, 모델 → 휴대폰 선', '- The list and answer bubble, the keyword search → model line, and the model → phone line'),
      T('~ 지표 칩: 모두 —(아직 가져오지 않음)', '~ Metric chips: all — (nothing fetched yet)'),
    ],
    metrics: noChips,
    scene: sceneOf({
      q: 'number', entities: { phone, vector: card({ id: 'vector' }), keyword: card({ id: 'keyword' }), merge: card({ id: 'merge' }), model },
      linkIds: ['ask', 'vecOut', 'kwOut', 'mergeOut'],
      pipe: {
        searchers: [
          ['vecOut', POOL],
          ['kwOut', POOL],
        ],
        then: [],
      },
    }),
  },
  {
    short: T('합치기', 'Merge'),
    chapter: 'technique',
    title: T('두 목록을 순위로 합쳐요', 'Merge the two lists by rank'),
    body: [
      T(
        '벡터 검색의 값은 거리이고 키워드 검색의 값은 점수라서, 두 값을 그대로 더할 수 없어요. 그래서 합칠 때는 순위만 써요. 목록마다 순위가 높은 청크에 점수를 더 많이 주고, 두 목록에서 받은 점수를 더해요.',
        "Vector search gives distances and keyword search gives scores, so the two can't be added as they are. Merging uses ranks alone. In each list, a higher rank earns more points, and the points from the two lists are added up.",
      ),
      T(
        `두 목록에 모두 든 청크는 점수를 두 번 받아 앞으로 와요. ${nameOf('N1').ko}은 벡터 검색 1위, 키워드 검색 3위라서 합친 목록의 1위예요. ${nameOf('D').ko}은 키워드 검색 목록에만 들었지만 그 목록의 1위라서, 합친 목록의 ${mergedRank(RUN.bothNum, 'D')}위에 들었어요.`,
        `A chunk in both lists earns points twice and moves up. The ${lower('N1')} are number 1 in vector search and number 3 in keyword search, so they're first in the merged list. The ${lower('D')} appear in the keyword search list alone, but as number 1 there, they make it to number ${mergedRank(RUN.bothNum, 'D')}.`,
      ),
      T(
        `가져온 앞의 ${FETCH}개에 ${nameOf('D').ko}이 들어서 재현율은 ${pct(RUN.bothNum.recall)}가 됐고, 챗봇은 30412의 발볼이 넓다고 답했어요. 줄 끝의 라벨에는 그 청크를 찾은 검색기와 그 목록에서의 순위를 적었고, ×2는 두 목록에 모두 든 청크예요.`,
        `Fetching the top ${FETCH} now brings in the ${lower('D')}, recall reaches ${pct(RUN.bothNum.recall)}, and the chatbot answers about the fit of 30412. The tags at the end of each row show the searcher that found the chunk and its rank in that list, and ×2 marks a chunk found in both lists.`,
      ),
    ],
    callout: { kind: 'insight', text: T('순위만 쓰면 재는 단위가 다른 두 검색의 결과도 한 목록으로 합칠 수 있어요.', 'Merging uses ranks alone, so it can combine two searches that measure in different units.') },
    forBuilders: T(
      '이 방법을 RRF(reciprocal rank fusion)라고 해요. 청크마다 목록별로 1 ÷ (60 + 순위)를 더해요. 분모에 60을 더해서 1위의 점수가 지나치게 커지지 않게 하지만, 1위는 여전히 조금 유리해요. 검색기마다 가중치를 다르게 줄 수도 있고, 두 검색의 점수를 0에서 1 사이로 맞춘 다음 가중치를 곱해 더하는 방법도 있어요. 합치는 데는 1밀리초도 들지 않아요.',
      'This method is called RRF (reciprocal rank fusion). Each chunk adds 1 ÷ (60 + rank) from each list. The 60 keeps first place from counting too heavily, though first place still has a small edge. You can weight each searcher differently, or scale the two scores to 0 to 1 and add them with weights. Merging takes less than 1 ms.',
    ),
    changes: [
      T('+ 목록 "번호 질문 · 합친 목록": 줄 끝에 찾은 검색기와 그 목록의 순위, 두 목록에 모두 든 줄은 ×2', '+ List "Number question · merged list": each row tagged with the searcher that found it and its rank there, ×2 on rows found in both lists'),
      T('+ 말풍선: 번호 질문의 답, 모델 → 휴대폰 선', '+ Bubble: the answer to the number question, and the model → phone line'),
      T(`~ 지표 칩: 가져온 양 ${fmt(RUN.bothNum.tokens)}토큰 · 검색 시간 ${MS.vector}밀리초 · 재현율 ${pct(RUN.bothNum.recall)}(좋아짐)`, `~ Metric chips: ${fmt(RUN.bothNum.tokens)} tokens · ${MS.vector} ms · recall ${pct(RUN.bothNum.recall)} (better)`),
    ],
    metrics: chips({ fetched: RUN.bothNum.tokens, ms: MS.vector, recall: RUN.bothNum.recall, tones: { recall: 'good' } }),
    scene: sceneOf({
      q: 'number', entities: { phone, vector: card({ id: 'vector' }), keyword: card({ id: 'keyword' }), merge: card({ id: 'merge' }), model, list: mergedList({ run: RUN.bothNum, q: 'number', prefix: 'mn' }) },
      linkIds: ['ask', 'vecOut', 'kwOut', 'mergeOut', 'write'],
      pipe: {
        searchers: [
          ['vecOut', POOL],
          ['kwOut', POOL],
        ],
        then: [['mergeOut', FETCH]],
        answer: 'number',
      },
    }),
  },
  {
    short: T('합친 뒤', 'After merging'),
    chapter: 'problem',
    title: T('합치기만 하면 겨울 신발 질문에서 패딩 슬립온이 밀려요', 'Merging alone pushes the padded slip-ons out on the winter question'),
    body: [
      T(
        `겨울 신발 질문도 같은 방법으로 찾았어요. ${nameOf('B').ko}가 벡터 검색 4위, 키워드 검색 1위로 두 목록에 모두 들어서 합친 목록의 1위가 됐어요. ${nameOf('C').ko}도 두 목록에 모두 들어서 2위예요.`,
        `The winter question goes through the same searchers and merge. The ${lower('B')} is number 4 in vector search and number 1 in keyword search, so it ends up first in the merged list. The ${lower('C')} are in both lists too and come second.`,
      ),
      T(
        `${nameOf('D').ko}은 벡터 검색 목록에만 3위로 들어서, 합친 목록에서는 ${mergedRank(RUN.bothWide, 'D')}위로 밀렸어요. 합칠 때는 순위로만 점수를 매기고 청크의 글은 읽지 않으므로, 두 목록에 모두 든 공지가 앞으로 왔어요. 가져온 ${FETCH}개에 ${nameOf('A').ko}는 들었지만 ${nameOf('D').ko}은 빠져서, 재현율은 ${pct(RUN.bothWide.recall)}이고 답에서도 ${nameOf('D').ko}이 빠졌어요.`,
        `The ${lower('D')} are in the vector search list alone, at number 3, so they fall to number ${mergedRank(RUN.bothWide, 'D')} in the merged list. Merging gives out points by rank and doesn't read the chunks, so the notice found by both searchers moves ahead. The ${lower('A')} make the top ${FETCH} and the ${lower('D')} miss it, so recall is ${pct(RUN.bothWide.recall)} and the answer leaves them out.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('두 목록에 모두 든 청크가 앞으로 오므로, 합친 순서 그대로 가져오면 필요한 청크가 밀릴 수 있어요.', 'Chunks found by both searchers move to the front, so fetching in merged order can push a needed chunk out.'),
    },
    forBuilders: T(
      '합친 결과도 평가 세트로 재요. 검색기의 가중치나 후보 수를 바꾸면 이 순서가 달라져요. 실제 서비스에서도 질문 단어를 되풀이하는 글이 합친 목록의 위쪽에 자주 올라와요.',
      'Measure the merged result on the eval set too. Changing the searcher weights or the number of candidates changes this order. In real services, text that repeats the question words often rises to the top of the merged list.',
    ),
    changes: [
      T('~ 말풍선: 빠진 답', '~ Bubble: an answer with a missing part'),
      T('~ 목록 "겨울 신발 질문 · 합친 목록": 선 아래의 놓친 패딩 슬립온', '~ List "Winter question · merged list": the missed padded slip-ons below the line'),
      T(`~ 지표 칩: 가져온 양 ${fmt(RUN.bothWide.tokens)}토큰(나빠짐) · 재현율 ${pct(RUN.bothWide.recall)}(나빠짐)`, `~ Metric chips: ${fmt(RUN.bothWide.tokens)} tokens (worse) · recall ${pct(RUN.bothWide.recall)} (worse)`),
    ],
    metrics: chips({ fetched: RUN.bothWide.tokens, ms: MS.vector, recall: RUN.bothWide.recall, tones: { fetched: 'bad', recall: 'bad' } }),
    scene: sceneOf({
      q: 'wide', entities: { phone, vector: card({ id: 'vector' }), keyword: card({ id: 'keyword' }), merge: card({ id: 'merge' }), model, list: mergedList({ run: RUN.bothWide, q: 'wide', prefix: 'w' }) },
      linkIds: ['ask', 'vecOut', 'kwOut', 'mergeOut', 'write'],
      pipe: {
        searchers: [
          ['vecOut', POOL],
          ['kwOut', POOL],
        ],
        then: [['mergeOut', FETCH]],
        answer: 'missing',
      },
    }),
  },
  {
    short: T('재순위화', 'Rerank'),
    chapter: 'solution',
    title: T('재순위 모델이 후보의 순서를 다시 매겨요', 'A reranker puts the candidates in a new order'),
    body: [
      T(
        '재순위 모델은 질문과 청크 하나를 함께 읽고, 그 청크가 질문에 얼마나 맞는지 0에서 1 사이의 점수를 매기는 작은 모델이에요. 답을 쓰는 모델과는 따로 돌아가요. 벡터 검색에서는 임베딩 모델이 질문과 청크를 따로 읽어 임베딩으로 바꿨어요.',
        'A reranker is a small model that reads the question and one chunk together and scores how well the chunk fits, from 0 to 1. It runs separately from the model that writes answers. In vector search, the embedding model read the question and each chunk separately and turned them into embeddings.',
      ),
      T(
        `합친 목록의 후보 ${RUN.allWide.reranked}개를 이 점수로 재순위화했어요. ${nameOf('A').ko}가 ${RUN.allWide.was.A}위에서 1위로, ${nameOf('D').ko}이 ${RUN.allWide.was.D}위에서 2위로 올라왔고, ${nameOf('B').ko}는 네 칸 내려갔어요.`,
        `The ${RUN.allWide.reranked} candidates in the merged list were reranked by this score. The ${lower('A')} move from number ${RUN.allWide.was.A} to number 1, the ${lower('D')} from number ${RUN.allWide.was.D} to number 2, and the ${lower('B')} drops four places.`,
      ),
      T(
        `가져온 ${FETCH}개에 필요한 두 청크가 모두 들어서 재현율은 ${pct(RUN.allWide.recall)}이고, 가져온 양도 ${fmt(RUN.allWide.tokens)}토큰으로 줄었어요. 그 대신 후보 하나에 ${MS.per}밀리초씩 모두 ${MS.rerankAdd}밀리초가 더 들어서, 검색 시간은 ${MS.rerankAll}밀리초가 됐어요.`,
        `Both needed chunks are in the top ${FETCH}, so recall is ${pct(RUN.allWide.recall)}, and tokens fetched drop to ${fmt(RUN.allWide.tokens)}. Reranking takes ${MS.per} ms per candidate, ${MS.rerankAdd} ms more in all, so search time grows to ${MS.rerankAll} ms.`,
      ),
    ],
    callout: { kind: 'insight', text: T('재순위 모델은 받은 후보 안에서만 순서를 바꿔요. 후보에 없는 청크는 올리지 못해요.', "A reranker only reorders the candidates it gets. It can't bring up a chunk that isn't among them.") },
    forBuilders: T(
      `질문과 청크를 함께 읽는 재순위 모델을 크로스 인코더(cross-encoder)라고 해요. 임베딩 모델처럼 둘을 따로 읽는 모델은 바이 인코더(bi-encoder)라고 해요. 함께 읽으면 순서를 더 정확하게 매길 수 있지만, 질문이 올 때마다 청크를 새로 읽어야 해서 미리 계산해 둘 수 없어요. 답을 쓰는 모델에게 점수를 매기게 할 수도 있어요. 이 예시에서 벡터 검색만 켜고 재순위화하면, 번호 질문의 후보에 ${nameOf('D').ko}이 없어서 재현율은 ${pct(runPipeline({ q: 'number', parts: P({ vector: true, rerank: true }) }).recall)} 그대로예요.`,
      `A reranker that reads the question and chunk together is called a cross-encoder. One that reads them separately, like an embedding model, is a bi-encoder. Reading them together orders them better, but every question means reading the chunks again, so nothing can be prepared ahead. You can also have the model that writes answers do the scoring. In this example, turning on vector search alone and reranking leaves recall on the number question at ${pct(runPipeline({ q: 'number', parts: P({ vector: true, rerank: true }) }).recall)}, because the ${lower('D')} aren't among its candidates.`,
    ),
    changes: [
      T('+ 재순위 모델, 합치기 → 재순위 모델 → 모델', '+ The reranker, and merge → reranker → model'),
      T('- 합치기 → 모델 선', '- The merge → model line'),
      T('~ 목록 "겨울 신발 질문 · 재순위화한 목록": 옮겨 간 줄에 ↑ · ↓', '~ List "Winter question · reranked list": ↑ and ↓ on rows that moved'),
      T('~ 말풍선: 맞는 답', '~ Bubble: the right answer'),
      T(
        `~ 지표 칩: 가져온 양 ${fmt(RUN.allWide.tokens)}토큰(좋아짐) · 검색 시간 ${MS.rerankAll}밀리초(나빠짐) · 재현율 ${pct(RUN.allWide.recall)}(좋아짐)`,
        `~ Metric chips: ${fmt(RUN.allWide.tokens)} tokens (better) · ${MS.rerankAll} ms (worse) · recall ${pct(RUN.allWide.recall)} (better)`,
      ),
    ],
    metrics: chips({ fetched: RUN.allWide.tokens, ms: MS.rerankAll, recall: RUN.allWide.recall, tones: { fetched: 'good', ms: 'bad', recall: 'good' } }),
    scene: sceneOf({
      q: 'wide',
      entities: {
        phone,
        vector: card({ id: 'vector', wideOnly: true }),
        keyword: card({ id: 'keyword', wideOnly: true }),
        merge: card({ id: 'merge' }),
        rerank: card({ id: 'rerank' }),
        model,
        list: rerankedList({ run: RUN.allWide, q: 'wide', prefix: 'w', title: T('재순위화한 목록', 'Reranked list') }),
      },
      linkIds: ['ask', 'vecOut', 'kwOut', 'toRerank', 'rerankOut', 'write'],
      pipe: {
        searchers: [
          ['vecOut', POOL],
          ['kwOut', POOL],
        ],
        then: [
          ['toRerank', RUN.allWide.reranked],
          ['rerankOut', FETCH],
        ],
        answer: 'right',
      },
    }),
  },
  {
    short: T('후보 수', 'Candidates'),
    chapter: 'tradeoff',
    title: T('재순위화할 후보 수를 골라요', 'Choose how many candidates to rerank'),
    body: [
      T(
        `재순위화에 걸리는 시간은 후보 수만큼 늘어요. 합친 목록의 앞 3개만 재순위화하면 ${3 * RERANK_MS_PER}밀리초, 5개면 ${5 * RERANK_MS_PER}밀리초, 6개 모두면 ${6 * RERANK_MS_PER}밀리초예요.`,
        `Reranking time grows with the number of candidates: ${3 * RERANK_MS_PER} ms for the top 3 of the merged list, ${5 * RERANK_MS_PER} ms for the top 5 and ${6 * RERANK_MS_PER} ms for all 6.`,
      ),
      T(
        `그림은 겨울 신발 질문에서 앞 3개만 재순위화한 결과예요. ${nameOf('D').ko}은 합친 목록의 ${mergedRank(RUN.top3Wide, 'D')}위라서 재순위화할 후보에 들지 못했고, 가져온 ${FETCH}개에서도 빠졌어요. 지표 칩은 평가 세트의 두 질문을 평균한 값이고, 앞 3개만 재순위화하면 평균 재현율은 ${pct(EVAL_TOP[3].recall)}예요.`,
        `The picture shows the winter question with the top 3 reranked. The ${lower('D')} are number ${mergedRank(RUN.top3Wide, 'D')} in the merged list, so they never become candidates and miss the top ${FETCH}. The metric chips are averages over the two questions in the eval set, and averaged over the two, reranking the top 3 gives ${pct(EVAL_TOP[3].recall)} recall.`,
      ),
      T(
        `이 예시에서는 ${RERANK_TOP}개만 재순위화해도 두 질문 모두 재현율이 ${pct(EVAL_TOP[RERANK_TOP].recall)}라서, 앞 ${RERANK_TOP}개를 재순위화하기로 해요. 그때 검색 시간은 ${msText(EVAL_TOP[RERANK_TOP].ms)}밀리초예요.`,
        `In this example, reranking the top ${RERANK_TOP} gets both questions to ${pct(EVAL_TOP[RERANK_TOP].recall)}, so the chatbot reranks the top ${RERANK_TOP}. Search time is then ${msText(EVAL_TOP[RERANK_TOP].ms)} ms.`,
      ),
    ],
    table: {
      caption: T('재순위화할 후보', 'Candidates to rerank'),
      captionHidden: true,
      head: [T('재순위화할 후보', 'Candidates'), T('검색 시간(밀리초)', 'Time (ms)'), T('재현율(두 질문 평균)', 'Recall (average)')],
      rows: TOPS.map((n) => {
        const e = EVAL_TOP[n]
        return [T(String(n), String(n)), T(msText(e.ms), msText(e.ms)), T(pct(e.recall), pct(e.recall))]
      }),
    },
    callout: { kind: 'insight', text: T('재순위화할 후보가 많을수록 필요한 청크를 덜 놓치지만, 검색 시간은 늘어요.', 'More candidates to rerank means fewer needed chunks missed, and more search time.') },
    forBuilders: T(
      '재순위화할 후보 수는 흔히 <code>top_n</code>이라는 설정이에요. 실제로는 20~100개를 재순위화하는 일이 많고, 시간은 후보 수와 청크 길이에 따라 늘어요. 여러 후보를 한 번에 묶어 읽게 하면 빨라지지만, 그래도 후보가 많을수록 시간은 늘어요. 그래서 이 레슨에서는 후보 하나에 20밀리초로 계산했어요. 검색 시간은 p95(100번 가운데 95번이 이 안에 끝나는 시간)로 따로 기록해요.',
      'The number of candidates to rerank is often a setting called <code>top_n</code>. In practice, 20 to 100 candidates are often reranked, and the time grows with the number of candidates and the chunk length. Sending candidates in batches makes it faster, but even in batches the time grows with the number of candidates, which is why this lesson counts 20 ms per candidate. Log search time separately as p95 (the time that 95 out of 100 searches finish within).',
    ),
    changes: [
      T('~ 목록 "겨울 신발 질문 · 앞 3개만 재순위화": 선 아래의 놓친 패딩 슬립온', '~ List "Winter question · top 3 reranked": the missed padded slip-ons below the line'),
      T('~ 말풍선: 빠진 답', '~ Bubble: an answer with a missing part'),
      T('+ 설명 칸의 표: 재순위화할 후보 셋', '+ A table in the side panel: three numbers of candidates to rerank'),
      T(
        `~ 지표 칩(두 질문 평균): 가져온 양 ${fmt(EVAL_TOP[3].tokens)}토큰(나빠짐) · 검색 시간 ${msText(EVAL_TOP[3].ms)}밀리초(좋아짐) · 재현율 ${pct(EVAL_TOP[3].recall)}(나빠짐)`,
        `~ Metric chips (average of two questions): ${fmt(EVAL_TOP[3].tokens)} tokens (worse) · ${msText(EVAL_TOP[3].ms)} ms (better) · recall ${pct(EVAL_TOP[3].recall)} (worse)`,
      ),
    ],
    metrics: chips({ fetched: EVAL_TOP[3].tokens, ms: msText(EVAL_TOP[3].ms), recall: EVAL_TOP[3].recall, tones: { fetched: 'bad', ms: 'good', recall: 'bad' } }),
    scene: sceneOf({
      q: 'wide',
      entities: {
        phone,
        vector: card({ id: 'vector', wideOnly: true }),
        keyword: card({ id: 'keyword', wideOnly: true }),
        merge: card({ id: 'merge' }),
        rerank: card({ id: 'rerank' }),
        model,
        list: rerankedList({ run: RUN.top3Wide, q: 'wide', prefix: 'w3', title: T('앞 3개만 재순위화', 'Top 3 reranked') }),
      },
      linkIds: ['ask', 'vecOut', 'kwOut', 'toRerank', 'rerankOut', 'write'],
      pipe: {
        searchers: [
          ['vecOut', POOL],
          ['kwOut', POOL],
        ],
        then: [
          ['toRerank', RUN.top3Wide.reranked],
          ['rerankOut', FETCH],
        ],
        answer: 'missing',
      },
    }),
  },
  {
    short: T('켜고 끄기', 'On and off'),
    chapter: 'insight',
    title: T('구성 요소를 켜고 끄며 비교해 봐요', 'Turn the parts on and off and compare'),
    body: [
      T(
        `그림 아래 직접 해 보기의 "${PARTS_LABEL.ko}"에서 ${COMBOS.map((c) => `"${COMBO_LABEL[c].ko}"`).join(', ')} 가운데 하나를 고를 수 있어요. "${COMBO_LABEL.all.ko}"를 고르면 벡터 검색, 키워드 검색, 재순위 모델을 모두 켜요. 합치기는 검색기를 둘 다 켰을 때 켜져요.`,
        `In Try it, under the picture, you can set "${PARTS_LABEL.en}" to ${COMBOS.slice(0, -1)
          .map((c) => `"${COMBO_LABEL[c].en}"`)
          .join(', ')} or "${COMBO_LABEL.all.en}." ${COMBO_LABEL.all.en} turns on vector search, keyword search and the reranker. Merging turns on when both searchers are on.`,
      ),
      T(
        '지표 칩의 재현율과 가져온 양은 평가 세트의 두 질문을 평균한 값이에요. 회색은 꺼 둔 요소이고, 합치기나 재순위 모델을 꺼 두면 받은 목록이 그대로 넘어가요.',
        "In the metric chips, recall and tokens fetched are averages over the two questions in the eval set. Gray parts are turned off, and a merge card or reranker that's off passes its list along unchanged.",
      ),
      T(
        `벡터 검색만 켜면 번호 질문을 놓치고, 키워드 검색만 켜면 겨울 신발 질문을 놓쳐서 재현율은 둘 다 ${pct(EVAL.vector.recall)}예요. 두 검색기를 합치면 ${pct(EVAL.both.recall)}, 셋 다 켜면 ${pct(EVAL.all.recall)}이고, 검색 시간은 ${msText(EVAL.both.ms)}밀리초에서 ${msText(EVAL.all.ms)}밀리초로 늘어요.`,
        `Vector search alone misses the number question and keyword search alone misses the winter question, so each gets ${pct(EVAL.vector.recall)}. Merging the two gets ${pct(EVAL.both.recall)}, and all three get ${pct(EVAL.all.recall)}, with search time going from ${msText(EVAL.both.ms)} ms to ${msText(EVAL.all.ms)} ms.`,
      ),
    ],
    table: {
      caption: PARTS_LABEL,
      captionHidden: true,
      head: [PARTS_LABEL, T(`${LIST_Q.number.ko}(재현율)`, `${LIST_Q.number.en} (recall)`), T(`${LIST_Q.wide.ko}(재현율)`, `${LIST_Q.wide.en} (recall)`), T('검색 시간(밀리초)', 'Time (ms)')],
      rows: COMBOS.map((c) => {
        const e = EVAL[c]
        const p = (r: number) => T(pct(r), pct(r))
        return [COMBO_LABEL[c], p(e.byQ.number.recall), p(e.byQ.wide.recall), T(msText(e.ms), msText(e.ms))]
      }),
    },
    callout: {
      kind: 'insight',
      text: T('하이브리드 검색은 놓치는 청크를 줄이고, 재순위화는 가져올 개수를 늘리지 않고도 필요한 청크를 앞으로 올려요.', 'Hybrid search misses fewer chunks, and reranking moves the needed ones up without fetching more.'),
    },
    forBuilders: T(
      '구성 요소를 하나씩 빼면서 평가 세트로 재 보면 요소마다 하는 일이 보여요. 필요한 청크가 재순위화하기 전의 후보에 들었는지와 가져온 청크에 들었는지를 따로 기록하면, 어디에서 놓쳤는지 알 수 있어요.',
      'Remove the parts one at a time and measure on the eval set, and you see what each part does. Log separately whether a needed chunk was among the candidates before reranking and whether it was among the chunks fetched, and you can tell where it was lost.',
    ),
    changes: [
      T(`+ 직접 해 보기: ${PARTS_LABEL.ko}(처음은 ${COMBO_LABEL.all.ko})`, `+ Try it: ${PARTS_LABEL.en} (starts at ${COMBO_LABEL.all.en})`),
      T('+ 패널: 평가 세트의 재현율(두 질문과 평균)과 재순위 모델 켜짐 · 꺼짐', '+ Panel: recall on the eval set (two questions and the average), and whether the reranker is on'),
      T(`+ 설명 칸의 표: ${PARTS_LABEL.ko} 넷`, '+ A table in the side panel: four settings'),
      T('~ 카드: 꺼 둔 것은 회색', '~ Cards: the ones turned off are gray'),
      T('- 휴대폰 · 답 말풍선 · 목록, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '- The phone, answer bubble and list, and the phone → model and model → phone lines'),
      T('~ 지표 칩: 두 질문의 평균, 고른 것을 따라요(셋 다와 비교해 좋아짐 · 나빠짐)', '~ Metric chips: the average of two questions, following your choice (better or worse compared with all three)'),
    ],
    control: { type: 'choice', id: 'parts', label: PARTS_LABEL, options: COMBOS.map((c) => ({ value: c, label: COMBO_LABEL[c] })), initial: 'all' },
    view: partsView,
    ...(() => {
      const v = partsView('all')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('하이브리드 검색과 재순위화', 'Hybrid search and reranking'),
    body: [
      T(
        `벡터 검색만 썼을 때는 번호 질문에 필요한 ${nameOf('D').ko}이 ${D_RANK}위라서 빠졌어요. 키워드 검색은 30412가 든 그 청크를 1위로 찾았고, 두 목록을 순위로 합치자 가져온 ${FETCH}개에 들었어요.`,
        `With vector search alone, the ${lower('D')} were number ${D_RANK} on the number question and didn't make the cut. Keyword search found that chunk first through 30412, and merging the two lists by rank put it in the top ${FETCH}.`,
      ),
      T(
        `겨울 신발 질문에서는 두 목록을 합치자 ${nameOf('D').ko}이 뒤로 밀렸어요. 재순위 모델로 앞 ${RERANK_TOP}개의 순서를 다시 매기자 두 질문 모두 재현율이 ${pct(EVAL.all.recall)}가 됐고, 검색 시간은 ${msText(EVAL.both.ms)}밀리초에서 ${msText(EVAL.all.ms)}밀리초로 늘었어요.`,
        `On the winter question, merged order pushed the ${lower('D')} out. The reranker reordered the top ${RERANK_TOP}, both questions reached ${pct(EVAL.all.recall)}, and search time went from ${msText(EVAL.both.ms)} ms to ${msText(EVAL.all.ms)} ms.`,
      ),
      T('검색기마다 받을 후보 수, 재순위화할 후보 수, 가져올 개수는 평가 세트로 재 보고 골라요.', 'Choose the candidates per searcher, the number to rerank and the chunks to fetch by trying them on the eval set.'),
    ],
    callout: {
      kind: 'next',
      text: T(
        `개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`,
        `On the Builders path, the next lesson is "${NEXT_READY.title.en}."`,
      ),
    },
    forBuilders: T(
      '실제 서비스에서는 검색기의 후보 수, 합칠 때의 가중치, 재순위화할 후보 수, 가져올 개수를 함께 정해요. 평가 세트의 재현율과 p95 검색 시간을 나란히 놓고 골라요.',
      'A real service settles the candidates per searcher, the merge weights, the number to rerank and the chunks to fetch together. Put eval-set recall next to p95 search time and choose.',
    ),
    changes: [
      T('- 모델 · 평가 세트 패널, 재순위 모델 → 모델 선, 설명 칸의 표', '- The model and the eval-set panel, the reranker → model line, and the side-panel table'),
      T('+ 표: 하이브리드 검색과 재순위화', '+ Table: hybrid search and reranking'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: noChips,
    scene: {
      entities: { vector: card({ id: 'vector', wideOnly: true }), keyword: card({ id: 'keyword', wideOnly: true }), merge: card({ id: 'merge' }), rerank: card({ id: 'rerank' }), panel: recap },
      links: links('vecOut', 'kwOut', 'toRerank'),
      flows: [],
    },
  },
]

export const hybridRerank: Lesson = {
  id: 'hybrid-rerank',
  title: T('하이브리드 검색과 재순위화', 'Hybrid search and reranking'),
  summary: T(
    '뜻으로 찾는 검색과 글자로 찾는 검색을 함께 돌려 순위로 합치고, 재순위 모델로 앞쪽 후보의 순서를 다시 매겨요.',
    'Run a search by meaning and a search by text together, merge them by rank, and rerank the top candidates with a reranker.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'fetched', label: T('가져온 양', 'Tokens fetched'), icon: 'file' },
    { id: 'time', label: T('검색 시간', 'Search time'), icon: 'timer' },
    { id: 'recall', label: T('재현율', 'Recall'), icon: 'pick' },
  ],
  legend: ['prompt', 'chunk', 'token'],
  legendNames: {
    prompt: T('질문', 'Question'),
    chunk: T('청크', 'Chunk'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
  },
  goals: [
    { text: T('키워드 검색은 질문의 단어가 글자 그대로 든 청크를 찾고, 드문 단어가 든 청크에 점수를 높게 준다는 것을 알아요', 'Know that keyword search finds chunks containing the question\'s words as written, and scores chunks with rare words higher'), step: 2 },
    { text: T('벡터 검색과 키워드 검색은 서로 다른 청크를 놓친다는 것을 말할 수 있어요', 'Explain that vector search and keyword search miss different chunks'), step: 3 },
    { text: T('합치기는 두 목록의 순위로 점수를 매기고 더해서 한 목록을 만든다는 것을 알아요', 'Know that merging adds up points from the ranks in two lists to make one list'), step: 5 },
    { text: T('재순위 모델은 질문과 청크를 함께 읽고, 받은 후보 안에서 순서를 바꾼다는 것을 알아요', 'Know that a reranker reads the question and a chunk together, and reorders only the candidates it gets'), step: 7 },
    { text: T('재순위화할 후보를 늘리면 재현율이 오르는 대신 검색 시간도 는다는 것을 말할 수 있어요', 'Explain that the number of candidates to rerank trades recall against search time'), step: 8 },
  ],
  steps,
}

/** 테스트에서 쓰는 값 */
export const LESSON_21 = { RUN, EVAL, EVAL_TOP, TOPS, MS, D_RANK, D_DIST, KW_RANK, NEXT_READY, AT, COMBO_LABEL, mergedRank, vectorRanking }
