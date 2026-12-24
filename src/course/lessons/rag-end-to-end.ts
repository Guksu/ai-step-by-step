// 22강: RAG 전체 흐름(개발자 과정의 네 번째 레슨, 검색과 지식 모듈의 마지막). 설계는 docs/lessons/22-rag-end-to-end.md(이야기, 숫자, 장면, 10단계)에, 글 규칙은 docs/writing.md 7.20~7.24절에 있다.
// 19~21강에서 만든 구성 요소(나누기, 벡터 검색, 하이브리드 검색과 재순위화)와 13강, 14강의 띠와 출처 표시를 하나로 연결하고,
// 질문 하나가 질문 다듬기 → 검색 → 읽기 → 쓰기를 지나는 시간을 타임라인(N4)에 적는다. 어디서 틀렸는지는 재현율과 답에 쓴 청크로 구분한다.
// 숫자는 예시다. 청크, 토큰, 시간은 lib/rag.ts에서 센다(21강의 검색 결과를 그대로 쓴다)
import type { BubbleEntity, CardEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text, TimelineEntity } from '../../engine/types'
import { bubble, fmt, model as shopModel, packetsOf, T } from '../lib'
import { WHY_NAME, type WrongWhy } from '../lib/checking'
import { KEYWORD_MS, RERANK_MS_PER, RERANK_TOP, VECTOR_MS } from '../lib/hybrid'
import {
  type CaseId,
  CASE_IDS,
  CITE_TOKENS,
  CUE_TOKENS,
  EARLIER_MESSAGE,
  FETCH_MORE,
  FIRST_TOKEN,
  LAST_MESSAGE,
  NEEDED,
  QUESTION_TOKENS,
  RAG_ANSWER,
  READ_MS,
  REWRITE_READ_MS,
  REWRITTEN,
  ragRun,
  SPAN,
  TAG_TOKENS,
  timelineRows,
  TL_NAME,
  type TlRow,
  WHY_PART,
} from '../lib/rag'
import { msText, NAMED } from '../lib/vectors'
import { MODULES, nextLessonMeta, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const RUN: Record<CaseId, ReturnType<typeof ragRun>> = { full: ragRun('full'), noRerank: ragRun('noRerank'), more: ragRun('more') }
const F = RUN.full
const N = RUN.noRerank
const M = RUN.more
/** 띠의 자리(6개까지) */
const ORDINAL = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째'].map((ko, i) => T(ko, ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][i]))
const pct = (r: number) => `${Math.round(r * 100)}%`
const ms = (n: number) => msText(n)
/** 7단계에서 줄어든 시간과 그 내역(검색, 쓰기) */
const SAVED = { total: F.total - N.total, search: F.ms.search - N.ms.search, write: F.ms.write - N.ms.write }

/** 마지막 버튼의 다음 레슨(검색과 지식 모듈이 여기서 끝나므로 도구와 에이전트 모듈의 도구 쓰기) */
const NEXT_READY = nextReadyLessonMeta({ id: 'rag-end-to-end', track: 'builder' })!
const NEXT_MODULE = MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id))!
const THIS_MODULE = MODULES.find((m) => m.lessons.some((l) => l.id === 'rag-end-to-end'))!
/** 목록의 바로 다음 레슨(준비 여부와 상관없이) */
export const NEXT = nextLessonMeta('rag-end-to-end')!

// ── 글 ────────────────────────────────────────────────────

const CHATBOT = T('챗봇', 'Chatbot')
export const CARD_NAME = {
  rewrite: T('질문 다듬기', 'Rewrite'),
  search: T('검색', 'Search'),
}
const dot = (id: string) => NAMED.find((d) => d.id === id)!
const nameOf = (id: string) => dot(id).name!
const lower = (id: string) => nameOf(id).en.toLowerCase()
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const tokensOf = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const msOf = (n: number) => T(`${ms(n)}밀리초`, `${ms(n)} ms`)
const usedText = (r: ReturnType<typeof ragRun>) => `${r.usedNeeded} / ${r.needed}`
const usedWords = (r: ReturnType<typeof ragRun>) => T(`${r.needed}개 가운데 ${r.usedNeeded}개`, `${r.usedNeeded} of ${r.needed}`)
const fetchedNames = ({ ids, lang }: { ids: string[]; lang: 'ko' | 'en' }) =>
  lang === 'ko' ? ids.map((id) => nameOf(id).ko).join(', ') : ids.map(lower).join(', the ').replace(/, the ([^,]+)$/, ' and the $1')
export const SETUP_LABEL = T('재순위 모델 · 가져올 개수', 'Reranker · chunks to fetch')
export const SETUP_NAME: Record<CaseId, Text> = {
  full: T('켬 · 3개', 'On · 3'),
  noRerank: T('끔 · 3개', 'Off · 3'),
  more: T(`끔 · ${FETCH_MORE}개`, `Off · ${FETCH_MORE}`),
}

// ── 자리 ──────────────────────────────────────────────────
// 넓은 배치: 띠는 왼쪽 뒤에 비스듬히, 다듬기, 검색, 모델은 그 앞에 왼쪽부터 한 줄. 카드는 왼쪽 위 범례, 오른쪽 위 타임라인, 오른쪽 아래 답.
// 좁은 배치: 검색은 오른쪽 뒤, 띠는 왼쪽(띠가 없는 2, 3, 10단계는 그 자리에 다듬기), 모델은 가운데 앞.
// 좁은 배치에서는 타임라인, 답, 요약표가 같은 칸 [0.12, 8.6]을 쓰므로 한 단계에 이 큰 카드 가운데 하나만 둔다

