// 12강: 생각할 시간 주기. 설계는 docs/lessons/12-room-to-think.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 12월 11일 금요일 오후 3시, 제주에 사는 고객이 배송 날짜를 묻는다. 챗봇은 바로 14일 월요일이라고 답했다(맞는 답은 16일 수요일).
// 설정 부분에 "답하기 전에 단계별로 풀이를 써요."를 넣자 챗봇 부분이 풀이 → 답으로 차고 답이 맞는다. 그 대신 늘어나는 기다림, 답을 먼저 쓰게 했을 때 생기는 일,
// 풀이를 고객에게 숨기는 법을 차례로 본다.
// 숫자는 예시다. 토큰 수, 테스트 질문의 결과, 말풍선의 글, 후보 막대는 lib/reasoning.ts에서 나온다. 맞힌 질문 칩은 판의 칸에서 센다.
import type { BarsEntity, BoardEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  askBurst,
  bubble,
  CUES,
  DATE_CANDIDATES,
  model as shopModel,
  packetsOf,
  PM,
  readBurst,
  readLink as shopReadLink,
  REASONING_TOKENS,
  resultsOf,
  s1,
  SHIPPING_RULES,
  SHORT,
  STORY,
  strip,
  T,
  TEST_SET,
  TOKENS,
  WAITS,
  WINDOW_NAME,
  WRITE_SPEED,
  type AnswerMode,
  type CueId,
} from '../lib'
import { nextLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const R = REASONING_TOKENS
const N = TEST_SET.length
/** 이름표 하나의 토큰 수(9강과 같다). 이 레슨의 띠는 부분이 셋(설정, 고객, 챗봇)이라 이름표도 셋이다 */
const TAG = TOKENS.tag
const TAGS = 3

/** 띠 제목의 합: 이름표 셋 + 배송 규칙 + 지시 + 질문 + 풀이 + 답 */
export const totalOf = ({ cue, reasoning, answer }: { cue?: CueId; reasoning: number; answer: number }) =>
  TAG * TAGS + R.rules + (cue ? CUES[cue].tokens : 0) + R.question + reasoning + answer

const NEXT = nextLessonMeta('room-to-think')!

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

/** 띠 구간의 이름(범례가 같은 이름을 쓴다) */
export const SEG_LABEL = {
  rules: T('배송 규칙', 'Shipping rules'),
  question: T('질문', 'Question'),
  reasoning: T('풀이', 'Reasoning'),
  answer: T('답', 'Answer'),
}
export const CUE_LABEL: Record<CueId, Text> = {
  steps: T('풀이 지시', 'Steps first'),
  answerFirst: T('답 먼저 지시', 'Answer first'),
  split: T('나눠 쓰기 지시', 'Hide steps'),
}

/** 띠 구간 위의 표시 */
export const MARK = {
  oneGo: T('한 번에', 'In one go'),
  hidden: T('숨김', 'Hidden'),
}

/** 판의 두 결과(4강의 근거, 지어냄 모양) */
export const RESULT_NAME = { right: T('맞음', 'Right'), wrong: T('틀림', 'Wrong') }
export const BOARD_TITLE = T(`테스트 질문 ${N}개`, `${N} test questions`)
/** 직접 해 보기 "풀이 쓰기" */
export const TOGGLE_LABEL = T('풀이 쓰기', 'Write the steps')

/** 바로 쓴 답의 틀린 날짜(말풍선의 빨간 밑줄) */
export const WRONG_DATE = T('14일 월요일', 'December 14, a Monday')

const tokensOf = (n: number) => T(`${n}토큰`, `${n} tokens`)
/** 칩과 스크린 리더용 글의 "9 / 10"(11강과 같은 형식) */
const OF = ' / '
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)

// ── 자리 ──────────────────────────────────────────────────
// 9강과 같은 무대다. 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다. 고객의 질문은 왼쪽 아래(넓은 배치만).
// 넓은 배치의 오른쪽 열에 범례 → 판, 후보 막대, 요약표 → 챗봇의 답을 쌓는다(가운데 그림이 좁아지지 않도록 왼쪽 열을 비운다).
// 좁은 배치는 카드가 모두 아래 줄에 쌓인다. 말풍선은 판보다 조금 위 칸에 두어, 한 줄 답이라도 늘 판 위에 온다(카드는 위 칸부터 쌓인다)

const AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-160, -10] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [160, 90] },
  phone: { wide: [-190, 240], tall: [-10, 200] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7] },
  answer: { wide: [7.6, 3.4], tall: [0.12, 8] },
  board: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  bars: { wide: [7.6, 1.7], tall: [0.12, 9.9] },
  panel: { wide: [7.4, 1.7], tall: [0.12, 9.9] },
}

// ── 판 ────────────────────────────────────────────────────

/** 테스트 질문 열 개의 판. 칸 이름과 결과는 lib/reasoning.ts의 표, 결과는 둘(맞음, 틀림) */
export const board = (mode: AnswerMode): BoardEntity => ({
  kind: 'board',
  title: BOARD_TITLE,
  cells: TEST_SET.map((t, i) => ({ label: t.label, result: resultsOf(mode)[i] === 'right' ? 'grounded' : 'made-up' })),
  results: ['grounded', 'made-up'],
  names: { grounded: RESULT_NAME.right, 'made-up': RESULT_NAME.wrong },
  // 좁은 배치에서는 말풍선과 함께 아래 줄에 쌓이므로 한 줄 열 칸으로 그린다(11강과 같다).
  // 넓은 배치는 오른쪽 열에 범례, 판, 말풍선을 함께 쌓으므로 큰 무대에서도 한 줄 열 칸이다
  slim: 'always',
  at: AT.board,
})
/** 맞힌 질문의 수: 판의 칸에서 센다(칩, 본문, 스크린 리더용 글이 같은 값) */
export const rightOn = (mode: AnswerMode) => board(mode).cells.filter((c) => c.result === 'grounded').length

const RIGHT = { direct: rightOn('direct'), reasoned: rightOn('reasoned'), answerFirst: rightOn('answerFirst') }

// ── 지표 ──────────────────────────────────────────────────
// 풀이, 맞힌 질문, 기다림(설계 4절). 좋아짐/나빠짐은 맞힌 질문(4, 8, 9단계)과 4단계의 기다림에만, 풀이 토큰에는 붙이지 않는다.
// 6단계의 기다림(1.3초)은 4단계(2.4초)보다 짧아도 바로 답할 때(0.7초)보다 길다. 좋아짐 색을 달면 "기다림만 늘어요"와 반대로 읽힌다

type Tone = 'good' | 'bad'
const chips = (o?: { reasoning: number; right: number; wait: number; rightTone?: Tone; waitTone?: Tone }): Metrics => ({
  reasoning: o ? { value: tokensOf(o.reasoning) } : null,
  right: o ? { value: `${o.right}${OF}${N}`, ...(o.rightTone ? { tone: o.rightTone } : {}) } : null,
  wait: o ? { value: T(`${s1(o.wait)}초`, `${s1(o.wait)} s`), ...(o.waitTone ? { tone: o.waitTone } : {}) } : null,
})
const DIRECT = { reasoning: 0, right: RIGHT.direct, wait: WAITS.direct }
const REASONED = { reasoning: R.reasoning, right: RIGHT.reasoned, wait: WAITS.reasoned }

// ── 그림 요소(id는 단계 사이에 유지한다) ───────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone }
const model = { ...shopModel, at: AT.model }

/** 고객의 질문. 좁은 배치에 답, 판과 함께 쌓으면 그림이 무대에 들지 않으므로 넓은 배치에만 둔다(9강과 같다. 질문은 본문에 적혀 있다) */
const ask = (text: Text): BubbleEntity => ({ ...bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 230, tall: 330 }, at: AT.ask }), only: 'wide' })

/**
 * 챗봇의 답. 풀이를 함께 보여 주는 단계(4, 6, 8, 7단계 켬)는 풀이와 답을 줄을 바꿔 한 말풍선에 쓴다.
 * live: 챗봇 부분을 채우는 흐름의 도착으로 글이 늘어난다(chatbot()이 정한다). bad면 빨간 테두리와 이름 줄의 "틀림"
 */
