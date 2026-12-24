// 19강: 문서 쪼개기(개발자 과정의 첫 레슨). 설계는 docs/lessons/19-chunking.md(이야기, 숫자, 장면, 10단계)에, 글 규칙은 docs/writing.md 7.20절과 7.21절에 있다.
// 열세 번째 레슨에서 사람이 손으로 하던 "골라 넣기"를 챗봇이 하게 만든다: 쇼핑몰 자료를 청크로 나눠 청크 저장소에 넣고, 질문마다 가까운 청크 3개를 가져온다.
// 400토큰마다 나누자 환불 절의 한 문장(세일 상품, 사은품)이 경계에서 나뉘어 답에서 사은품이 빠졌다. 끊긴 문장, 끊긴 표, 크기, 겹침, 제목, 머리글을 차례로 본다.
// 숫자는 예시다. 절, 문장 자리, 끊긴 끝, 가져온 청크, 맞힌 질문, 가져온 양은 lib/chunks.ts에서 센다
import type { BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StoreEntity, StripEntity, StripSegment, StripSpan, Text } from '../../engine/types'
import { askBurst, bubble, fmt, model as shopModel, packetsOf, T } from '../lib'
import {
  badEnds,
  CHUNK_METHODS,
  chunksOf,
  type ChunkMethod,
  EVAL_SET,
  FAQ_TOKENS,
  fetchedOf,
  fetchedTokens,
  HEADER_TOKENS,
  INSTRUCTION_TOKENS,
  OTHERS,
  OVERLAP,
  rightOf,
  scoreOf,
  SECTIONS,
  sectionOf,
  spansOf,
  storedOf,
  STORY_19,
} from '../lib/chunks'
import { MATERIALS } from '../lib/material'
import { lessonMeta, nextLessonMeta, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const N = EVAL_SET.length
const S = Object.fromEntries(CHUNK_METHODS.map((m) => [m, scoreOf(m)])) as Record<ChunkMethod, number>
/** 1단계의 고객 질문 하나에 가져온 양 */
const F = Object.fromEntries(CHUNK_METHODS.map((m) => [m, fetchedTokens({ method: m, q: 'q1' })])) as Record<ChunkMethod, number>
const COUNT = Object.fromEntries(CHUNK_METHODS.map((m) => [m, chunksOf(m).length])) as Record<ChunkMethod, number>
const BAD = Object.fromEntries(CHUNK_METHODS.map((m) => [m, badEnds(chunksOf(m)).length])) as Record<ChunkMethod, number>
const M = MATERIALS
const REFUNDS = sectionOf('refunds')
const SIZES_SEC = sectionOf('sizes')
/** 챗봇이 질문마다 가져오는 청크 수(3개) */
const FETCH = 3
/** 겹침 방법의 청크 2 끝(750)과 표 제목 행(680)의 거리. 다음 청크는 겹침 50만큼 앞(700)에서 시작해서 제목 행에 닿지 않는다 */
const HEADER_GAP = chunksOf('overlap')[1].to - SIZES_SEC.from
/** 400토큰마다 나눴을 때 사은품 문장을 가르는 경계(400) */
const STORY_CUT = badEnds(chunksOf('fixed400')).find((e) => STORY_19.span[0] < e && e < STORY_19.span[1])!
/** 200토큰마다 나눴을 때 교환 문장(열 번째 질문의 앞 문장)을 가르는 경계(600) */
const AFTER_EX = badEnds(chunksOf('fixed200')).find((e) => EVAL_SET[9].span[0] < e && e < EVAL_SET[9].span[1])!
/** 표 질문에 챗봇이 가져오는 자주 묻는 질문의 청크(400토큰마다 나누면 제목 행이 든 청크 2) */
const TABLE_FETCH = Number(fetchedOf({ method: 'fixed400', q: 'q2' }).faq[0].id.slice(1))

/** 개발자 과정에서 가리키는 레슨 */
const EVALS = lessonMeta('building-evals')!
/** 마지막 버튼의 다음 레슨(개발자 과정에서는 같은 모듈의 벡터 검색). 2, 9, 10단계에서 이 제목으로 다음 레슨을 부른다 */
const NEXT_READY = nextReadyLessonMeta({ id: 'chunking', track: 'builder' })!
/** 목록의 바로 다음 레슨(준비 여부와 상관없이). 본문에서는 이름을 쓰지 않는다 */
export const NEXT = nextLessonMeta('chunking')!

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')
const WRONG_NAME = T('빠진 답', 'Missing part')

const tokensOf = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const OF = ' / '

export const STRIP_TITLE = T(`자주 묻는 질문 · ${fmt(FAQ_TOKENS)}토큰`, `FAQ · ${fmt(FAQ_TOKENS)} tokens`)
export const SECTION_LABEL = T('절', 'Section')
export const SIZE_LABEL = T('청크 크기', 'Chunk size')
export const TABLE_MARK = T('표', 'Table')
export const chunkName = (n: number) => T(`청크 ${n}`, `Chunk ${n}`)

export const METHOD_NAME: Record<ChunkMethod, Text> = {
  fixed200: T('200토큰마다', 'Every 200 tokens'),
  fixed400: T('400토큰마다', 'Every 400 tokens'),
  fixed800: T('800토큰마다', 'Every 800 tokens'),
  overlap: T(`400씩 ${OVERLAP} 겹쳐`, `400 with ${OVERLAP} overlap`),
  headings: T('제목에서', 'At headings'),
  headers: T('제목 + 머리글', 'Headings + headers'),
}

// ── 자리 ──────────────────────────────────────────────────
// 열세 번째 레슨의 무대를 잇는다. 띠(자주 묻는 질문)는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다.
// 넓은 배치: 청크 저장소(원기둥)는 띠 끝의 오른쪽 뒤(모델보다도 뒤)에 둔다. 저장소가 띠보다 앞이면 바닥 선의 화살촉이 저장소의 뒷면에 닿아 가려졌고, 다리 선은 띠 위 괄호에 덮였다.
// 그래서 나눠 넣기 선은 띠의 끝 변에서 나가 저장소의 앞 변(보이는 면)으로 꺾여 들어간다. 문서 카드와 요약표는 왼쪽 열(그 단계에는 휴대폰과 질문이 없다), 답은 오른쪽 아래에 둔다.
// 좁은 배치: 휴대폰 없이 띠 → 저장소(왼쪽 아래) → 모델(오른쪽 아래)이 위에서 아래로 내려오고, 카드는 모두 아래 줄에 쌓인다.
// 저장소는 모델 뒤에 서므로 가져오기 선은 지붕 위로 건너간다(다리 선). 좁은 배치의 저장소는 띠 앞에 서므로 나눠 넣기 선도 다리 선

const AT: Record<string, Placement> = {
  faq: { wide: [-150, 50], tall: [-160, -10] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [200, 80] },
  store: { wide: [370, -40], tall: [-10, 170] },
  phone: { wide: [-190, 290], tall: [-10, 200] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7.6] },
  doc: { wide: [0.2, 3.6], tall: [0.12, 8.6] },
  answer: { wide: [7.6, 4.4], tall: [0.12, 8.6] },
  panel: { wide: [0.2, 2.0], tall: [0.12, 8.6] },
}

/** 띠의 바닥 길이. 좁은 배치는 220이라 200토큰 괄호(띠의 1/10)가 k .55 이상에서 12px을 넘는다 */
export const STRIP_WIDTH = { wide: 330, tall: 220 }
/** 200토큰, 겹침, 제목에서 나눈 청크는 이름이 서로 겹치므로, 괄호 이름(넓은 배치)은 청크가 이보다 많으면 붙이지 않는다 */
const MAX_LABELS = 5

