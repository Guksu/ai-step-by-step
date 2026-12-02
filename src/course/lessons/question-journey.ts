// 1강 — 질문 하나의 여행. 단계 표는 docs/research/2026-11-30-reference-and-curriculum.md 2.3절, 선과 흐름은 docs/design.md 7절.
// 예시는 온라인 쇼핑몰의 고객센터 챗봇이다. 특정 쇼핑몰의 이름·실제 규정을 쓰지 않는다.
// 숫자는 설명을 위한 견본이다. 숫자끼리는 맞춘다: 전체 = 첫 글자까지 + 답 조각 수 ÷ 쓰는 속도.
// 그림은 "먼저 전부 읽고(촘촘한 묶음 한 번), 그다음 하나씩 쓰고, 쓴 조각은 받는 글 끝에 붙어 다시 읽힌다"를 말해야 한다.
import type { BarItem, CardEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripSegment, Text, TokensEntity } from '../../engine/types'
import { bars, bubble, fmt, metricsOf, perSecond, pieces, s1, seconds, segment, strip, T } from '../lib'
import type { Lesson, Step } from '../types'

// ── 숫자(견본) ────────────────────────────────────────────
// 같은 질문도 언어마다 조각 수가 다르다(한국어 9, 영어 11). 쇼핑몰 안내를 그만큼 맞춰 합계는 두 언어 모두 1,200이다.

const QUESTION = { ko: 9, en: 11 }
const SHOP_NOTES = { ko: 820, en: 818 }
const PAST_CHAT = 371
const READ = 1200
const LONG_PAST_CHAT = 8171
const LONG_READ = 9000
const FIRST = 0.4
const LONG_FIRST = 1.1
const SPEED = 50
const ANSWER = 40
const LONGEST = 430

const writeTime = (n: number) => n / SPEED
const BASE_TOTAL = FIRST + writeTime(ANSWER) // 1.2
const LONG_CHAT_TOTAL = LONG_FIRST + writeTime(ANSWER) // 1.9
const LONG_ANSWER_TOTAL = FIRST + writeTime(LONGEST) // 9.0

// 읽기 묶음의 길이는 첫 글자까지 걸린 시간에 비례한다(같은 속도로 지나가므로 지나가는 데 걸리는 시간이 곧 길이)
const READ_BURST = 24
const READ_GAP = 6
const LONG_READ_BURST = Math.round((READ_BURST * LONG_FIRST) / FIRST) // 66

// ── 지표 ──────────────────────────────────────────────────

const metrics = ({ read, first, speed, total, bad = [] }: { read?: number; first?: number; speed?: number; total?: number; bad?: string[] }) =>
  metricsOf({
    values: {
      read: read === undefined ? undefined : pieces(read),
      first: first === undefined ? undefined : seconds(first),
      speed: speed === undefined ? undefined : perSecond(speed),
      total: total === undefined ? undefined : seconds(total),
    },
    bad,
  })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행].
// 넓은 배치: 띠가 위에서 오른쪽 아래로 비스듬히 눕고, 휴대폰은 왼쪽, 모델은 가운데 앞. 말풍선은 왼쪽 아래, 후보·정산표는 오른쪽.
// 좁은 배치: 띠(위) → 모델(가운데) → 휴대폰(그 아래 앞). 범례는 맨 위, 카드는 맨 아래.

const AT: Record<string, Placement> = {
  phone: { wide: [-190, 240], tall: [0, 166] },
  model: { wide: [240, 240], tall: [162, 86] },
  window: { wide: [10, -10], tall: [-110, -66] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  ask: { wide: [0.2, 3.4], tall: [0.12, 6.3] },
  answer: { wide: [0.2, 4.72], tall: [0.12, 7.85] },
  longAnswer: { wide: [0.2, 4.72], tall: [0.12, 7.4] },
  pieces: { wide: [0.2, 4.72], tall: [0.12, 7.85] },
  next: { wide: [9.3, 3.9], tall: [3.12, 6.3] },
  bill: { wide: [0.2, 3.9], tall: [0.12, 6.2] },
}

// ── 부품(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: AT.phone }

const ASK = T('운동화 환불 며칠까지 돼요?', 'How many days do I have to return sneakers?')
const ASK_ALL = T('환불 규정 전부 알려 줘', 'Tell me the whole return policy')

/** narrow: 좁은 배치에서 오른쪽에 후보 카드가 있는 단계(5~7)는 반 폭만 쓴다 */
const ask = (text: Text, { narrow = false }: { narrow?: boolean } = {}) =>
  bubble({ from: 'user', name: T('고객', 'Customer'), text, maxWidth: { wide: 250, tall: narrow ? 158 : 330 }, at: AT.ask })

// 한 낱말이 여러 조각이 된다: "운동화"는 세 조각, "sneakers"는 두 조각
const PIECES_KO = ['운', '동', '화', ' 환불', ' 며칠', '까지', ' 돼', '요', '?']
const PIECES_EN = ['How', ' many', ' days', ' do', ' I', ' have', ' to', ' return', ' sne', 'akers', '?']

const piecesEntity: TokensEntity = {
  kind: 'tokens',
  role: 'user',
  caption: T(`질문을 나눈 조각 ${QUESTION.ko}개`, `The question as ${QUESTION.en} tokens`),
  // 두 언어의 조각 수가 다르다
  items: { ko: PIECES_KO, en: PIECES_EN },
  maxWidth: { wide: 330, tall: 330 },
  at: AT.pieces,
}

const WINDOW_NAME = T('모델이 받는 글', 'Model input')
const ANSWER_LABEL = T('답', 'answer')

const seg = {
  notes: (): StripSegment => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SHOP_NOTES, role: 'system' }),
  past: (size = PAST_CHAT): StripSegment => segment({ id: 'past', label: T('지난 대화', 'Past chat'), size, role: 'data' }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: QUESTION, role: 'user' }),
  answer: (size: number): StripSegment => segment({ id: 'answer', label: T('답', 'Answer'), size, role: 'model' }),
}

