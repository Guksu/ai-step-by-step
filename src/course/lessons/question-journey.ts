// 1강 — 질문 하나의 여행. 단계 표는 docs/research/2026-11-30-reference-and-curriculum.md 2.3절, 선과 흐름은 docs/design.md 7절.
// 숫자는 설명을 위한 견본이다. 숫자끼리는 맞춘다: 전체 = 첫 글자까지 + 답 조각 수 ÷ 쓰는 속도.
// 그림은 "읽기는 한꺼번에(촘촘한 묶음 한 번), 쓰기는 하나씩(이어지는 줄)"을 말해야 한다.
import type {
  BarItem,
  BarsEntity,
  BubbleEntity,
  CardEntity,
  DeviceEntity,
  Flow,
  Link,
  PanelEntity,
  Placement,
  Scene,
  StripEntity,
  StripSegment,
  TokensEntity,
} from '../../engine/types'
import type { Lesson, Metrics, Step, Text } from '../types'

const T = (ko: string, en: string): Text => ({ ko, en })

// ── 숫자(견본) ────────────────────────────────────────────

const SHOP_NOTES = 820
const PAST_CHAT = 371
const QUESTION = 9
const READ = SHOP_NOTES + PAST_CHAT + QUESTION // 1,200
const LONG_PAST_CHAT = 8171
const LONG_READ = SHOP_NOTES + LONG_PAST_CHAT + QUESTION // 9,000
const FIRST = 0.4
const LONG_FIRST = 1.1
const SPEED = 50
const ANSWER = 40

const fmt = (n: number) => n.toLocaleString('en-US')
const s1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
const pieces = (n: number) => T(`${fmt(n)}조각`, `${fmt(n)} tokens`)
const seconds = (n: number) => T(`${s1(n)}초`, `${s1(n)} s`)
const writeTime = (n: number) => n / SPEED

const BASE_TOTAL = FIRST + writeTime(ANSWER) // 1.2
const LONG_CHAT_TOTAL = LONG_FIRST + writeTime(ANSWER) // 1.9

// 읽기 묶음의 길이는 첫 글자까지 걸린 시간에 비례한다(같은 속도로 지나가므로 지나가는 데 걸리는 시간이 곧 길이)
const READ_BURST = 24
const READ_GAP = 5
const LONG_READ_BURST = Math.round((READ_BURST * LONG_FIRST) / FIRST) // 66
const TOKEN_RATE = 3

// ── 지표 ──────────────────────────────────────────────────

const metrics = ({
  read,
  first,
  speed,
  total,
  bad = [],
}: {
  read?: number
  first?: number
  speed?: number
  total?: number
  bad?: string[]
}): Metrics => {
  const v = (id: string, value: Text | undefined) =>
    value === undefined ? null : { value, ...(bad.includes(id) ? { tone: 'bad' as const } : {}) }
  return {
    read: v('read', read === undefined ? undefined : pieces(read)),
    first: v('first', first === undefined ? undefined : seconds(first)),
    speed: v('speed', speed === undefined ? undefined : T(`초당 ${speed}조각`, `${speed} tokens/s`)),
    total: v('total', total === undefined ? undefined : seconds(total)),
  }
}

// ── 자리 ──────────────────────────────────────────────────
// 넓은 배치: 휴대폰(왼쪽 위) · 받는 글(위 가운데) · 모델(가운데) · 후보 막대(모델 오른쪽), 말풍선은 휴대폰 아래.
// 좁은 배치: 받는 글(맨 위) · 휴대폰과 모델(한 줄) · 말풍선(왼쪽 아래) · 후보 막대(모델 아래).
// 세 부품(휴대폰·받는 글·모델)이 삼각형을 이뤄 어느 선도 다른 부품을 가로지르지 않는다.

const AT = {
  phone: { wide: [0.66, 0.5], tall: [0.44, 3.68] },
  ask: { wide: [0.29, 2.4], tall: [0.27, 5.69] },
  pieces: { wide: [0.29, 3.42], tall: [0.27, 7.35] },
  answer: { wide: [0.29, 3.42], tall: [0.27, 7.35] },
  window: { wide: [3.6, 0.15], tall: [0.27, 0.15] },
  model: { wide: [6.63, 3.1], tall: [4.36, 3.68] },
  next: { wide: [8.37, 2.95], tall: [3.02, 5.3] },
  bill: { wide: [8.37, 1.9], tall: [3.02, 5.3] },
} satisfies Record<string, Placement>

