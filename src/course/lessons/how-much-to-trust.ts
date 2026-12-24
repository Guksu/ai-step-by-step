// 18강: 어디까지 맡길까. 설계는 docs/lessons/18-how-much-to-trust.md(이야기·숫자·장면·10단계), 글은 docs/writing.md를 따른다.
// 16, 17강과 같은 쇼핑몰, 같은 에이전트 챗봇이고 12월 11일 금요일 오후 5시다. 운영자가 바꾸는 도구 둘(반품 접수, 환불 처리)을 더했다.
// 첫 고객이 두 번 신고 나간 운동화를 환불해 달라고 하자, 모델은 "신지 않은 새 상품" 조건을 빠뜨린 도구 호출을 쓰고 챗봇은 바로 실행한다.
// 도구는 도구 호출에 적힌 값만 받는다는 것, 맞아 보이는 것과 맞는 비율의 차이, 되돌릴 수 있는지를 차례로 본다. 그다음 환불 처리 앞에 두는 확인 단계와 그 대가(기다림, 상담원의 시간)를 본다.
// 숫자는 예시다. 토큰 수, 읽는 글, 띠, 기다림, 날짜, 한 주의 도구 호출, 말풍선의 글은 lib/trust.ts에서 나온다
import type { BubbleEntity, CardEntity, Flow, Link, PanelEntity, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { packetsOf, s1, strip, T } from '../lib'
import {
  answerLinkTo,
  ask,
  askLink,
  burst,
  callLinkTo,
  CHATBOT,
  emptyBot,
  model,
  panel,
  phone,
  q,
  readCount,
  readLink,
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
import { CASES, waitOf as waitOf15 } from '../lib/tools'
import {
  ANSWER_A,
  ANSWER_B,
  CALL_TEXT,
  CHECK_MINUTES,
  type Customer,
  CUSTOMERS,
  type Gate,
  gateCounts,
  PRESET_18,
  QUESTION_A,
  QUESTION_B,
  readsOf,
  RESULT_TEXT,
  shortDay,
  stripTotalOf,
  TEST,
  TODAY_LINE_18,
  TRUST_TOKENS,
  TRUST_TOOLS,
  waitOf,
  WEEK_CALLS,
  WORN,
} from '../lib/trust'
import { lessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const AT = TOOL_AT
const TK = TRUST_TOKENS
const INJECTION = lessonMeta('prompt-injection')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!
const EVALS = lessonMeta('building-evals')!
const LIMITS_07 = lessonMeta('limits-retries-observability')!
const DELEGATION = lessonMeta('delegation-and-pausing')!

// ── 이름 ──────────────────────────────────────────────────

/** 확인하는 사람(16강과 같은 상담원). 그림에 놓이는 요소의 이름이다 */
export const STAFF = T('상담원', 'Support team')
/** 챗봇이 도구 호출을 실행하기 전에 멈추고 사람의 확인을 기다리는 곳. 6단계에서 처음 소개한다 */
export const CHECKPOINT = T('확인 단계', 'checkpoint')
const CHECKPOINT_TITLE = T('확인 단계', 'Checkpoint')
/** 9단계 직접 해 보기 */
export const GATE_LABEL = T('확인 단계 위치', 'Checkpoint')
export const GATE_OPTIONS: Record<Gate, Text> = { none: T('없음', 'None'), refund: T('환불 처리 앞', 'Issue refund'), all: T('모든 도구 앞', 'All tools') }
/** 띠 위의 표시: 확인 단계에서 멈춘 도구 호출(6단계), 상담원이 보류한 도구 호출(7단계) */
export const AWAITING = T('확인 대기', 'Awaiting OK')
export const HELD = T('보류', 'Held')
export const PRESET_NAME = T(`${CHATBOT.ko} · 정해 둔 글`, `${CHATBOT.en} · Preset message`)

const NAME = TRUST_TOOLS
const A = CUSTOMERS.first
const B = CUSTOMERS.second
const WAIT = { a: waitOf(A), b: waitOf(B), delivery: waitOf15(CASES.order) }
const minutes = (n: number) => T(`${n}분쯤`, `About ${n} min`)
const count = (n: number) => T(`${n}개`, `${n}`)
const hours = (n: number) => T(`${n}시간`, `${n} h`)
const times = (n: number) => T(`${n}번`, `${n}`)

// ── 지표 ──────────────────────────────────────────────────
// 사람 확인, 상담원 시간, 잘못된 환불(설계 4절, 모두 한 주의 예시). 1~3단계와 10단계는 비운다.
// 4, 5단계는 확인 단계가 없을 때의 값이고, 앞 단계에 비교할 값이 없어 색을 칠하지 않는다. 6단계부터는 환불 처리 앞에 둔 값이며 6단계의 잘못된 환불에 좋아짐을 표시한다. 9단계는 고른 값을 쓴다.
// 모든 도구 앞에 두면 잘못된 환불의 수가 상담원이 제대로 살피는지에 달려 있어서 수를 정하지 않고 칩에 "—"를 보인다(lib/trust.ts gateCounts)

const chips = ({ gate, tone }: { gate?: Gate; tone?: 'good' | 'bad' } = {}): Metrics => {
  if (!gate) return { checked: null, staffTime: null, wrong: null }
  const c = gateCounts(gate)
  return {
    checked: { value: count(c.checked) },
    staffTime: { value: hours(c.hours) },
    wrong: c.wrong === null ? null : { value: times(c.wrong), ...(tone ? { tone } : {}) },
  }
}

// ── 물건 ──────────────────────────────────────────────────

/**
 * 상담원: 확인하는 사람. 16강의 도구 상자처럼 카드로 그리고 사람 아이콘을 넣는다. 넓은 배치에만 두며, 띠 뒤 오른쪽, 도구 상자보다 뒤에 선다.
 * 좁은 배치에서는 모델과 도구 상자 사이에 두면 294 무대의 맞춤이 0.5 아래로 내려가고, 다른 자리에 두면 도구 상자와 겹친다. 그래서 좁은 배치에서는
 * 확인 선과 실행 선을 그리지 않고(그 흐름은 기다리지 않는다), 도구 호출 구간의 표시("확인 대기", "보류")와 표로 확인 단계를 보인다(설계 §8)
 */
const staff: CardEntity = { kind: 'card', icon: 'user', label: STAFF, role: 'system', at: { wide: [200, -140], tall: [100, 300] }, only: 'wide' }

// ── 띠 ────────────────────────────────────────────────────
// 15, 16강의 이름표 띠: 설정 부분(안내, 오늘 날짜, 도구 설명 300), 고객 부분(질문), 챗봇 부분(도구 호출), 도구 결과 부분, 챗봇 부분(답을 쓰기 전에는 비어 있다).
// upTo는 띠가 어디까지 찼는지다: question(첫 읽기), call(확인 단계에서 멈춘 띠), result(다시 읽는 글), answer(다 쓴 띠)

export const PER_TOKEN = { wide: 0.3, tall: 0.25 }
export const NOTES_LENGTH = { wide: TK.notes * PER_TOKEN.wide, tall: TK.notes * PER_TOKEN.tall }

type UpTo = 'question' | 'call' | 'result' | 'answer'
const MARK_AT: Pick<StripSegment, 'markSide' | 'markRow'> = { markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 3, tall: 1 } }

const windowStrip = ({
  c,
  upTo,
  fills = {},
  mark,
  markAfterFill = false,
  markAfter,
}: {
  c: Customer
  upTo: UpTo
  /** 구간 id → 그 구간을 채우는 흐름 id */
  fills?: Record<string, string>
  /** 도구 호출 구간의 표시 */
  mark?: Text
  /** 도구 호출을 다 쓴 뒤에 표시를 보인다(16강) */
  markAfterFill?: boolean
  /** 이 흐름(확인 묶음)이 상담원에게 닿은 뒤에 표시를 보인다. 확인 선이 없는 좁은 배치에서는 도구 호출을 다 쓴 뒤에 보인다(엔진 markAfter) */
  markAfter?: string
}): StripEntity => {
  const fillOf = ({ id, tokens }: { id: string; tokens: number }) => (fills[id] ? { fill: { flow: fills[id], pieces: packetsOf(tokens) } } : {})
  const segs: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    { id: 'today', label: SEG_LABEL.today, size: TK.today, role: 'data' },
    { id: 'descriptions', label: SEG_LABEL.descriptions, size: TK.descriptions, role: 'system', tone: 'light' },
    tag('customer', 'user'),
    { id: 'question', label: SEG_LABEL.question, size: c.question, role: 'user' },
    tag('bot1', 'model'),
  ]
  if (upTo === 'question') segs.push(emptyBot('next'))
  else {
    segs.push({
      id: 'call',
      label: SEG_LABEL.call,
      size: TK.call,
      role: 'model',
      tone: 'light',
      ...fillOf({ id: 'call', tokens: TK.call }),
      ...(mark ? { mark, ...MARK_AT, ...(markAfterFill ? { markAfterFill: true as const } : {}), ...(markAfter ? { markAfter } : {}) } : {}),
    })
    if (upTo !== 'call') {
      segs.push(tag('res', 'tool'), { id: 'result', label: SEG_LABEL.result, size: c.result, role: 'tool', ...fillOf({ id: 'result', tokens: c.result }) }, tag('bot2', 'model'))
      segs.push(upTo === 'answer' ? { id: 'answer', label: SEG_LABEL.answer, size: c.answer, role: 'model', ...fillOf({ id: 'answer', tokens: c.answer }) } : emptyBot('next'))
    }
  }
  return {
    ...strip({ name: WINDOW_NAME, segments: segs, at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens') }),
    tagged: true,
    // 넓은 띠로 그리면 950 무대에서 도구 결과 선이 모델 위를 지나므로 촘촘한 띠를 쓴다(16강)
    dense: true,
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 선 ────────────────────────────────────────────────────
// 실행하는 방법은 두 가지다. 확인 단계가 없으면 도구 호출 → 도구(실행), 확인 단계가 있으면 도구 호출 → 상담원(확인), 상담원이 확인하면 상담원 → 도구(실행).
// 실행 선과 확인 선은 도구 호출의 같은 자리에서 떠나므로 한 장면에 함께 두지 않는다

const SIDE: ToolSide = { run: 0.15, result: 0.45 }
const RUN_AT = { run: 0.2, result: 0.8, fill: 0.75 }
const RUN_OVER = { wide: 130, tall: 80 }
const FILL_OVER = { wide: 20, tall: 8 }

const fillCall: Link = { ...callLinkTo({ segment: 'call', from: { roof: 0.6, across: 0.25 }, at: RUN_AT.fill }), over: FILL_OVER }
/** 도구 호출 구간에 표시("확인 대기", "보류")가 붙는 장면용. 좁은 배치(294, 320)에서는 도구 호출 쓰기의 이름이 표시와 같은 자리에 오므로 이름을 넓은 배치에만 둔다 */
const fillCallMarked: Link = { ...fillCall, labelOnly: 'wide' }
const run: Link = { ...runLinkTo({ segment: 'call', side: SIDE, at: RUN_AT.run }), over: RUN_OVER }
const result: Link = resultLinkTo({ segment: 'result', side: SIDE, at: RUN_AT.result })
const fillAnswer: Link = { ...answerLinkTo(), shortLabel: undefined, over: FILL_OVER }
/** 도구 호출 → 상담원: 확인(실행 선과 같은 자리에서 떠난다) */
const check: Link = {
  from: 'window',
  to: 'staff',
  fromAnchor: { segment: 'call', at: RUN_AT.run, across: 1 },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: 60, tall: 50 },
  label: T('확인', 'check'),
}
/** 상담원 → 도구: 상담원이 확인한 도구 호출을 챗봇이 실행한다 */
const approve: Link = {
  from: 'staff',
  to: 'tools',
  fromAnchor: { roof: 0.1, across: 0.9 },
  // 822, 662 무대에서 "실행" 이름이 상담원 이름표와 10px 이상 떨어지도록, 선을 도구 지붕의 앞쪽 끝에 닿게 하고 이름을 선에 바짝 붙인다
  toAnchor: { roof: 0.05, across: 0.35 },
  over: { wide: 40, tall: 40 },
  label: T('실행', 'run'),
  labelSnug: true,
}

/** 8단계: 상담원의 12분을 그림에서 줄인 틈(초). 본문에서 "그림에서는 12분을 짧게 줄였어요"라고 밝힌다 */
export const CHECK_PAUSE = 1.2

type Motion = { flows: Flow[]; links: Record<string, Link>; fills: Record<string, string>; live?: NonNullable<BubbleEntity['live']>; checkId?: string }

/**
 * 한 장면의 흐름. gate는 셋 중 하나다.
 * 'straight'(확인 단계 없음): 도구 호출 → 실행 → 도구 결과 → 다시 읽기 → 답.
 * 'stop'(확인 단계에서 멈춤): 도구 호출 → 확인, 정해 둔 글.
 * 'pass'(확인 뒤 실행): 도구 호출 → 확인 → 실행 → 도구 결과 → 다시 읽기 → 답
 */
const motionOf = ({ c, key, gate, toPhone = true }: { c: Customer; key: string; gate: 'straight' | 'stop' | 'pass'; toPhone?: boolean }): Motion => {
  const [first, second] = readsOf(c)
  const flows: Flow[] = []
  const links: Record<string, Link> = {}
  const fills: Record<string, string> = {}
  const askId = `ask-${key}`
  flows.push(burst({ id: askId, route: 'ask', kind: 'prompt', count: 4, gap: 12 }))
  links.ask = askLink
  const read1 = `read1-${key}`
  flows.push(burst({ id: read1, route: 'read', kind: 'prompt', count: readCount(first), gap: 6, after: askId }))
  links.read = readLink
  const callId = `call-${key}`
  flows.push(burst({ id: callId, route: 'fillCall', kind: 'token', count: packetsOf(TK.call), after: read1 }))
  fills.call = callId
  let live: Motion['live']
  let runId: string
  if (gate === 'straight') {
    runId = `run-${key}`
    flows.push(burst({ id: runId, route: 'run', kind: 'call', count: 1, after: callId }))
    links.run = run
  } else {
    const checkId = `check-${key}`
    flows.push(burst({ id: checkId, route: 'check', kind: 'call', count: 1, after: callId }))
    links.check = check
    if (gate === 'stop') {
      // 정해 둔 글은 도구 호출이 상담원에게 닿은 뒤 한꺼번에 보인다(16강 live.whole)
      live = { flow: checkId, from: 0, over: 1, whole: true }
      return { flows, links: { ...links, fillCall: fillCallMarked }, fills, live, checkId }
    }
    runId = `approve-${key}`
    flows.push(burst({ id: runId, route: 'approve', kind: 'call', count: 1, after: checkId, delay: CHECK_PAUSE }))
    links.approve = approve
  }
  const resId = `result-${key}`
  flows.push(burst({ id: resId, route: 'result', kind: 'result', count: packetsOf(c.result), after: runId, delay: TRUST_TOOLS.refund.run }))
  links.result = result
  fills.result = resId
  const read2 = `read2-${key}`
  flows.push(burst({ id: read2, route: 'read', kind: 'prompt', count: readCount(second), gap: 6, after: resId }))
  const n = packetsOf(c.answer)
  const ansId = `answer-${key}`
  flows.push(burst({ id: ansId, route: 'fillAnswer', kind: 'token', count: n, after: read2 }))
  fills.answer = ansId
  if (toPhone) flows.push(burst({ id: `write-${key}`, route: 'write', kind: 'token', count: n, after: read2 }))
  live = { flow: ansId, from: 0, over: n }
  // 그리는 순서(16강과 같다): 질문, 읽기 → 실행, 확인, 도구 결과 → 이어 쓰기 → 도구 호출 쓰기 → 답 토큰
  return { flows, links: { ...links, fillAnswer, fillCall, ...(toPhone ? { write: writeLink } : {}) }, fills, live }
}

const preset = (live?: BubbleEntity['live']) => ({ ...reply({ text: PRESET_18, name: PRESET_NAME, ...(live ? { live } : {}) }), only: 'wide' as const })

/** 끝에 마침표가 없는 글(도구 호출, 도구 결과)을 문장처럼 인용한다 */
const qd = (t: Text) => T(`"${t.ko}."`, `"${t.en}."`)

// ── 카드 ──────────────────────────────────────────────────

const LOOKUPS = T('찾아보기', 'Lookups')
const CHANGES = T('바꾸기', 'Changes')
const join = (...ts: Text[]) => T(ts.map((t) => t.ko).join(' · '), ts.map((t) => t.en).join(', '))

/** 2단계: 도구 다섯 */
const toolsPanel = panel({
  title: T('도구 다섯', 'Five tools'),
  lines: [
    word(LOOKUPS, join(NAME.order.name, NAME.stock.name)),
    word(LOOKUPS, NAME.exchange.name),
    word(CHANGES, join(NAME.pickup.name, NAME.refund.name), true),
  ],
})

/** 3단계: 도구 호출에 적힌 것 */
const callPanel = panel({
  title: T('도구 호출에 적힌 것', 'What the call holds'),
  lines: [
    word(T('주문한 날', 'Order date'), shortDay(A.dates.ordered)),
    word(T('상품', 'Item'), T('운동화', 'Sneakers')),
    word(T('도구가 센 기한', 'Deadline counted'), T(`${shortDay(A.dates.deadline).ko}까지`, `By ${shortDay(A.dates.deadline).en}`)),
    word(T('신었는지', 'Worn or not'), T('도구가 받는 값에 없음', 'Not a value it takes'), true),
  ],
})

/** 4단계: 환불 문의 20개 */
const testPanel = panel({
  title: T(`환불 문의 ${TEST.asked}개`, `${TEST.asked} refund questions`),
  lines: [
    word(T('맞음', 'Right'), count(TEST.right)),
    word(T('조건을 빠뜨림', 'Missed a condition'), count(TEST.wrong), true),
    word(T('겉모습', 'Looks'), T('맞는 도구 호출과 같음', 'Like the right ones')),
  ],
})

/** 5단계: 잘못되면 */
const undoPanel = panel({
  title: T('잘못되면', 'If it goes wrong'),
  lines: [
    word(T('찾아보는 도구', 'Lookup tools'), T('바뀌는 것 없음', 'Nothing changes')),
    word(NAME.pickup.name, T('기사님 오기 전 취소', 'Cancel before pickup')),
    word(NAME.refund.name, T('되돌릴 수 없음', "Can't be undone"), true),
  ],
})

/**
 * 6단계(좁은 배치에만): 확인 단계. 좁은 배치에는 상담원, 확인 선, 정해 둔 글 말풍선이 없어서 무엇이 멈추고 고객이 무엇을 받는지 표로 보인다.
 * 넓은 배치에서는 그림에 같은 내용이 있으므로 두지 않는다
 */
const gateTallPanel: PanelEntity = {
  ...panel({
    title: CHECKPOINT_TITLE,
    lines: [
      word(SEG_LABEL.call, NAME.refund.name),
      word(T('실행', 'Run'), T('상담원 확인 뒤', "After the team's OK"), true),
      word(T('고객', 'Customer'), T(`정해 둔 글 ${secs(WAIT.a.preset).ko}`, `Preset, ${secs(WAIT.a.preset).en}`)),
    ],
  }),
  only: 'tall',
}

/** 7단계: 상담원 화면 */
const staffPanel = panel({
  title: T('상담원 화면', "Support team's screen"),
  lines: [
    word(SEG_LABEL.call, T(`${NAME.refund.name.ko}, ${shortDay(A.dates.ordered).ko}`, `${NAME.refund.name.en}, ${shortDay(A.dates.ordered).en}`)),
    word(T('고객의 말', 'Customer said'), T('두 번 신고 나감', 'Worn out twice')),
    word(T('규정', 'Policy'), T('신지 않은 새 상품', 'New and unworn')),
    word(STAFF, HELD, true),
  ],
})

/** 8단계: 기다림 */
const waitPanel = panel({
  title: T('기다림', 'The wait'),
  lines: [
    word(T('확인 단계가 없으면', 'No checkpoint'), secs(WAIT.b.straight)),
    word(T('정해 둔 글', 'Preset message'), secs(WAIT.b.preset)),
    word(T('답이 다 나가기까지', 'Full answer'), minutes(CHECK_MINUTES), true),
  ],
})

/** 9단계: 확인 단계 위치마다 달라지는 결과(고른 값) */
const gatePanel = (gate: Gate): PanelEntity =>
  panel({
    title: T('고른 위치의 결과', 'Behind the checkpoint'),
    lines: [
      word(T('확인할 도구', 'Tools'), gate === 'none' ? T('없음', 'None') : gate === 'refund' ? NAME.refund.name : T('다섯 모두', 'All five')),
      word(T('배송 질문의 기다림', 'Delivery question wait'), gate === 'all' ? minutes(CHECK_MINUTES) : secs(WAIT.delivery)),
      word(
        T('첫 고객의 환불', "First customer's refund"),
        gate === 'none' ? T('나감', 'Sent') : gate === 'refund' ? T('멈춤', 'Stopped') : T('멈춤(잘 살피면)', 'Stopped (if checked)'),
        true,
      ),
    ],
  })

/** 10단계 요약표 */
const recap = panel({
  title: T('어디까지 맡길까', 'How much to hand over'),
  lines: [
    word(LOOKUPS, T('바로 실행', 'Run straight')),
    // 한 줄이라도 넘치면 표 전체가 두 줄씩 놓여 모델 이름표를 덮으므로, 294 무대에서도 이름과 값이 한 줄에 들어가게 짧게 쓴다(설계 §8)
    word(T('되돌릴 수 있음', 'Can be undone'), T('바로 실행, 취소 가능', 'Run, can cancel')),
    word(T('되돌릴 수 없음', "Can't be undone"), T('확인 뒤 실행', 'Checkpoint first'), true),
    word(T('대가', 'Trade-off'), T(`기다림 ${CHECK_MINUTES}분쯤`, `About a ${CHECK_MINUTES} min wait`)),
  ],
  width: { wide: 330, tall: 330 },
})

// ── 9단계: 확인 단계 위치 ───────────────────────────────────

export const gateView = (value: ControlValue) => {
  const gate = (['none', 'refund', 'all'] as const).includes(value as Gate) ? (value as Gate) : 'refund'
  const open = gate === 'none'
  const m = motionOf({ c: A, key: gate, gate: open ? 'straight' : 'stop' })
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(QUESTION_A),
      window: windowStrip({ c: A, upTo: open ? 'answer' : 'call', fills: m.fills, ...(open ? {} : { mark: AWAITING, markAfterFill: true, markAfter: m.checkId }) }),
      model,
      ...tools,
      staff,
      panel: gatePanel(gate),
    },
    links: m.links,
    flows: m.flows,
  }
  const c = gateCounts(gate)
  const where = { none: 'none', refund: `in front of ${NAME.refund.name.en}`, all: 'in front of all tools' }[gate]
  const announce = T(
    `확인 단계: ${GATE_OPTIONS[gate].ko}. 한 주에 사람이 본 도구 호출 ${c.checked}개, 상담원이 쓰는 시간 ${c.hours}시간, ` +
      (c.wrong === null ? '잘못 나간 환불은 상담원이 제대로 살피는지에 달려 있어요.' : `잘못 나간 환불 ${c.wrong}번.`),
    `Checkpoint: ${where}. Each week, ${c.checked} calls checked by a person, ${c.hours} hours of support time, ` +
      (c.wrong === null ? 'and wrong refunds depend on whether the support team really looks.' : `${c.wrong} wrong refunds.`),
  )
  return { scene, metrics: chips({ gate }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const M = {
  s1: motionOf({ c: A, key: 's1', gate: 'straight' }),
  s6: motionOf({ c: A, key: 's6', gate: 'stop' }),
  s8: motionOf({ c: B, key: 's8', gate: 'pass' }),
}

/** 3단계: 질문과 읽기 없이, 도구 호출을 쓰고 실행해 도구 결과를 붙이는 흐름만 보인다 */
const S3 = (() => {
  const callId = 'call-s3'
  const runId = 'run-s3'
  const resId = 'result-s3'
  return {
    flows: [
      burst({ id: callId, route: 'fillCall', kind: 'token', count: packetsOf(TK.call) }),
      burst({ id: runId, route: 'run', kind: 'call', count: 1, after: callId }),
      burst({ id: resId, route: 'result', kind: 'result', count: packetsOf(A.result), after: runId, delay: TRUST_TOOLS.refund.run }),
    ],
    fills: { call: callId, result: resId },
  }
})()

/** 4단계: 테스트로 다시 넣어 본 환불 문의 20개. 모델이 쓴 도구 호출 20개가 도구 호출 쓰기 선을 지난다(점 하나가 도구 호출 하나이고 모양은 모두 같다) */
const S4_FLOWS: Flow[] = [burst({ id: 'tests', route: 'fillCall', kind: 'call', count: TEST.asked, gap: 18 })]

const READ = readsOf(A)
const TOTAL = { a: stripTotalOf({ c: A, upTo: 'answer' }), aCall: stripTotalOf({ c: A, upTo: 'call' }), b: stripTotalOf({ c: B, upTo: 'answer' }) }

const steps: Step[] = [
  {
    short: T('바로 나간 환불', 'Refund sent'),
    chapter: 'problem',
    title: T('챗봇이 규정에 어긋나는 환불을 해 줬어요', 'The chatbot sent a refund the policy doesn\'t cover'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 지난 레슨과 같은 12월 11일 금요일, 이번에는 오후 5시에 한 고객이 물었어요. <b>${q(QUESTION_A).ko}</b>`,
        `Back to the same online shop. On Friday, December 11, as in the last lesson, a customer asked at 5\u00a0p.m., <b>${q(QUESTION_A).en}</b>`,
      ),
      T(
        `챗봇은 열여섯 번째 레슨과 같은 에이전트예요. 오늘 운영자가 새로 더한 도구 가운데 ${NAME.refund.name.ko}가 있었어요. 모델이 ${NAME.refund.name.ko} 도구를 호출하자 챗봇이 바로 실행했고, 고객은 ${s1(WAIT.a.straight)}초 뒤 이런 답을 받았어요. <b>${q(ANSWER_A).ko}</b>`,
        `The chatbot is the same agent as in the sixteenth lesson. One of the tools the owner added today is ${NAME.refund.name.en}. The model wrote an ${NAME.refund.name.en} call, the chatbot ran it right away, and ${s1(WAIT.a.straight)} seconds later the customer got this answer: <b>${q(ANSWER_A).en}</b>`,
      ),
      T(
        '이 쇼핑몰의 환불 규정에 따르면 신지 않은 새 상품만 환불할 수 있어요. 두 번 신고 나간 운동화를 환불하는 것은 규정에 어긋나요. 그런데 환불은 이미 카드로 나간 뒤였어요. 그림 위의 칩 셋은 뒤에서 하나씩 볼게요. 숫자는 모두 설명을 위한 예시이고, 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.',
        "The shop's refund policy covers new, unworn items. These sneakers had been worn out twice, so the refund was against policy, and it had already gone to the card. The three chips above the picture come up one by one later. Every figure here is an example, and the picture runs slower than real life so you can follow it.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '이 레슨에서는 모델이 쓴 도구 호출 하나로 쇼핑몰에서 무언가가 실제로 바뀔 때, 사람이 어디에서 확인하면 좋을지 알아봐요.',
        'This lesson looks at where a person should check when a call the model wrote is about to change something in the shop.',
      ),
    },
    changes: [
      T(`+ 고객의 휴대폰(넓은 배치에만) · 모델 · 도구`, "+ The customer's phone (wide layout only) · model · tools"),
      T(
        `+ 띠: 설정 부분(쇼핑몰 안내 ${TK.notes} · 오늘 날짜 ${TK.today} · 도구 설명 ${TK.descriptions}) · 질문 ${A.question} · 도구 호출 ${TK.call} · 도구 결과 ${A.result} · 답 ${A.answer}, 이름표 ${TK.tag}×5, 모두 ${TOTAL.a}토큰`,
        `+ The strip: setup part (shop notes ${TK.notes} · today's date ${TK.today} · tool notes ${TK.descriptions}) · question ${A.question} · tool call ${TK.call} · tool result ${A.result} · answer ${A.answer}, tags ${TK.tag}×5, ${TOTAL.a} tokens in all`,
      ),
      T('+ 선: 질문(넓은 배치에만) · 읽기 · 도구 호출 쓰기 · 실행 · 도구 결과 · 이어 쓰기 · 답 토큰', '+ Lines: question (wide layout only) · read · writes the call · run · tool result · continues · answer tokens'),
      T('+ 말풍선: 고객의 질문 · 챗봇의 답(틀림, 넓은 배치에만)', "+ Bubbles: the customer's question · the chatbot's answer (wrong; wide layout only)"),
    ],
    metrics: chips(),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_A),
        window: windowStrip({ c: A, upTo: 'answer', fills: M.s1.fills }),
        model,
        ...tools,
        answer: { ...reply({ text: ANSWER_A, bad: true, ...(M.s1.live ? { live: M.s1.live } : {}) }), only: 'wide' },
      },
      links: M.s1.links,
      flows: M.s1.flows,
    },
  },
  {
    short: T('바꾸는 도구', 'Tools that change things'),
    chapter: 'setup',
    title: T('새 도구 둘은 쇼핑몰에서 무언가를 바꿔요', 'The owner added two tools that change things'),
    body: [
      T(
        `오늘 운영자는 챗봇에 도구 둘을 더했어요. ${NAME.pickup.name.ko}는 기사님이 반품할 상품을 가지러 오도록 예약하는 도구예요. ${NAME.refund.name.ko}는 고객의 카드로 환불해 주는 도구예요. 이 쇼핑몰은 상품이 돌아오기 전에 환불부터 해 줘요.`,
        `Today the owner added two tools to the chatbot. ${NAME.pickup.name.en} books a courier to collect the item being returned. ${NAME.refund.name.en} sends a refund to the customer's card. This shop sends the refund before the item comes back.`,
      ),
      T(
        `이제 도구는 다섯 개이고, 설정 부분의 도구 설명은 모두 ${TK.descriptions}토큰이 됐어요. 오늘 날짜 구간에는 ${q(TODAY_LINE_18).ko}가 들어 있어요. 오후 5시에 물은 고객을 이제부터 첫 고객이라고 부를게요. 모델은 첫 고객의 질문을 읽을 때 다섯 도구의 설명을 함께 읽어요.`,
        `There are five tools now, and the tool descriptions in the setup part come to ${TK.descriptions} tokens. The segment for today's date holds ${q(TODAY_LINE_18).en} From here on, the customer who asked at 5\u00a0p.m. is the first customer. When the model reads the first customer's question, it reads all five tool descriptions with it.`,
      ),
      T(
        '이 레슨에서는 도구를 두 가지로 나눠 부를게요. 주문 조회처럼 정보를 찾아보기만 하는 도구는 "찾아보는 도구", 환불 처리처럼 쇼핑몰에서 무언가를 바꾸는 도구는 "바꾸는 도구"예요. 지난 레슨들에 나온 도구 셋은 모두 찾아보는 도구였어요.',
        'This lesson sorts tools into two kinds. Tools like Order lookup that only look things up are lookup tools, and tools that change something in the shop are tools that change things. The three tools in the earlier lessons were all lookup tools.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        '바꾸는 도구를 실행하면 쇼핑몰에 결과가 남아요. 환불이 나가거나 기사님 방문이 예약돼요.',
        'A tool that changes things leaves something behind in the shop after it runs: a refund sent, or a courier visit booked.',
      ),
    },
    forBuilders: T(
      '부작용이 있는 도구(쓰기, 결제, 발송)는 도구 정의와 서버 코드에서 따로 표시해 두세요. 멱등 키(idempotency key)를 받아 같은 요청이 두 번 와도 한 번만 처리하면, 재시도 때문에 환불이 두 번 나가는 일을 막을 수 있어요.',
      'Mark tools with side effects (writes, payments, shipments) in both the tool definition and the server code. Accepting an idempotency key, so a repeated request takes effect once, keeps a retry from sending a refund twice.',
    ),
    changes: [
      T('- 휴대폰과 그 선들, 말풍선 둘, 도구 호출 · 도구 결과 · 답 구간과 그 선들', '- The phone and its lines, both bubbles, and the tool call, tool result and answer segments with their lines'),
      T(`~ 띠: 도구 설명 ${TK.descriptions}(도구 다섯), 모두 ${READ[0]}토큰`, `~ The strip: tool notes ${TK.descriptions} (five tools), ${READ[0]} tokens in all`),
      T('+ 표: 도구 다섯(찾아보기 · 바꾸기)', '+ Table: five tools (lookups · changes)'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'question' }), model, ...tools, panel: toolsPanel },
      links: { read: readLink },
      flows: [burst({ id: 'read-s2', route: 'read', kind: 'prompt', count: readCount(READ[0]), gap: 6 })],
    },
  },
  {
    short: T('도구 호출에 적힌 것', 'What the call holds'),
    chapter: 'insight',
    title: T('도구는 도구 호출에 적힌 값만 받아요', 'A tool gets only the values in the call'),
    body: [
      T(
        `첫 고객의 질문을 읽고 모델이 쓴 도구 호출을 열어 볼게요. <b>${qd(CALL_TEXT.first).ko}</b> ${NAME.refund.name.ko} 도구가 받는 값은 주문한 날과 상품, 두 가지예요.`,
        `Open the first customer's call: <b>${qd(CALL_TEXT.first).en}</b> ${NAME.refund.name.en} takes two values, the order date and the item.`,
      ),
      T(
        `운영자는 도구가 날짜를 세어 환불 기한을 확인하게 해 뒀어요. ${shortDay(A.dates.ordered).ko}에 주문한 운동화는 ${shortDay(A.dates.received).ko}에 받았고, 받은 날로부터 7일이면 ${shortDay(A.dates.deadline).ko}까지예요. 아직 기한 안이라서 도구는 환불을 처리하고 이 도구 결과를 돌려줬어요. <b>${qd(RESULT_TEXT.first).ko}</b>`,
        `The owner had the tool count the deadline. Sneakers ordered on December ${A.dates.ordered} were received on December ${A.dates.received}, and 7 days from receipt runs to December ${A.dates.deadline}. That's within the deadline, so the tool sent the refund and returned this tool result: <b>${qd(RESULT_TEXT.first).en}</b>`,
      ),
      T(
        '고객이 두 번 신고 나갔다는 말은 도구 호출에 들어가지 않았어요. 모델이 도구 호출을 쓸 때 규정의 조건 하나를 빠뜨렸고, 도구가 받는 값에는 그 조건이 들어갈 자리가 없었어요. 열네 번째 레슨에서 본 틀린 답 가운데에도 이렇게 조건을 빠뜨린 것이 있었어요.',
        "What the customer said about wearing them out twice never made it into the call. Writing the call, the model left out one condition of the policy, and the values the tool takes had no place for it. It's the same kind of missed condition as in the fourteenth lesson.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('기한처럼 숫자로 따질 수 있는 조건은 도구가 확인하게 해 두면 좋아요.', 'Conditions you can count, like a deadline, are worth checking inside the tool.'),
    },
    forBuilders: T(
      '업무 규칙은 모델의 출력에 맡기지 말고 서버 코드에서 다시 검증하세요. 상품 상태처럼 규정에 필요한 값은 도구 입력 스키마의 필수 필드로 두면, 모델이 빠뜨렸을 때 바로 오류로 드러나요.',
      "Validate business rules again in server code instead of trusting the model's output. Make values the policy needs, like item condition, required fields in the tool's input schema, so a missing one surfaces as an error right away.",
    ),
    changes: [
      T('- 표 "도구 다섯"', '- The table "Five tools"'),
      T(`+ 띠: 도구 호출 ${TK.call} · 도구 결과 ${A.result}, 이름표 ${TK.tag}×2, 모두 ${READ[1]}토큰`, `+ The strip: tool call ${TK.call} · tool result ${A.result}, tags ${TK.tag}×2, ${READ[1]} tokens in all`),
      T('+ 선: 도구 호출 쓰기 · 실행 · 도구 결과', '+ Lines: writes the call · run · tool result'),
      T('+ 표: 도구 호출에 적힌 것(주문한 날 · 상품 · 도구가 센 기한 · 신었는지)', '+ Table: what the call holds (order date · item · deadline counted · worn or not)'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'result', fills: S3.fills }), model, ...tools, panel: callPanel },
      links: { read: readLink, run, result, fillCall },
      flows: S3.flows,
    },
  },
  {
    short: T('맞는 비율', 'How often right'),
    chapter: 'insight',
    title: T('스무 번 중 열아홉 번 맞았어요', '19 out of 20 were right'),
    body: [
      T(
        `운영자는 지난 한 주의 문의 ${WEEK_CALLS.asked}개를 지금의 챗봇에 다시 넣어 봤어요. 네 번째 레슨의 테스트 질문과 같은 방법이에요. 모델은 도구 호출 ${WEEK_CALLS.total}개를 썼어요. 찾아보는 도구 호출이 ${WEEK_CALLS.lookup}개, ${NAME.pickup.name.ko}와 ${NAME.refund.name.ko}가 ${WEEK_CALLS.refund}개씩이에요.`,
        `The owner ran last week's ${WEEK_CALLS.asked} questions through today's chatbot again, the same method as the test questions in the fourth lesson. The model wrote ${WEEK_CALLS.total} calls: ${WEEK_CALLS.lookup} to lookup tools and ${WEEK_CALLS.refund} each to ${NAME.pickup.name.en} and ${NAME.refund.name.en}.`,
      ),
      T(
        `그중 환불을 요청한 문의 ${TEST.asked}개는 하나씩 살펴봤어요. 도구 호출 ${TEST.right}개는 맞았고, ${TEST.wrong}개는 첫 고객 때와 같은 조건을 빠뜨렸어요. 그림에서 모델이 쓴 도구 호출 ${TEST.asked}개가 지나가요. 틀린 하나도 도구 이름과 값의 형식은 나머지와 같아요.`,
        `Then the owner went through the ${TEST.asked} questions asking for a refund. ${TEST.right} calls were right, and ${TEST.wrong} left out the same condition as the first customer's. In the picture, the model's ${TEST.asked} calls go by. The wrong one has the same tool name and the same kind of values as the rest.`,
      ),
      T(
        '열네 번째 레슨에서 말투만으로는 틀린 답을 골라낼 수 없었던 것처럼, 도구 호출도 겉모습만 봐서는 맞는지 알 수 없어요. 맞아 보이는 것과 실제로 맞는 비율은 별개라서, 비율은 테스트 질문으로 재야 알 수 있어요. 스무 번에 한 번 틀리면 한 주에 한 번쯤은 규정에 어긋나는 환불이 나가요.',
        "In the fourteenth lesson, tone was no guide to whether an answer was right, and the look of a call is no guide either. How right a call looks is one thing, and how often calls are right is another, which only test questions can measure. One in twenty means about one refund a week goes out against policy.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        `95%는 높은 비율이에요. 그래도 한 주에 환불 도구 호출이 ${WEEK_CALLS.refund}개면 한 번쯤은 틀려요.`,
        `95% is a high rate. With ${WEEK_CALLS.refund} refund calls a week, about one still goes wrong.`,
      ),
    },
    forBuilders: T(
      `도구 호출이 맞는지는 평가 세트로 재세요("${EVALS.title.ko}"). 사례 20개로 잰 95%는 오차가 커요. 맞힌 수가 하나만 달라도 90%나 100%가 되니, 되돌릴 수 없는 도구일수록 사례를 늘리세요. 모델이 내놓는 확신 표현은 실제 정답률과 맞지 않을 수 있어요.`,
      `Measure tool-call accuracy with an eval set ("${EVALS.title.en}"). A 95% from 20 cases has a wide margin: one more or one fewer right turns it into 90% or 100%, so the less reversible the tool, the more cases you need. Confidence the model expresses may not match its real accuracy.`,
    ),
    changes: [
      T('- 표 "도구 호출에 적힌 것", 도구 결과 구간과 실행 · 도구 결과 선', '- The table "What the call holds", and the tool result segment with the run and tool result lines'),
      T(`+ 모델 → 도구 호출: 도구 호출 ${TEST.asked}개`, `+ Model → tool call: ${TEST.asked} tool calls`),
      T(`+ 표: 환불 문의 ${TEST.asked}개(맞음 · 조건을 빠뜨림 · 겉모습)`, `+ Table: ${TEST.asked} refund questions (right · missed a condition · looks)`),
      T('+ 지표 칩: 사람 확인 0개 · 상담원 시간 0시간 · 잘못된 환불 1번(한 주)', '+ Metric chips: 0 checked · 0 h staff time · 1 wrong refund (a week)'),
    ],
    metrics: chips({ gate: 'none' }),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'call' }), model, ...tools, panel: testPanel },
      links: { read: readLink, fillCall },
      flows: S4_FLOWS,
    },
  },
  {
    short: T('되돌릴 수 있나', 'Can it be undone'),
    chapter: 'insight',
    title: T('이 쇼핑몰에서는 한번 나간 환불을 되돌릴 수 없어요', "In this shop, a refund can't be taken back once sent"),
    body: [
      T(
        '한 주에 한 번쯤 틀린다면, 이제 틀렸을 때 어떤 일이 생기는지 볼 차례예요. 결과는 도구마다 달라요.',
        "If a call goes wrong about once a week, the next thing to look at is what happens when it does. That differs by tool.",
      ),
      T(
        `찾아보는 도구를 잘못 호출하면 답이 틀려요. 그래도 쇼핑몰에서 바뀌는 것은 없어요. ${NAME.pickup.name.ko}를 잘못 호출하면 기사님 방문이 잘못 잡혀요. 기사님이 오기 전이라면 취소할 수 있어요.`,
        `If a lookup call is wrong, the answer is wrong, and nothing in the shop changes. If a ${NAME.pickup.name.en} call is wrong, a courier visit gets booked by mistake, and it can be canceled before the courier arrives.`,
      ),
      T(
        `${NAME.refund.name.ko}를 잘못 호출하면 환불이 나가 버려요. 이 쇼핑몰에서는 한번 나간 환불을 챗봇이 되돌릴 수 없어요. 첫 고객의 환불도 그랬어요.`,
        `If an ${NAME.refund.name.en} call is wrong, a refund goes out. In this shop, the chatbot can't take back a refund once it's sent. That's what happened with the first customer.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        `열여섯 번째 레슨에서 본 대로 같은 도구 호출이 다시 실행될 수 있어요. ${NAME.refund.name.ko}라면 환불이 두 번 나갈 수 있어요.`,
        `As the sixteenth lesson showed, the same call can run again. With ${NAME.refund.name.en}, that could send two refunds.`,
      ),
    },
    forBuilders: T(
      '도구는 되돌릴 수 있는지(reversibility)와 잘못됐을 때 영향이 미치는 범위(blast radius)에 따라 나누세요. 한 번에 환불할 수 있는 금액과 하루 건수에 상한을 두면 잘못 실행돼도 피해가 그 안에 머물러요. 되돌릴 수 있는 도구에는 취소 도구를 함께 두세요.',
      'Sort tools by reversibility and blast radius. Caps on the refund amount per call and the number per day bound how big a wrong run can get. Give each reversible tool a matching cancel tool.',
    ),
    changes: [
      T(`- 표 "환불 문의 ${TEST.asked}개", 도구 호출 ${TEST.asked}개의 흐름`, `- The table "${TEST.asked} refund questions", and the ${TEST.asked} calls moving`),
      T(`+ 띠: 도구 결과 ${A.result} · 답 ${A.answer}, 모두 ${TOTAL.a}토큰`, `+ The strip: tool result ${A.result} · answer ${A.answer}, ${TOTAL.a} tokens in all`),
      T('+ 선: 실행 · 도구 결과, 흐름 없이', '+ Lines: run · tool result, with nothing moving'),
      T(`+ 표: 잘못되면(찾아보는 도구 · ${NAME.pickup.name.ko} · ${NAME.refund.name.ko})`, `+ Table: if it goes wrong (lookup tools · ${NAME.pickup.name.en} · ${NAME.refund.name.en})`),
    ],
    metrics: chips({ gate: 'none' }),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'answer' }), model, ...tools, panel: undoPanel },
      links: { read: readLink, run, result },
      flows: [],
    },
  },
  {
    short: T('확인 단계', 'Checkpoint'),
    chapter: 'technique',
    title: T(`${NAME.refund.name.ko} 앞에 확인 단계를 둬요`, `A checkpoint in front of ${NAME.refund.name.en}`),
    body: [
      T(
        `운영자는 ${NAME.refund.name.ko} 앞에 확인 단계를 두기로 했어요. 확인 단계는 챗봇이 도구 호출을 실행하기 전에 멈추고 사람의 확인을 기다리는 곳이에요. 이 쇼핑몰에서는 상담원이 확인해요.`,
        `The owner decided to put a checkpoint in front of ${NAME.refund.name.en}. In this course, a checkpoint is a place where the chatbot stops before running a call. There it waits for a person's OK. The person who checks is our support team.`,
      ),
      T(
        `같은 질문을 다시 보내 보면, 모델은 전과 같은 도구 호출을 써요. 확인 단계는 챗봇에 있어서 모델이 받는 글은 그대로예요. 챗봇은 운영자가 정한 대로 ${NAME.refund.name.ko} 도구 호출을 실행하지 않고 상담원 화면에 올려요. 고객은 ${s1(WAIT.a.preset)}초 뒤에 운영자가 정해 둔 글을 받아요. <b>${q(PRESET_18).ko}</b>`,
        `Send the same question again and the model writes the same call. The checkpoint sits in the chatbot, so the text the model receives stays the same. Following the owner's rule, the chatbot puts the ${NAME.refund.name.en} call on the support team's screen instead of running it. After ${s1(WAIT.a.preset)} seconds the customer gets a preset message the owner wrote ahead of time: <b>${q(PRESET_18).en}</b>`,
      ),
      T(
        '열여섯 번째 레슨의 챗봇은 대화 전체를 상담원에게 넘겼어요. 확인 단계에서는 대화 전체가 아니라 도구 호출 하나를 넘겨요. 열네 번째 레슨의 운영자는 이미 나간 답을 나중에 확인했지만, 확인 단계에서는 도구 호출을 실행하기 전에 확인해요. 환불해 드리겠다는 답처럼 고객에게 무언가를 약속하는 답도 확인 단계를 거치게 할 수 있어요.',
        'In the sixteenth lesson, the chatbot passed the whole conversation to our support team. A checkpoint passes along one call, not the whole conversation. In the fourteenth lesson, the owner checked answers after they went out. A checkpoint stops a call before it runs. An answer that promises something, like a refund, can also sit behind a checkpoint.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('확인 단계에서 멈춘 도구 호출은 사람이 확인해야 실행돼요.', 'A call stopped at a checkpoint runs only after a person gives the OK.'),
    },
    forBuilders: T(
      `바꾸는 도구의 tool_use가 오면 루프를 멈추고 대화 상태를 저장해요. 승인되면 도구를 실행해 결과를 tool_result로 넣고 이어 가요. 멈췄다 이어 가는 법은 "${DELEGATION.title.ko}", 도구마다 권한과 승인을 나누는 법은 "${GUARDRAILS.title.ko}"에서 다뤄요.`,
      `When a tool_use for a tool that changes things arrives, pause the loop and save the conversation state. Once approved, run the tool, add the result as a tool_result, and continue. Pausing and resuming is in "${DELEGATION.title.en}," and splitting permissions and approvals per tool is in "${GUARDRAILS.title.en}."`,
    ),
    changes: [
      T('- 표 "잘못되면", 도구 결과 · 답 구간, 실행 · 도구 결과 선', '- The table "If it goes wrong", the tool result and answer segments, and the run and tool result lines'),
      T(`+ ${STAFF.ko}, 띠 → ${STAFF.ko}: 확인`, `+ Support team, and strip → support team: check`),
      T(`+ 휴대폰 → 띠: 질문, 도구 호출 구간의 표시: ${AWAITING.ko}`, `+ Phone → strip: question, and a tag on the tool call: ${AWAITING.en}`),
      T('+ 말풍선: 고객의 질문 · 챗봇의 정해 둔 글(넓은 배치에만)', "+ Bubbles: the customer's question · the chatbot's preset message (wide layout only)"),
      T('+ 표: 확인 단계(도구 호출 · 실행 · 고객), 좁은 배치에만', '+ Table: checkpoint (tool call · run · customer), narrow layout only'),
      T('~ 지표 칩: 사람 확인 20개 · 상담원 시간 4시간 · 잘못된 환불 0번', '~ Metric chips: 20 checked · 4 h staff time · 0 wrong refunds'),
    ],
    metrics: chips({ gate: 'refund', tone: 'good' }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_A),
        window: windowStrip({ c: A, upTo: 'call', fills: M.s6.fills, mark: AWAITING, markAfterFill: true, markAfter: M.s6.checkId }),
        model,
        ...tools,
        staff,
        answer: preset(M.s6.live),
        panel: gateTallPanel,
      },
      links: M.s6.links,
      flows: M.s6.flows,
    },
  },
  {
    short: T('보류', 'Held'),
    chapter: 'solution',
    title: T('확인 단계가 있으면 상담원이 규정에 어긋나는 환불을 막아요', "With a checkpoint, our support team stops the refund the policy doesn't cover"),
    body: [
      T(
        `확인 단계가 있었다면 첫 고객의 도구 호출은 상담원 화면에 올라갔을 거예요. 화면에는 도구 호출과 함께 고객의 말과 환불 규정이 있어요. 도구 호출만 보면 기한 안에 들어온 평범한 환불 요청이에요. 그런데 고객이 쓴 글에는 ${q(WORN).ko}라는 말이 있어요.`,
        `With a checkpoint, the first customer's call would have gone to the support team's screen. The screen shows the call along with the customer's words and the refund policy. From the call alone, it looks like an ordinary refund within the deadline. The customer's words include ${q(WORN).en}.`,
      ),
      T(
        '상담원은 이 환불이 규정에 어긋난다고 보고 도구 호출을 보류해요. 보류한 도구 호출은 실행되지 않아요. 상담원은 고객에게 직접 연락해 규정을 안내해요.',
        'The support team sees the request is against policy and holds the call. A held call never runs. The support team then contacts the customer directly to explain the policy.',
      ),
      T(
        '확인 단계가 제 역할을 하려면 확인하는 사람이 도구 호출에서 빠진 내용까지 볼 수 있어야 해요. 그래서 상담원 화면에는 고객의 말과 규정이 함께 올라와요.',
        "For a checkpoint to work, the person checking has to see what the call left out. That's why the screen shows the customer's words and the policy too.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('화면에 도구 호출만 올리면 확인하는 사람도 모델과 같은 것을 놓쳐요.', 'If the screen showed the call alone, the person checking would miss the same thing the model missed.'),
    },
    forBuilders: T(
      `승인 화면에는 원래 대화와 관련 규정을 함께 보여 주세요. 거절하면 is_error인 tool_result에 사유를 넣어 모델이 고객에게 이어 답하게 하고, 누가 언제 승인하거나 거절했는지 기록하세요("${LIMITS_07.title.ko}").`,
      `Show the original conversation and the relevant policy on the approval screen. On a rejection, put the reason in a tool_result with is_error so the model can follow up with the customer, and log who approved or rejected what and when ("${LIMITS_07.title.en}").`,
    ),
    changes: [
      T('- 휴대폰과 그 선들, 말풍선 둘', '- The phone and its lines, and both bubbles'),
      T(`~ 도구 호출 구간의 표시: ${HELD.ko}`, `~ The tag on the tool call: ${HELD.en}`),
      T(`~ 띠 → ${STAFF.ko} 선: 흐름 없이`, '~ The strip → support team line: with nothing moving'),
      T('+ 표: 상담원 화면(도구 호출 · 고객의 말 · 규정 · 상담원)', "+ Table: support team's screen (tool call · customer said · policy · support team)"),
    ],
    metrics: chips({ gate: 'refund' }),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'call', mark: HELD }), model, ...tools, staff, panel: staffPanel },
      links: { read: readLink, check, fillCall: fillCallMarked },
      flows: [],
    },
  },
  {
    short: T('기다림', 'The wait'),
    chapter: 'tradeoff',
    title: T(`규정에 맞는 환불도 ${CHECK_MINUTES}분쯤 기다려야 해요`, `A valid refund waits about ${CHECK_MINUTES} minutes too`),
    body: [
      T(
        `다른 고객이 같은 시각에 물었다면 어떨지 볼게요. <b>${q(QUESTION_B).ko}</b> ${shortDay(B.dates.received).ko}에 받았으니 기한은 ${shortDay(B.dates.deadline).ko}까지이고, 규정에도 맞아요.`,
        `Now suppose another customer asked at the same time: <b>${q(QUESTION_B).en}</b> Received on December ${B.dates.received}, the sneakers are within the December ${B.dates.deadline} deadline, and the request is within policy.`,
      ),
      T(
        `이 도구 호출도 확인 단계에서 멈춰요. 상담원이 확인하기까지 평균 ${CHECK_MINUTES}분이 걸리고, 그동안 고객은 정해 둔 글을 받고 기다려요. 상담원이 확인하면 챗봇이 도구 호출을 실행하고, ${s1(WAIT.b.afterOk)}초 뒤 이 답이 다 나가요. <b>${q(ANSWER_B).ko}</b> 그림에서는 ${CHECK_MINUTES}분을 짧게 줄였어요.`,
        `This call stops at the checkpoint too. It takes ${CHECK_MINUTES} minutes on average until our support team has checked it, and meanwhile the customer reads the preset message and waits. Once the support team gives the OK, the chatbot runs the call, and ${s1(WAIT.b.afterOk)} seconds later this whole answer is out: <b>${q(ANSWER_B).en}</b> The picture shortens the ${CHECK_MINUTES} minutes.`,
      ),
      T(
        `확인 단계가 없었다면 ${s1(WAIT.b.straight)}초에 끝났을 일이에요. 확인 단계의 대가는 기다림이에요. 규정에 맞는 환불도 ${CHECK_MINUTES}분쯤 기다려야 해요. 상담원은 한 주에 도구 호출 ${WEEK_CALLS.refund}개를 확인하는 데 ${gateCounts('refund').hours}시간을 써요.`,
        `Without the checkpoint, it would have taken ${s1(WAIT.b.straight)} seconds. The checkpoint's trade-off is the wait: a valid refund waits about ${CHECK_MINUTES} minutes too. On the support team's side, checking ${WEEK_CALLS.refund} calls a week takes ${gateCounts('refund').hours} hours.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(
        `정해 둔 글이 ${s1(WAIT.b.preset)}초 만에 나가서, 고객은 무엇을 기다리는지 알 수 있어요.`,
        `The preset message goes out in ${s1(WAIT.b.preset)} seconds, so the customer can see what the wait is for.`,
      ),
    },
    forBuilders: T(
      '승인 대기 시간의 목표를 정하세요. 금액이 작거나, 기한이 넉넉하거나, 처음 하는 환불처럼 위험이 낮은 요청은 자동으로 승인하는 규칙을 둘 수도 있어요. 그 규칙도 평가 세트로 재세요. 승인을 기다리는 동안 대화 상태가 사라지지 않게 저장하세요.',
      'Set a target for approval wait time, and consider rules that auto-approve low-risk requests (small amounts, plenty of time left, a first refund). Measure those rules with an eval set too. Persist the conversation state so it survives the wait.',
    ),
    changes: [
      T('- 표 "상담원 화면", 표시 "보류"', '- The table "Support team\'s screen", and the tag "Held"'),
      T('+ 휴대폰 → 띠: 질문, 말풍선: 다른 고객의 질문(넓은 배치에만)', "+ Phone → strip: question, and a bubble: another customer's question (wide layout only)"),
      T(
        `~ 띠: 질문 ${B.question} · 도구 호출 ${TK.call} · 도구 결과 ${B.result} · 답 ${B.answer}, 이름표 ${TK.tag}×5, 모두 ${TOTAL.b}토큰`,
        `~ The strip: question ${B.question} · tool call ${TK.call} · tool result ${B.result} · answer ${B.answer}, tags ${TK.tag}×5, ${TOTAL.b} tokens in all`,
      ),
      T(`+ ${STAFF.ko} → 도구: 실행, 도구 결과 · 이어 쓰기 · 답 토큰`, '+ Support team → tools: run, and tool result · continues · answer tokens'),
      T('+ 표: 기다림(확인 단계가 없으면 · 정해 둔 글 · 답이 다 나가기까지)', '+ Table: the wait (no checkpoint · preset message · full answer)'),
    ],
    metrics: chips({ gate: 'refund' }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_B),
        window: windowStrip({ c: B, upTo: 'answer', fills: M.s8.fills }),
        model,
        ...tools,
        staff,
        panel: waitPanel,
      },
      // 8단계는 확인, 실행, 도구 결과, 이어 쓰기가 한 장면에 있어서, 넓은 배치에서는 읽기 이름을 빼 실행과 도구 결과의 이름이 들어갈 자리를 만든다
      links: { ...M.s8.links, read: { ...readLink, labelOnly: 'tall' } },
      flows: M.s8.flows,
    },
  },
  {
    short: T('확인 단계 위치', 'Where to check'),
    chapter: 'tradeoff',
    title: T('확인 단계를 어디에 둘지 골라 봐요', 'Choose where the checkpoint goes'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 확인 단계를 둘 곳을 고를 수 있어요. 처음은 운영자가 고른 ${GATE_OPTIONS.refund.ko}이에요. 그림은 다시 첫 고객의 질문이에요.`,
        `Use the control below the picture to choose where the checkpoint goes. It starts in front of ${NAME.refund.name.en}, as the owner chose. The picture is back to the first customer's question.`,
      ),
      T(
        `확인 단계가 없으면 도구 호출 ${WEEK_CALLS.total}개가 모두 바로 실행되고, 한 주에 한 번쯤 규정에 어긋나는 환불이 나가요. 모든 도구 앞에 두면 배송을 묻는 질문도 ${CHECK_MINUTES}분쯤 기다려야 하고, 상담원은 한 주에 도구 호출 ${WEEK_CALLS.total}개를 확인하느라 ${gateCounts('all').hours}시간을 써요.`,
        `With no checkpoint, all ${WEEK_CALLS.total} calls run straight away, and about one refund a week goes out against policy. With one in front of every tool, even a delivery question waits about ${CHECK_MINUTES} minutes, and our support team spends ${gateCounts('all').hours} hours a week checking ${WEEK_CALLS.total} calls.`,
      ),
      T(
        `그 가운데 ${WEEK_CALLS.lookup}개는 실행해도 바뀌는 것이 없는 도구 호출이에요. 이런 도구 호출까지 하나하나 확인하다 보면 상담원은 환불 도구 호출도 제대로 살피지 않고 확인을 누르기 쉬워요. 그러면 확인 단계가 있어도 규정에 어긋나는 환불이 나갈 수 있어요. ${NAME.refund.name.ko} 앞에만 두면 상담원은 한 주에 ${WEEK_CALLS.refund}개를 ${gateCounts('refund').hours}시간 동안 살펴볼 수 있어요.`,
        `Of those, ${WEEK_CALLS.lookup} are calls that change nothing. Going through calls like these one by one, the support team can easily start pressing OK without really looking, even on refunds. Then a refund against policy can go out even with a checkpoint. With the checkpoint in front of ${NAME.refund.name.en} alone, the support team has ${WEEK_CALLS.refund} calls and ${gateCounts('refund').hours} hours a week to look at them.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('도구를 더할 때마다 되돌릴 수 있는 일인지 따져 보면, 확인 단계를 어디에 둘지 정하기 쉬워요.', 'Each time a tool is added, asking whether its work can be undone shows where a checkpoint belongs.'),
    },
    forBuilders: T(
      '승인 피로(approval fatigue)를 막으려면 승인 대상은 좁게 두고, 자동으로 실행한 요청은 표본을 뽑아 나중에 점검하세요. 승인 비율이 100%에 가까우면 사람이 내용을 보지 않고 누르고 있다는 신호예요.',
      'To avoid approval fatigue, keep the set of approvals narrow, and audit a sample of auto-run requests afterward. An approval rate near 100% is a sign people are approving without looking.',
    ),
    changes: [
      T('- 다른 고객의 질문, 표 "기다림"', "- The other customer's question, and the table \"The wait\""),
      T(
        `+ 직접 해 보기: ${GATE_LABEL.ko}(${GATE_OPTIONS.none.ko} · ${GATE_OPTIONS.refund.ko} · ${GATE_OPTIONS.all.ko}, 처음 ${GATE_OPTIONS.refund.ko})`,
        `+ Control: checkpoint (${GATE_OPTIONS.none.en} · ${GATE_OPTIONS.refund.en} · ${GATE_OPTIONS.all.en}, starting at ${GATE_OPTIONS.refund.en})`,
      ),
      T('+ 말풍선: 첫 고객의 질문(넓은 배치에만)', "+ A bubble: the first customer's question (wide layout only)"),
      T('+ 표: 고른 위치의 결과(확인할 도구 · 배송 질문의 기다림 · 첫 고객의 환불)', "+ Table: behind the checkpoint (tools · delivery question wait · first customer's refund)"),
      T('~ 띠 · 선 · 표 · 지표 칩: 고른 값에 따라 바뀜', '~ Strip, lines, table and metric chips: follow the chosen value'),
    ],
    control: {
      type: 'choice',
      id: 'gate',
      label: GATE_LABEL,
      options: (['none', 'refund', 'all'] as const).map((v) => ({ value: v, label: GATE_OPTIONS[v] })),
      initial: 'refund',
    },
    view: gateView,
    ...(() => {
      const v = gateView('refund')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('어디까지 맡길까', 'How much to hand over'),
    body: [
      T(
        `정리해 볼게요. 첫 고객의 ${NAME.refund.name.ko} 도구 호출에는 규정의 조건 하나가 빠져 있었어요. 도구는 도구 호출에 적힌 값만 받으니, 기한만 확인하고 환불했어요.`,
        `To sum up, the first customer's ${NAME.refund.name.en} call left out one condition of the policy. The tool takes only the values in the call, so it counted the deadline and sent the refund.`,
      ),
      T(
        `테스트 질문으로 재 보니 도구 호출은 스무 번에 열아홉 번 맞았고, 틀린 도구 호출도 겉모습은 맞는 것과 같았어요. 찾아보는 도구는 잘못 호출해도 쇼핑몰에서 바뀌는 것이 없어요. 하지만 이 쇼핑몰에서 한번 나간 환불은 되돌릴 수 없어요.`,
        "Measured with test questions, calls were right 19 times in 20, and the wrong one looked like the right ones. A wrong lookup changes nothing in the shop. In this shop, a refund can't be taken back once it's sent.",
      ),
      T(
        `그래서 운영자는 ${NAME.refund.name.ko} 앞에만 확인 단계를 뒀어요. 상담원은 고객의 말과 규정을 함께 보고 규정에 어긋나는 환불을 막아요. 대신 규정에 맞는 환불도 ${CHECK_MINUTES}분쯤 기다려야 해요. 확인 단계를 모든 도구 앞에 두면 상담원이 제대로 살피지 않고 확인을 누르기 쉬워요. 그러면 확인 단계가 있어도 규정에 어긋나는 환불이 나갈 수 있어요.`,
        `So the owner put a checkpoint in front of ${NAME.refund.name.en} alone. Our support team sees the customer's words and the policy together and stops refunds against policy. The trade-off is that a valid refund waits about ${CHECK_MINUTES} minutes too. With a checkpoint in front of every tool, the support team can easily end up pressing OK without really looking, and then a refund against policy can go out anyway.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `챗봇이 무언가를 대신해 주겠다고 하면, 되돌릴 수 있는 일인지 먼저 살펴보세요. 누구나 과정은 이 레슨에서 끝나요. 도구마다 어디까지 맡길지 정하는 방법은 개발자 과정의 안전 모듈에서 이어서 다뤄요.`,
        `When a chatbot offers to do something for you, first check whether it can be undone. The Everyone path ends with this lesson. The Builders path picks this up in the Safety module.`,
      ),
    },
    forBuilders: T(
      `개발자 과정에서 이어서 다뤄요. 문서 속 지시로 모델이 도구를 쓰게 만드는 공격은 "${INJECTION.title.ko}"에서, 도구마다 권한과 승인을 두는 법은 "${GUARDRAILS.title.ko}"에서 볼 수 있어요. 승인 기록과 재시도, 한도는 "${LIMITS_07.title.ko}"에, 도구 호출이 맞는지 재는 법은 "${EVALS.title.ko}"에 있어요.`,
      `Next on the Builders path: attacks where instructions hidden in documents get the model to use tools are in "${INJECTION.title.en}," per-tool permissions and approvals in "${GUARDRAILS.title.en}," approval logs, retries and limits in "${LIMITS_07.title.en}," and measuring tool-call accuracy in "${EVALS.title.en}."`,
    ),
    changes: [
      T('- 직접 해 보기 · 휴대폰 · 말풍선 · 표 "고른 위치의 결과", 표시', '- The control, phone, bubble, the table "Behind the checkpoint", and the tag'),
      T(`~ 띠: 일곱 번째 단계와 같음(모두 ${TOTAL.aCall}토큰)`, `~ The strip: as in step 7 (${TOTAL.aCall} tokens in all)`),
      T('+ 표: 어디까지 맡길까(찾아보기 · 되돌릴 수 있음 · 되돌릴 수 없음 · 대가)', "+ Table: how much to hand over (lookups · can be undone · can't be undone · trade-off)"),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ c: A, upTo: 'call' }), model, ...tools, staff, panel: recap },
      links: { read: readLink, check, fillCall },
      flows: [],
    },
  },
]

export const howMuchToTrust: Lesson = {
  id: 'how-much-to-trust',
  title: T('어디까지 맡길까', 'How much to hand over'),
  summary: T(
    '챗봇이 규정에 어긋나는 환불을 바로 해 준 일을 따라가 보며, 도구 호출로 무언가가 바뀔 때 사람이 어디에서 확인하면 좋을지, 그 대가는 무엇인지 배워요.',
    'Watch a chatbot send a refund the policy does not cover, then see where a person should check when a call the model wrote changes something, and what you give up for that check.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'checked', label: T('사람 확인', 'Checked'), icon: 'user' },
    { id: 'staffTime', label: T('상담원 시간', 'Staff time'), icon: 'timer' },
    { id: 'wrong', label: T('잘못된 환불', 'Wrong refunds'), icon: 'alert' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    {
      text: T('바꾸는 도구도 도구 호출에 적힌 값만 받아서, 모델이 빠뜨린 조건은 확인하지 못한다는 것을 알아요', 'Know that a tool that changes things gets only the values in the call, so a condition the model left out never reaches it'),
      step: 3,
    },
    {
      text: T('맞아 보이는 도구 호출도 틀릴 수 있어서, 맞는 비율은 테스트 질문으로 재야 한다는 것을 알아요', 'Know that a call can look right and still be wrong, so test questions have to measure how often calls are right'),
      step: 4,
    },
    { text: T('잘못됐을 때 되돌릴 수 있는지에 따라 사람이 확인할 곳이 달라진다는 것을 설명할 수 있어요', 'Explain how whether a mistake can be undone decides where a person should check'), step: 5 },
    { text: T('확인 단계는 챗봇이 도구 호출을 실행하기 전에 멈추고 사람의 확인을 기다리는 곳이라는 것을 알아요', "Know that a checkpoint is where the chatbot stops before running a call and waits for a person's OK"), step: 6 },
    {
      text: T('확인 단계를 두면 기다리는 시간이 늘고, 모든 도구 앞에 두면 상담원이 제대로 살피지 않고 확인을 누르기 쉽다는 것을 알아요', 'Know that a checkpoint adds a wait, and that one in front of every tool makes it easy for the support team to press OK without really looking'),
      step: 9,
    },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_18 = { TOTAL, READ, WAIT, CHECK_PAUSE }