/** 띠: 이 레슨에서는 capacity 없이 쓴다(창의 한계는 2강). 제목의 수는 칩 "읽은 양"과 같다 */
const windowStrip = (segments: StripSegment[], { ghost = false }: { ghost?: boolean } = {}) =>
  strip({ name: WINDOW_NAME, segments, at: AT.window, legendAt: AT.legend, ghost, answerId: 'answer', answerName: ANSWER_LABEL })

const baseSegments = () => [seg.notes(), seg.past(), seg.question()]

const model: CardEntity = { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: AT.model }
const modelGhost: CardEntity = { ...model, ghost: true }

const NEXT_TITLE = T('다음 조각 후보', 'Next token options')
const next = ({ items, picked }: { items: BarItem[]; picked: number }) => bars({ title: NEXT_TITLE, items, picked, at: AT.next })

const FIRST_PICK = next({
  picked: 0,
  items: [
    { label: T('받은', 'You'), p: 0.46 },
    { label: T('상품', 'Yes'), p: 0.18 },
    { label: T('구매', 'Items'), p: 0.14 },
    { label: T('7일', 'Our'), p: 0.12 },
    { label: T('환불', 'Sure'), p: 0.1 },
  ],
})
const SECOND_PICK = next({
  picked: 0,
  items: [
    { label: T('날', 'can'), p: 0.58 },
    { label: T('후', 'have'), p: 0.15 },
    { label: T('다음', 'may'), p: 0.11 },
    { label: T('때', 'will'), p: 0.09 },
    { label: T('뒤', 'need'), p: 0.07 },
  ],
})
const END_PICK = next({
  picked: 0,
  items: [
    { label: T('[끝]', '[end]'), p: 0.71 },
    { label: T('감사', 'Thanks'), p: 0.12 },
    { label: T('혹시', 'If'), p: 0.08 },
    { label: T('더', 'Also'), p: 0.05 },
    { label: T('문의', 'Feel'), p: 0.04 },
  ],
})

// 답은 쇼핑몰 안내(모델이 받는 글의 앞부분)에 적힌 규정에서 나온다. 40조각 — 한글 47자(조각당 1~2자)
const ANSWER_TEXT = T(
  '받은 날부터 7일 안에 환불을 신청하면 돼요. 신지 않은 새 상품이어야 하고, 상자와 구성품도 함께 보내 주세요.',
  'You can ask for a refund within 7 days of receiving them. They must be new and unworn, and please send the box and all parts back too.',
)

const answerName = (n: number) => T(`챗봇 · ${fmt(n)}조각`, `Chatbot · ${fmt(n)} tokens`)
const WRITING = T('챗봇 · 쓰는 중', 'Chatbot · writing')

const answer = ({ text, name, typing, live }: { text: Text; name: Text; typing?: number; live?: { flow: string; from: number } }) =>
  bubble({ from: 'ai', name, text, typing, live, maxLines: 3, maxWidth: { wide: 250, tall: 158 }, at: AT.answer })

/** 9단계의 긴 답: 조각 수 막대를 두고 글은 세 줄까지. 좁은 배치에서는 폭을 다 쓴다 */
const longAnswer = ({ text, total, partial }: { text: Text; total: number; partial?: true }) => ({
  ...bubble({ from: 'ai', name: answerName(total), text, maxLines: 3, maxWidth: { wide: 260, tall: 330 }, at: AT.longAnswer }),
  pieces: { total, max: LONGEST, ...(partial ? { partial } : {}) },
})

const caseLine = ({ label, read, write }: { label: Text; read: number; write: number }) => ({
  label,
  value: seconds(read + write),
  split: [read, write] as [number, number],
  detail: T(`읽기 ${s1(read)}초 · 쓰기 ${s1(write)}초`, `reading ${s1(read)} s · writing ${s1(write)} s`),
})

const bill: PanelEntity = {
  kind: 'panel',
  title: T('시간이 간 곳', 'Where the time went'),
  splitParts: [
    { label: T('읽기', 'reading'), role: 'user' },
    { label: T('쓰기', 'writing'), role: 'model' },
  ],
  lines: [
    caseLine({ label: T('처음 질문', 'First question'), read: FIRST, write: writeTime(ANSWER) }),
    caseLine({ label: T('긴 대화', 'Long chat'), read: LONG_FIRST, write: writeTime(ANSWER) }),
    caseLine({ label: T('긴 답', 'Long answer'), read: FIRST, write: writeTime(LONGEST) }),
  ],
  width: { wide: 300, tall: 330 },
  at: AT.bill,
}

// ── 선과 흐름 ─────────────────────────────────────────────
// 화살촉은 늘 물건의 보이는 변(bottom·right)에 닿는다. 넓은 배치와 좁은 배치의 길이 다르다.