// ── 부품(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: T('손님', 'Guest'), at: AT.phone }

const ASK_SPICY = T('비빔국수 많이 매워요?', 'How spicy is the bibim-guksu?')
const ASK_KAL = T('칼국수는 안 매워요?', 'Is the kalguksu spicy too?')
const ASK_MENU = T('메뉴 전부 설명해 줘', 'Tell me about the whole menu')

/** narrow: 좁은 배치에서 오른쪽 열(후보 막대·답)을 비워 둔다 */
const ask = ({ text, narrow = false }: { text: Text; narrow?: boolean }): BubbleEntity => ({
  kind: 'bubble',
  from: 'user',
  name: T('손님', 'Guest'),
  text,
  tail: 'top',
  maxWidth: { wide: 270, tall: narrow ? 136 : 340 },
  at: AT.ask,
})

const PIECES: Text[] = [
  T('비', 'How'),
  T('빔', ' spicy'),
  T('국', ' is'),
  T('수', ' the'),
  T(' 많이', ' bib'),
  T(' 매', 'im'),
  T('워', '-g'),
  T('요', 'uksu'),
  T('?', '?'),
]

const piecesEntity: TokensEntity = {
  kind: 'tokens',
  role: 'user',
  caption: T(`질문을 나눈 조각 ${QUESTION}개`, `The question as ${QUESTION} tokens`),
  items: PIECES,
  maxWidth: { wide: 270, tall: 340 },
  at: AT.pieces,
}

const WINDOW_NAME = T('모델이 받는 글', 'Model input')

const seg = {
  notes: (size = SHOP_NOTES): StripSegment => ({ label: T('가게 안내', 'Shop notes'), size, role: 'system' }),
  past: (size = PAST_CHAT): StripSegment => ({ label: T('지난 대화', 'Past chat'), size, role: 'data' }),
  question: (size = QUESTION): StripSegment => ({ label: T('질문', 'Question'), size, role: 'user' }),
  answer: (size: number): StripSegment => ({ label: T('답', 'Answer'), size, role: 'model' }),
}

/** 띠: 이 레슨에서는 capacity 없이 쓴다(창의 한계는 2강). 제목의 합계는 모든 구간의 합이다 */
const windowStrip = (segments: StripSegment[], { ghost = false }: { ghost?: boolean } = {}): StripEntity => {
  const sum = segments.reduce((a, s) => a + s.size, 0)
  return {
    kind: 'strip',
    title: ghost ? WINDOW_NAME : T(`${WINDOW_NAME.ko} · ${fmt(sum)}조각`, `${WINDOW_NAME.en} · ${fmt(sum)} tokens`),
    segments,
    width: { wide: 400, tall: 340 },
    at: AT.window,
    ...(ghost ? { ghost: true as const } : {}),
  }
}

const baseSegments = () => [seg.notes(), seg.past(), seg.question()]

const model: CardEntity = { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: AT.model }
const modelGhost: CardEntity = { ...model, ghost: true }

const NEXT_TITLE = T('다음 조각 후보', 'Next token options')
const next = ({ items, picked }: { items: BarItem[]; picked: number }): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  title: NEXT_TITLE,
  items,
  picked,
  at: AT.next,
})

const FIRST_PICK = next({
  picked: 0,
  items: [
    { label: T('조금', 'A'), p: 0.42 },
    { label: T('네', 'Yes'), p: 0.23 },
    { label: T('보통', 'It'), p: 0.15 },
    { label: T('꽤', 'Quite'), p: 0.12 },
    { label: T('아니요', 'Not'), p: 0.08 },
  ],
})
const SECOND_PICK = next({
  picked: 0,
  items: [
    { label: T('매워요', 'little'), p: 0.61 },
    { label: T('맵게', 'bit'), p: 0.14 },
    { label: T('칼칼', 'spicy'), p: 0.11 },
    { label: T('얼얼', 'hot'), p: 0.08 },
    { label: T('달아요', 'mild'), p: 0.06 },
  ],
})
const END_PICK = next({
  picked: 0,
  items: [
    { label: T('[끝]', '[end]'), p: 0.71 },
    { label: T('혹시', 'Enjoy'), p: 0.12 },
    { label: T('맛있게', 'Also'), p: 0.08 },
    { label: T('더', 'Just'), p: 0.05 },
    { label: T('감사', 'Bye'), p: 0.04 },
  ],
})