const reply = ({ text, live, bad = false, marks }: { text: Text; live?: BubbleEntity['live']; bad?: boolean; marks?: Text[] }): BubbleEntity => ({
  ...bubble({
    from: 'ai',
    name: bad ? T(`${CHATBOT.ko} · ${RESULT_NAME.wrong.ko}`, `${CHATBOT.en} · ${RESULT_NAME.wrong.en}`) : CHATBOT,
    text,
    maxWidth: { wide: 270, tall: 400 },
    at: AT.answer,
    ...(live ? { live } : {}),
  }),
  ...(bad ? { tone: 'bad' as const } : {}),
  ...(marks ? { marks: marks.map((m) => ({ text: m, tone: 'bad' as const })) } : {}),
})
const lines = (...t: Text[]) => T(t.map((x) => x.ko).join('\n'), t.map((x) => x.en).join('\n'))

/** 말풍선의 글: 바로 쓴 답, 풀이 뒤의 답, 답 먼저, 단계가 하나인 질문 */
export const BUBBLE = {
  wrong: STORY.wrong,
  reasoned: lines(STORY.reasoning, STORY.right),
  right: STORY.right,
  answerFirst: STORY.answerFirst,
  short: lines(SHORT.reasoning, SHORT.answer),
}

// ── 띠 ────────────────────────────────────────────────────
// 9강의 이름표 띠: 설정 부분(이름표, 배송 규칙, 지시), 고객 부분(이름표, 질문), 챗봇 부분(이름표, 풀이, 답).
// 지시는 설정과 같은 역할이라 한 단계 옅게(9강의 규칙과 같다), 풀이는 모델이 쓴 글이지만 고객에게 가는 답과 가르려고 옅게.
// 배송 규칙 구간의 바닥 길이는 모든 단계와 값에서 같다(엔진이 이 길이에서 띠 길이를 거꾸로 계산한다). 넓은 배치는 토큰마다 1.3,
// 좁은 배치는 209토큰 띠가 좁은 무대에서 모델에 닿지 않도록 0.65다. 지시, 질문, 답처럼 작은 구간은 최소 길이를 받아 수에 꼭 비례하지는 않는다.
// 좁은 배치의 0.7, 0.75, 0.8은 6단계(풀이 30)에서 맞지 않는다. 풀이 구간이 작은 구간에서 큰 구간으로 넘어가는 경계에서
// 엔진이 나누는 길이가 건너뛰어, 배송 규칙이 필요한 길이(42~48)가 되는 띠 길이가 없다

export const PER_TOKEN = { wide: 1.3, tall: 0.65 }
export const RULES_LENGTH = { wide: R.rules * PER_TOKEN.wide, tall: R.rules * PER_TOKEN.tall }

/** 이름표: 그 부분의 역할 색(9강과 같다) */
const tag = (id: string, role: StripSegment['role']): StripSegment => ({ id: `tag-${id}`, label: T('이름표', 'Tag'), size: TAG, role, tag: true })

type Fill = StripSegment['fill']
type SegMark = { mark?: Text }
const withMark = ({ seg: s, mark }: { seg: StripSegment; mark?: Text }): StripSegment => (mark ? { ...s, mark } : s)
/**
 * 띠 끝 오른쪽 위는 범례와 판이 놓인 오른쪽 열이고, 바로 위는 띠 앞쪽에서 나와 모델로 건너가는 읽기 선이 지난다.
 * 그래서 챗봇 부분의 표시는 넓은 배치에서 왼쪽으로, 한두 줄 위로 뻗는다. 띠 끝 구간의 표시는 두 줄 위다(왼쪽으로 뻗으면 앞 구간 위를 지난다)
 */
const leftMark = ({ seg: s, last }: { seg: StripSegment; last: boolean }): StripSegment =>
  s.mark ? { ...s, markSide: { wide: 'left', tall: 'right' }, markRow: { wide: last ? 2 : 1, tall: 0 } } : s

const seg = {
  rules: (mark?: Text) => withMark({ seg: { id: 'rules', label: SEG_LABEL.rules, size: R.rules, role: 'system' }, mark }),
  // 지시는 단계마다 다른 글이라 id를 나눈다. 지시가 바뀌면 옛 지시가 사라지고 새 지시가 불투명도로 들어온다(11강의 예시 구간)
  cue: (id: CueId): StripSegment => ({ id: `cue-${id}`, label: CUE_LABEL[id], size: CUES[id].tokens, role: 'system', tone: 'light', fadeIn: true }),
  question: (): StripSegment => ({ id: 'question', label: SEG_LABEL.question, size: R.question, role: 'user' }),
  reasoning: ({ size = R.reasoning, fill, mark }: { size?: number; fill?: Fill } & SegMark = {}): StripSegment =>
    withMark({ seg: { id: 'reasoning', label: SEG_LABEL.reasoning, size, role: 'model', tone: 'light', fadeIn: true, ...(fill ? { fill } : {}) }, mark }),
  answer: ({ size = R.answer, fill, mark }: { size?: number; fill?: Fill } & SegMark = {}): StripSegment =>
    withMark({ seg: { id: 'answer', label: SEG_LABEL.answer, size, role: 'model', ...(fill ? { fill } : {}) }, mark }),
}

/** 쓰기 흐름 두 가지의 이름: 풀이(think), 답(say). 7단계는 고른 값을 붙여 값을 바꾸면 처음부터 다시 쓴다 */
type FlowIds = { think: string; say: string; write: string; read: string }
const IDS: FlowIds = { think: 'think', say: 'say', write: 'write', read: 'read' }

/**
 * 모델이 받는 글. order: 챗봇 부분의 차례(direct = 답만, reasoned = 풀이 → 답, answerFirst = 답 → 풀이).
 * filling이면 풀이와 답이 쓰기 흐름을 따라 차오른다(아니면 다 쓴 상태)
 */
const windowStrip = ({
  cue,
  order,
  reasoning = R.reasoning,
  answer = R.answer,
  filling = false,
  ids = IDS,
  marks = {},
}: {
  cue?: CueId
  order: AnswerMode
  reasoning?: number
  answer?: number
  filling?: boolean
  ids?: FlowIds
  marks?: Partial<Record<'rules' | 'reasoning' | 'answer', Text>>
}): StripEntity => {
  const think = seg.reasoning({ size: reasoning, mark: marks.reasoning, ...(filling ? { fill: { flow: ids.think, pieces: packetsOf(reasoning) } } : {}) })
  const say = seg.answer({ size: answer, mark: marks.answer, ...(filling ? { fill: { flow: ids.say, pieces: packetsOf(answer) } } : {}) })
  const chatbot = (order === 'direct' ? [say] : order === 'reasoned' ? [think, say] : [say, think]).map((seg, i, all) => leftMark({ seg, last: i === all.length - 1 }))
  return {
    ...strip({
      name: WINDOW_NAME,
      segments: [tag('setup', 'system'), seg.rules(marks.rules), ...(cue ? [seg.cue(cue)] : []), tag('customer', 'user'), seg.question(), tag('chatbot', 'model'), ...chatbot],
      at: AT.window,
      legendAt: AT.legend,
      unit: T('토큰', ' tokens'),
    }),
    tagged: true,
    anchor: { id: 'rules', length: RULES_LENGTH },
  }
}

// ── 카드 ──────────────────────────────────────────────────

const candidates = (kind: 'direct' | 'reasoned'): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  title: T('날짜 토큰 후보', 'Date token candidates'),
  items: DATE_CANDIDATES[kind].map((c) => ({ label: c.label, p: c.pct / 100, text: T(`${c.pct}%`, `${c.pct}%`) })),
  picked: 0,
  at: AT.bars,
})

/** 2단계: 배송 규칙 셋을 줄여 적은 표 */
const rulesPanel: PanelEntity = {
  kind: 'panel',
  title: SEG_LABEL.rules,
  lines: [
    { label: T('보내는 날', 'Ships'), value: T('2시 지나면 다음 영업일', `After ${PM(2)}, next business day`), word: true },
    { label: T('도착', 'Arrives'), value: T('다음 날, 일요일 빼고', 'Next day, not on Sunday'), word: true },
    { label: T('제주', 'Jeju'), value: T('하루 더', 'One extra day'), word: true },
  ],
  width: { wide: 290, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

/** 10단계 요약표 */
const recap: PanelEntity = {
  kind: 'panel',
  title: T('생각할 시간 주기', 'Giving it room to think'),
  lines: [
    { label: T('바로 답하면', 'Right away'), value: T('날짜 하나에 규칙 셋', 'All three rules, one token'), word: true },
    { label: T('풀이', 'Reasoning'), value: T('쓴 풀이가 다음 토큰의 재료', 'Steps feed the next token'), word: true },
    { label: T('순서', 'Order'), value: T('풀이 먼저, 답은 나중', 'Steps first, answer last'), word: true },
    { label: T('쓸 때', 'Use it for'), value: T('단계가 많은 질문', 'Questions with many steps'), word: true },
    { label: T('대가', 'Trade-off'), value: T(`기다림 ${s1(WAITS.direct)}초 → ${s1(WAITS.reasoned)}초`, `Wait ${s1(WAITS.direct)} s → ${s1(WAITS.reasoned)} s`), strong: true },
  ],
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 고객의 휴대폰에서 띠의 고객 부분(질문 구간)으로 */
const askLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label: T('질문', 'question'),
  labelOnly: 'wide',
}

/** 받는 글 전체를 읽는다(9, 11강의 선) */
const readLink: Link = { ...shopReadLink(), shortLabel: T('읽기', 'read'), labelSnug: true, fromAnchor: { wide: { roof: 0.15 }, tall: { roof: 0.3 } }, toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.3 } }, over: { wide: 28, tall: 30 } }
/**
 * 2, 3단계(이어 쓰기 선이 없는 단계)의 읽기 선. 좁은 배치에서 지붕에 바짝 붙여 건너간다. 그래야 3단계 답 위의 "한 번에" 표시를
 * 넘어가지 않고, 이름이 띠 아래 빈 곳에 든다. 이어 쓰기 선이 있는 단계는 이름이 그 선을 피하도록 30만큼 높이 건너간다
 */