/** 질문은 받는 글의 끝, 질문 구간에 붙는다 */
const askLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'question' },
  bend: { wide: 150, tall: 50 },
  label: T('질문', 'question'),
}
/** 받는 글 전체가 끝에서 나와 모델로 간다 */
const readLink: Link = {
  from: 'window',
  to: 'model',
  // 띠는 모델 뒤에 있다. 바닥으로 가면 모델의 보이는 변까지 멀리 돌아야 하므로 지붕 위로 건너간다
  // 받는 글 전체를 읽으므로 띠의 몸통에서 나간다(끝은 '끝에 붙이기'가 내려앉는 자리라 비워 둔다)
  fromAnchor: { wide: { roof: 0.7 }, tall: { roof: 0.5 } },
  toAnchor: { roof: 0.2 },
  over: { wide: 40, tall: 18 },
  label: T('한꺼번에 읽기', 'read all at once'),
}
/** 답 조각이 휴대폰으로 */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: 'left', tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
  label: T('답 조각', 'answer tokens'),
}
/** 뽑은 조각이 받는 글의 끝에 붙는다 */
const appendLink: Link = {
  from: 'model',
  to: 'window',
  fromAnchor: { roof: 0.72 },
  toAnchor: 'content-end',
  over: { wide: 40, tall: 18 },
  label: T('끝에 붙이기', 'added to the end'),
}

const askBurst: Flow = { id: 'ask', route: ['ask'], kind: 'prompt', mode: 'burst', count: QUESTION.ko, gap: 12 }
const readBurst = (count: number): Flow => ({ id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count, gap: READ_GAP })
// 한 바퀴에 한 조각: 뽑힌 조각이 끝에 붙고(append) 늘어난 글이 다시 모델로 간다(read). 그 조각이 고객에게도 간다(write)
const appendLoop = (after?: string): Flow => ({ id: 'append', route: ['append', 'read'], kind: 'token', mode: 'stream', rate: 3, max: 1, ...(after ? { after } : {}) })
const writeFollow = (after?: string): Flow => ({ id: 'write', route: ['write'], kind: 'token', mode: 'stream', follow: 'append', ...(after ? { after } : {}) })

// ── 9단계: 답 길이 조절 막대 ───────────────────────────────
// 글의 길이와 조각 수는 2단계의 설명(한글은 흔히 한두 글자가 한 조각)과 맞춘다. 긴 답은 앞부분만 적고 나머지는 "+N조각"으로 보인다

const LENGTHS: { pieces: number; name: Text; text: Text; partial?: true }[] = [
  {
    pieces: 20,
    name: T('한 문장', 'One sentence'),
    text: T(
      '받은 날부터 7일 안에, 신지 않은 새 상품이면 환불을 신청할 수 있어요.',
      'You can get a refund within 7 days of receiving them, if they are unworn.',
    ),
  },
  { pieces: ANSWER, name: T('짧게', 'Short'), text: ANSWER_TEXT },
  {
    pieces: 120,
    partial: true,
    name: T('보통', 'Medium'),
    text: T(
      '받은 날부터 7일 안에 환불을 신청하면 돼요. 신지 않은 새 상품이어야 하고, 상자와 구성품도 함께 보내 주세요. 단순히 마음이 바뀐 경우에는 돌려보내는 배송비를 고객이 내요.',
      'You can ask for a refund within 7 days of receiving them. They must be new and unworn, with the box and all parts. If you simply changed your mind, you pay the return shipping.',
    ),
  },
  {
    pieces: 250,
    partial: true,
    name: T('자세히', 'Detailed'),
    text: T(
      '환불 규정을 자세히 알려 드릴게요. 받은 날부터 7일 안에 신청하면 되고, 신지 않은 새 상품이어야 해요. 상자와 구성품이 모두 있어야 하고,',
      'Here is the return policy in detail. You can apply within 7 days of receiving the item, and it must be new and unworn. The box and all parts must be included,',
    ),
  },
  {
    pieces: LONGEST,
    partial: true,
    name: T('규정 전부', 'Whole policy'),
    text: T(
      '환불 규정 전부를 알려 드릴게요. 첫째, 신청 기간이에요. 상품을 받은 날부터 7일 안에 신청해야 해요. 둘째, 상품의 상태예요.',
      'Here is the whole return policy. First, the time limit: you must apply within 7 days of receiving the item. Second, the condition of the item.',
    ),
  },
]

const LENGTH_DEFAULT = LENGTHS.length

const lengthAt = (v: number) => LENGTHS[Math.max(1, Math.min(LENGTHS.length, Math.round(v))) - 1]