const ANSWER_SPICY = T('조금 매워요. 맵기는 중간쯤이고, 덜 맵게도 해 드려요.', 'A little. About medium heat, and we can make it milder.')
const ANSWER_KAL = T(
  '네, 칼국수는 맵지 않아요. 멸치 국물이라 순한 맛이에요.',
  "No, the kalguksu isn't spicy. The anchovy broth is mild.",
)

const answer = ({
  text,
  name,
  typing,
  narrow = false,
  maxLines,
  at = AT.answer,
}: {
  text: Text
  name: Text
  typing?: number
  narrow?: boolean
  maxLines?: number
  at?: Placement
}): BubbleEntity => ({
  kind: 'bubble',
  from: 'ai',
  name,
  text,
  typing,
  tail: 'top',
  maxLines,
  maxWidth: { wide: 270, tall: narrow ? 136 : 340 },
  at,
})

const answerName = (n: number) => T(`챗봇 · ${fmt(n)}조각`, `Chatbot · ${fmt(n)} tokens`)

const bill: PanelEntity = {
  kind: 'panel',
  title: T('시간이 간 곳', 'Where the time went'),
  splitParts: [
    { label: T('읽기', 'reading'), role: 'user' },
    { label: T('쓰기', 'writing'), role: 'model' },
  ],
  lines: [
    { label: T('처음 질문', 'First question'), value: seconds(BASE_TOTAL), split: [FIRST, writeTime(ANSWER)] },
    { label: T('긴 대화', 'Long chat'), value: seconds(LONG_CHAT_TOTAL), split: [LONG_FIRST, writeTime(ANSWER)] },
    { label: T('긴 답', 'Long answer'), value: seconds(FIRST + writeTime(430)), split: [FIRST, writeTime(430)] },
  ],
  width: { wide: 168, tall: 160 },
  at: AT.bill,
}

// ── 선과 흐름 ─────────────────────────────────────────────

const question: Link = { from: 'phone', to: 'window', label: T('질문', 'question') }
const read: Link = { from: 'window', to: 'model', label: T('한꺼번에 읽기', 'read all at once') }
// 답 조각은 휴대폰 몸의 옆면으로 들어간다 — 비스듬히 아래 모서리로 들어가면 좁은 무대에서 질문 말풍선을 가로지른다
const tokens: Link = { from: 'model', to: 'phone', toAnchor: 'right', label: T('답 조각', 'answer tokens') }
const append: Link = {
  from: 'model',
  to: 'window',
  toAnchor: 'content-end',
  label: T('끝에 붙이기', 'appended'),
  style: 'dashed',
}

const questionBurst: Flow = { id: 'question', route: ['question'], kind: 'prompt', mode: 'burst', count: QUESTION, gap: 12 }
const readBurst = (count: number): Flow => ({ id: 'read', route: ['read'], kind: 'prompt', mode: 'burst', count, gap: READ_GAP })
const tokenStream: Flow = { id: 'tokens', route: ['tokens'], kind: 'token', mode: 'stream', rate: TOKEN_RATE }
const appendStream: Flow = { id: 'append', route: ['append'], kind: 'token', mode: 'stream', rate: TOKEN_RATE }

// ── 9단계: 답 길이 조절 막대 ───────────────────────────────

