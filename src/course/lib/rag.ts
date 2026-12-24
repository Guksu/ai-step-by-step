// 22강: RAG 전체 흐름. 숫자는 예시이고 설계(docs/lessons/22-rag-end-to-end.md) 3절의 표에서 온다.
// 본문, 칩, 타임라인, 띠 제목의 숫자가 서로 어긋나지 않도록, 21강의 검색(runPipeline)에서 가져온 청크로 띠, 답, 타임라인, 칩의 값을 여기서 한꺼번에 계산한다
import type { Text, TimelineRow } from '../../engine/types'
import { CITE, type WrongWhy } from './checking'
import { HEADER_TOKENS, INSTRUCTION_TOKENS } from './chunks'
import { FETCH, partsOf, type Parts, runPipeline, type TermId } from './hybrid'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import { T } from './text'
import { fetchedTokens, NAMED, recallOf, VECTOR_EVAL } from './vectors'

// ── 상수 ──────────────────────────────────────────────────

/** 질문 다듬기(작은 모델): 대화를 읽는 데 100밀리초, 1초에 100토큰을 쓴다(새 예시) */
export const REWRITE_READ_MS = 100
export const REWRITE_MS_PER_TOKEN = 10
/** 다듬은 질문의 토큰(15강 TOOL_TOKENS.question과 같은 수). 다듬기가 쓰는 양이자 띠의 질문 구간이다 */
export const QUESTION_TOKENS = 20
/** 읽기: 1강의 첫 글자까지 0.4초. 15, 16, 18강처럼 이 레슨도 읽기를 400밀리초로 둔다(글이 몇 배로 길어지면 는다는 것은 6단계 forBuilders에 적는다) */
export const READ_MS = FIRST_WAIT * 1000
/** 쓰기: 1강의 1초에 50토큰 → 토큰 하나에 20밀리초 */
export const WRITE_MS_PER_TOKEN = 1000 / WRITE_SPEED
/** 이름표(15강 TOOL_TOKENS.tag) */
export const TAG_TOKENS = 3
/** 지시 둘: 머리글 지시 20(19강) + 출처 표시 지시 15(14강) */
export const CUE_TOKENS = INSTRUCTION_TOKENS + CITE.cue.tokens
/** 출처 표시 하나(14강) */
export const CITE_TOKENS = CITE.tag
/** 이 레슨의 답 토큰(예시). 21강의 답 토큰과 수는 같지만 문장마다 출처 표시가 달려 글이 다르므로, 21강 상수를 가져오지 않고 따로 둔다 */
export const RAG_ANSWER_TOKENS = { right: 40, missing: 20 } as const
/** 타임라인 가로축의 끝. 단계끼리 막대 길이를 비교할 수 있도록 레슨 전체에서 같게 둔다 */
export const SPAN = 2500
/** 8단계의 가져올 개수: 재순위 모델을 끄면 합친 후보가 6개다 */
export const FETCH_MORE = 6

// ── 질문 ──────────────────────────────────────────────────

export const EARLIER_MESSAGE = T('겨울 신발 보여 주세요', 'Show me winter shoes')
/** 고객의 마지막 말. "겨울"이 없다 */
export const LAST_MESSAGE = T('발볼 넓은 건요?', 'Any for wide feet?')
export const RAW_TERMS: TermId[] = ['wide']
/** 다듬은 질문 = 20강과 21강의 겨울 신발 질문 */
export const REWRITTEN = VECTOR_EVAL[0].ask
export const NEEDED = VECTOR_EVAL[0].needed
export const REWRITE_MS = REWRITE_READ_MS + QUESTION_TOKENS * REWRITE_MS_PER_TOKEN

// ── 답과 출처 표시 ───────────────────────────────────────────

const dot = (id: string) => NAMED.find((d) => d.id === id)!

/** 출처 표시: 14강 citeName의 상품 형식 "상품: 이름"을 대괄호에 넣는다. 중간에 줄이 바뀌지 않도록 안의 빈칸은 U+00A0으로 쓴다(14강 citeTag와 같다) */
export const ragCite = (id: string): Text => {
  const n = dot(id).name!
  const tag = (s: string) => `[${s.replace(/ /g, ' ')}]`
  return { ko: tag(`상품: ${n.ko}`), en: tag(`Product: ${n.en}`) }
}