const longAnswerView = (value: number | boolean | string) => {
  const level = lengthAt(typeof value === 'number' ? value : LENGTH_DEFAULT)
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(ASK_ALL),
      window: windowStrip([...baseSegments(), seg.answer(level.pieces)]),
      model,
      answer: longAnswer({ text: level.text, total: level.pieces, partial: level.partial }),
    },
    links: { ask: askLink, read: readLink, write: writeLink, append: appendLink },
    // 패킷의 빈도는 답 길이와 상관없이 같다 — 길이는 말풍선의 조각 수 막대와 띠의 답 구간이 보인다
    flows: [appendLoop(), writeFollow()],
  }
  const total = FIRST + writeTime(level.pieces)
  return {
    scene,
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total, bad: total >= 5 ? ['total'] : [] }),
  }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('질문', 'Question'),
    chapter: 'problem',
    title: T('고객이 답이 늦다고 해요', 'A customer says the answers are slow'),
    body: [
      T(
        '한 온라인 쇼핑몰에 고객 문의를 받는 챗봇이 있어요. 고객이 휴대폰으로 <b>"운동화 환불 며칠까지 돼요?"</b>라고 물었어요.',
        'An online shop has a chatbot that answers customer questions. A customer asks on their phone: <b>"How many days do I have to return sneakers?"</b>',
      ),
      T(
        '답은 왔어요. 그런데 고객은 답이 늦게 시작하고, 긴 답은 한참 걸린다고 해요.',
        'An answer does come. But the customer says it takes a while to start, and long answers take ages.',
      ),
      T(
        '이 레슨에서는 질문 하나가 답이 되기까지 시간이 어디에 쓰이는지 따라가 봐요. 그림의 점선은 앞으로 나올 부분이에요.',
        'In this lesson we follow one question until it becomes an answer, and see where the time goes. The dotted outlines are parts we will meet later.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '이 강의의 숫자는 설명을 위한 견본이에요. 실제 값은 모델마다 달라요.',
        'The numbers in this course are examples for explanation. Real values differ from model to model.',
      ),
    },
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T('+ 질문 "운동화 환불 며칠까지 돼요?"', '+ The question "How many days do I have to return sneakers?"'),
      T('+ 앞으로 나올 자리: 모델이 받는 글 · 모델', '+ Outlines of what comes next: model input · model'),
    ],
    metrics: metrics({}),
    scene: {
      entities: { phone, ask: ask(ASK), window: windowStrip(baseSegments(), { ghost: true }), model: modelGhost },
      links: {},
      flows: [],
    },
  },
  {
    short: T('쪼개기', 'Split'),
    chapter: 'technique',
    title: T('글을 조각으로 나눠요', 'The text is split into pieces'),
    body: [
      T(
        '모델은 글자를 그대로 읽지 않아요. 먼저 글을 정해진 조각으로 나눠요. 이 조각을 <span class="term">토큰(token)</span>이라고 불러요.',
        "The model doesn't read letters as they are. First the text is split into fixed pieces. These pieces are called <span class=\"term\">tokens</span>.",
      ),
      T(
        '토큰은 낱말과 같지 않아요. "운동화"는 한 낱말이지만 이 그림에서는 세 조각이 됐어요. "환불"은 한 조각이에요. 한글은 흔히 한두 글자가 한 조각이에요.',
        'A token is not the same as a word. In this picture "sneakers" became two tokens, while "return" is one. In English a token is often a short word or part of one.',
      ),
      T(
        `나누는 방식은 모델마다 달라요. 그래서 같은 글도 모델마다 조각 수가 달라요. 이 질문은 이 그림에서 ${QUESTION.ko}조각이에요. 앞으로 시간은 모두 이 조각 수로 따져요.`,
        `Each model splits text its own way, so the same text can have a different number of tokens. In this picture the question is ${QUESTION.en} tokens. From here on, time is counted in tokens.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('자주 쓰는 말은 한 조각, 드문 말은 여러 조각이 되기 쉬워요.', 'Common words tend to be one token. Rare words tend to become several.'),
    },
    forBuilders: T(
      '나누는 규칙(토크나이저)은 모델마다 달라서 같은 글도 토큰 수가 달라요. 요금과 한도는 글자 수가 아니라 토큰 수로 계산돼요.',
      'The splitting rules (the tokenizer) differ between models, so the same text can have different token counts. Pricing and limits are counted in tokens, not characters.',
    ),
    changes: [T(`+ 질문을 나눈 조각 ${QUESTION.ko}개`, `+ The question as ${QUESTION.en} tokens`)],
    metrics: metrics({}),
    scene: {
      entities: { phone, ask: ask(ASK), pieces: piecesEntity, window: windowStrip(baseSegments(), { ghost: true }), model: modelGhost },
      links: {},
      flows: [],
    },
  },
  {
    short: T('조립', 'Assemble'),
    chapter: 'technique',
    title: T('모델이 받는 것은 질문만이 아니에요', 'The model gets more than the question'),
    body: [
      T(
        '챗봇은 질문만 보내지 않아요. 쇼핑몰이 미리 써 둔 안내와 지금까지 나눈 대화를 앞에 두고, 질문을 그 끝에 붙여요. 환불 규정도 이 안내에 들어 있어요.',
        "The chatbot doesn't send the question alone. It puts the shop notes written in advance and the conversation so far first, and adds the question at the end. The return policy is in those notes.",
      ),
      T(
        '모델이 한 번에 받는 이 글 전체를 이 강의에서는 "모델이 받는 글"이라고 불러요.',
        'In this course we call all the text the model receives at once the model input.',
      ),
      T(
        `쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}조각, 지난 대화 ${PAST_CHAT}조각, 질문 ${QUESTION.ko}조각을 더하면 ${fmt(READ)}조각이에요. 질문은 그중 아주 작은 부분이에요.`,
        `Shop notes ${fmt(SHOP_NOTES.en)}, past chat ${PAST_CHAT} and the question ${QUESTION.en} add up to ${fmt(READ)} tokens. The question is a tiny part of it.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '모델은 대화를 기억하지 않아요. 질문할 때마다 앞의 대화까지 전부 다시 받아요.',
        "The model doesn't remember the conversation. Every time, it receives the whole thing again.",
      ),
    },
    forBuilders: T(
      '쇼핑몰 안내는 <code>system</code> 프롬프트, 지난 대화는 메시지 기록이에요. 대화형 API도 요청마다 전체 기록을 다시 보내고, 입력 토큰 요금은 그 전체에 붙어요. 이 전체가 들어가는 한도를 컨텍스트 창이라고 하고, 다음 레슨에서 다뤄요.',
      'The shop notes are the <code>system</code> prompt and the past chat is the message history. Chat APIs resend the full history on every request, and input-token pricing applies to all of it. The limit on how much fits is the context window, the topic of the next lesson.',
    ),
    changes: [
      T(
        `+ 모델이 받는 글: 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)} · 지난 대화 ${PAST_CHAT} · 질문 ${QUESTION.ko}`,
        `+ Model input: shop notes ${fmt(SHOP_NOTES.en)} · past chat ${PAST_CHAT} · question ${QUESTION.en}`,
      ),
      T('+ 휴대폰 → 모델이 받는 글의 끝: 질문', '+ Phone → end of the model input: question'),
      T('~ 띠 위의 수는 모델이 받는 글 전체의 조각 수예요', '~ The number above the strip is the token count of the whole model input'),
    ],
    metrics: metrics({}),
    scene: {
      entities: { phone, ask: ask(ASK), pieces: piecesEntity, window: windowStrip(baseSegments()), model: modelGhost },
      links: { ask: askLink },
      flows: [askBurst],
    },
  },
  {
    short: T('읽기', 'Read'),
    chapter: 'technique',
    title: T('모델이 전부 한꺼번에 읽어요', 'The model reads it all at once'),
    body: [
      T(`이제 모델이 받는 글 ${fmt(READ)}조각이 모델로 가요.`, `Now the ${fmt(READ)} tokens of model input go to the model.`),
      T(
        '모델은 이 조각들을 한꺼번에 읽어요. 하나씩 차례로 읽지 않고 한 번에 계산해요. 그림의 촘촘한 묶음이 그 한 번이에요.',
        'The model reads them all together. It does not go one by one; it processes them in one pass. The dense bunch in the picture is that one pass.',
      ),
      T(
        `그래도 읽는 데 시간이 걸려요. 고객 화면에 첫 글자가 뜨기까지 ${s1(FIRST)}초가 걸렸어요. 모델이 받는 글이 길수록 이 시간이 늘어나요.`,
        `Reading still takes time. It was ${s1(FIRST)} seconds before the first token appeared on the customer's screen. The longer the model input, the longer this takes.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '첫 글자가 뜨기까지의 시간이 "답이 늦게 시작한다"는 느낌을 만들어요.',
        'The time to the first token is what makes an answer feel slow to start.',
      ),
    },
    forBuilders: T(
      '이 단계를 프리필(prefill)이라고 하고, 첫 글자까지의 시간을 TTFT(time to first token)라고 불러요. 입력이 길수록 TTFT가 늘어요.',
      'This phase is called prefill, and the time to the first token is TTFT. Longer inputs mean a longer TTFT.',
    ),
    changes: [
      T('+ 모델', '+ Model'),
      T('+ 모델이 받는 글 → 모델: 한꺼번에 읽기', '+ Model input → model: read all at once'),
      T('- 질문 조각(받는 글 안으로 들어갔어요)', '- Question tokens (now inside the model input)'),
      T(`~ 읽은 양 ${fmt(READ)}조각, 첫 글자까지 ${s1(FIRST)}초`, `~ Tokens read ${fmt(READ)}, time to first token ${s1(FIRST)} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: { phone, ask: ask(ASK), window: windowStrip(baseSegments()), model },
      links: { ask: askLink, read: readLink },
      flows: [readBurst(READ_BURST)],
    },
  },
  {
    short: T('한 조각', 'One token'),
    chapter: 'insight',
    title: T('답은 한 번에 한 조각씩 나와요', 'The answer comes one token at a time'),
    body: [
      T(
        '다 읽은 모델은 답 전체를 한 번에 쓰지 않아요. 바로 다음에 올 조각 하나만 골라요.',
        "Having read everything, the model doesn't write the whole answer at once. It picks only the very next token.",
      ),
      T(
        '모델은 다음 조각이 될 만한 후보마다 가능성을 매겨요. 이번에는 "받은"이 46%로 가장 높았고, 그 조각이 뽑혔어요.',
        'It gives every candidate for the next token a likelihood. This time "You" was highest at 46%, and that token was picked.',
      ),
      T(
        '가장 높은 후보가 늘 뽑히는 것은 아니에요. 그 이야기는 세 번째 레슨에서 해요.',
        "The top candidate isn't always the one picked. That's the story of the third lesson.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델이 하는 일은 "다음 조각 하나 고르기"를 되풀이하는 것이에요.', 'All the model does is repeat one move: pick the next token.'),
    },
    forBuilders: T(
      '후보의 확률 분포에서 하나를 뽑는 것을 샘플링이라고 해요. temperature 같은 설정이 뽑는 방식을 바꿔요.',
      'Choosing one token from the probability distribution is called sampling. Settings like temperature change how it chooses.',
    ),
    changes: [T('+ 다음 조각 후보 5개', '+ 5 next-token candidates'), T('~ "받은"이 뽑힘', '~ "You" is picked'), T('- 읽기 묶음(다 읽었어요)', '- The read bunch (reading is done)')],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: { phone, ask: ask(ASK, { narrow: true }), window: windowStrip(baseSegments()), model, next: FIRST_PICK },
      links: { ask: askLink, read: readLink },
      flows: [],
    },
  },
  {
    short: T('흘려보내기', 'Stream'),
    chapter: 'solution',
    title: T('뽑은 조각을 다시 넣고 되풀이해요', 'Each picked token goes back in, and it repeats'),
    body: [
      T(
        '뽑힌 조각은 고객에게 바로 가요. 동시에 모델이 받는 글 끝에도 붙어요.',
        'Each picked token goes straight to the customer. At the same time it is added to the end of the model input.',
      ),
      T(
        '모델은 늘어난 글을 다시 읽고 다음 조각을 또 하나 골라요. 이번에는 "날"이 뽑혔어요. 답이 끝날 때까지 이것을 되풀이해요. 그림에서 한 조각이 한 바퀴를 도는 것이 그 되풀이예요.',
        'The model reads the longer text again and picks one more token. This time it picked "can". It repeats this until the answer is done. In the picture, one token going round the loop is one repeat.',
      ),
      T(
        `그래서 답이 한 조각씩 흘러와요. 이 챗봇은 1초에 ${SPEED}조각쯤 써요.`,
        `That is why the answer trickles in one token at a time. This chatbot writes about ${SPEED} tokens a second.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '답이 조금씩 흘러나오는 화면은 꾸밈이 아니에요. 모델이 실제로 그렇게 만들어요.',
        "Text appearing bit by bit isn't a visual effect. It is how the model really produces it.",
      ),
    },
    forBuilders: T(
      '스트리밍을 켜면 토큰이 만들어지는 대로 받을 수 있어요. 출력은 토큰마다 한 번씩 계산하므로 입력보다 조각당 시간이 훨씬 길어요. 그림의 한 바퀴는 실제보다 아주 느리게 그렸어요.',
      'With streaming on, you receive tokens as they are produced. Output is computed once per token, so each output token takes far longer than an input token. The loop in the picture is drawn far slower than real time.',
    ),
    changes: [
      T('+ 모델 → 휴대폰: 답 조각이 하나씩', '+ Model → phone: answer tokens, one at a time'),
      T('+ 모델 → 모델이 받는 글의 끝: 끝에 붙이기', '+ Model → end of the model input: added to the end'),
      T('~ 붙은 조각은 다시 모델로 읽혀요(한 바퀴에 한 조각)', '~ The added token is read by the model again (one token per loop)'),
      T('+ 답 말풍선: 한 조각씩 늘어나요', '+ Answer bubble: grows one token at a time'),
      T('+ 모델이 받는 글 끝의 답 구간: 2조각', '+ Answer part at the end of the model input: 2 tokens'),
      T('~ 후보: "날"이 뽑힘', '~ Candidates: "can" is picked'),
      T(`~ 쓰는 속도 초당 ${SPEED}조각`, `~ Writing speed ${SPEED} tokens/s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK, { narrow: true }),
        window: windowStrip([...baseSegments(), seg.answer(2)]),
        model,
        next: SECOND_PICK,
        answer: answer({ text: ANSWER_TEXT, name: WRITING, live: { flow: 'write', from: 2 } }),
      },
      links: { ask: askLink, read: readLink, write: writeLink, append: appendLink },
      flows: [appendLoop(), writeFollow()],
    },
  },
  {
    short: T('끝', 'Stop'),
    chapter: 'solution',
    title: T('끝 표시가 뽑히면 멈춰요', 'It stops when the end token is picked'),
    body: [
      T(
        '후보 중에는 "여기서 끝"을 뜻하는 특별한 조각도 있어요. 그림의 [끝]이 그것이에요. 이 조각이 뽑히면 모델이 쓰기를 멈춰요.',
        'Among the candidates is a special token that means "the end": [end] in the picture. When it is picked, the model stops writing.',
      ),
      T(
        `이번 답은 ${ANSWER}조각이었어요. 1초에 ${SPEED}조각이니 쓰는 데 ${s1(writeTime(ANSWER))}초가 걸렸어요.`,
        `This answer was ${ANSWER} tokens. At ${SPEED} tokens a second, writing took ${s1(writeTime(ANSWER))} seconds.`,
      ),
      T(
        `읽기 ${s1(FIRST)}초와 쓰기 ${s1(writeTime(ANSWER))}초를 더해 전체 ${s1(BASE_TOTAL)}초예요. 시간은 이 두 곳에서 가요.`,
        `Reading ${s1(FIRST)} s plus writing ${s1(writeTime(ANSWER))} s makes ${s1(BASE_TOTAL)} s in total. The time goes to these two places.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '읽기는 한꺼번에, 쓰기는 한 조각씩이에요. 그래서 긴 답이 느려요.',
        'Reading happens all at once; writing happens one token at a time. That is why long answers are slow.',
      ),
    },
    forBuilders: T(
      '끝 표시는 정지 토큰(stop token)이에요. 최대 출력 토큰 수에 먼저 닿으면 답이 중간에 잘려요.',
      'The end mark is a stop token. If the maximum output tokens is reached first, the answer is cut off mid-way.',
    ),
    changes: [
      T('~ 후보: [끝]이 뽑힘', '~ Candidates: [end] is picked'),
      T(`~ 답 완성: ${ANSWER}조각`, `~ Answer complete: ${ANSWER} tokens`),
      T('- 끝에 붙이기 선, 흐르던 답 조각(답이 끝났어요)', '- The added-to-the-end line and the token stream (the answer is done)'),
      T(`~ 전체 ${s1(BASE_TOTAL)}초`, `~ Total time ${s1(BASE_TOTAL)} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: BASE_TOTAL }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK, { narrow: true }),
        window: windowStrip([...baseSegments(), seg.answer(ANSWER)]),
        model,
        next: END_PICK,
        answer: answer({ text: ANSWER_TEXT, name: answerName(ANSWER) }),
      },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: [],
    },
  },
  {
    short: T('긴 대화', 'Long chat'),
    chapter: 'problem',
    title: T('사례: 한참 대화한 뒤의 질문', 'Case: the same question after a long chat'),
    body: [
      T(
        '이번 고객은 사이즈, 색상, 배송을 한참 물어본 뒤에 같은 질문을 했어요. 질문은 여전히 짧아요.',
        'This customer asked about sizes, colours and delivery for a long time, then asked the same question. The question itself is still short.',
      ),
      T(
        `그런데 모델은 앞의 대화를 전부 다시 받아요. 모델이 받는 글이 ${fmt(LONG_READ)}조각으로 늘었어요. 읽는 묶음이 훨씬 길어졌어요.`,
        `But the model receives all of the earlier conversation again. The model input has grown to ${fmt(LONG_READ)} tokens, so the bunch being read is much longer.`,
      ),
      T(
        `읽을 것이 많으니 첫 글자까지 ${s1(LONG_FIRST)}초가 걸려요. 모델은 다 읽은 뒤에야 쓰기 시작해요. 쓰는 속도는 그대로인데 답이 늦게 시작해요.`,
        `With that much to read, the first token takes ${s1(LONG_FIRST)} seconds. The model starts writing only after it has read everything. The writing speed hasn't changed, yet the answer starts late.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '대화가 길어질수록 질문마다 조금씩 느려지고 비싸져요. 새 대화로 시작하면 다시 빨라져요.',
        'The longer a conversation gets, the slower and costlier each question becomes. Starting a new conversation makes it fast again.',
      ),
    },
    forBuilders: T(
      '긴 대화에서는 지난 기록을 요약하거나 잘라서 보내요. 앞부분이 매번 같다면 프롬프트 캐시가 읽기 시간과 비용을 줄여 줘요(07 모듈).',
      'For long chats, summarise or trim the history before sending it. If the opening part is identical each time, prompt caching cuts reading time and cost (module 07).',
    ),
    changes: [
      T('- 다음 조각 후보', '- Next-token candidates'),
      T(`~ 지난 대화 ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)}조각`, `~ Past chat ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)} tokens`),
      T('- 띠의 답 구간(이번 답은 아직 쓰기 전이에요)', "- The answer part of the strip (this answer isn't written yet)"),
      T(`~ 읽는 묶음이 길어짐: 읽은 양 ${fmt(LONG_READ)}조각`, `~ A longer read: ${fmt(LONG_READ)} tokens read`),
      T('+ 끝에 붙이기 선: 다 읽은 뒤에 답 조각이 다시 흘러요', '+ The added-to-the-end line: answer tokens flow again once reading is done'),
      T('~ 답 말풍선: 다 읽기 전에는 "…"', '~ Answer bubble: "…" until reading is done'),
      T(`~ 첫 글자까지 ${s1(LONG_FIRST)}초, 전체 ${s1(LONG_CHAT_TOTAL)}초`, `~ Time to first token ${s1(LONG_FIRST)} s, total ${s1(LONG_CHAT_TOTAL)} s`),
    ],
    metrics: metrics({ read: LONG_READ, first: LONG_FIRST, speed: SPEED, total: LONG_CHAT_TOTAL, bad: ['read', 'first'] }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK),
        window: windowStrip([seg.notes(), seg.past(LONG_PAST_CHAT), seg.question()]),
        model,
        answer: answer({ text: ANSWER_TEXT, name: WRITING, live: { flow: 'write', from: 0 } }),
      },
      links: { ask: askLink, read: readLink, write: writeLink, append: appendLink },
      // 먼저 긴 묶음을 다 읽고, 그다음에야 한 조각씩 쓴다
      flows: [readBurst(LONG_READ_BURST), appendLoop('read'), writeFollow('read')],
    },
  },
  {
    short: T('긴 답', 'Long answer'),
    chapter: 'problem',
    title: T('사례: "환불 규정 전부 알려 줘"', 'Case: "Tell me the whole return policy"'),
    body: [
      T(
        `이번에는 고객이 "환불 규정 전부 알려 줘"라고 했어요. 대화 길이는 처음 질문 때와 같아서, 답을 쓰기 전 모델이 받는 글은 ${fmt(READ)}조각이에요.`,
        `This time the customer says "Tell me the whole return policy". The conversation is as short as at the start, so before writing, the model input is ${fmt(READ)} tokens.`,
      ),
      T(
        `첫 글자는 ${s1(FIRST)}초 만에 떠요. 하지만 답이 ${LONGEST}조각이라 쓰는 데만 ${s1(writeTime(LONGEST))}초가 걸려요. 전체 ${s1(LONG_ANSWER_TOTAL)}초예요.`,
        `The first token appears after ${s1(FIRST)} seconds. But the answer is ${LONGEST} tokens, so writing alone takes ${s1(writeTime(LONGEST))} seconds: ${s1(LONG_ANSWER_TOTAL)} seconds in total.`,
      ),
      T(
        '그림 아래 막대로 답 길이를 바꿔 보세요. 말풍선의 조각 수 막대와 띠의 답 구간이 함께 자라고 전체 시간도 크게 바뀌어요. 첫 글자까지는 그대로예요.',
        'Use the slider under the picture to change the answer length. The token bar in the bubble and the answer part of the strip grow together, and the total time changes a lot. The time to the first token stays the same.',
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '쓰기는 읽기보다 조각당 느리고 비싸요. 답 길이를 정해 주는 것이 가장 손쉬운 개선이에요.',
        'Writing is slower and costlier per token than reading. Setting the answer length is the easiest improvement there is.',
      ),
    },
    forBuilders: T(
      '출력 토큰은 보통 입력 토큰보다 단가가 몇 배 높아요. <code>max_tokens</code>와 "세 문장 이내" 같은 지시로 길이를 묶어 두세요.',
      'Output tokens usually cost several times more than input tokens. Cap the length with <code>max_tokens</code> and an instruction such as "three sentences at most".',
    ),
    changes: [
      T('~ 질문: "환불 규정 전부 알려 줘"', '~ Question: "Tell me the whole return policy"'),
      T(`~ 지난 대화 ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT}조각(처음과 같은 길이)`, `~ Past chat ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT} tokens (as at the start)`),
      T(`~ 답 ${LONGEST}조각: 말풍선에 조각 수 막대, 글은 세 줄까지`, `~ Answer ${LONGEST} tokens: a token bar in the bubble, text cut to three lines`),
      T(`~ 띠 위의 수: ${fmt(READ)} + 답 ${LONGEST}조각`, `~ Number above the strip: ${fmt(READ)} + answer ${LONGEST} tokens`),
      T(`~ 전체 ${s1(LONG_ANSWER_TOTAL)}초`, `~ Total ${s1(LONG_ANSWER_TOTAL)} s`),
      T('+ 만져 보기: 답 길이', '+ Try it: answer length'),
    ],
    control: {
      type: 'slider',
      id: 'answer-length',
      label: T('답 길이', 'Answer length'),
      min: 1,
      max: LENGTHS.length,
      step: 1,
      initial: LENGTH_DEFAULT,
      format: (v) => {
        const level = lengthAt(v)
        return T(`${level.name.ko} · ${fmt(level.pieces)}조각`, `${level.name.en} · ${fmt(level.pieces)} tokens`)
      },
    },
    view: longAnswerView,
    ...longAnswerView(LENGTH_DEFAULT),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('시간이 간 곳', 'Where the time went'),
    body: [
      T(
        '질문 하나의 여행을 정리해요. 글은 조각으로 나뉘고, 쇼핑몰 안내와 지난 대화 끝에 질문이 붙어 모델로 가요.',
        "Let's sum up the journey. The text is split into tokens, the question is added after the shop notes and past chat, and it all goes to the model.",
      ),
      T(
        '시간은 두 곳에서 가요. 받은 글을 한꺼번에 읽는 시간, 그리고 답을 한 조각씩 쓰는 시간이에요. 정산표는 세 경우를 위아래로 보여요.',
        'Time goes to two places: reading the whole input at once, and writing the answer one token at a time. The panel shows three cases, one above the other.',
      ),
      T(
        `처음 질문은 읽기 ${s1(FIRST)}초, 쓰기 ${s1(writeTime(ANSWER))}초로 전체 ${s1(BASE_TOTAL)}초예요. 긴 대화는 읽기가 ${s1(LONG_FIRST)}초로 늘어 ${s1(LONG_CHAT_TOTAL)}초예요. 긴 답은 쓰기가 ${s1(writeTime(LONGEST))}초로 늘어 ${s1(LONG_ANSWER_TOTAL)}초예요.`,
        `The first question took ${s1(FIRST)} s reading and ${s1(writeTime(ANSWER))} s writing: ${s1(BASE_TOTAL)} s. The long chat raised reading to ${s1(LONG_FIRST)} s: ${s1(LONG_CHAT_TOTAL)} s. The long answer raised writing to ${s1(writeTime(LONGEST))} s: ${s1(LONG_ANSWER_TOTAL)} s.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨: 토큰과 기억의 한계. 대화가 아주 길어지면 무슨 일이 생길까요?',
        'Next: Tokens and the limits of memory. What happens when a conversation gets very long?',
      ),
    },
    forBuilders: T(
      '비용도 같은 조각 수로 매겨요. 대략 (입력 토큰 × 입력 단가) + (출력 토큰 × 출력 단가)이고, 출력 단가가 더 높아서 같은 수라면 쓴 조각이 더 비싸요.',
      'Cost is counted in the same tokens: roughly (input tokens × input price) + (output tokens × output price). Output is priced higher, so a written token costs more than a read one.',
    ),
    changes: [
      T('+ 정산표: 처음 질문 · 긴 대화 · 긴 답(읽기와 쓰기 초)', '+ Panel: first question · long chat · long answer (reading and writing seconds)'),
      T('- 만져 보기(답 길이)', '- Try it (answer length)'),
      T('- 끝에 붙이기 선, 흐르던 답 조각', '- The added-to-the-end line and the token stream'),
      T('- 질문·답 말풍선(정산표가 그 자리를 써요)', '- Question and answer bubbles (the panel takes their place)'),
      T(`~ 띠는 처음 질문의 것: ${fmt(READ)} + 답 ${ANSWER}조각`, `~ The strip shows the first question: ${fmt(READ)} + answer ${ANSWER} tokens`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: BASE_TOTAL }),
    scene: {
      entities: { phone, window: windowStrip([...baseSegments(), seg.answer(ANSWER)]), model, bill },
      links: { ask: askLink, read: readLink, write: writeLink },
      flows: [],
    },
  },
]