const AT: Record<string, Placement> = {
  rewrite: { wide: [-120, 250], tall: [-190, -90] },
  search: { wide: [60, 140], tall: [60, -210] },
  window: { wide: [-250, -60], tall: [-170, -50] },
  model: { wide: [220, -40], tall: [140, 70] },
  answer: { wide: [8.4, 9.9], tall: [0.12, 8.6] },
  asked: { wide: [0.2, 0.3], tall: [0.12, 8.6] },
  timeline: { wide: [6.6, 0.15], tall: [0.12, 8.6] },
  panel: { wide: [7.4, 0.3], tall: [0.12, 8.6] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
}
const STRIP_WIDTH = { wide: 280, tall: 200 }

// ── 지표 ──────────────────────────────────────────────────
// 가져온 양, 전체 시간, 재현율, 답에 쓴 청크(설계 4절). 검색 시간은 타임라인의 검색 막대와 본문에 적는다. 좋아짐/나빠짐은 처음 경우(켬 · 3개)와 비교한다

type Tone = 'good' | 'bad'
const chipTones = (r: ReturnType<typeof ragRun>): Partial<Record<'fetched' | 'total' | 'recall' | 'used', Tone>> => ({
  ...(r.fetchedTokens > F.fetchedTokens ? { fetched: 'bad' as const } : {}),
  ...(r.total < F.total ? { total: 'good' as const } : {}),
  ...(r.recall < F.recall ? { recall: 'bad' as const } : {}),
  ...(r.usedNeeded < F.usedNeeded ? { used: 'bad' as const } : {}),
})
const chips = ({ id, withTones = false }: { id: CaseId; withTones?: boolean }): Metrics => {
  const r = RUN[id]
  const t = withTones ? chipTones(r) : {}
  const v = (value: Text | string, tone?: Tone) => ({ value, ...(tone ? { tone } : {}) })
  return {
    fetched: v(tokensOf(r.fetchedTokens), t.fetched),
    total: v(msOf(r.total), t.total),
    recall: v(pct(r.recall), t.recall),
    used: v(usedText(r), t.used),
  }
}
const noChips: Metrics = { fetched: null, total: null, recall: null, used: null }

// ── 그림 요소 ─────────────────────────────────────────────

/** 바닥에 모델 색 카드가 둘이면 답을 쓰는 모델과 헷갈리므로, 질문 다듬기는 다듬은 질문의 색(user)으로 그린다. 작은 모델이 하는 일이라는 것은 2단계 본문에 적는다 */
const rewrite: CardEntity = { kind: 'card', icon: 'pen', label: CARD_NAME.rewrite, role: 'user', at: AT.rewrite }
/**
 * 물건 넷과 카드 둘(범례, 타임라인)이 좁은 무대에 다 들어가지 않으므로, 좁은 배치에서는 띠가 있는 단계(1, 4~9)에 다듬기 카드를 두지 않는다.
 * 띠가 없는 단계(2, 3, 10)에만 띠의 자리에 다듬기 카드를 두고, 다른 단계에서는 타임라인의 다듬기 줄로 대신한다
 */
const rewriteWide: CardEntity = { ...rewrite, only: 'wide' }
/** 검색: 지난 레슨의 검색기 둘, 합치기, 재순위 모델을 카드 하나로 그린다. 재순위 모델을 껐다는 것은 타임라인의 검색 막대와 본문으로 알린다 */
const search: CardEntity = { kind: 'card', icon: 'search', label: CARD_NAME.search, role: 'data', at: AT.search }
const model = { ...shopModel, at: AT.model }

const reply = ({ id, live, wideOnly = false }: { id: CaseId; live?: NonNullable<BubbleEntity['live']>; wideOnly?: boolean }): BubbleEntity => {
  const a = RAG_ANSWER[RUN[id].answer]
  const missing = RUN[id].answer === 'missing'
  return {
    ...bubble({
      from: 'ai',
      name: missing ? T(`${CHATBOT.ko} · 빠진 답`, `${CHATBOT.en} · Missing part`) : CHATBOT,
      text: a.text,
      maxWidth: { wide: 250, tall: 400 },
      at: AT.answer,
      ...(live ? { live } : {}),
    }),
    ...(missing ? { tone: 'bad' as const } : {}),
    ...(wideOnly ? { only: 'wide' as const } : {}),
  }
}

/** 2단계: 고객의 마지막 말과 다듬은 질문. 다듬기가 쓴 글이라 문서 카드로 그린다. 좁은 배치에서는 본문의 굵은 글씨로 읽을 수 있으므로 넓은 배치에만 둔다 */
const asked: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: CARD_NAME.rewrite,
  text: T(`${LAST_MESSAGE.ko}\n→ ${REWRITTEN.ko}`, `${LAST_MESSAGE.en}\n→ ${REWRITTEN.en}`),
  maxWidth: { wide: 230, tall: 330 },
  at: AT.asked,
  only: 'wide',
}

// ── 타임라인 ───────────────────────────────────────────────

export const TIMELINE_TITLE = T('질문 하나의 시간 · 밀리초', 'One question · ms')
const timeline = ({ id, upTo, mark = false, wideOnly = false }: { id: CaseId; upTo?: TlRow; mark?: boolean; wideOnly?: boolean }): TimelineEntity => ({
  kind: 'timeline',
  title: TIMELINE_TITLE,
  rows: timelineRows({ id, ...(upTo ? { upTo } : {}), mark }),
  span: SPAN,
  ticks: [0, 1000, 2000].map((n) => ({ at: n, text: T(fmt(n), fmt(n)) })),
  maxWidth: { wide: 300, tall: 400 },
  at: AT.timeline,
  ...(wideOnly ? { only: 'wide' as const } : {}),
})

// ── 띠 ────────────────────────────────────────────────────
// 13강, 14강의 이름표 띠(설정 부분, 고객 부분, 챗봇 부분)를 쓴다. 글이 1,000토큰 아래라서 창 100,000을 그리면 구간이 모두 최소 길이로 눌리므로 창은 그리지 않는다.
// 머리글을 따로 두면 청크가 6개일 때 설정 부분의 구간이 열셋이 되어 좁은 배치 200에서 눌리므로, 청크 구간 하나에 머리글을 함께 담는다

export const SEG_LABEL = {
  tag: T('이름표', 'Tag'),
  cue: T('지시', 'Instructions'),
  chunk: T('청크', 'Chunk'),
  question: T('질문', 'Question'),
  answer: T('답', 'Answer'),
  cite: T('출처 표시', 'Citation'),
}
export const WINDOW_TITLE = (n: number) => T(`모델이 받는 글 · ${fmt(n)}토큰`, `Model input · ${fmt(n)} tokens`)
const tag = ({ id, role }: { id: string; role: StripSegment['role'] }): StripSegment => ({ id: `tag-${id}`, label: SEG_LABEL.tag, size: TAG_TOKENS, role, tag: true })

const windowStrip = ({ id, answer = true, mark = false }: { id: CaseId; answer?: boolean; mark?: boolean }): StripEntity => {
  const r = RUN[id]
  const a = RAG_ANSWER[r.answer]
  const segments: StripSegment[] = [
    tag({ id: 'setup', role: 'system' }),
    ...r.fetched.map(
      (c, i): StripSegment => ({
        id: `c-${c}`,
        label: SEG_LABEL.chunk,
        size: r.chunkSegment[i],
        role: 'data',
        alternate: true,
        ...(i % 2 ? { tone: 'light' as const } : {}),
        // 같은 높이에 두면 띠 위를 건너는 선(넓은 배치는 읽기, 좁은 배치는 가져오기)을 덮으므로 라벨을 한 줄 위에 띄운다
        ...(mark && c === 'D' ? { mark: nameOf('D'), markRow: { wide: 1 as const, tall: 1 as const } } : {}),
      }),
    ),
    { id: 'cue', label: SEG_LABEL.cue, size: CUE_TOKENS, role: 'system', tone: 'light' },
    tag({ id: 'customer', role: 'user' }),
    { id: 'question', label: SEG_LABEL.question, size: QUESTION_TOKENS, role: 'user' },
    tag({ id: 'chatbot', role: 'model' }),
    // 챗봇 부분: 문장마다 답 + 출처 표시(옅은 면). 문장이 둘이면 범례에서 "답 20×2", "출처 표시 10×2"로 묶인다
    ...(answer
      ? a.cites.flatMap((c): StripSegment[] => [
          { id: `answer-${c}`, label: SEG_LABEL.answer, size: a.tokens / a.cites.length, role: 'model', alternate: true },
          { id: `cite-${c}`, label: SEG_LABEL.cite, size: CITE_TOKENS, role: 'model', tone: 'light', alternate: true },
        ])
      : []),
  ]
  return {
    kind: 'strip',
    tagged: true,
    title: WINDOW_TITLE(answer ? r.stripTotal : r.readTokens),
    segments,
    width: STRIP_WIDTH,
    at: AT.window,
    legendAt: AT.legend,
  }
}
/** 띠의 합(테스트에서 띠 제목, lib의 값과 비교한다) */
export const stripSum = (s: StripEntity) => s.segments.reduce((a, x) => a + (typeof x.size === 'number' ? x.size : x.size.ko), 0)

// ── 선 ────────────────────────────────────────────────────
// 이름을 넣을 자리가 없으면 엔진이 알리지 않고 빼므로 선에는 이름을 달지 않는다. 무엇이 흐르는지는 범례와 본문에 적는다

