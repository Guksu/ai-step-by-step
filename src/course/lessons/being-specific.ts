// 10강 — 구체적으로 말하기. 설계는 docs/lessons/10-being-specific.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 12월 9일, 운영자가 대화 창에서 모델에게 "연말 배송 안내문 잘 써 줘요."라고만 부탁했고,
// 일곱 문장짜리 딱딱한 공지문에 틀린 마감일(12월 23일)을 받아 네 번을 다시 물었다. 네 번의 다시 물음이 부탁에 빠져 있던 네 가지다.
// 숫자는 견본이다. 조각마다의 토큰 수·답·칩은 lib/request.ts에서 나온다. 본문·칩·띠 제목·범례·말풍선·정산표가 같은 값을 쓴다.
import type { BarsEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  ANSWERS,
  ASK_FIRST,
  askBurst,
  ASKED_ON,
  bubble,
  DATES,
  FIRST_WORDS,
  infoGiven,
  model as shopModel,
  OMIT,
  OMIT_ANSWERS,
  PIECE_TOKENS,
  PIECES,
  QUESTIONS,
  RE_ASK_LINES,
  reAsks,
  readBurst,
  readLink as shopReadLink,
  REQUEST,
  requestLength,
  segment,
  STAGES,
  STORY_SENTENCE,
  STORY_YEAR,
  strip,
  T,
  type Answer,
  type OmitId,
  type RequestPiece,
  type RequestPlan,
} from '../lib'
import { nextLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(견본, 설계 3절) ──────────────────────────────────

/** 단계마다의 부탁: 1~3단계 · 4단계 · 5단계 · 6단계 · 8단계 */
const [START, FACTS, GOAL_READER, ALL, STORY] = STAGES
/** 부탁 길이: 9 → 33 → 60 → 75 → 375 */
export const LENGTH = { start: requestLength(START), facts: requestLength(FACTS), goalReader: requestLength(GOAL_READER), all: requestLength(ALL), story: requestLength(STORY) }

const NEXT = nextLessonMeta('being-specific')!

// ── 글 ────────────────────────────────────────────────────

const OWNER = T('운영자', 'Shop owner')
const MODEL = T('모델', 'Model')

/** 조각의 이름(범례·만져 보기·바뀐 것이 같은 이름을 쓴다) */
export const PIECE_LABEL: Record<'ask' | RequestPiece | 'story', Text> = {
  ask: T('부탁', 'Request'),
  facts: T('사실', 'Facts'),
  goal: T('목적', 'Goal'),
  reader: T('읽는 사람', 'Reader'),
  format: T('형식', 'Format'),
  story: T('가게 이야기', 'Shop story'),
}

/** 띠 구간 위의 표시 */
export const MARK = {
  guess: T('날짜를 짐작', 'Date guessed'),
  asked: T('물어봄', 'Asked'),
}

/** 7단계: 빼 볼 것의 이름과, 바꾼 뒤 화면 읽기 프로그램이 읽어 줄 글(답에서 무엇이 달라졌나) */
const OMIT_LABEL: Record<OmitId, Text> = { none: T('없음', 'None'), facts: PIECE_LABEL.facts, goal: PIECE_LABEL.goal, reader: PIECE_LABEL.reader, format: PIECE_LABEL.format }
const OMIT_EFFECT: Record<OmitId, Text> = {
  none: T('빠진 것이 없어요. 날짜로 시작하는 두 문장이에요', 'Nothing left out. Two sentences, starting with the date'),
  facts: T('날짜를 짐작했어요', 'It guessed the date'),
  goal: T('주문하라는 말 대신 사과로 끝나요', 'It ends with an apology instead of telling people to order'),
  reader: T('딱딱한 공지 말투예요', 'It sounds like a stiff official notice'),
  format: T('네 문장으로 길어졌어요', 'It grew to four sentences'),
}

const tokensOf = (n: number) => T(`${n}토큰`, `${n} tokens`)
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
/** 본문의 "4 / 4" — 줄바꿈 없는 공백으로 묶어 넓은 화면에서 수가 두 줄로 갈라지지 않게 */
const OF = '\u00a0/\u00a0'
/** 다시 물음 칩의 값 */
const timesOf = (n: number) => T(`${n}번`, n === 1 ? '1 time' : `${n} times`)

// ── 지표 ──────────────────────────────────────────────────
// 부탁 · 준 정보 · 다시 물음(설계 4절). 좋아짐/나빠짐은 앞 단계에 값이 있고 바뀐 칩에만 — 부탁 길이에는 붙이지 않는다(길어진 것이 좋고 나쁨이 아니다)

type Tone = 'good' | 'bad'
const chips = (plan?: RequestPlan, tone?: Tone): Metrics => ({
  request: plan ? { value: tokensOf(requestLength(plan)) } : null,
  info: plan ? { value: T(`${infoGiven(plan)} / ${PIECES.length}`, `${infoGiven(plan)} / ${PIECES.length}`), ...(tone === 'good' ? { tone } : {}) } : null,
  reasks: plan ? { value: timesOf(reAsks(plan)), ...(tone ? { tone } : {}) } : null,
})

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행]. 9강과 같은 무대 — 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞,
// 휴대폰은 왼쪽 앞. 운영자의 부탁은 휴대폰 아래, 답·후보 막대·정산표는 오른쪽 열(범례 아래). 좁은 배치는 카드가 아래 줄

const AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-240, -40] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [196, 94] },
  phone: { wide: [-190, 240], tall: [10, 190] },
  ask: { wide: [0.2, 4.5], tall: [0.12, 7] },
  answer: { wide: [7.6, 3.9], tall: [0.12, 9.9] },
  bars: { wide: [7.6, 3.6], tall: [0.12, 9.9] },
  panel: { wide: [7.6, 2.7], tall: [0.12, 9.9] },
}

// ── 부품(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: OWNER, at: AT.phone }
const model = { ...shopModel, at: AT.model }

const ANSWER_WIDTH = { wide: 280, tall: 330 }

/** 운영자의 부탁(1 · 9단계) */
const ask = (text: Text): BubbleEntity => bubble({ from: 'user', name: OWNER, text, maxWidth: { wide: 230, tall: 330 }, at: AT.ask })

/** 앞부분만 보이는 긴 답(A · B · C): 이름 줄에 문장 수 · 토큰 수, 글은 세 줄까지 */
const longAnswer = ({ answer, bad = false }: { answer: Answer; bad?: boolean }): BubbleEntity => ({
  ...bubble({
    from: 'ai',
    name: T(`${MODEL.ko} · ${answer.sentences}문장 · ${answer.tokens}토큰`, `${MODEL.en} · ${answer.sentences} sentences · ${answer.tokens} tokens`),
    text: answer.text,
    maxLines: 3,
    maxWidth: ANSWER_WIDTH,
    at: AT.answer,
  }),
  ...(bad ? { tone: 'bad' as const, marks: [{ text: T(DATES.wrong.ko, DATES.wrong.en), tone: 'bad' as const }] } : {}),
})

/** 쓰는 대로 늘어나는 답(6 · 7 · 8 · 9단계). 틀린 날짜는 빨강(흰 면), 끼어든 가게 이야기는 민트 */
const reply = ({ text, flow, name = MODEL, marks, bad = false, maxLines = 3 }: { text: Text; flow: string; name?: Text; marks?: BubbleEntity['marks']; bad?: boolean; maxLines?: number }): BubbleEntity => ({
  ...bubble({ from: 'ai', name, text, maxLines, maxWidth: ANSWER_WIDTH, at: AT.answer, live: { flow, from: 0 } }),
  ...(marks ? { marks } : {}),
  ...(bad ? { tone: 'bad' as const } : {}),
})

