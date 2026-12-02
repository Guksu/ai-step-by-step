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
const ASK_ALL = T('환불 규정 전부 알려 주세요', 'Tell me the whole return policy')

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

// 답은 쇼핑몰 안내(모델이 받는 글의 앞부분)에 적힌 규정에서 나온다. 40조각 — 한글 47자(조각당 1~2자), 영어 34낱말 + 문장부호
const ANSWER_TEXT = T(
  '받은 날부터 7일 안에 환불을 신청하면 돼요. 신지 않은 새 상품이어야 하고, 상자와 구성품도 함께 보내 주세요.',
  'You can ask for a refund within 7 days of receiving them. They have to be new and unworn, and please send them back in the original box with all the parts that came with them.',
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
        '한 온라인 쇼핑몰에서는 고객 문의를 챗봇이 받아요. 챗봇 뒤에는 글을 읽고 답을 쓰는 인공지능 <span class="term">모델</span>이 있어서, 챗봇은 고객의 글을 모델에게 넘기고 모델이 쓴 답을 고객 화면에 보여 줘요. 오늘 어떤 고객이 휴대폰으로 <b>"운동화 환불 며칠까지 돼요?"</b>라고 물었어요.',
        'An online shop answers customer questions with a chatbot. Behind it is an AI <span class="term">model</span> that reads text and writes replies. The chatbot hands the customer\'s message to the model and shows the customer what the model writes. Today a customer asked from their phone, <b>"How many days do I have to return sneakers?"</b>',
      ),
      T(
        '답은 제대로 왔어요. 그런데 이 고객은 평소에 챗봇이 느리다고 느껴요. 대화를 오래 하면 첫 글자가 뜨기까지 한참 걸리고, 답이 길면 끝까지 나오는 데 더 오래 걸린대요.',
        'The answer came back, and it was correct. Still, this customer usually finds the chatbot slow. After a long conversation, they say, the first words take a while to appear, and a long answer takes even longer to finish.',
      ),
      T(
        '기다리는 시간이 어디서 생기는지 알아보려고, 이 레슨에서는 질문 하나가 답이 될 때까지 따라가 봐요. 그림에서 점선으로 그린 부분은 뒤에서 차례로 나와요.',
        'To find out where that time goes, this lesson follows that one question all the way to its answer. The dotted outlines in the picture are parts that show up over the next few steps.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '이 강의의 숫자는 설명을 위한 견본이에요. 실제 값은 모델마다 달라요.',
        'The numbers in this course are examples, chosen to make the ideas clear. Real values vary from model to model.',
      ),
    },
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T('+ 질문 "운동화 환불 며칠까지 돼요?"', '+ The question "How many days do I have to return sneakers?"'),
      T('+ 앞으로 나올 자리(점선): 띠 · 모델', '+ Dotted outlines of what comes next: the strip · model'),
    ],
    metrics: metrics({}),
    scene: {
      entities: { phone, ask: ask(ASK), window: windowStrip(baseSegments(), { ghost: true }), model: modelGhost },
      links: {},
      flows: [],
    },
  },
  {
    short: T('나누기', 'Split'),
    chapter: 'setup',
    title: T('글을 조각으로 나눠요', 'The text is split into tokens'),
    body: [
      T(
        '모델은 글을 사람이 쓴 그대로 읽지 않아요. 먼저 글을 작은 조각으로 나눈 다음, 이 조각 단위로 읽고 써요. 이 조각을 <span class="term">토큰(token)</span>이라고 해요.',
        'The model doesn\'t read text exactly as it was typed. It first splits the text into small pieces, then reads and writes in those pieces. These pieces are called <span class="term">tokens</span>.',
      ),
      T(
        '조각이 낱말과 늘 같지는 않아요. 그림을 보면 "환불"은 한 조각이지만 "운동화"는 세 조각으로 나뉘었어요. 한글은 보통 한두 글자가 한 조각이 돼요.',
        'A token isn\'t always a whole word. In the picture, "return" is a single token, but "sneakers" was split in two. In English a token is often a short word or part of a longer one.',
      ),
      T(
        `글을 나누는 규칙은 모델마다 따로 있어서, 같은 글도 모델에 따라 조각 수가 달라요. 이 그림에서 질문은 ${QUESTION.ko}조각이에요. 이제부터는 읽는 양도 쓰는 속도도 조각으로 셀게요.`,
        `Each model has its own rules for splitting text, so the same sentence can come out as a different number of tokens. Here the question is ${QUESTION.en} tokens. From now on we count in tokens, both how much the model reads and how fast it writes.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '모델이 많이 본 말일수록 한 조각에 담기고, 덜 본 말은 여러 조각으로 나뉘어요. 한글은 영어보다 잘게 나뉘는 편이라 "운동화"도 세 조각이 됐어요.',
        'Words the model has seen a lot usually fit in one token, and less familiar ones are split into several. That\'s why "return" stays whole here while "sneakers" becomes "sne" and "akers".',
      ),
    },
    forBuilders: T(
      '글을 나누는 프로그램을 토크나이저(tokenizer)라고 해요. 한도와 요금은 글자 수가 아니라 토크나이저가 센 토큰 수로 매겨요. 그래서 모델을 바꾸면 같은 프롬프트라도 한도에 닿는 지점과 요금이 달라져요.',
      'The program that splits text into tokens is the tokenizer. Limits and prices are counted in the tokens it produces, not in characters, so switching models can change where the very same prompt hits a limit and what it costs.',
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
    short: T('이어 붙이기', 'Assemble'),
    chapter: 'setup',
    title: T('모델은 질문만 받지 않아요', 'The model gets more than the question'),
    body: [
      T(
        '챗봇이 이 질문을 모델에게 보낼 때는 질문만 보내지 않아요. 쇼핑몰이 미리 써 둔 안내와 지금까지 나눈 대화를 앞에 놓고, 질문은 맨 끝에 붙여요. 환불 규정도 이 쇼핑몰 안내에 들어 있어요.',
        "When the chatbot sends this question to the model, it doesn't send the question alone. The notes the shop wrote in advance come first, then the conversation so far, and the question goes at the very end. The return policy is in those shop notes.",
      ),
      T(
        '이렇게 이어 붙인 글 전체를 이 강의에서는 <span class="term">모델이 받는 글</span>이라고 불러요. 그림에 길게 놓인 띠가 모델이 받는 글이고, 띠 위의 수는 그 글 전체의 조각 수예요.',
        'In this course we call the whole thing the <span class="term">model input</span>. It\'s the long strip in the picture, and the number above the strip is how many tokens it holds.',
      ),
      T(
        `쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)}조각과 지난 대화 ${PAST_CHAT}조각에 질문 ${QUESTION.ko}조각을 더하면 모두 ${fmt(READ)}조각이에요. 그중 고객이 직접 쓴 글은 끝의 ${QUESTION.ko}조각뿐이에요.`,
        `The shop notes (${fmt(SHOP_NOTES.en)} tokens), the past chat (${PAST_CHAT}) and the question (${QUESTION.en}) add up to ${fmt(READ)} tokens. Only the last ${QUESTION.en} were written by the customer.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '모델은 대화를 기억하지 않아요. 고객이 질문할 때마다 앞의 대화를 처음부터 다시 받아요.',
        "The model doesn't remember the conversation. Each time the customer asks something, it receives the whole conversation again from the start.",
      ),
    },
    forBuilders: T(
      '쇼핑몰 안내는 <code>system</code> 프롬프트, 지난 대화는 메시지 기록이에요. 채팅 API를 쓸 때는 앱이 요청마다 전체 기록을 다시 보내고, 입력 토큰 요금도 그 전체에 붙어요. 이 전체가 들어갈 수 있는 한도가 컨텍스트 창이고, 다음 레슨에서 다뤄요.',
      'The shop notes are the <code>system</code> prompt, and the past chat is the message history. With a chat API, your app resends the full history on every request, and input-token pricing applies to all of it. The most that can fit is the context window, the topic of the next lesson.',
    ),
    changes: [
      T(
        `+ 띠(모델이 받는 글): 쇼핑몰 안내 ${fmt(SHOP_NOTES.ko)} · 지난 대화 ${PAST_CHAT} · 질문 ${QUESTION.ko}`,
        `+ The strip (model input): shop notes ${fmt(SHOP_NOTES.en)} · past chat ${PAST_CHAT} · question ${QUESTION.en}`,
      ),
      T('+ 휴대폰 → 띠 끝: 질문', '+ Phone → end of the strip: question'),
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
    chapter: 'insight',
    title: T('모델이 전부 한꺼번에 읽어요', 'The model reads it all at once'),
    body: [
      T(
        `이제 이 ${fmt(READ)}조각이 모델로 가요. 모델은 조각을 하나씩 차례로 읽지 않고, 전부 한꺼번에 읽어요. 그림에서 점들이 한 묶음으로 몰려가는 장면이 그 한 번의 읽기예요.`,
        `Now all ${fmt(READ)} tokens of the model input go to the model. It doesn't read them one at a time. It takes them all in at once, and the dense bunch of dots in the picture is that single read.`,
      ),
      T(
        `한꺼번에 읽어도 시간은 들어요. 이 그림에서는 ${fmt(READ)}조각을 읽는 데 ${s1(FIRST)}초가 걸려요. 모델은 다 읽기 전에는 한 글자도 쓰지 못하니, 고객 화면의 첫 글자도 그만큼 늦게 떠요. 모델이 받는 글이 길수록 이 시간도 늘어나요.`,
        `Reading everything at once still takes time. In this picture, reading ${fmt(READ)} tokens takes ${s1(FIRST)} seconds. The model can't write a single token until it has read everything, so the first token reaches the customer's screen that much later. This is where the wait for the first token comes from, and a longer model input makes it longer.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '대화가 길어져 모델이 받는 글이 늘면 이 시간이 어떻게 되는지는 8단계에서 봐요.',
        'Step 8 shows what happens to this wait when a long conversation makes the model input grow.',
      ),
    },
    forBuilders: T(
      '입력을 한꺼번에 처리하는 이 단계를 프리필(prefill)이라고 하고, 첫 글자까지의 시간을 TTFT(time to first token)라고 해요. 입력이 길수록 TTFT가 늘어요.',
      'This phase is called prefill, and the time to the first token is called TTFT. A longer input means a longer TTFT.',
    ),
    changes: [
      T('+ 모델', '+ Model'),
      T('+ 띠 → 모델: 한꺼번에 읽기', '+ Strip → model: read all at once'),
      T('- 질문 조각(띠 안으로 들어갔어요)', '- Question tokens (now inside the strip)'),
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
        '다 읽었다고 답이 한 번에 나오지는 않아요. 모델은 바로 다음에 올 조각 하나만 골라요.',
        "Having read everything, the model still doesn't produce the whole answer at once. It picks only the very next token.",
      ),
      T(
        '고를 때는 다음 조각이 될 만한 후보마다 가능성을 매겨요. 그림의 후보 막대가 그 가능성이에요. 이번에는 "받은" 조각이 46%로 가장 높아서 모델이 이 조각을 골랐어요.',
        'To choose, it gives each candidate for the next token a likelihood, shown by the bars in the picture. This time "You" comes out highest at 46%, so that\'s the token the model picks.',
      ),
      T(
        '모델이 늘 가장 높은 후보를 고르지는 않아요. 같은 질문에도 답이 조금씩 달라지는 까닭이 여기 있어요. 이 이야기는 세 번째 레슨에서 다뤄요.',
        "The model doesn't always pick the top candidate, which is part of why the same question can get slightly different answers. Lesson 3 covers that.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델은 답을 쓰는 내내 "다음 조각 하나 고르기"만 되풀이해요.', 'From the first token of the answer to the last, the model repeats one job, picking the next token.'),
    },
    forBuilders: T(
      '후보마다 매긴 가능성은 확률 분포이고, 거기서 하나를 고르는 일을 샘플링(sampling)이라고 해요. temperature 같은 설정이 고르는 방식을 바꿔요.',
      'The likelihoods form a probability distribution, and picking one token from it is called sampling. Settings such as temperature change how the pick is made.',
    ),
    changes: [T('+ 다음 조각 후보 5개', '+ 5 next-token candidates'), T('~ "받은" 조각을 고름', '~ "You" is picked'), T('- 읽기 묶음(다 읽었어요)', '- The dots being read (reading is done)')],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: { phone, ask: ask(ASK, { narrow: true }), window: windowStrip(baseSegments()), model, next: FIRST_PICK },
      links: { ask: askLink, read: readLink },
      flows: [],
    },
  },
  {
    short: T('되풀이', 'Repeat'),
    chapter: 'insight',
    title: T('고른 조각을 끝에 붙이고 되풀이해요', 'Each picked token goes back in'),
    body: [
      T(
        '모델이 고른 "받은" 조각은 곧장 고객의 휴대폰으로 가고, 같은 조각이 모델이 받는 글 끝에도 붙어요.',
        'The picked token, "You," goes straight to the customer\'s phone, and the same token is added to the end of the model input.',
      ),
      T(
        '그러면 모델은 한 조각 늘어난 글을 다시 읽고 그다음 조각을 골라요. 이번에는 "날" 조각을 골랐어요. 답이 끝날 때까지 이 일을 되풀이해요. 그림에서 조각 하나가 모델에서 띠 끝으로 갔다가 다시 모델로 돌아오는 한 바퀴가 그 한 번이에요.',
        'The model then reads the input again, now one token longer, and picks the token after that. This time it picks "can". This repeats until the answer is done. In the picture, each repeat is one trip around the loop, with a token going from the model to the end of the strip and back to the model again.',
      ),
      T(
        `그래서 고객 화면에는 답이 한 조각씩 흘러나와요. 이 예에서 모델은 1초에 ${SPEED}조각쯤 써요. 그림은 눈으로 따라갈 수 있게 그보다 훨씬 느리게 그렸어요.`,
        `That's why the answer trickles onto the customer's screen one token at a time. In this example the model writes about ${SPEED} tokens a second. The picture runs much slower than that so you can follow it by eye.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '답이 조금씩 흘러나오는 화면은 꾸민 효과가 아니에요. 모델이 쓰는 순서를 그대로 보여 줘요.',
        "Text that appears bit by bit isn't a visual effect. The screen shows the answer in the order the model writes it.",
      ),
    },
    forBuilders: T(
      '스트리밍을 켜면 만들어지는 토큰을 그때그때 받아요. 모델은 이미 읽은 토큰의 계산 결과를 KV 캐시에 남겨 두므로, 한 바퀴마다 글 전체를 다시 계산하지 않고 새로 붙은 토큰 하나만 계산해요. 한 바퀴가 빠른 까닭이에요. 다만 입력 토큰은 수천 개를 한 번에 함께 계산하지만, 출력 토큰은 한 바퀴에 하나씩 차례로 나와요. 그래서 출력 토큰 하나에 드는 시간이 입력 토큰 하나보다 훨씬 길어요.',
      'With streaming on, you receive tokens as they\'re produced. The model keeps what it has already computed for earlier tokens in a KV cache, so each trip around the loop computes only the one new token instead of the whole input. That keeps each loop fast. Still, input tokens are processed thousands at a time in one pass, while output tokens come out one per loop, in order. So one output token takes far longer than one input token.',
    ),
    changes: [
      T('+ 모델 → 휴대폰: 답 조각이 하나씩', '+ Model → phone: answer tokens, one at a time'),
      T('+ 모델 → 띠 끝: 끝에 붙이기', '+ Model → end of the strip: added to the end'),
      T('~ 띠 끝에 붙은 조각이 다시 모델로(한 바퀴에 한 조각)', '~ The added token goes back to the model (one token per loop)'),
      T('+ 답 말풍선: 한 조각씩 늘어나요', '+ Answer bubble: grows one token at a time'),
      T('+ 띠 끝의 답 구간: 2조각', '+ Answer part at the end of the strip: 2 tokens'),
      T('~ 후보: "날" 조각을 고름', '~ Candidates: "can" is picked'),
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
    chapter: 'insight',
    title: T('끝 표시를 고르면 멈춰요', 'It stops when the end token is picked'),
    body: [
      T(
        '이 되풀이를 멈추는 조각도 따로 있어요. "여기서 끝"을 뜻하는 조각으로, 그림의 후보 막대에는 [끝]으로 적었어요. 모델이 이 끝 표시를 고르면 쓰기가 멈춰요.',
        'One special token stops the loop. It means "stop here," and the candidate bars show it as [end]. When the model picks it, writing stops.',
      ),
      T(
        `이번 답은 모두 ${ANSWER}조각이었어요. 1초에 ${SPEED}조각씩 썼으니 쓰는 데 ${s1(writeTime(ANSWER))}초가 걸렸어요.`,
        `This answer came to ${ANSWER} tokens. At ${SPEED} tokens a second, writing it took ${s1(writeTime(ANSWER))} seconds.`,
      ),
      T(
        `여기에 앞서 읽는 데 든 ${s1(FIRST)}초를 더하면 전체 ${s1(BASE_TOTAL)}초예요. 질문 하나에 드는 시간은 이렇게 읽기와 쓰기, 두 곳으로 나뉘어요.`,
        `With the ${s1(FIRST)} seconds of reading before that, the whole answer took ${s1(BASE_TOTAL)} seconds. So the time for one question goes to two places, reading and writing.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '읽기는 한꺼번에 하지만 쓰기는 한 조각씩 해요. 그래서 답이 길수록 오래 걸려요.',
        'Reading happens all at once, but writing happens one token at a time. That\'s why a longer answer takes longer.',
      ),
    },
    forBuilders: T(
      '끝 표시를 정지 토큰(stop token)이라고 해요. 그 전에 최대 출력 토큰 수에 닿으면 답이 중간에서 잘려요.',
      'The end mark is called a stop token. If the answer hits the maximum number of output tokens first, it gets cut off partway through.',
    ),
    changes: [
      T('~ 후보: [끝]을 고름', '~ Candidates: [end] is picked'),
      T(`~ 답 완성: ${ANSWER}조각`, `~ Answer complete: ${ANSWER} tokens`),
      T('- 끝에 붙이기 선, 흐르던 답 조각(답이 끝났어요)', '- The loop line back to the strip and the flowing answer tokens (the answer is done)'),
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
    title: T('한참 대화한 뒤에 물으면', 'Asking after a long chat'),
    body: [
      T(
        `같은 질문이라도 상황이 달라지면 시간도 달라져요. 이번 고객은 사이즈와 색상, 배송을 한참 묻고 나서야 환불 기간을 물었어요. 질문 글은 아까와 똑같은 ${QUESTION.ko}조각이에요.`,
        `In a different situation, the same question can take longer. This customer spent a long while asking about sizes, colors and delivery before asking about returns. The question itself is still the same ${QUESTION.en} tokens.`,
      ),
      T(
        `하지만 모델은 그 대화를 기억하지 않으니 전부 다시 받아요. 모델이 받는 글이 ${fmt(LONG_READ)}조각으로 늘었고, 그림의 읽기 묶음도 훨씬 길어졌어요.`,
        `But the model doesn't remember any of that conversation, so it receives all of it again. The model input has grown to ${fmt(LONG_READ)} tokens, and the bunch of dots being read is much longer.`,
      ),
      T(
        `읽을 것이 많으니 첫 글자가 뜨기까지 ${s1(LONG_FIRST)}초가 걸려요. 모델은 다 읽은 뒤에야 쓰기 시작하거든요. 쓰는 속도는 그대로인데도 답은 늦게 시작해요.`,
        `With that much to read, the first token takes ${s1(LONG_FIRST)} seconds to appear. The model can't start writing until it has read everything, so the answer starts late even though the writing speed hasn't changed.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '한 대화를 오래 이어 갈수록 새 질문의 첫 글자가 조금씩 늦게 떠요. 이야기가 바뀌면 새 대화를 여는 편이 빨라요.',
        'The longer one conversation runs, the later the first token of each new question appears. When the topic changes, starting a new conversation is faster.',
      ),
    },
    forBuilders: T(
      '긴 대화에서는 지난 기록을 요약하거나 잘라서 보내요. 앞부분이 매번 같다면 프롬프트 캐시가 읽기 시간과 비용을 줄여 줘요(07 모듈).',
      'For long chats, summarize or trim the history before sending it. If the opening part is identical each time, prompt caching cuts reading time and cost (module 07).',
    ),
    changes: [
      T('- 다음 조각 후보', '- Next-token candidates'),
      T(`~ 지난 대화 ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)}조각`, `~ Past chat ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)} tokens`),
      T('- 띠의 답 구간(이번 답은 아직 쓰기 전이에요)', "- The answer part of the strip (this answer isn't written yet)"),
      T(`~ 읽기 묶음이 길어짐: 읽은 양 ${fmt(LONG_READ)}조각`, `~ A longer read: ${fmt(LONG_READ)} tokens read`),
      T('+ 끝에 붙이기 선: 다 읽은 뒤에 답 조각이 다시 흘러요', '+ The loop line back to the strip: answer tokens flow again once reading is done'),
      T('~ 답 말풍선: 다 읽기 전에는 "…"', '~ Answer bubble: "…" until reading is done'),
      T(`~ 첫 글자까지 ${s1(LONG_FIRST)}초, 전체 ${s1(LONG_CHAT_TOTAL)}초`, `~ Time to first token ${s1(LONG_FIRST)} s, total time ${s1(LONG_CHAT_TOTAL)} s`),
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
    title: T('"환불 규정 전부 알려 주세요"라고 하면', 'Asking for the whole return policy'),
    body: [
      T(
        `이번에는 반대로 대화는 짧고 답이 길어요. 고객이 "환불 규정 전부 알려 주세요"라고 했어요. 대화 길이는 처음 질문 때와 같고, 이 요청도 처음 질문만큼 짧아요. 그래서 답을 쓰기 전에 모델이 받는 글도 ${fmt(READ)}조각 그대로예요.`,
        `This time the chat is short but the answer is long. The customer asked, "Tell me the whole return policy." The conversation is no longer than it was for the first question, and neither is the request, so before writing, the model input is ${fmt(READ)} tokens again.`,
      ),
      T(
        `첫 글자도 처음처럼 ${s1(FIRST)}초 만에 떠요. 그런데 답이 ${LONGEST}조각이나 되다 보니 쓰는 데만 ${s1(writeTime(LONGEST))}초, 전체로는 ${s1(LONG_ANSWER_TOTAL)}초가 걸려요.`,
        `The first token shows up after ${s1(FIRST)} seconds, as before. But the answer runs to ${LONGEST} tokens, so writing alone takes ${s1(writeTime(LONGEST))} seconds and the whole answer takes ${s1(LONG_ANSWER_TOTAL)} seconds.`,
      ),
      T(
        `그림 아래의 답 길이 조절 막대를 움직여 보세요. 답 길이에 따라 말풍선 속 조각 수 막대와 띠의 답 구간이 함께 늘고 줄고, 전체 시간도 크게 바뀌어요. 그래도 첫 글자까지는 어느 길이에서나 ${s1(FIRST)}초예요.`,
        `Move the answer length slider under the picture. The token bar in the bubble and the answer part of the strip grow and shrink with it, and the total time changes a lot. The time to the first token stays at ${s1(FIRST)} seconds whatever length you choose.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '조각 하나를 쓰는 데는 읽을 때보다 훨씬 오래 걸려요. 그러니 "세 문장으로 답해 주세요"처럼 답 길이를 정해 주면 가장 손쉽게 빨라져요.',
        'Writing a token takes far longer than reading one. Asking for a shorter answer, say "in three sentences," is the easiest way to speed things up.',
      ),
    },
    forBuilders: T(
      '답 길이는 전체 시간을 가장 크게 바꾸는 값이에요. 프롬프트로 답 길이를 정하고, <code>max_tokens</code>로 상한을 걸어 두세요.',
      'Answer length moves the total time more than anything else here. Set the length in the prompt and put a ceiling on it with <code>max_tokens</code>.',
    ),
    changes: [
      T('~ 질문: "환불 규정 전부 알려 주세요"', '~ Question: "Tell me the whole return policy"'),
      T(`~ 지난 대화 ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT}조각(처음과 같은 길이)`, `~ Past chat ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT} tokens (as at the start)`),
      T(`~ 답 ${LONGEST}조각: 말풍선에 조각 수 막대, 글은 세 줄까지`, `~ Answer ${LONGEST} tokens: a token bar in the bubble, text cut to three lines`),
      T(`~ 띠 위의 수: ${fmt(READ)} + 답 ${LONGEST}조각`, `~ Number above the strip: ${fmt(READ)} + answer ${LONGEST} tokens`),
      T(`~ 전체 ${s1(LONG_ANSWER_TOTAL)}초`, `~ Total time ${s1(LONG_ANSWER_TOTAL)} s`),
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
        `질문 하나가 지나온 길을 되짚어 봐요. 질문은 쇼핑몰 안내와 지난 대화 끝에 붙어 ${fmt(READ)}조각짜리 글이 됐어요. 모델은 이 글을 한꺼번에 읽은 다음, 답을 한 조각씩 골라 글 끝에 붙여 가며 썼어요.`,
        `Here's the whole journey once more. The question went on the end of the shop notes and the past chat, making a model input of ${fmt(READ)} tokens. The model read all of it at once, then wrote the answer one token at a time, adding each token to the end as it went.`,
      ),
      T(
        '그래서 시간은 두 곳에 들어요. 하나는 모델이 받는 글을 읽는 데, 다른 하나는 답을 쓰는 데예요. 그림의 정산표에는 지금까지 본 세 경우를 위아래로 놓았어요.',
        'So the time goes to two places, reading the model input and writing the answer. The panel in the picture stacks the three cases you\'ve seen, one above the other.',
      ),
      T(
        `처음 질문은 읽기 ${s1(FIRST)}초에 쓰기 ${s1(writeTime(ANSWER))}초, 모두 ${s1(BASE_TOTAL)}초였어요. 대화가 길어지자 읽기가 ${s1(LONG_FIRST)}초로 늘어 ${s1(LONG_CHAT_TOTAL)}초가 됐고, 답이 길어지자 쓰기가 ${s1(writeTime(LONGEST))}초로 늘어 ${s1(LONG_ANSWER_TOTAL)}초가 됐어요. 고객이 말한 두 가지도 여기서 풀려요. 대화를 오래 한 뒤 첫 글자가 늦게 뜬 것은 읽기 때문이고, 긴 답이 끝까지 오래 걸린 것은 쓰기 때문이에요.`,
        `The first question took ${s1(FIRST)} s to read and ${s1(writeTime(ANSWER))} s to write, ${s1(BASE_TOTAL)} s in all. The long chat pushed reading up to ${s1(LONG_FIRST)} s, for ${s1(LONG_CHAT_TOTAL)} s. The long answer pushed writing up to ${s1(writeTime(LONGEST))} s, for ${s1(LONG_ANSWER_TOTAL)} s. That explains both of the customer's complaints. After a long chat, the first token was late because of reading. With a long answer, the wait for the end came from writing.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨은 "토큰과 기억의 한계"예요. 대화가 모델이 한 번에 받을 수 있는 양보다 길어지면 어떻게 되는지 봐요.',
        'The next lesson, "Tokens and the limits of memory," looks at what happens when a conversation grows longer than the model can take in at once.',
      ),
    },
    forBuilders: T(
      '비용도 같은 토큰 수로 매겨요. 대략 (입력 토큰 × 입력 단가) + (출력 토큰 × 출력 단가)이고, 출력 단가는 보통 입력 단가의 몇 배예요.',
      'Cost is counted in the same tokens, roughly (input tokens × input price) + (output tokens × output price), and the output price is usually several times the input price.',
    ),
    changes: [
      T('+ 정산표: 처음 질문 · 긴 대화 · 긴 답(읽기와 쓰기 초)', '+ Panel: first question · long chat · long answer (reading and writing seconds)'),
      T('- 만져 보기(답 길이)', '- Try it (answer length)'),
      T('- 끝에 붙이기 선, 흐르던 답 조각', '- The loop line back to the strip and the flowing answer tokens'),
      T('- 질문·답 말풍선(정산표가 그 자리를 써요)', '- Question and answer bubbles (the panel takes their place)'),
      T(`~ 띠는 처음 질문 때로: ${fmt(READ)} + 답 ${ANSWER}조각`, `~ The strip goes back to the first question: ${fmt(READ)} + answer ${ANSWER} tokens`),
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
    '질문 하나를 따라가며, 답이 왜 늦게 시작하고 길면 왜 오래 걸리는지 봐요.',
    'Follow one question to see why an answer is slow to start and why a long one takes so long.',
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
    { text: T('모델이 받는 글에 무엇이 들어 있는지 알아요', 'Know what goes into the model input'), step: 3 },
    { text: T('답이 왜 한 조각씩 나오는지 알아요', 'Know why the answer comes one token at a time'), step: 6 },
    { text: T('읽는 시간과 쓰는 시간을 구분해요', 'Tell reading time from writing time'), step: 7 },
    { text: T('긴 대화와 긴 답이 왜 느린지 설명할 수 있어요', 'Explain why a long chat and a long answer are slow'), step: 9 },
  ],
  steps,
}

