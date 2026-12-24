// 15강: 도구 쓰기. 설계는 docs/lessons/15-tool-use.md(이야기·숫자·장면·10단계), 글은 docs/writing.md를 따른다.
// 12월 11일 금요일 오후 3시, 고객이 어제 주문한 운동화가 언제 오는지 묻는다. 챗봇은 주문을 볼 수 없어 상담원을 권했다.
// 운영자가 도구 둘(주문 조회, 재고 조회)과 그 설명을 붙이자 모델은 답 대신 도구를 호출하고, 챗봇이 실행해 도구 결과를
// 모델이 받는 글 끝에 붙이고, 모델이 그 글을 다시 읽고 답한다. 그 대가(왕복 하나, 기다림, 자리), 도구 호출이 나오는 질문,
// 값이 틀린 도구 호출을 차례로 본다.
// 숫자는 예시다. 토큰 수, 읽는 양, 왕복, 기다림, 날짜, 말풍선의 글은 lib/tools.ts에서 나온다.
import type { BubbleEntity, Flow, Link, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { askBurst, packetsOf, s1, strip, T } from '../lib'
import {
  ARRIVAL,
  CALLS,
  CASES,
  type CaseId,
  firstWordsOf,
  GUESS,
  ORDERED,
  readsOf,
  RESULTS,
  STORY,
  stripTotalOf,
  TODAY_LINE,
  TOOL_TOKENS,
  type ToolCase,
  type ToolId,
  TOOLS,
  tripsOf,
  VALUE_NAME,
  waitOf,
  waitParts,
  WEEK,
} from '../lib/tools'
import {
  answerLinkTo,
  ask,
  askLink,
  burst,
  callLinkTo,
  emptyBot,
  model,
  panel,
  phone,
  q,
  readCount,
  readLink,
  readLinkLow,
  reply,
  resultLinkTo,
  runLinkTo,
  secs,
  SEG_LABEL,
  tag,
  TOOL_AT,
  type ToolSide,
  tools,
  WINDOW_NAME,
  word,
  writeLink,
} from '../lib/toolScene'
import { DATES } from '../lib/training'
import { lessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

export type { CaseId }
export { SEG_LABEL }

const TT = TOOL_TOKENS
const AGENT = lessonMeta('what-is-an-agent')!
const HOW_MUCH = lessonMeta('how-much-to-trust')!

// ── 이름 ──────────────────────────────────────────────────

/** 도구 결과 부분, 도구 호출, 왕복의 이름(본문에서 처음 풀어 쓸 때와 같은 글자) */
export const NAMES = {
  tool: T('도구', 'tool'),
  call: T('도구 호출', 'tool call'),
  resultPart: T('도구 결과 부분', 'tool result part'),
  trip: T('왕복', 'round trip'),
}
/** 8단계 고르기 */
export const CHOICE_LABEL = T('질문', 'Question')
export const CHOICES = ['refund', 'order', 'both'] as const
export type ChoiceId = (typeof CHOICES)[number]
export const CHOICE_NAME: Record<ChoiceId, Text> = {
  refund: T('환불 기간', 'Return window'),
  order: T('주문 도착', 'Delivery date'),
  both: T('도착 + 재고', 'Delivery + stock'),
}

/** 띠 위의 표시 */
export const MARK = {
  guess: T(GUESS.ko, GUESS.short),
}

// ── 자리 ──────────────────────────────────────────────────
// 자리, 물건, 말풍선, 표, 선, 흐름 묶음은 16강과 함께 쓰는 lib/toolScene.ts에 있다

const AT = TOOL_AT

// ── 지표 ──────────────────────────────────────────────────
// 도구 호출, 왕복, 기다림(설계 4절). 나빠짐 표시는 7단계(장단점)의 왕복과 기다림에만 붙인다. 1단계의 1번, 1.0초와 비교한 대가다

type Tone = 'good' | 'bad'
const chips = (c?: ToolCase, o: { done?: boolean; tone?: Tone } = {}): Metrics => {
  if (!c) return { calls: null, trips: null, wait: null }
  const n = c.calls.length
  const trips = o.done === false && n ? 1 : tripsOf(c)
  return {
    calls: { value: T(`${n}개`, `${n}`) },
    trips: { value: T(`${trips}번`, `${trips}`), ...(o.tone ? { tone: o.tone } : {}) },
    wait: o.done === false ? null : { value: secs(waitOf(c)), ...(o.tone ? { tone: o.tone } : {}) },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 9, 12강의 이름표 띠에 부분이 하나 는다: 설정 부분(쇼핑몰 안내, 오늘 날짜, 도구 설명), 고객 부분(질문), 챗봇 부분(도구 호출),
// 도구 결과 부분(도구 결과, 주황 이름표), 챗봇 부분(답). 도구 설명은 설정과 같은 역할이라 옅게 그리고(12강의 지시와 같다), 도구 호출은 모델이 쓴
// 글이지만 고객에게 가지 않아 옅게 그린다(12강의 풀이와 같다). 쇼핑몰 안내 구간의 바닥 길이는 모든 단계, 값, 언어에서 같다(anchor)

export const PER_TOKEN = { wide: 0.6, tall: 0.4 }
export const NOTES_LENGTH = { wide: TT.notes * PER_TOKEN.wide, tall: TT.notes * PER_TOKEN.tall }

/** 단계 안에서 띠가 어디까지 찼는가: asked(질문까지), called(도구 호출까지), resulted(도구 결과까지), answered(답까지) */
type Stage = 'asked' | 'called' | 'resulted' | 'answered'
type Ids = { call: string; result: string; answer: string }
type Fills = Partial<Record<'call' | 'result' | 'answer', true>>

/** 흐름 id(단계마다 다른 접미사를 붙여서, 단계를 넘기면 처음부터 다시 흐른다) */
const idsOf = (key: string): Ids & { ask: string; read: string; read2: string; run: string; write: string } => ({
  ask: `ask-${key}`,
  read: `read-${key}`,
  call: `call-${key}`,
  run: `run-${key}`,
  result: `result-${key}`,
  read2: `read2-${key}`,
  answer: `answer-${key}`,
  write: `write-${key}`,
})

const windowStrip = ({
  c,
  stage,
  fills = {},
  ids,
  marks = {},
}: {
  c: ToolCase
  stage: Stage
  fills?: Fills
  ids?: Ids
  marks?: Partial<Record<'call', Text>>
}): StripEntity => {
  const fillOf = (part: keyof Fills, flow: string | undefined, n: number) => (fills[part] && flow ? { fill: { flow, pieces: packetsOf(n) } } : {})
  const setup: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TT.notes, role: 'system' },
    ...(c.today ? [{ id: 'today', label: SEG_LABEL.today, size: TT.today, role: 'data' } as StripSegment] : []),
    ...(c.tools ? [{ id: 'descriptions', label: SEG_LABEL.descriptions, size: TT.descriptions, role: 'system', tone: 'light', fadeIn: true } as StripSegment] : []),
  ]
  const customer: StripSegment[] = [tag('customer', 'user'), { id: 'question', label: SEG_LABEL.question, size: c.question, role: 'user' }]
  const answer = (): StripSegment => ({ id: 'answer', label: SEG_LABEL.answer, size: c.answer, role: 'model', fadeIn: true, ...fillOf('answer', ids?.answer, c.answer) })
  const withCalls = c.calls.length > 0
  // 두 실행 선이 같은 점에서 나가지 않도록 도구 호출이 둘이면 구간도 둘로 둔다. 채우기는 앞 도구 호출이 다 찬 뒤 뒤 도구 호출로 이어진다
  const calls: StripSegment[] = c.calls.map((t, i) => ({
    id: `call-${t}`,
    label: SEG_LABEL.call,
    size: TT.call,
    role: 'model',
    tone: 'light',
    fadeIn: true,
    ...fillOf('call', ids ? `${ids.call}${i ? `-${t}` : ''}` : undefined, TT.call),
    ...(i === 0 && marks.call ? { mark: marks.call, markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 3, tall: 1 } } : {}),
  }))
  const results: StripSegment[] = c.calls.map((t, i) => ({
    id: `result-${t}`,
    label: SEG_LABEL.result,
    size: c.results[i],
    role: 'tool',
    fadeIn: true,
    ...fillOf('result', ids ? `${ids.result}${i ? `-${t}` : ''}` : undefined, c.results[i]),
  }))
  const bot: StripSegment[] = [tag('chatbot', 'model')]
  if (!withCalls) bot.push(stage === 'answered' ? answer() : emptyBot('next'))
  else if (stage === 'asked') bot.push(emptyBot('next'))
  else bot.push(...calls)
  const tail: StripSegment[] =
    withCalls && (stage === 'resulted' || stage === 'answered') ? [tag('result', 'tool'), ...results, tag('chatbot2', 'model'), stage === 'answered' ? answer() : emptyBot('next2')] : []
  return {
    ...strip({ name: WINDOW_NAME, segments: [...setup, ...customer, ...bot, ...tail], at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens') }),
    tagged: true,
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 카드 ──────────────────────────────────────────────────

const YES = T('있음', 'Yes')
const NO = T('없음', 'No')

/** 2단계: 모델이 받는 글에 든 것 */
const inputPanel = panel({
  title: T('모델이 받는 글에 든 것', "What's in the model input"),
  lines: [word(SEG_LABEL.notes, YES), word(SEG_LABEL.today, YES), word(T('고객의 질문', "The customer's question"), YES), word(T('이 고객의 주문', "This customer's orders"), NO, true)],
})

/** 3단계: 도구 설명 */
const descriptionsPanel = panel({
  title: T('도구 설명', 'Tool descriptions'),
  lines: (['order', 'stock'] as const).map((t) => word(TOOLS[t].name, T(`${TOOLS[t].values.ko} → ${TOOLS[t].returns.ko}`, `${TOOLS[t].values.en} → ${TOOLS[t].returns.en}`))),
  width: { wide: 330, tall: 330 },
})

/** 4단계: 도구 호출 */
const callPanel = panel({
  title: T('도구 호출', 'Tool call'),
  lines: [word(T('도구', 'Tool'), TOOLS.order.name), word(VALUE_NAME.date, ORDERED.short), word(VALUE_NAME.item, T('운동화', 'sneakers'))],
})

/** 5단계: 도구 결과 */
const resultPanel = panel({
  title: T('도구 결과', 'Tool result'),
  lines: [
    word(T('상품', 'Item'), T('운동화 270', 'Sneakers, size 270')),
    word(T('주문', 'Ordered'), T(`${ORDERED.short.ko} 오후 4시`, `${ORDERED.short.en}, 4\u00a0p.m.`)),
    word(T('보냄', 'Shipped'), T('12월 11일', 'Dec 11')),
    word(T('도착 예정', 'Arrives'), T(`${ARRIVAL.short.ko} 토`, `Sat, ${ARRIVAL.short.en}`), true),
  ],
})

const W = waitParts(CASES.order)
/** 7단계: 기다림 내역 */
const waitPanel = panel({
  title: T('기다림 내역', 'Where the wait went'),
  lines: [
    word(T('읽기', 'Read'), secs(W.read)),
    word(T('도구 호출 쓰기', 'Write the call'), secs(W.call)),
    word(T('도구 실행', 'Run the tool'), secs(W.run), true),
    word(T('다시 읽기', 'Read again'), secs(W.reread)),
    word(T('답 쓰기', 'Write the answer'), secs(W.answer)),
  ],
})

/** 10단계 요약표 */
const recap = panel({
  title: T('도구 쓰기', 'Using tools'),
  lines: [
    word(T('모델', 'Model'), T('도구를 호출함', 'Writes the call')),
    word(T('챗봇', 'Chatbot'), T('실행하고 도구 결과를 붙임', 'Runs it, adds result')),
    word(T('대가', 'Trade-off'), T('왕복 하나 더', 'Extra round trip'), true),
    word(T('기다림', 'Wait'), T(`${s1(waitOf(CASES.none))}초 → ${s1(waitOf(CASES.order))}초`, `${s1(waitOf(CASES.none))} s → ${s1(waitOf(CASES.order))} s`), true),
    word(T('값이 틀리면', 'Wrong value'), T('답도 틀림', 'Wrong answer')),
  ],
  width: { wide: 330, tall: 330 },
})

// ── 선 ────────────────────────────────────────────────────

const CALL_FROM: Record<ToolId, { roof: number; across: number }> = { order: { roof: 0.6, across: 0.25 }, stock: { roof: 0.9, across: 0.3 } }
const callLink = (t: ToolId = 'order') => callLinkTo({ segment: `call-${t}`, from: CALL_FROM[t] })
const answerLink = answerLinkTo()

/**
 * 도구 상자는 띠 끝의 앞에 선다. 실행은 도구 호출 구간의 앞 가장자리에서 도구의 뒷변 왼쪽으로,
 * 도구 결과는 도구의 뒷변 오른쪽에서 도구 결과 구간으로 바닥을 따라 간다. 두 선이 평행으로 겹치지 않도록 닿는 자리를 떼어 놓았다
 */
const TOOL_SIDE: Record<ToolId, ToolSide> = {
  order: { run: 0.15, result: 0.45 },
  stock: { run: 0.6, result: 0.9 },
}
/** 챗봇이 도구 호출대로 도구를 실행한다: 띠의 도구 호출 구간 → 도구 */
const runLink = (t: ToolId): Link => runLinkTo({ segment: `call-${t}`, side: TOOL_SIDE[t] })
/** 도구가 돌려준 도구 결과: 도구 → 띠의 도구 결과 구간 */
const resultLink = (t: ToolId): Link => resultLinkTo({ segment: `result-${t}`, side: TOOL_SIDE[t] })

// ── 흐름 ──────────────────────────────────────────────────

type Run = { flows: Flow[]; live?: NonNullable<BubbleEntity['live']> }

/**
 * 한 경우의 흐름. upto: 어디까지 흘리는가(called = 도구 호출까지, resulted = 실행과 도구 결과만, answered = 처음부터 답까지).
 * 도구 호출이 없으면 질문 → 읽기 → 답. 있으면 질문 → 읽기 → 도구 호출 → 실행 → (도구 실행 시간) → 도구 결과 → 다시 읽기 → 답
 */
const tripOf = ({ c, key, upto, asked = true }: { c: ToolCase; key: string; upto: 'called' | 'resulted' | 'answered'; asked?: boolean }): Run => {
  const id = idsOf(key)
  const reads = readsOf(c)
  const flows: Flow[] = []
  const answerFlows = (after: string) => {
    const n = packetsOf(c.answer)
    flows.push(burst({ id: id.answer, route: 'fillAnswer', kind: 'token', count: n, after }))
    flows.push(burst({ id: id.write, route: 'write', kind: 'token', count: n, after }))
  }
  if (upto !== 'resulted') {
    if (asked) flows.push(askBurst(4))
    flows.push({ ...burst({ id: id.read, route: 'read', kind: 'prompt', count: readCount(reads[0]), gap: 6 }), ...(asked ? { after: 'ask' } : {}) })
  }
  if (!c.calls.length) {
    answerFlows(id.read)
    return { flows, live: { flow: id.answer, from: 0, over: packetsOf(c.answer) } }
  }
  // 도구 호출 채우기: 둘이면 앞 도구 호출이 다 찬 뒤 뒤 도구 호출
  const callIds = c.calls.map((t, i) => `${id.call}${i ? `-${t}` : ''}`)
  if (upto !== 'resulted')
    c.calls.forEach((t, i) => flows.push(burst({ id: callIds[i], route: i ? `fillCall-${t}` : 'fillCall', kind: 'token', count: packetsOf(TT.call), after: i ? callIds[i - 1] : id.read })))
  if (upto === 'called') return { flows }
  // 실행: 챗봇이 도구 호출들을 한꺼번에 실행한다. 도구 결과는 그 도구의 실행 시간만큼 머문 뒤 떠난다
  const resultIds = c.calls.map((t, i) => `${id.result}${i ? `-${t}` : ''}`)
  c.calls.forEach((t, i) => {
    const runId = `${id.run}-${t}`
    flows.push(burst({ id: runId, route: `run-${t}`, kind: 'call', count: 1, ...(upto === 'answered' ? { after: callIds.at(-1) } : {}) }))
    flows.push(burst({ id: resultIds[i], route: `result-${t}`, kind: 'result', count: packetsOf(c.results[i]), after: runId, delay: TOOLS[t].run }))
  })
  if (upto === 'resulted') return { flows }
  // 다시 읽기: 도구 결과가 모두 닿은 뒤
  flows.push(burst({ id: id.read2, route: 'read', kind: 'prompt', count: readCount(reads[1]), gap: 6, after: resultIds.length > 1 ? resultIds : resultIds[0] }))
  answerFlows(id.read2)
  return { flows, live: { flow: id.answer, from: 0, over: packetsOf(c.answer) } }
}

/** 경우에 맞는 선 묶음 */
const linksOf = ({ c, upto, asked = true }: { c: ToolCase; upto: 'called' | 'resulted' | 'answered'; asked?: boolean }): Record<string, Link> => {
  const links: Record<string, Link> = {}
  if (asked && upto !== 'resulted') links.ask = askLink
  if (upto !== 'resulted') links.read = readLink
  if (c.calls.length && upto !== 'called') for (const t of c.calls) Object.assign(links, { [`run-${t}`]: runLink(t), [`result-${t}`]: resultLink(t) })
  // 쓰기 선은 실행 선과 도구 결과 선 뒤에 넣는다(그리는 순서 = 넣은 순서). 구간이 짧은 좁은 배치에서 이웃 도구 호출의 실행 선이
  // 도구 호출 쓰기 선의 화살촉 옆을 지나, 앞에 그리면 화살촉이 덮였다(8단계 도착 + 재고, 360 화면)
  // 답 쓰기 선이 도구 호출 구간 위를 건너가며 도구 호출 쓰기 선의 화살촉을 덮었기 때문에(6, 8단계, 1440 화면) 답 쓰기 선을 도구 호출 쓰기 선보다 먼저 넣는다
  if (upto === 'answered') links.fillAnswer = answerLink
  if (c.calls.length && upto !== 'resulted') {
    links.fillCall = callLink(c.calls[0])
    for (const t of c.calls.slice(1)) links[`fillCall-${t}`] = callLink(t)
  }
  if (upto === 'answered') links.write = writeLink
  return links
}

// ── 8단계: 질문 고르기 ────────────────────────────────────

const ASKS: Record<ChoiceId, Text> = { refund: STORY.refundAsk, order: STORY.ask, both: STORY.bothAsk }
const ANSWERS: Record<ChoiceId, Text> = { refund: STORY.refundAnswer, order: STORY.answer, both: STORY.bothAnswer }

const plural = ({ n, one, many }: { n: number; one: string; many: string }) => `${n} ${n === 1 ? one : many}`

export const questionView = (value: ControlValue) => {
  const v = (CHOICES as readonly string[]).includes(String(value)) ? (String(value) as ChoiceId) : 'order'
  const c = CASES[v]
  const key = `q-${v}`
  const run = tripOf({ c, key, upto: 'answered', asked: false })
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(ASKS[v]),
      window: windowStrip({ c, stage: 'answered', fills: { call: true, result: true, answer: true }, ids: idsOf(key) }),
      model,
      ...tools,
      answer: reply({ text: ANSWERS[v], live: run.live }),
    },
    links: linksOf({ c, upto: 'answered', asked: false }),
    flows: run.flows,
  }
  const n = c.calls.length
  const trips = tripsOf(c)
  const announce = T(
    `질문 ${CHOICE_NAME[v].ko}. 도구 호출 ${n}개, 왕복 ${trips}번, 기다림 ${s1(waitOf(c))}초.`,
    `Question: ${CHOICE_NAME[v].en}. ${plural({ n, one: 'tool call', many: 'tool calls' })}, ${plural({ n: trips, one: 'round trip', many: 'round trips' })}, ${s1(waitOf(c))} s wait.`,
  )
  return { scene, metrics: chips(c), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const C = CASES
const R = { none: readsOf(C.none), order: readsOf(C.order), refund: readsOf(C.refund), both: readsOf(C.both), guess: readsOf(C.guess) }
const WAIT = { none: waitOf(C.none), order: waitOf(C.order), refund: waitOf(C.refund), both: waitOf(C.both), guess: waitOf(C.guess) }
const TOTAL = {
  none: stripTotalOf(C.none),
  asked: readsOf(C.order)[0],
  called: readsOf(C.order)[0] + TT.call,
  resulted: readsOf(C.order)[1],
  order: stripTotalOf(C.order),
  guess: stripTotalOf(C.guess),
}
const FIRST = { none: firstWordsOf(C.none), order: firstWordsOf(C.order) }

const RUN = { s1: tripOf({ c: C.none, key: 's1', upto: 'answered' }), s4: tripOf({ c: C.order, key: 's4', upto: 'called' }), s5: tripOf({ c: C.order, key: 's5', upto: 'resulted' }), s6: tripOf({ c: C.order, key: 's6', upto: 'answered' }), s9: tripOf({ c: C.guess, key: 's9', upto: 'answered' }) }

const steps: Step[] = [
  {
    short: T('주문 문의', 'Order question'),
    chapter: 'problem',
    title: T('주문을 물으면 상담원에게 넘겨요', 'Order questions get handed to the support team'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 12월 11일 금요일 오후 3시, 고객이 챗봇에게 물었어요. <b>${q(STORY.ask).ko}</b> 챗봇은 <b>${q(STORY.noTool).ko}</b>라고 답했어요. 네 번째 레슨에서 넣은 규칙대로, 안내에 없는 것은 모른다고 하고 상담원을 권한 답이에요.`,
        `Back to the same online shop. At 3\u00a0p.m. on Friday, December 11, a customer asked the chatbot, <b>${q(STORY.ask).en}</b> The chatbot answered, <b>${q(STORY.noTool).en}</b> That follows the rule from the fourth lesson: when the notes don't cover something, say so and offer the support team.`,
      ),
      T(
        `여섯 번째 레슨에서는 고객의 주문 내역을 모델이 받는 글에 넣어 둔 챗봇을 봤어요. 이번 챗봇에는 그런 내역이 없어요. 운영자가 지난 한 주를 세어 보니 문의 ${WEEK.asked}개 가운데 ${WEEK.orders}개가 이렇게 주문과 배송을 묻는 질문이었고, 모두 상담원에게 넘어갔어요. 운영자는 챗봇이 주문을 알아볼 수 있게 하고 싶어요.`,
        `In the sixth lesson, the chatbot had the customer's order history in the model input. This chatbot has nothing like that. The shop owner counted last week's questions: ${WEEK.orders} of ${WEEK.asked} asked about orders and delivery like this, and every one went to the support team. The owner wants the chatbot to be able to look into orders.`,
      ),
      T(
        `그림의 띠는 모델이 받는 글이에요. 설정 부분에는 쇼핑몰 안내 가운데 ${TT.notes}토큰과 오늘 날짜를 그렸어요. 그림 위의 칩 세 개는 뒤에서 하나씩 볼게요. 숫자는 모두 설명을 위한 예시예요.`,
        `The strip in the picture is the model input. The setup part shows ${TT.notes} tokens of the shop notes and today's date. The three chips above the picture come up one by one later. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 고객의 휴대폰(넓은 배치에만) · 모델', "+ The customer's phone (wide layout only) · model"),
      T("+ 말풍선: 고객의 질문, 챗봇의 답(상담원 연결)", "+ Bubbles: the customer's question, and the chatbot's answer (the support team)"),
      T(
        `+ 띠(모델이 받는 글): 설정 부분 쇼핑몰 안내 ${TT.notes} · 오늘 날짜 ${TT.today} · 고객 부분 질문 ${TT.question} · 챗봇 부분 답 ${TT.answer}, 이름표 ${TT.tag}×3, 모두 ${TOTAL.none}토큰`,
        `+ The strip (model input): setup part, shop notes ${TT.notes} · today's date ${TT.today} · customer part, question ${TT.question} · chatbot part, answer ${TT.answer}, tags ${TT.tag}×3, ${TOTAL.none} tokens in all`,
      ),
      T('+ 휴대폰 → 띠: 질문, 띠 → 모델: 읽기, 모델 → 챗봇 부분: 이어 쓰기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: question, strip → model: read, model → chatbot part: continues, model → phone: answer tokens'),
    ],
    metrics: chips(C.none),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ c: C.none, stage: 'answered', fills: { answer: true }, ids: idsOf('s1') }),
        model,
        answer: reply({ text: STORY.noTool, live: RUN.s1.live }),
      },
      links: linksOf({ c: C.none, upto: 'answered' }),
      flows: RUN.s1.flows,
    },
  },
  {
    short: T('읽고 쓰기만', 'Read and write'),
    chapter: 'setup',
    title: T('모델은 받은 글을 읽고 쓰기만 해요', 'The model reads text and writes text'),
    body: [
      T(
        `첫 레슨에서 본 대로 모델은 모델이 받는 글을 읽고 토큰을 써 나가는 일만 해요. 모델에게는 쇼핑몰의 주문 기록을 열어 볼 방법이 없어요. 그림의 표처럼 이번 모델이 받는 글에는 쇼핑몰 안내, 오늘 날짜, 고객의 질문이 있고 이 고객의 주문은 없어요.`,
        "As the first lesson showed, what the model does is read the model input and write tokens, one after another. It has no way to open the shop's order records. As the table shows, this model input has the shop notes, today's date and the customer's question. This customer's orders are missing.",
      ),
      T(
        `주문 내역을 미리 넣어 두는 방법도 있어요. 여섯 번째 레슨의 챗봇이 그렇게 했어요. 그런데 질문마다 필요한 사실이 달라요. 어떤 고객은 주문을, 어떤 고객은 재고를 물어요. 쇼핑몰의 사실을 다 넣으면 모델이 받는 글이 길어지고, 열세 번째 레슨에서 본 대로 긴 글에서는 모델이 필요한 줄을 놓치기 쉬워요.`,
        'Putting the order history in ahead of time is one option. The chatbot in the sixth lesson did that. But each question needs different facts. One customer asks about an order, another about stock. Putting in every fact the shop has makes the model input long, and as the thirteenth lesson showed, the line that matters gets lost in long text.',
      ),
      T(
        '미리 넣어 둔 내역에는 그 뒤에 바뀐 내용이 들어가지 않아요. 배송이 출발해도 미리 넣은 글은 그대로예요. 그래서 이 레슨에서는 질문이 왔을 때 필요한 사실을 그때 가져오는 방법을 봐요.',
        'History put in ahead of time also misses whatever changed after it went in. When a package ships, the text put in earlier stays the same. So this lesson looks at fetching the facts a question needs at the moment it comes in.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `여덟 번째 레슨에서 본 대로, 설정 부분의 오늘 날짜 ${q(TODAY_LINE).ko}도 운영자가 넣어 준 글이에요. 모델이 스스로 알아낸 날짜가 아니에요.`,
        `As the eighth lesson showed, today's date in the setup part, "${TODAY_LINE.en}," is text the shop owner put there. The model didn't work it out on its own.`,
      ),
    },
    forBuilders: T(
      '모델 API의 입력과 출력은 텍스트(와 이미지)뿐이에요. 사용자별 데이터와 학습 시점 뒤의 일은 프롬프트에 없으면 모델이 몰라요. 주문 데이터를 시스템 프롬프트에 통째로 넣으면 길이, 최신성, 개인정보 면에서 모두 문제가 돼요.',
      "A model API takes text (and images) in and gives text out. Per-user data and anything after the training cutoff are unknown to the model unless they're in the prompt. Dumping all order data into the system prompt fails on length, freshness and privacy.",
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 휴대폰 → 띠 선, 이어 쓰기 선, 모델 → 휴대폰 선', '- The phone and bubbles, and the phone → strip, continues and model → phone lines'),
      T('+ 표: 모델이 받는 글에 든 것(쇼핑몰 안내 · 오늘 날짜 · 고객의 질문 있음, 이 고객의 주문 없음)', "+ Table: what's in the model input (shop notes, today's date and the customer's question: yes; this customer's orders: no)"),
    ],
    metrics: chips(C.none),
    scene: {
      entities: { window: windowStrip({ c: C.none, stage: 'answered' }), model, panel: inputPanel },
      links: { read: readLinkLow },
      flows: [],
    },
  },
  {
    short: T('도구 설명', 'Tool notes'),
    chapter: 'technique',
    title: T('운영자가 도구 둘과 그 설명을 붙였어요', 'The owner added two tools and described them'),
    body: [
      T(
        `운영자는 챗봇에 작은 프로그램 둘을 붙였어요. 이렇게 모델이 요청하면 챗봇이 대신 실행해 주는 프로그램을 <span class="term">도구</span>라고 해요. ${q(TOOLS.order.name).ko} 도구는 주문한 날과 상품을 받아 그 주문의 상태와 도착 예정일을, ${q(TOOLS.stock.name).ko} 도구는 상품과 사이즈를 받아 남은 수량을 쇼핑몰의 기록에서 찾아요.`,
        `The owner connected two small programs to the chatbot. A program like this, which the chatbot runs when the model asks for it, is called a <span class="term">tool</span>. ${q(TOOLS.order.name).en} finds the status and delivery date of what was ordered on a given day, and ${q(TOOLS.stock.name).en} finds how many are left in an item and size, both from the shop's records.`,
      ),
      T(
        `모델은 받은 글만 읽으니, 도구가 있다는 것도 글로 알려 줘야 해요. 그래서 운영자가 설정 부분 끝에 도구 설명을 적었어요. 도구마다 이름, 하는 일, 넣을 값을 ${TOOLS.order.tokens}토큰씩 적어서 모두 ${TT.descriptions}토큰이에요. 띠에서 오늘 날짜 뒤의 옅은 구간이 도구 설명이에요. 이제 띠는 질문까지 ${TOTAL.asked}토큰이에요.`,
        `The model reads only its input, so it has to be told there, in text, that the tools exist. The owner wrote tool descriptions at the end of the setup part: each tool's name, what it does and the values it takes, ${TOOLS.order.tokens} tokens per tool, ${TT.descriptions} tokens in all. In the strip, it's the pale section after today's date. The strip now comes to ${TOTAL.asked} tokens up to the question.`,
      ),
      T(
        '그림에서는 두 도구를 주황색 상자 하나로 그렸어요. 그림의 표에 두 설명을 줄여 적었어요.',
        'The picture draws both tools as one orange box. The table sums up both descriptions.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델은 설정 부분에 적힌 글로만 도구를 알아요. 챗봇이 실행할 수 있는 도구도 설명에 적힌 것뿐이에요.', 'To the model, the tools exist only as text in the setup part. The chatbot can run only the tools in the descriptions.'),
    },
    forBuilders: T(
      '도구 정의는 이름, 설명, 입력 스키마(JSON Schema)로 이루어져요. 정의는 요청마다 입력 토큰으로 들어가고 입력 요금이 붙어요. 설명에 언제 쓰고 언제 쓰지 않는지를 적으면 모델이 도구를 더 정확하게 골라요.',
      'A tool definition is a name, a description and an input schema (JSON Schema). Definitions go in as input tokens on every request and are billed as input. Saying when to use a tool, and when not to, in its description makes tool choice more accurate.',
    ),
    changes: [
      T('- 표 "모델이 받는 글에 든 것", 띠의 답 구간', `- The table "What's in the model input", and the answer in the strip`),
      T(`+ 도구 상자(주황): ${TOOLS.order.name.ko} · ${TOOLS.stock.name.ko}`, `+ The tool box (orange): ${TOOLS.order.name.en} · ${TOOLS.stock.name.en}`),
      T(`+ 띠: 설정 부분 끝에 도구 설명 ${TT.descriptions}(옅은 면), 빈 챗봇 부분, 모두 ${TOTAL.asked}토큰`, `+ The strip: tool descriptions (${TT.descriptions}, pale) at the end of the setup part, an empty chatbot part, ${TOTAL.asked} tokens in all`),
      T(`+ 표: 도구 설명(${TOOLS.order.name.ko} · ${TOOLS.stock.name.ko})`, `+ Table: tool descriptions (${TOOLS.order.name.en} · ${TOOLS.stock.name.en})`),
    ],
    metrics: chips(C.none),
    scene: {
      entities: { window: windowStrip({ c: C.order, stage: 'asked' }), model, ...tools, panel: descriptionsPanel },
      links: { read: readLinkLow },
      flows: [],
    },
  },
  {
    short: T('도구 호출', 'Tool call'),
    chapter: 'insight',
    title: T('모델은 답을 쓰는 대신 도구를 호출해요', 'The model writes a tool call in place of an answer'),
    body: [
      T(
        `고객이 같은 질문을 보냈어요. 모델은 질문과 도구 설명을 함께 읽고, 이번에는 챗봇 부분에 답 대신 짧은 글 ${TT.call}토큰을 썼어요. <b>${q(CALLS.order).ko}</b>라는 글이에요. 이렇게 어느 도구를 어떤 값으로 실행해 달라고 적은 글을 <span class="term">도구 호출</span>이라고 해요. 모델이 이런 글을 쓰는 일은 "도구를 호출한다"고 말해요. 레슨 제목의 "도구 쓰기"는 모델이 도구를 호출하고 챗봇이 그 도구를 실행하는 일을 함께 가리켜요.`,
        `The customer sent the same question. The model read it together with the tool descriptions, and this time it wrote a short ${TT.call}-token text in the chatbot part in place of an answer: <b>"${CALLS.order.en}."</b> Text like this, which says which tool to run with which values, is called a <span class="term">tool call</span>. The "using tools" in the lesson title covers both halves: the model writes a tool call, and the chatbot runs that tool.`,
      ),
      T(
        `설정 부분에 오늘 날짜가 있어서 모델은 "어제"를 12월 10일로 쓸 수 있었어요. 도구 호출도 답처럼 토큰으로 쓴 글이고, 도구 이름 다음에 값이 오도록 형식이 정해져 있어요. 챗봇은 이 형식을 보고 이 글이 도구 호출이라는 것을 알아봐요.`,
        `The model could turn "yesterday" into Dec 10 because today's date is in the setup part. A tool call is written in tokens, like an answer, and it has a fixed shape: the tool name, then the values. The chatbot recognizes that shape and treats the text as a tool call.`,
      ),
      T(
        `도구 호출을 다 쓰고 첫 레슨에서 본 끝 표시가 뽑히면 모델은 거기서 쓰기를 멈춰요. 고객 화면에는 아직 아무것도 가지 않았어요. 챗봇이 모델이 받는 글을 보내고 모델이 쓴 글을 받아 오는 한 번을 이 레슨에서는 <span class="term">왕복</span>이라고 부를게요. 여기까지가 첫 번째 왕복이에요.`,
        `When the end token is picked at the end of the tool call, the model's writing stops there. It's the same end token from the first lesson. Nothing has gone to the customer's screen yet. That is one <span class="term">round trip</span>: the chatbot sends the model input and gets back what the model wrote.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('고객 화면에는 도구 호출이 보이지 않아요. 열두 번째 레슨의 숨긴 풀이처럼 챗봇이 가려 둬요.', "The customer never sees the tool call. Like the hidden reasoning in the twelfth lesson, the chatbot keeps it out of view."),
    },
    forBuilders: T(
      '모델의 출력에 tool_use 블록(도구 이름과 JSON 인자)이 오고 stop_reason은 tool_use가 돼요. 모델 제공 업체가 이 블록을 구조화해 돌려주므로 앱이 글을 파싱하지 않아도 돼요. 형식이 맞지 않는 호출은 보통 실행하지 않고 오류로 돌려줘요. tool_choice로 도구 사용을 강제하거나 막을 수 있어요.',
      "The model's output carries a tool_use block (tool name plus JSON arguments), and stop_reason is tool_use. The provider returns this block structured, so your app doesn't have to parse text. A call that doesn't match the schema is usually not run and comes back as an error. tool_choice can force a tool or turn tools off.",
    ),
    changes: [
      T('- 표 "도구 설명"', '- The table "Tool descriptions"'),
      T('+ 휴대폰 · 고객의 질문(넓은 배치에만), 휴대폰 → 띠: 질문, 모델 → 도구 호출: 도구 호출 쓰기', "+ The phone · the customer's question (wide layout only), phone → strip: question, model → tool call: writes the call"),
      T(`+ 띠: 챗봇 부분에 도구 호출 ${TT.call}(옅은 보라), 모두 ${TOTAL.called}토큰`, `+ The strip: a tool call (${TT.call}, pale purple) in the chatbot part, ${TOTAL.called} tokens in all`),
      T('+ 표: 도구 호출(도구 · 주문한 날 · 상품)', '+ Table: the tool call (tool · order date · item)'),
      T('~ 지표 칩: 도구 호출 1개 · 왕복 1번 · 기다림 —', '~ Metric chips: 1 tool call · 1 round trip · wait —'),
    ],
    metrics: chips(C.order, { done: false }),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ c: C.order, stage: 'called', fills: { call: true }, ids: idsOf('s4') }),
        model,
        ...tools,
        panel: callPanel,
      },
      links: linksOf({ c: C.order, upto: 'called' }),
      flows: RUN.s4.flows,
    },
  },
  {
    short: T('실행', 'Run'),
    chapter: 'insight',
    title: T('챗봇이 실행하고 도구 결과를 붙여요', 'The chatbot runs it and adds the tool result'),
    body: [
      T(
        `챗봇이 도구 호출을 받아 ${q(TOOLS.order.name).ko} 도구를 실행했어요. 모델은 도구 호출을 글로 쓸 뿐, 도구를 실행하는 것은 챗봇이에요. 그림에서는 띠의 도구 호출에서 도구로 가는 선이 이 실행을 나타내요.`,
        `The chatbot took the tool call and ran "${TOOLS.order.name.en}." The model only writes the tool call. Running it is the chatbot's job. In the picture, the line from the tool call in the strip to the tool is the chatbot running it.`,
      ),
      T(
        `도구가 주문 기록을 찾는 데 ${s1(TOOLS.order.run)}초가 걸렸고, ${TT.result}토큰의 글이 돌아왔어요. <b>${q(RESULTS.order).ko}</b>이라는 글이에요. 이렇게 도구가 돌려준 글을 <span class="term">도구 결과</span>라고 해요.`,
        `The tool took ${s1(TOOLS.order.run)} seconds to find the order record and sent back ${TT.result} tokens of text: <b>"${RESULTS.order.en}."</b> Text that a tool sends back like this is called a <span class="term">tool result</span>.`,
      ),
      T(
        `챗봇은 도구 결과를 모델이 받는 글 끝에 새 부분으로 붙이고, 그 맨 앞에 이름표를 넣었어요. 아홉 번째 레슨의 이름표와 같은 형식이고, 색은 도구와 같은 주황이에요. 이 부분을 <span class="term">도구 결과 부분</span>이라고 부를게요. 그 뒤에 빈 챗봇 부분을 붙이자 띠는 ${TOTAL.resulted}토큰이 됐어요.`,
        `The chatbot added the tool result to the end of the model input as a new part, with a tag at the front. The tag works like the ones from the ninth lesson, in orange like the tools. This lesson calls this part the <span class="term">tool result part</span>. After it, the chatbot added an empty chatbot part, and the strip came to ${TOTAL.resulted} tokens.`,
      ),
    ],
    forBuilders: T(
      '앱이 도구를 실행하고, tool_result 블록을 tool_use_id와 함께 다음 요청의 user 메시지에 넣어요. 실행이 실패해도 오류를 결과로 돌려줘요(is_error). 어느 고객의 주문인지는 모델이 쓴 값으로 정하지 않고 앱이 로그인 세션에서 가져와요(안전 모듈).',
      "Your app runs the tool and puts a tool_result block, with the tool_use_id, into the user message of the next request. If the run fails, return the error as the result (is_error). Which customer it is comes from the app's login session, not from values the model wrote (the Safety module).",
    ),
    changes: [
      T('- 표 "도구 호출", 휴대폰 → 띠 선, 읽기 선, 도구 호출 쓰기 선, 고객의 질문', '- The table "Tool call", and the phone → strip, read and writes-the-call lines, and the customer\'s question'),
      T('+ 띠의 도구 호출 → 도구: 실행, 도구 → 띠: 도구 결과', '+ Tool call in the strip → tools: run, tools → strip: tool result'),
      T(`+ 띠: 도구 결과 부분(주황 이름표 · 도구 결과 ${TT.result}), 빈 챗봇 부분, 모두 ${TOTAL.resulted}토큰`, `+ The strip: a tool result part (orange tag · tool result ${TT.result}), an empty chatbot part, ${TOTAL.resulted} tokens in all`),
      T('+ 표: 도구 결과(상품 · 주문 · 보냄 · 도착 예정)', '+ Table: the tool result (item · ordered · shipped · arrives)'),
    ],
    metrics: chips(C.order, { done: false }),
    scene: {
      entities: {
        phone,
        window: windowStrip({ c: C.order, stage: 'resulted', fills: { result: true }, ids: idsOf('s5') }),
        model,
        ...tools,
        panel: resultPanel,
      },
      links: linksOf({ c: C.order, upto: 'resulted' }),
      flows: RUN.s5.flows,
    },
  },
  {
    short: T('다시 읽고 답', 'Read again'),
    chapter: 'solution',
    title: T('모델이 도구 결과까지 다시 읽고 답을 써요', 'The model reads it all again, tool result included, and answers'),
    body: [
      T(
        `챗봇은 늘어난 글을 모델에게 새로 보냈어요. 두 번째 왕복이에요. 첫 레슨에서 모델은 토큰 하나가 늘어난 글을 다시 읽고 다음 토큰을 썼어요. 한 왕복 안에서는 이렇게 새로 붙은 토큰만 더 읽으면 되지만, 왕복이 바뀌면 처음부터 다시 읽어야 해요. 이번 도구 결과는 모델이 쓰기를 멈춘 사이에 챗봇이 모델 밖에서 붙인 글이에요. 모델은 지난 왕복을 기억하지 않으므로, 설정 부분부터 도구 결과 부분까지 ${R.order[1]}토큰을 처음부터 다시 읽어요.`,
        `The chatbot sent the longer text to the model as a new round trip, the second one. In the first lesson, the model read text that had grown by one token and wrote the next token. Within one round trip it only has to read the new tokens, but a new round trip starts the reading over from the beginning. The tool result is text the chatbot added from outside the model while the writing had stopped. The model doesn't remember the last round trip, so it reads all ${R.order[1]} tokens again, from the setup part through the tool result part.`,
      ),
      T(
        `그리고 빈 챗봇 부분에 <b>${q(STORY.answer).ko}</b>라고 답을 썼어요. 이번에는 고객 화면에도 답이 가요. 왕복 ${tripsOf(C.order)}번, 기다림 ${s1(WAIT.order)}초예요. 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.`,
        `Then it wrote the answer in the empty chatbot part: <b>${q(STORY.answer).en}</b> This time the answer goes to the customer's screen too. That's ${tripsOf(C.order)} round trips and a ${s1(WAIT.order)}-second wait. The picture runs slower than real life so you can follow it.`,
      ),
      T(
        `목요일 오후 4시 주문은 열두 번째 레슨에서 모델이 바로 답했다가 하루 틀렸던 질문이에요. 이번에는 주문 기록에 도착 예정일이 있어서 모델이 날짜를 계산할 필요가 없어요.`,
        `An order at 4\u00a0p.m. on Thursday is the question the model got wrong by a day in the twelfth lesson when it answered right away. This time the order record gives the delivery date, so the model has no dates to work out.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('도구 결과는 모델이 받는 글의 한 부분이 되고, 모델은 그 글을 읽고 답해요.', 'The tool result becomes one part of the model input, and the model answers from that text.'),
    },
    forBuilders: T(
      'API는 상태를 저장하지 않아서 두 번째 요청에 도구 정의, 이전 메시지, tool_use, tool_result를 모두 다시 보내요. 첫 토큰이 나오기까지 요청 두 번과 도구 실행 시간이 들기 때문에, 그사이 "주문을 확인하고 있어요" 같은 표시를 띄우는 경우가 많아요. 날짜 계산처럼 답이 정해진 계산은 도구 코드에 맡겨요(열두 번째 레슨에서 정한 대로).',
      'The API is stateless, so the second request resends the tool definitions, earlier messages, the tool_use and the tool_result. Time to first token is two requests plus the tool time, so apps often show a status like "Checking your order" meanwhile. Fixed calculations like dates belong in the tool code (the promise from the twelfth lesson).',
    ),
    changes: [
      T('- 표 "도구 결과"', '- The table "Tool result"'),
      T('+ 고객의 질문, 휴대폰 → 띠: 질문, 띠 → 모델: 읽기(처음 · 다시), 모델 → 도구 호출: 도구 호출 쓰기, 모델 → 답: 이어 쓰기, 모델 → 휴대폰: 답 토큰', "+ The customer's question, phone → strip: question, strip → model: read (first and again), model → tool call: writes the call, model → answer: continues, model → phone: answer tokens"),
      T(`+ 띠: 챗봇 부분에 답 ${TT.answer}, 모두 ${TOTAL.order}토큰`, `+ The strip: the answer (${TT.answer}) in the chatbot part, ${TOTAL.order} tokens in all`),
      T('+ 말풍선: 챗봇의 답(12월 12일 토요일 도착)', "+ Bubble: the chatbot's answer (arrives December 12, a Saturday)"),
      T(`~ 지표 칩: 도구 호출 1개 · 왕복 ${tripsOf(C.order)}번 · 기다림 ${s1(WAIT.order)}초`, `~ Metric chips: 1 tool call · ${tripsOf(C.order)} round trips · wait ${s1(WAIT.order)} s`),
    ],
    metrics: chips(C.order),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ c: C.order, stage: 'answered', fills: { call: true, result: true, answer: true }, ids: idsOf('s6') }),
        model,
        ...tools,
        answer: reply({ text: STORY.answer, live: RUN.s6.live }),
      },
      links: linksOf({ c: C.order, upto: 'answered' }),
      flows: RUN.s6.flows,
    },
  },
  {
    short: T('기다림', 'Waiting'),
    chapter: 'tradeoff',
    title: T('왕복이 하나 늘어 기다림이 길어져요', 'One more round trip makes the wait longer'),
    body: [
      T(
        `도구가 없던 첫 단계에서는 읽기 ${s1(waitParts(C.none).read)}초와 답 쓰기 ${s1(waitParts(C.none).answer)}초를 더해 ${s1(WAIT.none)}초가 걸렸어요. 이번에는 ${s1(WAIT.order)}초예요. 그림의 표처럼 읽기 ${s1(W.read)}초, 도구 호출 쓰기 ${s1(W.call)}초, 도구 실행 ${s1(W.run)}초, 다시 읽기 ${s1(W.reread)}초, 답 쓰기 ${s1(W.answer)}초, 이 다섯을 더한 값이에요.`,
        `The first step, with no tools, took ${s1(WAIT.none)} seconds: ${s1(waitParts(C.none).read)} to read and ${s1(waitParts(C.none).answer)} to write the answer. This time it's ${s1(WAIT.order)}. As the table shows, that's ${s1(W.read)} to read, ${s1(W.call)} to write the tool call, ${s1(W.run)} to run the tool, ${s1(W.reread)} to read again and ${s1(W.answer)} to write the answer.`,
      ),
      T(
        `늘어난 ${s1(WAIT.order - WAIT.none)}초 가운데 도구 실행에 든 시간은 ${s1(W.run)}초예요. 나머지는 도구 호출을 쓰는 ${s1(W.call)}초와, 왕복이 하나 늘어 다시 읽는 ${s1(W.reread)}초예요. 고객 화면에 첫 글자가 뜨는 때도 ${s1(FIRST.none)}초에서 ${s1(FIRST.order)}초로 늦어져요. 상담원에게 넘어가던 질문에 이제 챗봇이 답할 수 있게 된 대신 기다림이 늘었어요.`,
        `Of the extra ${s1(WAIT.order - WAIT.none)} seconds, running the tool took ${s1(W.run)}. The rest is ${s1(W.call)} for writing the tool call and ${s1(W.reread)} for reading again on the extra round trip. The first words on the customer's screen show up at ${s1(FIRST.order)} seconds in place of ${s1(FIRST.none)}. The chatbot can now answer questions that used to go to the support team, and the wait grew in exchange.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `도구 설명도 자리를 차지해요. 도구 하나에 ${TOOLS.order.tokens}토큰이면 열 개는 ${TOOLS.order.tokens * 10}토큰이고, 도구 호출이 필요 없는 질문에서도 모델이 매번 읽어요. 도구가 많아지면 설명이 길어져서, 열세 번째 레슨의 긴 자료에서처럼 모델이 맞는 도구를 고르기 어려워질 수 있어요.`,
        `The tool descriptions take up room too. At ${TOOLS.order.tokens} tokens per tool, ten tools are ${TOOLS.order.tokens * 10} tokens, and the model reads them every time, even for questions that need no tool call. With many tools the descriptions grow long, and as with the long material in the thirteenth lesson, picking the right tool can get harder.`,
      ),
    },
    forBuilders: T(
      '도구 정의 토큰은 요청마다, 전체 입력은 왕복마다 다시 과금돼요. 이 비용은 프롬프트 캐시로 줄일 수 있어요(운영 모듈). 도구가 수십 개면 정의 토큰이 늘고 모델이 도구를 고르는 정확도가 떨어져요. 그럴 때는 필요한 도구만 넣거나 도구 검색, MCP를 써요("MCP" 레슨).',
      'Tool definition tokens ride along on every request, and the whole input is billed again on every round trip. Prompt caching cuts that (the Operations module). With dozens of tools, definition tokens grow and tool choice gets less accurate. Load only the tools you need, or use tool search and MCP (the MCP lesson).',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 모든 선과 흐름(읽기 선만 남음)', '- The phone and bubbles, and all lines and flows (only the read line stays)'),
      T('+ 표: 기다림 내역(읽기 · 도구 호출 쓰기 · 도구 실행 · 다시 읽기 · 답 쓰기)', '+ Table: where the wait went (read · write the tool call · run the tool · read again · write the answer)'),
      T(`~ 지표 칩: 왕복 ${tripsOf(C.order)}번 · 기다림 ${s1(WAIT.order)}초(둘 다 나빠짐)`, `~ Metric chips: ${tripsOf(C.order)} round trips · wait ${s1(WAIT.order)} s (both worse)`),
    ],
    metrics: chips(C.order, { tone: 'bad' }),
    scene: {
      entities: { window: windowStrip({ c: C.order, stage: 'answered' }), model, ...tools, panel: waitPanel },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('질문에 따라', 'Depends on it'),
    chapter: 'insight',
    title: T('도구를 호출할지는 질문에 따라 달라요', 'Whether a tool call comes out depends on the question'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 질문을 고를 수 있어요. 처음에는 지금까지 본 ${q(CHOICE_NAME.order).ko} 질문이 골라져 있어요. 질문을 고르면 띠, 말풍선, 칩이 그 질문에 맞게 바뀌어요.`,
        `In Try it, under the picture, you can pick a question. It starts on the ${q(CHOICE_NAME.order).en} question from before. The strip, bubble and chips follow your choice.`,
      ),
      T(
        `${q(CHOICE_NAME.refund).ko} 질문은 쇼핑몰 안내에 답이 있어서, 모델이 도구 호출 없이 바로 답을 써요. 도구 호출 0개, 왕복 1번, 기다림 ${s1(WAIT.refund)}초예요. 그래도 도구 설명 ${TT.descriptions}토큰은 읽었어요. 모델이 읽은 ${R.refund[0]}토큰 가운데 ${TT.descriptions}토큰이에요.`,
        `The ${q(CHOICE_NAME.refund).en} question is answered in the shop notes, so the model writes the answer right away, with no tool call: 0 tool calls, 1 round trip, a ${s1(WAIT.refund)}-second wait. It still read the ${TT.descriptions} tokens of tool descriptions, out of the ${R.refund[0]} tokens it read.`,
      ),
      T(
        `${q(CHOICE_NAME.both).ko} 질문에는 모델이 도구 둘을 한 번에 호출해요. 챗봇은 두 도구를 함께 실행하고 도구 결과 둘을 붙여요. 도구 호출은 2개인데 왕복은 그대로 2번이고, 기다림은 ${s1(WAIT.both)}초예요. 도구 호출 수와 왕복 수는 이렇게 서로 다를 수 있어요.`,
        `For the ${q(CHOICE_NAME.both).en} question, the model writes two tool calls at once. The chatbot runs both tools together and adds both tool results. That's 2 tool calls but still 2 round trips, and a ${s1(WAIT.both)}-second wait. The number of tool calls and the number of round trips don't have to match.`,
      ),
    ],
    forBuilders: T(
      '한 응답에 tool_use가 여럿 올 수 있어요(병렬 도구 호출). 결과는 한 user 메시지에 모아 돌려줘요. 앞 결과가 있어야 다음 값을 채울 수 있는 호출은 하나씩 차례로 보내야 해서 왕복이 늘어요. 다음 레슨에서 다루는 루프예요. tool_choice의 기본값은 auto예요.',
      'One response can carry several tool_use blocks (parallel tool calls). Return their results together in one user message. Calls that need an earlier result before their own values can be written add round trips one after another, which is the loop in the next lesson. tool_choice defaults to auto.',
    ),
    changes: [
      T('- 표 "기다림 내역"', '- The table "Where the wait went"'),
      T('+ 직접 해 보기: 질문(환불 기간 · 주문 도착 · 도착 + 재고, 처음은 주문 도착)', '+ Try it: question (return window · delivery date · delivery + stock; starts on delivery date)'),
      T('+ 휴대폰 · 말풍선, 읽기 · 도구 호출 쓰기 · 실행 · 도구 결과 · 이어 쓰기 · 답 토큰 선', '+ The phone and bubbles, and the read, writes-the-call, run, tool result, continues and answer-token lines'),
      T('~ 띠 · 선 · 말풍선 · 지표 칩: 고른 질문을 따라요(좋아짐 · 나빠짐 표시 없음)', '~ The strip, lines, bubbles and metric chips: follow your choice (no better or worse marks)'),
    ],
    control: { type: 'choice', id: 'question', label: CHOICE_LABEL, options: CHOICES.map((v) => ({ value: v, label: CHOICE_NAME[v] })), initial: 'order' },
    view: questionView,
    ...questionView('order'),
  },
  {
    short: T('틀린 값', 'Wrong value'),
    chapter: 'problem',
    title: T('값이 틀리면 도구는 틀린 값 그대로 찾아요', 'With a wrong value, the tool looks up the wrong value'),
    body: [
      T(
        `설정 부분에 오늘 날짜가 없었다면 어땠을지 볼게요. 가정해 보는 장면이에요. 여덟 번째 레슨에서 본 대로 모델은 ${DATES.cutoff.ko}까지의 글로 배웠고, 오늘이 며칠인지 몰라요. 그래서 "어제"를 학습 시점 무렵의 날짜로 짐작하기 쉬워요. 이번에도 그렇게 짐작해 <b>"${VALUE_NAME.date.ko}: ${GUESS.ko}"</b>이라고 썼어요.`,
        `Here's what would happen if today's date were missing from the setup part. This is a what-if. As the eighth lesson showed, the model learned from text up to ${DATES.cutoff.en} and doesn't have today's date. So it filled in "yesterday" with a guess near its learned-until point and wrote <b>"${VALUE_NAME.date.en}: ${GUESS.short}."</b>`,
      ),
      T(
        `챗봇은 그 도구 호출대로 실행했고, ${q(TOOLS.order.name).ko} 도구는 <b>${q(RESULTS.none).ko}</b>을 돌려줬어요. 모델은 그 도구 결과를 읽고 <b>${q(STORY.guessAnswer).ko}</b>라고 답했어요. 도구는 받은 값 그대로 찾을 뿐, 값이 맞는지는 따지지 않아요.`,
        `The chatbot ran the tool call as written, and ${q(TOOLS.order.name).en} sent back <b>"${RESULTS.none.en}."</b> The model read that tool result and answered, <b>${q(STORY.guessAnswer).en}</b> The tool looks up exactly the value it gets. Whether that value is right is something it doesn't check.`,
      ),
      T(
        `칩의 값은 여섯 번째 단계와 거의 같고 답만 틀렸어요. 왕복 수만 봐서는 답이 틀렸는지 알 수 없어요. 그래서 앞 단계의 띠에는 처음부터 오늘 날짜를 넣어 뒀어요.`,
        `The chips look almost the same as in step 6. Only the answer is wrong, and the number of round trips can't show that. That's why today's date was in the strip from the start in the earlier steps.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        `필요한 도구가 없을 때도 있어요. 고객이 주문을 취소해 달라고 해도 이 챗봇에는 취소 도구가 없으니 호출할 도구가 없어요. 이럴 때는 상담원을 권하는 것이 맞는 답이에요. "취소했어요"라고 쓰면 네 번째 레슨에서 본 지어낸 답이 돼요. 무언가를 바꾸는 도구를 실행하기 전에 사람이 어디서 확인해야 하는지는 안전 모듈의 "${HOW_MUCH.title.ko}"에서 다뤄요.`,
        `Some requests have no tool that fits. If a customer asks to cancel an order, this chatbot has no cancel tool, so there's no tool call to write, and offering the support team is the right answer. Writing "I've canceled it" would be a made-up answer (the fourth lesson). Where a person should check before a tool changes something is covered in "${HOW_MUCH.title.en}" in the Safety module.`,
      ),
    },
    forBuilders: T(
      '인자는 실행 전에 검증해요(스키마, 범위, 날짜 형식). "어제" 같은 상대 날짜를 다루려면 시스템 프롬프트에 현재 날짜와 시간대를 넣거나, 도구가 최근 주문 목록을 돌려주게 설계해 모델이 채울 값을 줄여요. 결과가 비었을 때는 "없음"이라고 분명히 돌려줘요. 취소나 환불처럼 무언가를 바꾸는 도구는 정의하지 않거나 사람의 승인을 거치게 해요(안전 모듈의 "가드레일과 권한").',
      'Validate arguments before running (schema, ranges, date format). For relative dates, give the current date and time zone in the system prompt, or design the tool to return recent orders so the model has fewer values to fill in. Make empty results say "none" plainly. Leave out tools that change things (cancel, refund), or put a human approval in front of them ("Guardrails and permissions" in the Safety module).',
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('+ 휴대폰 → 띠: 질문', '+ The phone → strip line'),
      T(`- 띠: 오늘 날짜`, `- The strip: today's date`),
      T(`~ 띠: 도구 호출의 주문한 날 ${GUESS.ko}(표시), 도구 결과 15, 답 15, 모두 ${TOTAL.guess}토큰`, `~ The strip: the tool call's order date is ${GUESS.short} (label), tool result 15, answer 15, ${TOTAL.guess} tokens in all`),
      T(`~ 말풍선: 틀린 답(빨간 테두리, "${STORY.guessMark.ko}"에 빨간 밑줄)`, `~ Bubble: the wrong answer (red outline, "${STORY.guessMark.en}" underlined in red)`),
      T(`~ 지표 칩: 도구 호출 1개 · 왕복 ${tripsOf(C.guess)}번 · 기다림 ${s1(WAIT.guess)}초`, `~ Metric chips: 1 tool call · ${tripsOf(C.guess)} round trips · wait ${s1(WAIT.guess)} s`),
    ],
    metrics: chips(C.guess),
    scene: {
      entities: {
        phone,
        ask: ask(STORY.ask),
        window: windowStrip({ c: C.guess, stage: 'answered', fills: { call: true, result: true, answer: true }, ids: idsOf('s9'), marks: { call: MARK.guess } }),
        model,
        ...tools,
        answer: reply({ text: STORY.guessAnswer, live: RUN.s9.live, bad: true, marks: [STORY.guessMark] }),
      },
      links: linksOf({ c: C.guess, upto: 'answered' }),
      flows: RUN.s9.flows,
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('도구 쓰기', 'Using tools'),
    body: [
      T(
        '정리해 볼게요. 모델은 모델이 받는 글을 읽고 글을 쓰는 일만 해요. 그래서 처음에는 고객의 주문을 볼 수 없었고, 챗봇은 상담원을 권했어요.',
        "To sum up, the model reads the model input and writes text. So at first it had no view of the customer's order, and the chatbot offered the support team.",
      ),
      T(
        '운영자가 도구 둘과 그 설명을 붙이자, 모델은 답을 쓰는 대신 도구를 호출했어요. 챗봇이 그 도구 호출대로 도구를 실행해 도구 결과를 모델이 받는 글 끝에 붙였고, 모델은 그 글을 다시 읽고 답했어요.',
        'Once the shop owner added two tools and their descriptions, the model wrote a tool call in place of an answer. The chatbot ran the tool as the call said and added the tool result to the end of the model input, and the model read it all again and answered.',
      ),
      T(
        `대가는 왕복 하나예요. 기다림이 ${s1(WAIT.none)}초에서 ${s1(WAIT.order)}초로 늘었고, 모델은 모든 질문에서 도구 설명을 읽어요. 도구는 도구 호출에 적힌 값 그대로 실행하니, 값이 틀리면 답도 틀려요.`,
        `The trade-off is one more round trip. The wait went from ${s1(WAIT.none)} seconds to ${s1(WAIT.order)}, and the tool descriptions get read for every question. The tool runs whatever values the tool call has, so wrong values lead to a wrong answer.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `다음 레슨은 도구와 에이전트 모듈의 "${AGENT.title.ko}" 레슨이에요. 도구 결과를 읽은 모델이 답을 쓰지 않고 도구를 또 호출하는 질문도 있어요. 그때 챗봇이 어떻게 하는지 다음 레슨에서 봐요.`,
        `The next lesson is "${AGENT.title.en}" in the Tools and agents module. For some questions, the model reads a tool result and writes another tool call in place of an answer. The next lesson looks at what the chatbot does then.`,
      ),
    },
    forBuilders: T(
      '요청 → tool_use → 실행 → tool_result → 다시 요청이 기본 루프예요. 출력 형식은 "구조화 출력" 레슨, 도구 연결의 표준은 MCP, 루프는 에이전트 레슨에서 다뤄요.',
      'Request → tool_use → run → tool_result → request again is the basic loop. Output format is in the structured output lesson, the standard for connecting tools is MCP, and the loop is in the agent lesson.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 휴대폰 → 띠 선, 도구 호출 쓰기 · 실행 · 도구 결과 · 이어 쓰기 · 답 토큰 선', '- The phone and bubble, and the phone → strip, writes-the-call, run, tool result, continues and answer-token lines'),
      T(`~ 띠: 여섯 번째 단계와 같음(오늘 날짜 · 도구 호출 · 도구 결과 · 답, 모두 ${TOTAL.order}토큰)`, `~ The strip: as in step 6 (today's date, tool call, tool result and answer, ${TOTAL.order} tokens in all)`),
      T('+ 표: 도구 쓰기(모델 · 챗봇 · 대가 · 기다림 · 값이 틀리면)', '+ Table: using tools (model · chatbot · trade-off · wait · wrong value)'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ c: C.order, stage: 'answered' }), model, ...tools, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const toolUse: Lesson = {
  id: 'tool-use',
  title: T('도구 쓰기', 'Using tools'),
  summary: T(
    '주문을 볼 수 없던 고객센터 챗봇에 도구 둘을 붙이고, 모델이 도구를 호출하면 챗봇이 실행해 도구 결과를 돌려주는 과정과 그 대가를 봐요.',
    "Add two tools to a support chatbot that couldn't see orders. Watch the model write a tool call, the chatbot run it and hand back the tool result, and how much longer the answer takes.",
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'calls', label: T('도구 호출', 'Tool calls'), icon: 'tool' },
    { id: 'trips', label: T('왕복', 'Round trips'), icon: 'trip' },
    { id: 'wait', label: T('기다림', 'Wait'), icon: 'timer' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('모델은 스스로 무언가를 찾아보거나 실행하지 못하고, 모델이 받는 글을 읽고 글을 쓸 뿐이라는 것을 알아요', 'Know that the model looks nothing up and does nothing by itself: it reads the model input and writes text'), step: 2 },
    { text: T('도구가 필요한 질문에는 모델이 답을 쓰는 대신 도구를 호출한다는 것을 알아요(어느 도구를 어떤 값으로 실행할지 적어요)', 'Know that for a question that needs a tool, the model writes a tool call in place of an answer (which tool, which values)'), step: 4 },
    {
      text: T(
        '챗봇이 도구 호출대로 도구를 실행해 도구 결과를 모델이 받는 글 끝에 붙이고, 모델이 그 글을 다시 읽고 답한다는 것을 말할 수 있어요',
        'Explain how the chatbot runs the tool from the tool call, adds the tool result to the end of the model input, and the model reads it all again to answer',
      ),
      step: 6,
    },
    {
      text: T(
        '도구가 필요 없는 질문에는 모델이 바로 답을 쓰고, 도구 호출이 나오면 왕복이 하나 늘어 기다림이 길어지며, 도구 설명은 늘 자리를 차지한다는 것을 알아요',
        'Know that the model answers right away when no tool is needed, that a tool call adds a round trip and a longer wait, and that tool descriptions always take up room',
      ),
      step: 8,
    },
    { text: T('도구 호출의 값이 틀리면 도구는 틀린 값 그대로 찾고 답도 틀린다는 것을 알아요', 'Know that when a tool call has a wrong value, the tool looks up that wrong value and the answer comes out wrong too'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_15 = { R, WAIT, TOTAL, FIRST, ASKS, ANSWERS }