// ── 지표 ──────────────────────────────────────────────────
// 청크 수(자주 묻는 질문), 가져온 양(1단계의 고객 질문 하나), 맞힌 질문(평가 세트). 끊긴 끝은 칩에 두지 않고 무대의 빨간 선과 톱니, 본문으로 보인다

type Tone = 'good' | 'bad'
const chips = (method: ChunkMethod, tones: { fetched?: Tone; right?: Tone } = {}): Metrics => ({
  chunks: { value: T(`${COUNT[method]}개`, `${COUNT[method]}`) },
  fetched: { value: tokensOf(F[method]), ...(tones.fetched ? { tone: tones.fetched } : {}) },
  right: { value: `${S[method]}${OF}${N}`, ...(tones.right ? { tone: tones.right } : {}) },
})
const noChips: Metrics = { chunks: null, fetched: null, right: null }

// ── 요소 ──────────────────────────────────────────────────

/**
 * 고객의 휴대폰은 넓은 배치에만 둔다(15강의 도구 장면과 같다). 좁은 배치에서 띠, 저장소, 모델 아래에 휴대폰까지 두면 294 무대에서 그림이 맞춤 0.5를 넘는다.
 * 좁은 배치에서 질문 묶음과 답 묶음은 그려지지 않고(그 뒤 흐름은 기다리지 않는다), 질문과 답은 아래 말풍선으로 보인다
 */
const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone, only: 'wide' }
const model = { ...shopModel, at: AT.model }
const store: StoreEntity = { kind: 'store', label: T('청크 저장소', 'Chunk store'), role: 'data', at: AT.store }

/** 고객의 질문. 좁은 배치에서도 한 줄에 들어간다 */
const ask: BubbleEntity = bubble({ from: 'user', name: CUSTOMER, text: STORY_19.ask, maxWidth: { wide: 230, tall: 330 }, at: AT.ask })

/** 문서 카드: 청크 하나의 글(3, 4, 8단계) */
const docCard = ({ name, text, bad = false, mono = false }: { name: Text; text: Text; bad?: boolean; mono?: boolean }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  maxWidth: { wide: 270, tall: 330 },
  maxLines: { wide: 4, tall: 3 },
  at: AT.doc,
  ...(bad ? { tone: 'bad' as const } : {}),
  ...(mono ? { mono: true as const } : {}),
})

const CUT_END = T(`… 환불은 반품이 도착한 뒤에 처리해요. ${STORY_19.frontHalf.ko}`, `… Refunds go through once the return arrives. ${STORY_19.frontHalf.en}`)
/** 청크 2의 끝: 제목 행과 미국 8 행까지. 미국 9 행(270 · 9 · 42)은 청크 3에 있다. 읽기 쉽도록 행마다 줄을 바꾼다 */
const TABLE_END = T('한국 · 미국 · 유럽 …\n250 · 7 · 40\n260 · 8 · 41', 'Korea · US · EU …\n250 · 7 · 40\n260 · 8 · 41')
const HOURS = T('평일 오전 10시부터 오후 6시까지 전화를 받아요.', 'We take calls on weekdays from 10 a.m. to 6 p.m.')
/** 설명 칸의 코드 조각이 좁은 글 칸에서 잘리지 않도록 두 줄로 나눈다 */
const HOURS_LINES = T('평일 오전 10시부터 오후 6시까지\n전화를 받아요. …', 'We take calls on weekdays\nfrom 10 a.m. to 6 p.m. …')
const HEADER_LINES = T('출처: 자주 묻는 질문 · 수정일: 2026년 3월', 'Source: FAQ · Updated: March 2026')

const cutCard = docCard({ name: T('청크 1 · 끝', 'Chunk 1 · end'), text: CUT_END, bad: true })
const tableCard = docCard({ name: T(`청크 ${TABLE_FETCH} · 끝`, `Chunk ${TABLE_FETCH} · end`), text: TABLE_END, bad: true, mono: true })
const headerCard = docCard({ name: T(`자주 묻는 질문 › ${sectionOf('center').name.ko}`, `FAQ › ${sectionOf('center').name.en}`), text: T(`${HEADER_LINES.ko} ${HOURS.ko}`, `${HEADER_LINES.en} ${HOURS.en}`) })

// ── 띠 ────────────────────────────────────────────────────
// 자주 묻는 질문 2,000토큰을 절 여덟으로 나눈다. 이웃한 절은 면을 번갈아 옅게 칠하고(범례는 "절" 한 줄), 괄호(N1)가 청크다

const faq = ({ method, tones = true, mark = false }: { method?: ChunkMethod; tones?: boolean; mark?: boolean }): StripEntity => {
  const spans: StripSpan[] | undefined = method
    ? spansOf(method, chunksOf(method).length <= MAX_LABELS ? { labels: chunkName } : {}).map(({ tone, ...rest }) => (tones && tone ? { ...rest, tone } : rest))
    : undefined
  return {
    kind: 'strip',
    tagged: true,
    title: STRIP_TITLE,
    segments: SECTIONS.map(
      (s, i): StripSegment => ({
        id: s.id,
        label: SECTION_LABEL,
        size: s.tokens,
        role: 'data',
        alternate: true,
        ...(i % 2 ? { tone: 'light' as const } : {}),
        ...(mark && s.table ? { mark: TABLE_MARK, markRow: { wide: 1 as const, tall: 0 as const } } : {}),
      }),
    ),
    ...(spans ? { spans } : {}),
    width: STRIP_WIDTH,
    at: AT.faq,
    legendAt: AT.legend,
  }
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 고객의 질문은 가져온 청크와 함께 모델에 들어간다(챗봇이 이 질문으로 저장소에서 가까운 청크를 고른다는 것은 본문에서 말한다) */
const askLink: Link = {
  from: 'phone',
  to: 'model',
  fromAnchor: { side: 'right', at: 0.65 },
  toAnchor: { side: 'bottom', at: 0.5 },
  via: { wide: [[330, 355]] },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}
/** 문서를 청크로 나눠 저장소에 넣는다 */
const splitLink: Link = { from: 'faq', to: 'store', fromAnchor: { wide: { side: 'right', at: 0.5 }, tall: { roof: 0.03, across: 1 } }, toAnchor: { wide: { side: 'bottom', at: 0.5 }, tall: { roof: 0.2 } }, via: { wide: [[370, 75]] }, over: { wide: false, tall: 18 }, label: T('나눠 넣기', 'split and store'), shortLabel: T('나누기', 'split') }
/** 챗봇이 저장소에서 가져온 청크 3개를 질문과 함께 모델에 넣는다 */
const fetchLink: Link = {
  from: 'store',
  to: 'model',
  fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.8 } },
  toAnchor: { roof: 0.7 },
  over: { wide: 40, tall: 18 },
  label: T('챗봇이 가져온 청크', 'chunks the chatbot fetched'), shortLabel: T('가져온 청크', 'fetched') }
/** 모델이 쓴 답 */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { side: 'bottom', at: 0.15 },
  toAnchor: { side: 'right', at: 0.25 },
  via: { wide: [[291, 315]] },
}

const splitBurst = (count: number, id = 'split'): Flow => ({ id, route: ['split'], kind: 'chunk', mode: 'burst', count, gap: 40 })

