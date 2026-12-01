// 1강 — 질문 하나의 여행. 단계 표는 docs/research/2026-11-30-reference-and-curriculum.md 2.3절.
// 숫자는 설명을 위한 견본이다. 숫자끼리는 맞춘다: 전체 = 첫 글자까지 + 답 조각 수 ÷ 쓰는 속도.
import type {
  BarsEntity,
  BubbleEntity,
  CardEntity,
  DeviceEntity,
  Flow,
  Link,
  PanelEntity,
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
const CAPACITY = 10000
const FIRST = 0.4
const LONG_FIRST = 1.1
const SPEED = 50
const ANSWER = 40

const fmt = (n: number) => n.toLocaleString('en-US')
const sec = (n: number) => Math.round(n * 10) / 10
const pieces = (n: number) => T(`${fmt(n)}조각`, `${fmt(n)} tokens`)
const seconds = (n: number) => T(`${sec(n).toFixed(1)}초`, `${sec(n).toFixed(1)} s`)
const writeTime = (n: number) => n / SPEED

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

// ── 장면의 부품(id는 단계 사이에 유지한다) ──────────────────

const phone: DeviceEntity = {
  kind: 'device',
  label: T('손님', 'Guest'),
  at: { wide: [0.8, 2.8], tall: [0.45, 1.08] },
}

const ASK_SPICY = T('비빔국수 많이 매워요?', 'How spicy is the bibim-guksu?')
const ASK_KAL = T('칼국수는 안 매워요?', 'Is the kalguksu spicy too?')
const ASK_MENU = T('메뉴 전부 설명해 줘', 'Tell me about the whole menu')

const ask = (text: Text): BubbleEntity => ({
  kind: 'bubble',
  from: 'user',
  name: T('손님', 'Guest'),
  text,
  maxWidth: 230,
  at: { wide: [2.05, 1.7], tall: [1.76, 0.38] },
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
  caption: T(`조각 ${QUESTION}개`, `${QUESTION} tokens`),
  items: PIECES,
  maxWidth: 380,
  at: { wide: [2.05, 2.9], tall: [1.76, 1.92] },
}

const seg = {
  notes: (size = SHOP_NOTES): StripSegment => ({ label: T('가게 안내', 'Shop notes'), size, role: 'system' }),
  past: (size = PAST_CHAT): StripSegment => ({ label: T('지난 대화', 'Past chat'), size, role: 'data' }),
  question: (size = QUESTION): StripSegment => ({ label: T('질문', 'Question'), size, role: 'user' }),
  answer: (size: number): StripSegment => ({ label: T('답', 'Answer'), size, role: 'model' }),
}

const windowStrip = (segments: StripSegment[]): StripEntity => {
  const read = segments.filter((s) => s.role !== 'model').reduce((sum, s) => sum + s.size, 0)
  return {
    kind: 'strip',
    title: T(`모델이 받는 글 · ${fmt(read)}조각`, `What the model receives · ${fmt(read)} tokens`),
    segments,
    capacity: CAPACITY,
    width: { wide: 380, tall: 326 },
    // 넓은 배치에서는 휴대폰과 모델 사이 선의 위에 둔다 — 선을 따라가는 것이 이 글이다
    at: { wide: [3.3, 0.2], tall: [0.15, 8.08] },
  }
}

const model: CardEntity = {
  kind: 'card',
  icon: 'model',
  label: T('모델', 'Model'),
  role: 'model',
  at: { wide: [5.1, 2.8], tall: [0.6, 5.27] },
}

const next: BarsEntity = {
  kind: 'bars',
  title: T('다음 조각 후보', 'Next-token candidates'),
  items: [
    { label: T('조금', 'A'), p: 0.42 },
    { label: T('네', 'Yes'), p: 0.23 },
    { label: T('보통', 'It'), p: 0.15 },
    { label: T('꽤', 'Quite'), p: 0.12 },
    { label: T('아니요', 'Not'), p: 0.08 },
  ],
  picked: 0,
  at: { wide: [11, 2.15], tall: [2.27, 4.92] },
}

const ANSWER_SPICY = T(
  "조금 매워요. 맵기는 중간쯤이에요. 매운 걸 못 드시면 '덜 맵게'로 해 드려요.",
  "A little. It's about medium heat. If you don't like spicy food, we can make it milder.",
)
const ANSWER_KAL = T(
  '네, 칼국수는 맵지 않아요. 멸치 국물이라 순한 맛이에요.',
  "No, the kalguksu isn't spicy. The anchovy broth is mild.",
)

const answer = ({ text, name, typing }: { text: Text; name: Text; typing?: number }): BubbleEntity => ({
  kind: 'bubble',
  from: 'ai',
  name,
  text,
  typing,
  maxLines: 3,
  maxWidth: 280,
  at: { wide: [2.05, 4.15], tall: [1.76, 1.92] },
})

const bill: PanelEntity = {
  kind: 'panel',
  title: T('시간이 간 곳', 'Where the time went'),
  lines: [
    { label: T(`읽기 ${fmt(READ)}조각`, `Read ${fmt(READ)} tokens`), value: seconds(FIRST) },
    { label: T(`쓰기 ${ANSWER}조각`, `Write ${ANSWER} tokens`), value: seconds(writeTime(ANSWER)) },
    { label: T('전체', 'Total'), value: seconds(FIRST + writeTime(ANSWER)), strong: true },
  ],
  note: T('대화가 길면 읽기가, 답이 길면 쓰기가 늘어요.', 'Long chats add reading. Long answers add writing.'),
  width: { wide: 230, tall: 196 },
  at: { wide: [11, 1.85], tall: [2.27, 4.92] },
}

// ── 선과 흐름 ─────────────────────────────────────────────

const up: Link = { from: 'phone', to: 'model', label: T('읽을 글', 'input') }
const down: Link = { from: 'model', to: 'phone', label: T('답 조각', 'answer tokens') }
const append: Link = { from: 'model', to: 'window', label: T('다시 넣기', 'fed back'), style: 'dashed' }
const join: Link = { from: 'pieces', to: 'window', label: T('끝에 붙여요', 'added at the end'), style: 'dashed' }

const promptFlow = (speed = 1): Flow => ({ route: ['up'], kind: 'prompt', rate: 1.2, speed })
const tokenFlow = (rate = 3.5): Flow => ({ route: ['down'], kind: 'token', rate })
const appendFlow: Flow = { route: ['append'], kind: 'token', rate: 1.6 }

// ── 9단계: 답 길이 조절 막대 ───────────────────────────────

const LENGTHS = [
  {
    pieces: 20,
    name: T('한 문장', 'One sentence'),
    text: T(
      '잔치국수, 비빔국수, 칼국수, 손만두가 있어요.',
      'We have janchi-guksu, bibim-guksu, kalguksu and dumplings.',
    ),
  },
  {
    pieces: 40,
    name: T('짧게', 'Short'),
    text: T(
      '잔치국수는 멸치 국물, 비빔국수는 매콤한 양념, 칼국수는 손으로 썬 면이에요. 손만두도 있어요.',
      'Janchi-guksu comes in anchovy broth, bibim-guksu in a spicy sauce, and kalguksu has hand-cut noodles. We also make dumplings.',
    ),
  },
  {
    pieces: 120,
    name: T('보통', 'Medium'),
    text: T(
      '잔치국수는 멸치와 다시마로 우린 국물에 소면을 말아 내요. 비빔국수는 고추장 양념에 오이와 김을 올려요. 칼국수는 매일 아침 반죽해서 손으로 썰어요.',
      'Janchi-guksu is thin noodles in a broth of anchovy and kelp. Bibim-guksu is tossed in chili paste with cucumber and seaweed. Kalguksu noodles are rolled and cut by hand every morning.',
    ),
  },
  {
    pieces: 250,
    name: T('자세히', 'Detailed'),
    text: T(
      '잔치국수는 멸치와 다시마로 여섯 시간 우린 국물에 소면을 말고 달걀지단을 올려요. 비빔국수는 고추장과 매실청으로 만든 양념에 버무려요. 칼국수는 매일 아침 반죽해요.',
      'Janchi-guksu is thin noodles in a broth simmered for six hours from anchovy and kelp, topped with egg ribbons. Bibim-guksu is tossed in a sauce of chili paste and plum syrup. Kalguksu dough is made fresh every morning.',
    ),
  },
  {
    pieces: 430,
    name: T('메뉴 전부', 'Whole menu'),
    text: T(
      '잔치국수부터 설명할게요. 멸치와 다시마로 여섯 시간 우린 국물에 소면을 말고 달걀지단과 김을 올려요. 비빔국수는 고추장과 매실청 양념에 버무리고, 칼국수는 매일 아침 반죽해요. 손만두는 고기와 김치 두 가지예요.',
      'Let me start with janchi-guksu. It is thin noodles in a broth simmered for six hours from anchovy and kelp, topped with egg ribbons and seaweed. Bibim-guksu is tossed in chili paste and plum syrup, kalguksu dough is made every morning, and the dumplings come in pork or kimchi.',
    ),
  },
] as const

const LENGTH_DEFAULT = LENGTHS.length

const lengthAt = (v: number) => LENGTHS[Math.max(1, Math.min(LENGTHS.length, Math.round(v))) - 1]

const longAnswerView = (value: number | boolean | string) => {
  const level = lengthAt(typeof value === 'number' ? value : LENGTH_DEFAULT)
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(ASK_MENU),
      window: windowStrip([seg.notes(), seg.past(), seg.question(), seg.answer(level.pieces)]),
      model,
      answer: answer({
        text: level.text,
        name: T(`챗봇 · ${fmt(level.pieces)}조각`, `Chatbot · ${fmt(level.pieces)} tokens`),
      }),
    },
    links: { up, down, append },
    // 답이 길수록 돌아오는 조각 줄이 촘촘하고 길다
    flows: [promptFlow(), tokenFlow(2 + level.pieces / 80), appendFlow],
  }
  const total = FIRST + writeTime(level.pieces)
  return {
    scene,
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total, bad: total >= 5 ? ['total'] : [] }),
  }
}

