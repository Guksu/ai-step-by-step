// 14강: 답 확인하기. 설계는 docs/lessons/14-checking-answers.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 지난 레슨 9단계의 챗봇이 하루 동안 고객 질문 20개에 답했고 5개가 틀렸다. 운영자는 네 번째 레슨에서 정한 대로 규정 관련 답 5개만
// 확인해 틀린 답 둘을 찾았다. 말투로는 구별할 수 없는 틀린 답을 출처 표시와 출처 대조(글자를 비교하는 규칙 셋)로 찾아내고,
// 다 확인할 때의 장단점, 두 방법을 함께 써도 놓치는 답, 챗봇에게 직접 물을 때를 차례로 본다.
// 숫자는 예시다. 답 20개, 자료의 글, 대조 규칙은 lib/checking.ts, 자료와 띠의 수는 지난 레슨의 lib/material.ts에서 나온다.
import type { BoardEntity, BubbleEntity, CardEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, StripEntity, StripSegment, Text } from '../../engine/types'
import { askBurst, bubble, fmt, model as shopModel, packetsOf, QUESTION, readLink as shopReadLink, T, TOKENS } from '../lib'
import {
  ANSWERS,
  ASK_SOURCE,
  BIG_DAY,
  checkedBy,
  CITE,
  citeName,
  DAY,
  FLAGGED,
  matchAnswer,
  type Method,
  METHOD_NAME,
  minutesFor,
  MINUTES_PER_ANSWER,
  missedBy,
  POLICY,
  replyText,
  WHY_NAME,
  WRONG,
} from '../lib/checking'
import { amountParts, LONG_TOKENS, MATERIAL_CUES, NOTICES, PRODUCT_FACTS, type MaterialCueId, CANDIDATES, WINDOW, WRONG_DAYS } from '../lib/material'
import { nextLessonMeta, lessonMeta } from '../modules'
import type { Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const L = LONG_TOKENS
const TAG = TOKENS.tag
const NEXT = nextLessonMeta('checking-answers')!
/** 10단계 콜아웃에 쓰는 레슨: 누구나 과정의 다음 레슨(도구와 에이전트 모듈의 첫째)과 안전 모듈의 "어디까지 맡길까" */
const TOOL_USE = lessonMeta('tool-use')!
const HOW_MUCH = lessonMeta('how-much-to-trust')!
const CHUNKING = lessonMeta('chunking')!

const OF = ' / '
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
const nList = (ns: number[]) => T(ns.join(', '), ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns.at(-1)}` : String(ns[0]))
const A = (n: number) => ANSWERS[n - 1]
const P = PRODUCT_FACTS
const C = CANDIDATES
const M = (m: Method) => ({ checked: checkedBy(m).length, missed: missedBy(m).length, minutes: minutesFor(m) })
const POL = M('policy')
const FLG = M('flagged')
const ALL = M('all')
const BOTH = M('both')
/** 맞았는데 대조에 걸린 답 */
const FLAGGED_RIGHT = FLAGGED.filter((n) => !WRONG.includes(n))
/** 출처 표시가 없는 문장이 있는 답 */
const NO_CITE = ANSWERS.flatMap((a, i) => (matchAnswer(a, 'ko').includes('noCite') ? [i + 1] : []))

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')
export const RESULT_NAME = { right: T('맞음', 'Right'), wrong: T('틀림', 'Wrong') }
export const BOARD_TITLE = T(`하루의 답 ${DAY}개`, `A day's ${DAY} answers`)
export const MATCHER = T('출처 대조', 'Matcher')
export const MATERIAL_LABEL = T('자료', 'Material')

/** 말풍선 둘(3, 9단계). 넓은 배치와 좁은 배치에서 같은 순서로 읽히도록 먼저 온 말을 위 칸에 둔다 */
const FIRST: Placement = { wide: [7.6, 1.7], tall: [0.12, 8] }
const SECOND: Placement = { wide: [7.6, 3.4], tall: [0.12, 9.9] }

/** 띠 구간의 이름(지난 레슨과 같다) */
export const SEG_LABEL = {
  question: T('질문', 'Question'),
  quote: T('인용문', 'Quote'),
  answer: T('답', 'Answer'),
  cite: T('출처 표시', 'Citation'),
}
/** 지시 구간의 범례 이름(지난 레슨 둘 + 출처 지시) */
export const CUE_LABEL: Record<MaterialCueId | 'cite', Text> = {
  headers: T('우선순위 지시', 'Notes first'),
  quote: T('인용 지시', 'Quote first'),
  cite: T('출처 지시', 'Cite'),
}

// ── 자리 ──────────────────────────────────────────────────
// 지난 레슨과 같은 무대다. 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다. 넓은 배치의 오른쪽 열에 범례 → 판, 표 → 말풍선을 쌓고,
// 좁은 배치는 카드가 모두 아래 줄에 쌓인다(말풍선과 표가 판보다 위 칸). 6~8단계에는 띠와 휴대폰 대신 출처 대조(왼쪽)와 그 오른쪽 뒤의
// 자료를 둔다. 자료와 출처 대조의 지붕이 화면에서 거의 같은 높이라 둘 사이 다리 선이 짧고, 모델은 오른쪽 앞에서 두 상자 사이 빈 바닥으로
// 출처 대조에 닿는다. 두 선이 서로 만나지 않고 어느 선도 셋째 물건 위를 지나지 않는다(넓은 배치와 좁은 배치 모두).
// 판이 두 줄이라 카드 줄이 높다. 판을 말풍선이나 표와 함께 쌓으면 그림이 0.5배보다 작아지므로(600 넓은 무대와 좁은 배치),
// 4, 5단계에는 판을 두지 않고(칩에 같은 수가 나온다), 6, 8단계 말풍선과 7단계 판은 넓은 배치에만 둔다

const AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-160, -10] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [160, 90] },
  phone: { wide: [-190, 240], tall: [-10, 200] },
  material: { wide: [-100, 0], tall: [-120, -200] },
  matcher: { wide: [-200, 200], tall: [-180, 60] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7] },
  answer: { wide: [7.6, 3.4], tall: [0.12, 8] },
  board: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  table: { wide: [7.6, 3.4], tall: [0.12, 8] },
  panel: { wide: [7.4, 1.7], tall: [0.12, 9.9] },
}

/** 띠의 길이와 작은 구간의 최소 길이 기준(지난 레슨과 같다) */
const STRIP_WIDTH = { wide: 330, tall: 200 }
const BASE_CAPACITY = 20000

// ── 판 ────────────────────────────────────────────────────

type BoardState = 'policy' | 'flagged' | 'all' | 'both'

/**
 * 하루의 답 20개. 확인한 답만 결과(맞음, 틀림)를 보이고 나머지는 빈 칸(pending)으로 둔다.
 * 출처 대조를 쓰는 단계(6, 8)는 대조에 걸린 칸에 빨간 점을 찍는다. 8단계는 확인하지 않아 놓친 12번을 빨간 점선 테두리로 그림에만 표시한다
 */