const LENGTHS = [
  {
    pieces: 20,
    name: T('한 문장', 'One sentence'),
    text: T('잔치국수, 비빔국수, 칼국수, 손만두가 있어요.', 'We have janchi-guksu, bibim-guksu, kalguksu and dumplings.'),
  },
  {
    pieces: 40,
    name: T('짧게', 'Short'),
    text: T(
      '잔치국수는 멸치 국물, 비빔국수는 매콤한 양념이에요. 손만두도 있어요.',
      'Janchi-guksu comes in anchovy broth, bibim-guksu in a spicy sauce. We make dumplings too.',
    ),
  },
  {
    pieces: 120,
    name: T('보통', 'Medium'),
    text: T(
      '잔치국수는 멸치 국물에 소면을 말아요. 비빔국수는 고추장 양념에 오이를 올려요. 칼국수는 손으로 썬 면이에요.',
      'Janchi-guksu is thin noodles in anchovy broth. Bibim-guksu is tossed in chili paste with cucumber. Kalguksu has hand-cut noodles.',
    ),
  },
  {
    pieces: 250,
    name: T('자세히', 'Detailed'),
    text: T(
      '잔치국수는 멸치와 다시마로 우린 국물에 소면을 말아요. 비빔국수는 고추장과 매실청 양념에 오이를 올려요. 칼국수는 매일 아침 반죽해서 손으로 썰어요.',
      'Janchi-guksu is thin noodles in a broth of anchovy and kelp. Bibim-guksu is tossed in chili paste and plum syrup with cucumber. Kalguksu is rolled and cut by hand every morning.',
    ),
  },
  {
    pieces: 430,
    name: T('메뉴 전부', 'Whole menu'),
    text: T(
      '잔치국수는 멸치와 다시마로 우린 국물에 소면과 달걀지단을 올려요. 비빔국수는 고추장과 매실청 양념에 오이를 얹어요. 칼국수는 매일 아침 손으로 썰어요. 손만두는 고기와 김치 두 가지예요.',
      'Janchi-guksu is thin noodles in anchovy-kelp broth with egg. Bibim-guksu has chili paste, plum syrup and cucumber. Kalguksu is cut by hand each morning. Dumplings: pork or kimchi.',
    ),
  },
] as const

const LENGTH_DEFAULT = LENGTHS.length
const LONGEST = LENGTHS[LENGTHS.length - 1].pieces

const lengthAt = (v: number) => LENGTHS[Math.max(1, Math.min(LENGTHS.length, Math.round(v))) - 1]