// ── 띠 ────────────────────────────────────────────────────
// 9강의 이름표 띠 대신 운영자 칸 하나만 크게 그린다. 구간은 모두 사람이 쓴 칸의 색(파랑)이고 조각마다 이름이 달라 범례 줄로 가른다.
// 이웃한 조각은 면을 번갈아 옅게(경계가 보이게). 빈자리는 9강 빈 칸의 꼴(점선 + 옅은 면)이고 길이는 고정, 띠의 합에 들지 않는다.
// 부탁 구간의 바닥 길이는 1~7단계에서 같다(ASK_LENGTH) — 엔진이 띠 길이를 거꾸로 센다. 4토큰에 1 남짓이 되는 길이라 모든 조각이
// 수에 비례한다(이보다 짧으면 작은 조각이 최소 길이를 받아 24토큰인 사실이 14토큰인 목적보다 짧아진다)

const TONE: Record<'ask' | RequestPiece, 'light' | undefined> = { ask: undefined, facts: 'light', goal: undefined, reader: 'light', format: undefined }
/** 토큰마다 바닥 길이 4 — 부탁 9토큰 = 36(두 배치 모두) */
export const PER_TOKEN = 4
export const ASK_LENGTH = { wide: PIECE_TOKENS.ask * PER_TOKEN, tall: PIECE_TOKENS.ask * PER_TOKEN }

type SegOpts = { mark?: Text; markSide?: StripSegment['markSide']; markRow?: StripSegment['markRow'] }
const withMark = (s: StripSegment, o: SegOpts = {}): StripSegment => ({
  ...s,
  ...(o.mark ? { mark: o.mark } : {}),
  ...(o.mark && o.markSide ? { markSide: o.markSide } : {}),
  ...(o.mark && o.markRow ? { markRow: o.markRow } : {}),
})

const askSeg = (size: number = PIECE_TOKENS.ask): StripSegment => segment({ id: 'ask', label: PIECE_LABEL.ask, size, role: 'user' })
const pieceSeg = (id: RequestPiece, o: SegOpts = {}): StripSegment => withMark(segment({ id, label: PIECE_LABEL[id], size: PIECE_TOKENS[id], role: 'user', ...(TONE[id] ? { tone: TONE[id] } : {}) }), o)
/** 빈자리: 토큰이 아니라 받지 못한 자리. 범례는 "빈자리 · 받지 못함" 한 줄로 묶는다 */
const gapSeg = (id: RequestPiece, o: SegOpts = {}): StripSegment => ({ ...withMark(segment({ id, label: PIECE_LABEL[id], size: 0, role: 'user' }), o), empty: true })
const storySeg = (): StripSegment => segment({ id: 'story', label: PIECE_LABEL.story, size: PIECE_TOKENS.story, role: 'data' })

/** anchorTokens: 부탁 구간의 토큰 수 — 그 수 × PER_TOKEN이 부탁 구간의 바닥 길이 */
const windowStrip = ({ segments, anchorTokens = PIECE_TOKENS.ask, width }: { segments: StripSegment[]; anchorTokens?: number; width?: StripEntity['width'] }): StripEntity => ({
  ...strip({ name: T('운영자 칸', "The owner's part"), segments, at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens') }),
  tagged: true,
  ...(width ? { width } : { anchor: { id: 'ask', length: { wide: anchorTokens * PER_TOKEN, tall: anchorTokens * PER_TOKEN } } }),
})

type Marks = Partial<Record<RequestPiece, SegOpts>>

/** 부탁(조각 + 빈자리). gaps: false면 빈자리를 아직 그리지 않는다(1단계) */
const requestStrip = ({ pieces, gaps = true, marks = {} }: { pieces: readonly RequestPiece[]; gaps?: boolean; marks?: Marks }): StripEntity =>
  windowStrip({
    segments: [askSeg(), ...PIECES.flatMap((id) => (pieces.includes(id) ? [pieceSeg(id, marks[id])] : gaps ? [gapSeg(id, marks[id])] : []))],
  })

/** 8단계: 네 가지 뒤에 가게 이야기 300. 띠 길이를 정해 둔다 — 부탁 구간을 1~7단계 길이로 두면 이야기가 1,200이 되어 무대에 들지 않는다 */
export const STORY_WIDTH = { wide: 440, tall: 320 }
const storyStrip = (): StripEntity => windowStrip({ segments: [askSeg(), ...PIECES.map((id) => pieceSeg(id)), storySeg()], width: STORY_WIDTH })

/** 9단계: 물어보게 하는 부탁(20토큰) + 빈자리 넷. 모델의 질문이 짚은 셋에 "물어봄" */
const askFirstStrip = (): StripEntity =>
  windowStrip({
    segments: [
      { ...askSeg(ASK_FIRST.tokens) },
      gapSeg('facts', { mark: MARK.asked, markRow: { wide: 2, tall: 1 }, markSide: { wide: 'right', tall: 'left' } }),
      gapSeg('goal'),
      gapSeg('reader', { mark: MARK.asked, markRow: 1 }),
      gapSeg('format', { mark: MARK.asked }),
    ],
    anchorTokens: ASK_FIRST.tokens,
  })

// ── 카드 ──────────────────────────────────────────────────

/** 3단계: 부탁만 받았을 때 답의 첫 낱말 후보(언어마다 다른 후보와 가능성) */
const firstWords: BarsEntity = {
  kind: 'bars',
  role: 'model',
  title: T('답의 첫 낱말 후보', 'First word of the answer'),
  items: FIRST_WORDS.map((w) => ({
    label: w.label,
    p: w.pct.ko / 100,
    pByLang: { ko: w.pct.ko / 100, en: w.pct.en / 100 },
    text: T(`${w.pct.ko}%`, `${w.pct.en}%`),
  })),
  picked: 0,
  at: AT.bars,
}

/** 10단계 정산표: 이름은 짧게, 값은 낱말이면 본문 글꼴 */
const recap: PanelEntity = {
  kind: 'panel',
  title: T('구체적으로 말하기', 'Being specific'),
  lines: [
    { label: T('모델이 받는 글', 'Model input'), value: T('부탁에 쓴 것만', 'Only what you wrote'), word: true },
    { label: T('빈자리', 'Gaps'), value: T('흔한 쪽으로 채움', 'Filled with the usual'), word: true },
    { label: T('넣을 것', 'Include'), value: T('사실 · 목적 · 읽는 사람 · 형식', 'Facts · goal · reader · format'), word: true },
    { label: T('다시 물음', 'Re-asks'), value: T(`${reAsks(START)}번 → ${reAsks(ALL)}번`, `${reAsks(START)} → ${reAsks(ALL)}`), strong: true },
    { label: T('길이', 'Length'), value: T('필요 없는 글은 빼기', "Cut what isn't needed"), word: true },
  ],
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 운영자의 휴대폰에서 띠의 부탁 구간으로(부탁이 모델이 받는 글에 들어간다) */
const sendLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'ask' },
  bend: { wide: 150, tall: 50 },
  label: T('부탁', 'request'),
  // 좁은 배치에서는 선만 — 짧은 꺾은선 옆에 이름이 들 자리가 드물고, 들면 읽기 선의 이름이 자리를 잃었다
  labelOnly: 'wide',
}

/**
 * 받는 글 전체를 읽는다(9강의 선). 띠 지붕 가운데에서 나간다 — 9강처럼 띠 머리(0.05)에서 나가면 3 · 9단계에서 사실 빈자리의
 * 표시 세로 선을 가로질렀다(세로 선은 늘 구간 지붕 가운데에서 서므로 표시의 줄 · 방향으로는 비킬 수 없다).
 * 좁은 배치의 끝은 모델 지붕 가운데 쪽 — 0.15에서는 좁은 화면 몇 단계에서 "읽기" 이름이 빠졌다
 */
const readLink: Link = { ...shopReadLink(), shortLabel: T('읽기', 'read'), labelSnug: true, fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.5 } }, toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.5 } }, over: { wide: 28, tall: 0 } }
/** 9단계: 좁은 배치에서 지붕 가운데에서 나가면 읽는 사람 표시의 세로 선을 가로질러, 이 단계만 띠 머리에서 나간다 */
const readLinkAskFirst: Link = { ...readLink, fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.02 } } }