export const board = (state: BoardState): BoardEntity => {
  const method: Method = state
  const checked = checkedBy(method)
  const dots = state === 'flagged' || state === 'both'
  const missed = state === 'both' ? missedBy('both') : []
  return {
    kind: 'board',
    title: BOARD_TITLE,
    cells: ANSWERS.map((a, i) => {
      const n = i + 1
      const shown = checked.includes(n) || missed.includes(n)
      return {
        label: a.label,
        result: shown ? (a.wrong ? 'made-up' : 'grounded') : 'pending',
        ...(dots && FLAGGED.includes(n) ? { flag: true as const } : {}),
        ...(missed.includes(n) ? { missed: true as const } : {}),
      }
    }),
    results: ['grounded', 'made-up'],
    names: { grounded: RESULT_NAME.right, 'made-up': RESULT_NAME.wrong },
    // 한 줄 스무 칸은 294 무대에 들어가지 않아 열 칸씩 두 줄로 그린다. 빈 칸이 있으면 수가 뜻이 없고 칩에 같은 수가 나오므로 아래 수 줄은 숨긴다
    slim: 'always',
    cols: 10,
    counts: false,
    at: AT.board,
  }
}

// ── 지표 ──────────────────────────────────────────────────
// 확인한 답, 놓친 틀린 답(설계 4절). 좋아짐은 6단계의 놓친 틀린 답에만 붙인다(3 → 2). 7단계는 장단점을 다루는데 시간이 칩에 없고, 8단계는 앞 단계(0)와
// 비교하면 나빠짐이지만 이야기로는 6단계보다 나아졌으므로 둘 다 붙이지 않는다

const chips = (m?: Method, tone?: 'good'): Metrics => ({
  checked: m ? { value: `${checkedBy(m).length}${OF}${DAY}` } : null,
  missed: m ? { value: String(missedBy(m).length), ...(tone ? { tone } : {}) } : null,
})

// ── 그림 요소 ─────────────────────────────────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone }
const me: DeviceEntity = { kind: 'device', label: T('나', 'You'), at: AT.phone }
const model = { ...shopModel, at: AT.model }
const material: CardEntity = { kind: 'card', icon: 'file', label: MATERIAL_LABEL, role: 'system', at: AT.material }
/** 출처 대조: 글자를 비교하는 프로그램. 05 도구의 tool 색과 겹치지 않도록 역할 색은 data를 쓴다 */
const matcher: CardEntity = { kind: 'card', icon: 'search', label: MATCHER, role: 'data', at: AT.matcher }

/** 답 n번의 말풍선. tags: 출처 표시를 붙였는지(4단계부터). 틀린 답은 빨간 테두리 + 이름 줄 "틀림"과 틀린 곳에 빨간 밑줄 */
const answerBubble = ({ n, tags = true, at = AT.answer, live, marks }: { n: number; tags?: boolean; at?: Placement; live?: BubbleEntity['live']; marks?: Text[] }): BubbleEntity => {
  const bad = !!A(n).wrong
  const name = T(`${n}번 답`, `Answer ${n}`)
  return {
    ...bubble({
      from: 'ai',
      name: bad ? T(`${name.ko} · ${RESULT_NAME.wrong.ko}`, `${name.en} · ${RESULT_NAME.wrong.en}`) : name,
      text: replyText(A(n), tags),
      maxWidth: { wide: 270, tall: 400 },
      at,
      ...(live ? { live } : {}),
    }),
    ...(bad ? { tone: 'bad' as const, ...(marks ? { marks: marks.map((text) => ({ text, tone: 'bad' as const })) } : {}) } : {}),
  }
}
/** 고객의 질문(지난 레슨처럼 넓은 배치에만) */
const askBubble = (text: Text): BubbleEntity => ({ ...bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 230, tall: 330 }, at: AT.ask }), only: 'wide' })

/** 빨간 밑줄: 10번의 14일, 3번의 지어낸 문장, 12번의 틀린 계산 */
const MARKS = {
  10: [WRONG_DAYS],
  3: [A(3).sentences[1].text],
  12: [A(12).sentences[1].text],
} as const

// ── 띠 ────────────────────────────────────────────────────
// 지난 레슨 9단계의 띠(자료 다섯 + 머리글, 우선순위 지시, 인용 지시, 질문, 인용문, 답)에, 4단계부터 출처 지시와
// 챗봇 부분 끝의 출처 표시를 더한다

const tag = (id: string, role: StripSegment['role']): StripSegment => ({ id: `tag-${id}`, label: T('이름표', 'Tag'), size: TAG, role, tag: true })

type FlowIds = { quote: string; say: string; cite: string; write: string; read: string }
const ids = (suffix = ''): FlowIds => ({ quote: `quote${suffix}`, say: `say${suffix}`, cite: `cite${suffix}`, write: `write${suffix}`, read: `read${suffix}` })

const windowStrip = ({ cites = false, filling = false, f = ids() }: { cites?: boolean; filling?: boolean; f?: FlowIds }): StripEntity => {
  const fill = (flow: string, tokens: number) => (filling ? { fill: { flow, pieces: packetsOf(tokens) } } : {})
  const material = amountParts('all').flatMap((p, i): StripSegment[] => [
    { id: `header-${p.id}`, label: T('머리글', 'Header'), size: L.header, role: 'system', header: true },
    { id: p.id, label: MATERIAL_LABEL, size: p.tokens, role: 'system', ...(i % 2 ? { tone: 'light' as const } : {}), alternate: true },
  ])
  const cue = (id: MaterialCueId | 'cite', tokens: number): StripSegment => ({ id: `cue-${id}`, label: CUE_LABEL[id], size: tokens, role: 'system', tone: 'light', fadeIn: true })
  return {
    kind: 'strip',
    title: T(`창 · ${fmt(WINDOW)}토큰`, `Window · ${fmt(WINDOW)} tokens`),
    segments: [
      tag('setup', 'system'),
      ...material,
      cue('headers', MATERIAL_CUES.headers.tokens),
      cue('quote', MATERIAL_CUES.quote.tokens),
      ...(cites ? [cue('cite', CITE.cue.tokens)] : []),
      tag('customer', 'user'),
      { id: 'question', label: SEG_LABEL.question, size: QUESTION, role: 'user' },
      tag('chatbot', 'model'),
      { id: 'quote', label: SEG_LABEL.quote, size: L.quote, role: 'model', tone: 'light', ...fill(f.quote, L.quote) },
      { id: 'answer', label: SEG_LABEL.answer, size: L.answer, role: 'model', ...fill(f.say, L.answer) },
      ...(cites ? [{ id: 'cite', label: SEG_LABEL.cite, size: CITE.tag, role: 'model' as const, tone: 'light' as const, fadeIn: true as const, ...fill(f.cite, CITE.tag) }] : []),
    ],
    capacity: WINDOW,
    baseCapacity: BASE_CAPACITY,
    tagged: true,
    width: STRIP_WIDTH,
    at: AT.window,
    legendAt: AT.legend,
  }
}

/** 띠의 합(지시, 머리글, 이름표, 질문, 답, 출처 표시까지) */
export const usedOf = (o: Parameters<typeof windowStrip>[0], lang: 'ko' | 'en' = 'ko') =>
  windowStrip(o).segments.reduce((a, s) => a + (typeof s.size === 'number' ? s.size : s.size[lang]), 0)

// ── 카드 ──────────────────────────────────────────────────