const longAnswerView = (value: number | boolean | string) => {
  const level = lengthAt(typeof value === 'number' ? value : LENGTH_DEFAULT)
  const scene: Scene = {
    entities: {
      phone,
      ask: ask({ text: ASK_MENU }),
      window: windowStrip([...baseSegments(), seg.answer(level.pieces)]),
      model,
      answer: answer({ text: level.text, name: answerName(level.pieces) }),
    },
    links: { question, read, tokens, append },
    // 패킷의 빈도는 답 길이와 상관없이 같다 — 길이는 말풍선과 띠의 답 구간이 보인다
    flows: [tokenStream, appendStream],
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
    title: T('손님이 답이 늦다고 해요', 'A guest says the answers are slow'),
    body: [
      T(
        '성수동 국수집에 주문을 도와주는 챗봇이 있어요. 손님이 휴대폰으로 <b>"비빔국수 많이 매워요?"</b>라고 물었어요.',
        'A noodle shop in Seongsu has a chatbot that helps with orders. A guest asks on their phone: <b>"How spicy is the bibim-guksu?"</b>',
      ),
      T(
        '답은 왔어요. 그런데 손님은 답이 늦게 시작하고, 긴 답은 한참 걸린다고 해요.',
        'An answer does come. But the guest says it takes a while to start, and long answers take ages.',
      ),
      T(
        '이 레슨에서는 질문 하나가 답이 되기까지 시간이 어디에 쓰이는지 따라가 봐요. 그림의 점선은 앞으로 나올 부분이에요.',
        'In this lesson we follow one question until it becomes an answer, and see where the time goes. The dashed outlines are parts we will meet later.',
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
      T('+ 손님의 휴대폰', "+ The guest's phone"),
      T('+ 질문 "비빔국수 많이 매워요?"', '+ The question "How spicy is the bibim-guksu?"'),
      T('+ 앞으로 나올 자리: 모델이 받는 글 · 모델', '+ Outlines of what comes next: model input · model'),
    ],
    metrics: metrics({}),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY }),
        window: windowStrip(baseSegments(), { ghost: true }),
        model: modelGhost,
      },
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
        '토큰은 낱말과 같지 않아요. "비빔국수"는 한 낱말이지만 이 그림에서는 네 조각이 됐어요. 나누는 방식은 모델마다 달라요. 그래서 한글 몇 글자가 한 조각이 되는지도 모델마다 달라요. 흔히 한두 글자예요.',
        'A token is not the same as a word. In this picture the unfamiliar word "bibim-guksu" became four tokens, while "spicy" is one. Each model splits text its own way.',
      ),
      T(
        '이 질문은 아홉 조각이에요. 앞으로 시간과 비용은 모두 이 조각 수로 따져요.',
        'This question is nine tokens. From here on, both time and cost are counted in tokens.',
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
    changes: [T(`+ 질문을 나눈 조각 ${QUESTION}개`, `+ The question as ${QUESTION} tokens`)],
    metrics: metrics({}),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY }),
        pieces: piecesEntity,
        window: windowStrip(baseSegments(), { ghost: true }),
        model: modelGhost,
      },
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
        '챗봇은 질문만 보내지 않아요. 사장님이 미리 써 둔 가게 안내와 지금까지 나눈 대화를 앞에 두고, 질문을 그 끝에 붙여요.',
        "The chatbot doesn't send the question alone. It puts the shop notes the owner wrote in advance and the conversation so far first, and adds the question at the end.",
      ),
      T(
        '이렇게 모델이 한 번에 받는 글 전체를 <span class="term">컨텍스트 창(context window)</span>이라고 불러요. 이 강의에서는 "모델이 받는 글"이라고 부를게요.',
        'All the text the model receives at once is called the <span class="term">context window</span>. In this course we call it the model input.',
      ),
      T(
        `가게 안내 ${fmt(SHOP_NOTES)}조각, 지난 대화 ${PAST_CHAT}조각, 질문 ${QUESTION}조각을 더하면 ${fmt(READ)}조각이에요. 질문은 그중 아주 작은 부분이에요.`,
        `Shop notes ${fmt(SHOP_NOTES)}, past chat ${PAST_CHAT} and the question ${QUESTION} add up to ${fmt(READ)} tokens. The question is a tiny part of it.`,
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
      '가게 안내는 <code>system</code> 프롬프트, 지난 대화는 메시지 기록이에요. 대화형 API도 요청마다 전체 기록을 다시 보내고, 입력 토큰 요금은 그 전체에 붙어요.',
      'The shop notes are the <code>system</code> prompt and the past chat is the message history. Chat APIs resend the full history on every request, and input-token pricing applies to all of it.',
    ),
    changes: [
      T(
        `+ 모델이 받는 글: 가게 안내 ${fmt(SHOP_NOTES)} · 지난 대화 ${PAST_CHAT} · 질문 ${QUESTION}`,
        `+ Model input: shop notes ${fmt(SHOP_NOTES)} · past chat ${PAST_CHAT} · question ${QUESTION}`,
      ),
      T('+ 휴대폰 → 모델이 받는 글: 질문', '+ Phone → model input: question'),
    ],
    metrics: metrics({}),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY }),
        pieces: piecesEntity,
        window: windowStrip(baseSegments()),
        model: modelGhost,
      },
      links: { question },
      flows: [questionBurst],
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
        `그래도 읽는 데 시간이 걸려요. 손님 화면에 첫 글자가 뜨기까지 ${s1(FIRST)}초가 걸렸어요. 모델이 받는 글이 길수록 이 시간이 늘어나요.`,
        `Reading still takes time. It was ${s1(FIRST)} seconds before the first word appeared on the guest's screen. The longer the model input, the longer this takes.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '첫 글자가 뜨기까지의 시간이 "답이 늦게 시작한다"는 느낌을 만들어요.',
        'The time to the first word is what makes an answer feel slow to start.',
      ),
    },
    forBuilders: T(
      '이 단계를 프리필(prefill)이라고 하고, 첫 글자까지의 시간을 TTFT(time to first token)라고 불러요. 입력이 길수록 TTFT가 늘어요.',
      'This phase is called prefill, and the time to the first word is TTFT (time to first token). Longer inputs mean a longer TTFT.',
    ),
    changes: [
      T('+ 모델', '+ Model'),
      T('+ 모델이 받는 글 → 모델: 한꺼번에 읽기', '+ Model input → model: read all at once'),
      T('- 질문 조각(받는 글 안으로 들어갔어요)', '- Question tokens (now inside the model input)'),
      T(`~ 읽은 양 ${fmt(READ)}조각, 첫 글자까지 ${s1(FIRST)}초`, `~ Tokens read ${fmt(READ)}, time to first word ${s1(FIRST)} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: { phone, ask: ask({ text: ASK_SPICY }), window: windowStrip(baseSegments()), model },
      links: { question, read },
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
        '모델은 다음 조각이 될 만한 후보마다 가능성을 매겨요. 이번에는 "조금"이 42%로 가장 높았고, 그 조각이 뽑혔어요.',
        'It gives every candidate for the next token a likelihood. This time "A" was highest at 42%, and that token was picked.',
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
    changes: [T('+ 다음 조각 후보 5개', '+ 5 next-token candidates'), T('~ "조금"이 뽑힘', '~ "A" is picked')],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: { phone, ask: ask({ text: ASK_SPICY, narrow: true }), window: windowStrip(baseSegments()), model, next: FIRST_PICK },
      links: { question, read },
      flows: [],
    },
  },
  {
    short: T('흘려보내기', 'Stream'),
    chapter: 'solution',
    title: T('뽑은 조각을 다시 넣고 되풀이해요', 'Each picked token goes back in, and it repeats'),
    body: [
      T(
        '뽑힌 조각은 손님에게 바로 가요. 동시에 모델이 받는 글 끝에도 붙어요.',
        'Each picked token goes straight to the guest. At the same time it is added to the end of the model input.',
      ),
      T(
        '모델은 늘어난 글을 보고 다음 조각을 또 하나 골라요. 이번에는 "매워요"가 뽑혔어요. 답이 끝날 때까지 이것을 되풀이해요.',
        'The model looks at the longer text and picks one more token. This time it picked "little". It repeats this until the answer is done.',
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
      '스트리밍을 켜면 토큰이 만들어지는 대로 받을 수 있어요. 출력은 토큰마다 한 번씩 계산하므로 입력보다 조각당 시간이 훨씬 길어요.',
      'With streaming on, you receive tokens as they are produced. Output is computed once per token, so each output token takes far longer than an input token.',
    ),
    changes: [
      T('+ 모델 → 휴대폰: 답 조각이 하나씩', '+ Model → phone: answer tokens, one at a time'),
      T('+ 모델 → 모델이 받는 글의 끝: 끝에 붙이기', '+ Model → end of the model input: appended'),
      T('+ 답 말풍선 "조금 매워요."', '+ Answer bubble "A little."'),
      T('+ 모델이 받는 글 끝의 답 구간: 2조각', '+ Answer part at the end of the model input: 2 tokens'),
      T('~ 후보: "매워요"가 뽑힘', '~ Candidates: "little" is picked'),
      T(`~ 쓰는 속도 초당 ${SPEED}조각`, `~ Writing speed ${SPEED} tokens/s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED }),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY, narrow: true }),
        window: windowStrip([...baseSegments(), seg.answer(2)]),
        model,
        next: SECOND_PICK,
        answer: answer({ text: ANSWER_SPICY, name: T('챗봇 · 쓰는 중', 'Chatbot · writing'), typing: 2, narrow: true }),
      },
      links: { question, read, tokens, append },
      flows: [tokenStream, appendStream],
    },
  },
  {
    short: T('끝', 'Stop'),
    chapter: 'solution',
    title: T('끝 표시가 뽑히면 멈춰요', 'It stops when the end token is picked'),
    body: [
      T(
        '후보 중에는 "여기서 끝"을 뜻하는 특별한 조각도 있어요. 그림의 [끝]이 그것이에요. 이 조각이 뽑히면 모델이 쓰기를 멈춰요.',
        'Among the candidates is a special token that means "the end" — [end] in the picture. When it is picked, the model stops writing.',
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
      T('- 끝에 붙이기 선, 흐르던 답 조각(답이 끝났어요)', '- The appended line and the token stream (the answer is done)'),
      T(`~ 전체 ${s1(BASE_TOTAL)}초`, `~ Total time ${s1(BASE_TOTAL)} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: BASE_TOTAL }),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY, narrow: true }),
        window: windowStrip([...baseSegments(), seg.answer(ANSWER)]),
        model,
        next: END_PICK,
        answer: answer({ text: ANSWER_SPICY, name: answerName(ANSWER), narrow: true }),
      },
      links: { question, read, tokens },
      flows: [],
    },
  },
  {
    short: T('긴 대화', 'Long chat'),
    chapter: 'problem',
    title: T('사례: 스무 번째 질문', 'Case: the twentieth question'),
    body: [
      T(
        '손님이 메뉴를 이것저것 묻다 보니 스무 번째 질문이 됐어요. 질문은 여전히 짧아요.',
        'The guest has asked about one dish after another, and this is the twentieth question. The question itself is still short.',
      ),
      T(
        `그런데 모델은 앞의 열아홉 번 대화를 전부 다시 받아요. 모델이 받는 글이 ${fmt(LONG_READ)}조각으로 늘었어요. 읽는 묶음이 훨씬 길어졌어요.`,
        `But the model receives all nineteen earlier exchanges again. The model input has grown to ${fmt(LONG_READ)} tokens, so the bunch being read is much longer.`,
      ),
      T(
        `읽을 것이 많으니 첫 글자까지 ${s1(LONG_FIRST)}초가 걸려요. 쓰는 속도는 그대로인데 답이 늦게 시작해요.`,
        `With that much to read, the first word takes ${s1(LONG_FIRST)} seconds. The writing speed hasn't changed, yet the answer starts late.`,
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
      T('~ 질문과 답: 칼국수', '~ Question and answer: kalguksu'),
      T(`~ 읽는 묶음이 길어짐: 읽은 양 ${fmt(LONG_READ)}조각`, `~ A longer read: ${fmt(LONG_READ)} tokens read`),
      T(`~ 첫 글자까지 ${s1(LONG_FIRST)}초, 전체 ${s1(LONG_CHAT_TOTAL)}초`, `~ Time to first word ${s1(LONG_FIRST)} s, total ${s1(LONG_CHAT_TOTAL)} s`),
    ],
    metrics: metrics({
      read: LONG_READ,
      first: LONG_FIRST,
      speed: SPEED,
      total: LONG_CHAT_TOTAL,
      bad: ['read', 'first'],
    }),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_KAL }),
        window: windowStrip([seg.notes(), seg.past(LONG_PAST_CHAT), seg.question(), seg.answer(ANSWER)]),
        model,
        answer: answer({ text: ANSWER_KAL, name: answerName(ANSWER) }),
      },
      links: { question, read, tokens },
      // 읽기는 같은 속도의 훨씬 긴 묶음 — 느린 점이 아니라 긴 줄이 "많다"를 보인다
      flows: [readBurst(LONG_READ_BURST), tokenStream],
    },
  },
  {
    short: T('긴 답', 'Long answer'),
    chapter: 'problem',
    title: T('사례: "메뉴 전부 설명해 줘"', 'Case: "Tell me about the whole menu"'),
    body: [
      T(
        `이번에는 손님이 "메뉴 전부 설명해 줘"라고 했어요. 대화 길이는 처음 질문 때와 같아서, 답을 쓰기 전 모델이 받는 글은 ${fmt(READ)}조각이에요.`,
        `This time the guest says "Tell me about the whole menu". The conversation is as short as at the start, so before writing, the model input is ${fmt(READ)} tokens.`,
      ),
      T(
        `첫 글자는 ${s1(FIRST)}초 만에 떠요. 하지만 답이 ${LONGEST}조각이라 쓰는 데만 ${s1(writeTime(LONGEST))}초가 걸려요. 전체 ${s1(FIRST + writeTime(LONGEST))}초예요.`,
        `The first word appears after ${s1(FIRST)} seconds. But the answer is ${LONGEST} tokens, so writing alone takes ${s1(writeTime(LONGEST))} seconds: ${s1(FIRST + writeTime(LONGEST))} seconds in total.`,
      ),
      T(
        '그림 아래 막대로 답 길이를 바꿔 보세요. 말풍선과 띠의 답 구간이 함께 자라고 전체 시간도 크게 바뀌어요. 첫 글자까지는 그대로예요.',
        'Use the slider under the picture to change the answer length. The bubble and the answer part of the strip grow together, and the total time changes a lot. The time to the first word stays the same.',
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
      T('~ 질문: "메뉴 전부 설명해 줘"', '~ Question: "Tell me about the whole menu"'),
      T(`~ 지난 대화 ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT}조각(처음과 같은 길이)`, `~ Past chat ${fmt(LONG_PAST_CHAT)} → ${PAST_CHAT} tokens (as at the start)`),
      T('+ 끝에 붙이기 선', '+ The appended line'),
      T(`~ 답 ${LONGEST}조각, 전체 ${s1(FIRST + writeTime(LONGEST))}초`, `~ Answer ${LONGEST} tokens, total ${s1(FIRST + writeTime(LONGEST))} s`),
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
    title: T('시간과 돈이 간 곳', 'Where the time and money went'),
    body: [
      T(
        '질문 하나의 여행을 정리해요. 글은 조각으로 나뉘고, 가게 안내와 지난 대화 끝에 질문이 붙어 모델로 가요.',
        "Let's sum up the journey. The text is split into tokens, the question is added after the shop notes and past chat, and it all goes to the model.",
      ),
      T(
        '시간은 두 곳에서 가요. 받은 글을 한꺼번에 읽는 시간, 그리고 답을 한 조각씩 쓰는 시간이에요. 정산표는 세 경우를 나란히 보여요. 대화가 길면 읽기가, 답이 길면 쓰기가 늘어요.',
        'Time goes to two places: reading the whole input at once, and writing the answer one token at a time. The panel shows the three cases side by side. Long chats add reading; long answers add writing.',
      ),
      T(
        '돈도 같은 조각 수로 매겨요. 읽은 조각과 쓴 조각이 많을수록 비싸져요.',
        'Money is counted in the same tokens. The more tokens read and written, the more it costs.',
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
      '비용은 대략 (입력 토큰 × 입력 단가) + (출력 토큰 × 출력 단가)예요. 출력 단가가 더 높아서, 같은 수라면 쓴 조각이 더 비싸요.',
      'Cost is roughly (input tokens × input price) + (output tokens × output price). Output is priced higher, so a written token costs more than a read one.',
    ),
    changes: [
      T('+ 정산표: 처음 질문 · 긴 대화 · 긴 답', '+ Panel: first question · long chat · long answer'),
      T('- 끝에 붙이기 선, 흐르던 답 조각', '- The appended line and the token stream'),
      T('~ 처음 질문과 답으로 돌아옴', '~ Back to the first question and answer'),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: BASE_TOTAL }),
    scene: {
      entities: {
        phone,
        ask: ask({ text: ASK_SPICY, narrow: true }),
        window: windowStrip([...baseSegments(), seg.answer(ANSWER)]),
        model,
        answer: answer({ text: ANSWER_SPICY, name: answerName(ANSWER), narrow: true }),
        bill,
      },
      links: { question, read, tokens },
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
    { id: 'first', label: T('첫 글자까지', 'Time to first word'), icon: 'clock' },
    { id: 'speed', label: T('쓰는 속도', 'Writing speed'), icon: 'pen' },
    { id: 'total', label: T('전체', 'Total time'), icon: 'timer' },
  ],
  legend: ['prompt', 'token'],
  goals: [
    { text: T('토큰이 무엇인지 말할 수 있어요', 'Explain what a token is'), step: 2 },
    { text: T('모델이 실제로 받는 글을 알아요', 'Know what the model actually receives'), step: 3 },
    { text: T('답이 한 조각씩 나오는 이유를 알아요', 'Know why the answer comes one token at a time'), step: 6 },
    {
      text: T('시간이 가는 두 곳, 읽기와 쓰기를 구분해요', 'Tell apart the two places time goes: reading and writing'),
      step: 7,
    },
    { text: T('긴 대화와 긴 답, 두 사례를 설명해요', 'Explain the two cases: a long chat and a long answer'), step: 9 },
  ],
  steps,
}
