// 16강: 에이전트란. 설계는 docs/lessons/16-what-is-an-agent.md(이야기·숫자·장면·10단계), 글은 docs/writing.md를 따른다.
// 15강과 같은 12월 11일 금요일 오후 3시, 다른 고객이 12월 4일에 산 운동화를 한 치수 큰 것으로 바꿀 수 있는지 묻는다.
// 운영자가 교환 확인 도구를 더했지만, 15강의 챗봇은 왕복을 2번까지만 해 두 번째 도구 호출을 실행하지 않고 정해 둔 글을 보냈다.
// 운영자가 챗봇의 규칙을 바꾸자 챗봇은 도구 호출을 실행해 도구 결과를 붙이고 다시 보내는 일을 모델이 답을 쓸 때까지 이어 간다. 이것이 에이전트다.
// 그 대가(처음부터 다시 읽기, 기다림), 질문과 실행마다 다른 왕복 수, 막힌 경우, 최대 왕복의 장단점을 차례로 본다.
// 숫자는 예시다. 토큰 수, 읽은 양, 왕복, 기다림, 날짜, 말풍선의 글은 lib/agent.ts에서 나온다
import type { BubbleEntity, Flow, Link, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { askBurst, fmt, packetsOf, s1, strip, T } from '../lib'
import {
  AGENT_TOKENS,
  AGENT_TOOLS,
  ANSWER_TEXT,
  type AgentRun,
  type AgentToolId,
  DATES_16,
  EXCHANGE_NOTE,
  LIMIT,
  LIMITS,
  type PlanId,
  PLANS,
  PRESET,
  QUESTION,
  RESULT_TEXT,
  runLimited,
  runOf,
  SIZE,
  STUCK_WAIT,
  type Write,
} from '../lib/agent'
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
import { CASES, waitOf } from '../lib/tools'
import { lessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const AT = TOOL_AT
const TK = AGENT_TOKENS
const HOW_MUCH = lessonMeta('how-much-to-trust')!
const NEXT_EVERYONE = lessonMeta('what-not-to-share')!
const NEXT_BUILDER = lessonMeta('structured-output')!
const MEMORY = lessonMeta('memory-compaction')!
const LIMITS_07 = lessonMeta('limits-retries-observability')!

// ── 이름 ──────────────────────────────────────────────────

/** 띠 위의 표시: 한도에서 실행하지 않은 도구 호출 */
export const NOT_RUN = T('실행 안 함', 'Not run')
/** 정해 둔 글 말풍선의 이름 줄 */
export const PRESET_NAME = T(`${CHATBOT.ko} · 정해 둔 글`, `${CHATBOT.en} · Preset message`)
/** 9단계 직접 해 보기 */
export const LIMIT_LABEL = T('최대 왕복', 'Max round trips')
export const ENDED = { answer: T('답', 'Answer'), limit: T('한도', 'Limit') } as const

/** 끝에 마침표가 없는 글(도구 결과)을 문장처럼 인용한다 */
const qd = (t: Text) => T(`"${t.ko}."`, `"${t.en}."`)
const tok = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const times = (n: number) => T(`${n}번`, `${n}`)

// ── 수 ────────────────────────────────────────────────────

const N = runOf({ plan: 'oneByOne' })
const BEFORE = runOf({ plan: 'oneByOne', limit: LIMIT.before })
const THIRD = runOf({ plan: 'oneByOne', limit: 3 })
const BOTH = runOf({ plan: 'both' })
const STUCK = runOf({ plan: 'stuck', limit: LIMIT.set })
const ONCE = runOf({ plan: 'onceStuck' })
const REFUND = runOf({ plan: 'refund' })
const DELIVERY = runOf({ plan: 'delivery' })
/** 15강의 수: 도구 없는 질문과 도구 호출 하나짜리 질문 */
const WAIT_15 = { none: waitOf(CASES.none), order: waitOf(CASES.order) }

// ── 지표 ──────────────────────────────────────────────────
// 왕복, 읽은 양, 기다림, 끝남(설계 4절). 나빠짐 표시는 6단계(장단점)의 왕복, 읽은 양, 기다림에만 붙인다. 지난 레슨의 도구 호출 하나와 비교한 대가다

type ChipOpts = { done?: boolean; bad?: boolean }
const chips = (r?: AgentRun, o: ChipOpts = {}): Metrics => {
  if (!r) return { trips: null, read: null, wait: null, end: null }
  const tone = o.bad ? { tone: 'bad' as const } : {}
  return {
    trips: { value: times(r.trips), ...tone },
    read: { value: tok(r.readTotal), ...tone },
    wait: o.done === false ? null : { value: secs(r.wait), ...tone },
    end: o.done === false ? null : { value: ENDED[r.endedBy] },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 15강의 이름표 띠에 왕복마다 챗봇 부분(도구 호출)과 도구 결과 부분(도구 결과)이 이어 붙는다. 구간 id는 왕복 번호로 붙인다(call-1, result-1 …).
// 도구 호출 둘을 한 번에 쓴 왕복은 call-2a, call-2b다. 쇼핑몰 안내 구간의 바닥 길이는 모든 단계, 값, 언어에서 같다(anchor).
// 띠가 15강보다 길어(8단계: 이름표 11, 작은 구간 13) 토큰당 길이를 15강보다 줄였다(설계 8절)

export const PER_TOKEN = { wide: 0.3, tall: 0.25 }
export const NOTES_LENGTH = { wide: TK.notes * PER_TOKEN.wide, tall: TK.notes * PER_TOKEN.tall }

type Round = { n: number; write: Write; executed: boolean }
/** 최대 왕복에서 자른 왕복들. 마지막 왕복의 도구 호출은 실행되지 않는다(한도) */
const roundsOf = ({ plan, limit }: { plan: PlanId; limit: number }): Round[] => {
  const p = PLANS[plan]
  const trips = runLimited({ plan: p, limit }).trips
  return Array.from({ length: trips }, (_, i) => {
    const write = p.writes[i] ?? p.repeat!
    return { n: i + 1, write, executed: write.kind === 'calls' && i < trips - 1 }
  })
}
/** 왕복 n의 도구 호출 구간 id들(둘이면 a, b) */
const callIds = (r: Round) => (r.write.kind === 'calls' ? (r.write.calls.length > 1 ? r.write.calls.map((_, j) => `${r.n}${'ab'[j]}`) : [`${r.n}`]) : [])

type MarkPlace = Pick<StripSegment, 'markSide' | 'markRow'>
/** 15강의 표시와 같은 자리: 넓은 배치는 왼쪽 세 줄 위, 좁은 배치는 오른쪽 한 줄 위 */
const MARK_AT: MarkPlace = { markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 3, tall: 1 } }
const MARK_END: MarkPlace = { markSide: { wide: 'right', tall: 'left' }, markRow: { wide: 1, tall: 1 } }

const windowStrip = ({
  plan,
  limit,
  stopped = false,
  fills = {},
  markPlace = MARK_AT,
  dense = true,
}: {
  plan: PlanId
  limit: number
  /** 마지막 도구 호출에 "실행 안 함" 표시를 단다(한도) */
  stopped?: boolean
  /** 구간 id → 그 구간을 채우는 흐름 id */
  fills?: Record<string, string>
  /** "실행 안 함" 표시의 자리(기본은 15강의 표시와 같다). 띠 끝의 도구 호출(8단계)은 선을 피하는 자리가 다르다 */
  markPlace?: MarkPlace
  /**
   * 이름표와 작은 구간을 줄인 띠(엔진 DENSE). 7단계만 끈다. 7단계는 도구 호출 둘과 도구 결과 둘이 나란히 붙어 선 끝 넷이 한 줄에 서는데,
   * 줄인 구간에서는 끝점이 서로 붙기 때문이다. 7단계 띠는 왕복이 셋이라 줄이지 않아도 8단계 띠보다 짧다
   */
  dense?: boolean
}): StripEntity => {
  const p = PLANS[plan]
  const fillOf = ({ id, tokens }: { id: string; tokens: number }) => (fills[id] ? { fill: { flow: fills[id], pieces: packetsOf(tokens) } } : {})
  const segs: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    { id: 'today', label: SEG_LABEL.today, size: TK.today, role: 'data' },
    { id: 'descriptions', label: SEG_LABEL.descriptions, size: TK.descriptions, role: 'system', tone: 'light' },
    tag('customer', 'user'),
    { id: 'question', label: SEG_LABEL.question, size: p.question, role: 'user' },
  ]
  const rounds = roundsOf({ plan, limit })
  for (const r of rounds) {
    segs.push(tag(`bot${r.n}`, 'model'))
    if (r.write.kind === 'answer') {
      segs.push({ id: 'answer', label: SEG_LABEL.answer, size: r.write.tokens, role: 'model', fadeIn: true, ...fillOf({ id: 'answer', tokens: r.write.tokens }) })
      continue
    }
    const w = r.write
    const ids = callIds(r)
    const last = r.n === rounds.length && !r.executed
    ids.forEach((id, j) =>
      segs.push({
        id: `call-${id}`,
        label: SEG_LABEL.call,
        size: TK.call,
        role: 'model',
        tone: 'light',
        fadeIn: true,
        ...fillOf({ id: `call-${id}`, tokens: TK.call }),
        // 다 쓰기 전에는 실행하지 않을지 아직 모르므로 표시는 도구 호출을 다 쓴 뒤에 나타난다(markAfterFill)
        ...(last && stopped && j === 0 ? { mark: NOT_RUN, ...markPlace, markAfterFill: true } : {}),
      } as StripSegment),
    )
    if (!r.executed) continue
    segs.push(tag(`res${r.n}`, 'tool'))
    ids.forEach((id, j) => segs.push({ id: `result-${id}`, label: SEG_LABEL.result, size: w.results[j], role: 'tool', fadeIn: true, ...fillOf({ id: `result-${id}`, tokens: w.results[j] }) }))
    if (r.n === rounds.length) segs.push(tag(`bot${r.n + 1}`, 'model'), emptyBot('next'))
  }
  return {
    ...strip({ name: WINDOW_NAME, segments: segs, at: AT.window, legendAt: AT.legend, unit: T('토큰', ' tokens') }),
    tagged: true,
    ...(dense ? { dense: true as const } : {}),
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 선과 흐름 ─────────────────────────────────────────────
// 한 장면에는 지금 왕복의 선만 둔다. 앞 왕복의 도구 호출과 도구 결과는 띠에 찬 구간으로 남는다.
// 도구 상자에 닿는 자리와 모델 지붕의 끝점은 장면 안의 차례(첫째, 둘째)로 정한다. 15강의 주문 조회, 재고 조회 자리와 같다

const SIDES: ToolSide[] = [
  { run: 0.15, result: 0.45 },
  { run: 0.6, result: 0.9 },
]
/**
 * 실행 선이 떠나는 자리와 도구 결과 선이 닿는 자리(구간 비율). 구간이 15강보다 짧아, 사이의 이름표를 두고 서로 먼 쪽에 둔다.
 * 도구 호출 둘(7단계 2a, 2b)은 선 끝 넷이 한 줄에 서므로 고르게 벌린다. 좁은 배치(runTall, resultTall)는 도구 호출 쓰기와 이어 쓰기 다리가
 * 도구 결과 구간의 뒤쪽 위로 내려와 그 자리의 화살촉을 덮으므로, 실행 선과 도구 결과 선을 구간 앞쪽으로 모은다.
 * fill: 도구 호출 쓰기 선이 닿는 자리. 한 장면에 둘이 함께 그려질 때(1단계) 한 점에 엉키지 않도록 실행 선이 떠나는 자리(0.2)와 떼어 둔다.
 * 도구 호출 둘은 쓰기 선 하나가 앞 구간의 끝(0.85)에 닿는다
 */
const RUN_AT = { one: { run: 0.2, result: 0.8, fill: 0.75 }, two: { run: [0.15, 0.6], result: [0.5, 0.9], runTall: [0.15, 0.3], resultTall: [0.15, 0.5], fill: 0.85 } }
/**
 * 다리 높이. 넓은 배치의 실행 선은 15강(90)보다 높이 올라, 띠 위 왼쪽의 이름 자리가 이어 쓰기, 도구 호출 쓰기 다리에서 떨어진다
 * (90이면 실행 이름이 822, 662, 654, 600 화면에서 들어갈 자리가 없었다). 채우기 다리는 낮춰(40 → 20) 그 자리를 비운다.
 * 표시(실행 안 함)가 선 장면(1단계, 9단계 2, 3번)은 표시가 실행 선 위 세 줄에 서므로 실행 선을 15강 높이(90)로 두고(130이면 표시가 선을 덮고,
 * 40이면 9단계 3번에서 실행 선의 내려오는 마디가 도구 결과 선의 화살촉을 덮었다), 채우기 다리도 15강 높이(40) 그대로 둔다
 */
const RUN_OVER = { wide: 130, tall: 80 }
const RUN_OVER_MARKED = { wide: 90, tall: 80 }
const FILL_OVER = { wide: 20, tall: 8 }
const FILL_OVER_MARKED = { wide: 40, tall: 8 }
/**
 * 8단계: 실행하지 않은 도구 호출에 쓰기 선이 닿는 자리와 다리 높이. 넓은 배치는 표시가 구간 오른쪽 한 줄 위에 서서 선을 구간 앞 끝(0.05)에
 * 낮은 다리로 닿게 한다. 좁은 배치는 표시가 왼쪽에 서므로 선을 구간 뒤쪽(0.85)에 닿게 해 표시의 세로줄과 화살촉을 떼고, 다리를 조금 올려
 * 띠 위를 낮게 스치지 않게 한다
 */
const STOP_AT = { wide: 0.05, tall: 0.85 }
const STOP_OVER = { wide: 12, tall: 24 }
const CALL_FROM = [
  { roof: 0.6, across: 0.25 },
  { roof: 0.9, across: 0.3 },
]

type Motion = { flows: Flow[]; links: Record<string, Link>; fills: Record<string, string>; live?: NonNullable<BubbleEntity['live']>; answered: boolean }

/**
 * 한 경우를 최대 왕복에서 잘라, from 왕복부터 흘린다. phase: 'ask'(질문부터), 'read'(그 왕복의 읽기부터), 'run'(그 왕복의 도구 호출은 이미 썼고
 * 실행부터). 도구 호출이면 채우기 → 실행 → (도구 실행 시간) → 도구 결과 → 다음 왕복의 읽기, 답이면 채우기와 쓰기, 한도면 채우기에서 멈춘다
 */
const motionOf = ({
  plan,
  limit,
  key,
  from,
  phase,
  toPhone = true,
  stopped = false,
  stopAt,
}: {
  plan: PlanId
  limit: number
  key: string
  from: number
  phase: 'ask' | 'read' | 'run'
  toPhone?: boolean
  /** 최대 왕복에서 멈춘 장면(표시 "실행 안 함"이 실행 선 위에 선다): 실행 선과 채우기 다리를 15강 높이로 둔다 */
  stopped?: boolean
  /** 실행하지 않은 도구 호출에 채우기 선이 닿는 자리. 8단계는 표시가 오른쪽에 서서 선을 구간 앞 끝(0.05)에 낮은 다리로 닿게 한다 */
  stopAt?: { wide: number; tall: number }
}): Motion => {
  const reads = runLimited({ plan: PLANS[plan], limit }).reads
  const rounds = roundsOf({ plan, limit })
  const flows: Flow[] = []
  const fills: Record<string, string> = {}
  const runs: Record<string, Link> = {}
  const fillLinks: Record<string, Link> = {}
  let answerLink: Link | undefined
  let prev: Flow['after'] | undefined
  let live: Motion['live']
  let answered = false
  let fillIndex = 0
  let sideIndex = 0
  const head: Record<string, Link> = {}
  if (phase === 'ask') {
    flows.push(askBurst(4))
    head.ask = askLink
    prev = 'ask'
  }
  for (const r of rounds.slice(from - 1)) {
    const skipRead = r.n === from && phase === 'run'
    if (!skipRead) {
      const id = `read${r.n}-${key}`
      flows.push(burst({ id, route: 'read', kind: 'prompt', count: readCount(reads[r.n - 1]), gap: 6, ...(prev !== undefined ? { after: prev } : {}) }))
      head.read = readLink
      prev = id
      if (r.write.kind === 'answer') {
        const n = packetsOf(r.write.tokens)
        const fid = `answer-${key}`
        flows.push(burst({ id: fid, route: 'fillAnswer', kind: 'token', count: n, after: id }))
        if (toPhone) flows.push(burst({ id: `write-${key}`, route: 'write', kind: 'token', count: n, after: id }))
        fills.answer = fid
        answerLink = { ...answerLinkTo(), shortLabel: undefined, over: FILL_OVER }
        live = { flow: fid, from: 0, over: n }
        answered = true
        break
      }
      // 도구 호출 둘(7단계)은 도구 호출 쓰기 선 하나로 잇는다: 모델이 한 번에 이어 쓴 두 도구 호출이 같은 선을 지나 차례로 구간을 채운다.
      // 선이 둘이면 좁은 배치에서 실행, 도구 결과, 이어 쓰기와 함께 일곱 선이 띠 위 좁은 자리에 엉켰다
      const ids = callIds(r)
      const shared = ids.length > 1 ? `fillCall-${ids[0]}` : undefined
      for (const cid of ids) {
        const fid = `call${cid}-${key}`
        const route = shared ?? `fillCall-${cid}`
        flows.push(burst({ id: fid, route, kind: 'token', count: packetsOf(TK.call), after: prev as string }))
        fills[`call-${cid}`] = fid
        prev = fid
        if (fillLinks[route]) continue
        const at = shared ? RUN_AT.two.fill : !r.executed ? stopAt?.wide : RUN_AT.one.fill
        const fill = { ...callLinkTo({ segment: `call-${cid}`, from: CALL_FROM[fillIndex++ % CALL_FROM.length], ...(at !== undefined ? { at } : {}) }), over: stopped ? FILL_OVER_MARKED : FILL_OVER }
        // 표시 라벨, 세로줄과 선이 겹치지 않도록 표시가 선 구간(8단계)은 STOP_AT, STOP_OVER를 쓴다
        fillLinks[route] =
          !r.executed && stopAt !== undefined
            ? { ...fill, toAnchor: { wide: { segment: `call-${cid}`, at: stopAt.wide, across: 0.2 }, tall: { segment: `call-${cid}`, at: stopAt.tall, across: 0.2 } }, over: STOP_OVER }
            : fill
      }
      if (!r.executed) {
        // 한도: 실행하지 않는다. 정해 둔 글은 도구 호출을 다 쓴 뒤 한꺼번에 나타난다
        live = { flow: prev as string, from: 0, over: packetsOf(TK.call), whole: true }
        break
      }
    }
    if (r.write.kind !== 'calls') break
    const w = r.write
    const resultIds: string[] = []
    callIds(r).forEach((cid, j) => {
      const runId = `run${cid}-${key}`
      const resId = `result${cid}-${key}`
      const side = SIDES[sideIndex++ % SIDES.length]
      flows.push(burst({ id: runId, route: `run-${cid}`, kind: 'call', count: 1, ...(prev !== undefined ? { after: prev } : {}) }))
      flows.push(burst({ id: resId, route: `result-${cid}`, kind: 'result', count: packetsOf(w.results[j]), after: runId, delay: w.none ? w.run : AGENT_TOOLS[w.calls[j]].run }))
      const two = w.calls.length > 1
      const run = { ...runLinkTo({ segment: `call-${cid}`, side, at: two ? RUN_AT.two.run[j] : RUN_AT.one.run }), over: stopped ? RUN_OVER_MARKED : RUN_OVER }
      runs[`run-${cid}`] = two
        ? { ...run, fromAnchor: { wide: { segment: `call-${cid}`, at: RUN_AT.two.run[j], across: 1 }, tall: { segment: `call-${cid}`, at: RUN_AT.two.runTall[j], across: 1 } } }
        : run
      const result = { ...resultLinkTo({ segment: `result-${cid}`, side, at: two ? RUN_AT.two.result[j] : RUN_AT.one.result }), shortLabel: undefined }
      // 좁은 배치의 도구 호출 둘(7단계): 도구 호출 쓰기와 이어 쓰기 다리가 도구 결과 구간 위로 내려오므로 도구 결과 선의 끝을 그 다리 밖으로 옮긴다
      runs[`result-${cid}`] = two
        ? { ...result, toAnchor: { wide: { segment: `result-${cid}`, at: RUN_AT.two.result[j], across: 1 }, tall: { segment: `result-${cid}`, at: RUN_AT.two.resultTall[j], across: 1 } } }
        : result
      resultIds.push(resId)
    })
    prev = resultIds.length > 1 ? resultIds : resultIds[0]
  }
  // 그리는 순서 = 넣은 순서(15강과 같다): 질문, 읽기 → 실행, 도구 결과 → 이어 쓰기 → 도구 호출 쓰기 → 답 토큰
  const links: Record<string, Link> = { ...head, ...runs, ...(answerLink ? { fillAnswer: answerLink } : {}), ...fillLinks, ...(answered && toPhone ? { write: writeLink } : {}) }
  return { flows, links, fills, live, answered }
}

/** 운영자가 정해 둔 글(모델이 쓴 글이 아니라서 모델에서 휴대폰으로 가는 선이 없다) */
const preset = (live?: BubbleEntity['live']) => reply({ text: PRESET, name: PRESET_NAME, ...(live ? { live } : {}) })
const answerBubble = (live?: BubbleEntity['live']) => reply({ text: ANSWER_TEXT, ...(live ? { live } : {}) })

// ── 카드 ──────────────────────────────────────────────────

const toolName = (t: AgentToolId) => AGENT_TOOLS[t].name
const arrow = ({ to, from }: { to: Text; from: Text }) => T(`${to.ko} ← ${from.ko}`, `${to.en} ← ${from.en}`)
const RECEIVED_NAME = T('받은 날', 'Delivery date')
const SIZE_NAME = T('사이즈', 'size')

/** 2단계: 답에 필요한 것과 그것이 나오는 도구 */
const needsPanel = panel({
  title: T('답에 필요한 것', 'What the answer needs'),
  lines: [
    word(T('산 사이즈', 'Size bought'), toolName('order')),
    word(RECEIVED_NAME, toolName('order')),
    word(T('교환 기한', 'Deadline'), arrow({ to: toolName('exchange'), from: T('받은 날', 'date') }), true),
    word(T(`${SIZE.wanted} 재고`, `Size ${SIZE.wanted} stock`), arrow({ to: toolName('stock'), from: SIZE_NAME }), true),
  ],
  width: { wide: 330, tall: 374 },
})

/** 5단계: 왕복마다 읽은 글과 쓴 것 */
const perTripPanel = panel({
  title: T('왕복마다', 'Each round trip'),
  lines: N.reads.map((read, i) => {
    const r = roundsOf({ plan: 'oneByOne', limit: 99 })[i]
    const wrote = r.write.kind === 'answer' ? T('답', 'Answer') : toolName(r.write.calls[0])
    return word(T(`왕복 ${i + 1}`, `Round trip ${i + 1}`), T(`${fmt(read)}토큰 → ${wrote.ko}`, `${fmt(read)} → ${wrote.en}`), r.write.kind === 'answer')
  }),
})

/** 6단계: 기다림 내역 */
const waitPanel = panel({
  title: T('기다림 내역', 'Where the wait went'),
  lines: [
    word(T(`읽기 ${N.trips}번`, `Read ×${N.trips}`), secs(N.parts.read), true),
    word(T(`도구 호출 쓰기 ${N.calls}개`, `Write ${N.calls} calls`), secs(N.parts.call)),
    word(T('도구 실행', 'Run the tools'), secs(N.parts.run)),
    word(T('답 쓰기', 'Write the answer'), secs(N.parts.answer)),
  ],
})

/** 7단계: 질문마다 */
const plural = ({ n, one, many }: { n: number; one: string; many: string }) => `${n} ${n === 1 ? one : many}`
const tripWait = (r: AgentRun) => T(`왕복 ${r.trips}번 · ${s1(r.wait)}초`, `${plural({ n: r.trips, one: 'round trip', many: 'round trips' })} · ${s1(r.wait)} s`)
const byQuestionPanel = panel({
  title: T('질문마다', 'By question'),
  lines: [
    word(T('환불 기간', 'Return window'), tripWait(REFUND)),
    word(T('주문 도착', 'Delivery question'), tripWait(DELIVERY)),
    word(T('교환 · 하나씩', 'One at a time'), tripWait(N)),
    word(T('교환 · 둘을 한 번에', 'Both at once'), tripWait(BOTH), true),
  ],
  width: { wide: 270, tall: 330 },
})
/** 도구 호출 둘의 실행 선과 도구 결과 선이 도구 상자 오른쪽으로 더 나가므로, 넓은 배치에서 7단계 표는 말풍선 자리(조금 오른쪽)에 둔다 */
const BY_QUESTION_AT = { wide: AT.answer.wide, tall: AT.panel.tall }

/** 9단계 표 "막혔다면": 한 번 막혔다가 다시 실행해 응답한 실행(왕복 다섯이 필요하다)과 계속 막힌 실행 */
const endWait = (r: AgentRun) => T(`${ENDED[r.endedBy].ko} · ${s1(r.wait)}초`, `${ENDED[r.endedBy].en} · ${s1(r.wait)} s`)
const stuckPanel = (limit: number) =>
  panel({
    title: T('막혔다면', 'If it got stuck'),
    lines: [word(T('한 번 막히면', 'Stuck once'), endWait(runOf({ plan: 'onceStuck', limit }))), word(T('계속 막히면', 'Stuck every time'), endWait(runOf({ plan: 'stuck', limit })), true)],
  })

/** 10단계 요약표 */
const recap = panel({
  title: T('에이전트', 'Agents'),
  lines: [
    word(T('왕복', 'Round trips'), T('도구 호출 → 실행 → 붙이기', 'Call → run → add')),
    word(T('끝', 'Ends'), T('답, 또는 최대 왕복', 'Answer or max round trips')),
    word(T('대가', 'Trade-off'), T('왕복마다 처음부터 읽기', 'Rereads every trip'), true),
    word(T('기다림', 'Wait'), T(`${s1(WAIT_15.order)}초 → ${s1(N.wait)}초`, `${s1(WAIT_15.order)} s → ${s1(N.wait)} s`), true),
    word(LIMIT_LABEL, T('낮으면 멈춤 · 높으면 오래 막힘', 'Low cuts, high stalls')),
  ],
  width: { wide: 330, tall: 330 },
})

/** 9단계의 표 자리: 넓은 배치는 말풍선 아래, 좁은 배치는 말풍선 아래 줄 */
const STUCK_AT = { wide: [7.4, 5.6] as [number, number], tall: [0.12, 7.2] as [number, number] }

// ── 9단계: 최대 왕복 고르기 ───────────────────────────────

export const limitView = (value: ControlValue) => {
  const limit = (LIMITS as readonly number[]).includes(Number(value)) ? Number(value) : LIMIT.set
  const r = runOf({ plan: 'oneByOne', limit })
  const key = `l${limit}`
  // 마지막 왕복만 흘린다: 그 앞 왕복의 실행부터(한도 2, 3은 마지막 도구 호출을 쓰고 멈추고, 4 이상은 재고 조회의 실행 → 답)
  const m = motionOf({ plan: 'oneByOne', limit, key, from: r.trips - 1, phase: 'run', stopped: r.endedBy === 'limit' })
  const scene: Scene = {
    entities: {
      phone,
      window: windowStrip({ plan: 'oneByOne', limit, stopped: r.endedBy === 'limit', fills: m.fills }),
      model,
      ...tools,
      // 말풍선과 "막혔다면" 표를 함께 쌓으면 그림이 0.5배보다 작아지므로 좁은 배치에는 말풍선을 두지 않는다. 답인지 한도인지는 끝남 칩에서 알 수 있다
      answer: { ...(r.endedBy === 'answer' ? answerBubble(m.live) : preset(m.live)), only: 'wide' },
      panel: { ...stuckPanel(limit), at: STUCK_AT },
    },
    links: m.links,
    flows: m.flows,
  }
  const once = runOf({ plan: 'onceStuck', limit })
  const stuck = runOf({ plan: 'stuck', limit })
  const announce = T(
    `최대 왕복 ${limit}번. 왕복 ${r.trips}번, 기다림 ${s1(r.wait)}초, 끝남 ${ENDED[r.endedBy].ko}. 한 번 막히면 ${ENDED[once.endedBy].ko} ${s1(once.wait)}초, 계속 막히면 ${ENDED[stuck.endedBy].ko} ${s1(stuck.wait)}초.`,
    `Max round trips: ${limit}. ${plural({ n: r.trips, one: 'round trip', many: 'round trips' })}, ${s1(r.wait)} s wait, ended by ${ENDED[r.endedBy].en.toLowerCase()}. Stuck once: ${ENDED[once.endedBy].en.toLowerCase()}, ${s1(once.wait)} s. Stuck every time: ${ENDED[stuck.endedBy].en.toLowerCase()}, ${s1(stuck.wait)} s.`,
  )
  return { scene, metrics: chips(r), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const M = {
  s1: motionOf({ plan: 'oneByOne', limit: LIMIT.before, key: 's1', from: 1, phase: 'ask', stopped: true }),
  s3: motionOf({ plan: 'oneByOne', limit: 3, key: 's3', from: 2, phase: 'run' }),
  s4: motionOf({ plan: 'oneByOne', limit: LIMIT.set, key: 's4', from: 3, phase: 'run' }),
  s7: motionOf({ plan: 'both', limit: LIMIT.set, key: 's7', from: 2, phase: 'read', toPhone: false }),
  s8: motionOf({ plan: 'stuck', limit: LIMIT.set, key: 's8', from: 5, phase: 'read', stopped: true, stopAt: STOP_AT }),
}

const EX = AGENT_TOOLS.exchange
const R = RESULT_TEXT

const steps: Step[] = [
  {
    short: T('교환 문의', 'Exchange question'),
    chapter: 'problem',
    title: T('도구 호출 한 번으로는 답할 수 없어요', "One tool call can't finish this answer"),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 지난 레슨과 같은 12월 11일 금요일 오후 3시, 이번에는 다른 고객이 물었어요. <b>${q(QUESTION).ko}</b>`,
        `Back to the same online shop. At 3\u00a0p.m. on Friday, December 11, as in the last lesson, a different customer asked, <b>${q(QUESTION).en}</b>`,
      ),
      T(
        `운영자는 지난 레슨 뒤에 ${q(EX.name).ko} 도구를 하나 더 붙였어요. 받은 날과 상품으로 교환 기한과 교환한 횟수를 알려 주는 도구예요. 그림의 주황 상자에는 이제 도구가 셋이에요.`,
        `After the last lesson, the shop owner added one more tool, "${EX.name.en}." It gives the exchange deadline and how many exchanges were made, from the delivery date and item. The orange box in the picture now holds three tools.`,
      ),
      T(
        `모델은 먼저 주문 조회 도구를 호출했고, 챗봇이 실행해 도구 결과를 붙였어요. 모델은 늘어난 글을 다시 읽고, 이번에도 답을 쓰는 대신 교환 확인 도구를 호출했어요. 그런데 지난 레슨의 챗봇은 한 질문에 왕복을 ${LIMIT.before}번까지만 하게 만들어져 있었어요. 지난 레슨의 질문은 모두 그 안에서 끝났어요.`,
        `The model first wrote an Order lookup tool call, and the chatbot ran it and added the tool result. The model read the longer text again and, once more, wrote a tool call in place of an answer: an Exchange check. The chatbot from the last lesson was built to make at most ${LIMIT.before} round trips for one question. Every question in the last lesson ended within that.`,
      ),
      T(
        `그래서 챗봇은 두 번째 도구 호출을 실행하지 않고, 운영자가 미리 정해 둔 글을 보냈어요. <b>${q(PRESET).ko}</b> 이 글은 모델이 쓴 글이 아니에요. 그림 위의 칩 넷은 뒤에서 하나씩 볼게요. 숫자는 모두 설명을 위한 예시예요.`,
        `So the chatbot didn't run the second tool call and sent a message the owner had written ahead of time, <b>${q(PRESET).en}</b> The model didn't write that message. The four chips above the picture come up one by one later. All the numbers are examples.`,
      ),
    ],
    changes: [
      T(
        `+ 고객의 휴대폰(넓은 배치에만) · 모델 · 도구 상자(${toolName('order').ko} · ${toolName('exchange').ko} · ${toolName('stock').ko})`,
        `+ The customer's phone (wide layout only) · model · the tool box (${toolName('order').en} · ${toolName('exchange').en} · ${toolName('stock').en})`,
      ),
      T(
        `+ 띠: 설정 부분(쇼핑몰 안내 ${TK.notes} · 오늘 날짜 ${TK.today} · 도구 설명 ${TK.descriptions}) · 질문 ${TK.question} · 도구 호출 · 도구 결과 ${TK.results.order} · 도구 호출(실행 안 함), 이름표 ${TK.tag}×5, 모두 ${BEFORE.stripTotal}토큰`,
        `+ The strip: setup part (shop notes ${TK.notes} · today's date ${TK.today} · tool notes ${TK.descriptions}) · question ${TK.question} · tool call · tool result ${TK.results.order} · tool call (not run), tags ${TK.tag}×5, ${BEFORE.stripTotal} tokens in all`,
      ),
      T('+ 선: 질문 · 읽기 · 도구 호출 쓰기 · 실행 · 도구 결과', '+ Lines: question · read · writes the call · run · tool result'),
      T('+ 말풍선: 고객의 질문(넓은 배치에만) · 챗봇의 정해 둔 글', "+ Bubbles: the customer's question (wide layout only) · the chatbot's preset message"),
    ],
    metrics: chips(BEFORE),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION),
        window: windowStrip({ plan: 'oneByOne', limit: LIMIT.before, stopped: true, fills: M.s1.fills }),
        model,
        ...tools,
        answer: preset(M.s1.live),
      },
      links: M.s1.links,
      flows: M.s1.flows,
    },
  },
  {
    short: T('값이 오는 곳', 'Where values come from'),
    chapter: 'setup',
    title: T('다음 도구 호출에 넣을 값은 앞 도구 결과에 있어요', "The next tool call's values are in the last tool result"),
    body: [
      T(
        '이 질문에 답하려면 사실 네 가지가 필요해요. 고객이 산 사이즈, 받은 날, 교환 기한, 한 치수 큰 사이즈의 재고예요. 그림의 표에 각각 어느 도구에서 나오는지 적었어요.',
        'Answering this question takes four facts: the size the customer bought, the delivery date, the exchange deadline, and stock in one size up. The table shows which tool each one comes from.',
      ),
      T(
        `고객은 사이즈도 받은 날도 말하지 않았어요. 산 사이즈 ${SIZE.bought}과 받은 날 ${DATES_16.received.ko}은 둘 다 주문 조회의 도구 결과에 있어요. 그래서 교환 확인에 넣을 받은 날도, 재고 조회에 넣을 사이즈 ${SIZE.wanted}도 그 도구 결과를 읽어야 쓸 수 있어요.`,
        `The customer mentioned neither the size nor the delivery date. The size bought, ${SIZE.bought}, and the delivery date, ${DATES_16.received.en}, are both in the Order lookup tool result. The delivery date for the Exchange check tool call and size ${SIZE.wanted} for the Stock check tool call can only be written after reading that tool result.`,
      ),
      T(
        `교환 확인 도구의 설명에는 이렇게 적혀 있어요. <b>${q(EXCHANGE_NOTE).ko}</b> 기한은 도구가 계산해요. 열두 번째 레슨에서 본 대로 날짜 계산은 도구에 맡기는 쪽이 가장 확실해요.`,
        `The Exchange check description says, <b>${q(EXCHANGE_NOTE).en}</b> The tool counts the deadline. As the twelfth lesson showed, date math is safest left to a tool.`,
      ),
      T(
        '첫 도구 결과를 읽은 뒤에야 나머지 도구를 호출할 수 있으니 왕복은 적어도 세 번이에요. 이번에는 모델이 도구를 하나씩 호출해서 네 번이 됐어요.',
        'So the other tool calls can only come after the first tool result, which makes at least three round trips. This time the model wrote the tool calls one at a time, so it took four.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '지난 레슨의 "도착 + 재고" 질문에서는 모델이 도구 둘을 한 번에 호출했어요. 두 도구 호출에 넣을 값이 모두 질문에 있었거든요.',
        'For the "delivery + stock" question in the last lesson, the model wrote both tool calls at once. Both tool calls\' values were already in the question.',
      ),
    },
    forBuilders: T(
      '앞 tool_result의 값이 다음 tool_use의 인자로 들어가는 호출은 한 응답에 함께 담을 수 없어서 턴이 하나씩 늘어요. 서로 의존하지 않는 호출만 병렬 tool_use로 한 턴에 담을 수 있어요. 기한처럼 날짜나 규칙을 따지는 계산은 도구 코드에서 해요.',
      "A call whose input comes from an earlier tool_result can't be batched into the same response, so turns add up one after another. Only calls that don't wait on each other fit in one turn as parallel tool_use blocks. Keep date and policy math, like deadlines, in tool code.",
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 질문 · 도구 호출 쓰기 · 실행 · 도구 결과 선', '- The phone and bubbles, and the question, writes-the-call, run and tool result lines'),
      T(`+ 표: 답에 필요한 것(산 사이즈 · 받은 날 · 교환 기한 · ${SIZE.wanted} 재고와 각각이 나오는 도구)`, `+ Table: what the answer needs (size bought · delivery date · exchange deadline · size ${SIZE.wanted} stock, and the tool each comes from)`),
    ],
    metrics: chips(BEFORE),
    scene: {
      entities: { window: windowStrip({ plan: 'oneByOne', limit: LIMIT.before, stopped: true }), model, ...tools, panel: needsPanel },
      links: { read: readLinkLow },
      flows: [],
    },
  },
  {
    short: T('이어 가기', 'Keep going'),
    chapter: 'technique',
    title: T('챗봇이 도구 호출을 이어서 실행해요', 'The chatbot keeps running tool calls'),
    body: [
      T(
        '챗봇의 규칙은 지난 레슨과 같아요. 모델이 쓴 글이 도구 호출이면 챗봇은 그 도구를 실행해 도구 결과를 붙이고 다시 보내요. 운영자가 바꾼 것은 한도예요.',
        "The chatbot's rules are the same as in the last lesson. If what the model writes is a tool call, the chatbot runs that tool call, adds the tool result and sends everything again. What the shop owner changed is the limit.",
      ),
      T(
        `챗봇은 모델이 답을 쓸 때까지 이렇게 이어 가요. 왕복 사이에 사람이 끼어들지 않아요. 끝없이 이어지지 않도록 한 질문의 왕복 수에는 한도를 둬요. 이 한도를 이 레슨에서는 <span class="term">최대 왕복</span>이라고 부를게요. 지난 레슨의 챗봇은 최대 왕복이 ${LIMIT.before}번이었고, 운영자는 최대 왕복을 ${LIMIT.set}번으로 올렸어요.`,
        `The chatbot keeps this up until the model writes an answer. No person steps in between round trips. To keep it from going on forever, the owner also set a limit on round trips per question. This lesson calls that limit <span class="term">max round trips</span>. The chatbot in the last lesson had max round trips of ${LIMIT.before}, and the owner raised it to ${LIMIT.set}.`,
      ),
      T(
        `같은 질문을 다시 보내 보면 앞의 두 왕복은 첫 단계와 같아서, 그림은 두 번째 도구 호출을 실행하는 데서 시작해요. 챗봇이 교환 확인을 실행하자 ${s1(EX.run)}초 뒤에 도구 결과가 붙었어요. <b>${qd(R.exchange).ko}</b>`,
        `Send the same question again and the first two round trips go as in the first step, so the picture starts where the second tool call runs. The chatbot ran the Exchange check, and ${s1(EX.run)} seconds later the tool result was added, <b>${qd(R.exchange).en}</b>`,
      ),
      T(
        `모델은 늘어난 글 ${THIRD.reads[2]}토큰을 처음부터 다시 읽고 재고 조회 도구를 호출했어요. 넣은 사이즈는 한 치수 큰 ${SIZE.wanted}이고, 앞 도구 결과를 보고 쓴 값이에요. 그림에는 지금 왕복의 선만 그리고, 앞 왕복의 글은 띠에 남겨 뒀어요.`,
        `The model read the longer text, ${THIRD.reads[2]} tokens, again from the start and wrote a Stock check tool call for size ${SIZE.wanted}, one size up, a value from the earlier tool result. The picture draws only the lines of the current round trip and leaves the earlier round trips' text in the strip.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('챗봇의 규칙은 둘이에요. 모델이 쓴 글이 도구 호출이면 실행해서 도구 결과를 붙이고 다시 보내요. 답이면 고객에게 보내요.', 'The chatbot has two rules. For a tool call: run it, add the tool result and send again. For an answer: send it to the customer.'),
    },
    forBuilders: T(
      '에이전트 루프의 기본 구조예요. stop_reason이 tool_use인 동안 도구를 실행하고 tool_result를 붙여 다시 요청해요. 반복 횟수 상한(max turns)은 꼭 두세요. 에이전트 SDK에는 이 루프와 상한이 함께 들어 있어요.',
      'This is the skeleton of an agent loop: while stop_reason is tool_use, run the tools, append the tool_result blocks and call the API again. Always set a cap on iterations (max turns). Agent SDKs ship this loop with the cap built in.',
    ),
    changes: [
      T('- 표 "답에 필요한 것", 띠의 "실행 안 함" 표시', '- The table "What the answer needs", and the "Not run" mark on the strip'),
      T(`+ 띠: 교환 확인의 도구 결과 ${TK.results.exchange} · 재고 조회 도구 호출, 모두 ${THIRD.stripTotal}토큰`, `+ The strip: the Exchange check tool result (${TK.results.exchange}) and a Stock check tool call, ${THIRD.stripTotal} tokens in all`),
      T('+ 선: 실행 · 도구 결과 · 읽기 · 도구 호출 쓰기', '+ Lines: run · tool result · read · writes the call'),
      T('+ 고객의 휴대폰 · 질문(넓은 배치에만)', "+ The customer's phone and question (wide layout only)"),
      T(`~ 지표 칩: 왕복 ${THIRD.trips}번 · 읽은 양 ${fmt(THIRD.readTotal)}토큰 · 기다림 — · 끝남 —`, `~ Metric chips: ${THIRD.trips} round trips · ${fmt(THIRD.readTotal)} tokens read · wait — · ended by —`),
    ],
    metrics: chips(THIRD, { done: false }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION),
        window: windowStrip({ plan: 'oneByOne', limit: 3, fills: M.s3.fills }),
        model,
        ...tools,
      },
      links: M.s3.links,
      flows: M.s3.flows,
    },
  },
  {
    short: T('답이 나오면', 'Answer ends it'),
    chapter: 'solution',
    title: T('모델이 답을 쓰면 왕복이 끝나요', 'The round trips end when the model writes an answer'),
    body: [
      T(
        `챗봇이 재고 조회를 실행하자 ${s1(AGENT_TOOLS.stock.run)}초 뒤에 도구 결과가 붙었어요. <b>${qd(R.stock).ko}</b> 모델은 ${N.reads[3]}토큰을 처음부터 다시 읽고, 이번에는 빈 챗봇 부분에 답을 썼어요. <b>${q(ANSWER_TEXT).ko}</b>`,
        `The chatbot ran the Stock check, and ${s1(AGENT_TOOLS.stock.run)} seconds later the tool result was added, <b>${qd(R.stock).en}</b> The model read all ${N.reads[3]} tokens again and, this time, wrote an answer in the empty chatbot part, <b>${q(ANSWER_TEXT).en}</b>`,
      ),
      T(
        `챗봇은 지난 레슨에서 본 대로 형식을 보고 이 글이 답이라는 것을 알아봐요. 모델이 쓴 글이 답이면 챗봇은 그 답을 고객에게 보내고 멈춰요. 왕복 ${N.trips}번, 기다림 ${s1(N.wait)}초예요. 최대 왕복 ${LIMIT.set}번에 닿기 전에 끝났어요.`,
        `The chatbot recognizes this text as an answer from its shape, as in the last lesson. When the model writes an answer, the chatbot sends it to the customer and stops. That took ${N.trips} round trips and a ${s1(N.wait)}-second wait, and it ended before reaching max round trips of ${LIMIT.set}.`,
      ),
      T(
        '모델은 도구 결과에 적힌 조건(신지 않은 새 상품만)까지 답에 옮겨 적었어요. 교환 신청은 고객이 주문 내역에서 직접 해요. 세 도구는 찾아보기만 하고 아무것도 바꾸지 않아요. 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.',
        'The answer carries over the condition in the tool result, unworn items only. The customer requests the exchange from the order history. The three tools look things up and change nothing. The picture runs slower than real life so you can follow it.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('최대 왕복에 닿기 전까지는 모델이 도구를 호출하면 왕복이 이어지고, 답을 쓰면 끝나요.', 'Before max round trips is reached, a tool call keeps the round trips going and an answer ends them.'),
    },
    forBuilders: T(
      'stop_reason이 tool_use가 아니면 루프가 끝나요(end_turn, max_tokens 등). 앱은 글의 내용을 보지 않고 stop_reason과 블록 종류로 답인지 도구 호출인지 구분해요. 사용자에게는 마지막 응답만 보내고, 중간의 tool_use와 tool_result는 보여 주지 않아요.',
      "The loop ends when stop_reason is anything other than tool_use (end_turn, max_tokens and so on). The app tells them apart by stop_reason and block type, not by the text. Only the last response goes to the user, and the tool_use and tool_result blocks in between stay hidden.",
    ),
    changes: [
      T('- 교환 확인의 실행 · 도구 결과 선, 재고 조회의 도구 호출 쓰기 선', "- The Exchange check's run and tool result lines, and the Stock check's writes-the-call line"),
      T(`+ 띠: 재고 조회의 도구 결과 ${TK.results.stock} · 답 ${TK.answer}, 모두 ${N.stripTotal}토큰`, `+ The strip: the Stock check tool result (${TK.results.stock}) and the answer (${TK.answer}), ${N.stripTotal} tokens in all`),
      T('+ 선: 실행 · 도구 결과 · 읽기 · 이어 쓰기 · 답 토큰(모델 → 휴대폰)', '+ Lines: run · tool result · read · continues · answer tokens (model → phone)'),
      T("+ 말풍선: 챗봇의 답", "+ Bubble: the chatbot's answer"),
      T(
        `~ 지표 칩: 왕복 ${N.trips}번 · 읽은 양 ${fmt(N.readTotal)}토큰 · 기다림 ${s1(N.wait)}초 · 끝남 답`,
        `~ Metric chips: ${N.trips} round trips · ${fmt(N.readTotal)} tokens read · ${s1(N.wait)} s wait · ended by answer`,
      ),
    ],
    metrics: chips(N),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION),
        window: windowStrip({ plan: 'oneByOne', limit: LIMIT.set, fills: M.s4.fills }),
        model,
        ...tools,
        answer: answerBubble(M.s4.live),
      },
      links: M.s4.links,
      flows: M.s4.flows,
    },
  },
  {
    short: T('에이전트', 'Agent'),
    chapter: 'insight',
    title: T('이렇게 왕복을 이어 가는 챗봇이 에이전트예요', 'A chatbot that keeps the round trips going is an agent'),
    body: [
      T(
        `이 질문에서 모델은 ${N.trips}번 읽고 ${N.trips}번 썼어요. 도구 호출 셋과 답 하나예요. 그림의 표에 왕복마다 읽은 글과 쓴 글을 적었어요.`,
        `For this question, the model read ${N.trips} times and wrote ${N.trips} times: three tool calls and one answer. The table shows what it read and wrote in each round trip.`,
      ),
      T(
        '모델은 지난 레슨처럼 글을 쓸 뿐, 왕복을 이어 가는 것은 챗봇이에요. 어느 도구를 몇 번 실행할지는 모델이 쓴 도구 호출에 따라 달라져요.',
        "The model only writes text, as in the last lesson, and it's the chatbot that keeps the round trips going. Which tool runs, and how many times, depends on the tool calls the model writes.",
      ),
      T(
        '<b>이 강의에서는 답이 나올 때까지 왕복을 이어 가는 이 챗봇과 모델, 도구를 통틀어 <span class="term">에이전트</span>라고 불러요.</b>',
        '<b>This course calls this whole setup an <span class="term">agent</span>: the chatbot that keeps the round trips going until an answer comes out, together with the model and the tools.</b>',
      ),
      T('모델도 도구도 첫 단계와 같아요. 달라진 점은 최대 왕복 하나예요.', 'The model and the tools are the same as in the first step. The only change is max round trips.'),
    ],
    callout: {
      kind: 'tip',
      text: T(
        `지난 레슨의 챗봇도 구조는 같았어요. 최대 왕복이 ${LIMIT.before}번이라서 도구를 실행하는 왕복이 한 번뿐이었어요.`,
        `The chatbot in the last lesson was built the same way. With max round trips of ${LIMIT.before}, it could run tool calls in one round trip at most.`,
      ),
    },
    forBuilders: T(
      '"에이전트"의 정의는 자료마다 달라요. 이 강의에서는 모델이 루프 안에서 도구를 쓰는 시스템 전체를 에이전트라고 불러요. 워크플로는 코드에 정해 둔 순서대로 모델을 호출하지만, 에이전트는 모델의 출력에 따라 다음 도구 호출이 달라져요. 그래서 실행 경로와 턴 수를 미리 알 수 없어요.',
      'Definitions of "agent" vary. This course uses it for the whole system in which a model uses tools in a loop. In a workflow, code fixes the order of model calls. In an agent, the next tool call depends on the model output, so the path and the number of turns are not known in advance.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선, 읽기를 뺀 모든 선', '- The phone and bubbles, and every line except read'),
      T(`+ 표: 왕복마다(왕복 1 ~ ${N.trips}에 읽은 글과 쓴 것)`, `+ Table: each round trip (what was read and written in trips 1 to ${N.trips})`),
    ],
    metrics: chips(N),
    scene: {
      entities: { window: windowStrip({ plan: 'oneByOne', limit: LIMIT.set }), model, ...tools, panel: perTripPanel },
      links: { read: readLinkLow },
      flows: [],
    },
  },
  {
    short: T('쌓이는 읽기', 'Rereading'),
    chapter: 'tradeoff',
    title: T('왕복마다 처음부터 다시 읽어요', 'Every round trip reads it all again'),
    body: [
      T(
        '첫 레슨에서 본 대로 모델은 지난 왕복을 기억하지 않아요. 그래서 왕복마다 늘어난 글을 처음부터 다시 읽어요. 도구 결과도 띠에 남아 있어서 모델은 그 뒤의 모든 왕복에서 도구 결과를 다시 읽어요.',
        "The model doesn't remember the last round trip, as the first lesson showed. So every round trip, it reads the longer text again from the start. The tool results stay in the strip and get read again in every later round trip.",
      ),
      T(
        `모델은 첫 왕복에서 ${N.reads[0]}토큰, 마지막 왕복에서 ${N.reads.at(-1)}토큰을 읽었어요. 띠는 ${N.stripTotal}토큰이지만, 네 번 읽은 글을 더하면 ${fmt(N.readTotal)}토큰이에요. 칩의 "읽은 양"이 이 합이에요. 지난 레슨의 도구 호출 하나짜리 질문은 도구 설명이 셋인 지금 띠로 세면 ${fmt(DELIVERY.readTotal)}토큰이에요.`,
        `The first round trip read ${N.reads[0]} tokens and the last read ${N.reads.at(-1)}. The strip holds ${N.stripTotal} tokens, but the four reads add up to ${fmt(N.readTotal)}. That sum is the "Tokens read" chip. Counted on today's strip, with three tool descriptions, the one-tool-call question from the last lesson reads ${fmt(DELIVERY.readTotal)}.`,
      ),
      T(
        `기다림도 쌓여요. 도구 없는 질문은 ${s1(WAIT_15.none)}초, 지난 레슨의 도구 호출 하나짜리 질문은 ${s1(WAIT_15.order)}초, 이번 질문은 ${s1(N.wait)}초예요. 그림의 표처럼 읽기 ${N.trips}번에 ${s1(N.parts.read)}초, 도구 호출 쓰기에 ${s1(N.parts.call)}초, 도구 실행에 ${s1(N.parts.run)}초, 답 쓰기에 ${s1(N.parts.answer)}초가 들었어요. 고객 화면의 첫 글자는 ${s1(N.firstWords)}초에 떠요.`,
        `The wait adds up too: ${s1(WAIT_15.none)} seconds for a question with no tools, ${s1(WAIT_15.order)} for the one-tool-call question in the last lesson, and ${s1(N.wait)} for this one. As the table shows, ${N.trips} reads took ${s1(N.parts.read)} seconds, writing tool calls ${s1(N.parts.call)}, running tools ${s1(N.parts.run)}, and writing the answer ${s1(N.parts.answer)}. The first word reaches the customer's screen at ${s1(N.firstWords)} seconds.`,
      ),
      T(
        '그림에서는 읽기를 왕복마다 0.4초로 계산했어요. 실제로는 글이 길수록 읽는 데 조금 더 걸려요. 상담원에게 넘어가던 질문에 챗봇이 답하게 된 대신, 왕복이 늘수록 읽은 양과 기다림이 쌓여요. 왕복이 아주 많거나 도구 결과가 길면 모델이 받는 글이 두 번째 레슨에서 본 창의 크기에 가까워져요.',
        "The numbers count each read as 0.4 seconds. In practice, longer text takes a little longer to read. The chatbot now answers a question that used to go to the support team, and in exchange, the reading and the wait grow with every round trip. With very many round trips or long tool results, the model input gets close to the window from the second lesson.",
      ),
    ],
    forBuilders: T(
      `입력은 턴마다 처음부터 다시 처리되고 과금돼요. 앞 턴이 길게 쌓이는 긴 대화에서는 누적 입력이 턴 수의 제곱에 가깝게 늘어요. 프롬프트 캐시로 이 비용을 줄이고, tool_result가 길면 필요한 필드만 돌려주세요. 창이 찼을 때 앞부분을 줄이는 방법은 "${MEMORY.title.ko}" 레슨에서 다뤄요.`,
      `Every turn processes and bills the whole input again. In a long conversation where earlier turns pile up, total input grows close to the square of the number of turns. Prompt caching cuts that, and long tool_result blocks should return only the fields needed. Trimming the front when the window fills is in "${MEMORY.title.en}."`,
    ),
    changes: [
      T('- 표 "왕복마다"', '- The table "Each round trip"'),
      T(`+ 표: 기다림 내역(읽기 ${N.trips}번 · 도구 호출 쓰기 · 도구 실행 · 답 쓰기)`, `+ Table: where the wait went (${N.trips} reads · writing tool calls · running tools · writing the answer)`),
      T('~ 지표 칩: 왕복 · 읽은 양 · 기다림 나빠짐', '~ Metric chips: round trips, tokens read and wait marked worse'),
    ],
    metrics: chips(N, { bad: true }),
    scene: {
      entities: { window: windowStrip({ plan: 'oneByOne', limit: LIMIT.set }), model, ...tools, panel: waitPanel },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('질문마다', 'It varies'),
    chapter: 'insight',
    title: T('왕복 수는 질문과 실행마다 달라요', 'The number of round trips varies'),
    body: [
      T(
        `왕복이 몇 번일지는 운영자가 정하지 않아요. 같은 챗봇에서 환불 기간 질문은 왕복 ${REFUND.trips}번(${s1(REFUND.wait)}초), 지난 레슨의 주문 도착 질문은 ${DELIVERY.trips}번(${s1(DELIVERY.wait)}초), 이번 교환 질문은 ${N.trips}번이었어요. 그림의 표에 모아 적었어요.`,
        `The shop owner doesn't set how many round trips there will be. On the same chatbot, the return-window question takes ${REFUND.trips} round trip (${s1(REFUND.wait)} s), the last lesson's delivery question takes ${DELIVERY.trips} (${s1(DELIVERY.wait)} s), and this exchange question ${N.trips}. The table collects them.`,
      ),
      T(
        '같은 질문도 매번 같은 순서로 진행되지는 않아요. 세 번째 레슨에서 본 대로 모델이 뽑는 토큰이 매번 같지는 않거든요. 다른 고객이 같은 질문을 보내자, 이번에는 모델이 두 번째 왕복에서 교환 확인과 재고 조회를 한 번에 호출했어요. 둘 다 첫 도구 결과만 있으면 호출할 수 있어서예요.',
        'Even the same question can go a different way, because the picked tokens differ from run to run, as the third lesson showed. When another customer sent the same question, the model wrote the Exchange check and Stock check tool calls together in the second round trip. Both only needed the first tool result.',
      ),
      T(
        `챗봇은 두 도구를 함께 실행했고, 왕복은 ${BOTH.trips}번, 기다림은 ${s1(BOTH.wait)}초예요. 이렇게 왕복 수를 미리 알 수 없어서 운영자는 최대 왕복이라는 한도만 정해요.`,
        `The chatbot ran both tool calls together: ${BOTH.trips} round trips and a ${s1(BOTH.wait)}-second wait. So the shop owner can't predict the number of round trips and sets only a limit, max round trips.`,
      ),
    ],
    forBuilders: T(
      '도구를 병렬로 호출하면 턴이 줄어요. 도구 설명이나 시스템 프롬프트에 "서로 의존하지 않는 도구는 한 번에 호출할 것" 같은 안내를 넣기도 해요. 턴 수는 실행마다 다르니, 평가 세트를 여러 번 돌려 분포를 확인하세요(평가 모듈).',
      'Parallel tool calls cut turns. Some teams add guidance like "call independent tools together" to tool descriptions or the system prompt. The number of turns varies between runs, so run the eval set several times and look at the spread (the Evaluation module).',
    ),
    changes: [
      T('- 표 "기다림 내역"', '- The table "Where the wait went"'),
      T(`~ 띠: 두 번째 왕복의 도구 호출 둘 · 도구 결과 둘, 세 번째 왕복에 답, 모두 ${BOTH.stripTotal}토큰`, `~ The strip: two tool calls and two tool results in the second round trip, the answer in the third, ${BOTH.stripTotal} tokens in all`),
      T('+ 선: 읽기 · 도구 호출 쓰기 둘 · 실행 둘 · 도구 결과 둘 · 이어 쓰기', '+ Lines: read · writes the call ×2 · run ×2 · tool result ×2 · continues'),
      T('+ 표: 질문마다(환불 기간 · 주문 도착 · 교환 하나씩 · 교환 둘을 한 번에)', '+ Table: by question (return window · delivery date · one at a time · both at once)'),
      T(
        `~ 지표 칩: 왕복 ${BOTH.trips}번 · 읽은 양 ${fmt(BOTH.readTotal)}토큰 · 기다림 ${s1(BOTH.wait)}초 · 끝남 답`,
        `~ Metric chips: ${BOTH.trips} round trips · ${fmt(BOTH.readTotal)} tokens read · ${s1(BOTH.wait)} s wait · ended by answer`,
      ),
    ],
    metrics: chips(BOTH),
    scene: {
      entities: { window: windowStrip({ plan: 'both', limit: LIMIT.set, fills: M.s7.fills, dense: false }), model, ...tools, panel: { ...byQuestionPanel, at: BY_QUESTION_AT } },
      links: M.s7.links,
      flows: M.s7.flows,
    },
  },
  {
    short: T('막힘', 'Stuck'),
    chapter: 'problem',
    title: T('같은 도구 호출이 반복되면 최대 왕복까지 가요', 'A repeated tool call runs until the limit'),
    body: [
      T(
        `재고 조회 도구가 응답하지 않았다면 어땠을지 볼게요. 가정해 보는 장면이에요. 챗봇은 재고 조회를 실행하고 ${STUCK_WAIT}초를 기다린 뒤, 도구 결과 부분에 응답이 없다는 글을 붙였어요. <b>${qd(R.none).ko}</b>`,
        `Now suppose the Stock check tool never responded. This scene is a what-if. The chatbot ran the Stock check, waited ${STUCK_WAIT} seconds, and added a note to the tool result part, <b>${qd(R.none).en}</b>`,
      ),
      T(
        `모델은 그 글을 읽고 재고 조회를 똑같이 다시 호출했고, 같은 일이 한 번 더 일어났어요. 도구 결과가 응답 없음이면 모델은 같은 도구를 다시 호출하기 쉬워요. 왕복마다 띠는 ${TK.call + TK.tag * 2 + TK.results.none}토큰씩 길어지고, 다시 읽는 글도 그만큼 늘어요.`,
        `The model read that and wrote the same Stock check tool call again, and the same thing happened once more. When a tool result says "no response," the model tends to write the same tool call again. Each round trip makes the strip ${TK.call + TK.tag * 2 + TK.results.none} tokens longer, and the text read again grows by as much.`,
      ),
      T(
        `챗봇은 왕복 수를 셀 뿐, 일이 진전되는지는 확인하지 않아요. 다섯 번째 왕복에서 모델이 또 재고 조회를 호출하자, 최대 왕복 ${LIMIT.set}번에 닿은 챗봇은 그 도구 호출을 실행하지 않고 정해 둔 글을 보냈어요.`,
        `The chatbot only counts round trips, not whether the work is moving forward. In the fifth round trip the model wrote another Stock check, and the chatbot, now at max round trips of ${LIMIT.set}, didn't run it and sent the preset message.`,
      ),
      T(
        `왕복 ${STUCK.trips}번, 읽은 양 ${fmt(STUCK.readTotal)}토큰, 기다림 ${s1(STUCK.wait)}초예요. 그중 ${STUCK.stuckWait}초는 응답하지 않는 도구를 기다린 시간이고, 답은 나오지 않았어요. 한도가 없으면 챗봇은 모델이 답을 쓸 때까지 멈추지 않아요.`,
        `That's ${STUCK.trips} round trips, ${fmt(STUCK.readTotal)} tokens read and an ${s1(STUCK.wait)}-second wait. ${STUCK.stuckWait} seconds of it went to waiting on a tool that never responded, and no answer came out. Without a limit, the chatbot keeps going until the model writes an answer.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        `막혔을 때도 챗봇은 도구 호출이 오는 대로 실행해요. 이 레슨의 도구는 찾아보기만 해서 여러 번 실행해도 바뀌는 것이 없어요. 하지만 교환 접수처럼 무언가를 바꾸는 도구라면 같은 접수가 여러 번 들어갈 수 있어요. 무언가를 바꾸는 도구를 실행하기 전에 사람이 어디서 확인해야 하는지는 안전 모듈의 "${HOW_MUCH.title.ko}" 레슨에서 다뤄요.`,
        `Even when stuck, the chatbot runs the tool calls. The tools in this lesson only look things up, so running them many times changes nothing. With a tool that changes something, like placing an exchange, the same thing could happen several times. Where a person should check before a tool changes something is covered in "${HOW_MUCH.title.en}" in the Safety module.`,
      ),
    },
    forBuilders: T(
      `타임아웃과 재시도(백오프)는 도구 쪽 코드에 두고, 실패하면 is_error인 tool_result에 이유를 담아 돌려주세요. "지금 응답 없음, 다시 시도하지 말고 사용자에게 알릴 것" 같은 안내를 넣으면 모델이 같은 호출을 반복하는 일이 줄어요. 같은 인자로 호출이 반복되면 루프를 끊는 검사를 두고, 무언가를 바꾸는 도구는 멱등하게(같은 요청을 두 번 받아도 한 번만 처리되게) 만드세요. 재시도와 모니터링은 "${LIMITS_07.title.ko}" 레슨에서 다뤄요.`,
      `Put timeouts and retries with backoff in the tool layer, and return failures as a tool_result with is_error and the reason. Guidance such as "no response right now; don't retry, tell the user" makes repeated calls less likely. Add a check that breaks the loop when the same call with the same input repeats, and make tools that change things idempotent (a repeated request takes effect once). Retries and observability are in "${LIMITS_07.title.en}."`,
    ),
    changes: [
      T('- 표 "질문마다"', '- The table "By question"'),
      T(
        `~ 띠: 재고 조회 도구 호출 셋(마지막은 실행 안 함) · 응답 없음 ${TK.results.none} 둘, 모두 ${STUCK.stripTotal}토큰`,
        `~ The strip: three Stock check tool calls (the last one not run) and two "no response" tool results (${TK.results.none}), ${STUCK.stripTotal} tokens in all`,
      ),
      T('+ 선: 읽기 · 도구 호출 쓰기(다섯 번째 왕복만)', '+ Lines: read · writes the call (the fifth round trip only)'),
      T('+ 말풍선: 챗봇의 정해 둔 글', "+ Bubble: the chatbot's preset message"),
      T(
        `~ 지표 칩: 왕복 ${STUCK.trips}번 · 읽은 양 ${fmt(STUCK.readTotal)}토큰 · 기다림 ${s1(STUCK.wait)}초 · 끝남 한도`,
        `~ Metric chips: ${STUCK.trips} round trips · ${fmt(STUCK.readTotal)} tokens read · ${s1(STUCK.wait)} s wait · ended by limit`,
      ),
    ],
    metrics: chips(STUCK),
    scene: {
      entities: {
        window: windowStrip({ plan: 'stuck', limit: LIMIT.set, stopped: true, fills: M.s8.fills, markPlace: MARK_END }),
        model,
        ...tools,
        answer: preset(M.s8.live),
      },
      links: M.s8.links,
      flows: M.s8.flows,
    },
  },
  {
    short: T('최대 왕복', 'Max round trips'),
    chapter: 'tradeoff',
    title: T('최대 왕복은 낮아도 높아도 대가가 있어요', 'Max round trips has a trade-off either way'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 최대 왕복을 고를 수 있어요. 처음 값은 운영자가 정한 ${LIMIT.set}번이에요. 그림과 칩은 교환 질문이 막히지 않고 진행될 때를, 표는 같은 한도에서 재고 조회가 막혔을 때를 보여 줘요.`,
        `Use the control below the picture to pick max round trips. It starts at the shop owner's ${LIMIT.set}. The picture and chips show the exchange question going as usual, and the table shows what happens at the same limit when the Stock check gets stuck.`,
      ),
      T(
        `2번이나 3번이면 답에 필요한 도구를 다 실행하기 전에 한도에 닿아 정해 둔 글이 나가요. 첫 단계의 챗봇이 2번이었어요. 4번부터는 막히지 않은 경우의 값이 왕복 ${N.trips}번, ${s1(N.wait)}초로 같아요. 최대 왕복은 넘지 못하게 막는 한도라서, 모델이 답을 쓰면 한도에 닿기 전에 끝나요.`,
        `At 2 or 3, the limit comes before every needed tool call has run, and the preset message goes out. The chatbot in the first step was at 2. From 4 up, the usual case stays at ${N.trips} round trips and ${s1(N.wait)} seconds. The limit is a ceiling, so when the model writes an answer, the round trips end before it.`,
      ),
      T(
        `재고 조회가 한 번 응답하지 않았다가 다시 실행했을 때 응답했다면 왕복이 ${ONCE.trips}번 필요해요. 표의 첫 줄이 이 경우예요. 이때 최대 왕복이 4번이면 정해 둔 글이 나가고, ${LIMIT.set}번이면 ${s1(ONCE.wait)}초에 답이 나와요. 운영자가 ${LIMIT.set}번을 고른 이유예요. 대신 계속 막히면 왕복이 한도까지 이어져서, 10번이면 ${s1(runOf({ plan: 'stuck', limit: 10 }).wait)}초를 기다린 끝에 정해 둔 글이 나가요.`,
        `If the Stock check failed to respond once and then responded when run again, it would take ${ONCE.trips} round trips. That's the first row of the table. At max round trips of 4 the preset message goes out, and at ${LIMIT.set} the answer arrives at ${s1(ONCE.wait)} seconds. That's why the owner picked ${LIMIT.set}. In return, if the tool stays stuck, the round trips run all the way to the limit: at 10, the preset message comes after a ${s1(runOf({ plan: 'stuck', limit: 10 }).wait)}-second wait.`,
      ),
    ],
    forBuilders: T(
      '상한은 턴 수뿐 아니라 토큰과 시간에도 둬요. 마지막으로 허용한 턴에는 도구를 끄고(tool_choice none) 지금까지 얻은 정보로 답하게 하거나, 미리 정해 둔 상담원 연결 메시지를 보내요. 상한에 닿은 대화는 기록하고 알림을 보내세요(운영 모듈).',
      'Cap tokens and time, not only turns. On the last allowed turn, turn tools off (tool_choice none) so the model answers with what it has, or send a preset handoff message. Log conversations that hit the cap and alert on them (the Operations module).',
    ),
    changes: [
      T('- 고객의 질문, 휴대폰 → 띠 선', "- The customer's question, and the phone → strip line"),
      T(`+ 직접 해 보기: 최대 왕복(${LIMITS.join(' · ')}번, 처음 ${LIMIT.set}번)`, `+ Control: max round trips (${LIMITS.join(' · ')}, starting at ${LIMIT.set})`),
      T('+ 표: 막혔다면(한 번 막히면 · 계속 막히면)', '+ Table: if it got stuck (stuck once · stuck every time)'),
      T('~ 띠 · 선 · 말풍선 · 지표 칩: 고른 값을 따라요', '~ Strip, lines, bubble and metric chips: follow the chosen value'),
    ],
    control: { type: 'choice', id: 'limit', label: LIMIT_LABEL, options: LIMITS.map((v) => ({ value: String(v), label: T(`${v}번`, `${v}`) })), initial: String(LIMIT.set) },
    view: limitView,
    ...(() => {
      const v = limitView(String(LIMIT.set))
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('에이전트란', 'What an agent is'),
    body: [
      T(
        `정리해 볼게요. 교환 질문은 첫 도구 결과를 읽어야 다음 도구를 호출할 수 있어서 도구 호출 한 번으로 끝나지 않았어요. 최대 왕복이 ${LIMIT.before}번인 챗봇은 상담원을 연결했어요.`,
        `To sum up, the exchange question needed the first tool result before the next tool calls could be written, so one tool call couldn't finish it. The chatbot with max round trips of ${LIMIT.before} handed it to the support team.`,
      ),
      T(
        `챗봇이 도구를 실행해 도구 결과를 붙이고 다시 보내는 일을 모델이 답을 쓸 때까지 이어 가자, 왕복 ${N.trips}번 만에 답이 나왔어요. 이렇게 왕복을 이어 가는 챗봇과 모델, 도구를 통틀어 에이전트라고 해요.`,
        `Once the chatbot kept running tool calls, adding tool results and sending again until the model wrote an answer, the answer came after ${N.trips} round trips. The chatbot that keeps the round trips going, together with the model and the tools, is an agent.`,
      ),
      T(
        `왕복마다 처음부터 다시 읽어야 해서 읽은 양은 ${fmt(N.readTotal)}토큰, 기다림은 ${s1(N.wait)}초가 됐어요. 왕복은 모델이 답을 쓰거나 최대 왕복에 닿으면 끝나요. 최대 왕복이 낮으면 답이 나오기 전에 멈추고, 높으면 막혔을 때 오래 기다려요.`,
        `Because every round trip reads everything again from the start, it came to ${fmt(N.readTotal)} tokens read and a ${s1(N.wait)}-second wait. The round trips end when the model writes an answer or max round trips is reached. Set it too low and it stops before finishing. Set it too high and a stuck run keeps the customer waiting.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `누구나 과정의 다음 레슨은 안전 모듈의 "${NEXT_EVERYONE.title.ko}" 레슨이에요. 개발자 과정은 "${NEXT_BUILDER.title.ko}" 레슨으로 이어져요.`,
        `The next lesson on the Everyone path is "${NEXT_EVERYONE.title.en}" in the Safety module. The Builders path continues with "${NEXT_BUILDER.title.en}."`,
      ),
    },
    forBuilders: T(
      '요청 → tool_use → 실행 → tool_result → 다시 요청을 stop_reason이 tool_use가 아니거나 상한에 닿을 때까지 반복해요. 출력 형식은 구조화 출력, 도구 연결은 MCP, 창이 찼을 때의 처리는 기억과 압축, 일을 나눠 맡기고 사람의 승인을 기다리며 멈추는 방법은 위임과 일시 중지에서 다뤄요. 넷 모두 개발자 과정의 레슨이에요.',
      'Request → tool_use → run → tool_result → request again, until stop_reason is no longer tool_use or a cap is hit. Output format is in structured output, connecting tools in MCP, a filling window in memory and compaction, and splitting work and pausing for human approval in delegating and pausing. All four are lessons on the Builders path.',
    ),
    changes: [
      T('- 말풍선 · 휴대폰과 그 선들, 표 "막혔다면"', '- The bubble, the phone and their lines, and the table "If it got stuck"'),
      T(`~ 띠: 네 번째 단계와 같음(모두 ${N.stripTotal}토큰)`, `~ The strip: as in step 4 (${N.stripTotal} tokens in all)`),
      T('+ 표: 에이전트(왕복 · 끝 · 대가 · 기다림 · 최대 왕복)', '+ Table: agents (round trips · ends · trade-off · wait · max round trips)'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ plan: 'oneByOne', limit: LIMIT.set }), model, ...tools, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const whatIsAnAgent: Lesson = {
  id: 'what-is-an-agent',
  title: T('에이전트란', 'What an agent is'),
  summary: T(
    '교환 질문처럼 앞 도구 결과를 읽어야 다음 도구를 호출할 수 있을 때, 챗봇이 답이 나올 때까지 왕복을 이어 가는 과정과 그 대가를 봐요. 왕복은 모델이 답을 쓰거나 최대 왕복에 닿으면 끝나요.',
    'Some questions need the last tool result before the next tool call can be written. See how the chatbot keeps the round trips going until the model writes an answer, how the reading and the wait add up, and the two ways the round trips end: an answer or max round trips.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'trips', label: T('왕복', 'Round trips'), icon: 'trip' },
    { id: 'read', label: T('읽은 양', 'Tokens read'), icon: 'file' },
    { id: 'wait', label: T('기다림', 'Wait'), icon: 'timer' },
    { id: 'end', label: T('끝남', 'Ended by'), icon: 'flag' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('앞 도구 결과를 읽어야 다음 도구 호출에 넣을 값을 알 수 있는 질문은 왕복이 이어져야 한다는 것을 알아요', 'Know that when the next tool call needs a value from the last tool result, the round trips have to continue'), step: 2 },
    {
      text: T(
        '챗봇이 도구를 실행해 도구 결과를 붙이고 다시 보내는 일을 모델이 답을 쓸 때까지 이어 가고, 그 챗봇과 모델, 도구를 통틀어 에이전트라고 부른다는 것을 말할 수 있어요',
        'Explain how the chatbot runs tool calls, adds the tool results and sends again until the model writes an answer, and that this whole chatbot, with the model and the tools, is called an agent',
      ),
      step: 5,
    },
    { text: T('왕복마다 모델이 늘어난 글을 처음부터 다시 읽어서 읽은 양과 기다림이 쌓인다는 것을 알아요', 'Know that every round trip the model rereads the longer text from the start, so the tokens read and the wait add up'), step: 6 },
    { text: T('왕복 수는 질문과 실행마다 달라서, 운영자는 정확한 수 대신 최대 왕복이라는 한도를 정한다는 것을 알아요', 'Know that the number of round trips varies with the question and the run, so the owner sets a limit, max round trips, in place of an exact number'), step: 7 },
    { text: T('최대 왕복이 낮으면 답이 나오기 전에 멈추고, 높으면 막혔을 때 오래 기다린다는 것을 알아요', 'Know that a low max round trips stops before finishing, and a high one means a long wait when something gets stuck'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_16 = { N, BEFORE, THIRD, BOTH, STUCK, ONCE, REFUND, DELIVERY, WAIT_15 }