// ── 단계 ──────────────────────────────────────────────────

const answerFull = answer({ text: ANSWER_SPICY, name: T(`챗봇 · ${ANSWER}조각`, `Chatbot · ${ANSWER} tokens`) })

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
        '이 레슨에서는 질문 하나가 답이 되기까지 시간이 어디에 쓰이는지 따라가 봐요.',
        'In this lesson we follow one question until it becomes an answer, and see where the time goes.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '이 강의의 숫자는 설명을 위한 견본이에요. 실제 값은 모델마다 달라요.',
        'The numbers in this course are examples for explanation. Real values differ from model to model.',
      ),
    },
    changes: [T('+ 손님의 휴대폰', "+ The guest's phone"), T('+ 질문 하나', '+ One question')],
    metrics: metrics({}),
    scene: { entities: { phone, ask: ask(ASK_SPICY) }, links: {}, flows: [] },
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
        '토큰은 낱말과 같지 않아요. "비빔국수"는 한 낱말이지만 네 조각이 됐어요. 한글은 대략 글자 한두 개가 한 조각이에요.',
        'A token is not the same as a word. The unfamiliar word "bibim-guksu" became four tokens, while "spicy" is one. In English a token is often a short word or part of one.',
      ),
      T(
        '이 질문은 아홉 조각이에요. 앞으로 시간과 비용은 모두 이 조각 수로 따져요.',
        'This question is nine tokens. From here on, both time and cost are counted in tokens.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '자주 쓰는 말은 한 조각, 드문 말은 여러 조각이 돼요.',
        'Common words tend to be one token. Rare words become several.',
      ),
    },
    forBuilders: T(
      '나누는 규칙(토크나이저)은 모델마다 달라서 같은 글도 토큰 수가 달라요. 요금과 한도는 글자 수가 아니라 토큰 수로 계산돼요.',
      'The splitting rules (the tokenizer) differ between models, so the same text can have different token counts. Pricing and limits are counted in tokens, not characters.',
    ),
    changes: [T(`+ 조각 ${QUESTION}개`, `+ ${QUESTION} tokens`), T(`~ 읽은 양 ${QUESTION}조각`, `~ Read: ${QUESTION} tokens`)],
    metrics: metrics({ read: QUESTION }),
    scene: { entities: { phone, ask: ask(ASK_SPICY), pieces: piecesEntity }, links: {}, flows: [] },
  },
  {
    short: T('조립', 'Assemble'),
    chapter: 'technique',
    title: T('모델이 받는 것은 질문만이 아니에요', 'The model gets more than the question'),
    body: [
      T(
        '챗봇은 질문만 보내지 않아요. 사장님이 미리 써 둔 가게 안내와 지금까지 나눈 대화를 질문 앞에 붙여요.',
        "The chatbot doesn't send the question alone. It puts the shop notes the owner wrote in advance, and the conversation so far, in front of it.",
      ),
      T(
        '모델이 한 번에 받는 이 글 전체를 <span class="term">컨텍스트 창(context window)</span>이라고 불러요.',
        'All the text the model receives at once is called the <span class="term">context window</span>.',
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
      T('+ 모델이 받는 글', '+ What the model receives'),
      T(`+ 가게 안내 ${fmt(SHOP_NOTES)} · 지난 대화 ${PAST_CHAT}`, `+ Shop notes ${fmt(SHOP_NOTES)} · past chat ${PAST_CHAT}`),
      T(`~ 읽은 양 ${fmt(READ)}조각`, `~ Read: ${fmt(READ)} tokens`),
    ],
    metrics: metrics({ read: READ }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        pieces: piecesEntity,
        window: windowStrip([seg.notes(), seg.past(), seg.question()]),
      },
      links: { join },
      flows: [],
    },
  },
  {
    short: T('읽기', 'Read'),
    chapter: 'technique',
    title: T('모델이 전부 읽어요', 'The model reads all of it'),
    body: [
      T(`이제 ${fmt(READ)}조각이 모델로 가요.`, `Now the ${fmt(READ)} tokens go to the model.`),
      T(
        '모델은 이 조각들을 한꺼번에 읽어요. 하나씩 차례로 읽지 않고 한 번에 계산해요.',
        'The model reads them all together. It does not go one by one; it processes them in one pass.',
      ),
      T(
        `그래도 읽는 데 시간이 걸려요. 손님 화면에 첫 글자가 뜨기까지 ${FIRST}초가 걸렸어요. 읽을 글이 길수록 이 시간이 늘어나요.`,
        `Reading still takes time. It was ${FIRST} seconds before the first word appeared on the guest's screen. The longer the input, the longer this takes.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '첫 글자가 뜨기까지의 시간이 "답이 늦게 시작한다"는 느낌을 만들어요.',
        'The wait for the first word is what makes an answer feel slow to start.',
      ),
    },
    forBuilders: T(
      '이 단계를 프리필(prefill)이라고 하고, 첫 글자까지의 시간을 TTFT(time to first token)라고 불러요. 입력이 길수록 TTFT가 늘어요.',
      'This phase is called prefill, and the time to the first word is TTFT (time to first token). Longer inputs mean a longer TTFT.',
    ),
    changes: [
      T('+ 모델', '+ Model'),
      T('+ 휴대폰 → 모델: 읽을 글', '+ Phone → model: input'),
      T(`~ 첫 글자까지 ${FIRST}초`, `~ Until first word: ${FIRST} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        window: windowStrip([seg.notes(), seg.past(), seg.question()]),
        model,
      },
      links: { up },
      flows: [promptFlow()],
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
      text: T(
        '모델이 하는 일은 "다음 조각 하나 고르기"를 되풀이하는 것이에요.',
        'All the model does is repeat one move: pick the next token.',
      ),
    },
    forBuilders: T(
      '후보의 확률 분포에서 하나를 뽑는 것을 샘플링이라고 해요. temperature 같은 설정이 뽑는 방식을 바꿔요.',
      'Choosing one token from the probability distribution is called sampling. Settings like temperature change how it chooses.',
    ),
    changes: [T('+ 다음 조각 후보 5개', '+ 5 next-token candidates'), T('+ "조금"이 뽑힘', '+ "A" is picked')],
    metrics: metrics({ read: READ, first: FIRST }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        window: windowStrip([seg.notes(), seg.past(), seg.question()]),
        model,
        next,
      },
      links: { up },
      flows: [promptFlow()],
    },
  },
  {
    short: T('흘려보내기', 'Stream'),
    chapter: 'solution',
    title: T('뽑은 조각을 다시 넣고 되풀이해요', 'Each picked token goes back in, and it repeats'),
    body: [
      T(
        '뽑힌 "조금"은 손님에게 바로 가요. 동시에 모델이 받은 글 끝에도 붙어요.',
        'The picked "A" goes straight to the guest. At the same time it is added to the end of what the model receives.',
      ),
      T(
        '모델은 늘어난 글을 보고 다음 조각을 또 하나 골라요. 답이 끝날 때까지 이것을 되풀이해요.',
        'The model looks at the longer text and picks one more token. It repeats this until the answer is done.',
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
      T('+ 모델 → 휴대폰: 답 조각', '+ Model → phone: answer tokens'),
      T('+ 모델 → 받는 글: 다시 넣기', '+ Model → input: fed back'),
      T(`~ 쓰는 속도 초당 ${SPEED}조각`, `~ Write speed: ${SPEED} tokens/s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        window: windowStrip([seg.notes(), seg.past(), seg.question(), seg.answer(2)]),
        model,
        next,
        answer: answer({ text: ANSWER_SPICY, name: T('챗봇 · 쓰는 중', 'Chatbot · writing'), typing: 2 }),
      },
      links: { up, down, append },
      flows: [promptFlow(), tokenFlow(), appendFlow],
    },
  },
  {
    short: T('끝', 'Stop'),
    chapter: 'solution',
    title: T('끝 표시가 나오면 멈춰요', 'It stops when the end mark comes up'),
    body: [
      T(
        '후보 중에는 "여기서 끝"을 뜻하는 특별한 조각도 있어요. 이 조각이 뽑히면 모델이 쓰기를 멈춰요.',
        'Among the candidates is a special token that means "the end". When it is picked, the model stops writing.',
      ),
      T(
        `이번 답은 ${ANSWER}조각이었어요. 1초에 ${SPEED}조각이니 쓰는 데 ${sec(writeTime(ANSWER))}초가 걸렸어요.`,
        `This answer was ${ANSWER} tokens. At ${SPEED} tokens a second, writing took ${sec(writeTime(ANSWER))} seconds.`,
      ),
      T(
        `읽기 ${FIRST}초와 쓰기 ${sec(writeTime(ANSWER))}초를 더해 전체 ${sec(FIRST + writeTime(ANSWER))}초예요. 시간은 이 두 곳에서 가요.`,
        `Reading ${FIRST} s plus writing ${sec(writeTime(ANSWER))} s makes ${sec(FIRST + writeTime(ANSWER))} s in total. The time goes to these two places.`,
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
      T(`~ 답 완성: ${ANSWER}조각`, `~ Answer complete: ${ANSWER} tokens`),
      T('- 다음 조각 후보', '- Next-token candidates'),
      T(`~ 전체 ${sec(FIRST + writeTime(ANSWER))}초`, `~ Total: ${sec(FIRST + writeTime(ANSWER))} s`),
    ],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: FIRST + writeTime(ANSWER) }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        window: windowStrip([seg.notes(), seg.past(), seg.question(), seg.answer(ANSWER)]),
        model,
        answer: answerFull,
      },
      links: { up, down },
      flows: [promptFlow(), tokenFlow()],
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
        `그런데 모델은 앞의 열아홉 번 대화를 전부 다시 받아요. 읽을 글이 ${fmt(LONG_READ)}조각으로 늘었어요.`,
        `But the model receives all nineteen earlier exchanges again. The input has grown to ${fmt(LONG_READ)} tokens.`,
      ),
      T(
        `읽을 것이 많으니 첫 글자까지 ${LONG_FIRST}초가 걸려요. 쓰는 속도는 그대로인데 답이 늦게 시작해요.`,
        `With that much to read, the first word takes ${LONG_FIRST} seconds. The writing speed hasn't changed, yet the answer starts late.`,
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
      T(`~ 지난 대화 ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)}조각`, `~ Past chat ${PAST_CHAT} → ${fmt(LONG_PAST_CHAT)} tokens`),
      T(`~ 읽은 양 ${fmt(LONG_READ)}조각`, `~ Read: ${fmt(LONG_READ)} tokens`),
      T(`~ 첫 글자까지 ${LONG_FIRST}초`, `~ Until first word: ${LONG_FIRST} s`),
    ],
    metrics: metrics({
      read: LONG_READ,
      first: LONG_FIRST,
      speed: SPEED,
      total: LONG_FIRST + writeTime(ANSWER),
      bad: ['read', 'first'],
    }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_KAL),
        window: windowStrip([seg.notes(), seg.past(LONG_PAST_CHAT), seg.question(), seg.answer(ANSWER)]),
        model,
        answer: answer({ text: ANSWER_KAL, name: T(`챗봇 · ${ANSWER}조각`, `Chatbot · ${ANSWER} tokens`) }),
      },
      links: { up, down },
      // 읽을 것이 많아 보내는 글이 느리게 간다
      flows: [promptFlow(0.45), tokenFlow()],
    },
  },
  {
    short: T('긴 답', 'Long answer'),
    chapter: 'problem',
    title: T('사례: "메뉴 전부 설명해 줘"', 'Case: "Tell me about the whole menu"'),
    body: [
      T(
        `이번에는 새 대화에서 손님이 "메뉴 전부 설명해 줘"라고 했어요. 읽을 글은 다시 ${fmt(READ)}조각이에요.`,
        `This time, in a new conversation, the guest says "Tell me about the whole menu". The input is back to ${fmt(READ)} tokens.`,
      ),
      T(
        `첫 글자는 ${FIRST}초 만에 떠요. 하지만 답이 ${LENGTHS[4].pieces}조각이라 쓰는 데만 ${sec(writeTime(LENGTHS[4].pieces))}초가 걸려요. 전체 ${sec(FIRST + writeTime(LENGTHS[4].pieces))}초예요.`,
        `The first word appears after ${FIRST} seconds. But the answer is ${LENGTHS[4].pieces} tokens, so writing alone takes ${sec(writeTime(LENGTHS[4].pieces))} seconds: ${sec(FIRST + writeTime(LENGTHS[4].pieces))} seconds in total.`,
      ),
      T(
        '그림 아래 막대로 답 길이를 바꿔 보세요. 전체 시간은 크게 바뀌지만 첫 글자까지는 그대로예요.',
        'Use the slider under the picture to change the answer length. The total time changes a lot, but the time to the first word stays the same.',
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
      T(`~ 새 대화: 읽은 양 ${fmt(READ)}조각`, `~ New conversation: read ${fmt(READ)} tokens`),
      T(`~ 답 ${LENGTHS[4].pieces}조각`, `~ Answer: ${LENGTHS[4].pieces} tokens`),
      T(`~ 전체 ${sec(FIRST + writeTime(LENGTHS[4].pieces))}초`, `~ Total: ${sec(FIRST + writeTime(LENGTHS[4].pieces))} s`),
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
        '질문 하나의 여행을 정리해요. 글은 조각으로 나뉘고, 가게 안내와 지난 대화가 붙어 모델로 가요.',
        "Let's sum up the journey. The text is split into tokens, the shop notes and past chat are attached, and it all goes to the model.",
      ),
      T(
        '시간은 두 곳에서 가요. 받은 글을 한꺼번에 읽는 시간, 그리고 답을 한 조각씩 쓰는 시간이에요.',
        'Time goes to two places: reading the whole input at once, and writing the answer one token at a time.',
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
    changes: [T('+ 시간이 간 곳 정산표', '+ Where-the-time-went panel')],
    metrics: metrics({ read: READ, first: FIRST, speed: SPEED, total: FIRST + writeTime(ANSWER) }),
    scene: {
      entities: {
        phone,
        ask: ask(ASK_SPICY),
        window: windowStrip([seg.notes(), seg.past(), seg.question(), seg.answer(ANSWER)]),
        model,
        answer: answerFull,
        bill,
      },
      links: { up, down },
      flows: [promptFlow(), tokenFlow(2.5)],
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
    { id: 'read', label: T('읽은 양', 'Read'), icon: 'file' },
    { id: 'first', label: T('첫 글자까지', 'Until first word'), icon: 'clock' },
    { id: 'speed', label: T('쓰는 속도', 'Write speed'), icon: 'model' },
    { id: 'total', label: T('전체', 'Total'), icon: 'clock' },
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