const LINKS: Record<string, Link> = {
  query: { from: 'rewrite', to: 'search', fromAnchor: { wide: { side: 'right', at: 0.5 }, tall: 'auto' }, toAnchor: { wide: { side: 'bottom', at: 0.5 }, tall: 'auto' } },
  fetch: { from: 'search', to: 'window', fromAnchor: { wide: { roof: 0.5 }, tall: 'auto' }, toAnchor: { segment: 'tag-setup' }, over: { wide: 30, tall: 6 } },
  // 좁은 배치에서는 모델이 검색의 왼쪽 아래에 있어 바닥 선이 모델 뒤로 숨으므로 다리 선으로 그린다
  direct: {
    from: 'search',
    to: 'model',
    fromAnchor: { wide: 'right', tall: { roof: 0.1, across: 0.9 } },
    toAnchor: { wide: 'bottom', tall: { roof: 0.3, across: 0.7 } },
    over: { wide: false, tall: 18 },
  },
  read: { from: 'window', to: 'model', fromAnchor: { wide: { roof: 0.22 }, tall: { roof: 0.3 } }, toAnchor: { roof: 0.2 }, over: { wide: 10, tall: 18 } },
  // 쓰기: 모델이 쓴 답은 띠의 챗봇 부분으로 간다(12강에서 답이 채워지던 곳). 이 흐름의 패킷이 도착할 때마다 말풍선의 글이 늘어난다
  write: { from: 'model', to: 'window', fromAnchor: { roof: 0.5 }, toAnchor: { segment: 'tag-chatbot' }, over: { wide: 30, tall: 14 } },
}
const links = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, LINKS[id]]))

// ── 흐름 ──────────────────────────────────────────────────
// 묶음 길이는 시간에 비례한다(1강 규칙). 읽기 시간이 모두 같으므로 읽기 묶음은 모든 경우에 12다. 답 묶음은 5토큰에 패킷 하나

const READ_PACKETS = 12
type Chain = { query?: boolean; chunks?: { route: 'fetch' | 'direct'; count: number }; read?: boolean; answer?: CaseId; suffix?: string }
const flowsOf = ({ query = false, chunks, read = false, answer, suffix = '' }: Chain): { flows: Flow[]; live?: NonNullable<BubbleEntity['live']> } => {
  const flows: Flow[] = []
  let prev: string | undefined
  const push = (f: Flow) => {
    flows.push(prev ? { ...f, after: prev } : f)
    prev = f.id
  }
  if (query) push({ id: `query${suffix}`, route: ['query'], kind: 'prompt', mode: 'burst', count: 4, gap: 12 })
  if (chunks) push({ id: `chunks${suffix}`, route: [chunks.route], kind: 'chunk', mode: 'burst', count: chunks.count, gap: 40 })
  if (read) push({ id: `read${suffix}`, route: ['read'], kind: 'prompt', mode: 'burst', count: READ_PACKETS, gap: 6 })
  if (!answer) return { flows }
  const n = packetsOf(RUN[answer].answerTokens)
  const id = `write${suffix}`
  push({ id, route: ['write'], kind: 'token', mode: 'burst', count: n, gap: 34 })
  return { flows, live: { flow: id, from: 0, over: n } }
}

/** 질문 하나가 처음부터 끝까지 가는 장면(1단계, 5~9단계) */
const wholeScene = ({ id, tl, answerWideOnly = false, stripMark = false, suffix = '' }: { id: CaseId; tl?: TimelineEntity; answerWideOnly?: boolean; stripMark?: boolean; suffix?: string }): Scene => {
  const { flows, live } = flowsOf({ query: true, chunks: { route: 'fetch', count: RUN[id].fetched.length }, read: true, answer: id, suffix })
  return {
    entities: {
      rewrite: rewriteWide,
      search,
      window: windowStrip({ id, mark: stripMark }),
      model,
      answer: reply({ id, live, wideOnly: answerWideOnly }),
      ...(tl ? { timeline: tl } : {}),
    },
    links: links('query', 'fetch', 'read', 'write'),
    flows,
  }
}

// ── 9단계: 재순위 모델과 가져올 개수 ───────────────────────

const isCase = (v: ControlValue): v is CaseId => typeof v === 'string' && (CASE_IDS as readonly string[]).includes(v)

export const setupView = (value: ControlValue) => {
  const id: CaseId = isCase(value) ? value : 'full'
  const r = RUN[id]
  // 흐름 id에 값을 넣어 값을 바꾸면 처음부터 흐른다
  const scene = wholeScene({ id, tl: timeline({ id }), answerWideOnly: true, suffix: `-${id}` })
  const rerank = id === 'full'
  const announce = T(
    `재순위 모델 ${rerank ? '켬' : '끔'}, 가져올 개수 ${r.fetched.length}. 전체 ${ms(r.total)}밀리초, 검색 ${ms(r.ms.search)}밀리초, 재현율 ${pct(r.recall)}, 답에 쓴 청크 ${usedWords(r).ko}.`,
    `Reranker ${rerank ? 'on' : 'off'}, ${r.fetched.length} chunks fetched. Total ${ms(r.total)} ms, search ${ms(r.ms.search)} ms, recall ${pct(r.recall)}, ${usedWords(r).en} chunks used.`,
  )
  return { scene, metrics: chips({ id, withTones: true }), announce }
}

// ── 10단계 요약표 ─────────────────────────────────────────