const readLinkLow: Link = { ...readLink, over: { wide: 28, tall: 0 } }

/**
 * 모델이 챗봇 부분을 이어 쓴다(9강 4단계의 선. 지붕 위로 건너간다). 선은 챗봇 부분의 마지막 구간, 새 토큰이 붙는 끝에 내려앉는다.
 * 그 구간은 대개 답이고, 답을 먼저 쓰는 8단계는 뒤에 붙는 풀이다. 9단계의 표시("숨김")는 풀이 위에 서서 선(답에 내려앉는다)과 겹치지 않는다.
 * 짧은 이름 "쓰기"는 넓은 배치의 작은 무대(1024, 1280 화면)에서 긴 이름이 들 자리가 없을 때 쓴다
 */
const fillLinkTo = (segment: 'answer' | 'reasoning'): Link => ({
  from: 'model',
  to: 'window',
  fromAnchor: { roof: 0.72 },
  toAnchor: { segment },
  over: { wide: 40, tall: 8 },
  label: T('이어 쓰기', 'continues'),
  shortLabel: T('쓰기', 'writes'),
})
const fillLink = fillLinkTo('answer')

/** 5단계: 쓴 풀이를 다음 토큰을 쓸 때 다시 읽는다 */
const rereadLink: Link = {
  from: 'window',
  to: 'model',
  fromAnchor: { segment: 'reasoning' },
  toAnchor: { roof: 0.6 },
  over: { wide: 40, tall: 18 },
  label: T('다시 읽기', 'read again'),
}

/** 모델에서 고객의 휴대폰으로(9강과 같은 자리) */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

/** 챗봇 부분을 채우는 쓰기 묶음의 패킷 간격(9강 4단계와 같다) */
const FILL_GAP = 34
const fillBurst = ({ id, tokens, after }: { id: string; tokens: number; after: string }): Flow => ({ id, route: ['fill'], kind: 'token', mode: 'burst', count: packetsOf(tokens), gap: FILL_GAP, after })

type Chatbot = { flows: Flow[]; live: NonNullable<BubbleEntity['live']> }

/**
 * 질문 → 읽기 → 챗봇 부분 채우기(order의 차례) → 고객 화면. hidden이면(9단계) 풀이를 다 쓴 뒤에 답만 고객 화면으로 간다.
 * 말풍선은 챗봇 부분을 채우는 흐름 가운데 고객에게 보이는 구간이 도착할 때 글을 늘린다(live.over = 그 조각 수, 단어는 비례로).
 * 그래서 띠와 말풍선이 어느 언어와 배치에서든 함께 끝난다(한국어는 단어가 영어의 절반쯤이라 단어 하나에 패킷 하나면 먼저 끝났다).
 * 휴대폰으로 가는 쓰기 묶음은 보이는 구간을 채우는 묶음과 같은 수와 간격으로 같은 때에 떠난다
 */
const chatbot = ({
  order,
  reasoning = R.reasoning,
  answer = R.answer,
  hidden = false,
  ids = IDS,
  asked = true,
}: {
  order: AnswerMode
  reasoning?: number
  answer?: number
  hidden?: boolean
  ids?: FlowIds
  asked?: boolean
}): Chatbot => {
  const read: Flow = { ...readBurst(10), id: ids.read, ...(asked ? { after: 'ask' } : {}) }
  const think = fillBurst({ id: ids.think, tokens: reasoning, after: order === 'answerFirst' ? ids.say : ids.read })
  const say = fillBurst({ id: ids.say, tokens: answer, after: order === 'reasoned' ? ids.think : ids.read })
  const fills = order === 'direct' ? [say] : order === 'reasoned' ? [think, say] : [say, think]
  const shown = order === 'direct' || hidden ? [say] : fills
  const pieces = shown.reduce((n, f) => n + (f.count ?? 0), 0)
  const write: Flow = { id: ids.write, route: ['write'], kind: 'token', mode: 'burst', count: pieces, gap: FILL_GAP, ...(shown[0].after ? { after: shown[0].after } : {}) }
  return { flows: [...(asked ? [askBurst(4)] : []), read, ...fills, write], live: { flow: shown.map((f) => f.id), from: 0, over: pieces } }
}

const askLinks = { ask: askLink, read: readLink, fill: fillLink, write: writeLink }

/** 단계마다 챗봇 부분과 말풍선의 흐름 */
const BOT = {
  direct: chatbot({ order: 'direct' }),
  reasoned: chatbot({ order: 'reasoned' }),
  short: chatbot({ order: 'reasoned', reasoning: R.shortReasoning, answer: R.shortAnswer }),
  answerFirst: chatbot({ order: 'answerFirst' }),
  hidden: chatbot({ order: 'reasoned', hidden: true }),
}

// ── 7단계: 풀이 쓰기 ──────────────────────────────────────

