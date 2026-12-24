// 30강: 어림 계산(개발자 과정, 운영 모듈의 첫째). 설계는 docs/lessons/30-napkin-math.md, 글은 docs/writing.md 7.20, 7.32절.
// 하루 5,000개면 한 달에 얼마인가 → 요청 하나의 토큰 → 읽기와 쓰기의 요금 → 읽기 360 + 쓰기 60 = 420달러 → 도구를 쓰는 질문은 두 번 불러 615달러 →
// 몰리는 1분에는 12개가 겹친다 → 하루 질문 수를 바꿔 본다 → 큰 쪽부터 줄인다.
// 숫자와 요금은 예시이고 lib/napkin.ts에서 계산한다. 무대에는 고객, 모델, 주문 조회가 한 줄로 서고, 카드 하나가 단계마다 바뀐다
import type { BarsEntity, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StripEntity, Text } from '../../engine/types'
import { fmt, model as shopModel, phone as shopPhone, s1, shopSeg, T, WINDOW_NAME } from '../lib'
import { ANSWER_TOKENS, big, CALL_TOKENS, CUTS, DAYS, FIRST_GUESS, LEVELS, type Month, monthOf, NOW, PRICE, QUESTIONS, READ_TOKENS, RUSH, RUSH_SHARE, rushOf, SECONDS } from '../lib/napkin'
import { WRITE_SPEED } from '../lib/shop'
import { TOOLS } from '../lib/tools'
import { burst, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'napkin-math', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const JOURNEY = lessonMeta('question-journey')!
const TOOL_USE = lessonMeta('tool-use')!
const ROOM = lessonMeta('room-to-think')!
const CACHE = lessonMeta('prompt-cache')!
const CHOOSING = lessonMeta('choosing-models')!
const LIMITS = lessonMeta('limits-retries-observability')!

// ── 수 ────────────────────────────────────────────────────

const usd = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const num = (n: number) => T(fmt(n), fmt(n))
/** 100만 토큰 묶음의 수 */
const millions = (tokens: number) => tokens / 1_000_000
const CALLS = NOW.perDay - QUESTIONS
const SAVED = { read: NOW.cost - CUTS.read.cost, answer: NOW.cost - CUTS.answer.cost }
const PRICE_RATIO = PRICE.write / PRICE.read
const COST_RATIO = FIRST_GUESS.readCost / FIRST_GUESS.writeCost

// ── 이름 ──────────────────────────────────────────────────

const READS = T('읽기', 'Reading')
const WRITES = T('쓰기', 'Writing')
const MONTHLY = T('한 달 비용', 'Monthly cost')
const LEVEL_LABEL = T('하루 질문 수', 'Questions a day')

// ── 지표 ──────────────────────────────────────────────────

/** 하루 요청, 한 달 토큰, 월 비용, 최대 동시. 비용이 크다고 틀린 것은 아니므로 나쁨 톤은 쓰지 않는다 */
const chips = (o: { perDay?: number; tokens?: number; cost?: number; atOnce?: number } = {}): Metrics => ({
  perDay: o.perDay === undefined ? null : { value: num(o.perDay) },
  tokens: o.tokens === undefined ? null : { value: big(o.tokens, 'short') },
  cost: o.cost === undefined ? null : { value: usd(o.cost) },
  atOnce: o.atOnce === undefined ? null : { value: num(o.atOnce) },
})
const monthChips = (m: Month) => ({ perDay: m.perDay, tokens: m.readTokens + m.writeTokens, cost: m.cost })

// ── 요소 ──────────────────────────────────────────────────
// 고객 → 모델 ⇄ 주문 조회가 화면의 가로줄(바닥 +x −y)에 한 줄로 선다. 주문 조회는 본문에 처음 나오는 6단계부터 선다.
// 좁은 배치에서는 모델 옆에 하나만 둔다. 2단계는 띠, 6단계는 주문 조회, 나머지는 고객이다

const BESIDE_TALL: [number, number] = [-70, 70]
export const POS: Record<'phone' | 'model' | 'tool' | 'window' | 'legend' | 'card', Placement> = {
  phone: { wide: [-190, 240], tall: BESIDE_TALL },
  model: { wide: [-60, 110], tall: [60, -60] },
  tool: { wide: [70, -20], tall: BESIDE_TALL },
  window: { wide: [-190, -60], tall: [-150, 60] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
type Beside = 'phone' | 'window' | 'tool'
const phone = (questions: number): DeviceEntity => ({
  ...shopPhone,
  at: POS.phone,
  badges: [{ text: T(`하루 질문 ×${fmt(questions)}`, `×${fmt(questions)} a day`), mono: true, place: 'under' }],
})
const model: CardEntity = { ...shopModel, at: POS.model }
const tool: CardEntity = { kind: 'card', icon: 'tool', label: T(TOOLS.order.name.ko, TOOLS.order.name.en), role: 'tool', at: POS.tool }
/** beside: 좁은 배치에서 모델 옆에 설 요소. withTool: 주문 조회가 선다(6단계부터) */
const stage = ({ beside = 'phone', withTool = false, questions = QUESTIONS, cards }: { beside?: Beside; withTool?: boolean; questions?: number; cards: Record<string, Entity> }): Record<string, Entity> => ({
  phone: beside === 'phone' ? phone(questions) : { ...phone(questions), only: 'wide' },
  model,
  ...(withTool ? { tool: beside === 'tool' ? tool : { ...tool, only: 'wide' as const } } : {}),
  ...cards,
})

/** 2단계: 첫 레슨의 첫 질문에서 모델이 받는 글 */
const strip: StripEntity = {
  kind: 'strip',
  title: T(`${WINDOW_NAME.ko} · ${fmt(READ_TOKENS)}토큰`, `${WINDOW_NAME.en} · ${fmt(READ_TOKENS)} tokens`),
  segments: [shopSeg.notes(), shopSeg.past(), shopSeg.question()],
  width: { wide: 230, tall: 180 },
  at: POS.window,
  legendAt: POS.legend,
}

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })

/** 1단계: 아직 계산하지 않은 운영자의 메모 */
const napkin: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('운영자의 메모', "The owner's napkin"),
  text: T(`질문: 하루 ${fmt(QUESTIONS)}개\n한 달 비용: ?`, `Questions: ${fmt(QUESTIONS)} a day\nMonthly cost: ?`),
  maxWidth: { wide: 260, tall: 330 },
  at: POS.card,
}
const requestCard = card({
  title: T('요청 하나의 토큰', 'Tokens in one request'),
  lines: [word(READS, num(READ_TOKENS)), word(WRITES, num(ANSWER_TOKENS))],
})
const priceCard = card({
  title: T('100만 토큰당 요금(예시)', 'Per million tokens (example)'),
  lines: [word(READS, usd(PRICE.read)), word(WRITES, usd(PRICE.write))],
})
const readCard = card({
  title: T('한 달 동안 읽는 비용', 'A month of reading'),
  lines: [
    word(T('한 달 요청', 'Requests'), num(FIRST_GUESS.requests)),
    op('×', T('읽는 토큰', 'Tokens read'), num(READ_TOKENS)),
    op('=', T('한 달 토큰', 'Tokens a month'), big(FIRST_GUESS.readTokens, 'short')),
    word(T('비용', 'Cost'), usd(FIRST_GUESS.readCost), true),
  ],
})
const sumCard = card({
  title: MONTHLY,
  lines: [word(READS, usd(FIRST_GUESS.readCost)), op('+', WRITES, usd(FIRST_GUESS.writeCost)), op('=', T('합', 'Total'), usd(FIRST_GUESS.cost), true)],
})
const callsCard = card({
  title: T('하루 요청', 'Requests a day'),
  lines: [
    word(T('질문마다 한 번', 'One per question'), num(QUESTIONS)),
    op('+', T('도구를 쓰면 한 번 더', 'Extra with a tool'), num(CALLS)),
    op('=', T('요청', 'Requests'), num(NOW.perDay), true),
  ],
})
const rushCard = card({
  title: T('할인이 시작된 1분', 'First minute of the sale'),
  lines: [
    word(T('1초에 오는 요청', 'Requests a second'), num(RUSH.perSecond)),
    op('×', T('하나에 걸리는 시간', 'Time for each'), T(`${s1(SECONDS)}초`, `${s1(SECONDS)} s`)),
    op('=', T('겹치는 요청', 'Overlapping requests'), num(RUSH.atOnce), true),
  ],
})
const levelCard = (questions: number): PanelEntity => {
  const m = monthOf({ questions })
  return card({
    title: T(`질문이 하루 ${fmt(questions)}개면`, `At ${fmt(questions)} questions a day`),
    lines: [word(READS, usd(m.readCost)), op('+', WRITES, usd(m.writeCost)), op('=', MONTHLY, usd(m.cost), true)],
  })
}
/** 9단계: 한쪽을 반으로 줄였을 때. 막대의 길이는 비용의 비율 */
const cutBars: BarsEntity = {
  kind: 'bars',
  title: MONTHLY,
  items: [
    { label: T('지금', 'Now'), p: 1, text: usd(CUTS.now.cost) },
    { label: T('읽는 글을 반으로', 'Halve the reading'), p: CUTS.read.cost / CUTS.now.cost, text: usd(CUTS.read.cost) },
    { label: T('답을 반으로', 'Halve the answers'), p: CUTS.answer.cost / CUTS.now.cost, text: usd(CUTS.answer.cost) },
  ],
  at: POS.card,
}
const recapCard = card({
  title: T('어림 계산', 'Napkin math'),
  lines: [
    word(T('비용', 'Cost'), T('요청 × 토큰 × 요금', 'total tokens × price')),
    word(T('요청', 'Requests'), T('도구를 쓰면 한 번 더', '+1 with a tool')),
    word(T('몰리는 때', 'Busiest time'), T('1초 요청 × 시간', 'rate × time')),
    word(T('줄일 때', 'Cutting cost'), T('큰 쪽부터', 'biggest first'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────

/** 왼쪽 요소에서 지붕을 건너 오른쪽 요소로 간다 */
const ARCH = { fromAnchor: { roof: 0.7, across: 0.4 }, toAnchor: { roof: 0.5, across: 0.4 }, over: { wide: 50, tall: 40 } } as const
const askLink: Link = { from: 'phone', to: 'model', ...ARCH, label: T('요청', 'requests') }
/** 1단계: "요청"은 2단계에서 푸는 말이라 아직 질문이라고 부른다 */
const questionLink: Link = { ...askLink, label: T('질문', 'questions') }
const answerLink: Link = { from: 'model', to: 'phone', fromAnchor: { side: 'bottom', at: 0.5 }, toAnchor: { side: 'right', at: 0.5 }, label: T('답', 'answers') }
const readLink: Link = { from: 'window', to: 'model', fromAnchor: { wide: { roof: 0.3 }, tall: { roof: 0.5 } }, toAnchor: { wide: { roof: 0.2 }, tall: { roof: 0.3 } }, over: { wide: 10, tall: 14 }, label: T('읽기', 'read') }
// 주문 조회는 넓은 배치에서 모델의 오른쪽, 좁은 배치에서 왼쪽이라 지붕을 건너는 선이 서로 바뀐다
const callLink: Link = {
  from: 'model',
  to: 'tool',
  fromAnchor: { wide: { roof: 0.5, across: 0.75 }, tall: { side: 'bottom', at: 0.5 } },
  toAnchor: { wide: { roof: 0.5, across: 0.5 }, tall: { side: 'right', at: 0.5 } },
  over: { wide: 50, tall: false },
  label: T('도구 호출', 'tool call'),
}
const resultLink: Link = {
  from: 'tool',
  to: 'model',
  fromAnchor: { wide: { side: 'bottom', at: 0.5 }, tall: { roof: 0.7, across: 0.4 } },
  toAnchor: { wide: { side: 'right', at: 0.5 }, tall: { roof: 0.5, across: 0.4 } },
  over: { wide: false, tall: 40 },
  label: T('결과', 'result'),
}

type Run = Pick<Scene, 'links' | 'flows'>
const NO_RUN: Run = { links: {}, flows: [] }
/** 요청과 답이 이어서 흐른다. rate는 몰리는 정도를 눈으로 비교하려고 둔 값이고 실제 속도가 아니다 */
const traffic = ({ id, rate, ask = askLink }: { id: string; rate: number; ask?: Link }): Run => ({
  links: { ask, answer: answerLink },
  flows: [
    { id: `ask-${id}`, route: ['ask'], kind: 'prompt', mode: 'stream', rate },
    { id: `answer-${id}`, route: ['answer'], kind: 'token', mode: 'stream', rate, delay: 1 },
  ],
})
/** 6단계: 도구를 쓰는 질문 하나. 요청 → 도구 호출 → 결과(두 번째 요청) → 답 */
const twoCalls: Run = (() => {
  const flows: Flow[] = [
    burst({ id: 'one-ask', route: 'ask', kind: 'prompt', count: 4, gap: 12 }),
    burst({ id: 'one-call', route: 'call', kind: 'call', count: 4, gap: 12, after: 'one-ask' }),
    burst({ id: 'one-result', route: 'result', kind: 'result', count: 4, gap: 12, after: 'one-call' }),
    burst({ id: 'one-answer', route: 'answer', kind: 'token', count: 8, gap: 12, after: 'one-result' }),
  ]
  return { links: { ask: askLink, call: callLink, result: resultLink, answer: answerLink }, flows }
})()

// ── 8단계 직접 해 보기 ───────────────────────────────────────

const LEVEL_START = LEVELS.length - 1
const LEVEL_RATE = [1, 2, 4, 8]
export const levelView = (value: ControlValue) => {
  const i = typeof value === 'number' && LEVELS[value] !== undefined ? value : LEVEL_START
  const questions = LEVELS[i]
  const m = monthOf({ questions })
  const { atOnce } = rushOf({ questions })
  const scene: Scene = { entities: stage({ withTool: true, questions, cards: { level: levelCard(questions) } }), ...traffic({ id: `level-${i}`, rate: LEVEL_RATE[i] }) }
  const announce = T(
    `${LEVEL_LABEL.ko} ${fmt(questions)}개. 하루 요청 ${fmt(m.perDay)}개, 한 달 비용 ${fmt(m.cost)}달러, 최대 동시 요청 ${atOnce}개.`,
    `${fmt(questions)} questions a day. ${fmt(m.perDay)} requests a day, $${fmt(m.cost)} a month, ${atOnce} requests at once at the peak.`,
  )
  return { scene, metrics: chips({ ...monthChips(m), atOnce }), announce }
}
const TOP = monthOf({ questions: LEVELS[LEVEL_START] })
const TOP_RUSH = rushOf({ questions: LEVELS[LEVEL_START] })
const TIMES_MORE = LEVELS[LEVEL_START] / QUESTIONS

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('한 달 비용', 'A month'),
    chapter: 'problem',
    title: T(`질문이 하루 ${fmt(QUESTIONS)}개면 한 달에 얼마가 들지 몰라요`, `The owner can't tell what ${fmt(QUESTIONS)} questions a day will cost`),
    body: [
      T(
        `쇼핑몰 운영자가 몇 명에게만 열어 둔 챗봇을 모든 고객에게 열려고 해요. 질문은 하루 ${fmt(QUESTIONS)}개쯤 올 것 같은데, 한 달에 얼마가 들지 짐작이 가지 않아요.`,
        `A shop owner wants to open a chatbot to every customer. So far only a few people have used it. The owner expects about ${fmt(QUESTIONS)} questions a day but has no idea what a month will cost.`,
      ),
      T(
        '정확한 비용은 열어 봐야 알 수 있어요. 하지만 100달러쯤인지 10,000달러쯤인지는 곱셈 몇 번이면 미리 알 수 있어요. 이렇게 정확한 값 대신 대략의 크기를 빠르게 구하는 계산을 <span class="term">어림 계산</span>이라고 해요.',
        'You only learn the exact cost once it\'s open. But a few multiplications will tell you ahead of time whether it\'s closer to $100 or $10,000. The math is short enough to fit on a napkin, so it\'s called <span class="term">napkin math</span>.',
      ),
      T('숫자와 요금은 모두 설명을 위한 예시예요.', 'All the numbers and prices are examples.'),
    ],
    changes: [
      T(`+ 고객(배지: 하루 질문 ×${fmt(QUESTIONS)}) · 모델`, `+ Customer (badge: ×${fmt(QUESTIONS)} a day) and model`),
      T('+ 고객 → 모델: 질문, 모델 → 고객: 답', '+ Customer → model: questions, model → customer: answers'),
      T('+ 문서 카드: 운영자의 메모', "+ Document card: the owner's napkin"),
    ],
    metrics: chips(),
    scene: { entities: stage({ cards: { napkin } }), ...traffic({ id: 'open', rate: 2, ask: questionLink }) },
  },
  {
    short: T('요청 하나', 'One request'),
    chapter: 'setup',
    title: T('요청 하나부터 시작해요', 'Start with a single request'),
    body: [
      T(
        '챗봇 앱이 모델에게 글을 보내고 모델이 쓴 글을 한 번 받는 일을 <span class="term">요청</span>(request)이라고 해요. 한 달 비용은 모르지만 요청 하나가 읽고 쓰는 양은 셀 수 있어요. 이 양은 토큰(모델이 글을 읽고 쓰는 단위)으로 세요.',
        'Each time the chatbot app sends text to the model and gets back what the model writes, that\'s a <span class="term">request</span>. You don\'t know what a month costs, but you can count what one request uses. The unit is the token, the small piece of text a model reads and writes in.',
      ),
      T(
        `"${JOURNEY.title.ko}" 레슨의 첫 질문을 다시 봐요. 모델은 쇼핑몰 안내와 지난 대화, 질문을 합쳐 ${fmt(READ_TOKENS)}토큰을 읽고 답 ${ANSWER_TOKENS}토큰을 썼어요. 실제로는 요청마다 조금씩 다르지만, 우선 질문 하나에 요청이 한 번이고 모든 요청의 크기가 이와 같다고 가정할게요.`,
        `Go back to the first question in "${JOURNEY.title.en}." The model read ${fmt(READ_TOKENS)} tokens (the shop notes, the past chat and the question) and wrote a ${ANSWER_TOKENS}-token answer. Real requests vary, but for now say each question takes one request and every request is this size.`,
      ),
    ],
    forBuilders: T(
      '이미 운영 중인 서비스라면 짐작하지 말고 로그에서 확인해요. API 응답에는 읽은 토큰 수와 쓴 토큰 수가 함께 와요. 평균을 낼 때는 아주 긴 대화도 넣어요. 긴 대화는 수가 적어도 토큰을 많이 써서, 빼면 비용을 실제보다 적게 어림하게 돼요.',
      "If the service is already running, measure instead of guessing. API responses report how many tokens were read and written. Keep the very long chats in the average. There are few of them, but they use a lot of tokens, and leaving them out makes the estimate too low.",
    ),
    changes: [
      T('- 질문 · 답 선 · 문서 카드', '- The questions and answers lines, and the document card'),
      T('+ 띠: 모델이 받는 글(좁은 화면에서는 고객 자리에)', '+ Strip: model input (on narrow screens, in the customer\'s place)'),
      T('+ 띠 → 모델: 읽기', '+ Strip → model: read'),
      T(`+ 표: 읽기 ${fmt(READ_TOKENS)}, 쓰기 ${ANSWER_TOKENS}`, `+ Table: reading ${fmt(READ_TOKENS)}, writing ${ANSWER_TOKENS}`),
      T(`~ 지표 칩: 하루 요청 ${fmt(QUESTIONS)}`, `~ Metric chips: ${fmt(QUESTIONS)} requests a day`),
    ],
    metrics: chips({ perDay: FIRST_GUESS.perDay }),
    scene: {
      entities: stage({ beside: 'window', cards: { window: strip, request: requestCard } }),
      links: { read: readLink },
      flows: [burst({ id: 'read-one', route: 'read', kind: 'prompt', count: 12, gap: 6 })],
    },
  },
  {
    short: T('요금 둘', 'Two prices'),
    chapter: 'setup',
    title: T('읽기와 쓰기는 요금이 달라요', 'Reading and writing have different prices'),
    body: [
      T(
        `모델을 돌리는 회사는 토큰 수로 요금을 매겨요. 여기서는 100만 토큰을 읽는 데 ${PRICE.read}달러, 쓰는 데 ${PRICE.write}달러라고 할게요.`,
        `The company that runs the model charges by the token. Here, say a million tokens cost $${PRICE.read} to read and $${PRICE.write} to write.`,
      ),
      T(
        `토큰 수가 같아도 쓰기가 읽기의 ${PRICE_RATIO}배예요. 둘을 합친 다음에 곱하면 틀린 값이 나오니까, 읽기와 쓰기를 따로 계산해요.`,
        `For the same number of tokens, writing costs ${PRICE_RATIO} times as much as reading. Adding the two together before multiplying gives the wrong answer, so count them separately.`,
      ),
    ],
    forBuilders: T(
      `요금표에서는 읽는 쪽을 입력(input) 토큰, 쓰는 쪽을 출력(output) 토큰이라고 불러요. 고객에게 보이지 않는 풀이("${ROOM.title.ko}" 레슨)도 모델이 쓴 토큰이라 보통 출력 요금이 붙어요.`,
      `Price lists call them input tokens and output tokens. Reasoning the customer never sees ("${ROOM.title.en}") is still text the model wrote, so it's usually billed as output.`,
    ),
    changes: [
      T('- 띠 · 읽기 선 · 표: 요청 하나', '- The strip, the read line and the one-request table'),
      T('~ 좁은 화면: 띠 자리에 고객', "~ Narrow screens: the customer in the strip's place"),
      T(`+ 표: 100만 토큰당 요금, 읽기 ${PRICE.read}달러 · 쓰기 ${PRICE.write}달러`, `+ Table: price per million tokens, reading $${PRICE.read}, writing $${PRICE.write}`),
    ],
    metrics: chips({ perDay: FIRST_GUESS.perDay }),
    scene: { entities: stage({ cards: { price: priceCard } }), ...NO_RUN },
  },
  {
    short: T('읽는 비용', 'Reading cost'),
    chapter: 'technique',
    title: T(`한 달 동안 읽는 비용은 ${FIRST_GUESS.readCost}달러예요`, `A month of reading costs $${FIRST_GUESS.readCost}`),
    body: [
      T(
        `먼저 한 달 요청 수를 구해요. 질문마다 요청이 하나라면 하루 ${fmt(QUESTIONS)}개씩 ${DAYS}일, 모두 ${fmt(FIRST_GUESS.requests)}개예요. 요청마다 ${fmt(READ_TOKENS)}토큰을 읽으니 한 달에 ${big(FIRST_GUESS.readTokens).ko} 토큰을 읽어요.`,
        `First, the number of requests in a month. At one request per question, ${fmt(QUESTIONS)} a day for ${DAYS} days makes ${fmt(FIRST_GUESS.requests)}. Each one reads ${fmt(READ_TOKENS)} tokens, so the model reads ${big(FIRST_GUESS.readTokens).en} tokens a month.`,
      ),
      T(
        `여기에 요금을 곱해요. ${big(FIRST_GUESS.readTokens).ko}은 100만이 ${millions(FIRST_GUESS.readTokens)}번 들어가는 수이고, 100만마다 ${PRICE.read}달러니까 ${FIRST_GUESS.readCost}달러예요.`,
        `Then multiply by the price. At $${PRICE.read} per million, ${big(FIRST_GUESS.readTokens).en} tokens cost $${FIRST_GUESS.readCost}.`,
      ),
    ],
    changes: [
      T('- 표: 요금', '- Table: price'),
      T('+ 고객 → 모델: 요청, 모델 → 고객: 답', '+ Customer → model: requests, model → customer: answers'),
      T(`+ 표: 한 달 요청 × 읽는 토큰 = 한 달 토큰, 비용 ${FIRST_GUESS.readCost}달러`, `+ Table: requests × tokens read = tokens a month, cost $${FIRST_GUESS.readCost}`),
      T(`~ 지표 칩: 한 달 토큰 ${big(FIRST_GUESS.readTokens).ko}`, `~ Metric chips: ${big(FIRST_GUESS.readTokens).en} tokens a month`),
    ],
    metrics: chips({ perDay: FIRST_GUESS.perDay, tokens: FIRST_GUESS.readTokens }),
    scene: { entities: stage({ cards: { reading: readCard } }), ...traffic({ id: 'month', rate: 2 }) },
  },
  {
    short: T('쓰는 비용', 'Writing cost'),
    chapter: 'insight',
    title: T('요금은 쓰기가 비싼데 비용은 읽기가 더 커요', 'Writing is pricier, but reading costs more in total'),
    body: [
      T(
        `쓰기도 같은 방법으로 계산해요. 요청 ${fmt(FIRST_GUESS.requests)}개가 ${ANSWER_TOKENS}토큰씩 쓰면 ${big(FIRST_GUESS.writeTokens).ko} 토큰이고, 100만마다 ${PRICE.write}달러니까 ${FIRST_GUESS.writeCost}달러예요. 읽기와 더하면 한 달에 ${FIRST_GUESS.cost}달러예요.`,
        `Count writing the same way. At ${ANSWER_TOKENS} tokens each, ${fmt(FIRST_GUESS.requests)} requests write ${big(FIRST_GUESS.writeTokens).en} tokens. At $${PRICE.write} per million, that's $${FIRST_GUESS.writeCost}. Add reading and the month comes to $${FIRST_GUESS.cost}.`,
      ),
      T(
        `토큰 하나의 요금은 쓰기가 ${PRICE_RATIO}배인데, 한 달 비용은 읽기가 ${COST_RATIO}배예요. 이 챗봇은 ${ANSWER_TOKENS}토큰을 쓰려고 ${fmt(READ_TOKENS)}토큰을 읽기 때문이에요. 어느 쪽이 큰지는 요금표만 봐서는 알 수 없고, 토큰 수를 곱해 봐야 보여요.`,
        `Per token, writing costs ${PRICE_RATIO} times as much. Over the month, reading costs ${COST_RATIO} times as much, because this chatbot reads ${fmt(READ_TOKENS)} tokens to write ${ANSWER_TOKENS}. The price list alone won't show you which side is bigger. You have to multiply by the tokens.`,
      ),
    ],
    forBuilders: T(
      `이 요금에서는 읽는 토큰이 쓰는 토큰의 ${PRICE_RATIO}배를 넘으면 읽기에 돈이 더 들어요. 짧은 부탁을 받아 긴 글을 써 주는 서비스라면 쓰기 비용이 더 클 수 있어요. 내 서비스가 읽는 토큰 수와 쓰는 토큰 수부터 확인해 봐요.`,
      `At these prices, reading costs more once you read over ${PRICE_RATIO} times as many tokens as you write. A service that turns short requests into long documents can go the other way. Measure both counts for your own service first.`,
    ),
    changes: [
      T('- 요청 · 답 선 · 표: 읽는 비용', '- The requests and answers lines, and the reading table'),
      T(`+ 표: 읽기 ${FIRST_GUESS.readCost}달러 + 쓰기 ${FIRST_GUESS.writeCost}달러 = ${FIRST_GUESS.cost}달러`, `+ Table: reading $${FIRST_GUESS.readCost} + writing $${FIRST_GUESS.writeCost} = $${FIRST_GUESS.cost}`),
      T(`~ 지표 칩: 한 달 토큰 ${big(FIRST_GUESS.readTokens + FIRST_GUESS.writeTokens).ko}, 월 비용 ${FIRST_GUESS.cost}달러`, `~ Metric chips: ${big(FIRST_GUESS.readTokens + FIRST_GUESS.writeTokens).en} tokens, $${FIRST_GUESS.cost} a month`),
    ],
    metrics: chips(monthChips(FIRST_GUESS)),
    scene: { entities: stage({ cards: { sum: sumCard } }), ...NO_RUN },
  },
  {
    short: T('두 번 부르기', 'Two calls'),
    chapter: 'insight',
    title: T('질문 하나에 모델을 두 번 부르기도 해요', 'One question can take two calls to the model'),
    body: [
      T(
        `그런데 빠뜨린 요청이 있어요. 주문이나 재고를 묻는 질문에는 챗봇이 주문 조회 같은 도구를 써요. 이때 모델은 바로 답하지 않고, 어느 도구를 쓸지 적은 <span class="term">도구 호출</span>(tool call)을 먼저 보내요. 앱이 그 내용대로 주문을 찾아 결과를 모델에게 보내면, 모델이 그 결과까지 읽고 답해요. 그래서 질문 하나에 모델을 두 번 불러요. 그림에서 결과가 모델로 돌아가는 선이 두 번째 요청이에요. 자세한 과정은 "${TOOL_USE.title.ko}" 레슨에서 다뤄요.`,
        `But some requests are missing from the count. When a customer asks about an order or stock, the chatbot uses a tool such as ${TOOLS.order.name.en}. Instead of an answer, the model first writes a <span class="term">tool call</span>, a short text that says which tool to run. The app runs it and sends the result to the model, and the model reads that too before it answers. That's two calls to the model (see "${TOOL_USE.title.en}"). In the picture, the result line going back to the model is the second request.`,
      ),
      T(
        `질문의 절반이 이렇다면 하루 요청은 ${fmt(NOW.perDay)}개로 늘어요. 같은 방법으로 다시 곱하면 한 달 비용은 ${FIRST_GUESS.cost}달러에서 ${NOW.cost}달러로 올라요. 그래서 질문 수가 아니라 모델을 부르는 횟수로 세요.`,
        `If half the questions work this way, the total rises to ${fmt(NOW.perDay)} requests a day. Multiply again and the month goes from $${FIRST_GUESS.cost} to $${NOW.cost}. So count calls to the model, not questions.`,
      ),
    ],
    forBuilders: T(
      `도구를 여러 번 쓰는 에이전트는 질문 하나에 모델을 열 번 넘게 부르기도 해요. 부를 때마다 앞의 결과까지 다시 읽어서 요청이 점점 길어지니, 질문 하나가 끝날 때까지 읽고 쓴 토큰을 모두 더해요. 여기서는 계산을 간단히 하려고 요청마다 읽는 도구 설명과 두 번째 요청에서 더 읽는 도구 결과를 뺐고, 도구 호출은 ${CALL_TOKENS}토큰으로 계산했어요.`,
      `An agent that uses tools repeatedly may call the model more than ten times for one question. Each call rereads the earlier results, so requests keep getting longer. Add up every token read and written until the question is done. To keep the math short, this example leaves out the tool descriptions read with every request and the tool result the second request also reads, and counts a tool call as ${CALL_TOKENS} tokens.`,
    ),
    changes: [
      T('- 표: 한 달 비용', '- Table: monthly cost'),
      T('+ 주문 조회(좁은 화면에서는 고객 자리에)', "+ Order lookup (on narrow screens, in the customer's place)"),
      T('+ 모델 → 주문 조회: 도구 호출, 주문 조회 → 모델: 결과', '+ Model → order lookup: tool call, order lookup → model: result'),
      T('+ 요청 · 답 선(넓은 화면에서만)', '+ The requests and answers lines (wide screens only)'),
      T(`+ 표: ${fmt(QUESTIONS)} + ${fmt(CALLS)} = ${fmt(NOW.perDay)}`, `+ Table: ${fmt(QUESTIONS)} + ${fmt(CALLS)} = ${fmt(NOW.perDay)}`),
      T(
        `~ 지표 칩: 하루 요청 ${fmt(NOW.perDay)}, 한 달 토큰 ${big(NOW.readTokens + NOW.writeTokens).ko}, 월 비용 ${NOW.cost}달러`,
        `~ Metric chips: ${fmt(NOW.perDay)} requests a day, ${big(NOW.readTokens + NOW.writeTokens).en} tokens, $${NOW.cost} a month`,
      ),
    ],
    metrics: chips(monthChips(NOW)),
    scene: { entities: stage({ beside: 'tool', withTool: true, cards: { calls: callsCard } }), ...twoCalls },
  },
  {
    short: T('몰리는 때', 'Busiest time'),
    chapter: 'insight',
    title: T(`몰리는 1분에는 요청 ${RUSH.atOnce}개쯤이 겹쳐요`, `In the busiest minute, about ${RUSH.atOnce} requests overlap`),
    body: [
      T(
        `비용 말고도 어림할 것이 하나 더 있어요. 모델이 동시에 처리해야 하는 요청 수예요. 하루 ${fmt(NOW.perDay)}개가 고르게 온다면 1초에 0.1개도 안 되지만, 고객은 고르게 오지 않아요. 그림의 점은 요청이 몰리는 모습만 보여 주고, 점의 수는 실제 요청 수와 달라요.`,
        `There's one more thing to estimate besides cost: how many requests the model has to handle at the same time. Spread evenly, ${fmt(NOW.perDay)} a day is less than 0.1 a second. But customers don't arrive evenly. (The dots in the picture only suggest the crowding. They aren't drawn to scale.)`,
      ),
      T(
        `할인이 시작된 1분에 하루 질문의 ${RUSH_SHARE * 100}%인 ${RUSH.questions}개가 몰린다고 해 봐요. 그 절반은 모델을 두 번 부르니 요청이 ${RUSH.perMinute}개, 1초에 ${RUSH.perSecond}개예요. "${JOURNEY.title.ko}" 레슨의 요청처럼 하나에 ${s1(SECONDS)}초가 걸린다면, 앞의 답이 끝나기 전에 다음 요청이 와서 ${RUSH.atOnce}개쯤이 겹쳐요. 비용은 한 달 치를 더해서 보고, 서비스가 버틸 수 있는지는 요청이 몰리는 때를 기준으로 봐요.`,
        `Say ${RUSH_SHARE * 100}% of the day's questions, or ${RUSH.questions}, arrive in the first minute of a sale. Half of them take two calls, so that's ${RUSH.perMinute} requests, or ${RUSH.perSecond} a second. If each takes ${s1(SECONDS)} seconds, like the one in "${JOURNEY.title.en}," new requests arrive before earlier answers finish, and about ${RUSH.atOnce} overlap. Judge cost by the whole month, and capacity by the busiest minute.`,
      ),
    ],
    forBuilders: T(
      `1초에 오는 요청 수에 요청 하나가 걸리는 시간을 곱하면 평균적으로 겹치는 요청 수가 나와요. 이것을 리틀의 법칙이라고 해요. 지표 칩의 ${RUSH.atOnce}개도 이 1분 동안의 평균이라 순간적으로는 더 많이 겹칠 수 있어요. 그러니 느린 요청의 시간(p95, 100개 중 95개가 그 안에 끝나는 시간)으로도 곱해 봐요. 모델을 돌리는 회사는 보통 1분당 요청 수와 토큰 수에 한도를 둬요. 이 1분에는 요청 ${RUSH.perMinute}개가 ${big(RUSH.perMinute * READ_TOKENS).ko} 토큰을 읽어요. 한도는 "${LIMITS.title.ko}" 레슨에서 다뤄요.`,
      `Arrivals per second times the time each one takes gives the average number overlapping. That's Little's law. The ${RUSH.atOnce} in the metric chip is that minute's average, and the count can go higher for a moment, so multiply by a slow request's time too (p95, the time 95 of 100 requests finish within). Model companies usually set limits on requests and tokens per minute. In this minute, ${RUSH.perMinute} requests read ${fmt(RUSH.perMinute * READ_TOKENS)} tokens ("${LIMITS.title.en}").`,
    ),
    changes: [
      T('- 도구 호출 · 결과 선 · 표: 하루 요청', '- The tool call and result lines, and the requests table'),
      T('~ 좁은 화면: 주문 조회 자리에 고객, 요청 · 답 선', "~ Narrow screens: the customer in the order lookup's place, with the requests and answers lines"),
      T('~ 고객 → 모델: 요청이 촘촘히 몰림', '~ Customer → model: requests crowd in'),
      T(`+ 표: ${RUSH.perSecond} × ${s1(SECONDS)}초 = ${RUSH.atOnce}`, `+ Table: ${RUSH.perSecond} × ${s1(SECONDS)} s = ${RUSH.atOnce}`),
      T(`~ 지표 칩: 최대 동시 ${RUSH.atOnce}`, `~ Metric chips: ${RUSH.atOnce} at once`),
    ],
    metrics: chips({ ...monthChips(NOW), atOnce: RUSH.atOnce }),
    scene: { entities: stage({ withTool: true, cards: { rush: rushCard } }), ...traffic({ id: 'rush', rate: 8 }) },
  },
  {
    short: T('늘어날 때', 'Growth'),
    chapter: 'tradeoff',
    title: T(`질문이 ${TIMES_MORE}배면 비용도 ${TIMES_MORE}배예요`, `${TIMES_MORE} times the questions, ${TIMES_MORE} times the cost`),
    body: [
      T(
        `질문이 하루 ${fmt(LEVELS[LEVEL_START])}개로 늘면 한 달 비용은 ${fmt(TOP.cost)}달러이고, 몰리는 1분에는 요청 ${TOP_RUSH.atOnce}개쯤이 겹쳐요. 그림 아래 직접 해 보기에서 "${LEVEL_LABEL.ko}"를 바꾸면 같은 계산을 다른 숫자로 해 볼 수 있어요.`,
        `If questions grow to ${fmt(LEVELS[LEVEL_START])} a day, the month costs $${fmt(TOP.cost)} and about ${TOP_RUSH.atOnce} requests overlap in the busiest minute. In Try it, under the picture, change "${LEVEL_LABEL.en}" to run the same math again.`,
      ),
      T(
        `실제 비용이 ${NOW.cost}달러가 아니라 650달러라고 해도 운영자가 할 일은 같아요. 하지만 ${fmt(TOP.cost)}달러라면 챗봇을 열기 전에 비용부터 줄여야 할 수도 있어요. 어림 계산은 이렇게 할 일이 달라지는지 판단할 수 있을 만큼만 정확하면 돼요.`,
        `If $${NOW.cost} turns out to be $650, the owner's plan stays the same. At $${fmt(TOP.cost)}, the owner might have to cut the cost before opening the chatbot at all. Napkin math only has to be accurate enough to show whether the plan changes.`,
      ),
    ],
    forBuilders: T(
      '가장 자신 없는 숫자 하나를 두 배로도, 절반으로도 바꿔 봐요. 그때 할 일이 달라진다면 그 숫자부터 실제로 측정해요. 서비스를 연 뒤에는 실제 사용량과 비교해 숫자를 고치고, 하루 비용이 정해 둔 기준을 넘으면 알림이 오게 해요.',
      "Take the number you're least sure of, then double it and halve it. If the plan changes, measure that number first. Once the service is open, correct your numbers against real usage, and set an alert for when a day's cost crosses a line you choose.",
    ),
    changes: [
      T(`+ 직접 해 보기: ${LEVEL_LABEL.ko}(처음은 ${fmt(LEVELS[LEVEL_START])})`, `+ Try it: ${LEVEL_LABEL.en} (starts at ${fmt(LEVELS[LEVEL_START])})`),
      T('- 표: 할인이 시작된 1분', '- Table: first minute of the sale'),
      T('+ 표: 고른 수의 읽기 + 쓰기 = 한 달 비용', '+ Table: reading + writing = monthly cost for the number you pick'),
      T('~ 고객 배지 · 지표 칩 · 요청의 흐름: 고른 수를 따라요', '~ Customer badge, metric chips and request flow: follow the number you pick'),
    ],
    control: {
      type: 'slider',
      id: 'questions',
      label: LEVEL_LABEL,
      min: 0,
      max: LEVELS.length - 1,
      step: 1,
      initial: LEVEL_START,
      format: (v) => T(`${fmt(LEVELS[v])}개`, fmt(LEVELS[v])),
    },
    view: levelView,
    ...(() => {
      const v = levelView(LEVEL_START)
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('줄일 곳', 'Where to cut'),
    chapter: 'solution',
    title: T('줄일 때는 큰 쪽부터 줄여요', 'Cut the biggest part first'),
    body: [
      T(
        `다시 하루 ${fmt(QUESTIONS)}개로 돌아와 ${NOW.cost}달러를 줄여 봐요. 답을 반으로 줄이면 ${SAVED.answer}달러가 줄고, 읽는 글을 반으로 줄이면 ${SAVED.read}달러가 줄어요. 이 챗봇은 읽는 비용이 훨씬 크니까 읽는 글부터 봐요.`,
        `Back at ${fmt(QUESTIONS)} a day, try to bring down the $${NOW.cost}. Halving the answers saves $${SAVED.answer}. Halving what the model reads saves $${SAVED.read}. Reading is by far the bigger cost here, so start there.`,
      ),
      T(
        '필요 없는 지난 대화를 빼고, 쇼핑몰 안내에서는 질문에 맞는 부분만 찾아 넣어요. 다만 필요한 글까지 빼면 답이 틀릴 수 있어요. 줄인 뒤에는 챗봇에게 물어볼 문항을 모아 둔 평가 세트를 다시 돌려, 전에 통과하던 문항이 여전히 통과하는지 확인해요.',
        "Drop past chat you don't need, and put in only the parts of the shop notes that match the question. But if you cut something the model needs, the answers can go wrong. After any cut, run your eval set again (the questions you test the chatbot with) and check that nothing that used to pass now fails.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `글을 줄이지 않고 비용을 낮추는 방법도 있어요. 매번 똑같은 앞부분은 낮은 요금으로 다시 읽게 하고("${CACHE.title.ko}" 레슨), 쉬운 질문은 작은 모델에 보내요("${CHOOSING.title.ko}" 레슨).`,
        `You can also lower the cost without cutting text. Reread an opening that never changes at a lower price ("${CACHE.title.en}"), and send easy questions to a small model ("${CHOOSING.title.en}").`,
      ),
    },
    forBuilders: T(
      `비용과 기다리는 시간은 줄일 곳이 달라요. 답을 반으로 줄이면 비용은 ${SAVED.answer}달러만 줄지만, 쓰는 시간은 ${s1(ANSWER_TOKENS / WRITE_SPEED)}초에서 ${s1(ANSWER_TOKENS / 2 / WRITE_SPEED)}초로 줄어요. 무엇을 줄이려는지 먼저 정해요.`,
      `Cost and waiting time call for different cuts. Halving the answer saves only $${SAVED.answer}, but writing time drops from ${s1(ANSWER_TOKENS / WRITE_SPEED)} seconds to ${s1(ANSWER_TOKENS / 2 / WRITE_SPEED)}. Decide which one you're trying to cut first.`,
    ),
    changes: [
      T('- 직접 해 보기 · 표 · 요청과 답 선', '- Try it, the table, and the requests and answers lines'),
      T('+ 막대: 지금, 읽는 글을 반으로, 답을 반으로', '+ Bars: now, halving the reading, halving the answers'),
      T(`~ 고객 배지와 지표 칩: 다시 하루 질문 ${fmt(QUESTIONS)}개`, `~ Customer badge and metric chips: back to ${fmt(QUESTIONS)} questions a day`),
    ],
    metrics: chips({ ...monthChips(NOW), atOnce: RUSH.atOnce }),
    scene: { entities: stage({ withTool: true, cards: { cuts: cutBars } }), ...NO_RUN },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('어림 계산', 'Napkin math'),
    body: [
      T(
        `질문이 하루 ${fmt(QUESTIONS)}개일 때 한 달에 얼마가 들지 짐작이 가지 않았어요. 요청 하나의 토큰을 세고 읽기와 쓰기를 따로 곱하자 답이 나왔고, 도구를 쓰는 질문까지 세니 ${NOW.cost}달러였어요.`,
        `The owner had no idea what a month would cost at ${fmt(QUESTIONS)} questions a day. Counting the tokens in one request, then multiplying reading and writing separately, gave an answer. With the questions that use a tool, it came to $${NOW.cost}.`,
      ),
      T(
        '동시에 처리할 요청 수는 하루 평균이 아니라 요청이 몰리는 1분을 기준으로 어림했어요. 비용을 줄일 때는 읽기와 쓰기 가운데 큰 쪽부터 줄여요.',
        "The number of overlapping requests came from the busiest minute, not the daily average. When you cut the cost, start with whichever is bigger, reading or writing.",
      ),
    ],
    callout: NEXT_READY
      ? {
          kind: 'next',
          text: T(
            `개발자 과정의 다음 레슨은 ${NEXT_MODULE!.title.ko} 모듈의 "${NEXT_READY.title.ko}" 레슨이에요.`,
            `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in the ${NEXT_MODULE!.title.en} module.`,
          ),
        }
      : undefined,
    changes: [T('- 막대', '- The bars'), T('+ 표: 어림 계산', '+ Table: napkin math'), T('~ 지표 칩: 모두 —', '~ Metric chips: all —')],
    metrics: chips(),
    scene: { entities: stage({ withTool: true, cards: { recap: recapCard } }), ...NO_RUN },
  },
]

export const napkinMath: Lesson = {
  id: 'napkin-math',
  title: T('어림 계산', 'Napkin math'),
  summary: T(
    '챗봇을 모든 고객에게 열기 전에, 한 달 비용과 몰리는 때의 요청 수를 곱셈 몇 번으로 어림해요.',
    "Before you open a chatbot to every customer, estimate a month's cost and how many requests overlap at the busiest time, with a few multiplications.",
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'perDay', label: T('하루 요청', 'Requests a day'), icon: 'trip' },
    { id: 'tokens', label: T('한 달 토큰', 'Tokens a month'), icon: 'file' },
    { id: 'cost', label: T('월 비용(예시)', 'Monthly cost'), icon: 'coins' },
    { id: 'atOnce', label: T('최대 동시', 'Peak at once'), icon: 'network' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('요청', 'Requests'),
    token: T('답', 'Answers'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('요청 수와 토큰, 요금을 곱해 한 달 비용을 어림할 수 있어요', "Estimate a month's cost from requests, tokens and price"), step: 4 },
    { text: T('읽기와 쓰기를 따로 세어 비용이 큰 쪽을 찾을 수 있어요', 'Count reading and writing separately to find the bigger cost'), step: 5 },
    { text: T('질문 하나에 모델을 여러 번 부를 수 있다는 것을 알아요', 'Know that one question can take more than one call to the model'), step: 6 },
    { text: T('몰리는 때에 겹치는 요청 수를 어림할 수 있어요', 'Estimate how many requests overlap at the busiest time'), step: 7 },
    { text: T('비용을 줄일 때 어디부터 줄일지 정할 수 있어요', 'Decide where to start when cutting cost'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_30 = { CALLS, SAVED, NEXT_READY }