/** 모델에서 운영자의 휴대폰으로 */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

/** 부탁 → 읽기 → 쓰기. 묶음의 수는 부탁 길이를 따라 늘지만, 화면에서 오래 걸리지 않게 끝을 둔다 */
const sendFlows = ({ send, read }: { send: number; read: number }): Flow[] => [
  { ...askBurst(send), id: 'send', route: ['send'] },
  { ...readBurst(read), after: 'send' },
  { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, after: 'read' },
]

// ── 7단계: 하나씩 빼기 ─────────────────────────────────────

const omitAt = (v: ControlValue): OmitId => ((OMIT as readonly string[]).includes(String(v)) ? (v as OmitId) : 'none')
const DEFAULT_OMIT: OmitId = 'none'

const omitPlan = (id: OmitId): RequestPlan => ({ pieces: PIECES.filter((p) => p !== id) })

const omitView = (value: ControlValue) => {
  const id = omitAt(value)
  const plan = omitPlan(id)
  const answer = OMIT_ANSWERS[id]
  // 흐름 id에 고른 값을 넣는다 — 값을 바꾸면 읽기 · 쓰기가 처음부터 다시 흐르고 답도 처음부터 쓴다
  const read = `read-${id}`
  const write = `write-${id}`
  const wrong = id === 'facts'
  const scene: Scene = {
    entities: {
      phone,
      window: requestStrip({ pieces: plan.pieces }),
      model,
      answer: reply({
        text: answer.text,
        flow: write,
        ...(wrong ? { bad: true, marks: [{ text: T(DATES.wrong.ko, DATES.wrong.short), tone: 'bad' as const }] } : {}),
      }),
    },
    links: { read: readLink, write: writeLink },
    flows: [
      { ...readBurst(10), id: read },
      { id: write, route: ['write'], kind: 'token', mode: 'stream', rate: 2, after: read },
    ],
  }
  const n = { length: requestLength(plan), info: infoGiven(plan), reasks: reAsks(plan) }
  const announce = T(
    `${OMIT_EFFECT[id].ko}. 부탁 ${n.length}토큰, 준 정보 ${n.info} / ${PIECES.length}, 다시 물음 ${n.reasks}번`,
    `${OMIT_EFFECT[id].en}. Request ${n.length} tokens, info given ${n.info} / ${PIECES.length}, re-asks ${n.reasks}`,
  )
  return { scene, metrics: chips(plan), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const A = ANSWERS.A
const B = ANSWERS.B
const C = ANSWERS.C
const D = ANSWERS.D
const E = ANSWERS.E

const steps: Step[] = [
  {
    short: T('잘 써 줘요', 'Vague ask'),
    chapter: 'problem',
    title: T('"잘 써 줘요"에 네 번을 다시 물었어요', 'Four re-asks to get it right'),
    body: [
      T(
        `지난 레슨들의 그 쇼핑몰이에요. 이번에는 운영자가 대화 창에서 모델에게 직접 일을 맡겨요. ${ASKED_ON.ko}, 운영자는 단골 고객에게 연말 배송 마감을 휴대폰 알림으로 알리려고 <b>"${REQUEST.ask.ko}"</b>라고 썼어요. ${LENGTH.start}토큰짜리 부탁이에요.`,
        `Back to the same online shop. This time the shop owner hands a job to the model directly, in a chat window. On ${ASKED_ON.en}, wanting to tell regular customers about the holiday shipping cutoff through a phone notification, the owner typed <b>"${REQUEST.ask.en}"</b> The request is ${LENGTH.start} tokens.`,
      ),
      T(
        `모델은 딱딱한 공지문을 일곱 문장으로 썼어요. 그림의 답 말풍선은 앞부분만 보이고, 빨간 이름 줄에 ${A.sentences}문장 · ${A.tokens}토큰이라고 적혀 있어요. 마감일도 ${DATES.wrong.ko}이라고 틀리게 적었어요. 말풍선에서 빨간 밑줄을 그은 날짜예요.`,
        `The model wrote a stiff notice, seven sentences long. The answer bubble in the picture shows only the start, and its red name line reads "${A.sentences} sentences · ${A.tokens} tokens." It also got the cutoff wrong, giving ${DATES.wrong.en}. That's the date underlined in red in the bubble.`,
      ),
      T(
        `운영자는 ${q(RE_ASK_LINES.facts).ko}, ${q(RE_ASK_LINES.goal).ko}, ${q(RE_ASK_LINES.reader).ko}, ${q(RE_ASK_LINES.format).ko} 하고 네 번을 다시 물었고, 네 번째로 다시 물은 뒤에야 그대로 보낼 만한 안내문을 받았어요. 이 레슨에서는 모델이 무엇을 보고 답을 쓰는지 따라가며, 부탁에 무엇을 얼마나 적어야 했는지 찾아봐요. 숫자는 모두 설명을 위한 견본이에요.`,
        `The owner re-asked four times: "${RE_ASK_LINES.facts.en}," "${RE_ASK_LINES.goal.en}," "${RE_ASK_LINES.reader.en}," and "${RE_ASK_LINES.format.en}." Only after the fourth re-ask was the answer good enough to send as is. This lesson follows what the model actually works from, to find out what the request needed to say, and how much. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 운영자의 휴대폰', "+ The shop owner's phone"),
      T(`+ 말풍선: 운영자의 부탁 ${q(REQUEST.ask).ko}`, `+ Bubble: the owner's request, ${q(REQUEST.ask).en}`),
      T(`+ 모델의 답: ${A.sentences}문장(빨간 테두리, 틀린 날짜에 빨간 밑줄)`, `+ The model's answer: ${A.sentences} sentences (red outline, the wrong date underlined in red)`),
      T(`+ 띠(운영자 칸, 부탁 ${LENGTH.start}토큰) · 모델`, `+ The strip (the owner's part, a ${LENGTH.start}-token request) · model`),
      T('+ 휴대폰 → 띠: 부탁, 띠 → 모델: 읽기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: request, strip → model: read, model → phone: answer tokens'),
    ],
    metrics: chips(START),
    scene: {
      entities: { phone, window: requestStrip({ pieces: [], gaps: false }), model, ask: { ...ask(REQUEST.ask), only: 'wide' }, answer: longAnswer({ answer: A, bad: true }) },
      links: { send: sendLink, read: readLink, write: writeLink },
      flows: sendFlows({ send: 4, read: 6 }),
    },
  },
  {
    short: T('받은 것', 'What it got'),
    chapter: 'setup',
    title: T('모델은 부탁에 쓴 것만 봐요', 'The model sees only what the request says'),
    body: [
      T(
        '운영자는 마감일도, 왜 보내는지도, 누가 읽는지도, 어느 길이가 좋을지도 다 알고 있었어요. 하지만 부탁에는 한 줄만 썼어요. 지난 레슨에서 본 대로 모델은 받은 글만 보고 답을 쓰니, 운영자의 머릿속에만 있던 것은 모델이 받는 글에 없어요.',
        "The owner knew the cutoff date, why the notice was going out, who would read it and roughly how long it should be. The request held one line. As the last lesson showed, the model writes from the text it receives, so whatever stayed in the owner's head never made it into the model input.",
      ),
      T(
        `이번에는 운영자가 대화 창에 직접 쓴 부탁이라, 모델이 받는 글에서 사람이 쓴 칸에 들어가요. 지난 레슨의 고객 칸처럼 파랑이에요. 그림의 띠는 모델이 받는 글 가운데 이 운영자 칸만 크게 그렸고, 부탁은 ${LENGTH.start}토큰이에요.`,
        `Because the owner typed this request into the chat window, it goes into the part written by a person, blue like the customer parts in the last lesson. The strip in the picture draws only this owner's part of the model input, at a larger size. The request is ${LENGTH.start} tokens.`,
      ),
      T(
        '부탁 뒤에는 점선 칸 넷이 있어요. 운영자가 알고 있었지만 쓰지 않은 사실 · 목적 · 읽는 사람 · 형식의 자리예요. 점선 칸은 부탁에 없던 자리예요. 모델이 받는 글에는 빈칸이 없어요. 이 레슨은 이 자리를 <span class="term">빈자리</span>라고 불러요.',
        'After the request come four dotted slots, for the facts, the goal, the reader and the format the owner knew but didn\'t write. The dotted slots are places the request left empty. The model input itself has no blanks. This lesson calls these slots <span class="term">gaps</span>.',
      ),
    ],
    forBuilders: T(
      '프롬프트에 없는 맥락(대상 · 목적 · 성공 기준)은 모델이 알 길이 없어요. 처음 일을 맡는 똑똑한 동료에게 설명하듯 쓰는 것이 흔한 기준이에요. 그 사람이 이 프롬프트만 보고 일을 끝낼 수 있을지 따져 보면 빠진 것이 보여요.',
      "The model has no way to know context that isn't in the prompt: the audience, the goal, what counts as success. A common yardstick is to write it the way you'd brief a sharp new colleague on day one. Ask whether that person could finish the job from the prompt alone, and the gaps show up.",
    ),
    changes: [
      T('- 휴대폰, 말풍선 둘, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '- The phone, both bubbles, and the phone → strip and model → phone lines'),
      T('~ 띠: 지난 레슨의 이름표 없이, 모델이 받는 글 가운데 운영자 칸만 크게', "~ The strip: no tags this time, only the owner's part of the model input, drawn large"),
      T('+ 띠: 부탁 뒤에 점선 빈자리 넷(사실 · 목적 · 읽는 사람 · 형식)', '+ The strip: four dotted gaps after the request (facts · goal · reader · format)'),
      T('+ 범례: 빈자리 · 받지 못함', '+ Legend: Gaps · not received'),
    ],
    metrics: chips(START),
    scene: {
      entities: { window: requestStrip({ pieces: [] }), model },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('흔한 쪽', 'The usual'),
    chapter: 'insight',
    title: T('빈자리는 가장 흔한 쪽으로 채워요', 'Gaps get filled with the most usual choice'),
    body: [
      T(
        '빈자리가 있어도 모델은 답을 써요. 세 번째 레슨에서 본 대로 모델은 다음 토큰의 후보마다 가능성을 매기고, 그 가능성은 모델이 아주 많은 글에서 배운 경향에서 나와요(여덟 번째 레슨). 그래서 모델은 부탁이 말하지 않은 자리를 그 많은 글에서 가장 자주 본 쪽으로 채우기 쉬워요. 이 레슨은 이 일을 <span class="term">짐작</span>이라고 불러요.',
        'The model writes an answer even with gaps. As the third lesson showed, it gives every candidate for the next token a likelihood, and those likelihoods come from tendencies it picked up from the huge amount of text it learned from (the eighth lesson). So it tends to fill whatever the request leaves out with what it saw most often in all that text. This lesson calls that a <span class="term">guess</span>.',
      ),
      T(
        `그 많은 글 속의 안내문은 대개 "고객님께 안내드립니다" 같은 말로 시작하는 공손하고 긴 글이에요. 그림의 후보 막대는 부탁만 받았을 때 답의 첫 낱말 후보예요. "${FIRST_WORDS[0].label.ko}" 낱말이 ${FIRST_WORDS[0].pct.ko}%로 가장 높고, "${FIRST_WORDS[1].label.ko}" 낱말이 ${FIRST_WORDS[1].pct.ko}%, 그림에 없는 나머지 후보가 모두 ${100 - FIRST_WORDS.reduce((a, w) => a + w.pct.ko, 0)}%예요. 빈자리가 많으니 답도 그런 평균적인 안내문 쪽으로 흘러갔어요.`,
        `In all that text, a notice usually opens with something like "Dear valued customers" and goes on, polite and long. The bars in the picture are the candidates for the first word of the answer when the model got only the request. "${FIRST_WORDS[0].label.en}" leads at ${FIRST_WORDS[0].pct.en}%, then "${FIRST_WORDS[1].label.en}" at ${FIRST_WORDS[1].pct.en}%, and the candidates not shown add up to ${100 - FIRST_WORDS.reduce((a, w) => a + w.pct.en, 0)}%. With this many gaps, the answer drifted toward that kind of average notice.`,
      ),
      T(
        `날짜도 마찬가지예요. 모델은 올해의 마감을 모르니 흔한 날짜를 썼어요. 그래서 띠의 사실 빈자리 위에 "${MARK.guess.ko}" 표시가 붙어 있어요. 여덟 번째 레슨에서 챗봇이 연말 배송을 물은 고객에게 짐작해 말한 날짜와 같은 ${DATES.wrong.ko}이에요.`,
        `The date went the same way. The model has no way to know this year's cutoff, so it wrote a common one. That's why the facts gap in the strip carries the label "${MARK.guess.en}." The date is ${DATES.wrong.en}, the same one the chatbot guessed for a customer asking about holiday shipping in the eighth lesson.`,
      ),
    ],
    forBuilders: T(
      '빈자리가 많으면 출력은 학습과 그 뒤의 조정에서 굳어진 가장 무난한 출력으로 모여요. 온도(세 번째 레슨의 무작위 정도)를 낮추면 그 기본값이 더 자주 나올 뿐, 빈자리가 채워지지는 않아요. 답을 바꾸려면 온도보다 프롬프트에 조건을 더해요.',
      'With many gaps, output converges on the safest default the model picked up in training and tuning. Lowering the temperature (the randomness from the third lesson) only makes that default come up more often and fills no gaps. To change the answer, add conditions to the prompt instead of tuning the temperature.',
    ),
    changes: [
      T(
        `+ 후보 막대: 답의 첫 낱말(${FIRST_WORDS.map((w) => `${w.label.ko} ${w.pct.ko}%`).join(' · ')})`,
        `+ Bars: the first word of the answer (${FIRST_WORDS.map((w) => `${w.label.en} ${w.pct.en}%`).join(' · ')})`,
      ),
      T(`+ 띠의 사실 빈자리에 표시: ${MARK.guess.ko}`, `+ Label on the facts gap: ${MARK.guess.en}`),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a read bundle'),
    ],
    metrics: chips(START),
    scene: {
      entities: { window: requestStrip({ pieces: [], marks: { facts: { mark: MARK.guess, markRow: { wide: 1, tall: 0 } } } }), model, bars: firstWords },
      links: { read: readLink },
      flows: [readBurst(8)],
    },
  },
  {
    short: T('사실', 'Facts'),
    chapter: 'technique',
    title: T('모델이 모르는 사실을 넣어요', "Give it the facts it can't know"),
    body: [
      T(
        `날짜 같은 사실은 모델이 짐작으로 맞힐 수 없어요. 올해 마감은 운영자만 아는 일이라 운영자가 부탁에 넣어야 해요. 여덟 번째 레슨에서 모델이 몰랐던 ${DATES.notice.ko} 배송 공지가 여기서는 부탁의 재료가 돼요.`,
        `A fact like a date is something the model can't get right by guessing. Only the owner knows this year's cutoff, so the owner has to put it in the request. The ${DATES.notice.en} shipping notice the model knew nothing about in the eighth lesson becomes material for the request here.`,
      ),
      T(
        `운영자는 부탁 뒤에 이 한 줄을 더했어요. <b>"${REQUEST.facts.ko}"</b> 사실 ${PIECE_TOKENS.facts}토큰이 들어가 부탁은 ${LENGTH.facts}토큰이 됐고, 띠의 사실 빈자리가 찼어요.`,
        `The owner added one line after the request: <b>"${REQUEST.facts.en}"</b> That's ${PIECE_TOKENS.facts} tokens of facts, bringing the request to ${LENGTH.facts} tokens, and the facts gap in the strip fills in.`,
      ),
      T(
        `새 답에서는 마감일이 ${DATES.deadline.ko}로 맞았어요. 하지만 말투와 길이는 그대로예요. 여전히 ${B.sentences}문장 · ${B.tokens}토큰의 딱딱한 공지문이라, 다시 물음은 ${reAsks(FACTS)}번이 남았어요.`,
        `In the new answer, the cutoff is right: ${DATES.deadline.en}. The tone and the length haven't changed, though. It's still a stiff notice of ${B.sentences} sentences and ${B.tokens} tokens, so it would still take ${reAsks(FACTS)} more re-asks.`,
      ),
    ],
    forBuilders: T(
      '날짜 · 가격 · 재고처럼 바뀌는 사실은 모델의 기억에 맡기지 말고 프롬프트에 넣거나, 도구 · 검색으로 그때그때 가져와요(04 · 05 모듈). 같은 부탁을 자주 보낸다면 사실 자리를 변수로 둔 템플릿을 만들어 두고 값만 끼워요.',
      "Don't leave changing facts like dates, prices or stock levels to the model's memory. Put them in the prompt, or fetch them at request time with tools or search (modules 04 and 05). If you send the same kind of request often, keep a template with variables for the facts and fill in the values.",
    ),
    changes: [
      T('- 후보 막대, 띠의 표시', '- The bars and the label on the strip'),
      T('+ 휴대폰, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '+ The phone, and the phone → strip and model → phone lines'),
      T(`~ 띠: 사실 빈자리가 차요(${PIECE_TOKENS.facts}토큰, 모두 ${LENGTH.facts}토큰)`, `~ The strip: the facts gap fills in (${PIECE_TOKENS.facts} tokens, ${LENGTH.facts} in all)`),
      T(`+ 모델의 답: ${B.sentences}문장 · ${B.tokens}토큰, 날짜는 맞아요`, `+ The model's answer: ${B.sentences} sentences, ${B.tokens} tokens, with the right date`),
      T(
        `~ 지표 칩: 부탁 ${LENGTH.facts}토큰 · 준 정보 ${infoGiven(FACTS)} / ${PIECES.length} · 다시 물음 ${reAsks(FACTS)}번(좋아짐)`,
        `~ Metric chips: request ${LENGTH.facts} tokens · info given ${infoGiven(FACTS)} / ${PIECES.length} · re-asks ${reAsks(FACTS)} (better)`,
      ),
    ],
    metrics: chips(FACTS, 'good'),
    scene: {
      entities: { phone, window: requestStrip({ pieces: FACTS.pieces }), model, answer: longAnswer({ answer: B }) },
      links: { send: sendLink, read: readLink, write: writeLink },
      flows: sendFlows({ send: 5, read: 7 }),
    },
  },
  {
    short: T('목적 · 읽는 사람', 'Goal · reader'),
    chapter: 'technique',
    title: T('왜 쓰는지, 누가 읽는지 적어요', "Say why it's written and who reads it"),
    body: [
      T(
        '날짜는 맞았지만 말투와 길이는 운영자가 바란 것과 달랐어요. 그래서 이번에는 두 가지를 더 적었어요. <span class="term">목적</span>은 이 글로 무엇을 하려는지, <span class="term">읽는 사람</span>은 누가 어디서 읽는지예요.',
        'With the date right, the notice still wasn\'t what the owner wanted. So this time the owner wrote down two more things. The <span class="term">goal</span> is what the notice is for, and the <span class="term">reader</span> is who reads it and where.',
      ),
      T(
        `운영자는 목적을 <b>"${REQUEST.goal.ko}"</b> 한 줄로, 읽는 사람을 <b>"${REQUEST.reader.ko}"</b> 한 줄로 적었어요. 부탁은 ${PIECE_TOKENS.goal}토큰과 ${PIECE_TOKENS.reader}토큰이 늘어 ${LENGTH.goalReader}토큰이 됐고, 띠의 빈자리 둘이 더 찼어요.`,
        `The owner wrote the goal as <b>"${REQUEST.goal.en}"</b> and the reader as <b>"${REQUEST.reader.en}"</b> That adds ${PIECE_TOKENS.goal} and ${PIECE_TOKENS.reader} tokens, for a ${LENGTH.goalReader}-token request, and two more gaps in the strip fill in.`,
      ),
      T(
        `목적이 들어가니 답에 "연말 선물은 조금 서둘러 준비해 보세요"처럼 주문하라는 말이 생겼어요. 읽는 사람이 들어가니 말투도 휴대폰 알림에 맞게 풀렸어요. 답은 ${C.sentences}문장 · ${C.tokens}토큰으로 줄었지만 아직 운영자가 바란 것보다 길어서, 다시 물음은 한 번 남았어요.`,
        `With a goal, the answer now nudges people to order: "If you're shopping for gifts, now's the time." With a reader, the tone loosens up to suit a phone notification. The answer is down to ${C.sentences} sentences and ${C.tokens} tokens, still longer than the owner wanted, so one re-ask is left.`,
      ),
    ],
    forBuilders: T(
      '지시에 그 까닭을 함께 적으면 규칙에 적지 않은 경우에도 맞게 일반화하기 쉬워요. "너는 카피라이터야" 같은 페르소나보다 독자와 목적을 적는 편이 답을 더 많이 바꾸는 경우가 흔해요.',
      'Adding the "why" to an instruction helps the model generalize to cases the rule never spelled out. Stating the audience and the goal often changes the answer more than a persona like "You are a copywriter."',
    ),
    changes: [
      T(
        `~ 띠: 목적(${PIECE_TOKENS.goal}) · 읽는 사람(${PIECE_TOKENS.reader}) 빈자리가 차요(모두 ${LENGTH.goalReader}토큰)`,
        `~ The strip: the goal (${PIECE_TOKENS.goal}) and reader (${PIECE_TOKENS.reader}) gaps fill in (${LENGTH.goalReader} in all)`,
      ),
      T(`~ 답 말풍선: ${C.sentences}문장 · ${C.tokens}토큰, 주문하라는 말이 생겨요`, `~ Answer bubble: ${C.sentences} sentences, ${C.tokens} tokens, now telling people to order`),
      T(
        `~ 지표 칩: 부탁 ${LENGTH.goalReader}토큰 · 준 정보 ${infoGiven(GOAL_READER)} / ${PIECES.length} · 다시 물음 ${reAsks(GOAL_READER)}번(좋아짐)`,
        `~ Metric chips: request ${LENGTH.goalReader} tokens · info given ${infoGiven(GOAL_READER)} / ${PIECES.length} · re-asks ${reAsks(GOAL_READER)} (better)`,
      ),
    ],
    metrics: chips(GOAL_READER, 'good'),
    scene: {
      entities: { phone, window: requestStrip({ pieces: GOAL_READER.pieces }), model, answer: longAnswer({ answer: C }) },
      links: { send: sendLink, read: readLink, write: writeLink },
      flows: sendFlows({ send: 6, read: 8 }),
    },
  },
  {
    short: T('형식', 'Format'),
    chapter: 'solution',
    title: T('원하는 꼴을 적으면 한 번에 맞아요', 'Spell out the format and the first answer fits'),
    body: [
      T(
        `마지막 빈자리는 <span class="term">형식</span>이에요. 길이나 순서처럼 답이 어떤 꼴이어야 하는지를 말해요. 운영자가 <b>"${REQUEST.format.ko}"</b> 한 줄을 더하자 부탁은 ${PIECE_TOKENS.format}토큰 늘어 ${LENGTH.all}토큰이 됐어요.`,
        `The last gap is the <span class="term">format</span>, the shape the answer should take, such as its length and order. The owner added <b>"${REQUEST.format.en}"</b> and the request grew by ${PIECE_TOKENS.format} tokens to ${LENGTH.all}.`,
      ),
      T(
        `이제 띠의 빈자리 넷이 모두 찼어요. 모델의 첫 답은 날짜로 시작하는 ${D.sentences}문장 · ${D.tokens}토큰이라 운영자가 그대로 보낼 수 있었어요. 준 정보는 ${infoGiven(ALL)}${OF}${PIECES.length}, 다시 물음은 ${reAsks(ALL)}번이에요.`,
        `All four gaps in the strip are filled now. The model's first answer opens with the date and runs ${D.sentences} sentences, ${D.tokens} tokens, so the owner could send it as is. Info given is ${infoGiven(ALL)}${OF}${PIECES.length}, and re-asks are at ${reAsks(ALL)}.`,
      ),
      T(
        `부탁은 ${LENGTH.start}토큰에서 ${LENGTH.all}토큰으로 길어졌지만 운영자는 한 번도 다시 묻지 않았어요. 다시 물을 때마다 모델은 앞의 대화를 모두 다시 읽고(두 번째 레슨) 답을 처음부터 새로 써서(첫 레슨) 기다림이 다시 생겨요. 처음에 몇십 토큰을 더 적는 편이 다시 묻는 것보다 빨라요.`,
        `The request went from ${LENGTH.start} tokens to ${LENGTH.all}, and the owner didn't have to re-ask once. Every re-ask makes the model read the whole conversation again (the second lesson) and write the answer from scratch (the first lesson), so the wait starts over. Writing a few dozen more tokens up front is faster than re-asking.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '이 안내문에는 모델이 알 수 없는 사실, 목적, 읽는 사람, 형식, 이 네 가지가 빠져 있었어요.',
        "This notice was missing four things: facts the model couldn't know, the goal, the reader and the format.",
      ),
    },
    forBuilders: T(
      '길이는 글자 수보다 문장 수나 항목 수로 정해요. 모델은 토큰 단위로 쓰기 때문에 글자 수를 잘 세지 못해요(다섯 번째 레슨). 조각은 XML 태그 같은 구분자로 나눠 두면 모델이 조각을 덜 헷갈려요. 제품에서는 다시 묻는 비율이나 사용자가 고쳐 쓴 비율을 지표로 삼을 수 있어요.',
      "Set length in sentences or items rather than characters. The model writes in tokens, so it's bad at counting characters (the fifth lesson). Separating the pieces with delimiters such as XML tags helps the model tell them apart. In a product, the re-ask rate or the share of answers users edit can serve as metrics.",
    ),
    changes: [
      T(`~ 띠: 형식(${PIECE_TOKENS.format}) 빈자리가 차요(모두 ${LENGTH.all}토큰)`, `~ The strip: the format (${PIECE_TOKENS.format}) gap fills in (${LENGTH.all} in all)`),
      T('- 범례의 빈자리 줄(빈자리가 없어요)', '- The gaps row in the legend (no gaps left)'),
      T(`~ 답 말풍선: ${D.sentences}문장 · ${D.tokens}토큰, 날짜로 시작해요`, `~ Answer bubble: ${D.sentences} sentences, ${D.tokens} tokens, starting with the date`),
      T(
        `~ 지표 칩: 부탁 ${LENGTH.all}토큰 · 준 정보 ${infoGiven(ALL)} / ${PIECES.length} · 다시 물음 ${reAsks(ALL)}번(좋아짐)`,
        `~ Metric chips: request ${LENGTH.all} tokens · info given ${infoGiven(ALL)} / ${PIECES.length} · re-asks ${reAsks(ALL)} (better)`,
      ),
    ],
    metrics: chips(ALL, 'good'),
    scene: {
      entities: { phone, window: requestStrip({ pieces: ALL.pieces }), model, answer: reply({ text: D.text, flow: 'write' }) },
      links: { send: sendLink, read: readLink, write: writeLink },
      flows: sendFlows({ send: 7, read: 9 }),
    },
  },
  {
    short: T('하나씩 빼기', 'One at a time'),
    chapter: 'insight',
    title: T('하나만 빠져도 답이 달라져요', 'Leave one out, and the answer changes'),
    body: [
      T(
        '그림 아래 만져 보기에서 네 가지 가운데 하나를 빼 볼 수 있어요. 뺀 것은 띠에서 다시 빈자리가 되고, 답 말풍선과 칩이 함께 바뀌어요.',
        'In Try it, under the picture, you can leave out one of the four. The piece you leave out turns back into a gap in the strip, and the answer bubble and the chips change with it.',
      ),
      T(
        `사실을 빼면 모델이 날짜를 다시 짐작해 ${DATES.wrong.ko}이 돌아와요. 목적을 빼면 주문하라는 말 대신 "배송이 늦어져 죄송해요" 하는 사과로 끝나요. 읽는 사람을 빼면 "순차 출고됩니다" 같은 딱딱한 공지 말투가 되고, 형식을 빼면 네 문장으로 길어져요.`,
        `Leave out the facts and the model guesses the date again, bringing back ${DATES.wrong.en}. Without the goal, it ends with an apology, "Sorry for the delay," where it used to tell people to order. Drop the reader and it slips into stiff official wording like "dispatched sequentially," and without the format it runs to four sentences.`,
      ),
      T(
        `어느 것을 빼도 준 정보는 ${PIECES.length - 1}${OF}${PIECES.length}, 다시 물음은 한 번이에요. 빠진 하나가 다시 물을 거리 하나가 돼요.`,
        `Whichever one you leave out, info given drops to ${PIECES.length - 1}${OF}${PIECES.length} and there's one re-ask. Each missing piece becomes one more thing to ask for.`,
      ),
    ],
    forBuilders: T(
      '프롬프트의 조각을 하나씩 빼며 같은 평가 세트로 결과를 재는 것을 소거 실험(ablation)이라고 해요. 어느 조각이 일을 하는지 감으로 고르는 것보다 정확하고, 쓸모없는 조각을 덜어 낼 근거도 돼요(06 평가 모듈).',
      'Removing prompt pieces one at a time and measuring the results on the same eval set is called an ablation. It beats guessing which piece does the work, and it gives you grounds to cut pieces that do nothing (module 06, on evaluation).',
    ),
    changes: [
      T('- 휴대폰 → 띠 선', '- The phone → strip line'),
      T(
        `+ 만져 보기: 빼 볼 것(${OMIT.map((o) => OMIT_LABEL[o].ko).join(' · ')})`,
        `+ Try it: leave out (${OMIT.map((o) => OMIT_LABEL[o].en).join(' · ')})`,
      ),
      T('~ 띠: 뺀 조각이 다시 빈자리가 돼요', '~ The strip: the piece you leave out turns back into a gap'),
      T('~ 답 말풍선 · 지표 칩: 고른 것을 따라요(좋아짐 · 나빠짐 표시 없음)', '~ Answer bubble and metric chips: follow your choice (no better or worse marks)'),
    ],
    control: {
      type: 'choice',
      id: 'omit',
      label: T('빼 볼 것', 'Leave out'),
      options: OMIT.map((value) => ({ value, label: OMIT_LABEL[value] })),
      initial: DEFAULT_OMIT,
    },
    view: omitView,
    ...omitView(DEFAULT_OMIT),
  },
  {
    short: T('길이', 'Length'),
    chapter: 'tradeoff',
    title: T('길다고 구체적인 건 아니에요', "Longer isn't the same as specific"),
    body: [
      T(
        `운영자는 자세할수록 좋겠다고 생각해서, 이번에는 네 가지 뒤에 가게 이야기를 ${PIECE_TOKENS.story}토큰 붙였어요. ${STORY_YEAR}년에 작은 신발 가게로 시작해 단골이 늘어난 이야기예요. 띠 끝의 민트색 구간이에요.`,
        `Thinking more detail had to help, the owner tacked ${PIECE_TOKENS.story} tokens of shop story onto the four pieces: how the shop started as a small shoe store in ${STORY_YEAR} and built up its regulars. It's the mint section at the end of the strip.`,
      ),
      T(
        `부탁은 ${LENGTH.all}토큰에서 ${LENGTH.story}토큰으로 다섯 배가 됐어요. 그래도 준 정보 칩은 움직이지 않았어요. 가게 이야기는 이 안내문에 필요한 빈자리를 하나도 채우지 않거든요.`,
        `The request grew five times over, from ${LENGTH.all} tokens to ${LENGTH.story}. The info given chip didn't move, because the shop story fills none of the gaps this notice needed.`,
      ),
      T(
        `답은 도리어 흔들렸어요. 셋째 문장에 <b>"${STORY_SENTENCE.ko}"</b> 하는 가게 이야기가 끼어들었어요. 말풍선에서 민트색 밑줄을 그은 문장이에요. 운영자는 이 문장을 빼 달라고 한 번 더 물어야 해서, 다시 물음이 ${reAsks(ALL)}번에서 ${reAsks(STORY)}번으로 늘었어요.`,
        `Worse, the answer drifted. The shop story slipped into the third sentence: <b>"${STORY_SENTENCE.en}"</b> That's the sentence underlined in mint in the bubble. The owner had to ask once more to get it taken out, so re-asks went from ${reAsks(ALL)} to ${reAsks(STORY)}.`,
      ),
      T(
        '그러니 부탁을 늘리기 전에 답에 필요한 빈자리부터 봐요. 긴 자료를 넣어야 할 때는 뒤 레슨에서 따로 다뤄요.',
        'So before making a request longer, look at the gaps the answer needs. Working with long material gets its own lesson later on.',
      ),
    ],
    forBuilders: T(
      '관계없는 맥락은 입력 토큰만큼 비용과 지연을 늘리고, 모델의 주의를 흩어 답을 흐릴 수 있어요. 긴 문서를 넣을 때의 방법은 열세 번째 레슨 "긴 자료 다루기"에서 다뤄요.',
      'Irrelevant context adds cost and latency for every input token, and it can pull the model\'s attention away and blur the answer. Ways to handle long documents come up in the thirteenth lesson, "Working with long material."',
    ),
    changes: [
      T('- 만져 보기', '- Try it'),
      T('+ 휴대폰 → 띠 선', '+ The phone → strip line'),
      T(`+ 띠 끝: 가게 이야기 ${PIECE_TOKENS.story}토큰(민트)`, `+ End of the strip: ${PIECE_TOKENS.story} tokens of shop story (mint)`),
      T(`~ 답 말풍선: ${E.sentences}문장 · ${E.tokens}토큰, 셋째 문장에 민트색 밑줄`, `~ Answer bubble: ${E.sentences} sentences, ${E.tokens} tokens, the third sentence underlined in mint`),
      T(
        `~ 지표 칩: 부탁 ${LENGTH.story}토큰 · 준 정보 ${infoGiven(STORY)} / ${PIECES.length} · 다시 물음 ${reAsks(STORY)}번(나빠짐)`,
        `~ Metric chips: request ${LENGTH.story} tokens · info given ${infoGiven(STORY)} / ${PIECES.length} · re-asks ${reAsks(STORY)} (worse)`,
      ),
    ],
    metrics: chips(STORY, 'bad'),
    scene: {
      entities: {
        phone,
        window: storyStrip(),
        model,
        // 네 줄까지 — 끼어든 셋째 문장이 넓은 배치에서도 끝까지 보이게
        answer: reply({ text: E.text, flow: 'write', marks: [{ text: STORY_SENTENCE, tone: 'extra' }], maxLines: 4 }),
      },
      links: { send: sendLink, read: readLink, write: writeLink },
      flows: sendFlows({ send: 9, read: 14 }),
    },
  },
  {
    short: T('물어보게 하기', 'Ask first'),
    chapter: 'technique',
    title: T('모르면 먼저 물어보게 해요', 'Have it ask before it writes'),
    body: [
      T(
        `무엇을 적어야 할지 모를 때도 있어요. 그럴 때는 모델이 먼저 묻게 할 수 있어요. 운영자는 처음 부탁을 고쳐 <b>"${ASK_FIRST.text.ko}"</b> 하고 보냈어요. ${ASK_FIRST.tokens}토큰짜리 부탁이에요.`,
        `Sometimes you aren't sure what to include. Then you can have the model ask first. The owner rewrote the first request as <b>"${ASK_FIRST.text.en}"</b> That's a ${ASK_FIRST.tokens}-token request.`,
      ),
      T(
        `모델은 안내문을 쓰기 전에 ${QUESTIONS.map((x) => q(x.text).ko).join(', ')} 하고 질문 셋을 돌려줬어요. 띠에서 "${MARK.asked.ko}" 표시가 붙은 사실 · 읽는 사람 · 형식 빈자리가 이 질문들이 짚은 자리예요.`,
        `Before writing anything, the model sent back three questions: ${QUESTIONS.map((x) => q(x.text).en).join(' ')} In the strip, the facts, reader and format gaps carry the label "${MARK.asked.en}." Those are the gaps the questions point at.`,
      ),
      T(
        "목적 빈자리에는 표시가 없어요. 모델은 안내문의 목적을 가장 흔한 쪽인 '알리기'로 짐작하고, 이 글로 무엇을 하려는지는 묻지 않았어요. 질문이 짚지 않은 빈자리는 다시 짐작으로 채워지니, 목적처럼 운영자만 정할 수 있는 것은 먼저 적어 두는 편이 좋아요.",
        'The goal gap has no label. The model guessed the most usual goal for a notice, which is to inform, and never asked what this one was for. Any gap the questions skip gets filled by a guess again, so the owner is better off writing the goal down up front.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('질문에 답할 때는 물은 것에서 멈추지 말고, 운영자만 아는 것이 더 있으면 함께 적어요.', "When you answer its questions, don't stop at what was asked. Add anything else only you know."),
    },
    forBuilders: T(
      '모델이 쓰기 전에 명확히 하는 질문(clarifying question)을 먼저 하게 하는 패턴이에요. 에이전트에서는 사람에게 묻는 도구로 만들어요(05 모듈). 언제 묻고 언제 합리적인 기본값으로 진행할지 기준을 주지 않으면 질문이 지나치게 많아져요.',
      'This is the clarifying-question pattern: the model asks before it writes. In an agent, it becomes a tool for asking the human (module 05). Without criteria for when to ask and when to go ahead with a sensible default, the model asks too many questions.',
    ),
    changes: [
      T(`+ 말풍선: 운영자의 새 부탁 ${q(ASK_FIRST.text).ko}`, `+ Bubble: the owner's new request, ${q(ASK_FIRST.text).en}`),
      T('- 띠 끝의 가게 이야기', '- The shop story at the end of the strip'),
      T(
        `~ 띠: 이 부탁(${ASK_FIRST.tokens}토큰) 뒤에 빈자리 넷, 사실 · 읽는 사람 · 형식에 표시 "${MARK.asked.ko}"`,
        `~ The strip: this request (${ASK_FIRST.tokens} tokens) followed by four gaps, with "${MARK.asked.en}" labels on facts, reader and format`,
      ),
      T('+ 범례: 빈자리 · 받지 못함', '+ Legend: Gaps · not received'),
      T('~ 답 말풍선: 모델의 질문 셋', "~ Answer bubble: the model's three questions"),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: {
        phone,
        window: askFirstStrip(),
        model,
        ask: { ...ask(ASK_FIRST.text), only: 'wide' },
        answer: reply({ text: T(QUESTIONS.map((x) => x.text.ko).join(' '), QUESTIONS.map((x) => x.text.en).join(' ')), flow: 'write', name: T(`${MODEL.ko} · 질문 ${QUESTIONS.length}개`, `${MODEL.en} · ${QUESTIONS.length} questions`) }),
      },
      links: { send: sendLink, read: readLinkAskFirst, write: writeLink },
      flows: sendFlows({ send: 5, read: 7 }),
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('구체적으로 말하기', 'Being specific'),
    body: [
      T(
        '정리해 볼게요. 모델이 받는 글에는 부탁에 쓴 것만 있고, 모델은 그 글만 보고 답을 써요. 부탁에 없는 자리는 배운 글에서 가장 자주 본 쪽으로 짐작해 채우기 쉽고, 날짜 같은 사실에는 그럴듯하지만 틀린 값이 들어가기 쉬워요.',
        'To sum up, the model input holds only what the request says, and the model writes its answer from that. It tends to fill whatever the request leaves out with what it saw most often in the text it learned from, and for facts like dates, that often means a value that sounds right and is wrong.',
      ),
      T(
        `운영자의 물음도 여기서 풀려요. 처음 부탁에는 사실 · 목적 · 읽는 사람 · 형식이 빠져 있었고, 네 번의 다시 물음은 그 빈자리를 하나씩 채운 일이었어요. 넷을 처음부터 적자 다시 물음은 ${reAsks(START)}번에서 ${reAsks(ALL)}번이 됐어요.`,
        `That answers the shop owner's question. The first request was missing the facts, the goal, the reader and the format, and each of the four re-asks filled one of those gaps. With all four written in from the start, re-asks went from ${reAsks(START)} to ${reAsks(ALL)}.`,
      ),
      T(
        '부탁을 늘릴 때는 길이보다 답에 필요한 빈자리를 채우는지 봐요. 무엇이 필요한지 모르면 모델에게 먼저 물어보게 하고, 질문이 짚지 않은 빈자리는 직접 채워요.',
        "When you add to a request, check that it fills gaps the answer needs before thinking about length. If you aren't sure what's needed, have the model ask first, and fill in any gap its questions skip.",
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `이어지는 레슨은 "${NEXT.title.ko}"예요. 형식을 말로 설명하는 대신 원하는 꼴의 예시를 보여 주는 방법을 봐요.`,
        `Up next is "${NEXT.title.en}." It shows how an example of the shape you want can get further than describing the format in words.`,
      ),
    },
    forBuilders: T(
      '자주 쓰는 부탁은 확인 목록이나 템플릿으로 만들어 두고, 늘 지킬 것은 시스템 프롬프트(지난 레슨의 설정 칸)에 둬요.',
      'Turn requests you make often into a checklist or a template, and keep anything that always applies in the system prompt (the setup part from the last lesson).',
    ),
    changes: [
      T('- 휴대폰, 말풍선 둘, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '- The phone, both bubbles, and the phone → strip and model → phone lines'),
      T('~ 띠: 네 가지가 모두 찬 부탁', '~ The strip: the request with all four pieces'),
      T('- 범례의 빈자리 줄', '- The gaps row in the legend'),
      T('+ 정산표: 모델이 받는 글 · 빈자리 · 넣을 것 · 다시 물음 · 길이', '+ Panel: model input · gaps · what to include · re-asks · length'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: requestStrip({ pieces: ALL.pieces }), model, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const beingSpecific: Lesson = {
  id: 'being-specific',
  title: T('구체적으로 말하기', 'Being specific'),
  summary: T(
    '"잘 써 줘요" 한 줄에 네 번을 다시 물은 운영자와 함께, 모델이 부탁에 없는 자리를 어떻게 채우는지 보고 한 번에 맞는 부탁에 무엇을 적는지 찾아봐요.',
    'Follow a shop owner who had to re-ask four times after a one-line request. See how the model fills in what a request leaves out, and what to write so the first answer fits.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  // 칩 이름은 짧게 — 390 화면에서 세 칩이 한 줄에 들게
  metrics: [
    { id: 'request', label: T('부탁', 'Request'), icon: 'pen' },
    { id: 'info', label: T('준 정보', 'Info given'), icon: 'file' },
    { id: 'reasks', label: T('다시 물음', 'Re-asks'), icon: 'chat' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('부탁 토큰', 'Request tokens'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('모델은 부탁에 쓴 것만 보고, 부탁에 없는 자리는 가장 흔한 쪽으로 짐작해 채운다는 것을 알아요', 'Know that the model sees only what the request says, and fills the gaps by guessing the most usual choice'), step: 3 },
    { text: T('날짜 같은 사실은 모델이 알 수 없어서 부탁에 넣어야 하는 까닭을 말할 수 있어요', 'Explain why facts like dates have to go in the request'), step: 4 },
    { text: T('한 번에 맞는 부탁에 든 네 가지(사실 · 목적 · 읽는 사람 · 형식)를 말할 수 있어요', 'Name the four pieces that made the request work the first time: facts, goal, reader and format'), step: 6 },
    { text: T('부탁이 길어도 필요 없는 글은 답을 흔들 수 있다는 것을 알아요', 'Know that a longer request can carry text that throws off the answer'), step: 8 },
    { text: T('무엇을 적어야 할지 모를 때 모델에게 먼저 물어보게 할 수 있어요', "Have the model ask questions first when you aren't sure what to include"), step: 9 },
  ],
  steps,
}