/** 2단계 표: 틀린 답 다섯과 틀린 이유(레슨 이름은 본문에 있으므로 표에 넣지 않는다) */
const wrongTable: PanelEntity = {
  kind: 'panel',
  title: T(`틀린 답 ${WRONG.length}개`, `The ${WRONG.length} wrong answers`),
  lines: WRONG.map((n) => ({ label: T(`${n} · ${A(n).label.ko}`, `${n} · ${A(n).label.en}`), value: WHY_NAME[A(n).wrong!], word: true })),
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

/** 7단계 표: 방법마다 확인에 드는 시간과 놓친 틀린 답 */
const timeTable: PanelEntity = {
  kind: 'panel',
  title: T(`확인에 드는 시간 · 답 하나 ${MINUTES_PER_ANSWER}분`, `Time to check · ${MINUTES_PER_ANSWER} min each`),
  lines: (['policy', 'flagged', 'all'] as const).map((m) => ({
    label: METHOD_NAME[m],
    value: T(`${minutesFor(m)}분 · ${missedBy(m).length}개 놓침`, `${minutesFor(m)} min · ${missedBy(m).length} missed`),
    word: true,
    ...(m === 'all' ? { strong: true } : {}),
  })),
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.table,
}

/** 10단계 요약표 */
const recap: PanelEntity = {
  kind: 'panel',
  title: T('답 확인하기', 'Checking answers'),
  lines: [
    { label: T('말투', 'Tone'), value: T('맞는지 알려 주지 않음', "Doesn't tell you"), word: true },
    { label: T('출처 표시', 'Citations'), value: T('문장마다 근거 자료', 'Source of each sentence'), word: true },
    { label: MATCHER, value: T('글자 그대로 비교', 'Exact-text match, flags'), word: true },
    { label: T('놓치는 답', "What's left"), value: T('계산 실수, 빠뜨린 조건', 'Math, missed conditions'), word: true },
    { label: T('직접 물을 때', 'Asking yourself'), value: T('원문을 열어 확인', 'Open the original'), word: true },
  ],
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 선과 흐름 ─────────────────────────────────────────────

const askLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}
const readLink: Link = { ...shopReadLink(), shortLabel: T('읽기', 'read'), labelSnug: true, fromAnchor: { wide: { roof: 0.25 }, tall: { roof: 0.3 } }, toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.3 } }, over: { wide: 28, tall: 14 } }
/** 이어 쓰기: 새 토큰이 붙는 끝(4단계부터 출처 표시)에 내려앉는다 */
const fillLink = (to: 'answer' | 'cite'): Link => ({
  from: 'model',
  to: 'window',
  fromAnchor: { roof: 0.72 },
  toAnchor: { segment: to },
  over: { wide: 40, tall: 8 },
  label: T('이어 쓰기', 'continues'),
  shortLabel: T('쓰기', 'writes'),
})
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}
/**
 * 6, 8단계. 자료 → 출처 대조는 지붕에서 지붕으로 건너가는 짧은 다리 선이고(두 지붕이 거의 같은 높이라 다리가 어느 옆면도 가로지르지 않는다),
 * 모델(답) → 출처 대조는 모델의 왼 변에서 나가 출처 대조의 오른 변(보이는 변)에 닿는 바닥 선이다. 예전에는 자료 선이 바닥으로 내려와 모델
 * 지붕 모서리를 스치고 답 다리와 엇갈렸다. 자료 선에 이름을 달면 자료의 라벨과 같은 말이 두 번 나오므로 달지 않는다
 */
const sourceLink: Link = { from: 'material', to: 'matcher', fromAnchor: { roof: 0.5 }, toAnchor: { roof: 0.35 }, over: 30 }
const answerLink: Link = { from: 'model', to: 'matcher', fromAnchor: { side: 'left', at: 0.5 }, toAnchor: { side: 'right', at: 0.5 }, label: T('답 · 출처 표시', 'answer · citations'), shortLabel: T('답', 'answer'), labelSnug: true }

const FILL_GAP = 34
const fillBurst = ({ id, tokens, after }: { id: string; tokens: number; after: string }): Flow => ({ id, route: ['fill'], kind: 'token', mode: 'burst', count: packetsOf(tokens), gap: FILL_GAP, after })

/**
 * 질문 → 읽기(자료 다 넣음, 지난 레슨의 12) → 챗봇 부분 채우기(인용문 → 답 → 출처 표시) → 고객 화면.
 * 인용문은 띠의 챗봇 부분에만 있고 말풍선에는 답과 출처 표시만 보이므로, 답과 출처 표시 흐름의 도착으로 글을 늘린다
 */
const chatbot = ({ cites, f }: { cites: boolean; f: FlowIds }) => {
  const read: Flow = { id: f.read, route: ['read'], kind: 'prompt', mode: 'burst', count: 12, gap: 6, after: 'ask' }
  const quote = fillBurst({ id: f.quote, tokens: L.quote, after: f.read })
  const say = fillBurst({ id: f.say, tokens: L.answer, after: f.quote })
  const cite = fillBurst({ id: f.cite, tokens: CITE.tag, after: f.say })
  const shown = cites ? [say, cite] : [say]
  const pieces = shown.reduce((n, x) => n + (x.count ?? 0), 0)
  const write: Flow = { id: f.write, route: ['write'], kind: 'token', mode: 'burst', count: pieces, gap: FILL_GAP, after: f.quote }
  return {
    flows: [askBurst(4), read, quote, ...shown, write],
    live: { flow: shown.map((x) => x.id), from: 0, over: pieces } satisfies NonNullable<BubbleEntity['live']>,
    links: { ask: askLink, read: readLink, fill: fillLink(cites ? 'cite' : 'answer'), write: writeLink },
  }
}

const BOT4 = chatbot({ cites: true, f: ids('-10') })
const BOT5 = chatbot({ cites: true, f: ids('-3') })

/** 1단계: 질문 → 읽기 → 고객 화면(말풍선 없이 하루의 흐름만) */
const dayFlows: Flow[] = [askBurst(4), { id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count: 12, gap: 6, after: 'ask' }, { id: 'write', route: ['write'], kind: 'token', mode: 'burst', count: 4, gap: FILL_GAP, after: 'read' }]

/** 6단계: 출처 대조가 자료와 답을 받는다 */
const matchFlows: Flow[] = [
  { id: 'match-answer', route: ['answer'], kind: 'token', mode: 'burst', count: 6, gap: 14 },
  { id: 'match-source', route: ['source'], kind: 'chunk', mode: 'burst', count: 6, gap: 14 },
]
const matchLinks = { source: sourceLink, answer: answerLink }

// ── 단계 ──────────────────────────────────────────────────

const cueText = CITE.cue.text
const wrongs = (ns: number[]) => ns.filter((n) => WRONG.includes(n))

