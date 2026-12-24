// 2강: 토큰과 기억의 한계. 설계는 docs/lessons/02-tokens-and-memory.md(단계·숫자·장면), 글은 docs/writing.md.
// 1강과 같은 쇼핑몰·같은 고객이다. 대화가 더 길어져 이번에는 챗봇이 앞에서 들은 말(발 사이즈 270)을 놓친다.
// 숫자는 예시다. 숫자끼리는 맞춘다: 채운 양 = 쇼핑몰 안내 + 지난 대화 + 질문 + 답 자리, 남은 자리 = 창 − 채운 양,
// 모델이 받는 글 = 채운 양 − 답 자리(답 자리는 비워 둔 칸이다).
// 그림에서 "모델이 받는 글은 창 안에 들어가야 하고, 넘치면 챗봇이 오래된 대화를 빼며, 뺀 글은 모델에게 가지 않는다"가 보여야 한다.
import { stripTotals } from '../../engine/strip'
import type { BubbleEntity, CardEntity, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  ASK,
  askBurst,
  askLink as shopAskLink,
  bubble,
  dropOldest,
  fmt,
  metricsOf,
  model as shopModel,
  PAST_CHAT,
  phone,
  QUESTION,
  READ,
  readBurst,
  readLink as shopReadLink,
  segment,
  SHOP_AT,
  SHOP_NOTES,
  shopSeg,
  strip,
  T,
  WINDOW_NAME,
  windowSegments,
  writeLink as shopWriteLink,
} from '../lib'
import type { Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────
// 처음 질문(1강): 안내 820(영어 818) + 지난 대화 371 + 질문 9(영어 11) = 1,200(lib/shop.ts)

export const WINDOW = 4000
export const ANSWER_ROOM = 500
/** 다음 질문 "그럼 몇 사이즈로 주문하면 돼요?". 두 언어 모두 12토큰이고, 넘친 양도 똑같이 12토큰이다 */
export const NEXT_QUESTION = 12

/**
 * 지난 대화를 턴(질문과 답 한 쌍) 단위로 적는다. 챗봇도 턴을 통째로 뺀다. 42턴, 합 2,680(영어 2,682).
 * - 첫 턴 64("발 사이즈 270이에요" + 답)
 * - 그 뒤 19턴 = 1,200(10단계에서 첫 턴과 함께 요약된다)
 * - 그 뒤 22턴 = 1,416(최근 대화). 영어는 마지막 턴이 66이라 1,418이고, 쇼핑몰 안내(818)와 합하면 두 언어의 합이 같다
 * 한 턴은 대략 64(질문 10~20 + 답 40~60)
 */
const TURNS_KO: number[] = [64, ...Array(16).fill(63), 64, 64, 64, ...Array(8).fill(65), ...Array(14).fill(64)]
export const TURNS = { ko: TURNS_KO, en: [...TURNS_KO.slice(0, -1), 66] }
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const FIRST_TURN = TURNS.ko[0]
export const PAST_LONG = { ko: total(TURNS.ko), en: total(TURNS.en) } // 2,680 · 2,682
export const LATER = { ko: PAST_LONG.ko - FIRST_TURN, en: PAST_LONG.en - FIRST_TURN } // 2,616 · 2,618
/** 10단계에서 요약하는 앞쪽 대화: 첫 턴 + 그 뒤 19턴 */
export const SUMMARIZED_TURNS = 20
export const SUMMARIZED = total(TURNS.ko.slice(0, SUMMARIZED_TURNS)) // 1,264
export const SUMMARY = 80
export const RECENT = { ko: PAST_LONG.ko - SUMMARIZED, en: PAST_LONG.en - SUMMARIZED } // 1,416 · 1,418

/** 빼지 않는 부분: 쇼핑몰 안내 + 질문 + 답 자리(1,332 · 1,330) */
export const FIXED = { ko: SHOP_NOTES.ko + NEXT_QUESTION + ANSWER_ROOM, en: SHOP_NOTES.en + NEXT_QUESTION + ANSWER_ROOM }

/** 9단계 조절 막대의 창 크기 */
export const WINDOW_SIZES = [2000, 4000, 8000, 16000]
const WINDOW_DEFAULT = 3 // 들어오자마자 이 단계의 요점("창이 크면 덜 빠진다")이 보이도록 8,000에서 시작한다. 2,000까지 내리면 반대로 많이 빠진다

/** 그 창에서 챗봇이 빼는 양(두 언어가 같다) */
export const droppedAt = (window: number) => dropOldest({ window, fixed: FIXED.ko, turns: TURNS.ko })

// 같은 속도로 지나가므로 읽기 묶음의 길이는 읽는 양에 비례한다. 2단계는 지난 레슨의 장면을 다시 보는 자리라서 1강 4단계(1,200토큰 = 24)보다 짧게 잡는다
const burstFor = (tokens: number) => Math.round((16 * tokens) / READ)

// ── 지표 ──────────────────────────────────────────────────

const tok = (n: number) => (n < 0 ? T(`−${fmt(-n)}토큰`, `−${fmt(-n)} tokens`) : T(`${fmt(n)}토큰`, `${fmt(n)} tokens`))

type ChipId = 'window' | 'used' | 'room' | 'dropped'

/**
 * 칩·범례·띠 제목이 어긋나지 않도록 칩의 수는 띠에서 센다. 두 언어의 수는 같다(쇼핑몰 안내가 질문 길이의 차이를 메운다).
 * 넘치면 남은 자리는 음수(−12)이고 나빠진 값으로 표시한다. 밀려난 양도 0이 아니면 나빠진 값이다
 */
const chips = ({ w, show }: { w: StripEntity; show: ChipId[] }): Metrics => {
  const t = stripTotals({ entity: w, lang: 'ko' })
  const room = t.over > 0 ? -t.over : t.room
  const on = (id: ChipId) => show.includes(id)
  return metricsOf({
    values: {
      window: on('window') && t.capacity ? tok(t.capacity) : undefined,
      used: on('used') ? tok(t.used) : undefined,
      room: on('room') ? tok(room) : undefined,
      dropped: on('dropped') ? tok(t.dropped) : undefined,
    },
    bad: [...(room < 0 ? ['room'] : []), ...(t.dropped > 0 ? ['dropped'] : [])],
  })
}
const ALL_CHIPS: ChipId[] = ['window', 'used', 'room', 'dropped']

/** 모델이 받는 글 = 채운 양 − 답 자리(답 자리는 비워 둔 칸이라 모델에게 가는 글이 아니다) */
const inputOf = (w: StripEntity, lang: 'ko' | 'en' = 'ko') => stripTotals({ entity: w, lang }).used - ANSWER_ROOM

// ── 자리 ──────────────────────────────────────────────────
// 물건(휴대폰·띠·모델)은 1강과 같은 자리다. 카드는 격자 칸 [열, 행]

const AT: Record<string, Placement> = {
  ...SHOP_AT,
  // 좁은 배치에서는 띠가 길어 질문 구간이 모델 뒤쪽으로 다가온다. 질문 선의 화살촉이 모델에 가리지 않도록 모델을 1강보다 10만큼 오른쪽 아래에 둔다
  model: { wide: SHOP_AT.model.wide, tall: [172, 96] },
  // 넓은 배치: 띠 위에는 표시 라벨과 밀려난 덩어리가 놓이므로 위를 비워 두고 범례는 오른쪽 아래에 둔다
  legend: { wide: [8.0, 4.35], tall: [0.12, 0.12] },
  // 좁은 배치의 말풍선은 읽는 순서대로 아래 한 줄에 둘을 둔다: 왼쪽은 질문, 오른쪽은 그 답이나 지난 말
  past: { wide: [0.2, 0.2], tall: [3.05, 9.9] },
  /** 1·8단계: 아래 한 줄은 질문과 답이 쓰므로 좁은 배치의 맨 위 오른쪽(범례 옆)에 둔다 */
  pastTop: { wide: [0.2, 0.2], tall: [2.95, 0.12] },
  ask: { wide: [0.2, 3.4], tall: [0.12, 9.9] },
  answer: { wide: [0.2, 4.72], tall: [3.05, 9.9] },
  bill: { wide: [0.2, 5.0], tall: [0.12, 0.12] },
  /** 11단계 좁은 배치: 요약표가 맨 위를 쓰므로 범례는 아래에 둔다(맨 위에 둘 다 두면 그림이 0.5배까지 줄어든다) */
  legendLow: { wide: [8.0, 4.35], tall: [0.12, 9.9] },
}

/** 띠의 바닥 길이. 창 안에 구간이 대여섯 개라 짧으면 큰 구간의 비율이 보이지 않으므로 1강(340·260)보다 길게 잡는다 */
const STRIP_WIDTH = { wide: 400, tall: 280 }

// ── 그림 요소(id는 단계 사이에 유지한다) ───────────────────

const model: CardEntity = { ...shopModel, at: AT.model }
const modelGhost: CardEntity = { ...model, ghost: true }

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')
const SAID_270 = T('발 사이즈 270이에요', 'My foot is 270 mm long')
const SIZE_QUESTION = T('그럼 몇 사이즈로 주문하면 돼요?', 'So which size should I order?')
const ASK_SIZE_BACK = T('발 사이즈를 알려 주시겠어요?', 'Could you tell me your foot size?')
const ANSWER_270 = T('270 사이즈로 주문하시면 돼요.', 'Size 270 should fit you.')

/** 대화 맨 처음에 고객이 한 말. 지난 말이라 흰 면으로 그린다 */
const pastAt = (at: Placement) =>
  bubble({ from: 'user', name: T('고객 · 대화 맨 처음', 'Customer · start of chat'), text: SAID_270, past: true, maxWidth: { wide: 250, tall: 158 }, at }) as BubbleEntity
const past = pastAt(AT.past)
const ask = (text: Text) => bubble({ from: 'user', name: CUSTOMER, text, maxWidth: { wide: 250, tall: 158 }, at: AT.ask })
const answer = (text: Text, at: Placement = AT.answer) => bubble({ from: 'ai', name: CHATBOT, text, maxWidth: { wide: 250, tall: 158 }, at })

/** 구간 표시. 본문은 "표시", 영어는 "tag"라고 부른다. 영어 글자는 챗봇의 답 "Size 270 should fit you."와 맞춘다 */
const MARK_270 = T('사이즈 270', 'Size 270')

const seg = {
  ...shopSeg,
  // 같은 데이터 색인 "그 뒤 대화"와 띠·범례에서 구분되도록 첫 대화는 한 단계 옅은 면으로 그린다
  first: ({ dropped = false }: { dropped?: boolean } = {}): StripSegment =>
    segment({ id: 'first', label: T('첫 대화', 'First exchange'), size: FIRST_TURN, role: 'data', mark: MARK_270, tone: 'light', ...(dropped ? { dropped: true as const } : {}) }),
  later: (size: StripSegment['size'] = LATER): StripSegment => segment({ id: 'later', label: T('그 뒤 대화', 'Later chat'), size, role: 'data' }),
  /** 9단계: 첫 대화와 함께 빠진 그 뒤 대화의 앞부분 */
  laterGone: (size: StripSegment['size']): StripSegment => segment({ id: 'later-gone', label: T('그 뒤 대화', 'Later chat'), size, role: 'data', dropped: true }),
  reserved: (): StripSegment => segment({ id: 'reserved', label: T('답 자리', 'Answer room'), size: ANSWER_ROOM, role: 'model', reserved: true }),
  summary: (): StripSegment => segment({ id: 'summary', label: T('요약', 'Summary'), size: SUMMARY, role: 'model', mark: MARK_270 }),
  recent: (): StripSegment => segment({ id: 'recent', label: T('최근 대화', 'Recent chat'), size: RECENT, role: 'data' }),
}

/** 띠 이름은 창이 보이기 전(1·2단계)에는 "모델이 받는 글"이고, 제목의 수가 "채운 양 / 창"으로 바뀌는 3단계부터는 "창"이다 */
const WINDOW_TITLE = T('창', 'Window')

const windowStrip = ({
  segments,
  capacity = WINDOW,
  hideRoom = false,
  ghost = false,
  legendAt = ghost ? SHOP_AT.legend : AT.legend,
}: {
  segments: StripSegment[]
  capacity?: number
  hideRoom?: boolean
  ghost?: boolean
  legendAt?: Placement
}) =>
  strip({
    name: hideRoom || ghost ? WINDOW_NAME : WINDOW_TITLE,
    segments,
    capacity,
    hideRoom,
    ghost,
    at: AT.window,
    // 오른쪽 아래의 범례 자리는 띠에서 멀어서, 1단계의 자리 표시는 1강처럼 띠 옆(오른쪽 위)에 이름만 둔다
    legendAt,
    width: STRIP_WIDTH,
    baseCapacity: WINDOW,
  })

const firstSegments = () => [seg.notes(), seg.past(), seg.question()]
/** 5단계: 다음 질문이 오기 전이라 질문 칸이 없다 */
const fullSegments = () => [seg.notes(), seg.first(), seg.later(), seg.reserved()]
const overSegments = () => [seg.notes(), seg.first(), seg.later(), seg.question(NEXT_QUESTION), seg.reserved()]
const droppedSegments = () => [seg.notes(), seg.first({ dropped: true }), seg.later(), seg.question(NEXT_QUESTION), seg.reserved()]
const summarySegments = () => [seg.notes(), seg.summary(), seg.recent(), seg.question(NEXT_QUESTION), seg.reserved()]

const W = {
  ghost: windowStrip({ segments: droppedSegments(), ghost: true }),
  first: windowStrip({ segments: firstSegments(), hideRoom: true }),
  window: windowStrip({ segments: firstSegments() }),
  reserved: windowStrip({ segments: [...firstSegments(), seg.reserved()] }),
  full: windowStrip({ segments: fullSegments() }),
  over: windowStrip({ segments: overSegments() }),
  dropped: windowStrip({ segments: droppedSegments() }),
  summary: windowStrip({ segments: summarySegments() }),
  recap: windowStrip({ segments: summarySegments(), legendAt: AT.legendLow }),
}

// ── 선과 흐름 ─────────────────────────────────────────────

const askLink = shopAskLink()
const readLink = shopReadLink()
const writeLink = shopWriteLink(T('답', 'answer'))

// ── 9단계: 창 크기 조절 막대 ─────────────────────────────
// 띠의 화면 길이는 창 크기와 상관없이 같고 구간의 비율만 바뀐다. 맞춤(ox·oy·k)은 레슨 전체에서 하나다

const windowAt = (v: number) => WINDOW_SIZES[Math.max(1, Math.min(WINDOW_SIZES.length, Math.round(v))) - 1]

/** 그 창에 맞게 가장 오래된 턴부터 뺀 띠 구간 */
export const segmentsFor = (window: number) => [
  seg.notes(),
  ...windowSegments({
    window,
    fixed: FIXED,
    turns: TURNS,
    head: ({ dropped }) => seg.first({ dropped }),
    gone: seg.laterGone,
    rest: seg.later,
  }),
  seg.question(NEXT_QUESTION),
  seg.reserved(),
]

const windowView = (value: number | boolean | string) => {
  const window = windowAt(typeof value === 'number' ? value : WINDOW_DEFAULT)
  const w = windowStrip({ segments: segmentsFor(window), capacity: window })
  const scene: Scene = {
    entities: { phone, past, ask: ask(SIZE_QUESTION), window: w, model },
    // 창이 크면 내용이 띠 앞쪽에 몰려 읽기 선이 "사이즈 270" 표시를 지나간다. 이 단계는 띠의 비율만 보므로 읽기 선은 뺀다
    links: { ask: askLink },
    flows: [],
  }
  return { scene, metrics: chips({ w, show: ALL_CHIPS }) }
}

// ── 11단계: 요약표 ────────────────────────────────────────
// 줄마다 값은 빠지거나 바뀐 양이고, 창 크기는 설명 줄에 적는다

const DROPPED_WORD = T('밀려남', 'Dropped')
const droppedValue = (n: number) => T(`${DROPPED_WORD.ko} ${fmt(n)}`, `${DROPPED_WORD.en} ${fmt(n)}`)

const bill: PanelEntity = {
  kind: 'panel',
  title: T('창이 넘칠 때', 'When the window overflows'),
  lines: [
    { label: T('오래된 대화 빼기', 'Drop the oldest chat'), value: droppedValue(FIRST_TURN), detail: T('사이즈 270도 함께 빠져요', 'Size 270 goes with it') },
    {
      label: T('창 키우기', 'Use a bigger window'),
      value: droppedValue(droppedAt(WINDOW_SIZES[2]).dropped),
      detail: T(`창 ${fmt(WINDOW_SIZES[2])} · 덜 빠지지만 언젠가 또 넘쳐요`, `Window ${fmt(WINDOW_SIZES[2])} · fills up again later`),
    },
    {
      label: T('요약해 넣기', 'Summarize it'),
      value: T(`${fmt(SUMMARIZED)} → ${SUMMARY}`, `${fmt(SUMMARIZED)} → ${SUMMARY}`),
      detail: T('사이즈 270이 남아요', 'Size 270 stays in'),
    },
  ],
  width: { wide: 268, tall: 330 },
  at: AT.bill,
}

// ── 단계 ──────────────────────────────────────────────────

const t = (w: StripEntity, lang: 'ko' | 'en' = 'ko') => stripTotals({ entity: w, lang })
const AT2000 = droppedAt(WINDOW_SIZES[0])

const steps: Step[] = [
  {
    short: T('잊음', 'Forgot'),
    chapter: 'problem',
    title: T('챗봇이 사이즈를 다시 물어요', 'The chatbot asks for the size again'),
    body: [
      T(
        '지난 레슨의 그 쇼핑몰이에요. 환불 기간을 물었던 고객은 그 뒤로도 챗봇과 한참 대화를 이어 갔어요. 대화를 시작할 때 고객은 <b>"발 사이즈 270이에요"</b>라고 미리 말해 두었어요.',
        'Back to the same online shop. The customer who asked about returns kept chatting with the chatbot for a long while. Right at the start of that chat, they had mentioned, <b>"My foot is 270 mm long."</b>',
      ),
      T(
        '그런데 대화 끝에 고객이 <b>"그럼 몇 사이즈로 주문하면 돼요?"</b>라고 묻자, 챗봇은 <b>"발 사이즈를 알려 주시겠어요?"</b>라고 되물었어요. 처음에 들은 말을 잊어버린 것 같았어요.',
        'Much later, the customer asked, <b>"So which size should I order?"</b> The chatbot replied, <b>"Could you tell me your foot size?"</b> It was as if it had forgotten what it heard at the start.',
      ),
      T(
        '이 레슨에서는 모델이 받는 글을 따라가며 챗봇이 왜 앞에서 들은 말을 놓치는지 알아봐요. 그림에서 점선으로 그린 부분은 뒤에서 차례로 나와요.',
        'This lesson follows the model input to find out why the chatbot loses track of something it was told earlier. The dotted outlines in the picture are parts that show up in later steps.',
      ),
    ],
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T('+ 대화 맨 처음의 말 "발 사이즈 270이에요"', '+ What the customer said at the start: "My foot is 270 mm long"'),
      T('+ 질문 "그럼 몇 사이즈로 주문하면 돼요?"', '+ The question "So which size should I order?"'),
      T('+ 챗봇의 답 "발 사이즈를 알려 주시겠어요?"', '+ The chatbot\'s reply "Could you tell me your foot size?"'),
      T('+ 앞으로 나올 자리(점선): 띠 · 모델', '+ Dotted outlines of what comes next: the strip · model'),
    ],
    metrics: chips({ w: W.over, show: [] }),
    scene: {
      // 자리 표시 띠는 id가 다르다. 그래서 띠 옆에 있던 범례(이름)가 2단계에서 미끄러지지 않고 실제 띠와 오른쪽 아래 범례로 바뀐다
      entities: { phone, past: pastAt(AT.pastTop), ask: ask(SIZE_QUESTION), answer: answer(ASK_SIZE_BACK), soon: W.ghost, model: modelGhost },
      links: {},
      flows: [],
    },
  },
  {
    short: T('다시 보기', 'Look back'),
    chapter: 'setup',
    title: T('모델은 대화를 기억하지 않아요', "The model doesn't remember the chat"),
    body: [
      T(
        '지난 레슨에서 본 장면을 잠깐 다시 볼게요. 고객이 환불 기간을 물었을 때 챗봇은 질문만 보내지 않았어요. 쇼핑몰 안내와 지난 대화를 앞에 놓고 질문을 끝에 붙여 보냈어요. 이렇게 이어 붙인 글이 모델이 받는 글이고, 그림에서는 띠로 그렸어요.',
        "First, a quick look back at lesson 1. When the customer asked about returns, the chatbot didn't send the question by itself. It put the shop notes and the past chat first, added the question at the end, and sent the whole thing to the model. That's the model input, the strip in the picture.",
      ),
      T(
        `모델은 글을 잘게 나눈 조각인 <span class="term">토큰</span> 단위로 읽고 써요. 그때 모델이 받는 글은 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}토큰, 지난 대화 ${PAST_CHAT}토큰, 질문 ${QUESTION.ko}토큰을 더한 ${fmt(READ)}토큰이었어요.`,
        `Lesson 1 called those pieces of text <span class="term">tokens</span>, the units the model reads and writes in. That time, the model input was ${fmt(READ)} tokens: ${fmt(SHOP_NOTES.en)} of shop notes, ${PAST_CHAT} of past chat and ${QUESTION.en} for the question.`,
      ),
      T(
        '모델은 이 글을 한꺼번에 읽고 답을 써요. 답을 쓴 뒤에는 읽은 글을 남겨 두지 않아서, 고객이 새로 물을 때마다 챗봇이 대화 전체를 처음부터 다시 보내요. 그래서 모델이 대화를 기억하는 것처럼 보여요.',
        "The model reads all of it at once and writes a reply. It keeps nothing afterward, so every time the customer asks something new, the chatbot sends the whole conversation again from the start. That's why the model seems to remember the chat.",
      ),
    ],
    forBuilders: T(
      '대부분의 채팅 API는 요청 사이에 상태를 갖지 않아요. 앱이 요청마다 <code>system</code> 프롬프트와 메시지 기록 전체를 다시 보내고, 모델은 그 요청에 든 토큰만 봐요.',
      'Most chat APIs are stateless between requests. Your app resends the <code>system</code> prompt and the full message history every time, and the model sees only the tokens in that request.',
    ),
    changes: [
      T('- 대화 맨 처음의 말, 챗봇의 답', "- The start-of-chat message and the chatbot's reply"),
      T('~ 질문: 지난 레슨의 "운동화 환불 며칠까지 돼요?"', '~ Question: lesson 1\'s "How many days do I have to return sneakers?"'),
      T(
        `+ 띠(모델이 받는 글): 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)} · 지난 대화 ${PAST_CHAT} · 질문 ${QUESTION.ko}`,
        `+ The strip (model input): shop notes ${fmt(SHOP_NOTES.en)} · past chat ${PAST_CHAT} · question ${QUESTION.en}`,
      ),
      T('+ 모델, 휴대폰 → 띠 끝: 질문', '+ Model, and phone → end of the strip: question'),
      T('+ 띠 → 모델: 한꺼번에 읽기', '+ Strip → model: read all at once'),
      T(`~ 채운 양 ${fmt(READ)}토큰`, `~ Used ${fmt(READ)} tokens`),
    ],
    metrics: chips({ w: W.first, show: ['used'] }),
    scene: {
      entities: { phone, ask: ask(ASK), window: W.first, model },
      links: { ask: askLink, read: readLink },
      flows: [readBurst(burstFor(READ))],
    },
  },
  {
    short: T('창', 'Window'),
    chapter: 'insight',
    title: T('모델이 받는 글에는 한도가 있어요', 'The model input has a limit'),
    body: [
      T(
        '그런데 챗봇이 보낼 수 있는 글의 길이에는 한도가 있어요. 모델이 한 번에 받을 수 있는 글의 양이 정해져 있거든요. 이 한도를 컨텍스트 창이라고 하고, 이 강의에서는 줄여서 <span class="term">창</span>이라고 부를게요.',
        'There is a limit, though, on how much text the chatbot can send. A model can only take in so much at once. That limit is called the context window, or the <span class="term">window</span> for short.',
      ),
      T(
        `이 그림의 창은 ${fmt(WINDOW)}토큰이에요. 띠가 창 길이만큼 늘었고, 모델이 받는 글 ${fmt(READ)}토큰은 그 앞쪽만 채워요. 뒤쪽에 비어 있는 칸이 남은 자리 ${fmt(t(W.window).room)}토큰이에요.`,
        `The window in this picture is ${fmt(WINDOW)} tokens. The strip now stretches to the full window, and the ${fmt(READ)}-token model input fills only the front of it. The empty slot behind is the room left, ${fmt(t(W.window, 'en').room)} tokens.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '실제 모델의 창은 이 그림보다 훨씬 커서, 수십만 토큰인 것도 있어요. 그래도 아주 긴 문서를 넣거나 대화를 아주 오래 이어 가면 그 창도 찰 수 있어요.',
        'Real models have far bigger windows than this, some of them hundreds of thousands of tokens. A very long document or a very long conversation can still fill one.',
      ),
    },
    forBuilders: T(
      '컨텍스트 창(context window)에는 입력 토큰과 출력 토큰이 함께 들어가야 해요. 크기는 모델마다 다르니 쓰는 모델의 문서에서 확인하세요.',
      'Input and output tokens together have to fit inside the context window. The size differs from model to model, so check the documentation for the one you use.',
    ),
    changes: [
      T(`~ 띠가 창 길이(${fmt(WINDOW)}토큰)로 늘었어요`, `~ The strip stretches to the window (${fmt(WINDOW)} tokens)`),
      T(`+ 띠 뒤쪽의 빈 칸: 남은 자리 ${fmt(t(W.window).room)}`, `+ Empty slot at the back of the strip: room left ${fmt(t(W.window, 'en').room)}`),
      T('~ 범례 제목: 창 · 채운 양 / 창 크기', '~ Legend title: Window · used / window size'),
      T(
        `~ 창 크기 ${fmt(WINDOW)}토큰 · 남은 자리 ${fmt(t(W.window).room)}토큰`,
        `~ Window size ${fmt(WINDOW)} tokens · room left ${fmt(t(W.window, 'en').room)} tokens`,
      ),
    ],
    metrics: chips({ w: W.window, show: ['window', 'used', 'room'] }),
    scene: {
      entities: { phone, ask: ask(ASK), window: W.window, model },
      links: { ask: askLink, read: readLink },
      flows: [],
    },
  },
  {
    short: T('답 자리', 'Answer room'),
    chapter: 'insight',
    title: T('답을 쓸 자리도 남겨 둬요', 'Room for the answer is kept free'),
    body: [
      T(
        '모델은 답도 같은 창 안에서 써요. 지난 레슨에서 본 것처럼, 새로 쓴 토큰은 모델이 받는 글 끝에 하나씩 붙고 모델은 늘어난 글을 다시 읽으며 다음 토큰을 고르거든요.',
        'The model writes its answer inside the same window. As you saw in lesson 1, each token it writes is added to the end of the model input, and it reads the longer text again to pick the next token.',
      ),
      T(
        `그래서 챗봇은 답을 쓸 자리를 미리 비워 둬요. 이 챗봇은 ${ANSWER_ROOM}토큰을 남겨 두고, 그림에서는 띠 끝의 빗금 친 칸이 그 자리예요. 답 자리까지 넣으면 창에서 채운 양은 ${fmt(t(W.reserved).used)}토큰, 남은 자리는 ${fmt(t(W.reserved).room)}토큰이에요.`,
        `So the chatbot sets aside room for the answer up front. This one keeps ${ANSWER_ROOM} tokens free, shown as the striped slot at the end of the strip. That brings the used amount to ${fmt(t(W.reserved, 'en').used)} tokens and leaves ${fmt(t(W.reserved, 'en').room)}.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('창에는 모델이 받는 글과 앞으로 쓸 답이 함께 들어가야 해요.', 'The window has to hold both the model input and the answer still to be written.'),
    },
    forBuilders: T(
      '답 자리는 최대 출력 토큰 수(<code>max_tokens</code>)로 정해요. 입력 토큰에 이 수를 더한 값이 컨텍스트 창을 넘으면 요청이 거절되거나 답이 잘릴 수 있어요.',
      'The answer room is the maximum number of output tokens (<code>max_tokens</code>). If input tokens plus that number exceed the context window, the request can be rejected or the answer cut short.',
    ),
    changes: [
      T(`+ 띠 끝: 답 자리 ${ANSWER_ROOM}(빗금)`, `+ End of the strip: answer room ${ANSWER_ROOM} (striped)`),
      T(
        `~ 채운 양 ${fmt(t(W.reserved).used)}토큰 · 남은 자리 ${fmt(t(W.reserved).room)}토큰`,
        `~ Used ${fmt(t(W.reserved, 'en').used)} tokens · room left ${fmt(t(W.reserved, 'en').room)} tokens`,
      ),
    ],
    metrics: chips({ w: W.reserved, show: ['window', 'used', 'room'] }),
    scene: {
      entities: { phone, ask: ask(ASK), window: W.reserved, model },
      links: { ask: askLink, read: readLink },
      flows: [],
    },
  },
  {
    short: T('쌓임', 'Pile-up'),
    chapter: 'problem',
    title: T('대화가 길어지면 남은 자리가 줄어요', 'A longer chat leaves less room'),
    body: [
      T(
        '환불 이야기가 끝난 뒤 고객은 색상과 배송, 교환 방법을 차례로 물었어요. 챗봇은 물을 때마다 대화 전체를 다시 보내니, 모델이 받는 글에서 지난 대화가 점점 길어져요.',
        'Once the returns question was settled, the customer went on to ask about colors, delivery and exchanges. Since the chatbot sends the whole conversation every time, the past chat inside the model input keeps growing.',
      ),
      T(
        `이제 지난 대화는 ${fmt(PAST_LONG.ko)}토큰이에요. 그림에서는 맨 처음 주고받은 ${FIRST_TURN}토큰과 그 뒤 대화 ${fmt(LATER.ko)}토큰으로 나눠 그렸어요. 고객이 "발 사이즈 270이에요"라고 한 말은 처음 ${FIRST_TURN}토큰 안에 있고, 그림의 "사이즈 270" 표시가 그 자리를 가리켜요.`,
        `The past chat is now ${fmt(PAST_LONG.en)} tokens. The picture splits it into the first exchange, ${FIRST_TURN} tokens, and the later chat, ${fmt(LATER.en)}. The customer's "My foot is 270 mm long" is inside those first ${FIRST_TURN} tokens, where the "Size 270" tag points.`,
      ),
      T(
        `여기에 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}토큰과 답 자리 ${ANSWER_ROOM}토큰을 더하면 딱 ${fmt(WINDOW)}토큰이에요. 다음 질문이 오기도 전에 창이 꽉 찼어요.`,
        `Add the shop notes (${fmt(SHOP_NOTES.en)}) and the answer room (${ANSWER_ROOM}), and it comes to exactly ${fmt(WINDOW)} tokens. The window is full before the next question even arrives.`,
      ),
    ],
    changes: [
      T('- 질문 "운동화 환불 며칠까지 돼요?", 휴대폰 → 띠 선, 띠 → 모델 선', '- The question "How many days do I have to return sneakers?", the phone → strip line and the strip → model line'),
      T('- 띠의 질문 칸(다음 질문은 아직 오지 않았어요)', '- The question slot in the strip (the next question has not arrived yet)'),
      T('+ 대화 맨 처음의 말 "발 사이즈 270이에요"', '+ What the customer said at the start: "My foot is 270 mm long"'),
      T(
        `~ 지난 대화 ${PAST_CHAT} → ${fmt(PAST_LONG.ko)}: 첫 대화 ${FIRST_TURN}("사이즈 270" 표시) + 그 뒤 대화 ${fmt(LATER.ko)}`,
        `~ Past chat ${PAST_CHAT} → ${fmt(PAST_LONG.en)}: first exchange ${FIRST_TURN} (tagged "Size 270") + later chat ${fmt(LATER.en)}`,
      ),
      T(`~ 채운 양 ${fmt(WINDOW)}토큰 · 남은 자리 0토큰`, `~ Used ${fmt(WINDOW)} tokens · room left 0 tokens`),
    ],
    metrics: chips({ w: W.full, show: ['window', 'used', 'room'] }),
    scene: {
      // 띠 → 모델 선은 없다: 창이 꽉 차 보낼 수 없는 단계들(5~7)이다. 읽기는 8단계에서 묶음과 함께 나온다
      entities: { phone, past, window: W.full, model },
      links: {},
      flows: [],
    },
  },
  {
    short: T('넘침', 'Overflow'),
    chapter: 'problem',
    title: T('다음 질문이 들어갈 자리가 없어요', "There's no room for the next question"),
    body: [
      T(
        `그다음 고객이 "그럼 몇 사이즈로 주문하면 돼요?"라고 물었어요. 챗봇은 이 ${NEXT_QUESTION}토큰짜리 질문을 이번에도 맨 끝 질문 칸에 넣어요.`,
        `Next the customer asked, "So which size should I order?" As always, the chatbot puts this ${NEXT_QUESTION}-token question in the question slot at the very end.`,
      ),
      T(
        `그러면 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}, 지난 대화 ${fmt(PAST_LONG.ko)}, 질문 ${NEXT_QUESTION}, 답 자리 ${ANSWER_ROOM}을 더해 ${fmt(t(W.over).used)}토큰이 돼요. 창보다 ${t(W.over).over}토큰 많으니, 딱 새 질문만큼 넘쳐요. 그림에서 띠 끝 너머로 삐져나온 빨간 칸이 넘친 ${t(W.over).over}토큰이에요.`,
        `Now the shop notes (${fmt(SHOP_NOTES.en)}), past chat (${fmt(PAST_LONG.en)}), question (${NEXT_QUESTION}) and answer room (${ANSWER_ROOM}) add up to ${fmt(t(W.over, 'en').used)} tokens. That's ${t(W.over, 'en').over} more than the window holds, as much as the whole new question. The red piece sticking out past the end of the strip is those ${t(W.over, 'en').over} extra tokens.`,
      ),
      T(
        '창보다 긴 글은 모델이 한 번에 받지 못해요. 그래서 챗봇은 보내기 전에 무엇인가를 빼야 해요.',
        "The model can't take in more than its window at once, so the chatbot has to drop something before it sends.",
      ),
    ],
    callout: {
      kind: 'next',
      text: T('챗봇이 무엇을 빼는지는 다음 단계에서 봐요.', 'The next step shows what the chatbot drops.'),
    },
    forBuilders: T(
      '입력 토큰과 <code>max_tokens</code>의 합이 컨텍스트 창을 넘으면 API가 요청을 거절하는 경우가 많아요. 그래서 앱이 보내기 전에 토큰 수를 세어 맞춰야 해요.',
      'If input tokens plus <code>max_tokens</code> exceed the context window, many APIs reject the request. Your app has to count tokens and drop what does not fit before it sends.',
    ),
    changes: [
      T('+ 질문 "그럼 몇 사이즈로 주문하면 돼요?"', '+ The question "So which size should I order?"'),
      T('+ 휴대폰 → 띠: 질문', '+ Phone → strip: question'),
      T(`+ 띠의 질문 칸 ${NEXT_QUESTION}토큰`, `+ Question slot in the strip, ${NEXT_QUESTION} tokens`),
      T(`+ 띠 끝 너머: 넘침 ${t(W.over).over}(빨간 윤곽)`, `+ Past the end of the strip: overflow ${t(W.over, 'en').over} (red outline)`),
      T(
        `~ 채운 양 ${fmt(t(W.over).used)}토큰 · 남은 자리 −${t(W.over).over}토큰`,
        `~ Used ${fmt(t(W.over, 'en').used)} tokens · room left −${t(W.over, 'en').over} tokens`,
      ),
    ],
    metrics: chips({ w: W.over, show: ['window', 'used', 'room'] }),
    scene: {
      entities: { phone, past, ask: ask(SIZE_QUESTION), window: W.over, model },
      links: { ask: askLink },
      flows: [askBurst(NEXT_QUESTION)],
    },
  },
  {
    short: T('빼기', 'Drop'),
    chapter: 'technique',
    title: T('챗봇은 가장 오래된 대화부터 빼요', 'The chatbot drops the oldest chat first'),
    body: [
      T(
        '이 쇼핑몰의 챗봇은 넘치면 가장 오래된 대화부터 빼요. 쇼핑몰 안내는 빼지 않고 늘 맨 앞에 남겨요.',
        "When the window overflows, this shop's chatbot drops the oldest part of the conversation first. The shop notes always stay at the front and are never dropped.",
      ),
      T(
        `그래서 맨 처음 주고받은 ${FIRST_TURN}토큰이 띠에서 빠져나와 띠 바깥 바닥에 놓였어요. "발 사이즈 270이에요"가 그 안에 있으니 "사이즈 270" 표시도 함께 빠졌어요.`,
        `So the first exchange, ${FIRST_TURN} tokens, comes out of the strip and lands on the floor just off the start of the strip. "My foot is 270 mm long" was part of it, so the "Size 270" tag goes along.`,
      ),
      T(
        `이제 모델이 받는 글은 ${fmt(inputOf(W.dropped))}토큰이고, 답 자리까지 채운 양은 ${fmt(t(W.dropped).used)}토큰, 남은 자리는 ${t(W.dropped).room}토큰이에요. 질문과 답 자리가 모두 창 안에 들어갔어요.`,
        `The model input is now ${fmt(inputOf(W.dropped, 'en'))} tokens. With the answer room, the used amount is ${fmt(t(W.dropped, 'en').used)} tokens, leaving ${t(W.dropped, 'en').room}, so the question and the answer room both fit.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '모든 챗봇이 이렇게 하지는 않아요. 오래된 대화를 요약해 두는 챗봇도 있고, 새 대화를 열라고 알려 주는 챗봇도 있어요.',
        'Not every chatbot works this way. Some summarize the older part of the chat, and some tell you to start a new conversation.',
      ),
    },
    forBuilders: T(
      '오래된 메시지부터 지우는 방식을 슬라이딩 창(sliding window)이라고 해요. 질문만 남고 답이 빠지는 일이 없도록 질문과 답을 한 쌍으로 지우고, <code>system</code> 프롬프트는 늘 남겨 두세요.',
      'Dropping the oldest messages first is called a sliding window. Drop whole exchanges so a question never loses its answer, and always keep the <code>system</code> prompt.',
    ),
    changes: [
      T(
        `~ 첫 대화 ${FIRST_TURN}토큰이 띠 바깥 바닥으로 빠짐("사이즈 270" 표시와 함께)`,
        `~ The first exchange (${FIRST_TURN} tokens) is dropped onto the floor just off the start of the strip, with its "Size 270" tag`,
      ),
      T('- 넘침', '- Overflow'),
      T(
        `~ 채운 양 ${fmt(t(W.dropped).used)}토큰 · 남은 자리 ${t(W.dropped).room}토큰 · 밀려난 양 ${FIRST_TURN}토큰`,
        `~ Used ${fmt(t(W.dropped, 'en').used)} tokens · room left ${t(W.dropped, 'en').room} tokens · dropped ${FIRST_TURN} tokens`,
      ),
    ],
    metrics: chips({ w: W.dropped, show: ALL_CHIPS }),
    scene: {
      entities: { phone, past, ask: ask(SIZE_QUESTION), window: W.dropped, model },
      links: { ask: askLink },
      flows: [],
    },
  },
  {
    short: T('못 본 글', 'Never seen'),
    chapter: 'insight',
    title: T('모델은 잊은 게 아니라 보지 못했어요', "It wasn't in what the model got"),
    body: [
      T(
        `챗봇이 가장 오래된 대화를 뺀 나머지를 모델에게 보냈어요. 그림에서 점들이 띠에서 모델로 몰려가지만, 띠 바깥에 놓인 덩어리에서는 하나도 가지 않아요. 모델은 이 ${fmt(inputOf(W.dropped))}토큰만 읽어요.`,
        `The chatbot sent the model everything except the oldest exchange. In the picture the dots rush from the strip to the model, but none leave the chunk lying off the start of the strip. The model reads only these ${fmt(inputOf(W.dropped, 'en'))} tokens.`,
      ),
      T(
        '"발 사이즈 270이에요"는 그 안에 없으니 모델은 고객의 사이즈를 알 길이 없어요. 그래서 "발 사이즈를 알려 주시겠어요?"라고 되물었어요.',
        '"My foot is 270 mm long" isn\'t in there, so the model has no way of knowing the size. That\'s why it asked, "Could you tell me your foot size?"',
      ),
      T(
        '고객 눈에는 챗봇이 잊은 것처럼 보여요. 하지만 모델은 그 말을 이번에 받지 못했을 뿐이에요. 모델은 매번 받은 글만 보고 답하니, 챗봇이 뺀 말은 모델에게 처음부터 하지 않은 말과 같아요.',
        "To the customer, it looks like the chatbot forgot. The model didn't receive those words this time. It answers only from the text it's given, so anything the chatbot dropped might as well never have been said.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '창 안에 들어 있어도 글이 아주 길면 가운데 부분이 덜 쓰이기도 해요. 자세한 내용은 "긴 자료 다루기" 레슨에서 봐요.',
        'Even inside the window, when a text gets very long, the part in the middle can get used less. The lesson "Working with long material" covers this.',
      ),
    },
    forBuilders: T(
      '모델은 요청에 없는 토큰을 볼 수 없어요. 사이즈나 주문 번호처럼 꼭 지켜야 할 사실은 오래된 기록을 빼도 남도록 <code>system</code> 프롬프트나 따로 적어 둔 메모에 넣으세요.',
      'The model cannot see tokens that are not in the request. Facts that must survive, like a size or an order number, belong in the <code>system</code> prompt or a separate memory note that dropping old history never touches.',
    ),
    changes: [
      T('+ 띠 → 모델: 한꺼번에 읽기(띠 바깥의 덩어리에서는 가지 않아요)', '+ Strip → model: read all at once (nothing comes from the chunk off the start of the strip)'),
      T('+ 챗봇의 답 "발 사이즈를 알려 주시겠어요?"', '+ The chatbot\'s reply "Could you tell me your foot size?"'),
      T('+ 모델 → 휴대폰: 답', '+ Model → phone: answer'),
    ],
    metrics: chips({ w: W.dropped, show: ALL_CHIPS }),
    scene: {
      // 고객은 분명히 말했지만 그 말이 모델에게 가지 않았다는 것을 한 화면에서 보도록, 넓은 배치에서는 대화 맨 처음의 말을 남겨 둔다.
      // 좁은 배치에는 자리가 없다. 위는 범례와 밀려난 덩어리가, 아래 한 줄은 질문과 답이 쓰고, 쌓으면 그림 전체가 0.54배로 줄어든다
      entities: { phone, past: { ...past, only: 'wide' }, ask: ask(SIZE_QUESTION), answer: answer(ASK_SIZE_BACK), window: W.dropped, model },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: [readBurst(burstFor(inputOf(W.dropped)))],
    },
  },
  {
    short: T('창 키우기', 'Bigger window'),
    chapter: 'tradeoff',
    title: T('창을 키워도 한도는 남아요', 'A bigger window still has a limit'),
    body: [
      T(
        '창을 키우면 빼야 할 대화가 줄어요. 그림 아래의 창 크기 조절 막대를 움직여 보세요. 띠의 길이는 그대로이고, 창이 클수록 같은 대화가 띠의 앞쪽만 차지해요.',
        'A bigger window means less gets dropped. Move the window size slider under the picture. The strip stays the same length, and the bigger the window, the less of it the same conversation takes up.',
      ),
      T(
        `창이 ${fmt(WINDOW_SIZES[0])}토큰이면 챗봇이 지난 대화를 ${fmt(AT2000.dropped)}토큰이나 빼야 해요. 대화 맨 처음부터 ${AT2000.count}번 주고받은 분량이에요. ${fmt(WINDOW)}토큰이면 ${FIRST_TURN}토큰을 빼고, ${fmt(WINDOW_SIZES[2])}토큰부터는 모두 들어가요.`,
        `With a ${fmt(WINDOW_SIZES[0])}-token window, the chatbot has to drop ${fmt(AT2000.dropped)} tokens of past chat, the oldest ${AT2000.count} exchanges. At ${fmt(WINDOW)} it drops ${FIRST_TURN}, and from ${fmt(WINDOW_SIZES[2])} up nothing is dropped.`,
      ),
      T(
        '그래도 대화가 더 길어지면 큰 창도 언젠가 넘쳐요. 게다가 모델이 받는 글이 길수록 읽는 시간도 늘어서, 지난 레슨에서 본 것처럼 첫 글자가 늦게 떠요.',
        "There's still a limit. Keep the conversation going and even a big window fills up eventually. And the longer the model input, the longer the model spends reading it, so the first token shows up later, just as in lesson 1.",
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '긴 대화에서 챗봇이 앞의 말을 놓치는 것 같으면, 중요한 사실을 다시 말해 주세요. 이야기가 바뀌었다면 새 대화를 열고 요점부터 적는 편이 나아요.',
        'If a chatbot seems to lose track of something you said early in a long chat, say it again. If the topic has changed, start a new conversation and open with the key facts.',
      ),
    },
    forBuilders: T(
      '창이 큰 모델은 긴 입력을 받지만, 입력이 길면 첫 토큰이 늦어지고 입력 토큰 요금도 그만큼 붙어요. 창을 다 채우기보다 필요한 기록만 보내는 편이 빠르고 싸요.',
      'Models with big windows accept long inputs, but a long input delays the first token and is billed for every input token. Sending only the history you need is faster and cheaper than filling the window.',
    ),
    changes: [
      T('+ 직접 해 보기: 창 크기', '+ Try it: window size'),
      T("- 챗봇의 답, 모델 → 휴대폰 선", "- The chatbot's reply and the model → phone line"),
      T('- 띠 → 모델 선과 읽기 묶음(이 단계는 띠의 비율만 봐요)', '- The strip → model line and the dots being read (this step is only about the strip)'),
      T(
        `~ 창 ${fmt(WINDOW_SIZES[2])}토큰에서 시작: 첫 대화가 띠로 돌아오고 밀려난 양 0`,
        `~ Starts at an ${fmt(WINDOW_SIZES[2])}-token window: the first exchange is back in the strip and nothing is dropped`,
      ),
    ],
    control: {
      type: 'slider',
      id: 'window-size',
      label: T('창 크기', 'Window size'),
      min: 1,
      max: WINDOW_SIZES.length,
      step: 1,
      initial: WINDOW_DEFAULT,
      format: (v) => {
        const w = windowAt(v)
        return T(`${fmt(w)}토큰`, `${fmt(w)} tokens`)
      },
    },
    view: windowView,
    ...windowView(WINDOW_DEFAULT),
  },
  {
    short: T('요약', 'Summary'),
    chapter: 'solution',
    title: T('오래된 대화를 요약해서 넣어요', 'Summarize the old chat instead'),
    body: [
      T(
        `6단계의 넘친 창으로 돌아가 볼게요. 이번에는 챗봇이 오래된 대화를 빼는 대신 줄여서 넣어요. 맨 처음 주고받은 ${FIRST_TURN}토큰과 그 뒤로 ${SUMMARIZED_TURNS - 1}번 주고받은 ${fmt(SUMMARIZED - FIRST_TURN)}토큰, 모두 ${fmt(SUMMARIZED)}토큰을 ${SUMMARY}토큰짜리 요약 하나로 바꿨어요.`,
        `Now go back to the overflow in step 6. This time the chatbot shortens the old chat instead of dropping it, replacing ${fmt(SUMMARIZED)} tokens, the first exchange (${FIRST_TURN}) plus the ${SUMMARIZED_TURNS - 1} exchanges after it (${fmt(SUMMARIZED - FIRST_TURN)}), with a single ${SUMMARY}-token summary.`,
      ),
      T(
        '요약에는 "발 사이즈 270"이 남아 있어요. 모델은 요약까지 한꺼번에 읽고 "270 사이즈로 주문하시면 돼요."라고 답했어요.',
        'The summary still says the customer\'s foot is 270 mm. The model reads it along with everything else and answers, "Size 270 should fit you."',
      ),
      T(
        `모델이 받는 글은 ${fmt(inputOf(W.summary))}토큰, 답 자리까지 채운 양은 ${fmt(t(W.summary).used)}토큰이고, 남은 자리는 ${fmt(t(W.summary).room)}토큰이에요. 빼는 대화는 없어요.`,
        `The model input comes to ${fmt(inputOf(W.summary, 'en'))} tokens, ${fmt(t(W.summary, 'en').used)} with the answer room, leaving ${fmt(t(W.summary, 'en').room)}. Nothing is dropped.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '요약에 담지 않은 내용은 잃어요. 무엇을 남길지는 요약을 만들 때 정해지니, 꼭 필요한 사실이 빠지기도 해요.',
        "Details left out of a summary are lost. What stays is decided when the summary is made, and sometimes a fact you needed doesn't make it.",
      ),
    },
    forBuilders: T(
      '요약도 모델이 써요. 모델을 한 번 더 호출하니 시간과 비용이 들어요. 보통 오래된 메시지를 모아 요약을 만들어 두고, 새 요청에는 요약과 최근 메시지를 보내요. 사이즈처럼 꼭 남길 사실은 요약과 따로 저장해 두면 안전해요.',
      'The summary is written by a model too, so it costs an extra call in time and money. A common setup summarizes older messages once and sends the summary plus recent messages with each request. Facts that must survive, like a size, are safer stored separately from the summary.',
    ),
    changes: [
      T(
        `~ 가장 오래된 대화 ${fmt(SUMMARIZED)}토큰 → 요약 ${SUMMARY}토큰("사이즈 270" 표시)`,
        `~ The oldest ${fmt(SUMMARIZED)} tokens of chat → an ${SUMMARY}-token summary (tagged "Size 270")`,
      ),
      T(`~ 그 뒤 대화 → 최근 대화 ${fmt(RECENT.ko)}토큰`, `~ Later chat → recent chat, ${fmt(RECENT.en)} tokens`),
      T('+ 챗봇의 답 "270 사이즈로 주문하시면 돼요."', '+ The chatbot\'s reply "Size 270 should fit you."'),
      T('+ 띠 → 모델: 한꺼번에 읽기, 모델 → 휴대폰: 답', '+ Strip → model: read all at once, and model → phone: answer'),
      T('- 직접 해 보기(창 크기), 대화 맨 처음의 말', '- Try it (window size) and the start-of-chat message'),
      T(
        `~ 창 ${fmt(WINDOW)}토큰 · 채운 양 ${fmt(t(W.summary).used)}토큰 · 남은 자리 ${fmt(t(W.summary).room)}토큰 · 밀려난 양 0토큰`,
        `~ Window ${fmt(WINDOW)} tokens · used ${fmt(t(W.summary, 'en').used)} tokens · room left ${fmt(t(W.summary, 'en').room)} tokens · dropped 0 tokens`,
      ),
    ],
    metrics: chips({ w: W.summary, show: ALL_CHIPS }),
    scene: {
      entities: { phone, ask: ask(SIZE_QUESTION), answer: answer(ANSWER_270), window: W.summary, model },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: [readBurst(burstFor(inputOf(W.summary)))],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('대화가 길어질 때 생기는 일', 'What happens as a chat grows'),
    body: [
      T(
        '처음 문제로 돌아가 볼게요. 챗봇이 대화 맨 처음에 들은 사이즈를 다시 물은 것은 모델이 그 말을 받지 못해서였어요. 모델은 대화를 기억하지 않고, 챗봇이 매번 보내는 글만 읽어요.',
        'Back to the problem we started with. The chatbot asked for the size again because the model never received the message that had it. The model remembers nothing between turns and reads only what the chatbot sends each time.',
      ),
      T(
        `그 글은 창 ${fmt(WINDOW)}토큰 안에 들어가야 해요. 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}토큰과 답 자리 ${ANSWER_ROOM}토큰이 늘 자리를 차지하고, 나머지를 지난 대화와 질문이 나눠 써요. 대화가 길어져 넘치자 이 챗봇은 가장 오래된 대화부터 뺐고, 그때 사이즈 270도 함께 빠졌어요.`,
        `That text has to fit in a ${fmt(WINDOW)}-token window. The shop notes (${fmt(SHOP_NOTES.en)}) and the answer room (${ANSWER_ROOM}) always take their share, and the past chat and the question split what's left. When the long chat overflowed, this chatbot dropped the oldest part first, and the size went with it.`,
      ),
      T(
        '넘칠 때 쓸 수 있는 방법은 그림의 요약표에 적은 세 가지예요. 오래된 대화를 빼면 앞의 말을 잃어요. 창을 키우면 덜 빠지지만 언젠가 또 넘치고 첫 글자도 늦어져요. 요약하면 중요한 사실을 남길 수 있지만 요약에 담지 않은 내용은 잃어요.',
        'The panel in the picture lists three ways to handle an overflow, each with how much it drops or changes. Dropping the oldest chat loses what was said early on. A bigger window drops less, but it fills up eventually and the first token comes later. A summary can keep the important facts, but any detail it leaves out is gone.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨은 "왜 매번 답이 다른가"예요. 같은 질문에도 답이 조금씩 달라지는 이유를 봐요.',
        'The next lesson, "Why the answer changes every time," looks at why the same question can get slightly different answers.',
      ),
    },
    forBuilders: T(
      '실제 서비스는 셋을 섞어 써요. <code>system</code> 프롬프트는 고정하고, 최근 메시지는 그대로 보내고, 오래된 메시지는 요약하고, 꼭 지켜야 할 사실은 따로 저장해 매번 넣어요. 앞부분을 고정해 두면 프롬프트 캐시로 읽기 시간과 비용도 줄일 수 있어요. 운영 모듈의 "프롬프트 캐시" 레슨에서 다뤄요.',
      'Real products mix all three. They keep the <code>system</code> prompt fixed, send recent messages as they are, summarize older ones, and store must-keep facts separately so they go in every time. A fixed opening also lets prompt caching cut reading time and cost, which the "Prompt caching" lesson in the Operations module covers.',
    ),
    changes: [
      T('+ 요약표: 창이 넘칠 때의 세 방법(줄마다 빠지거나 바뀐 양)', '+ Panel: three ways to handle an overflowing window, each with the amount dropped or changed'),
      T('- 질문·답 말풍선(요약표가 그 자리를 써요)', '- Question and answer bubbles (the panel takes their place)'),
    ],
    metrics: chips({ w: W.recap, show: ALL_CHIPS }),
    scene: {
      entities: { phone, window: W.recap, model, bill },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: [],
    },
  },
]

export const tokensAndMemory: Lesson = {
  id: 'tokens-and-memory',
  title: T('토큰과 기억의 한계', 'Tokens and the limits of memory'),
  summary: T(
    '대화가 길어지면 챗봇이 왜 앞에서 들은 말을 놓치는지, 모델이 받는 글의 한도를 따라가며 봐요.',
    'Follow the limit on what a model can take in, and see why a chatbot loses track of things said early in a long chat.',
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 창 크기 · 남은 자리 · 채운 양 · 밀려난 양. 좁은 화면(칩 줄 254px)에서는 칩이 두 개 반만 보인다.
  // 그래서 6단계(남은 자리·채운 양)와 7단계(채운 양·밀려난 양)에 함께 바뀌는 칩을 이웃하게 두어, 바뀐 칩 둘이 한 화면에 들어오게 한다
  metrics: [
    { id: 'window', label: T('창 크기', 'Window size'), icon: 'window' },
    { id: 'room', label: T('남은 자리', 'Room left'), icon: 'room' },
    { id: 'used', label: T('채운 양', 'Used'), icon: 'fill' },
    { id: 'dropped', label: T('밀려난 양', 'Dropped'), icon: 'drop' },
  ],
  legend: ['prompt'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read') },
  goals: [
    { text: T('창이 무엇인지 말할 수 있어요', 'Explain what the window is'), step: 3 },
    { text: T('답을 쓸 자리도 창 안에 있어야 하는 이유를 알아요', 'Know why the answer needs room inside the window'), step: 4 },
    { text: T('창이 넘치면 챗봇이 무엇을 하는지 알아요', 'Know what the chatbot does when the window overflows'), step: 7 },
    { text: T('챗봇이 앞의 말을 놓치는 이유를 설명할 수 있어요', 'Explain why the chatbot loses earlier messages'), step: 8 },
    { text: T('창 키우기와 요약의 차이를 알아요', 'Tell a bigger window from a summary'), step: 10 },
  ],
  steps,
}