type Answer = { sentences: { text: Text; cite: string }[]; tokens: number }
const ANSWERS: Record<'right' | 'missing', Answer> = {
  right: {
    sentences: [
      { text: T('스노 부츠는 발볼 넓게 나왔고, 반 치수 크게 고르면 돼요.', 'The snow boots run wide, so go half a size up.'), cite: 'A' },
      { text: T('패딩 슬립온도 발볼 넓게 나왔고, 정사이즈로 고르면 돼요.', 'The padded slip-ons run wide too, and true to size is the right pick.'), cite: 'D' },
    ],
    tokens: RAG_ANSWER_TOKENS.right,
  },
  missing: {
    sentences: [{ text: T('스노 부츠는 발볼 넓게 나와서 반 치수 크게 고르면 돼요.', 'The snow boots run wide, so go half a size up.'), cite: 'A' }],
    tokens: RAG_ANSWER_TOKENS.missing,
  },
}
const joined = ({ a, lang }: { a: Answer; lang: 'ko' | 'en' }) => a.sentences.map((s) => `${s.text[lang]} ${ragCite(s.cite)[lang]}`).join(' ')
/** 말풍선의 글(문장마다 출처 표시)과 출처 표시가 가리키는 청크 */
export const RAG_ANSWER = Object.fromEntries(
  (Object.keys(ANSWERS) as (keyof typeof ANSWERS)[]).map((k) => [k, { text: T(joined({ a: ANSWERS[k], lang: 'ko' }), joined({ a: ANSWERS[k], lang: 'en' })), cites: ANSWERS[k].sentences.map((s) => s.cite), tokens: ANSWERS[k].tokens }]),
) as Record<keyof typeof ANSWERS, { text: Text; cites: string[]; tokens: number }>

// ── 경우 셋 ───────────────────────────────────────────────

export const CASE_IDS = ['full', 'noRerank', 'more'] as const
export type CaseId = (typeof CASE_IDS)[number]
/**
 * 경우마다 검색의 구성 요소, 가져올 개수, 답을 정한다. 어느 청크를 답에 썼는지(답의 출처 표시)는 21강의 재순위 점수처럼 계산하지 않고 예시로 적는다.
 * 쓴 청크 ⊆ 가져온 청크인지는 테스트에서 확인한다
 */
export const CASES: Record<CaseId, { parts: Parts; fetch: number; answer: keyof typeof ANSWERS }> = {
  full: { parts: partsOf('all'), fetch: FETCH, answer: 'right' },
  noRerank: { parts: partsOf('both'), fetch: FETCH, answer: 'missing' },
  more: { parts: partsOf('both'), fetch: FETCH_MORE, answer: 'missing' },
}

export type RagRun = {
  /** 가져온 순서(= 띠에 놓인 순서) */
  fetched: string[]
  recall: number
  answer: keyof typeof ANSWERS
  /** 답의 출처 표시가 가리키는 청크 */
  used: string[]
  /** used 가운데 필요한 청크 수 */
  usedNeeded: number
  needed: number
  fetchedTokens: number
  /** 청크마다 (청크 + 머리글)의 토큰. 띠의 청크 구간이 된다 */
  chunkSegment: number[]
  readTokens: number
  answerTokens: number
  stripTotal: number
  ms: { rewrite: number; search: number; read: number; write: number }
  total: number
  firstToken: number
}