/** 답의 토큰 수(예시). 쓰기 묶음의 패킷 수가 된다 */
const ANSWER_TOKENS = { wrong: 25, right: 40 }

type Chatbot = { flows: Flow[]; live: NonNullable<BubbleEntity['live']> }
/** 질문 → 챗봇이 청크 3개를 가져와 모델에 → 모델이 쓴 답이 휴대폰으로 간다. 말풍선의 글은 쓰기 흐름이 도착하는 만큼 늘어난다 */
const chatbot = ({ right, key = '' }: { right: boolean; key?: string }): Chatbot => {
  const count = packetsOf(right ? ANSWER_TOKENS.right : ANSWER_TOKENS.wrong)
  const ask0: Flow = { ...askBurst(4), id: `ask${key}` }
  const fetch: Flow = { id: `fetch${key}`, route: ['fetch'], kind: 'chunk', mode: 'burst', count: FETCH, gap: 40, after: ask0.id }
  const write: Flow = { id: `write${key}`, route: ['write'], kind: 'token', mode: 'burst', count, gap: 34, after: fetch.id }
  return { flows: [ask0, fetch, write], live: { flow: write.id, from: 0, over: count } }
}

const reply = ({ right, live }: { right: boolean; live: Chatbot['live'] }): BubbleEntity => ({
  ...bubble({
    from: 'ai',
    name: right ? CHATBOT : T(`${CHATBOT.ko} · ${WRONG_NAME.ko}`, `${CHATBOT.en} · ${WRONG_NAME.en}`),
    text: right ? STORY_19.right : STORY_19.wrong,
    maxWidth: { wide: 270, tall: 330 },
    at: AT.answer,
    live,
  }),
  ...(right ? {} : { tone: 'bad' as const }),
})

/** 질문부터 답까지의 장면(1, 5, 9단계) */
const askScene = ({ method, key = '' }: { method: ChunkMethod; key?: string }): Scene => {
  const right = rightOf({ method, q: 'q1' })
  const bot = chatbot({ right, key })
  return {
    entities: { phone, ask, faq: faq({ method: method === 'fixed400' && key === '' ? undefined : method }), store, model, answer: reply({ right, live: bot.live }) },
    links: { ask: askLink, split: splitLink, fetch: fetchLink, write: writeLink },
    flows: bot.flows,
  }
}

// ── 5단계: 청크 크기 ──────────────────────────────────────

const SIZES = ['fixed200', 'fixed400', 'fixed800'] as const
type SizeMethod = (typeof SIZES)[number]
const SIZE_VALUE: Record<SizeMethod, string> = { fixed200: '200', fixed400: '400', fixed800: '800' }
const isSize = (v: ControlValue): v is string => typeof v === 'string' && SIZES.some((m) => SIZE_VALUE[m] === v)

export const sizeView = (value: ControlValue) => {
  const method: SizeMethod = isSize(value) ? SIZES.find((m) => SIZE_VALUE[m] === value)! : 'fixed400'
  const scene = askScene({ method, key: `-${SIZE_VALUE[method]}` })
  // 좋아짐/나빠짐은 처음 값(400)과 비교한다
  const tones: { fetched?: Tone; right?: Tone } =
    method === 'fixed200' ? { fetched: 'good', right: 'bad' } : method === 'fixed800' ? { fetched: 'bad', right: 'good' } : {}
  const right = rightOf({ method, q: 'q1' })
  const announce = T(
    `청크 크기 ${SIZE_VALUE[method]}. 청크 ${COUNT[method]}개 가운데 ${BAD[method]}개의 끝이 문장이나 표 중간, 가져온 양 ${fmt(F[method])}토큰, 맞힌 질문 ${S[method]}${OF}${N}. 고객 질문의 답은 ${right ? '사은품까지 들어 있어요' : '사은품이 빠졌어요'}.`,
    `Chunk size ${SIZE_VALUE[method]}. ${BAD[method]} of ${COUNT[method]} chunks end mid-sentence or mid-table, ${fmt(F[method])} tokens fetched, ${S[method]}${OF}${N} questions right. The answer to the story question ${right ? 'includes the free gift' : 'leaves out the free gift'}.`,
  )
  return { scene, metrics: chips(method, tones), announce }
}

// ── 10단계 요약표 ─────────────────────────────────────────