const steps: Step[] = [
  {
    short: T('규정만', 'Policy only'),
    chapter: 'problem',
    title: T('규정 관련 답만 확인했더니 틀린 답이 남았어요', 'Checking only the policy answers left wrong answers behind'),
    body: [
      T(
        '챗봇은 지난 레슨 9단계의 설정 그대로예요. 가게 자료를 다 넣고 자료마다 머리글을 붙였고, 답하기 전에 쓸 문장을 자료에서 인용하게 했어요. 테스트 질문 10개는 모두 맞혔어요. 하지만 고객이 실제로 하는 질문은 테스트 질문과 표현이 다르고, 세 번째 레슨에서 본 대로 같은 질문에도 답이 매번 같지는 않아요.',
        "The chatbot is set up exactly as in step 9 of the last lesson: all the shop's material is in, each kind with a header, and it quotes the sentences it will use before answering. It got all 10 test questions right. But the questions that come in over a day aren't worded like the test questions, and as the third lesson showed, the same question doesn't always get the same answer.",
      ),
      T(
        `하루 동안 챗봇이 고객 질문 ${DAY}개에 답했어요. 운영자는 네 번째 레슨에서 정한 대로 환불이나 교환처럼 규정과 관련된 답 ${POL.checked}개만 확인했고, 그 가운데 틀린 답 ${wrongs(POLICY).length}개(${nList(wrongs(POLICY)).ko}번)를 찾아 바로잡았어요.`,
        `Over one day, the chatbot answered ${DAY} customer questions. As decided in the fourth lesson, the shop owner checked only the ${POL.checked} answers that involve a policy, such as refunds and exchanges, and found and fixed ${wrongs(POLICY).length} wrong ones (${nList(wrongs(POLICY)).en}).`,
      ),
      T(
        `나중에 보니 틀린 답은 모두 ${WRONG.length}개였어요. 나머지 ${POL.missed}개는 바로잡지 못한 채 고객에게 갔어요. 그림의 판에서 체크 표시는 맞는 답, 빨간 세모는 틀린 답, 빈 칸은 확인하지 않은 답이에요. 숫자는 모두 설명을 위한 예시예요.`,
        `Later it turned out there were ${WRONG.length} wrong answers in all. The other ${POL.missed} reached customers without being fixed. On the board, a check mark is a right answer, a red triangle a wrong one, and an empty cell an answer nobody checked. All the numbers are examples.`,
      ),
    ],
    changes: [
      T("+ 고객의 휴대폰 · 모델", "+ The customer's phone · model"),
      T(
        '+ 띠(모델이 받는 글): 지난 레슨 9단계와 같은 구성(자료 다섯과 머리글, 우선순위 지시, 인용 지시, 질문, 인용문, 답)',
        "+ The strip (model input): as in step 9 of the last lesson, with five kinds of material and their headers, the notes-first and quote-first instructions, the question, the quote and the answer",
      ),
      T(
        `+ 판: 하루의 답 ${DAY}개(열 칸씩 두 줄). 규정 관련 답 ${nList(POLICY).ko}번만 결과 표시(${nList(wrongs(POLICY)).ko}번 틀림), 나머지는 빈 칸`,
        `+ Board: the day's ${DAY} answers in two rows of ten. Only the policy answers ${nList(POLICY).en} are shown (${nList(wrongs(POLICY)).en} wrong), and the rest are empty`,
      ),
      T('+ 휴대폰 → 띠: 질문, 띠 → 모델: 읽기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: question, strip → model: read, model → phone: answer tokens'),
    ],
    metrics: chips('policy'),
    scene: {
      entities: { phone, window: windowStrip({}), model, board: board('policy') },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: dayFlows,
    },
  },
  {
    short: T('틀린 다섯', 'The five'),
    chapter: 'setup',
    title: T('다섯 답은 저마다 다른 이유로 틀렸어요', 'The five were each wrong for a different reason'),
    body: [
      T(
        `틀린 답 ${WRONG.length}개를 하나씩 보면, 앞 레슨들에서 본 잘못이 모두 나와요. 3번은 자료에 없는 말을 지어냈어요(네 번째 레슨). 5번은 이름이 비슷한 다른 상품의 문장을 썼고, 10번은 지난 공지의 14일을 썼어요(지난 레슨). 12번은 배송 날짜를 잘못 계산했어요(열두 번째 레슨). 16번은 환불 조건 하나를 빠뜨렸어요.`,
        `Look at the ${WRONG.length} wrong answers one by one, and the kinds of mistakes from earlier lessons all show up. Answer 3 made up something that isn't in the material (the fourth lesson). Answer 5 used a sentence about a different product with a similar name, and answer 10 used the 14 days from a past notice (the last lesson). Answer 12 worked out the delivery day wrong (the twelfth lesson). Answer 16 missed one of the refund conditions.`,
      ),
      T(
        `그림에는 어느 답이 왜 틀렸는지 미리 적어 둘게요. 운영자는 아직 몰라요. 운영자가 본 것은 1단계에서 확인한 ${POL.checked}개뿐이에요.`,
        `The picture shows which answers were wrong and why, ahead of time. The shop owner can't see this yet; so far the owner has seen only the ${POL.checked} answers checked in step 1.`,
      ),
    ],
    forBuilders: T(
      '평가 세트를 실패 유형별로 나눠요(평가 모듈). 예: 근거 없음, 다른 문서, 오래된 문서, 추론 오류, 조건 누락.',
      'Split your eval set by failure type (the Evaluation module): no source, wrong document, outdated document, reasoning error, missing condition.',
    ),
    changes: [
      T('- 휴대폰 · 띠 · 판, 선과 흐름', '- The phone, strip and board, and the lines and flows'),
      T(
        `+ 표: 틀린 답 ${WRONG.length}개(${WRONG.map((n) => `${n} ${WHY_NAME[A(n).wrong!].ko}`).join(' · ')})`,
        `+ Table: the ${WRONG.length} wrong answers (${WRONG.map((n) => `${n} ${WHY_NAME[A(n).wrong!].en.toLowerCase()}`).join(' · ')})`,
      ),
    ],
    metrics: chips('policy'),
    scene: { entities: { model, panel: wrongTable }, links: {}, flows: [] },
  },
  {
    short: T('말투', 'Tone'),
    chapter: 'insight',
    title: T('틀린 답도 말투는 같아요', 'A wrong answer sounds just the same'),
    body: [
      T(
        `1번과 10번은 같은 질문에 한 답이에요. <b>${q(A(1).ask).ko}</b> 1번은 <b>${q(replyText(A(1), false)).ko}</b>라고, 10번은 <b>${q(replyText(A(10), false)).ko}</b>라고 답했어요. 두 답은 숫자 하나만 다르고 말투는 같아요.`,
        `Answers 1 and 10 came in for the same question: <b>${q(A(1).ask).en}</b> Answer 1 said <b>${q(replyText(A(1), false)).en}</b> Answer 10 said <b>${q(replyText(A(10), false)).en}</b> The two differ in one number, and they sound exactly alike.`,
      ),
      T(
        `네 번째 레슨에서 본 대로, 모델은 맞는지 따져 보고 쓰지 않아요. 이어질 토큰마다 확률을 매기고, 챗봇은 그 확률대로 뽑아요. 지난 레슨에서 "${C[0].label.ko}" 토큰은 ${C[0].pct}%로 맞는 "${C[1].label.ko}" 토큰(${C[1].pct}%)보다 높았어요. 그래서 틀린 문장도 맞는 문장과 같은 말투로 나와요.`,
        `As the fourth lesson showed, the model writes without checking whether something is true. It rates how likely each next token is, and the chatbot picks by those likelihoods. In the last lesson, "${C[0].label.en}" was at ${C[0].pct}%, higher than the right "${C[1].label.en}" at ${C[1].pct}%. So a wrong sentence comes out in the same tone as a right one.`,
      ),
      T(
        '말투는 글이 매끄러운지를 보여 줄 뿐, 맞는지는 보여 주지 않아요. 확인할 답을 고르려면 다른 기준이 필요해요.',
        'Tone shows that the writing is smooth, not that it is right. To pick which answers to check, you need some other sign.',
      ),
    ],
    forBuilders: T(
      '토큰 확률이 정답률과 늘 일치하지는 않아요(보정, calibration 문제). 확신하는 말투를 신뢰의 근거로 삼지 않아요.',
      "Token probabilities don't always line up with correctness (calibration). Don't treat confident wording as a trust signal.",
    ),
    changes: [
      T('- 표', '- The table'),
      T(
        `+ 말풍선 둘: 1번 답(7일), 10번 답(빨간 테두리, "${WRONG_DAYS.ko}"에 빨간 밑줄)`,
        `+ Two bubbles: answer 1 (7 days) and answer 10 (red outline, "${WRONG_DAYS.en}" underlined in red)`,
      ),
    ],
    metrics: chips('policy'),
    scene: {
      entities: { model, right: answerBubble({ n: 1, tags: false, at: FIRST }), answer: answerBubble({ n: 10, tags: false, marks: [...MARKS[10]], at: SECOND }) },
      links: {},
      flows: [],
    },
  },
  {
    short: T('출처 표시', 'Citations'),
    chapter: 'technique',
    title: T('문장마다 근거가 된 자료의 이름을 달게 해요', 'Have it name the source of each sentence'),
    body: [
      T(
        `네 번째 레슨 끝에서 모든 답에 근거 문장을 붙이자고 했어요. 이번에 실제로 붙여 봐요. 챗봇은 지난 레슨처럼 답에 쓸 문장을 자료에서 먼저 인용하고 있었어요. 운영자는 설정 부분 끝에 지시를 하나 더 넣었어요. <b>${q(cueText).ko}</b>`,
        `At the end of the fourth lesson, the plan was to attach a source to every answer. This time the shop owner does it for real. The chatbot was already quoting the sentences it would use from the material first, as in the last lesson. Now the owner added one more instruction at the end of the setup part: <b>${q(cueText).en}</b>`,
      ),
      T(
        `문장 끝에 단 이 머리글을 출처 표시라고 불러요. 그 문장이 어느 자료를 근거로 했는지 알려 줘요. 띠에서는 챗봇 부분의 답 뒤에 출처 표시 ${CITE.tag}토큰이 붙고, 말풍선에서는 문장 끝의 대괄호 글이 출처 표시예요.`,
        `This lesson calls the header at the end of a sentence a citation. A citation names the material that sentence rests on. On the strip, a ${CITE.tag}-token citation follows the answer in the chatbot part. In the bubble, the bracketed text at the end of the sentence is the citation.`,
      ),
      T(
        `이 예시에서 답의 내용은 그대로이고 출처 표시만 붙었어요. 10번 답 끝에는 <b>[${citeName(A(10).sentences[0].cite!).ko}]</b> 표시가 붙었어요.`,
        `In this example the answers themselves didn't change; only the citations were added. Answer 10 now ends with <b>[${citeName(A(10).sentences[0].cite!).en}]</b>.`,
      ),
    ],
    forBuilders: T(
      '답의 문장마다 인용문이나 문서 ID를 달게 해요(citations). 일부 API는 인용 기능을 따로 제공해요.',
      'Have the model attach a citation, a quote or document ID, to each sentence of the answer. Some APIs offer a separate citations feature.',
    ),
    changes: [
      T('- 1번 답 말풍선', '- The bubble for answer 1'),
      T('+ 휴대폰, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '+ The phone, and the phone → strip, continues and model → phone lines'),
      T(
        `+ 띠: 설정 부분 끝에 출처 지시 ${CITE.cue.tokens}, 챗봇 부분 끝에 출처 표시 ${CITE.tag}`,
        `+ The strip: the cite instruction (${CITE.cue.tokens}) at the end of the setup part, and a citation (${CITE.tag}) at the end of the chatbot part`,
      ),
      T(
        `~ 말풍선: 10번 답 끝에 [${citeName(A(10).sentences[0].cite!).ko}]`,
        `~ Bubble: answer 10 now ends with [${citeName(A(10).sentences[0].cite!).en}]`,
      ),
    ],
    metrics: chips('policy'),
    scene: {
      entities: {
        phone,
        ask: askBubble(A(10).ask),
        window: windowStrip({ cites: true, filling: true, f: ids('-10') }),
        model,
        answer: answerBubble({ n: 10, live: BOT4.live, marks: [...MARKS[10]] }),
      },
      links: BOT4.links,
      flows: BOT4.flows,
    },
  },
  {
    short: T('출처 없는 문장', 'No citation'),
    chapter: 'insight',
    title: T('출처 표시가 없는 문장은 자료에 없는 말일 수 있어요', "A sentence without a citation may not be in the material"),
    body: [
      T(
        '출처 표시를 달게 하자, 말풍선만 봐도 출처 표시가 없는 문장이 금방 보여요. 챗봇은 자료를 인용한 문장 끝에 출처 표시를 달아요. 그래서 챗봇이 지시를 지켰다면, 출처 표시가 없는 문장은 자료에서 가져오지 않은 문장이에요.',
        "With citations required, a glance at the bubble shows which sentences have none. The chatbot ends each sentence it quoted from the material with a citation. So a sentence with no citation is a sign, if the chatbot followed the instruction, that it wasn't quoted from the material.",
      ),
      T(
        `3번 답이 그랬어요. 고객이 <b>${q(A(3).ask).ko}</b>라고 묻자 챗봇은 <b>${q(replyText(A(3))).ko}</b>라고 답했어요. 앞 문장에는 자주 묻는 질문의 출처 표시가 있고, 뒤 문장에는 출처 표시가 없어요. 자료 어디에도 포장지 이야기는 없어요. 말풍선의 빨간 밑줄이 그 뒤 문장이에요.`,
        `Answer 3 was one. A customer asked <b>${q(A(3).ask).en}</b> and the chatbot replied <b>${q(replyText(A(3))).en}</b> The first sentence carries the FAQ citation, and the second has none. Nothing about wrapping paper appears anywhere in the material. The red underline in the bubble marks that second sentence.`,
      ),
      T(
        `하루의 답 가운데 ${NO_CITE.length}개(${nList(NO_CITE).ko}번)에 출처 표시가 없는 문장이 있어요. 8번은 고맙다는 고객에게 한 인사이고, 15번은 어느 상품인지 되물은 말이에요. 둘 다 자료가 필요 없는 답이라 출처 표시가 없어도 맞는 답이에요.`,
        `Of the day's answers, ${NO_CITE.length} have a sentence without a citation: ${nList(NO_CITE).en}. Answer 8 replied to a customer who said thanks, and answer 15 asked back which item the customer meant. Neither needed any material, and both were right.`,
      ),
    ],
    forBuilders: T(
      '인용 없는 문장의 비율을 지표로 추적해요. 인사나 되묻는 말은 예외로 분류해요.',
      'Track the share of sentences without a citation as a metric, and classify greetings and clarifying questions as exceptions.',
    ),
    changes: [
      T(`~ 고객의 질문(넓은 배치): ${q(A(3).ask).ko}`, `~ The customer's question (wide layout): ${q(A(3).ask).en}`),
      T('~ 말풍선: 3번 답(빨간 테두리, 출처 표시가 없는 문장에 빨간 밑줄)', '~ Bubble: answer 3 (red outline, the sentence without a citation underlined in red)'),
    ],
    metrics: chips('policy'),
    scene: {
      entities: {
        phone,
        ask: askBubble(A(3).ask),
        window: windowStrip({ cites: true, filling: true, f: ids('-3') }),
        model,
        answer: answerBubble({ n: 3, live: BOT5.live, marks: [...MARKS[3]] }),
      },
      links: BOT5.links,
      flows: BOT5.flows,
    },
  },
  {
    short: T('출처 대조', 'Matching'),
    chapter: 'technique',
    title: T('프로그램이 출처 표시를 자료와 대조해요', 'A program matches the citations against the material'),
    body: [
      T(
        '출처 표시도 챗봇이 쓴 글이라 틀릴 수 있어요. 자료에 없는 글을 인용한 것처럼 쓰거나, 다른 상품의 문장을 인용할 수도 있어요. 그래서 운영자는 답이 나갈 때마다 출처 표시를 자료와 글자 그대로 비교하는 작은 프로그램을 붙였어요. 이 레슨에서는 이 일을 출처 대조라고 부를게요. 어긋나는 곳이 있으면 그 답은 대조에 걸려요.',
        'A citation is also text the chatbot wrote, so it can be wrong too. It can present text that isn\'t in the material as a quote, or quote a sentence about a different product. So the shop owner added a small program. This lesson calls this program the matcher. Each time an answer goes out, the matcher matches its citations against the material, letter by letter, and if anything doesn\'t line up, the answer is flagged.',
      ),
      T(
        '대조하는 규칙은 셋이에요. 첫째, 인용문이 출처 표시가 가리키는 자료에 글자 그대로 있어야 해요. 둘째, 출처 표시가 지난 공지를 가리키면 안 돼요. 가게 자료의 공지는 모두 지난 공지예요. 셋째, 출처 표시의 상품 이름이 고객의 질문에 있어야 해요. 하나라도 어긋나면 걸리고, 출처 표시가 없는 문장도 걸려요.',
        "There are three rules. First, the quoted text has to appear, word for word, in the material the citation names. Second, the citation can't point to a past notice; all the notices from the last lesson are past notices. Third, the product name in the citation has to appear in the customer's question. An answer that breaks any of these is flagged, and so is one with a sentence that has no citation.",
      ),
      T(
        `판에서 빨간 점이 찍힌 칸이 대조에 걸린 답이에요. ${nList(FLAGGED).ko}번, 모두 ${FLG.checked}개가 걸렸어요. 5번은 ${P.slippers.name.ko}의 문장을 인용해서, 출처 표시의 상품 이름이 질문의 ${P.boots.name.ko}와 달랐어요. 20번은 답이 맞았지만 자료의 "젖은 천으로 닦아요" 문장을 한 단어 바꿔 인용해서 걸렸어요.`,
        `On the board, a red dot marks a flagged answer. ${FLG.checked} were flagged: ${nList(FLAGGED).en}. Answer 5 quoted a sentence about the ${P.slippers.name.en.toLowerCase()}, so the product name in its citation didn't match the ${P.boots.name.en.toLowerCase()} in the question. Answer 20 was right, but it got flagged because it changed one word when quoting the "Wipe them with a damp cloth" sentence.`,
      ),
      T(
        `운영자는 걸린 ${FLG.checked}개만 확인해 틀린 답 ${wrongs(FLAGGED).length}개(${nList(wrongs(FLAGGED)).ko}번)를 찾았어요. 1단계와 거의 같은 시간에 ${wrongs(POLICY).length}개 대신 ${wrongs(FLAGGED).length}개를 찾았고, 놓친 틀린 답은 ${POL.missed}개에서 ${FLG.missed}개로 줄었어요.`,
        `The owner checked only those ${FLG.checked} and found ${wrongs(FLAGGED).length} wrong answers (${nList(wrongs(FLAGGED)).en}): ${wrongs(FLAGGED).length} instead of ${wrongs(POLICY).length}, in about the same time as step 1. Wrong answers missed went from ${POL.missed} to ${FLG.missed}.`,
      ),
    ],
    forBuilders: T(
      '인용 검증은 코드로 해요. 인용문이 원문에 그대로 있는지(부분 문자열 일치), 문서의 종류와 날짜 같은 메타데이터가 규칙에 맞는지, 엔터티가 일치하는지 봐요. 걸린 답은 내보내지 않고 다시 생성하거나 사람 검토 큐로 보내요.',
      'Verify citations in code: substring match against the source text, rules on document metadata (type, date), and entity match. On a failure, regenerate or send the answer to a human review queue (blocking it before it goes out).',
    ),
    changes: [
      T('- 휴대폰 · 띠 · 고객의 질문, 그 선과 흐름', "- The phone, strip and customer's question, with their lines and flows"),
      T(`+ 자료 · ${MATCHER.ko}(돋보기), 자료 → ${MATCHER.ko}, 모델 → ${MATCHER.ko}: 답 · 출처 표시`, `+ Material and the ${MATCHER.en.toLowerCase()} (magnifier), material → matcher, model → matcher: answer and citations`),
      T(`+ 판: 대조에 걸린 ${nList(FLAGGED).ko}번에 빨간 점, 그 ${FLG.checked}칸만 결과 표시`, `+ Board: red dots on the flagged answers ${nList(FLAGGED).en}, and only those ${FLG.checked} shown`),
      T('~ 말풍선(넓은 배치에만): 10번 답', '~ Bubble (wide layout only): answer 10'),
      T(
        `~ 지표 칩: 확인한 답 ${FLG.checked} / ${DAY} · 놓친 틀린 답 ${FLG.missed}(좋아짐)`,
        `~ Metric chips: answers checked ${FLG.checked} / ${DAY} · errors missed ${FLG.missed} (better)`,
      ),
    ],
    metrics: chips('flagged', 'good'),
    scene: {
      entities: { material, matcher, model, answer: { ...answerBubble({ n: 10, marks: [...MARKS[10]] }), only: 'wide' }, board: board('flagged') },
      links: matchLinks,
      flows: matchFlows,
    },
  },
  {
    short: T('다 확인하면', 'Check them all'),
    chapter: 'tradeoff',
    title: T('다 확인하면 모두 찾지만 시간이 세 배 넘게 들어요', 'Checking everything catches it all, but takes over three times as long'),
    body: [
      T(
        `운영자가 ${DAY}개를 다 확인하면 틀린 답 ${WRONG.length}개를 모두 찾아요. 놓친 틀린 답은 ${ALL.missed}개예요.`,
        `If the owner checks all ${DAY}, all ${WRONG.length} wrong answers turn up, and none are missed.`,
      ),
      T(
        `대신 시간이 들어요. 답 하나를 확인하는 데 ${MINUTES_PER_ANSWER}분이 든다고 하면(예시), 다 확인하는 데 ${ALL.minutes}분, 걸린 답만 확인하면 ${FLG.minutes}분이에요. 하루 답이 ${fmt(BIG_DAY)}개인 쇼핑몰이면 다 확인하는 데 ${fmt(minutesFor('all', BIG_DAY))}분, ${Math.floor(minutesFor('all', BIG_DAY) / 60)}시간이 넘게 들어요. 걸린 답만 확인하면 ${fmt(minutesFor('flagged', BIG_DAY))}분이에요.`,
        `That takes time, though. Say checking one answer takes ${MINUTES_PER_ANSWER} minute (an example). Checking all of them takes ${ALL.minutes} minutes, and checking only the flagged ones takes ${FLG.minutes}. For a shop that gets ${fmt(BIG_DAY)} answers a day, checking them all takes ${fmt(minutesFor('all', BIG_DAY))} minutes, more than ${Math.floor(minutesFor('all', BIG_DAY) / 60)} hours, against ${fmt(minutesFor('flagged', BIG_DAY))} minutes for the flagged ones.`,
      ),
      T(
        '확인할 답을 줄이면 시간을 아끼는 대신 놓치는 틀린 답이 늘어요. 표에서 세 방법을 비교해 봐요.',
        'Checking fewer answers saves time, and more wrong answers get through. The table puts the three methods side by side.',
      ),
    ],
    forBuilders: T(
      '모든 답을 검토하는 대신 위험이 큰 답을 더 많이 뽑아 검토해요(위험 기반 표본 추출). 검토에 드는 시간과 놓친 오류의 영향을 비교해 비율을 정해요.',
      'Instead of reviewing everything, sample by risk. Set the balance by weighing review time against the impact of missed errors.',
    ),
    changes: [
      T(`- 자료 · ${MATCHER.ko} · 말풍선, 선과 흐름`, '- The material, matcher and bubble, with their lines and flows'),
      T(`~ 판(넓은 배치에만): ${DAY}칸 모두 결과 표시(틀림 ${nList(WRONG).ko}번)`, `~ Board (wide layout only): all ${DAY} cells shown (wrong: ${nList(WRONG).en})`),
      T(
        `+ 표: 확인에 드는 시간(${(['policy', 'flagged', 'all'] as const).map((m) => `${METHOD_NAME[m].ko} ${minutesFor(m)}분`).join(' · ')})`,
        `+ Table: time to check (${(['policy', 'flagged', 'all'] as const).map((m) => `${METHOD_NAME[m].en.toLowerCase()} ${minutesFor(m)} min`).join(' · ')})`,
      ),
      T(`~ 지표 칩: 확인한 답 ${ALL.checked} / ${DAY} · 놓친 틀린 답 ${ALL.missed}`, `~ Metric chips: answers checked ${ALL.checked} / ${DAY} · errors missed ${ALL.missed}`),
    ],
    metrics: chips('all'),
    // 출처 대조를 쓰지 않는 단계라 자료와 출처 대조를 치운다. 선 없이 남겨 두면 좁은 배치에서 무엇을 하는 물건인지 알기 어렵다
    scene: { entities: { model, table: timeTable, board: { ...board('all'), only: 'wide' } }, links: {}, flows: [] },
  },
  {
    short: T('함께 쓰기', 'Both'),
    chapter: 'insight',
    title: T('두 방법을 함께 써도 놓치는 답이 있어요', 'Even with both methods, one wrong answer remains'),
    body: [
      T(
        `운영자는 두 방법을 함께 썼어요. 규정 관련 답과 대조에 걸린 답을 합쳐 ${BOTH.checked}개를 확인하고, 1단계에서 찾은 16번까지 틀린 답 ${wrongs(checkedBy('both')).length}개를 찾아요.`,
        `The owner layered the two methods, checking both the policy answers and the flagged ones. That's ${BOTH.checked} answers, and it catches ${wrongs(checkedBy('both')).length} wrong ones, including answer 16 from step 1.`,
      ),
      T(
        `12번은 그래도 남아요. 고객이 금요일 오후 3시에 주문하면 언제 오는지 물었고, 챗봇은 배송 규칙을 맞게 인용한 뒤 월요일에 도착한다고 답했어요. 맞는 답은 화요일이에요. 출처 표시와 인용문이 모두 맞아서 이 답은 대조에 걸리지 않았어요.`,
        `Answer 12 still slips through. A customer asked when an order placed at 3\u00a0p.m. on Friday would arrive. The chatbot quoted the shipping rules correctly, then said it would arrive on Monday. The right answer is Tuesday. The citation and the quoted text were both right, so the matcher didn't flag it.`,
      ),
      T(
        '출처 대조는 글자가 자료에 있는지를 볼 뿐, 그 글로 답을 맞게 썼는지는 보지 않아요. 열두 번째 레슨처럼 풀이를 먼저 쓰게 하면 이런 계산 실수는 줄어요. 그림에는 놓친 답을 표시해 둘게요. 판에서 빨간 점선 테두리를 두른 칸이 운영자가 확인하지 않은 12번이에요.',
        "The matcher checks whether the letters are in the material, not whether the answer used them correctly. Having it write out the steps first, as in the twelfth lesson, cuts down on this kind of slip. The picture marks the missed answer: the dashed red outline on the board is answer 12, which the owner didn't check.",
      ),
    ],
    forBuilders: T(
      '인용이 맞아도 추론이나 계산은 틀릴 수 있어요. 계산은 도구에 맡기고(도구와 에이전트 모듈), 중요한 답은 LLM 채점이나 규칙으로 따로 확인해요(평가 모듈).',
      'Correct citations can still come with wrong reasoning or arithmetic. Hand calculations to a tool (the Tools and agents module), and check key answers separately with LLM grading or rules (the Evaluation module).',
    ),
    changes: [
      T('- 표', '- The table'),
      T(`+ 자료 · ${MATCHER.ko}, 자료 → ${MATCHER.ko}, 모델 → ${MATCHER.ko}: 답 · 출처 표시`, '+ Material and the matcher, material → matcher, model → matcher: answer and citations'),
      T(
        `+ 말풍선(넓은 배치에만): 12번 답(빨간 테두리, ${q(MARKS[12][0]).ko} 문장에 빨간 밑줄)`,
        `+ Bubble (wide layout only): answer 12 (red outline, ${q(MARKS[12][0]).en} underlined in red)`,
      ),
      T(
        `~ 판: 두 방법으로 확인한 ${BOTH.checked}칸 결과 표시, 대조에 걸린 칸에 빨간 점, 확인하지 않은 12번은 빨간 점선 테두리`,
        `~ Board: the ${BOTH.checked} combined cells shown, red dots on the flagged ones, and answer 12 (not checked) with a dashed red outline`,
      ),
      T(`~ 지표 칩: 확인한 답 ${BOTH.checked} / ${DAY} · 놓친 틀린 답 ${BOTH.missed}`, `~ Metric chips: answers checked ${BOTH.checked} / ${DAY} · errors missed ${BOTH.missed}`),
    ],
    metrics: chips('both'),
    scene: {
      entities: { material, matcher, model, answer: { ...answerBubble({ n: 12, marks: [...MARKS[12]] }), only: 'wide' }, board: board('both') },
      links: matchLinks,
      flows: [],
    },
  },
  {
    short: T('직접 물을 때', 'Asking yourself'),
    chapter: 'technique',
    title: T('챗봇에게 물을 때도 출처를 확인해요', 'When you ask a chatbot, check its sources too'),
    body: [
      T(
        `이번에는 쇼핑몰 밖 이야기예요. 내가 챗봇에게 무언가를 물을 때도 같은 방법을 쓸 수 있어요. 답을 받으면 어디서 나온 내용인지 물어요. 그림에서는 <b>${q(ASK_SOURCE.ask).ko}</b>라고 묻자 챗봇이 글 하나의 제목과 문단을 알려 줬어요.`,
        `This time the story leaves the shop. When you ask a chatbot something yourself, the same approach works: when you get an answer, ask where it came from. In the picture, you asked <b>${q(ASK_SOURCE.ask).en}</b> and the chatbot named an article and a paragraph.`,
      ),
      T(
        '다만 이렇게 받은 출처도 챗봇이 쓴 글이라, 네 번째 레슨에서 본 것처럼 지어낸 것일 수 있어요. 원문을 직접 열어 그 내용이 실제로 있는지 확인해요. 원문을 찾을 수 없으면 그 답은 아직 확인하지 못한 답이에요.',
        "A source you get this way is also text the chatbot wrote, so as the fourth lesson showed, it can be made up. Open the original yourself and check that the sentence is really there. If you can't find the original, that answer hasn't been checked yet.",
      ),
    ],
    forBuilders: T(
      '사용자 화면에 출처 링크를 보여 주면 사용자가 원문을 직접 확인할 수 있어요.',
      'Showing source links in the user interface lets users check the original themselves.',
    ),
    changes: [
      T(`- 자료 · ${MATCHER.ko} · 판 · 말풍선, 선과 흐름`, `- The material, matcher, board and bubble, with their lines and flows`),
      T('+ 휴대폰 "나", 말풍선 둘: 내 질문, 챗봇이 알려 준 출처', '+ A phone labeled "You", and two bubbles: your question and the source the chatbot named'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: {
        me,
        model,
        mine: bubble({ from: 'user', name: T('나', 'You'), text: ASK_SOURCE.ask, maxWidth: { wide: 270, tall: 400 }, at: FIRST }),
        answer: bubble({ from: 'ai', name: CHATBOT, text: ASK_SOURCE.answer, maxWidth: { wide: 270, tall: 400 }, at: SECOND }),
      },
      links: {},
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('답 확인하기', 'Checking answers'),
    body: [
      T(
        `정리해 볼게요. 운영자는 하루의 답 ${DAY}개 가운데 어느 답을 확인할지 정해야 했어요. 말투로는 맞는 답과 틀린 답을 구별할 수 없었어요. 그래서 답의 문장마다 근거가 된 자료의 이름을 출처 표시로 달게 했고, 출처 표시를 자료와 대조해서 확인할 답을 ${FLG.checked}개로 줄였어요.`,
        `To sum up, the shop owner had to decide which of the day's ${DAY} answers to check. Tone couldn't separate right answers from wrong ones. So the chatbot was told to cite the material behind each sentence, and the matcher matched those citations against the material letter by letter, cutting the answers to check down to ${FLG.checked}.`,
      ),
      T(
        `규정 관련 답만 확인했을 때 놓친 틀린 답은 ${POL.missed}개였고, 두 방법을 함께 쓰자 ${BOTH.missed}개로 줄었어요. 남은 12번처럼 인용문은 맞지만 답을 틀리게 쓴 경우는 대조에 걸리지 않아요. 챗봇에게 직접 물을 때도 출처를 묻고, 원문을 직접 열어 확인해요.`,
        `Checking only the policy answers missed ${POL.missed} wrong answers; layering the two methods brought that down to ${BOTH.missed}. An answer like 12, with the right quote but a wrong answer, doesn't get caught by matching letters. When you ask a chatbot yourself, ask for the source and open the original to check.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `이 레슨으로 프롬프트 잘 쓰기 모듈을 마쳤어요. 누구나 과정의 다음 레슨은 도구와 에이전트 모듈의 "${TOOL_USE.title.ko}"예요. 개발자 과정은 "${CHUNKING.title.ko}" 레슨으로 이어져요. 답을 내보내기 전에 사람이 확인할 곳은 안전 모듈의 "${HOW_MUCH.title.ko}"에서 다뤄요.`,
        `This lesson finishes the Asking well module. The next lesson on the Everyone path is "${TOOL_USE.title.en}" in the Tools and agents module. The Builders path continues with "${CHUNKING.title.en}." Where a person should check answers before they go out is covered in "${HOW_MUCH.title.en}" in the Safety module.`,
      ),
    },
    forBuilders: T(
      '출처 표시 → 자동 검증 → 위험도에 따른 사람 검토 순으로 확인 단계를 쌓아요.',
      'Layer them in this order: show sources, verify automatically, then human review based on risk.',
    ),
    changes: [
      T('- 휴대폰 "나" · 말풍선', '- The "You" phone and the bubbles'),
      T('+ 요약표: 말투 · 출처 표시 · 출처 대조 · 놓치는 답 · 직접 물을 때', "+ Panel: tone · citations · matcher · what's left · asking yourself"),
    ],
    metrics: chips(),
    scene: { entities: { model, panel: recap }, links: {}, flows: [] },
  },
]

export const checkingAnswers: Lesson = {
  id: 'checking-answers',
  title: T('답 확인하기', 'Checking answers'),
  summary: T(
    '챗봇이 하루 동안 낸 답 20개 가운데 일부가 틀렸어요. 말투로는 구별할 수 없는 틀린 답을 출처 표시와 출처 대조로 찾아내는 법과, 그래도 놓치는 답을 봐요.',
    "Follow a chatbot that gave 20 answers in a day. See how citations and a matcher pick out wrong answers that tone can't, and which ones still slip through.",
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'checked', label: T('확인한 답', 'Answers checked'), icon: 'pick' },
    { id: 'missed', label: T('놓친 틀린 답', 'Errors missed'), icon: 'alert' },
  ],
  legend: ['prompt', 'token', 'chunk'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written'), chunk: T('대조하는 자료', 'Material being matched') },
  goals: [
    { text: T('말투로는 맞는 답과 틀린 답을 구별할 수 없다는 것을 알아요', "Know that tone can't tell a right answer from a wrong one"), step: 3 },
    {
      text: T('답의 문장마다 근거가 된 자료의 이름(출처 표시)을 달게 하면, 자료에서 오지 않은 문장을 찾아낼 수 있다는 것을 알아요', "Know that having the chatbot cite the material behind each sentence lets you pick out sentences that didn't come from the material"),
      step: 5,
    },
    { text: T('프로그램으로 출처 표시를 자료와 대조하면 확인할 답을 줄일 수 있다는 것을 말할 수 있어요', 'Explain how a program that matches citations against the material, letter by letter, cuts down the answers to check'), step: 6 },
    {
      text: T('확인 방법을 함께 쓰면 틀린 답을 더 많이 찾지만, 인용문은 맞고 결론이 틀린 답은 놓칠 수 있다는 것을 알아요', 'Know that layering methods catches more, but an answer with the right quote and a wrong conclusion still gets through'),
      step: 8,
    },
    { text: T('챗봇에게 직접 물을 때도 출처를 묻고 원문을 직접 열어 확인할 수 있어요', 'When you ask a chatbot yourself, ask for the source and open the original to check it'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_14 = { POL, FLG, ALL, BOTH, NO_CITE, FLAGGED_RIGHT, MARKS, NEXT, NOTICES }