export const questionJourney: Lesson = {
  id: 'question-journey',
  title: T('질문 하나의 여행', "A question's journey"),
  summary: T(
    '답이 왜 늦게 시작하고, 길수록 오래 걸리는지 질문 하나를 따라가며 봐요.',
    'Follow one question to see why answers start late and why longer ones take longer.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'read', label: T('읽은 양', 'Tokens read'), icon: 'file' },
    { id: 'first', label: T('첫 글자까지', 'Time to first token'), icon: 'clock' },
    { id: 'speed', label: T('쓰는 속도', 'Writing speed'), icon: 'pen' },
    { id: 'total', label: T('전체', 'Total time'), icon: 'timer' },
  ],
  legend: ['prompt', 'token'],
  goals: [
    { text: T('토큰이 무엇인지 말할 수 있어요', 'Explain what a token is'), step: 2 },
    { text: T('모델이 실제로 받는 글을 알아요', 'Know what the model actually receives'), step: 3 },
    { text: T('답이 한 조각씩 나오는 이유를 알아요', 'Know why the answer comes one token at a time'), step: 6 },
    { text: T('시간이 가는 두 곳, 읽기와 쓰기를 구분해요', 'Tell apart the two places time goes: reading and writing'), step: 7 },
    { text: T('긴 대화와 긴 답, 두 사례를 설명해요', 'Explain the two cases: a long chat and a long answer'), step: 9 },
  ],
  steps,
}