const recap: PanelEntity = {
  kind: 'panel',
  title: T('문서 쪼개기', 'Splitting documents'),
  lines: [
    { label: T('같은 길이로', 'Same length'), value: T('간단하지만 문장과 표가 끊겨요', 'Breaks sentences and tables'), word: true },
    { label: T('크기', 'Size'), value: T('작으면 끊기고, 크면 많이 가져와요', 'Small breaks more; big fetches more'), word: true },
    { label: T('겹침', 'Overlap'), value: T('끊긴 문장을 다음 청크가 받아요', 'Carries a broken sentence over'), word: true },
    { label: T('제목에서', 'At headings'), value: T('글쓴이가 나눈 자리를 따라요', "Follows the writer's sections"), word: true },
    { label: T('머리글', 'Headers'), value: T('출처와 수정일로 새것을 가려요', 'Source and date pick the newer'), word: true },
  ],
  width: { wide: 330, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 단계 ──────────────────────────────────────────────────

const FIRST = askScene({ method: 'fixed400' })
const LAST = askScene({ method: 'headers', key: '-final' })
const restLinks = { split: splitLink, fetch: fetchLink }
const OVERLAP_FETCH = fetchedOf({ method: 'overlap', q: 'q1' }).faq.map((c) => Number(c.id.slice(1)))
const HEAD = fetchedOf({ method: 'headings', q: 'q1' }).others.map((o) => OTHERS[o])
const PRODUCTS = M.products
const NOTICES = M.notices
const NOTES = M.notes
const TABLE_COPY = { header: T('한국, 미국, 유럽', 'Korea · US · EU') }

const steps: Step[] = [
  {
    short: T('빠진 답', 'Missing part'),
    chapter: 'problem',
    title: T('가져온 글로 답했더니 사은품이 빠졌어요', 'The answer from the fetched text left out the free gift'),
    body: [
      T(
        `열세 번째 레슨에서는 질문에 맞는 자료를 사람이 골라 넣었어요. 이제 그 일을 챗봇이 하게 만들어요. 쇼핑몰의 문서를 미리 나눠 저장소에 넣어 둬요. 이렇게 문서를 나눈 조각을 청크라고 불러요. 질문이 오면 챗봇이 질문과 가장 가까운 청크 ${FETCH}개를 가져와 질문과 함께 모델에 넣어요. 필요한 글을 찾아 붙여 답하게 하는 이 방식을 검색 증강 생성(RAG)이라고 해요.`,
        `In the thirteenth lesson, a person picked the material that fit each question. Now the chatbot does that job. The shop's documents are split ahead of time and stored, and each block of text a document is split into is called a chunk. When a question comes in, the chatbot fetches the ${FETCH} chunks closest to it and sends them to the model along with the question. Answering by finding the needed text and attaching it like this is called retrieval-augmented generation (RAG).`,
      ),
      T(
        `한 고객이 <b>${q(STORY_19.ask).ko}</b>라고 물었어요. 자주 묻는 질문에는 이렇게 적혀 있어요. <b>"${STORY_19.frontHalf.ko} ${STORY_19.backHalf.ko}"</b> 챗봇의 답에는 사은품이 빠졌어요. 이 답만 보면 고객은 운동화만 보낼 수 있어요.`,
        `A customer asked, <b>${q(STORY_19.ask).en}</b> The FAQ says <b>"${STORY_19.frontHalf.en} ${STORY_19.backHalf.en}"</b> The chatbot's answer left out the free gift. Going by that answer, the customer might send back only the sneakers.`,
      ),
      T(
        `네 번째 레슨에서 본 테스트 질문 판을 평가 세트라고 불러요. 쇼핑몰 문서에서 답이 나와야 하는 질문 ${N}개를 모아 두고, 나누는 법을 바꿀 때마다 다시 물어요. 지금 나누는 법으로는 ${N}개 가운데 ${S.fixed400}개를 맞혀요. 이 레슨의 수는 모두 설명을 위한 예시예요.`,
        `The board of test questions from the fourth lesson is an eval set. It collects ${N} questions whose answers should come from the shop's documents, and you ask them again every time you change how the documents are split. With the current split, ${S.fixed400} of the ${N} come back right. All the numbers in this lesson are examples.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(`모델이 받은 글은 챗봇이 가져온 청크 ${FETCH}개와 질문이 전부예요.`, `All the model received was the ${FETCH} chunks the chatbot fetched, plus the question.`),
    },
    forBuilders: T(
      'RAG는 나누기 → 가져오기 → 넣어 쓰기의 세 단계예요. 이 레슨은 첫 단계를 다뤄요. 평가 세트에는 나누는 법과 상관없는 질문도 섞어 두어야 점수가 한쪽으로 기울지 않아요.',
      'RAG has three stages: split, fetch, then write. This lesson covers the first. Mix questions that have nothing to do with splitting into the eval set too, so the score doesn\'t lean one way.',
    ),
    changes: [
      T("+ 고객의 휴대폰 · 청크 저장소 · 모델", "+ The customer's phone · chunk store · model"),
      T(`+ 띠: 자주 묻는 질문 ${fmt(FAQ_TOKENS)}토큰, 절 여덟(면을 번갈아 옅게)`, `+ The strip: the FAQ, ${fmt(FAQ_TOKENS)} tokens, in eight sections (alternating solid and pale)`),
      T('+ 말풍선: 고객의 질문, 챗봇의 답(빨간 테두리, 사은품이 빠짐)', "+ Bubbles: the customer's question, and the chatbot's answer (red outline, no free gift)"),
      T('+ 휴대폰 → 모델: 질문, 띠 → 저장소: 나눠 넣기, 저장소 → 모델: 챗봇이 가져온 청크, 모델 → 휴대폰: 답 토큰', '+ Phone → model: question, strip → store: split and store, store → model: chunks the chatbot fetched, model → phone: answer tokens'),
    ],
    metrics: chips('fixed400'),
    scene: FIRST,
  },
  {
    short: T('청크', 'Chunks'),
    chapter: 'setup',
    title: T('문서를 400토큰마다 나눠 저장소에 넣어요', 'Split the documents every 400 tokens and store them'),
    body: [
      T(
        `자주 묻는 질문 ${fmt(FAQ_TOKENS)}토큰을 400토큰마다 나누면 청크 ${COUNT.fixed400}개가 생겨요. 그림의 띠가 자주 묻는 질문이고, 띠 위의 괄호 하나가 청크 하나예요. 띠에서 진한 색과 옅은 색이 번갈아 나오는 구간 하나하나는 문서의 절이에요.`,
        `Splitting the ${fmt(FAQ_TOKENS)}-token FAQ every 400 tokens makes ${COUNT.fixed400} chunks. The strip in the picture is the FAQ, and each bracket above it is one chunk. The stretches that alternate between solid and pale are the document's sections.`,
      ),
      T(
        `${NOTES.long.ko}(${fmt(NOTES.tokens)}토큰), ${PRODUCTS.long.ko}(${fmt(PRODUCTS.tokens)}토큰), ${NOTICES.long.ko}(${fmt(NOTICES.tokens)}토큰)도 같은 방법으로 나눠 같은 저장소에 넣어요. 상품 설명과 지난 공지는 질문마다 통째로 넣기에는 너무 길어서 나눠야 해요. 그림은 그 가운데 자주 묻는 질문을 예로 보여 줘요.`,
        `The ${NOTES.long.en} (${fmt(NOTES.tokens)} tokens), ${PRODUCTS.long.en} (${fmt(PRODUCTS.tokens)} tokens) and ${NOTICES.long.en} (${fmt(NOTICES.tokens)} tokens) are split the same way and go into the same store. The product descriptions and past notices are too long to put in whole for every question, so they have to be split. The picture shows the FAQ as the example.`,
      ),
      T(
        `질문이 오면 챗봇은 저장소 전체에서 질문과 가장 가까운 청크 ${FETCH}개를 꺼내요. 자주 묻는 질문 하나만 통째로 넣어도 ${fmt(FAQ_TOKENS)}토큰이고, 청크 ${FETCH}개는 ${fmt(F.fixed400)}토큰이에요. 챗봇이 청크가 얼마나 가까운지를 어떻게 재는지는 개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요.`,
        `When a question comes in, the chatbot takes the ${FETCH} chunks closest to it from the whole store. Putting the FAQ in whole, by itself, would be ${fmt(FAQ_TOKENS)} tokens, while ${FETCH} chunks come to ${fmt(F.fixed400)} tokens. How the chatbot measures closeness is covered in the next lesson on the Builders path, "${NEXT_READY.title.en}."`,
      ),
    ],
    callout: { kind: 'tip', text: T('청크는 저장소에 한 번 넣어 두고, 질문마다 몇 개만 꺼내 써요.', 'Chunks go into the store once, and each question uses only a few of them.') },
    forBuilders: T(
      '작은 문서는 나누지 않고 통째로 넣는 편이 나을 수 있어요. 나눴을 때와 통째로 넣었을 때를 평가 세트로 재 보고 골라요. 길이는 글자 수 대신 토큰 수로 재요.',
      'A small document may do better put in whole, without splitting. Measure both ways on the eval set and pick. Count length in tokens, not characters.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '- The phone and bubbles, and the phone → model and model → phone lines'),
      T(`+ 띠 위의 괄호: 청크 ${COUNT.fixed400}개(400토큰마다)`, `+ Brackets above the strip: ${COUNT.fixed400} chunks (every 400 tokens)`),
      T('+ 띠 → 저장소: 청크 묶음', '+ Strip → store: a bundle of chunks'),
    ],
    metrics: chips('fixed400'),
    scene: {
      entities: { faq: faq({ method: 'fixed400', tones: false }), store, model },
      links: restLinks,
      flows: [splitBurst(COUNT.fixed400)],
    },
  },
  {
    short: T('끊긴 문장', 'Broken sentence'),
    chapter: 'insight',
    title: T(`${STORY_CUT}토큰째가 문장 중간에 걸렸어요`, `Token ${STORY_CUT} lands in the middle of a sentence`),
    body: [
      T(
        `청크 1의 끝은 ${STORY_CUT}토큰째예요. 사은품 문장은 ${STORY_19.span[0]}토큰째에서 시작해 ${STORY_19.span[1]}토큰째에서 끝나서, 앞 절반은 청크 1에, 뒤 절반은 청크 2에 들어갔어요. 그림의 문서 카드는 청크 1의 끝부분이에요.`,
        `Chunk 1 ends at token ${STORY_CUT}. The free-gift sentence starts at token ${STORY_19.span[0]} and ends at token ${STORY_19.span[1]}, so its first half went into chunk 1 and its second half into chunk 2. The document card shows the end of chunk 1.`,
      ),
      T(
        '챗봇이 자주 묻는 질문에서 가져온 청크는 청크 1이었어요. 질문에 든 단어 "세일", "환불" 두 개는 앞 절반에 있고, 사은품을 말하는 뒤 절반에는 질문과 겹치는 단어가 없어요. 그래서 뒤 절반이 든 청크는 가장 가까운 3개에 들지 못했어요. 앞 절반만 받은 모델은 사은품 없이 답을 썼어요.',
        'The FAQ chunk the chatbot fetched was chunk 1. The question\'s "sale" and "refund" are in the first half, and the second half, about the free gift, shares no words with the question. So chunk 2 didn\'t make the 3 closest. Given only the first half, the model wrote its answer without the free gift.',
      ),
      T(
        `청크 ${COUNT.fixed400}개 가운데 ${BAD.fixed400}개의 끝이 문장이나 표 중간에 걸려요. 띠 위의 빨간 선과 톱니가 그 자리예요.`,
        `${BAD.fixed400} of the ${COUNT.fixed400} chunks end in the middle of a sentence or a table. The red ticks and zigzags on the strip mark those spots.`,
      ),
    ],
    callout: { kind: 'warn', text: T('토큰 수로만 나누면 문장 중간에서도 청크가 끊겨요.', 'Splitting by token count alone puts boundaries anywhere, sentences included.') },
    forBuilders: T(
      '끊긴 청크만 받은 모델은 받은 글 안에서는 맞는 답을 써요. 지어낸 답과 원인이 달라 프롬프트를 고쳐서는 잡히지 않아요. 답마다 가져온 청크를 기록해 두면 어디서 끊겼는지 바로 보여요.',
      'A model given only a broken chunk writes an answer that is right for the text it got. The cause differs from a made-up answer, so prompt changes won\'t fix it. Log the chunks fetched for each answer, and the break shows up right away.',
    ),
    changes: [
      T('+ 문서 카드: 청크 1의 끝(빨간 테두리)', '+ Document card: the end of chunk 1 (red outline)'),
      T(`~ 괄호: 문장이나 표 중간에서 끝나는 ${BAD.fixed400}곳에 빨간 선 · 톱니`, `~ Brackets: red ticks and zigzags at the ${BAD.fixed400} ends that fall mid-sentence or mid-table`),
    ],
    metrics: chips('fixed400'),
    scene: { entities: { faq: faq({ method: 'fixed400' }), store, model, doc: cutCard }, links: restLinks, flows: [] },
  },
  {
    short: T('끊긴 표', 'Broken table'),
    chapter: 'problem',
    title: T('표가 제목 행과 떨어졌어요', 'The table got split from its header row'),
    body: [
      T(
        `사이즈 표는 ${fmt(SIZES_SEC.from)}토큰째부터 ${fmt(SIZES_SEC.to)}토큰째까지예요. 800토큰째의 경계에서 표가 나뉘어, ${TABLE_COPY.header.ko}이라고 적힌 제목 행은 청크 2에, 미국 사이즈 9 행은 청크 3에 들어갔어요.`,
        `The size chart runs from token ${fmt(SIZES_SEC.from)} to token ${fmt(SIZES_SEC.to)}. The boundary at token 800 splits it: the header row, "${TABLE_COPY.header.en}," went into chunk 2, and the row with US 9 went into chunk 3.`,
      ),
      T(
        `${q(EVAL_SET[1].ask).ko}라고 물으면 챗봇은 청크 ${TABLE_FETCH}만 가져와요. 청크 ${TABLE_FETCH}의 절 제목과 제목 행에 질문과 겹치는 단어(사이즈, 미국)가 있어서예요. 청크 ${TABLE_FETCH}의 표는 미국 사이즈 8 행에서 끝나고, 미국 사이즈 9 행은 다음 청크에 있어요. 그 행을 받지 못한 모델은 짐작으로 답해요.`,
        `Ask ${q(EVAL_SET[1].ask).en} and the chatbot fetches only chunk ${TABLE_FETCH}, because the question's "size" and "US" appear in its section heading and header row. The table in chunk ${TABLE_FETCH} stops at the US 8 row, and the US 9 row is in the next chunk. Without that row, the model's answer becomes a guess.`,
      ),
    ],
    callout: { kind: 'warn', text: T('표는 제목 행과 같은 청크에 있어야 읽을 수 있어요.', 'A table can only be read when its header row is in the same chunk.') },
    forBuilders: T(
      '표, 목록, 코드 블록은 중간에서 나누지 않고 통째로 한 단위로 다뤄요. 표가 한 청크보다 길면 청크마다 제목 행을 다시 붙여요.',
      'Treat tables, lists and code blocks as units that aren\'t split. If a table is longer than one chunk, repeat the header row in every chunk.',
    ),
    changes: [
      T(`~ 문서 카드: 청크 ${TABLE_FETCH}의 끝(고정폭 글, 미국 사이즈 9 행 없음)`, `~ Document card: the end of chunk ${TABLE_FETCH} (fixed-width text, no US 9 row)`),
      T(`+ 띠: 사이즈 표 절에 "${TABLE_MARK.ko}" 라벨`, `+ The strip: the label "${TABLE_MARK.en}" on the size chart section`),
    ],
    metrics: chips('fixed400'),
    scene: { entities: { faq: faq({ method: 'fixed400', mark: true }), store, model, doc: tableCard }, links: restLinks, flows: [] },
  },
  {
    short: T('청크 크기', 'Chunk size'),
    chapter: 'tradeoff',
    title: T('청크 크기를 바꿔 봐요', 'Try a different chunk size'),
    body: [
      T(
        `그림 아래 직접 해 보기의 "${SIZE_LABEL.ko}"에서 200, 400, 800 가운데 하나를 고를 수 있어요. 저장소의 다른 자료도 같은 크기로 나뉘어요.`,
        `In Try it, under the picture, you can set "${SIZE_LABEL.en}" to 200, 400 or 800. The other material in the store is split to the same size.`,
      ),
      T(
        `200이면 청크 ${COUNT.fixed200}개 가운데 ${BAD.fixed200}개의 끝이 문장이나 표 중간에 걸리고, 맞힌 질문은 ${S.fixed200}개예요. ${AFTER_EX}토큰째의 경계가 "교환은 한 주문에 한 번까지 돼요" 문장을 나눠서, 다음 청크는 그 문장의 뒤 절반으로 시작해요. 그 청크의 다음 문장 "그렇게 바꿔 받은 상품은 다시 반품할 수 없어요"에서, "그렇게" 하고 가리킨 말은 앞 청크에 남아요.`,
        `At 200, ${BAD.fixed200} of the ${COUNT.fixed200} chunks end mid-sentence or mid-table, and ${S.fixed200} questions come back right. The boundary at token ${AFTER_EX} splits "You can exchange an item only once per order," so the next chunk starts with the second half of that sentence. In the chunk's next sentence, "Items exchanged that way can't be returned again," the words "that way" point back to something left in the chunk before.`,
      ),
      T(
        `800이면 사은품 문장이 청크 1 안에 통째로 들어가서 고객의 질문에 맞게 답해요. 맞힌 질문은 400일 때보다 하나 많은 ${S.fixed800}개예요. 대신 답 하나에 가져오는 양이 ${fmt(F.fixed800)}토큰으로 늘어요. 400일 때의 두 배이고, 자주 묻는 질문 하나(${fmt(FAQ_TOKENS)}토큰)를 통째로 넣을 때보다도 많아요.`,
        `At 800, the free-gift sentence fits whole inside chunk 1, so the story question comes back right. That makes ${S.fixed800} right, one more than at 400. In exchange, each answer fetches ${fmt(F.fixed800)} tokens, twice as much as at 400 and more than putting in the whole ${fmt(FAQ_TOKENS)}-token FAQ.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('작은 청크는 끊기는 곳이 많고, 큰 청크는 답마다 넣는 토큰이 많아요.', 'Small chunks break in more places, and big chunks put more tokens into every answer.'),
    },
    forBuilders: T(
      '청크 크기는 흔히 수백 토큰에서 시작해 평가 세트로 재 보며 골라요. 이 예시에서는 800일 때 하나 더 맞혔지만, 문서와 질문이 바뀌면 결과도 바뀌어요. 청크가 크면 모델이 받는 글이 길어져서 열세 번째 레슨에서 본 문제(가운데에 묻힌 내용)가 다시 생길 수 있어요.',
      'A common start is a few hundred tokens, then tune with the eval set. In this example 800 got one more right, but a different document or set of questions can turn out differently. Big chunks also lengthen the model input, which can bring back the "lost in the middle" problem from the thirteenth lesson.',
    ),
    changes: [
      T('- 문서 카드', '- The document card'),
      T('+ 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '+ The phone and bubbles, and the phone → model and model → phone lines'),
      T(`+ 직접 해 보기: ${SIZE_LABEL.ko}(처음은 400)`, `+ Try it: ${SIZE_LABEL.en} (starts at 400)`),
      T('~ 괄호 · 말풍선 · 지표 칩: 고른 크기를 따라요(400일 때와 비교해 좋아짐 · 나빠짐)', '~ Brackets, bubble and metric chips: follow the size you pick (better or worse compared with 400)'),
    ],
    control: { type: 'choice', id: 'size', label: SIZE_LABEL, options: SIZES.map((m) => ({ value: SIZE_VALUE[m], label: T(SIZE_VALUE[m], SIZE_VALUE[m]) })), initial: '400' },
    view: sizeView,
    ...(() => {
      const v = sizeView('400')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('겹침', 'Overlap'),
    chapter: 'technique',
    title: T('앞 청크의 끝을 다음 청크에 겹쳐요', 'Overlap each chunk with the end of the one before'),
    body: [
      T(
        `청크 크기는 400 그대로 두고, 다음 청크를 ${OVERLAP}토큰 앞에서 시작해요. 앞 청크의 끝 ${OVERLAP}토큰이 다음 청크의 처음에 한 번 더 들어가요. 청크는 ${COUNT.overlap}개가 돼요. 띠 위의 괄호를 두 줄로 번갈아 그려서 겹친 부분이 보여요.`,
        `Keep the chunk size at 400, and start each chunk ${OVERLAP} tokens early. The last ${OVERLAP} tokens of one chunk appear again at the start of the next. That makes ${COUNT.overlap} chunks. The brackets above the strip alternate between two rows to show the overlap.`,
      ),
      T(
        `청크의 끝은 여전히 ${COUNT.overlap}개 가운데 ${BAD.overlap}개가 문장이나 표 중간에 걸려요. 그래도 사은품 문장은 청크 2 안에 통째로 있고, 챗봇은 두 청크(${OVERLAP_FETCH.join(', ')})를 함께 가져와요. 맞힌 질문은 ${S.overlap}개예요.`,
        `${BAD.overlap} of the ${COUNT.overlap} chunks still end mid-sentence or mid-table. Even so, the free-gift sentence sits whole inside chunk 2, and the chatbot fetches chunks ${OVERLAP_FETCH.join(' and ')} together. That makes ${S.overlap} right.`,
      ),
      T(
        `사이즈 표는 그대로 끊겨요. 제목 행이 청크 2의 끝보다 ${HEADER_GAP}토큰 앞에 있어서 ${OVERLAP}토큰을 겹쳐서는 닿지 않아요. 자주 묻는 질문을 저장하는 양은 ${fmt(storedOf('fixed400'))}토큰에서 ${fmt(storedOf('overlap'))}토큰으로 늘어요.`,
        `The size chart is still split. Its header row sits ${HEADER_GAP} tokens before the end of chunk 2, out of reach of a ${OVERLAP}-token overlap. The FAQ now takes ${fmt(storedOf('overlap'))} tokens to store instead of ${fmt(storedOf('fixed400'))}.`,
      ),
    ],
    callout: { kind: 'tip', text: T('겹침은 문장 하나보다 조금 길게 잡아요.', 'Make the overlap a little longer than one sentence.') },
    forBuilders: T(
      `겹침은 흔히 청크 크기의 10~20%로 잡아요. 겹침보다 긴 문단이나 표는 겹쳐도 끊기고, 겹친 두 청크를 함께 가져오면 같은 글이 두 번 들어가요. 가까운 청크의 앞뒤 청크를 함께 가져오는 방법도 있어요. 끊긴 문장이 이어지는 대신 가져오는 양이 늘어요.`,
      'Overlap is often 10 to 20% of the chunk size. Paragraphs and tables longer than the overlap still break, and fetching two overlapping chunks puts the same text in twice. Another option is to fetch the chunks just before and after each close chunk. Broken sentences join back up, and the amount fetched grows.',
    ),
    changes: [
      T('- 직접 해 보기 · 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '- The control, the phone and bubbles, and the phone → model and model → phone lines'),
      T(`~ 괄호: ${COUNT.overlap}개, 이름 없이 두 줄로 번갈아(좁은 화면은 한 줄에 겹친 부분을 청크 색으로)`, `~ Brackets: ${COUNT.overlap}, unnamed, alternating between two rows (on narrow screens, one row with the overlap in the chunk color)`),
      T(`~ 지표 칩: 청크 수 ${COUNT.overlap}개 · 맞힌 질문 ${S.overlap}${OF}${N}(좋아짐)`, `~ Metric chips: ${COUNT.overlap} chunks · ${S.overlap}${OF}${N} right (better)`),
    ],
    metrics: chips('overlap', { right: 'good' }),
    scene: { entities: { faq: faq({ method: 'overlap' }), store, model }, links: restLinks, flows: [splitBurst(COUNT.overlap, 'split-overlap')] },
  },
  {
    short: T('제목에서', 'Headings'),
    chapter: 'technique',
    title: T('문서의 제목에서 나눠요', "Split at the document's headings"),
    body: [
      T(
        `자주 묻는 질문에는 절마다 제목이 있어요. 길이를 세어 나누는 대신 제목에서 나누고, 한 절이 400토큰을 넘으면 그 절을 문장 끝에서 다시 나눠요. 이 문서에서 가장 긴 절은 400토큰인 사이즈 표라서, 절마다 청크 하나씩 모두 ${COUNT.headings}개가 돼요.`,
        `The FAQ has a heading for every section. Instead of counting length, split at the headings, and if a section runs past 400 tokens, split it again at the end of a sentence. Here the longest section is the 400-token size chart, so each section becomes one chunk, ${COUNT.headings} in all.`,
      ),
      T(
        `청크의 끝이 모두 절의 경계라서 문장이나 표 중간에 걸린 끝이 없어요. 표도 제목 행과 함께 한 청크에 남아요. 맞힌 질문은 ${S.headings}개예요.`,
        `Every end falls on a section boundary, so none lands mid-sentence or mid-table. The table stays in one chunk with its header row. That makes ${S.headings} right.`,
      ),
      T(
        `1단계의 질문에는 환불 절 ${REFUNDS.tokens}토큰, 쇼핑몰 안내의 환불 청크 ${HEAD[0].tokens}토큰, 운동화 상품 설명 ${HEAD[1].tokens}토큰이 와요. 가져온 양은 ${fmt(F.headings)}토큰이에요.`,
        `For the story question, the chatbot fetches the ${REFUNDS.tokens}-token refunds section, the ${HEAD[0].tokens}-token refunds chunk from the shop notes and the ${HEAD[1].tokens}-token sneaker description. That's ${fmt(F.headings)} tokens fetched.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('토큰 수로 나누면 경계가 아무 데나 생기고, 제목에서 나누면 글쓴이가 나눈 자리에 경계가 생겨요.', 'Boundaries set by token count land anywhere; boundaries set at headings land where the writer divided the text.'),
    },
    forBuilders: T(
      '제목에서 먼저 나누고, 너무 긴 절은 문단에서, 그래도 길면 문장에서 나눠요. 큰 단위부터 작은 단위로 내려가는 방식이에요. 문서 형식(마크다운, HTML, PDF)마다 제목을 찾는 법이 달라요.',
      'Split at headings first, then split overlong sections at paragraphs, and anything still too long at sentences, working from large units down to small ones. How you find headings depends on the format (Markdown, HTML, PDF).',
    ),
    changes: [
      T(`~ 괄호: 절마다 하나, ${COUNT.headings}개(빨간 선 없음)`, `~ Brackets: one per section, ${COUNT.headings} in all (no red ticks)`),
      T(`~ 지표 칩: 청크 수 ${COUNT.headings}개 · 가져온 양 ${fmt(F.headings)}토큰 · 맞힌 질문 ${S.headings}${OF}${N}(좋아짐)`, `~ Metric chips: ${COUNT.headings} chunks · ${fmt(F.headings)} tokens fetched · ${S.headings}${OF}${N} right (better)`),
    ],
    metrics: chips('headings', { fetched: 'good', right: 'good' }),
    scene: { entities: { faq: faq({ method: 'headings' }), store, model }, links: restLinks, flows: [splitBurst(COUNT.headings, 'split-headings')] },
  },
  {
    short: T('머리글', 'Headers'),
    chapter: 'technique',
    title: T('청크마다 출처와 수정일을 붙여요', 'Attach the source and update date to each chunk'),
    body: [
      T(
        `아직 틀리는 질문은 ${q(EVAL_SET[2].ask).ko}예요. 자주 묻는 질문의 "오후 6시" 청크와 2024년 12월 지난 공지의 "밤 9시" 청크가 함께 와서, 모델이 받은 글만으로는 어느 쪽이 새것인지 가릴 수 없어요.`,
        `The one still wrong is ${q(EVAL_SET[2].ask).en} The FAQ chunk saying "6 p.m." and a December 2024 notice chunk saying "9 p.m." come in together, and the model input alone can't tell which is newer.`,
      ),
      T(
        `청크마다 출처, 절, 수정일 같은 정보를 함께 저장해요. 청크에 딸린 이런 정보를 메타데이터라고 불러요. 그 메타데이터를 청크 맨 앞에 글로 적은 ${HEADER_TOKENS}토큰이 머리글이고, 열세 번째 레슨의 머리글과 같은 형식이에요.`,
        `Store information such as the source, section and update date with each chunk. Information attached to a chunk like this is called metadata. The ${HEADER_TOKENS} tokens that write that metadata out at the top of the chunk are its header, the same shape as the headers in the thirteenth lesson.`,
      ),
      T(
        `모델이 받는 글에는 "수정일이 다르면 새것을 따라요"라는 지시 ${INSTRUCTION_TOKENS}토큰도 더해요. 머리글과 지시가 있으면 답은 새것 쪽으로 기울어요. 이번에는 ${N}개를 모두 맞혀요. 가져온 양은 머리글 ${FETCH}개와 지시만큼 늘어 ${fmt(F.headers)}토큰이에요.`,
        `The model input also gets a ${INSTRUCTION_TOKENS}-token instruction: "If the update dates differ, follow the newer one." With headers and that instruction, answers lean toward the newer text. This time all ${N} come back right. The amount fetched grows by ${FETCH} headers and the instruction, to ${fmt(F.headers)} tokens.`,
      ),
    ],
    snippet: {
      title: T('청크 하나', 'One chunk'),
      text: T(`출처: 자주 묻는 질문\n절: 고객센터\n수정일: 2026년 3월\n${HOURS_LINES.ko}`, `Source: FAQ\nSection: Customer center\nUpdated: March 2026\n${HOURS_LINES.en}`),
    },
    callout: {
      kind: 'tip',
      text: T('메타데이터의 필드로 청크를 걸러 낼 수도 있어요. 예를 들어 기간이 끝난 공지는 가져오지 않게 해요.', 'You can also filter chunks by their metadata fields, for example so that notices whose period has ended are never fetched.'),
    },
    forBuilders: T(
      '메타데이터는 청크와 함께 필드(<code>source</code>, <code>section</code>, <code>updated_at</code>)로 저장하고, 모델에 넣을 때 머리글로 적어요. 가져오기 전에 필드로 걸러 내면 끝난 공지가 아예 오지 않아요. 출처 필드는 지난 레슨의 출처 표시에도 쓰여요.',
      'Store metadata as fields next to each chunk (<code>source</code>, <code>section</code>, <code>updated_at</code>) and write them out as a header when the chunk goes to the model. Filter on those fields before fetching, and expired notices never show up. The source field also feeds the citations from the last lesson.',
    ),
    changes: [
      T(`+ 문서 카드: 머리글이 붙은 청크(${sectionOf('center').name.ko})`, `+ Document card: a chunk with its header (${sectionOf('center').name.en})`),
      T('+ 저장소 → 모델: 청크 묶음', '+ Store → model: a bundle of chunks'),
      T(`~ 지표 칩: 가져온 양 ${fmt(F.headers)}토큰 · 맞힌 질문 ${S.headers}${OF}${N}(좋아짐)`, `~ Metric chips: ${fmt(F.headers)} tokens fetched · ${S.headers}${OF}${N} right (better)`),
    ],
    metrics: chips('headers', { right: 'good' }),
    scene: {
      entities: { faq: faq({ method: 'headers' }), store, model, doc: headerCard },
      links: restLinks,
      flows: [splitBurst(COUNT.headers, 'split-headers'), { id: 'fetch-headers', route: ['fetch'], kind: 'chunk', mode: 'burst', count: FETCH, gap: 40, after: 'split-headers' }],
    },
  },
  {
    short: T('다시 묻기', 'Ask again'),
    chapter: 'solution',
    title: T('같은 질문에 사은품까지 답해요', 'The same question now gets the free gift too'),
    body: [
      T(
        '같은 고객의 질문을 다시 보내 봐요. 이번에는 환불 절 전체가 청크 하나로 와서, 모델이 사은품 문장을 통째로 받아요.',
        "Send the same customer's question again. This time the whole refunds section arrives as one chunk, so the model gets the whole free-gift sentence.",
      ),
      T(
        `표에는 지금까지 써 본 나누는 법을 나란히 놓았어요. 맞힌 질문 수는 평가 세트 ${N}문항으로 이 예시에서 잰 값이에요. 문항이 적어서 한 문항만 달라져도 10%가 바뀌니, 실제로는 문항을 늘리고 여러 번 돌려 보고 골라요.`,
        `The table lines up every way of splitting tried so far. Questions right are from this example's ${N}-question eval set. With so few questions, each one moves the score by 10%, so in practice you add questions and run them several times before choosing.`,
      ),
    ],
    table: {
      // 표 이름은 첫 열 제목과 같아 화면에서는 감추고 스크린 리더용 이름으로만 둔다. 좁은 글 칸에서 넷째 열이 잘리지 않도록 가져온 양은 열 제목에 단위를 두고 칸에는 수만 쓴다
      caption: T('나누는 법', 'How we split'),
      captionHidden: true,
      // 넷째 열까지 두면 영어 표가 설명 칸(277px)보다 11px 넓어서 청크 수 열은 두지 않는다. 청크 수는 단계마다 칩으로 보인다
      head: [T('나누는 법', 'Split'), T('가져온 토큰(이 질문)', 'Tokens fetched (this question)'), T('맞힌 질문', 'Right')],
      rows: CHUNK_METHODS.map((m) => [METHOD_NAME[m], T(fmt(F[m]), fmt(F[m])), T(`${S[m]}${OF}${N}`, `${S[m]}${OF}${N}`)]),
    },
    callout: {
      kind: 'tip',
      text: T(
        `챗봇이 저장소에서 가까운 청크를 어떻게 고르는지는 개발자 과정의 다음 레슨 "${NEXT_READY.title.ko}"에서 다뤄요.`,
        `How the chatbot picks the close chunks from the store is covered in the next lesson on the Builders path, "${NEXT_READY.title.en}."`,
      ),
    },
    forBuilders: T(
      `나누는 법을 바꾸면 저장소 전체를 다시 만들어야 해요. 평가 세트를 만들고 자동으로 돌리는 법은 평가 모듈의 "${EVALS.title.ko}"에서 다뤄요.`,
      `Changing how you split means rebuilding the whole store. Building an eval set and running it automatically is covered in "${EVALS.title.en}."`,
    ),
    changes: [
      T('- 문서 카드', '- The document card'),
      T('+ 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선', '+ The phone and bubbles, and the phone → model and model → phone lines'),
      T('~ 말풍선: 사은품까지 든 답', '~ Bubble: an answer that includes the free gift'),
      T('+ 설명 칸의 표: 나누는 법 여섯', '+ A table in the side panel: six ways of splitting'),
    ],
    metrics: chips('headers'),
    scene: LAST,
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('문서 쪼개기', 'Splitting documents'),
    body: [
      T(
        `400토큰마다 나눈 자주 묻는 질문에서는 청크 ${COUNT.fixed400}개 가운데 ${BAD.fixed400}개의 끝이 문장이나 표 중간에 걸렸어요. 사은품 문장의 뒤 절반이 다른 청크로 가서, 답에서 사은품이 빠졌어요.`,
        `In the FAQ split every 400 tokens, ${BAD.fixed400} of the ${COUNT.fixed400} chunks ended mid-sentence or mid-table. The second half of the free-gift sentence went into another chunk, and the answer lost the free gift.`,
      ),
      T(
        `크기를 키우면 덜 끊기는 대신 답마다 가져오는 양이 늘어요. 겹쳐 나누면 끊긴 문장이 다음 청크에 통째로 들어가기도 하고, 제목에서 나누면 표와 절이 통째로 남아요. 머리글과 지시를 더하자 평가 세트 ${N}개를 모두 맞혔어요.`,
        `Bigger chunks break less but fetch more per answer. Overlap carries a broken sentence into the next chunk, and splitting at headings keeps tables and sections whole. With headers and the instruction added, all ${N} questions in the eval set came back right.`,
      ),
      T('어떤 방법으로 나누든 평가 세트로 재 보고 골라요.', 'Whichever way you split, measure it on the eval set before you choose.'),
    ],
    callout: {
      kind: 'next',
      text: T(
        `개발자 과정의 다음 레슨은 "${NEXT_READY.title.ko}" 레슨이에요.`,
        `On the Builders path, the next lesson is "${NEXT_READY.title.en}."`,
      ),
    },
    forBuilders: T(
      '실제 문서에는 여러 방법을 섞어 써요. 제목에서 나누고, 긴 절은 겹쳐 나누고, 청크마다 메타데이터를 붙여요. 어느 조합이 나은지는 평가 세트로 재서 정해요.',
      'Real documents mix methods: split at headings, split long sections with overlap, and attach metadata to every chunk. The eval set tells you which mix works.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 휴대폰 → 모델 선, 모델 → 휴대폰 선, 설명 칸의 표', '- The phone and bubbles, the phone → model and model → phone lines, and the side-panel table'),
      T('+ 표: 문서 쪼개기(같은 길이로 · 크기 · 겹침 · 제목에서 · 머리글)', '+ Table: splitting documents (same length · size · overlap · at headings · headers)'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: noChips,
    scene: { entities: { faq: faq({ method: 'headers' }), store, model, panel: recap }, links: restLinks, flows: [] },
  },
]

export const chunking: Lesson = {
  id: 'chunking',
  title: T('문서 쪼개기', 'Splitting documents'),
  summary: T(
    '쇼핑몰 문서를 청크로 나눠 저장소에 넣고, 어디서 나누느냐에 따라 챗봇의 답이 왜 달라지는지 봐요.',
    "Split the shop's documents into chunks for a store, and see why where you split changes the chatbot's answers.",
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'chunks', label: T('청크 수', 'Chunks'), icon: 'scissors' },
    { id: 'fetched', label: T('가져온 양', 'Tokens fetched'), icon: 'file' },
    { id: 'right', label: T('맞힌 질문', 'Right answers'), icon: 'pick' },
  ],
  legend: ['prompt', 'chunk', 'token'],
  legendNames: {
    prompt: T('질문', 'Question'),
    chunk: T('청크', 'Chunk'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
  },
  goals: [
    { text: T('문서를 나눈 조각을 청크라고 부르고, 챗봇은 질문마다 청크 몇 개만 가져와 모델에 넣는다는 것을 알아요', 'Know that a document is split into chunks, and that the chatbot fetches only a few chunks per question for the model'), step: 2 },
    { text: T('같은 길이로 나누면 문장과 표가 경계에서 끊기고, 끊긴 청크만 받은 모델은 빠진 답을 쓴다는 것을 알아요', 'Know that fixed-length splits break sentences and tables, and that a model given only a broken chunk writes an incomplete answer'), step: 3 },
    { text: T('작은 청크는 끊기는 곳이 많고, 큰 청크는 답마다 넣는 토큰이 많다는 것을 말할 수 있어요', 'Explain that small chunks break more often and big chunks put more tokens into every answer'), step: 5 },
    { text: T('겹쳐 나누면 끊긴 문장이 다음 청크에 통째로 담기기도 하고, 제목에서 나누면 끊기는 곳이 없어진다는 것을 알아요', 'Know that overlap can carry a broken sentence whole into the next chunk, and that splitting at headings leaves no breaks'), step: 7 },
    { text: T('청크마다 출처와 수정일을 머리글로 붙이면 오래된 글을 가려낼 수 있다는 것을 알아요', 'Know that a header with the source and update date on each chunk helps tell old text from new'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_19 = { S, F, COUNT, BAD, FETCH, SIZES, SIZE_VALUE, NEXT_READY, EVALS }