const recap: PanelEntity = {
  kind: 'panel',
  title: T('RAG 전체 흐름', 'RAG end to end'),
  // 이름은 타임라인의 줄 이름과 같다. 두 줄로 쌓이면 표가 모델을 덮으므로, 좁은 무대(294)에서도 이름과 값이 한 줄에 들도록 값을 짧게 쓴다
  lines: [
    { label: TL_NAME.rewrite, value: T(`${ms(F.ms.rewrite)}밀리초, 질문 하나로`, `${ms(F.ms.rewrite)} ms, one question`), word: true },
    { label: TL_NAME.search, value: T(`${ms(F.ms.search)}밀리초, 청크 ${F.fetched.length}개`, `${ms(F.ms.search)} ms, ${F.fetched.length} chunks`), word: true },
    { label: TL_NAME.read, value: T(`${ms(F.ms.read)}밀리초, ${fmt(F.readTokens)}토큰`, `${ms(F.ms.read)} ms, ${fmt(F.readTokens)} tokens`), word: true },
    { label: TL_NAME.write, value: T(`${ms(F.ms.write)}밀리초, 출처 표시 ${F.used.length}개`, `${ms(F.ms.write)} ms, ${F.used.length} citations`), word: true },
    { label: T('전체', 'Total'), value: T(`${ms(F.total)}밀리초`, `${ms(F.total)} ms`), strong: true, word: true },
  ],
  width: { wide: 330, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 단계 ──────────────────────────────────────────────────

const VECTOR = msText(VECTOR_MS)
const KEYWORD = msText(KEYWORD_MS)
const RERANK = RERANK_TOP * RERANK_MS_PER

/** 9단계 표의 줄 순서(14강 2단계 표와 같은 순서) */
const WHY_ORDER: WrongWhy[] = ['madeUp', 'otherProduct', 'oldNotice', 'math', 'droppedCondition']

const step1 = wholeScene({ id: 'full' })
const step5 = wholeScene({ id: 'full', tl: timeline({ id: 'full', wideOnly: true }) })
const step6 = wholeScene({ id: 'full', tl: timeline({ id: 'full', mark: true }), answerWideOnly: true })
const step7 = wholeScene({ id: 'noRerank', tl: timeline({ id: 'noRerank' }), answerWideOnly: true })
const step8 = wholeScene({ id: 'more', tl: timeline({ id: 'more' }), answerWideOnly: true, stripMark: true })

const steps: Step[] = [
  {
    short: T('질문 하나', 'One question'),
    chapter: 'problem',
    title: T(`구성 요소를 모두 연결하면 답이 나오기까지 ${ms(F.total)}밀리초가 걸려요`, `With every part connected, an answer takes ${ms(F.total)} ms`),
    body: [
      T(
        '열아홉 번째 레슨부터 지난 레슨까지 만든 구성 요소를 하나로 연결했어요. 질문에 맞는 청크를 찾아 모델이 받는 글에 넣고 답하게 하는 이 방법을 검색 증강 생성(RAG)이라고 불러요.',
        'This lesson joins up the parts built from the nineteenth lesson through the last one. Finding the chunks that fit a question and putting them in the model input so the model can answer is called retrieval-augmented generation (RAG).',
      ),
      T(
        `고객이 <b>${q(EARLIER_MESSAGE).ko}</b>라고 한 다음 <b>${q(LAST_MESSAGE).ko}</b>라고 물었어요. 답이 고객 화면에 다 뜨기까지 ${ms(F.total)}밀리초가 걸렸어요.`,
        `The customer asked <b>${q(EARLIER_MESSAGE).en.replace(/"$/, ',"')}</b> and then <b>${q(LAST_MESSAGE).en}</b> The full answer took ${ms(F.total)} ms to appear on their screen.`,
      ),
      T(
        '이 레슨에서는 이 질문 하나가 구성 요소를 차례로 지나가는 동안 걸린 시간과 결과를 재요. 수는 모두 설명을 위한 예시이고, 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.',
        'This lesson follows that one question part by part and measures the time and the result. All the numbers are examples, and the picture is slowed down so you can follow it.',
      ),
    ],
    callout: { kind: 'insight', text: T('전체 시간은 구성 요소마다 걸린 시간을 더한 값이에요.', 'The total time is the sum of the time each part takes.') },
    forBuilders: T(
      '구성 요소마다 시작 시각과 끝 시각을 기록해 두면, 다음 단계부터 나오는 타임라인을 실제 요청으로도 그릴 수 있어요. 이 레슨의 시간은 한 번 잰 값이고, 실제로는 같은 질문도 매번 조금씩 달라요. 그래서 p50과 p95(100번 가운데 95번이 이 안에 끝나는 시간)를 함께 봐요.',
      'Log when each part starts and ends, and you can draw this lesson\'s timeline from real requests. The times in this lesson come from one run, and in practice the same question takes a little longer or shorter each time. So look at p50 and p95 (the time that 95 out of 100 requests finish within) together.',
    ),
    changes: [
      T('+ 질문 다듬기 · 검색 · 모델', '+ Rewrite · search · model'),
      T('+ 모델이 받는 글', '+ The model input'),
      T('+ 말풍선: 챗봇의 답과 출처 표시 둘', "+ Bubble: the chatbot's answer with two citations"),
    ],
    metrics: chips({ id: 'full' }),
    scene: step1,
  },
  {
    short: T('질문 다듬기', 'Rewrite'),
    chapter: 'technique',
    title: T('작은 모델이 대화를 검색에 쓸 질문 하나로 다듬어요', 'A small model rewrites the chat into one question to search with'),
    body: [
      T(
        '이제 같은 질문이 구성 요소를 하나씩 지나는 과정을 따라가요. 칩에는 앞 단계와 같은 요청의 값이 나와요.',
        'Now follow the same question part by part. The chips show the values for that same request.',
      ),
      T(
        `고객의 마지막 말에는 "겨울"이 없어요. 이 말 그대로 검색하면 키워드 검색에는 겨울을 찾을 단어가 없고, 이 예시에서는 질문 점도 겨울 상품 가까이에 놓이지 않아요. 그래서 작은 모델이 최근 대화를 읽고, 그 문장만으로 뜻이 통하는 질문 하나를 써요. 여기서는 ${QUESTION_TOKENS}토큰짜리 <b>${q(REWRITTEN).ko}</b>라는 질문이에요.`,
        `The customer's last message has no "winter" in it. If that message is searched as is, keyword search has no word for winter, and in this example the question point doesn't land near winter either. So a small model reads the recent chat and writes one question that makes sense on its own: <b>${q(REWRITTEN).en}</b> That's ${QUESTION_TOKENS} tokens.`,
      ),
      T(
        `이 일을 질문 다듬기, 줄여서 다듬기라고 부를게요. 대화를 읽는 데 ${REWRITE_READ_MS}밀리초, ${QUESTION_TOKENS}토큰을 쓰는 데 ${ms(F.ms.rewrite - REWRITE_READ_MS)}밀리초, 모두 ${ms(F.ms.rewrite)}밀리초가 걸렸어요. 그림의 타임라인에서 첫 번째 막대예요.`,
        `This is called query rewriting, or rewriting for short. Reading takes ${REWRITE_READ_MS} ms and writing the ${QUESTION_TOKENS} tokens takes ${ms(F.ms.rewrite - REWRITE_READ_MS)} ms, ${ms(F.ms.rewrite)} ms in all. That's the first row of the timeline.`,
      ),
    ],
    callout: { kind: 'tip', text: T('다듬은 질문은 검색에 쓰고, 고객이 쓴 말은 대화에 그대로 남아요.', 'The rewritten question is for search, and what the customer wrote stays in the chat as it was.') },
    forBuilders: T(
      `질문 다듬기는 흔히 쿼리 재작성(query rewriting)이라고 불러요. 첫 질문처럼 다듬을 것이 없을 때는 다듬기를 건너뛰게 해서 ${ms(F.ms.rewrite)}밀리초를 아낄 수 있어요. 질문 하나를 여러 질문으로 나눠 따로 검색하는 방법도 있어요. 다듬은 질문을 기록해 두면, 검색이 필요한 청크를 놓쳤을 때 다듬기가 원인인지 확인할 수 있어요.`,
      `When there's nothing to rewrite, as with a first question, a rule can skip rewriting and save ${ms(F.ms.rewrite)} ms. Another approach splits one question into several and searches for each. Log the rewritten question, and when search misses, you can see whether rewriting was the cause.`,
    ),
    changes: [
      T(`+ 타임라인: 질문 하나의 시간(다듬기 ${ms(F.ms.rewrite)})`, `+ Timeline: one question's time (rewrite ${ms(F.ms.rewrite)})`),
      T("+ 문서 카드: 고객의 말과 다듬은 질문", "+ Doc card: the customer's message and the rewritten question"),
      T('- 모델이 받는 글, 답 말풍선', '- The model input and the answer bubble'),
    ],
    metrics: chips({ id: 'full' }),
    scene: {
      entities: { rewrite, search, model, asked, timeline: timeline({ id: 'full', upTo: 'rewrite' }) },
      links: links('query'),
      flows: flowsOf({ query: true }).flows,
    },
  },
  {
    short: T('검색', 'Search'),
    chapter: 'setup',
    title: T(`챗봇이 하이브리드 검색과 재순위화로 청크 ${F.fetched.length}개를 가져와요`, `The chatbot fetches ${F.fetched.length} chunks with hybrid search and reranking`),
    body: [
      T(
        `다듬은 질문은 지난 레슨에서 만든 검색으로 가요. 청크 200만 개에서 벡터 검색(${VECTOR}밀리초)과 키워드 검색(${KEYWORD}밀리초)을 동시에 돌려 결과를 합치고, 재순위 모델로 앞 ${RERANK_TOP}개의 순서를 다시 매겨요(${RERANK}밀리초).`,
        `The rewritten question goes to the search from the last lesson. Over 2 million chunks, vector search (${VECTOR} ms) and keyword search (${KEYWORD} ms) run at the same time, the results are merged, and the reranker reorders the top ${RERANK_TOP} (${RERANK} ms).`,
      ),
      T(
        `챗봇이 가져온 ${F.fetched.length}개는 ${fetchedNames({ ids: F.fetched, lang: 'ko' })}예요. 필요한 청크 가운데 가져온 비율인 재현율은 ${pct(F.recall)}예요. 그림의 검색 카드 하나에는 지난 레슨의 검색기 둘, 합치기, 재순위 모델이 모두 들어 있어요. 검색에 ${ms(F.ms.search)}밀리초가 걸려서 타임라인은 ${ms(F.ms.rewrite + F.ms.search)}밀리초까지 왔어요.`,
        `The ${F.fetched.length} chunks the chatbot fetched are the ${fetchedNames({ ids: F.fetched, lang: 'en' })}. Recall, the share of the needed chunks that were fetched, is ${pct(F.recall)}. The one search card in the picture stands for both searchers, the merge and the reranker from the last lesson. Search takes ${ms(F.ms.search)} ms, so the timeline now reaches ${ms(F.ms.rewrite + F.ms.search)} ms.`,
      ),
    ],
    callout: { kind: 'insight', text: T('두 검색기는 동시에 돌리므로, 검색 시간은 둘 가운데 긴 쪽에 재순위화 시간을 더한 값이에요.', 'The two searchers run at the same time, so search time is the longer of the two plus the reranking time.') },
    forBuilders: T(
      '검색 시간에는 질문의 임베딩을 만드는 시간도 들어가요. 이 예시에서는 지난 레슨처럼 그 시간을 벡터 검색에 넣었어요. 검색 안에서도 구성 요소마다 시간을 따로 기록해 두면 어디가 느린지 바로 알 수 있어요.',
      "Search time also includes making the question's embedding. This example folds that into vector search, as the last lesson did. Log the time of each part inside search separately, and you can see right away which one is slow.",
    ),
    changes: [
      T(`~ 타임라인: 검색 ${ms(F.ms.search)}`, `~ Timeline: search ${ms(F.ms.search)}`),
      T(`+ 검색 → 모델: 청크 ${F.fetched.length}개`, `+ Search → model: ${F.fetched.length} chunks`),
      T('- 문서 카드', '- The doc card'),
    ],
    metrics: chips({ id: 'full' }),
    scene: {
      entities: { rewrite, search, model, timeline: timeline({ id: 'full', upTo: 'search' }) },
      links: links('query', 'direct'),
      flows: flowsOf({ query: true, chunks: { route: 'direct', count: F.fetched.length } }).flows,
    },
  },
  {
    short: T('모델이 받는 글', 'Into the input'),
    chapter: 'technique',
    title: T(`청크 ${F.fetched.length}개와 질문을 모델이 받는 글에 넣어요`, `The ${F.fetched.length} chunks and the question go into the model input`),
    body: [
      T(
        `챗봇은 가져온 청크 ${F.fetched.length}개를 머리글과 함께 모델이 받는 글의 설정 부분에 넣어요. 지시 두 가지(머리글의 수정일이 다르면 새것을 따르기, 문장마다 출처 표시 달기) ${CUE_TOKENS}토큰, 고객 부분의 다듬은 질문 ${QUESTION_TOKENS}토큰, 이름표 셋까지 더하면 모두 ${fmt(F.readTokens)}토큰이에요.`,
        `The chatbot puts the ${F.fetched.length} chunks it fetched, with their headers, into the setup part of the model input. With two instructions (follow the newer update date, and cite each sentence: ${CUE_TOKENS} tokens together), the rewritten question in the customer part (${QUESTION_TOKENS} tokens) and three name tags, that's ${fmt(F.readTokens)} tokens.`,
      ),
      T(
        `모델은 이 글을 한꺼번에 읽어요. 이 예시에서는 열다섯 번째, 열여섯 번째, 열여덟 번째 레슨처럼 읽는 시간을 ${READ_MS}밀리초로 정했어요. 다 읽기 전에는 한 글자도 쓰지 못하므로, 첫 글자는 ${ms(F.firstToken)}밀리초가 지나야 쓸 수 있어요.`,
        `The model reads it all at once. Like the fifteenth, sixteenth and eighteenth lessons, this example sets reading at ${READ_MS} ms. The model can't write anything before it finishes reading, so the first token can't come before ${ms(F.firstToken)} ms.`,
      ),
    ],
    snippet: {
      title: T('모델이 받는 글', 'Model input'),
      text: T(
        `설정 부분\n${F.fetched.map((c) => `상품: ${nameOf(c).ko} …(${dot(c).tokens}토큰)`).join('\n')}\n수정일이 다르면 새것을 따라요.\n문장마다 끝에 머리글을 달아요.\n고객 부분\n${REWRITTEN.ko}`,
        `Setup part\n${F.fetched.map((c) => `Product: ${nameOf(c).en} …(${dot(c).tokens} tokens)`).join('\n')}\nIf update dates differ, follow the newer one.\nEnd each sentence with its header.\nCustomer part\n${REWRITTEN.en}`,
      ),
    },
    callout: { kind: 'tip', text: T('모델이 받는 글은 챗봇이 가져온 청크와 질문이 전부예요.', 'The model input is the chunks the chatbot fetched and the question, and nothing else.') },
    forBuilders: T(
      '청크를 넣는 순서도 정해요. 열세 번째 레슨에서 본 것처럼 긴 글의 가운데에 있는 내용은 놓치기 쉬워서, 질문에 가장 잘 맞는 청크를 맨 앞이나 맨 끝에 두는 일이 많아요. 지난 대화를 함께 넣는 일도 많은데, 그만큼 읽을 글이 늘어요.',
      'You also choose the order of the chunks. As the thirteenth lesson showed, the middle of a long text is easy to miss, so the best match often goes first or last. The past turns of the chat often go in as well, and the text to read grows by that much.',
    ),
    changes: [
      T(`+ 모델이 받는 글: 설정 부분(청크 ${F.fetched.length}개 · 지시) · 고객 부분(다듬은 질문) · 챗봇 부분`, `+ Model input: setup part (${F.fetched.length} chunks, instructions), customer part (rewritten question), chatbot part`),
      T('+ 검색 → 모델이 받는 글 → 모델: 청크 · 읽기', '+ Search → model input → model: chunks, reading'),
      T('- 검색 → 모델 선', '- The search → model line'),
      T(`~ 타임라인: 읽기 ${READ_MS}`, `~ Timeline: read ${READ_MS}`),
    ],
    metrics: chips({ id: 'full' }),
    scene: {
      entities: { rewrite: rewriteWide, search, window: windowStrip({ id: 'full', answer: false }), model, timeline: timeline({ id: 'full', upTo: 'read' }) },
      links: links('query', 'fetch', 'read'),
      flows: flowsOf({ chunks: { route: 'fetch', count: F.fetched.length }, read: true }).flows,
    },
  },
  {
    short: T('답과 출처 표시', 'Answer and citations'),
    chapter: 'technique',
    title: T('모델이 답을 쓰고 문장마다 출처 표시를 달아요', 'The model writes the answer and ends each sentence with a citation'),
    body: [
      T(
        `모델은 1초에 50토큰씩 답 ${RAG_ANSWER.right.tokens}토큰과 출처 표시 ${F.used.length}개(${CITE_TOKENS}토큰씩)를 써요. 모두 ${fmt(F.answerTokens)}토큰을 쓰는 데 ${ms(F.ms.write)}밀리초가 걸려요. 출처 표시에는 열네 번째 레슨처럼 그 문장의 내용이 나온 청크의 머리글 앞부분을 써요.`,
        `The model writes ${RAG_ANSWER.right.tokens} answer tokens and ${F.used.length} citations of ${CITE_TOKENS} tokens each at 50 tokens a second: ${fmt(F.answerTokens)} tokens, ${ms(F.ms.write)} ms. As in the fourteenth lesson, each citation is the front of the header of the chunk the sentence comes from.`,
      ),
      T(
        `마지막 지표 칩은 답에 쓴 청크예요. 필요한 청크 가운데 답의 출처 표시가 가리키는 청크의 수예요. 출처 표시 둘이 필요한 청크인 ${nameOf('A').ko}와 ${nameOf('D').ko}을 하나씩 가리켜서 ${usedWords(F).ko}예요. 전체 시간은 다듬기 ${ms(F.ms.rewrite)} + 검색 ${ms(F.ms.search)} + 읽기 ${ms(F.ms.read)} + 쓰기 ${ms(F.ms.write)} = ${ms(F.total)}밀리초예요.`,
        `Both needed chunks, the ${lower('A')} and the ${lower('D')}, have a citation, so chunks used is ${usedWords(F).en}. Chunks used counts the needed chunks that the answer's citations point to. The total is rewrite ${ms(F.ms.rewrite)} + search ${ms(F.ms.search)} + read ${ms(F.ms.read)} + write ${ms(F.ms.write)} = ${ms(F.total)} ms.`,
      ),
    ],
    callout: { kind: 'insight', text: T('출처 표시가 있으면 답의 문장마다 어느 청크에서 나온 내용인지 알 수 있어요.', 'With citations, you can tell which chunk each sentence of the answer came from.') },
    forBuilders: T(
      '출처 표시가 가리키는 청크에 그 문장의 내용이 정말 있는지는 열네 번째 레슨의 출처 대조처럼 코드로 확인할 수 있어요. 출처 표시에 머리글을 글자 그대로 쓰라고 지시하면 대조하기 쉬워요.',
      "Whether the sentence is really in the chunk its citation points to can be matched in code, like the matcher in the fourteenth lesson. Instruct the model to copy the header text exactly, and matching gets easier.",
    ),
    changes: [
      T(`+ 챗봇 부분: 답 ${RAG_ANSWER.right.tokens} · 출처 표시 ${CITE_TOKENS}×${F.used.length}`, `+ Chatbot part: answer ${RAG_ANSWER.right.tokens}, citations ${CITE_TOKENS}×${F.used.length}`),
      T('+ 말풍선: 답과 출처 표시 둘', '+ Bubble: the answer with two citations'),
      T('+ 모델 → 챗봇 부분: 쓰기', '+ Model → chatbot part: writing'),
      T(`~ 타임라인: 쓰기 ${ms(F.ms.write)}`, `~ Timeline: write ${ms(F.ms.write)}`),
    ],
    metrics: chips({ id: 'full' }),
    scene: step5,
  },
  {
    short: T('오래 걸린 곳', 'Where the time went'),
    chapter: 'insight',
    title: T('쓰기가 가장 오래 걸려요', 'Writing takes the longest'),
    body: [
      T(
        `타임라인에서 가장 긴 막대는 쓰기예요. ${ms(F.total)}밀리초 가운데 ${ms(F.ms.write)}밀리초로 절반이 넘어요. 다듬기와 검색을 합쳐도 ${ms(F.ms.rewrite + F.ms.search)}밀리초이고, 그 가운데 재순위화는 ${RERANK}밀리초예요.`,
        `The longest bar on the timeline is writing: ${ms(F.ms.write)} of ${ms(F.total)} ms, more than half. Rewriting and search together take ${ms(F.ms.rewrite + F.ms.search)} ms, and reranking inside search is ${RERANK} ms.`,
      ),
      T(
        `그림의 "${FIRST_TOKEN.ko}" 표시는 쓰기가 시작되는 ${ms(F.firstToken)}밀리초를 가리켜요. 답을 스트리밍으로 보내면 이때부터 고객 화면에 글자가 뜨고, 스트리밍하지 않으면 ${ms(F.total)}밀리초에 한꺼번에 떠요. 이 예시에서는 답을 짧게 할 때 전체 시간이 가장 많이 줄어요.`,
        `Writing starts at ${ms(F.firstToken)} ms, the "${FIRST_TOKEN.en}" mark in the picture. If the answer is streamed, text starts to appear on the customer's screen from that point. If it isn't, it all appears at ${ms(F.total)} ms. In this example, a shorter answer cuts the total the most.`,
      ),
    ],
    callout: { kind: 'insight', text: T('구성 요소 하나를 빠르게 만들기 전에, 그 요소가 전체 시간에서 얼마나 차지하는지 타임라인으로 먼저 확인해요.', 'Before speeding up a part, check on the timeline how much of the total it takes.') },
    forBuilders: T(
      '쓰기가 오래 걸리면 답을 짧게 쓰라고 지시하거나, 스트리밍으로 보내서 첫 글자를 일찍 보여 줘요(운영 모듈). 읽는 시간은 글이 몇 배로 길어지면 늘어요. 첫 레슨의 긴 대화에서는 9,000토큰을 읽는 데 1.1초가 걸렸어요. 가장 오래 걸려서 전체 시간을 좌우하는 구성 요소를 병목(bottleneck)이라고 불러요.',
      'When writing is long, instruct the model to keep answers short, or stream the answer so the first token shows up early (the Operations module). Reading grows when the text gets several times longer: 9,000 tokens took 1.1 seconds in the long chat from the first lesson. The longest part, the one that holds up the total, is called the bottleneck.',
    ),
    changes: [T(`+ 타임라인: 쓰기 줄에 ${FIRST_TOKEN.ko} 표시(${ms(F.firstToken)})`, `+ Timeline: ${FIRST_TOKEN.en.toLowerCase()} mark on the write row (${ms(F.firstToken)})`)],
    metrics: chips({ id: 'full' }),
    scene: step6,
  },
  {
    short: T('재순위 모델 끄기', 'Reranker off'),
    chapter: 'tradeoff',
    title: T(
      `재순위 모델을 끄면 검색은 ${ms(SAVED.search)}밀리초 빨라지지만 ${nameOf('D').ko}을 놓쳐요`,
      `Turning off the reranker cuts search by ${ms(SAVED.search)} ms but misses the ${lower('D')}`,
    ),
    body: [
      T(
        `검색 시간을 줄이려고 재순위 모델을 꺼 봤어요. 검색은 ${ms(F.ms.search)}밀리초에서 ${ms(N.ms.search)}밀리초로 줄었어요. 하지만 챗봇이 가져온 ${N.fetched.length}개는 ${fetchedNames({ ids: N.fetched, lang: 'ko' })}라서 ${nameOf('D').ko}이 빠졌고, 재현율은 ${pct(N.recall)}, 답에 쓴 청크는 ${usedWords(N).ko}예요.`,
        `To cut search time, turn the reranker off. Search drops from ${ms(F.ms.search)} to ${ms(N.ms.search)} ms. The ${N.fetched.length} chunks the chatbot fetched are the ${fetchedNames({ ids: N.fetched, lang: 'en' })}, so the ${lower('D')} are left out: recall ${pct(N.recall)}, chunks used ${usedWords(N).en}.`,
      ),
      T(
        `전체 시간은 ${ms(N.total)}밀리초로 ${ms(SAVED.total)}밀리초 줄었어요. 그 가운데 ${ms(SAVED.write)}밀리초는 답이 짧아져서 줄어든 쓰기 시간이에요. ${nameOf('B').ko}가 ${dot('B').tokens}토큰이라 가져온 양은 ${fmt(N.fetchedTokens)}토큰으로 늘었어요.`,
        `The total falls by ${ms(SAVED.total)} ms to ${ms(N.total)} ms, and ${ms(SAVED.write)} ms of that is writing time saved because the answer got shorter. The ${lower('B')} is ${dot('B').tokens} tokens, so tokens fetched rise to ${fmt(N.fetchedTokens)}.`,
      ),
    ],
    callout: { kind: 'warn', text: T('전체 시간과 재현율을 함께 봐요.', 'Check total time alongside recall.') },
    forBuilders: T(
      '구성 요소를 끄거나 바꿀 때마다 평가 세트로 재현율과 전체 시간을 함께 재요. 지난 레슨의 평가 세트에 있는 두 질문에서는 재순위 모델을 끄면 재현율이 평균 75%였어요.',
      'Whenever you turn a part off or swap it, measure recall and total time together on the eval set. On the two questions in the last lesson\'s eval set, turning the reranker off gave an average recall of 75%.',
    ),
    changes: [
      T('~ 검색: 재순위 모델 끔', '~ Search: reranker off'),
      T(`~ 모델이 받는 글: 청크 ${N.fetched.length}개(${fetchedNames({ ids: N.fetched, lang: 'ko' })})`, `~ Model input: ${N.fetched.length} chunks (the ${fetchedNames({ ids: N.fetched, lang: 'en' })})`),
      T('~ 말풍선: 빠진 답', '~ Bubble: the missing part'),
      T(`~ 타임라인: 검색 ${ms(N.ms.search)} · 쓰기 ${ms(N.ms.write)}`, `~ Timeline: search ${ms(N.ms.search)}, write ${ms(N.ms.write)}`),
      T('~ 지표 칩: 앞 단계와 비교해 좋아짐 · 나빠짐', '~ Metric chips: better or worse than the step before'),
    ],
    metrics: chips({ id: 'noRerank', withTones: true }),
    scene: step7,
  },
  {
    short: T('더 많이 넣기', 'Fetch more'),
    chapter: 'problem',
    title: T(
      `${FETCH_MORE}개를 다 넣으면 ${nameOf('D').ko}을 가져오고도 답에서는 빠뜨려요`,
      `Fetching all ${FETCH_MORE} brings in the ${lower('D')}, and the answer still leaves them out`,
    ),
    body: [
      T(
        `재순위 모델은 끈 채로, 청크를 놓치지 않으려고 가져올 개수를 ${FETCH_MORE}개로 늘렸어요. 합친 후보 ${FETCH_MORE}개를 모두 가져와서 재현율은 ${pct(M.recall)}예요. 그런데 답은 7단계와 같고, 답에 쓴 청크도 ${usedWords(M).ko}예요.`,
        `Keep the reranker off and fetch ${FETCH_MORE} instead, so nothing is missed. All ${FETCH_MORE} merged candidates come in and recall is ${pct(M.recall)}. The answer is the same as in step 7, and chunks used is still ${usedWords(M).en}.`,
      ),
      T(
        `${nameOf('D').ko} 청크는 띠의 ${ORDINAL[M.fetched.indexOf('D')].ko} 자리에 있어요. 이 예시에서는 질문과 맞지 않는 청크 넷이 함께 들어와서, 모델이 토큰마다 매기는 강도가 여러 청크로 나뉘었어요. 토큰도 늘었어요. 가져온 양은 ${fmt(N.fetchedTokens)}토큰에서 ${fmt(M.fetchedTokens)}토큰으로, 읽는 글은 ${fmt(N.readTokens)}토큰에서 ${fmt(M.readTokens)}토큰으로 늘었고, 답까지 더한 띠의 합은 ${fmt(M.stripTotal)}토큰이에요. 읽는 시간은 ${READ_MS}밀리초 그대로이고, 전체 시간도 7단계와 같은 ${ms(M.total)}밀리초예요.`,
        `The ${lower('D')} chunk sits ${ORDINAL[M.fetched.indexOf('D')].en} in the input. In this example, four chunks that don't fit the question came in with it, so the strength the model gives each token was split across more chunks. The token count grew too: tokens fetched went from ${fmt(N.fetchedTokens)} to ${fmt(M.fetchedTokens)}, and the text to read from ${fmt(N.readTokens)} to ${fmt(M.readTokens)}. The input totals ${fmt(M.stripTotal)} tokens, reading stays at ${READ_MS} ms, and the total is ${ms(M.total)} ms, the same as in step 7.`,
      ),
    ],
    table: {
      caption: T(`모델이 받은 청크 ${FETCH_MORE}개`, `The ${FETCH_MORE} chunks in the input`),
      head: [T('자리', 'Place'), T('청크', 'Chunk'), T('필요한 청크', 'Needed'), T('출처 표시', 'Cited')],
      rows: M.fetched.map((c, i) => [
        T(String(i + 1), String(i + 1)),
        nameOf(c),
        NEEDED.includes(c) ? T('예', 'Yes') : T('—', '—'),
        M.used.includes(c) ? T('예', 'Yes') : T('—', '—'),
      ]),
    },
    callout: {
      kind: 'insight',
      text: T(
        '답은 7단계와 같지만, 이번에는 청크를 가져오고도 답에 쓰지 않았어요. 재현율을 보면 그 차이를 알 수 있어요.',
        'Same answer as in step 7, but this time the chunk was fetched and not used. Recall shows the difference.',
      ),
    },
    forBuilders: T(
      '지난 레슨에서는 후보를 많이 받아 재순위화한 뒤 몇 개만 넣었어요. 넣는 글이 길어질수록 가져온 청크를 답에 쓰지 않는 일이 더 잦아져요. 가져올 개수를 늘릴 때는 재현율과 답에 쓴 청크를 함께 재요.',
      "Fetching many, reranking, and putting in only a few is the method from the last lesson. The longer the text you put in, the more often this happens. When you raise the chunks to fetch, measure recall and chunks used together.",
    ),
    changes: [
      T(`~ 모델이 받는 글: 청크 ${FETCH_MORE}개, ${nameOf('D').ko}에 표시`, `~ Model input: ${FETCH_MORE} chunks, with a mark on the ${lower('D')}`),
      T(`+ 설명 칸의 표: 모델이 받은 청크 ${FETCH_MORE}개`, `+ A table in the side panel: the ${FETCH_MORE} chunks in the input`),
      T(`~ 지표 칩: 가져온 양 ${fmt(M.fetchedTokens)}토큰 · 재현율 ${pct(M.recall)}`, `~ Metric chips: ${fmt(M.fetchedTokens)} tokens fetched, recall ${pct(M.recall)}`),
    ],
    metrics: chips({ id: 'more', withTones: true }),
    scene: step8,
  },
  {
    short: T('틀린 곳 찾기', 'Finding the part'),
    chapter: 'insight',
    title: T('지표 두 개로 어디서 틀렸는지 찾아요', 'Two chips point to the part that broke'),
    body: [
      T(
        `7단계와 8단계의 답은 같아요. 하지만 7단계에서는 검색이 ${nameOf('D').ko}을 놓쳤고, 8단계에서는 가져온 청크를 답에 쓰지 않았어요. 재현율이 낮으면 검색을 먼저 보고, 재현율은 100%인데 답에 쓴 청크가 모자라면 쓰기를 먼저 봐요. 재현율은 필요한 청크를 표시해 둔 평가 세트의 질문으로만 잴 수 있어요.`,
        `Steps 7 and 8 end in the same answer. In step 7, search missed the ${lower('D')}. In step 8, the chunk was fetched and not used. When recall is low, check search first. When recall is 100% but chunks used falls short, check writing first. Recall can be measured only for questions in the eval set, where the needed chunks are marked.`,
      ),
      T(
        `재순위 모델을 켜고 ${F.fetched.length}개를 가져오면 필요한 청크를 모두 가져와서 답에도 모두 써요(재현율 ${pct(F.recall)}, 답에 쓴 청크 ${usedWords(F).ko}). 그림 아래 직접 해 보기의 "${SETUP_LABEL.ko}"에서 세 경우를 비교할 수 있어요. 설명 칸의 표에는 열네 번째 레슨에서 본 틀린 이유 다섯 가지마다 이 레슨의 구성 요소 가운데 어디를 먼저 볼지 적었어요.`,
        `With the reranker on and ${F.fetched.length} chunks fetched, every needed chunk is fetched and used (recall ${pct(F.recall)}, chunks used ${usedWords(F).en}). "${SETUP_LABEL.en}" in Try it below the picture compares the three cases. The table in the side panel lines up the five reasons for a wrong answer from the fourteenth lesson with the parts in this lesson.`,
      ),
    ],
    table: {
      caption: T('틀린 이유마다 먼저 볼 곳', 'Where to check first for each reason'),
      head: [T('틀린 이유', 'Why it was wrong'), T('먼저 볼 곳', 'Check first'), T('알려 주는 것', 'What tells you')],
      rows: WHY_ORDER.map((w) => [WHY_NAME[w], WHY_PART[w].part, WHY_PART[w].tells]),
    },
    callout: {
      kind: 'insight',
      text: T(
        '재현율과 답에 쓴 청크를 함께 보면 검색 때문에 틀렸는지 쓰기 때문에 틀렸는지 알 수 있어요.',
        'Recall and chunks used together tell you whether a wrong answer came from search or from writing.',
      ),
    },
    forBuilders: T(
      '요청마다 다듬은 질문, 가져온 청크 id, 출처 표시, 구성 요소별 시간을 함께 기록해 두면, 나중에 틀린 답을 다시 열어 어디서 틀렸는지 확인할 수 있어요(운영 모듈). 평가 세트도 틀린 이유별로 나눠 둬요(평가 모듈).',
      'Log the rewritten question, the fetched chunk ids, the citations and the time of each part for every request, and you can reopen a wrong answer later to see where it went wrong (the Operations module). Split the eval set by reason as well (the Evaluation module).',
    ),
    changes: [
      T(`+ 직접 해 보기: ${SETUP_LABEL.ko}(처음은 ${SETUP_NAME.full.ko})`, `+ Try it: ${SETUP_LABEL.en} (starts at ${SETUP_NAME.full.en})`),
      T('+ 설명 칸의 표: 틀린 이유마다 먼저 볼 곳', '+ A table in the side panel: where to check first for each reason'),
      T('~ 지표 칩: 고른 것을 따라요(켬 · 3개와 비교해 좋아짐 · 나빠짐)', '~ Metric chips: follow your choice (better or worse than On · 3)'),
    ],
    control: { type: 'choice', id: 'setup', label: SETUP_LABEL, options: CASE_IDS.map((c) => ({ value: c, label: SETUP_NAME[c] })), initial: 'full' },
    view: setupView,
    ...(() => {
      const v = setupView('full')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('RAG 전체 흐름', 'RAG end to end'),
    body: [
      T(
        `질문 하나가 다듬기 ${ms(F.ms.rewrite)}, 검색 ${ms(F.ms.search)}, 읽기 ${ms(F.ms.read)}, 쓰기 ${ms(F.ms.write)}밀리초를 거쳐 ${ms(F.total)}밀리초 만에 답이 됐어요. 쓰기가 가장 오래 걸렸어요.`,
        `One question went through rewriting (${ms(F.ms.rewrite)}), search (${ms(F.ms.search)}), reading (${ms(F.ms.read)}) and writing (${ms(F.ms.write)} ms) and became an answer at ${ms(F.total)} ms. Writing took the longest.`,
      ),
      T(
        `재순위 모델을 끄자 검색이 ${nameOf('D').ko}을 놓쳤고, 그 대신 ${FETCH_MORE}개를 넣자 가져오고도 답에 쓰지 않았어요. 두 답은 같았지만, 재현율과 답에 쓴 청크로 어디서 틀렸는지 구분했어요.`,
        `With the reranker off, search missed the ${lower('D')}. Fetching ${FETCH_MORE} instead brought them in, and the answer still left them out. The two answers were the same, and recall and chunks used told the broken parts apart.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `${THIS_MODULE.title.ko} 모듈은 여기까지예요. 다음 레슨은 ${NEXT_MODULE.title.ko} 모듈의 "${NEXT_READY.title.ko}"예요.`,
        `That's the end of the ${THIS_MODULE.title.en} module. The next lesson is "${NEXT_READY.title.en}" in the ${NEXT_MODULE.title.en} module.`,
      ),
    },
    forBuilders: T(
      '실제 서비스에서는 평가 세트의 재현율, 답에 쓴 청크, p95 전체 시간을 나란히 놓고 구성 요소를 골라요. 이 레슨의 수는 질문 하나의 예시예요.',
      'A real service picks its parts by putting eval-set recall and chunks used next to p95 total time. The numbers in this lesson are an example for one question.',
    ),
    changes: [
      T('- 모델이 받는 글 · 말풍선 · 타임라인', '- The model input, bubble and timeline'),
      T('+ 표: RAG 전체 흐름', '+ Table: RAG end to end'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: noChips,
    scene: {
      entities: { rewrite, search, model, panel: recap },
      links: links('query', 'direct'),
      flows: [],
    },
  },
]

export const ragEndToEnd: Lesson = {
  id: 'rag-end-to-end',
  title: T('RAG 전체 흐름', 'RAG end to end'),
  summary: T(
    '질문 다듬기, 검색, 읽기, 쓰기를 하나로 연결해서, 구성 요소마다 걸린 시간을 재고 답이 어디서 틀렸는지 찾아요.',
    'Connect rewriting, search, reading and writing in one line, then find the time each part takes and the part a wrong answer came from.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'fetched', label: T('가져온 양', 'Tokens fetched'), icon: 'file' },
    { id: 'total', label: T('전체 시간', 'Total time'), icon: 'trace' },
    { id: 'recall', label: T('재현율', 'Recall'), icon: 'pick' },
    { id: 'used', label: T('답에 쓴 청크', 'Chunks used'), icon: 'kept' },
  ],
  legend: ['prompt', 'chunk', 'token'],
  legendNames: {
    prompt: T('질문', 'Question'),
    chunk: T('청크', 'Chunk'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
  },
  goals: [
    { text: T('질문 다듬기는 대화의 마지막 말을 검색에 쓸 한 문장 질문으로 바꾸는 일이라는 것을 알아요', 'Know that query rewriting turns the last message in a chat into one standalone question to search with'), step: 2 },
    { text: T('RAG의 구성 요소는 차례로 이어지고, 요소마다 걸린 시간을 더하면 전체 시간이 된다는 것을 말할 수 있어요', 'Explain that the parts of RAG run in order and their times add up to the total'), step: 5 },
    { text: T('타임라인에서 가장 오래 걸린 구성 요소를 찾을 수 있어요', 'Find the part that takes the longest on a timeline'), step: 6 },
    { text: T('재현율과 답에 쓴 청크를 보고 검색 때문에 틀렸는지 쓰기 때문에 틀렸는지 구분할 수 있어요', 'Tell from recall and chunks used whether a wrong answer came from search or from writing'), step: 8 },
    { text: T('틀린 이유마다 어디를 먼저 볼지 고를 수 있어요', 'Pick which part to check first for each kind of wrong answer'), step: 9 },
  ],
  steps,
}

/** 테스트에서 쓰는 값 */
export const LESSON_22 = { RUN, SAVED, NEXT_READY, AT, WHY_ORDER, RERANK, timeline, windowStrip }