export const ragRun = (id: CaseId): RagRun => {
  const c = CASES[id]
  const run = runPipeline({ q: 'wide', parts: c.parts })
  // 21강 runPipeline은 늘 앞 3개를 가져오므로, 가져올 개수가 6인 경우는 final의 앞 6개로 재현율과 가져온 양을 다시 센다
  const fetched = run.final.slice(0, c.fetch)
  const dots = fetched.map(dot)
  const a = RAG_ANSWER[c.answer]
  const chunkSegment = dots.map((d) => d.tokens + HEADER_TOKENS)
  const readTokens = TAG_TOKENS * 3 + CUE_TOKENS + chunkSegment.reduce((s, n) => s + n, 0) + QUESTION_TOKENS
  const answerTokens = a.tokens + CITE_TOKENS * a.cites.length
  // 21강의 검색 시간은 벡터 검색 250.016밀리초처럼 소수라 정수로 반올림한다(이 레슨의 시간은 모두 밀리초 정수)
  const ms = { rewrite: REWRITE_MS, search: Math.round(run.ms), read: READ_MS, write: answerTokens * WRITE_MS_PER_TOKEN }
  return {
    fetched,
    recall: recallOf({ fetched: fetched.map((f) => ({ id: f })), needed: NEEDED }),
    answer: c.answer,
    used: a.cites,
    usedNeeded: a.cites.filter((u) => NEEDED.includes(u)).length,
    needed: NEEDED.length,
    fetchedTokens: fetchedTokens(dots),
    chunkSegment,
    readTokens,
    answerTokens,
    stripTotal: readTokens + answerTokens,
    ms,
    total: ms.rewrite + ms.search + ms.read + ms.write,
    firstToken: ms.rewrite + ms.search + ms.read,
  }
}

// ── 타임라인 ───────────────────────────────────────────────

export const TL_ROWS = ['rewrite', 'search', 'read', 'write'] as const
export type TlRow = (typeof TL_ROWS)[number]
export const TL_NAME: Record<TlRow, Text> = {
  rewrite: T('다듬기', 'Rewrite'),
  search: T('검색', 'Search'),
  read: T('읽기', 'Read'),
  write: T('쓰기', 'Write'),
}
const TL_ROLE = { rewrite: 'user', search: 'data', read: 'model', write: 'model' } as const
export const FIRST_TOKEN = T('첫 글자', 'First token')
const num = (n: number) => n.toLocaleString('en-US')

/** 줄 넷의 이름은 늘 두고, 막대는 upTo까지만 그린다(뒤의 줄은 이름만 옅게). 막대 id가 줄 id와 같아서 단계가 바뀌면 같은 막대가 옮겨 간다 */
export const timelineRows = ({ id, upTo = 'write', mark = false }: { id: CaseId; upTo?: TlRow; mark?: boolean }): TimelineRow[] => {
  const r = ragRun(id)
  const last = TL_ROWS.indexOf(upTo)
  let at = 0
  return TL_ROWS.map((row, i) => {
    const from = at
    const to = at + r.ms[row]
    at = to
    return {
      id: row,
      label: TL_NAME[row],
      bars: i <= last ? [{ id: row, from, to, role: TL_ROLE[row], label: T(num(to - from), num(to - from)) }] : [],
      ...(mark && row === 'write' ? { mark: { at: r.firstToken, text: FIRST_TOKEN } } : {}),
    }
  })
}

// ── 9단계 표 ──────────────────────────────────────────────

/** 틀린 이유(14강)마다 먼저 볼 곳과 그것을 알려 주는 것 */
export const WHY_PART: Record<WrongWhy, { part: Text; tells: Text }> = {
  madeUp: {
    part: T('다듬은 질문 → 검색, 그다음 쓰기', 'Rewritten question → search, then writing'),
    tells: T('재현율이 낮으면 다듬은 질문과 검색, 재현율은 100%인데 출처 표시 없는 문장이 있으면 쓰기', 'Low recall: the rewritten question and search. 100% recall with uncited sentences: writing'),
  },
  otherProduct: {
    part: T('검색', 'Search'),
    tells: T('다른 상품의 청크가 앞 순위에 있으면 재순위화', "Another item's chunk ranked high: reranking"),
  },
  oldNotice: {
    part: T('검색', 'Search'),
    tells: T('머리글의 수정일이 오래됐으면 메타데이터 필터', 'An old update date in the header: filter on metadata'),
  },
  math: {
    part: T('쓰기', 'Writing'),
    tells: T('필요한 청크를 모두 답에 썼는데 수가 틀렸으면 쓰기', 'Every needed chunk is used, but a number is wrong: writing'),
  },
  droppedCondition: {
    part: T('나누기, 그다음 쓰기', 'Splitting, then writing'),
    tells: T('청크가 중간에 끊겼으면 나누기, 답에 쓴 청크가 모자라면 쓰기', 'A chunk cut mid-sentence: splitting. Too few chunks used: writing'),
  },
}