export const reasoningView = (value: ControlValue) => {
  const on = value === true || value === 'true'
  // 흐름 id에 고른 값을 넣는다. 그래서 값을 바꾸면 읽기와 쓰기가 처음부터 다시 흐르고 말풍선도 처음부터 쓴다
  const v = on ? 'on' : 'off'
  const ids: FlowIds = { think: `think-${v}`, say: `say-${v}`, write: `write-${v}`, read: `read-${v}` }
  const order: AnswerMode = on ? 'reasoned' : 'direct'
  const text = on ? BUBBLE.reasoned : BUBBLE.wrong
  const bot = chatbot({ order, ids, asked: false })
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(STORY.ask),
      window: windowStrip({ cue: on ? 'steps' : undefined, order, filling: true, ids }),
      model,
      answer: reply({ text, live: bot.live, bad: !on, marks: on ? undefined : [WRONG_DATE] }),
      board: board(order),
    },
    links: { read: readLink, fill: fillLink, write: writeLink },
    flows: bot.flows,
  }
  const c = on ? REASONED : DIRECT
  const announce = T(
    `풀이 쓰기 ${on ? '켬' : '끔'}. 맞힌 질문 ${c.right}${OF}${N}, 풀이 ${c.reasoning}토큰, 기다림 ${s1(c.wait)}초.`,
    `Write the steps ${on ? 'on' : 'off'}. Questions right ${c.right}${OF}${N}, reasoning ${c.reasoning} tokens, wait ${s1(c.wait)} s.`,
  )
  return { scene, metrics: chips(c), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const RULE_1 = SHIPPING_RULES[0]
const RULE_2 = SHIPPING_RULES[1]
const RULE_3 = SHIPPING_RULES[2]
const W = WAITS
const TOTAL = {
  direct: totalOf({ reasoning: 0, answer: R.answer }),
  reasoned: totalOf({ cue: 'steps', reasoning: R.reasoning, answer: R.answer }),
  short: totalOf({ cue: 'steps', reasoning: R.shortReasoning, answer: R.shortAnswer }),
  answerFirst: totalOf({ cue: 'answerFirst', reasoning: R.reasoning, answer: R.answer }),
  split: totalOf({ cue: 'split', reasoning: R.reasoning, answer: R.answer }),
}
/** 풀이를 먼저 써서 새로 맞힌 질문의 수(6~9번) */
const FIXED = RIGHT.reasoned - RIGHT.direct

const steps: Step[] = [
  {
    short: T('바로 답함', 'Right away'),
    chapter: 'problem',
    title: T('챗봇이 배송 날짜를 바로 답했다가 틀렸어요', 'The chatbot gave a delivery date right away, and it was wrong'),
    body: [
      T(
        `지난 레슨들에 나온 그 쇼핑몰이에요. 12월 11일 금요일 오후 3시, 제주에 사는 고객이 챗봇에게 물었어요. <b>${q(STORY.ask).ko}</b> 챗봇은 곧바로 <b>${q(STORY.wrong).ko}</b>라고 답했어요. 맞는 답은 12월 16일 수요일이에요.`,
        `Back to the same online shop. At ${PM(3)} on Friday, December 11, a customer who lives in Jeju asked the chatbot, <b>${q(STORY.ask).en}</b> The chatbot answered right away: <b>${q(STORY.wrong).en}</b> The right answer is December 16, a Wednesday.`,
      ),
      T(
        `그림의 띠는 모델이 받는 글이에요. 설정 부분에는 쇼핑몰 안내 가운데 배송 규칙 ${R.rules}토큰만, 고객 부분에는 질문 ${R.question}토큰을 그렸어요. 모델은 토큰을 하나 쓸 때마다 모델이 받는 글 끝에 붙이기 때문에, 챗봇 부분에는 모델이 쓴 답 ${R.answer}토큰이 차올라요. 말풍선의 빨간 밑줄은 틀린 날짜예요.`,
        `The strip in the picture is the model input. The setup part shows only the ${R.rules} tokens of shipping rules from the shop notes, and the customer part shows the ${R.question}-token question. The model adds each token it writes to the end of the model input as it goes, so the chatbot part fills up with the ${R.answer} tokens of the answer. The red underline in the bubble marks the wrong date.`,
      ),
      T(
        `운영자는 네 번째 레슨에서처럼 테스트 질문 ${N}개를 정해 두고 챗봇을 고칠 때마다 다시 물어요. 이번에는 ${N}개 가운데 ${RIGHT.direct}개만 맞았어요. 그림의 판에서 체크 표시가 맞힌 질문, 빨간 세모가 틀린 질문이에요. 틀린 다섯 개는 모두 배송 날짜를 계산해야 하는 질문이었어요. 숫자는 모두 설명을 위한 예시예요.`,
        `As in the fourth lesson, the shop owner keeps a set of ${N} test questions and asks them again after every change to the chatbot. This time only ${RIGHT.direct} of the ${N} came back right. On the board, a check mark is a question answered right and a red triangle is one answered wrong. Every wrong one asked for a delivery date that had to be worked out. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 고객의 휴대폰 · 모델', "+ The customer's phone · model"),
      T(`+ 말풍선: 고객의 질문, 챗봇의 답(빨간 테두리, "${WRONG_DATE.ko}"에 빨간 밑줄)`, `+ Bubbles: the customer's question, and the chatbot's answer (red outline, "${WRONG_DATE.en}" underlined in red)`),
      T(
        `+ 띠(모델이 받는 글): 설정 부분 배송 규칙 ${R.rules} · 고객 부분 질문 ${R.question} · 챗봇 부분 답 ${R.answer}, 이름표 ${TAG}×${TAGS}, 모두 ${TOTAL.direct}토큰`,
        `+ The strip (model input): setup part, shipping rules ${R.rules} · customer part, question ${R.question} · chatbot part, answer ${R.answer}, tags ${TAG}×${TAGS}, ${TOTAL.direct} tokens in all`,
      ),
      T(`+ 판: 테스트 질문 ${N}개(맞음 ${RIGHT.direct} · 틀림 ${N - RIGHT.direct})`, `+ Board: ${N} test questions (right ${RIGHT.direct} · wrong ${N - RIGHT.direct})`),
      T('+ 휴대폰 → 띠: 질문, 띠 → 모델: 읽기, 모델 → 챗봇 부분: 이어 쓰기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: question, strip → model: read, model → chatbot part: continues, model → phone: answer tokens'),
    ],
    metrics: chips(DIRECT),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ order: 'direct', filling: true }),
        model,
        answer: reply({ text: BUBBLE.wrong, live: BOT.direct.live, bad: true, marks: [WRONG_DATE] }),
        board: board('direct'),
      },
      links: askLinks,
      flows: BOT.direct.flows,
    },
  },
  {
    short: T('거쳐야 할 단계', 'Steps to take'),
    chapter: 'setup',
    title: T('이 답을 내려면 규칙 셋을 차례로 거쳐야 해요', 'This answer has to go through all three rules in order'),
    body: [
      T(
        `설정 부분의 배송 규칙은 세 줄이에요. <b>${q(RULE_1).ko}</b> <b>${q(RULE_2).ko}</b> <b>${q(RULE_3).ko}</b> 그림의 표에 세 줄을 줄여 적었어요.`,
        `The shipping rules in the setup part are three lines: <b>${q(RULE_1).en}</b> <b>${q(RULE_2).en}</b> <b>${q(RULE_3).en}</b> The table in the picture sums up all three.`,
      ),
      T(
        '맞는 날짜를 구하려면 이 규칙을 차례로 거쳐야 해요. 금요일 오후 3시는 2시가 지났으니 다음 영업일인 월요일 14일에 보내요. 보낸 다음 날인 화요일 15일에 도착하고, 제주라 하루를 더하면 수요일 16일이에요. 이 레슨에서는 답을 내기까지 이렇게 하나씩 거치는 계산을 단계라고 부를게요. 이 질문은 거쳐야 할 단계가 셋이에요.',
        `Getting to the right date means going through these rules in order. Friday at ${PM(3)} is past the ${PM(2)} cutoff, so it ships the next business day, Monday the 14th. It arrives the day after, Tuesday the 15th, and Jeju adds one more day, which makes Wednesday the 16th. This lesson calls each of these moves a step. This question takes three steps.`,
      ),
      T(
        '규칙은 설정 부분에 다 있었어요. 네 번째 레슨처럼 안내에 없는 것을 물은 질문도 아니고, 열 번째 레슨처럼 부탁에서 정보가 빠진 질문도 아니에요. 챗봇은 규칙 셋을 이어서 계산하다가 틀렸어요.',
        "The rules were all in the setup part. This isn't like the fourth lesson, where the question asked about something missing from the notes, or the tenth lesson, where the request left information out. Where the chatbot went wrong was in chaining the three rules together.",
      ),
    ],
    forBuilders: T(
      '모르는 사실은 검색으로 채우고, 계산이 필요한 질문은 풀이를 쓰게 하거나 코드로 계산해요. 날짜 계산처럼 규칙이 정해진 계산은 코드(도구)로 하는 것이 가장 확실해요(도구와 에이전트 모듈).',
      'Missing facts call for search; questions that need working out call for reasoning or code. A fixed calculation like a date is most reliable done in code, as a tool (the Tools and agents module).',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '- The phone, bubbles and board, and the phone → strip, continues and model → phone lines'),
      T('+ 표: 배송 규칙(보내는 날 · 도착 · 제주)', '+ Table: shipping rules (ships · arrives · Jeju)'),
    ],
    metrics: chips(DIRECT),
    scene: {
      entities: { window: windowStrip({ order: 'direct' }), model, panel: rulesPanel },
      links: { read: readLinkLow },
      flows: [],
    },
  },
  {
    short: T('한 토큰에', 'In one token'),
    chapter: 'insight',
    title: T('바로 답하면 날짜 토큰 하나로 계산을 다 끝내야 해요', 'Answering right away packs all the work into one date token'),
    body: [
      T(
        `일곱 번째 레슨에서 본 대로, 모델이 토큰 하나를 쓸 때 하는 계산의 양은 정해져 있어요. 어려운 토큰이라고 계산을 더 하지는 않아요. 그래서 바로 답하면 "12월" 다음의 날짜 토큰 하나에 규칙 셋을 거친 결과를 담아야 해요. 띠에서 답 위의 "${MARK.oneGo.ko}" 표시가 그 뜻이에요.`,
        `As the seventh lesson showed, the model does a fixed amount of calculation for each token it writes. A hard token doesn't get any extra. Answering right away means the single date token after "December" has to carry the result of all three rules. That's what the label "${MARK.oneGo.en}" on the answer in the strip means.`,
      ),
      T(
        `후보 막대는 모델이 그 자리에 올 토큰 후보마다 매긴 확률이에요. "${DATE_CANDIDATES.direct[0].label.ko}" 토큰이 ${DATE_CANDIDATES.direct[0].pct}%, "${DATE_CANDIDATES.direct[1].label.ko}" 토큰이 ${DATE_CANDIDATES.direct[1].pct}%, "${DATE_CANDIDATES.direct[2].label.ko}" 토큰이 ${DATE_CANDIDATES.direct[2].pct}%이고, 맞는 "${DATE_CANDIDATES.direct[3].label.ko}" 토큰은 ${DATE_CANDIDATES.direct[3].pct}%로 넷째예요. 챗봇은 가장 높은 "${DATE_CANDIDATES.direct[0].label.ko}" 토큰을 뽑았어요.`,
        `The bars are the likelihoods the model gave each candidate for that spot. "${DATE_CANDIDATES.direct[0].label.en}" is at ${DATE_CANDIDATES.direct[0].pct}%, "${DATE_CANDIDATES.direct[1].label.en}" at ${DATE_CANDIDATES.direct[1].pct}% and "${DATE_CANDIDATES.direct[2].label.en}" at ${DATE_CANDIDATES.direct[2].pct}%, while the right one, "${DATE_CANDIDATES.direct[3].label.en}," comes fourth at ${DATE_CANDIDATES.direct[3].pct}%. The chatbot picked the top one, "${DATE_CANDIDATES.direct[0].label.en}."`,
      ),
      T(
        '14일은 규칙 하나만 거친 날짜예요. 금요일 오후의 다음 영업일이 월요일 14일이니까요. 토큰 하나로 계산을 다 하기 어려우면, 모델은 열 번째 레슨에서 빠진 정보를 채울 때처럼 학습한 글에서 흔히 본 쪽이나 계산을 덜 한 쪽을 고르기 쉬워요.',
        'The 14th is the date you get after only one rule, since the next business day after Friday afternoon is Monday the 14th. When one token has to carry too much of the work, the model tends to fall back on what it has seen most often, or on a half-finished answer, as with the gaps in the tenth lesson.',
      ),
    ],
    forBuilders: T(
      '트랜스포머는 토큰마다 정해진 깊이만큼만 계산해요(일곱 번째 레슨). 여러 단계의 추론을 토큰 하나에 압축하기 어렵다는 점이 생각의 사슬(chain-of-thought, CoT)이 통하는 이유로 꼽혀요.',
      'A transformer does a fixed depth of computation per token (the seventh lesson). The difficulty of packing multi-step reasoning into one token is one of the explanations for why chain-of-thought works.',
    ),
    changes: [
      T('- 표', '- The table'),
      T(`+ 띠: 답에 표시 "${MARK.oneGo.ko}"`, `+ The strip: the label "${MARK.oneGo.en}" on the answer`),
      T(
        `+ 후보 막대: 날짜 토큰 후보(${DATE_CANDIDATES.direct.map((c) => `${c.label.ko} ${c.pct}%`).join(' · ')}, 뽑힌 것 ${DATE_CANDIDATES.direct[0].label.ko})`,
        `+ Bars: date token candidates (${DATE_CANDIDATES.direct.map((c) => `${c.label.en} ${c.pct}%`).join(' · ')}; picked: ${DATE_CANDIDATES.direct[0].label.en})`,
      ),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a read bundle'),
    ],
    metrics: chips(DIRECT),
    scene: {
      entities: { window: windowStrip({ order: 'direct', marks: { answer: MARK.oneGo } }), model, bars: candidates('direct') },
      links: { read: readLinkLow },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('풀이 먼저', 'Steps first'),
    chapter: 'technique',
    title: T('답하기 전에 풀이를 쓰게 해요', 'Have it write out the steps before answering'),
    body: [
      T(
        `운영자는 설정 부분에 한 줄을 더했어요. <b>${q(CUES.steps.text).ko}</b> 띠에서 배송 규칙 뒤의 옅은 구간이 이 지시 ${CUES.steps.tokens}토큰이에요. 이 레슨에서는 답 앞에 단계별로 쓰는 글을 <span class="term">풀이</span>라고 부를게요. 레슨 제목이 "생각할 시간 주기"인 것은 답을 쓰기 전에 풀이를 쓸 시간을 주기 때문이에요.`,
        `The shop owner added one line to the setup part: <b>${q(CUES.steps.text).en}</b> In the strip, it's the pale section after the shipping rules, ${CUES.steps.tokens} tokens long. This lesson calls the step-by-step text written before the answer the <span class="term">reasoning</span>. The "room to think" in the lesson title is room for that reasoning, ahead of the answer.`,
      ),
      T(
        `이번에는 챗봇 부분이 풀이 ${R.reasoning}토큰으로 먼저 차고, 답 ${R.answer}토큰이 그 뒤를 이어요. 말풍선에도 풀이가 먼저 나오고 마지막 줄에 답이 와요. 답의 날짜도 맞아요. <b>${q(STORY.right).ko}</b>`,
        `This time the chatbot part fills with ${R.reasoning} tokens of reasoning first, and the ${R.answer}-token answer follows. The bubble shows the reasoning first too, with the answer on the last line, and the date is right: <b>${q(STORY.right).en}</b>`,
      ),
      T(
        `운영자가 테스트 질문을 다시 물어보니 챗봇은 ${N}개 가운데 ${RIGHT.reasoned}개를 맞혔어요. 바로 답할 때 틀린 ${N - RIGHT.direct}개 가운데 ${FIXED}개가 이번에는 맞았어요.`,
        `The owner asked the test questions again, and the chatbot got ${RIGHT.reasoned} of the ${N} right. ${FIXED} of the ${N - RIGHT.direct} it missed when answering right away are right this time.`,
      ),
    ],
    forBuilders: T(
      '"단계별로 생각해 봐" 같은 지시만 넣어도 모델이 풀이를 쓰게 할 수 있어요(제로샷 CoT). 풀이가 든 예시를 보여 주는 퓨샷 CoT도 있어요(지난 레슨).',
      'An instruction like "think step by step" can draw out a chain of thought (zero-shot CoT). You can also show worked examples with the reasoning written out (few-shot CoT, from the last lesson).',
    ),
    changes: [
      T('- 후보 막대, 띠의 표시', '- The bars, and the label in the strip'),
      T('+ 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '+ The phone, bubbles and board, and the phone → strip, continues and model → phone lines'),
      T(
        `~ 띠: 설정 부분에 풀이 지시 ${CUES.steps.tokens}, 챗봇 부분에 풀이 ${R.reasoning}(옅은 보라) → 답 ${R.answer}, 모두 ${TOTAL.reasoned}토큰`,
        `~ The strip: the steps-first instruction (${CUES.steps.tokens}) in the setup part, reasoning ${R.reasoning} (pale purple) → answer ${R.answer} in the chatbot part, ${TOTAL.reasoned} tokens in all`,
      ),
      T('~ 말풍선: 풀이 뒤에 답 16일(맞음)', '~ Bubble: the reasoning, then the answer, the 16th (right)'),
      T(`~ 판: 맞음 ${RIGHT.reasoned} · 틀림 ${N - RIGHT.reasoned}`, `~ Board: right ${RIGHT.reasoned} · wrong ${N - RIGHT.reasoned}`),
      T(
        `~ 지표 칩: 풀이 ${R.reasoning}토큰 · 맞힌 질문 ${RIGHT.reasoned} / ${N}(좋아짐) · 기다림 ${s1(W.reasoned)}초(나빠짐)`,
        `~ Metric chips: reasoning ${R.reasoning} tokens · questions right ${RIGHT.reasoned} / ${N} (better) · wait ${s1(W.reasoned)} s (worse)`,
      ),
    ],
    metrics: chips({ ...REASONED, rightTone: 'good', waitTone: 'bad' }),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ cue: 'steps', order: 'reasoned', filling: true }),
        model,
        answer: reply({ text: BUBBLE.reasoned, live: BOT.reasoned.live }),
        board: board('reasoned'),
      },
      links: askLinks,
      flows: BOT.reasoned.flows,
    },
  },
  {
    short: T('쓴 풀이', 'Written steps'),
    chapter: 'insight',
    title: T('쓴 풀이가 다음 토큰의 재료가 돼요', 'The written steps feed the next token'),
    body: [
      T(
        '첫 레슨에서 본 대로, 모델은 쓴 토큰을 모델이 받는 글 끝에 붙이고 다음 토큰을 쓸 때 그 글을 다시 읽어요. 풀이도 똑같이 붙어요. 띠의 풀이 구간에서 모델로 건너가는 선은 모델이 풀이를 다시 읽는다는 뜻이에요.',
        "As the first lesson showed, the model adds each token it writes to the end of the model input and reads that text again when it writes the next token. The reasoning gets added the same way. In the picture, the line from the reasoning in the strip over to the model is that second read.",
      ),
      T(
        `날짜 토큰을 쓸 차례가 오면, 모델이 받는 글에는 이미 "월요일 14일에 보내고", "화요일 15일에 도착해요" 같은 글이 있어요. 그래서 날짜 토큰을 쓸 때는 남은 한 단계, 곧 제주라서 하루를 더하는 계산만 하면 돼요. 후보 막대에서 "${DATE_CANDIDATES.reasoned[0].label.ko}" 토큰이 ${DATE_CANDIDATES.reasoned[0].pct}%예요.`,
        `By the time the date token comes up, the model input already has text like "ships Monday the 14th" and "arrives Tuesday the 15th." All the date token has left to do is the last step: add one day for Jeju. In the bars, "${DATE_CANDIDATES.reasoned[0].label.en}" is at ${DATE_CANDIDATES.reasoned[0].pct}%.`,
      ),
      T(
        '풀이를 쓰면, 바로 답할 때 토큰 하나에 몰아서 하던 계산을 여러 토큰에 나눠서 해요. 토큰 하나가 하는 계산의 양은 그대로이고, 계산을 나눠 맡을 토큰이 늘었어요.',
        'The work that was crammed into one token when answering right away is now spread across many tokens. Each token still gets the same amount of calculation. There are more tokens to share it.',
      ),
    ],
    forBuilders: T(
      '풀이 토큰은 다음 토큰의 맥락이 돼요. 다만 쓴 풀이가 모델 안에서 실제로 일어난 계산을 그대로 보여 준다는 보장은 없어요(충실성 문제).',
      "Reasoning tokens become context for the tokens after them. There's no guarantee, though, that the written reasoning faithfully shows the computation that actually happened inside the model (the faithfulness problem).",
    ),
    changes: [
      T(
        '- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 한꺼번에 읽기 선, 이어 쓰기 선, 모델 → 휴대폰 선',
        '- The phone, bubbles and board, and the phone → strip, read all at once, continues and model → phone lines',
      ),
      T('+ 띠의 풀이 → 모델: 다시 읽기(위로 건너가는 선)', '+ Reasoning in the strip → model: read again (a line over the top)'),
      T(
        `+ 후보 막대: 풀이를 쓴 뒤의 날짜 토큰 후보(${DATE_CANDIDATES.reasoned.map((c) => `${c.label.ko} ${c.pct}%`).join(' · ')}, 뽑힌 것 ${DATE_CANDIDATES.reasoned[0].label.ko})`,
        `+ Bars: date token candidates after the reasoning (${DATE_CANDIDATES.reasoned.map((c) => `${c.label.en} ${c.pct}%`).join(' · ')}; picked: ${DATE_CANDIDATES.reasoned[0].label.en})`,
      ),
    ],
    metrics: chips(REASONED),
    scene: {
      entities: { window: windowStrip({ cue: 'steps', order: 'reasoned' }), model, bars: candidates('reasoned') },
      links: { reread: rereadLink },
      flows: [{ ...readBurst(8), id: 'reread', route: ['reread'] }],
    },
  },
  {
    short: T('짧은 질문', 'Short question'),
    chapter: 'tradeoff',
    title: T('거쳐야 할 단계가 하나면 기다림만 늘어요', 'For a one-step question, reasoning only adds to the wait'),
    body: [
      T(
        `풀이를 쓰는 데는 시간이 들어요. 첫 레슨에서 본 대로 모델은 1초에 ${WRITE_SPEED}토큰쯤 쓰니, 풀이 ${R.reasoning}토큰을 쓰는 동안 고객은 기다려요. 제주 고객의 질문은 답이 다 나오기까지 ${s1(W.direct)}초이던 기다림이 ${s1(W.reasoned)}초가 됐어요.`,
        `Reasoning takes time. As the first lesson showed, the model writes about ${WRITE_SPEED} tokens a second, so the customer waits while it writes ${R.reasoning} tokens of reasoning. For the question in this story, the wait for the full answer went from ${s1(W.direct)} seconds to ${s1(W.reasoned)}.`,
      ),
      T(
        `거쳐야 할 단계가 하나인 질문도 있어요. 1번 테스트 질문은 교환을 어디서 신청하는지 물어요. <b>${q(SHORT.ask).ko}</b> 쇼핑몰 안내에서 한 줄만 찾으면 되는 질문이라 바로 답해도 맞았어요.`,
        `Some questions take only one step. Test question 1 asks where to request an exchange: <b>${q(SHORT.ask).en}</b> Answering it means finding one line in the shop notes, so the chatbot got it right even without reasoning.`,
      ),
      T(
        `풀이 지시가 있으면 챗봇은 이 질문에도 풀이 ${R.shortReasoning}토큰을 먼저 써요. 그림의 말풍선과 띠의 챗봇 부분에서 볼 수 있어요. 답은 그대로 맞고, 기다림만 ${s1(W.shortDirect)}초에서 ${s1(W.shortReasoned)}초로 늘었어요.`,
        `With the steps-first instruction in place, the chatbot writes ${R.shortReasoning} tokens of reasoning for this question too. That's the bubble and the chatbot part in the picture. The answer is still right, and the wait went from ${s1(W.shortDirect)} seconds to ${s1(W.shortReasoned)}.`,
      ),
    ],
    forBuilders: T(
      '출력 토큰은 입력 토큰보다 느리고 비싸요. 추론이 필요한 요청에만 풀이를 켜도록 라우팅하거나, 추론 예산(생각 토큰 상한)을 정해 둬요.',
      'Output tokens are slower and pricier than input tokens. Route only the requests that need reasoning to it, or set a reasoning budget (a cap on thinking tokens).',
    ),
    changes: [
      T('- 후보 막대, 다시 읽기 선', '- The bars, and the read-again line'),
      T(
        '+ 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 한꺼번에 읽기 선, 이어 쓰기 선, 모델 → 휴대폰 선',
        '+ The phone, bubbles and board, and the phone → strip, read all at once, continues and model → phone lines',
      ),
      T(`~ 말풍선: 1번 테스트 질문(${q(SHORT.ask).ko})과 그 풀이 · 답`, `~ Bubbles: test question 1, ${q(SHORT.ask).en}, with its reasoning and answer`),
      T(
        `~ 띠: 챗봇 부분이 풀이 ${R.shortReasoning} → 답 ${R.shortAnswer}, 모두 ${TOTAL.short}토큰`,
        `~ The strip: the chatbot part is reasoning ${R.shortReasoning} → answer ${R.shortAnswer}, ${TOTAL.short} tokens in all`,
      ),
      T(
        `~ 지표 칩: 풀이 ${R.shortReasoning}토큰 · 기다림 ${s1(W.shortReasoned)}초`,
        `~ Metric chips: reasoning ${R.shortReasoning} tokens · wait ${s1(W.shortReasoned)} s`,
      ),
    ],
    metrics: chips({ reasoning: R.shortReasoning, right: RIGHT.reasoned, wait: W.shortReasoned }),
    scene: {
      entities: {
        phone,
        ask: ask(SHORT.ask),
        window: windowStrip({ cue: 'steps', order: 'reasoned', reasoning: R.shortReasoning, answer: R.shortAnswer, filling: true }),
        model,
        answer: reply({ text: BUBBLE.short, live: BOT.short.live }),
        board: board('reasoned'),
      },
      links: askLinks,
      flows: BOT.short.flows,
    },
  },
  {
    short: T('풀이 켜고 끄기', 'Steps on and off'),
    chapter: 'insight',
    title: T('풀이는 거쳐야 할 단계가 많은 질문에 도움이 돼요', 'Reasoning helps with questions that take many steps'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 "${TOGGLE_LABEL.ko}" 스위치를 끄고 켤 수 있어요. 끄면 설정 부분의 풀이 지시와 챗봇 부분의 풀이가 빠지고, 말풍선은 14일로 돌아가요. 판과 칩도 함께 바뀌어요.`,
        `In Try it, under the picture, you can switch "${TOGGLE_LABEL.en}" off and on. Off, the steps-first instruction leaves the setup part, the reasoning leaves the chatbot part, and the bubble goes back to the 14th. The board and chips change along with it.`,
      ),
      T(
        `맞힌 질문은 ${RIGHT.direct}개와 ${RIGHT.reasoned}개를 오가요. 바뀌는 칸은 6~9번이고, 모두 날짜를 계산해야 하는 질문이에요. 1~3번처럼 거쳐야 할 단계가 하나인 질문은 어느 쪽이든 맞아요.`,
        `Questions right switch between ${RIGHT.direct} and ${RIGHT.reasoned}. The cells that change are 6 to 9, all questions where a date has to be worked out. Questions 1 to 3, which take one step, are right either way.`,
      ),
      T(
        '10번은 풀이를 써도 틀려요. 목요일 오후 4시 주문이라 금요일에 보내 토요일에 도착하고, 제주라 하루를 더하면 일요일이에요. 일요일에는 배달하지 않으니 맞는 답은 월요일이지만, 챗봇은 풀이에서 이 규칙을 빠뜨리고 일요일이라고 답했어요. 풀이를 썼다고 늘 맞지는 않아요. 그래도 풀이가 남아 있어서, 운영자는 어디서 틀렸는지 찾을 수 있었어요.',
        `Question 10 is wrong even with reasoning. An order at ${PM(4)} on Thursday ships Friday and arrives Saturday, and one more day for Jeju lands on Sunday. There's no delivery on Sunday, so the right answer is Monday, but the chatbot's reasoning skipped that rule and it answered Sunday. Writing out the steps doesn't always get it right. With the reasoning there to read, though, the owner could find where it went wrong.`,
      ),
    ],
    forBuilders: T(
      '추론은 여러 단계를 거치는 문제(수학, 논리, 조건이 여럿인 문제)에서 효과가 크고, 단순 조회에서는 작아요. 평가 세트를 문제 유형별로 나눠서 측정해요(평가 모듈).',
      'Reasoning helps most on multi-step problems (math, logic, several conditions) and very little on simple lookups. Split your eval set by problem type and measure each (the Evaluation module).',
    ),
    changes: [
      T('- 휴대폰 → 띠 선', '- The phone → strip line'),
      T(`+ 직접 해 보기: ${TOGGLE_LABEL.ko}(처음은 켬)`, `+ Try it: ${TOGGLE_LABEL.en} (starts on)`),
      T('~ 말풍선: 4단계의 질문과 답으로', '~ Bubbles: back to the question and answer from step 4'),
      T('~ 띠의 풀이 지시 · 풀이 구간, 말풍선, 판, 지표 칩: 고른 값에 따라 바뀌어요(좋아짐 · 나빠짐 표시 없음)', '~ The steps-first instruction and reasoning in the strip, bubble, board and metric chips: follow your choice (no better or worse marks)'),
    ],
    control: { type: 'toggle', id: 'reasoning', label: TOGGLE_LABEL, initial: true },
    view: reasoningView,
    ...reasoningView(true),
  },
  {
    short: T('답 먼저', 'Answer first'),
    chapter: 'insight',
    title: T('답을 먼저 쓰면 풀이가 답을 못 고쳐요', "Write the answer first, and the steps can't fix it"),
    body: [
      T(
        `운영자는 지시를 바꿔 답과 풀이의 순서를 뒤집어 봤어요. <b>${q(CUES.answerFirst.text).ko}</b> 이제 띠의 챗봇 부분에는 답 ${R.answer}토큰이 먼저 차고 풀이 ${R.reasoning}토큰이 뒤에 와요.`,
        `The owner changed the instruction to flip the order of the answer and the reasoning: <b>${q(CUES.answerFirst.text).en}</b> Now the chatbot part of the strip fills with the ${R.answer}-token answer first, and the ${R.reasoning} tokens of reasoning come after it.`,
      ),
      T(
        '답을 먼저 쓰면 날짜 토큰을 쓰는 순간 모델이 받는 글에 아직 풀이가 없어요. 그래서 답은 바로 답할 때와 같은 14일이 됐어요. 그 뒤에 쓴 풀이는 월요일에 보낸다고 해서, 월요일에 받는다는 답과 맞지 않아요. 말풍선에서 빨간 밑줄을 그은 두 곳이 서로 맞지 않는 부분이에요.',
        "With the answer first, there's no reasoning in the model input yet when the date token gets written. So the answer is the 14th, the same as answering right away. The reasoning written after it says the order ships Monday, which doesn't fit an answer that says it arrives Monday. Those are the two spots underlined in red in the bubble.",
      ),
      T(
        `첫 레슨에서 본 대로 모델은 쓴 토큰을 끝에 붙여 가며 앞으로만 써요. 이미 쓴 답으로 되돌아가 고치지는 않아요. 뒤에 쓴 풀이는 앞의 답에 맞춰 이어지기 쉽고, 이번처럼 답과 어긋나기도 해요. 풀이는 답보다 먼저 써야 쓸모가 있어요. 테스트 질문도 바로 답할 때처럼 ${N}개 가운데 ${RIGHT.answerFirst}개만 맞았어요.`,
        `As the first lesson showed, the model only adds tokens to the end; it doesn't go back and change the answer it already wrote. Reasoning written afterward tends to go along with the answer before it, and sometimes, like here, it contradicts it. Reasoning only helps if it comes before the answer. On the test questions, the chatbot got only ${RIGHT.answerFirst} of the ${N} right, the same as answering right away.`,
      ),
    ],
    forBuilders: T(
      '답을 먼저 내게 하면 뒤의 설명은 사후 합리화가 되기 쉬워요. JSON으로 받을 때도 reasoning 필드를 answer 필드보다 앞에 둬요.',
      'When the answer comes first, the explanation after it tends to become a rationalization. In JSON output too, put the reasoning field before the answer field.',
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('+ 휴대폰 → 띠 선', '+ The phone → strip line'),
      T(
        `~ 띠: 설정 부분의 지시가 답 먼저 지시(${CUES.answerFirst.tokens})로, 챗봇 부분이 답 ${R.answer} → 풀이 ${R.reasoning}, 모두 ${TOTAL.answerFirst}토큰`,
        `~ The strip: the setup part's instruction becomes the answer-first instruction (${CUES.answerFirst.tokens}), and the chatbot part becomes answer ${R.answer} → reasoning ${R.reasoning}, ${TOTAL.answerFirst} tokens in all`,
      ),
      T('~ 말풍선: 14일 답 → 어긋난 풀이(빨간 테두리, 두 곳에 빨간 밑줄)', '~ Bubble: the 14th as the answer, then reasoning that contradicts it (red outline, two spots underlined in red)'),
      T(`~ 판: 맞음 ${RIGHT.answerFirst} · 틀림 ${N - RIGHT.answerFirst}`, `~ Board: right ${RIGHT.answerFirst} · wrong ${N - RIGHT.answerFirst}`),
      T(
        `~ 지표 칩: 풀이 ${R.reasoning}토큰 · 맞힌 질문 ${RIGHT.answerFirst} / ${N}(나빠짐) · 기다림 ${s1(W.reasoned)}초`,
        `~ Metric chips: reasoning ${R.reasoning} tokens · questions right ${RIGHT.answerFirst} / ${N} (worse) · wait ${s1(W.reasoned)} s`,
      ),
    ],
    metrics: chips({ ...REASONED, right: RIGHT.answerFirst, rightTone: 'bad' }),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ cue: 'answerFirst', order: 'answerFirst', filling: true }),
        model,
        answer: reply({ text: BUBBLE.answerFirst, live: BOT.answerFirst.live, bad: true, marks: [...STORY.answerFirstMarks] }),
        board: board('answerFirst'),
      },
      links: { ...askLinks, fill: fillLinkTo('reasoning') },
      flows: BOT.answerFirst.flows,
    },
  },
  {
    short: T('숨긴 풀이', 'Hidden steps'),
    chapter: 'technique',
    title: T('풀이는 숨기고 답만 보여 줘요', 'Hide the steps and show only the answer'),
    body: [
      T(
        `고객이 풀이까지 읽을 필요는 없어요. 운영자는 지시를 다시 바꿨어요. <b>${q(CUES.split.text).ko}</b> 모델은 풀이를 먼저 쓰고, 챗봇은 그 뒤의 답만 고객 화면에 보여 줘요. 띠에서 풀이 위의 "${MARK.hidden.ko}" 표시가 그 뜻이에요.`,
        `The customer has no need to read the reasoning. The owner changed the instruction again: <b>${q(CUES.split.text).en}</b> The model writes the reasoning first, and the chatbot shows only the answer after it on the customer's screen. That's what the label "${MARK.hidden.en}" on the reasoning in the strip means.`,
      ),
      T(
        `모델이 풀이를 쓰는 동안 고객의 말풍선에는 말줄임표("…")만 보여요. 기다림은 그대로 ${s1(W.reasoned)}초예요. 답하기 전에 한참 기다리게 하는 챗봇이 있다면, 이렇게 보이지 않는 풀이를 쓰고 있을 수 있어요.`,
        `While the model writes the reasoning, the customer's bubble shows only "…". The wait is still ${s1(W.reasoned)} seconds. If a chatbot makes you wait a while before it answers, it may be writing reasoning like this that you never see.`,
      ),
      T(
        `숨긴 풀이도 운영자는 읽을 수 있어요. 10번처럼 틀린 답이 나오면, 풀이에서 어느 규칙을 빠뜨렸는지 찾을 수 있어요. 테스트 질문은 다시 ${N}개 가운데 ${RIGHT.reasoned}개를 맞혔어요.`,
        `The owner can still read the hidden reasoning. When a wrong answer like question 10's turns up, the reasoning shows which rule got skipped. On the test questions, the chatbot is back to ${RIGHT.reasoned} of the ${N} right.`,
      ),
    ],
    forBuilders: T(
      '추론 모델이나 확장 사고(extended thinking) 기능은 생각 블록을 답과 따로 돌려줘요. 앱에서는 <thinking>, <answer> 태그로 나눠 답만 사용자에게 보여 주고, 생각은 로그로 남겨 디버깅에 써요.',
      'Reasoning models and extended thinking return the thinking as a separate block. In your own app, split the output with <thinking> and <answer> tags, show the user only the answer, and keep the thinking in logs for debugging.',
    ),
    changes: [
      T(
        `~ 띠: 설정 부분의 지시가 나눠 쓰기 지시(${CUES.split.tokens})로, 챗봇 부분이 풀이 ${R.reasoning}(표시 "${MARK.hidden.ko}") → 답 ${R.answer}, 모두 ${TOTAL.split}토큰`,
        `~ The strip: the setup part's instruction becomes the hide-steps instruction (${CUES.split.tokens}), and the chatbot part becomes reasoning ${R.reasoning} (label "${MARK.hidden.en}") → answer ${R.answer}, ${TOTAL.split} tokens in all`,
      ),
      T('~ 말풍선: 답 16일만(모델이 풀이를 쓰는 동안 "…")', '~ Bubble: only the answer, the 16th ("…" while the model writes the reasoning)'),
      T(`~ 판: 맞음 ${RIGHT.reasoned} · 틀림 ${N - RIGHT.reasoned}`, `~ Board: right ${RIGHT.reasoned} · wrong ${N - RIGHT.reasoned}`),
      T(
        `~ 지표 칩: 풀이 ${R.reasoning}토큰 · 맞힌 질문 ${RIGHT.reasoned} / ${N}(좋아짐) · 기다림 ${s1(W.reasoned)}초`,
        `~ Metric chips: reasoning ${R.reasoning} tokens · questions right ${RIGHT.reasoned} / ${N} (better) · wait ${s1(W.reasoned)} s`,
      ),
    ],
    metrics: chips({ ...REASONED, rightTone: 'good' }),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ cue: 'split', order: 'reasoned', filling: true, marks: { reasoning: MARK.hidden } }),
        model,
        answer: reply({ text: BUBBLE.right, live: BOT.hidden.live }),
        board: board('reasoned'),
      },
      links: askLinks,
      flows: BOT.hidden.flows,
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('생각할 시간 주기', 'Giving it room to think'),
    body: [
      T(
        '정리해 볼게요. 모델이 토큰 하나를 쓸 때 하는 계산의 양은 정해져 있어요. 그래서 바로 답하면 날짜 토큰 하나로 규칙 셋을 거치는 계산을 다 해야 했고, 챗봇은 14일이라고 틀리게 답했어요.',
        'To sum up, the model does a fixed amount of calculation for each token. Answering right away left one date token to carry the work for all three rules, and the chatbot got it wrong with the 14th.',
      ),
      T(
        `답 앞에 풀이를 쓰게 하면, 쓴 풀이가 모델이 받는 글 끝에 붙어 다음 토큰의 재료가 돼요. 계산을 여러 토큰에 나눠서 하니 맞힌 질문이 ${RIGHT.direct}개에서 ${RIGHT.reasoned}개로 늘었어요. 풀이는 답보다 먼저 써야 하고, 고객에게는 답만 보여 줄 수 있어요.`,
        `Have it write reasoning before the answer, and that reasoning lands at the end of the model input, ready for the next token to use. With the work spread across many tokens, questions right went from ${RIGHT.direct} to ${RIGHT.reasoned}. The reasoning has to come before the answer, and the customer can be shown the answer alone.`,
      ),
      T(
        `대신 고객이 더 오래 기다려요. 이 질문은 ${s1(W.direct)}초에서 ${s1(W.reasoned)}초가 됐어요. 그래서 풀이는 거쳐야 할 단계가 많은 질문에 쓰고, 한 줄로 답할 질문은 바로 답하게 해요. 이제 제주 고객의 질문에도 챗봇은 12월 16일 수요일이라고 맞게 답해요.`,
        `The trade-off is the wait. For this question it went from ${s1(W.direct)} seconds to ${s1(W.reasoned)}. So use reasoning for questions with many steps, and let one-line questions get answered right away. And the customer in Jeju now gets the right answer: December 16, a Wednesday.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `이어지는 레슨은 "${NEXT.title.ko}"예요. 풀이를 쓰면 모델이 받는 글이 길어지듯 자료를 많이 넣어도 길어져요. 그때 무슨 일이 생기는지 봐요.`,
        `Up next is "${NEXT.title.en}." Reasoning makes the model input longer, and so does adding a lot of material. That lesson looks at what happens then.`,
      ),
    },
    forBuilders: T(
      '계산은 도구에, 여러 단계를 거치는 판단은 풀이에 맡기고, 단순 조회는 바로 답하게 해요. 지연 시간 예산을 정해 두고 그 안에서 고르세요.',
      'Send calculations to tools, multi-step judgment to reasoning, and simple lookups straight to an answer. Set a latency budget and choose against it.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '- The phone, bubbles and board, and the phone → strip, continues and model → phone lines'),
      T(`~ 띠: 4단계와 같은 구성(풀이 지시 · 풀이 → 답, 표시 없이, 모두 ${TOTAL.reasoned}토큰)`, `~ The strip: as in step 4 (steps-first instruction, reasoning → answer, no labels, ${TOTAL.reasoned} tokens in all)`),
      T('+ 요약표: 바로 답하면 · 풀이 · 순서 · 쓸 때 · 대가', '+ Panel: right away · reasoning · order · use it for · trade-off'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ cue: 'steps', order: 'reasoned' }), model, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const roomToThink: Lesson = {
  id: 'room-to-think',
  title: T('생각할 시간 주기', 'Giving it room to think'),
  summary: T(
    '챗봇이 배송 날짜를 바로 답했다가 틀렸어요. 답 앞에 풀이를 쓰게 하면 왜 더 잘 맞는지, 대신 무엇을 잃는지, 언제 쓰면 좋은지 봐요.',
    'Follow a chatbot that gave a delivery date right away and got it wrong. See why having it write out the steps before answering gets more answers right, what that costs in waiting, and when it is worth it.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  // 390 화면에서 세 칩이 한 줄에 들도록 칩 이름은 짧게 쓴다
  metrics: [
    { id: 'reasoning', label: T('풀이', 'Reasoning'), icon: 'pen' },
    { id: 'right', label: T('맞힌 질문', 'Questions right'), icon: 'pick' },
    { id: 'wait', label: T('기다림', 'Wait'), icon: 'timer' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    {
      text: T(
        '모델이 토큰 하나를 쓸 때 하는 계산의 양은 정해져 있어서, 거쳐야 할 단계가 많은 질문에 바로 답하면 틀리기 쉽다는 것을 알아요',
        'Know that the model does a fixed amount of calculation per token, so a question that takes many steps is easy to get wrong when answered right away',
      ),
      step: 3,
    },
    {
      text: T('풀이를 먼저 쓰게 하면 쓴 풀이가 모델이 받는 글 끝에 붙어 다음 토큰의 재료가 된다는 것을 말할 수 있어요', 'Explain how reasoning written first lands at the end of the model input and feeds the next token'),
      step: 5,
    },
    { text: T('풀이를 쓰면 시간이 들고, 거쳐야 할 단계가 하나인 질문에서는 기다림만 늘어난다는 것을 알아요', 'Know that reasoning takes time, and only adds to the wait for questions with a single step'), step: 6 },
    { text: T('답을 먼저 쓰면 풀이가 답을 고치지 못해서, 풀이는 답보다 앞에 둬야 한다는 것을 알아요', "Know that the reasoning has to come before the answer, since reasoning written afterward can't fix it"), step: 8 },
    {
      text: T('풀이와 답을 나눠 고객에게는 답만 보여 주고, 풀이를 읽어 어디서 틀렸는지 찾을 수 있어요', 'Show customers only the answer by splitting it from the reasoning, and use the reasoning to find where things went wrong'),
      step: 9,
    },
  ],
  steps,
}

