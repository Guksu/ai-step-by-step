// 26강 — 나눠 맡기기와 멈춤(만드는 사람 길, 05의 여섯째). 설계는 docs/lessons/26-delegation-and-pausing.md, 글은 docs/writing.md 7.20 · 7.28절.
// 고객이 눈길에 좋은 겨울 신발을 묻고, 후보 넷의 리뷰(600씩)를 읽어야 답할 수 있다. 혼자 넷을 읽으면 창(25강의 1,800)이 넘친다 →
// 지휘 에이전트가 보조 에이전트들에게 맡기고 요약만 받는다 → 나란히 돌려야 빠르다(시간 줄) → 많이 나눌수록 빠르지만 토큰이 는다(조절 막대) →
// 되돌릴 수 없는 환불은 18강의 확인 문에서 멈춘다. 숫자는 견본이고 lib/delegation.ts가 센다.
// 무대는 16강의 도구 장면(띠 · 모델 · 도구 상자)이고, 보조 에이전트는 몸을 겹친 모델 카드 하나(N7 stack + 배지 "×4")다
import type { BubbleEntity, CardEntity, Link, Placement, Scene, StripEntity, StripSegment, Text, TimelineEntity, ZoneEntity } from '../../engine/types'
import { fmt, packetsOf, s1, strip, T } from '../lib'
import {
  DELEGATION_TOKENS,
  FOLLOW_UP,
  HANDOFF_TEXT,
  type HelperCount,
  HELPER_COUNTS,
  LEAD_FIRST,
  PAUSE_TOOLS,
  PRODUCT_IDS,
  PRODUCTS,
  QUESTION,
  runDelegated,
  runSolo,
  SPAN,
  SUMMARY_TEXT,
  WINDOW,
} from '../lib/delegation'
import { burst, callLinkTo, emptyBot, model, panel, readCount, readLink, resultLinkTo, runLinkTo, secs, tag, TOOL_AT, WINDOW_NAME, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const TK = DELEGATION_TOKENS
const AT = TOOL_AT

/** 마지막 버튼의 다음 레슨(만드는 사람 길) */
const NEXT_READY = nextReadyLessonMeta({ id: 'delegation-and-pausing', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const AGENT = lessonMeta('what-is-an-agent')!
const TRUST = lessonMeta('how-much-to-trust')!
const MEMORY = lessonMeta('memory-compaction')!
const SPECIFIC = lessonMeta('being-specific')!

// ── 경우 ──────────────────────────────────────────────────

const SOLO = runSolo()
export const RUNS = Object.fromEntries(HELPER_COUNTS.map((k) => [k, runDelegated({ helpers: k })])) as Record<HelperCount, ReturnType<typeof runDelegated>>
const FOUR = RUNS[4]
const N_PRODUCTS = PRODUCT_IDS.length

// ── 이름 ──────────────────────────────────────────────────

export const NAME = {
  lead: T('지휘 에이전트', 'Lead agent'),
  helpers: T('보조 에이전트', 'Helper agents'),
  helper: T('보조 에이전트', 'Helper agent'),
  reviewTool: T('리뷰 찾기', 'Find reviews'),
  handoff: T('맡긴 글', 'Handoff'),
  summary: T('요약', 'Summary'),
  awaiting: T('확인 기다림', 'Awaiting OK'),
  staff: T('상담원', 'Support team'),
}
export const SEG_LABEL = {
  setup: T('설정', 'Setup'),
  question: T('질문', 'Question'),
  followUp: T('둘째 말', 'Follow-up'),
  calls: T('리뷰 찾기 ×4', 'Find reviews ×4'),
  hands: T('맡기기', 'Hand off'),
  reviews: T('리뷰', 'Reviews'),
  summaries: T('요약', 'Summaries'),
  order: T('주문 넣기', 'Place order'),
  refund: T('환불 처리', 'Issue refund'),
  answer: T('답', 'Answer'),
}

// ── 지표 ──────────────────────────────────────────────────
// 가장 찬 창 · 토큰 합 · 기다림 · 사람 확인(설계 4절)

type Tone = 'good' | 'bad'
type ChipKey = 'fullest' | 'total' | 'wait' | 'checked'
type ChipTones = Partial<Record<ChipKey, Tone>>
const chips = (o?: { fullest?: number; total?: number; wait?: number; checked: number; tones?: ChipTones }): Metrics => {
  if (!o) return { fullest: null, total: null, wait: null, checked: null }
  const t = (k: ChipKey) => (o.tones?.[k] ? { tone: o.tones[k] } : {})
  return {
    fullest: o.fullest === undefined ? null : { value: `${fmt(o.fullest)} / ${fmt(WINDOW)}`, ...t('fullest') },
    total: o.total === undefined ? null : { value: T(`${fmt(o.total)}토큰`, `${fmt(o.total)} tokens`), ...t('total') },
    wait: o.wait === undefined ? null : { value: secs(o.wait), ...t('wait') },
    checked: { value: T(`${o.checked}번`, `${o.checked}`), ...t('checked') },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 16강의 이름표 띠에 창(1,800)을 단 꼴. 도구 호출 넷은 한 구간("리뷰 찾기 ×4" · "맡기기"), 리뷰 넷 · 요약 넷도 한 구간으로 묶는다
// (상품마다 나누면 좁은 배치에서 작은 구간이 눌린다). 띠 길이는 창 길이로 고정(dense), 넘친 몫은 창 뒤로 빨간 윤곽

// 좁은 배치는 25강(415)보다 짧게 — 2단계의 넘친 몫(창의 63%)이 창 뒤로 나가도 무대 안에 들게
const WIDTH = { wide: 530, tall: 290 }
const CALLS = (k: number) => k * (TK.tag + TK.call)

type Body = 'calls' | 'reviews' | 'hands' | 'summaries'
const leadStrip = ({ body, helpers = 4, answer = false }: { body: Body; helpers?: HelperCount; answer?: boolean }): StripEntity => {
  const r = RUNS[helpers]
  const mid: StripSegment[] =
    body === 'calls' || body === 'reviews'
      ? [
          { id: 'calls', label: SEG_LABEL.calls, size: CALLS(N_PRODUCTS), role: 'model', tone: 'light' },
          ...(body === 'reviews' ? [{ id: 'reviews', label: SEG_LABEL.reviews, size: SOLO.filled - SOLO.calls, role: 'tool' as const }] : []),
        ]
      : [
          { id: 'hands', label: SEG_LABEL.hands, size: r.leadCalls - LEAD_FIRST, role: 'model', tone: 'light' },
          ...(body === 'summaries' ? [{ id: 'summaries', label: SEG_LABEL.summaries, size: r.lead - r.leadCalls, role: 'tool' as const, overlay: 'summary' as const }] : []),
        ]
  const segments: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'setup', label: SEG_LABEL.setup, size: TK.notes + TK.today + TK.descriptions, role: 'system' },
    tag('question', 'user'),
    { id: 'question', label: SEG_LABEL.question, size: TK.question, role: 'user' },
    ...mid,
    tag('bot', 'model'),
    answer ? { id: 'answer', label: SEG_LABEL.answer, size: TK.answer, role: 'model' } : emptyBot('next'),
  ]
  const base = strip({ name: WINDOW_NAME, segments, at: AT.window, legendAt: AT.legend, capacity: WINDOW, baseCapacity: WINDOW, width: WIDTH })
  return { ...base, tagged: true, dense: true }
}

/** 8단계: 고객의 둘째 말 뒤 지휘 띠 — 주문 넣기 · 환불 처리 도구 호출, 환불에는 "확인 기다림" */
const FOLLOW_TOKENS = 30
const PAUSE_WIDTH = { wide: 380, tall: WIDTH.tall }
const pauseStrip = (): StripEntity => {
  const segments: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'setup', label: SEG_LABEL.setup, size: TK.notes + TK.today + TK.descriptions, role: 'system' },
    tag('question', 'user'),
    { id: 'question', label: SEG_LABEL.followUp, size: FOLLOW_TOKENS, role: 'user' },
    { id: 'order', label: SEG_LABEL.order, size: TK.tag + TK.call, role: 'model', tone: 'light' },
    {
      id: 'refund',
      label: SEG_LABEL.refund,
      size: TK.tag + TK.call,
      role: 'model',
      tone: 'light',
      mark: NAME.awaiting,
      markSide: { wide: 'left', tall: 'right' },
      markRow: { wide: 3, tall: 1 },
    },
    tag('bot', 'model'),
    emptyBot('next'),
  ]
  // 넓은 배치는 띠를 짧게 — 상담원(18강 자리)이 띠 끝 뒤에 선다. 다른 단계 길이의 띠면 상담원 이름 알약이 띠에 닿는다
  const base = strip({ name: WINDOW_NAME, segments, at: AT.window, legendAt: AT.legend, capacity: WINDOW, baseCapacity: WINDOW, width: PAUSE_WIDTH })
  return { ...base, tagged: true, dense: true }
}

// ── 물건 · 카드 ───────────────────────────────────────────
// 보조 에이전트는 16강 휴대폰 자리(넓은 배치 — 띠 시작점의 +y 쪽이라 맡기기 선이 짧다), 좁은 배치는 도구 상자 자리(둘이 한 단계에 함께 서지 않는다)

export const POS: Record<'helpers' | 'staff' | 'zone' | 'tools', Placement> = {
  helpers: { wide: [-190, 240], tall: AT.tools.tall },
  staff: { wide: [200, -160], tall: [100, 300] },
  zone: { wide: [-30, -50], tall: [-160, -110] },
  tools: { wide: [340, 250], tall: AT.tools.tall },
}
const lead: CardEntity = { ...model, label: NAME.lead }
const reviewTools: CardEntity = { kind: 'card', icon: 'search', label: NAME.reviewTool, role: 'tool', at: POS.tools }
const shopTools: CardEntity = { kind: 'card', icon: 'tool', label: T('주문 · 환불', 'Orders · refunds'), role: 'tool', at: POS.tools }
const staff: CardEntity = { kind: 'card', icon: 'user', label: NAME.staff, role: 'system', at: POS.staff, only: 'wide' }

/**
 * 보조 에이전트 k: 몸을 겹친 모델 카드 하나 + 배지 "×k". 보조 에이전트의 창은 칩(가장 찬 창)이 말한다 — 배지를 하나 더 달면
 * 좁은 배치에서 지휘 에이전트의 이름 알약과 겹쳤다(잰 것)
 */
const helpersCard = ({ k = 4 }: { k?: HelperCount } = {}): CardEntity => ({
  kind: 'card',
  icon: 'model',
  label: NAME.helpers,
  role: 'model',
  at: POS.helpers,
  ...(k > 1 ? { stack: (k >= 3 ? 3 : 2) as 2 | 3 } : {}),
  badges: [{ text: T(`×${k}`, `×${k}`), mono: true, place: 'under' }],
})

/**
 * 4단계: 보조 에이전트를 펼친 바닥 영역 — 넷 중 둘(스노 부츠 · 등산화)만 펼친다. 카드는 화면의 가로줄(바닥 +x −y, 24강 영역과 같은 간격 140)로
 * 늘어선다(2 × 2로 두면 높이 70의 몸이 뒤 카드를 가린다). 넷을 다 펼치면 영역이 600 무대의 맞춤을 0.5 아래로 깎았다(잰 것).
 * 좁은 배치는 카드를 영역의 뒤쪽에 두고 영역을 앞으로 깊게(320) — 영역 이름 알약(앞 꼭짓점 아래)이 카드 배지와 닿지 않게(398 · 356 · 294에서 잰 것)
 */
const ZONE_SIZE: ZoneEntity['size'] = { wide: [370, 370], tall: [300, 320] }
const SHOWN = ['snow', 'hiking'] as const
const HELPER_SPOTS: Record<(typeof SHOWN)[number], Placement> = {
  snow: { wide: [0, 120], tall: [-150, 30] },
  hiking: { wide: [140, -20], tall: [-10, -100] },
}
const zone: ZoneEntity = {
  kind: 'zone',
  label: T('보조 에이전트 넷 중 둘', 'Two of the four helpers'),
  shortLabel: T('보조 넷 중 둘', '2 of 4 helpers'),
  role: 'model',
  size: ZONE_SIZE,
  at: POS.zone,
  inside: SHOWN.map((p) => `helper-${p}`),
}
const zoneHelpers = Object.fromEntries(
  SHOWN.map((p) => [
    `helper-${p}`,
    {
      kind: 'card',
      icon: 'model',
      label: PRODUCTS[p].name,
      role: 'model',
      at: HELPER_SPOTS[p],
      badges: [{ text: T(`${fmt(FOUR.helper.peak)} / ${fmt(WINDOW)}`, `${fmt(FOUR.helper.peak)} / ${fmt(WINDOW)}`), mono: true, place: 'under' }],
    } satisfies CardEntity,
  ]),
)

const docCard = ({ name, text }: { name: Text; text: Text }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 5, tall: 4 },
  at: AT.panel,
})
const handoffCard = docCard({ name: NAME.handoff, text: HANDOFF_TEXT })
const summaryCard = docCard({ name: NAME.summary, text: SUMMARY_TEXT })

/** 1단계: 후보 넷의 리뷰(상품 이름은 본문이 말한다 — 다섯 줄 표는 600 무대에서 보조 에이전트가 선 단계들과 합친 맞춤을 깎았다) */
const productsCard = panel({
  title: T('리뷰 모음 · 토큰', 'Reviews · tokens'),
  lines: [
    word(T('상품 하나', 'Per product'), T(`${TK.review}`, `${TK.review}`)),
    word(T('후보 넷', 'All four'), T(fmt(N_PRODUCTS * TK.review), fmt(N_PRODUCTS * TK.review)), true),
  ],
})
/** 8단계: 도구마다 누가 갖고 어떻게 하나 */
const HOW: Record<(typeof PAUSE_TOOLS)[number]['id'], Text> = {
  review: T('보조에게', 'helpers'),
  order: T('바로 실행', 'run now'),
  refund: T('확인 문', 'checkpoint'),
}
const toolsCard = panel({
  title: T('도구마다', 'Each tool'),
  lines: PAUSE_TOOLS.map((t) => word(t.name, HOW[t.id], t.gate)),
})
/** 9단계: 언제 맡기고 언제 묻나 */
const whenCard = panel({
  title: T('언제 맡기고 언제 묻나', 'When to hand off, when to ask'),
  lines: [
    word(T('읽을 것이 많음', 'Lots to read'), T('맡김', 'hand off')),
    word(T('읽을 것이 적음', 'Little to read'), T('혼자', 'alone')),
    word(T('말이 모호함', 'Unclear ask'), T('고객에게', 'ask first')),
    word(T('되돌릴 수 없음', "Can't undo"), T('사람 확인', 'get an OK'), true),
  ],
  width: { wide: 330, tall: 330 },
})
/** 10단계 정산표 */
const recap = panel({
  title: T('나눠 맡기기와 멈춤', 'Delegating and pausing'),
  lines: [
    word(T('맡기면', 'Hand off'), T('창이 덜 참', 'roomier')),
    word(T('맞바꿈', 'Trade-off'), T('토큰 · 요약만', 'tokens, summaries')),
    word(T('빠르려면', 'For speed'), T('나란히', 'side by side')),
    word(T('못 되돌리면', "Can't undo"), T('멈추고 확인', 'pause'), true),
  ],
  width: { wide: 330, tall: 300 },
})

// ── 시간 줄 ───────────────────────────────────────────────
// 줄: 지휘 + 보조마다. 좁은 배치의 4줄 한도(N4)에 맞춰 보조가 넷이면 셋째 · 넷째를 한 줄로 합친다(막대가 같다)

const ROW_NAME = (i: number) => T(`보조 ${i}`, `Helper ${i}`)
const timeline = ({ k, only }: { k: HelperCount; only?: 'wide' | 'tall' }): TimelineEntity => {
  const r = RUNS[k]
  const rows = r.rows.map((row, i) => ({
    id: row.id,
    label: i === 0 ? T('지휘', 'Lead') : ROW_NAME(i),
    bars: row.bars.map((b) => ({ ...b, id: b.id.replace(/-\d+$/, '') })),
  }))
  const merged = k === 4 && only === 'tall' ? [...rows.slice(0, 3), { ...rows[3], id: 'helper-34', label: T('보조 3 · 4', 'Helpers 3–4') }] : rows
  return {
    kind: 'timeline',
    title: T('기다림 · 초', 'Wait · seconds'),
    rows: merged,
    span: SPAN,
    ticks: [0, 5, 10].map((n) => ({ at: n, text: T(`${n}`, `${n}`) })),
    maxWidth: { wide: 300, tall: 400 },
    at: AT.panel,
    ...(only ? { only } : {}),
  }
}
/** 넓은 배치는 줄을 다 그리고, 좁은 배치는 합친 줄 — 같은 단계에 둘을 두고 only로 가른다 */
const timelines = (k: HelperCount): Record<string, TimelineEntity> => (k === 4 ? { timeline: timeline({ k, only: 'wide' }), timelineTall: timeline({ k, only: 'tall' }) } : { timeline: timeline({ k }) })

// ── 선 ────────────────────────────────────────────────────

const SIDE = { run: 0.15, result: 0.45 }
const fillCalls = callLinkTo({ segment: 'calls', from: { roof: 0.6, across: 0.25 }, at: 0.5 })
const fillHands = { ...callLinkTo({ segment: 'hands', from: { roof: 0.6, across: 0.25 }, at: 0.25 }), label: T('맡기기 쓰기', 'writes the handoffs'), shortLabel: T('쓰기', 'writes') }
const runReviews = runLinkTo({ segment: 'calls', side: SIDE, at: 0.3 })
const resultReviews = resultLinkTo({ segment: 'reviews', side: SIDE, at: 0.7 })
/** 맡기기 구간 → 보조 에이전트: 챗봇이 맡긴 글로 모델을 새 띠로 부른다 */
const handLink: Link = {
  from: 'window',
  to: 'helpers',
  fromAnchor: { segment: 'hands', at: 0.8, across: 1 },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: 50, tall: 40 },
  label: T('맡기기', 'hands off'),
}
/** 보조 에이전트 → 요약 구간: 요약이 맡기기의 도구 결과다 */
const backLink: Link = {
  from: 'helpers',
  to: 'window',
  fromAnchor: { roof: 0.5, across: 0.5 },
  toAnchor: { segment: 'summaries', at: 0.5, across: 1 },
  over: { wide: 50, tall: 40 },
  label: T('요약', 'summary'),
}
const orderRun = runLinkTo({ segment: 'order', side: SIDE, at: 0.3 })
const checkLink: Link = {
  from: 'window',
  to: 'staff',
  fromAnchor: { segment: 'refund', at: 0.6, across: 0 },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: 60, tall: 50 },
  label: T('확인', 'check'),
}

// ── 흐름 ──────────────────────────────────────────────────

const readFlow = ({ id, read }: { id: string; read: number }) => burst({ id, route: 'read', kind: 'prompt', count: readCount(read), gap: 6 })

// ── 7단계: 몇에게 ─────────────────────────────────────────

const SLIDER_DEFAULT = HELPER_COUNTS.length - 1 // 넷
const countOf = (value: ControlValue): HelperCount => HELPER_COUNTS[Math.max(0, Math.min(HELPER_COUNTS.length - 1, Number(value)))]
export const countView = (value: ControlValue) => {
  const k = countOf(value)
  const r = RUNS[k]
  // 보조 에이전트 하나는 2단계처럼 창이 넘쳐 끝나지 못한다 — 기다림(칩 · 시간 줄)을 그리지 않는다
  const over = r.helper.peak > WINDOW
  const scene: Scene = {
    entities: { window: leadStrip({ body: 'summaries', helpers: k }), model: lead, helpers: helpersCard({ k }), ...(over ? {} : timelines(k)) },
    links: {},
    flows: [],
  }
  const metrics = chips({
    fullest: r.fullest,
    total: r.total,
    ...(over ? {} : { wait: r.wait.side }),
    checked: 0,
    tones: { ...(over ? { fullest: 'bad' as const } : {}), ...(k === 4 ? { total: 'bad' as const } : {}) },
  })
  const announce = over
    ? T(`보조 에이전트 ${k}. 가장 찬 창 ${fmt(r.fullest)}토큰으로 넘침, 토큰 합 ${fmt(r.total)}.`, `${k} helper agent. Fullest window ${fmt(r.fullest)} tokens, over the limit, ${fmt(r.total)} tokens in total.`)
    : T(
        `보조 에이전트 ${k}. 가장 찬 창 ${fmt(r.fullest)}토큰, 토큰 합 ${fmt(r.total)}, 기다림 ${s1(r.wait.side)}초.`,
        `${k} helper agents. Fullest window ${fmt(r.fullest)} tokens, ${fmt(r.total)} tokens in total, ${s1(r.wait.side)} s wait.`,
      )
  return { scene, metrics, announce }
}

// ── 단계 ──────────────────────────────────────────────────

const N = {
  calls: SOLO.calls,
  solo: SOLO.filled,
  over: SOLO.filled - WINDOW,
  soloTotal: SOLO.total,
  soloWait: SOLO.wait,
  peak: FOUR.helper.peak,
  lead: FOUR.lead,
  total: FOUR.total,
  side: FOUR.wait.side,
  line: FOUR.wait.line,
  // 띠의 구간 크기(도구 결과마다 이름표 3을 품는다) — 본문 수가 범례와 같게
  reviews: SOLO.filled - SOLO.calls,
  summaries: FOUR.lead - FOUR.leadCalls,
  slower: Math.round((FOUR.wait.side - SOLO.wait) * 10) / 10,
}
const S = PRODUCTS

const steps: Step[] = [
  {
    short: T('많이 읽는 일', 'A lot to read'),
    chapter: 'setup',
    title: T('후보 넷의 리뷰를 읽어야 답할 수 있어요', 'To answer, the chatbot has to read reviews for four products'),
    body: [
      T(
        `같은 쇼핑몰 챗봇에 고객이 이렇게 물어요. "${QUESTION.ko}" 챗봇은 ${S.lined.name.ko} · ${S.snow.name.ko} · ${S.hiking.name.ko} · ${S.sneakers.name.ko}를 후보로 골라, 상품마다 리뷰 모음을 읽으려 해요.`,
        `A customer asks the same shop chatbot: "${QUESTION.en}" The chatbot picks four candidates (fleece-lined boots, snow boots, hiking boots and insulated sneakers) and sets out to read the reviews for each.`,
      ),
      T(
        `"${AGENT.title.ko}" 레슨처럼 모델은 요청서, 곧 도구 호출(tool call)을 넷 한꺼번에 써요. "리뷰 찾기" 도구는 상품마다 리뷰 모음 ${TK.review}토큰을 돌려줘요. 띠는 지금 ${fmt(N.calls)}토큰이에요.`,
        `As in "${AGENT.title.en}," the model writes four tool calls at once. The "Find reviews" tool returns ${TK.review} tokens of reviews per product. The strip is at ${fmt(N.calls)} tokens.`,
      ),
      T('숫자는 모두 설명을 위한 견본이에요.', 'All the numbers are examples.'),
    ],
    changes: [
      T('+ 띠 · 지휘 에이전트 · 리뷰 찾기', '+ The strip, lead agent and Find reviews'),
      T(`+ 띠: 창 ${fmt(WINDOW)}, 설정 · 질문 · 리뷰 찾기 ×4, ${fmt(N.calls)}토큰`, `+ Strip: window ${fmt(WINDOW)}, setup, question, Find reviews ×4, ${fmt(N.calls)} tokens`),
      T('+ 표: 후보 넷', '+ Table: four candidates'),
      T('+ 띠 → 모델: 읽기, 모델 → 도구 호출: 요청서 쓰기', '+ Strip → model: read, model → tool call: writes the call'),
    ],
    metrics: chips({ fullest: N.calls, total: LEAD_FIRST, checked: 0 }),
    scene: {
      entities: { window: leadStrip({ body: 'calls' }), model: lead, tools: reviewTools, panel: productsCard },
      links: { read: readLink, fill: fillCalls },
      flows: [readFlow({ id: 'read-s1', read: LEAD_FIRST }), burst({ id: 'fill-s1', route: 'fill', kind: 'token', count: packetsOf(CALLS(N_PRODUCTS)), after: 'read-s1' })],
    },
  },
  {
    short: T('넘침', 'Overflow'),
    chapter: 'problem',
    title: T('리뷰 넷이 한꺼번에 붙자 창이 넘쳐요', 'Four sets of reviews arrive at once and overflow the window'),
    body: [
      T(
        `리뷰 넷(이름표까지 ${fmt(N.reviews)}토큰)이 붙자 띠는 ${fmt(N.solo)}토큰, 창을 ${fmt(N.over)}토큰 넘었어요. 질문 하나에 읽을 것이 창보다 많아요.`,
        `With the four sets of reviews (${fmt(N.reviews)} tokens with their tags) added, the strip reaches ${fmt(N.solo)} tokens, ${fmt(N.over)} over the window. One question brings more to read than the window holds.`,
      ),
      T(
        `"${MEMORY.title.ko}" 레슨에서 본 것처럼 넘친 띠는 요약할 수 없어요. 오래된 것부터 빼면 고객의 질문부터 밀려나요.`,
        `As in "${MEMORY.title.en}," an overflowing strip can't be summarized. Dropping the oldest part first would push out the customer's question.`,
      ),
    ],
    changes: [
      T('- 표 · 읽기 · 요청서 쓰기 선', '- The table, and read and writes-the-call lines'),
      T(`~ 띠: 리뷰 넷이 붙어 ${fmt(N.solo)}토큰(넘침 ${fmt(N.over)})`, `~ Strip: four sets of reviews added, ${fmt(N.solo)} tokens (${fmt(N.over)} over)`),
      T('+ 실행 · 도구 결과 선', '+ Run and tool result lines'),
      T('~ 지표 칩: 가장 찬 창 나빠짐', '~ Metric chips: fullest window is worse'),
    ],
    metrics: chips({ fullest: N.solo, total: N.soloTotal, checked: 0, tones: { fullest: 'bad' } }),
    scene: {
      entities: { window: leadStrip({ body: 'reviews' }), model: lead, tools: reviewTools },
      links: { run: runReviews, result: resultReviews },
      flows: [
        burst({ id: 'run-s2', route: 'run', kind: 'call', count: 1 }),
        burst({ id: 'result-s2', route: 'result', kind: 'result', count: 12, after: 'run-s2' }),
      ],
    },
  },
  {
    short: T('맡기기', 'Handing off'),
    chapter: 'technique',
    title: T('읽는 일을 보조 에이전트에게 맡겨요', 'Hand the reading to helper agents'),
    body: [
      T(
        `이번에는 챗봇이 리뷰를 직접 찾지 않고 일을 나눠 맡겨요. 맡기는 쪽을 지휘 에이전트라고 불러요. 지휘 에이전트는 상품마다 "맡기기" 도구 호출을 써요. 무엇을 읽고 무엇을 돌려줄지 적은 짧은 글(${TK.handoff}토큰)이에요.`,
        `This time the chatbot doesn't look up the reviews itself. It hands the reading out, and the side that hands it out is the lead agent. The lead agent writes a "Hand off" tool call per product, a short note (${TK.handoff} tokens) saying what to read and what to send back.`,
      ),
      T(
        `챗봇은 그 글로 새 띠를 만들어 모델과 왕복을 이어 가요. 이 새 띠의 왕복을 <span class="term">보조 에이전트</span>라고 불러요. 모델은 같고 띠만 달라요.`,
        `The chatbot starts a fresh strip with that note and keeps the round trips going with the model. Those round trips on the new strip are a <span class="term">helper agent</span>. It's the same model, called again with a different strip.`,
      ),
    ],
    forBuilders: T(
      '서브에이전트(subagent)는 도구 하나로 만들 수 있어요. 입력은 맡긴 글, 출력은 요약이에요. 보조 에이전트의 시스템 프롬프트와 도구 목록은 따로 정해요.',
      'A subagent can be built as one tool. Its input is the handoff note and its output is the summary. Give the subagent its own system prompt and tool list.',
    ),
    changes: [
      T('- 도구 · 실행 · 도구 결과 선', '- The tools, and run and tool result lines'),
      T('+ 읽기 · 맡기기 쓰기 선', '+ Read and writes-the-handoffs lines'),
      T(`~ 띠: 리뷰 찾기 대신 맡기기 ×4, ${fmt(N.calls)}토큰`, `~ Strip: Hand off ×4 instead of Find reviews, ${fmt(N.calls)} tokens`),
      T('+ 보조 에이전트(×4), 맡기기 구간 → 보조 에이전트: 맡기기', '+ Helper agents (×4), Hand off segment → helpers: hands off'),
      T('+ 문서 카드: 맡긴 글', '+ Document card: handoff'),
      T('~ 지표 칩: 가장 찬 창 좋아짐', '~ Metric chips: fullest window is better'),
    ],
    metrics: chips({ fullest: N.calls, total: LEAD_FIRST, checked: 0, tones: { fullest: 'good' } }),
    scene: {
      entities: { window: leadStrip({ body: 'hands' }), model: lead, helpers: helpersCard(), doc: handoffCard },
      links: { read: readLink, fill: fillHands, hand: handLink },
      flows: [
        readFlow({ id: 'read-s3', read: LEAD_FIRST }),
        burst({ id: 'fill-s3', route: 'fill', kind: 'token', count: packetsOf(CALLS(N_PRODUCTS)), after: 'read-s3' }),
        burst({ id: 'hand-s3', route: 'hand', kind: 'call', count: N_PRODUCTS, gap: 10, after: 'fill-s3' }),
      ],
    },
  },
  {
    short: T('제 창', 'Own window'),
    chapter: 'technique',
    title: T('보조 에이전트는 저마다 제 창에서 읽어요', 'Each helper agent reads in its own window'),
    body: [
      T(
        `보조 에이전트 넷은 저마다 제 띠를 가져요. 맡긴 글을 읽고 리뷰 찾기를 써서 리뷰 ${TK.review}토큰을 읽어요. ${fmt(WINDOW)}토큰 창에 ${fmt(N.peak)}토큰이라 넉넉해요.`,
        `Each of the four helper agents has its own strip. It reads its note, calls Find reviews and reads ${TK.review} tokens of reviews. Its window holds ${fmt(N.peak)} of ${fmt(WINDOW)} tokens, with room to spare.`,
      ),
      T(
        '보조 에이전트는 지휘 에이전트의 띠를 보지 못하고 맡긴 글만 봐요. 그래서 맡긴 글에 필요한 것을 모두 적어야 해요.',
        "A helper agent can't see the lead agent's strip, only its own note. So the note has to carry everything the helper needs.",
      ),
    ],
    changes: [
      T('- 띠 · 지휘 에이전트 · 보조 에이전트 · 읽기 · 맡기기 쓰기 · 맡기기 선 · 문서 카드', '- The strip, lead agent, helpers, read, writes-the-handoffs and hands-off lines, and document card'),
      T('+ 바닥 영역: 보조 에이전트 넷 중 둘(스노 부츠 · 등산화)', '+ Floor area: two of the four helpers (snow boots, hiking boots)'),
      T(`+ 배지: 보조 에이전트마다 ${fmt(N.peak)} / ${fmt(WINDOW)}`, `+ Badges: ${fmt(N.peak)} / ${fmt(WINDOW)} on each helper`),
      T(`~ 지표 칩: 가장 찬 창 ${fmt(N.peak)}, 토큰 합 —`, `~ Metric chips: fullest window ${fmt(N.peak)}, total tokens —`),
    ],
    metrics: chips({ fullest: N.peak, checked: 0 }),
    scene: {
      entities: { zone, ...zoneHelpers },
      links: {},
      flows: [],
    },
  },
  {
    short: T('요약만', 'Summaries only'),
    chapter: 'tradeoff',
    title: T('지휘 에이전트는 요약만 받아요', 'The lead agent gets only the summaries'),
    body: [
      T(
        `보조 에이전트가 쓴 요약(상품 하나에 ${TK.summary}토큰)이 맡기기의 도구 결과로 돌아와요. 리뷰 넷(${fmt(N.reviews)}토큰)이 요약 넷(${N.summaries}토큰)이 되어, 지휘 에이전트의 띠는 ${N.lead}토큰이에요.`,
        `Each helper's summary (${TK.summary} tokens per product) comes back as the tool result of the handoff. the reviews (${fmt(N.reviews)} tokens) become summaries (${N.summaries} tokens), and the lead agent's strip is at ${N.lead} tokens.`,
      ),
      T(
        `대신 지휘 에이전트는 리뷰를 보지 못해요. 요약에 없는 것은 몰라요. 토큰 합은 ${fmt(N.total)}토큰으로, 혼자 읽을 때(${fmt(N.soloTotal)})보다 많아요. 보조 에이전트마다 설정을 따로 읽고 요약을 따로 쓰기 때문이에요.`,
        `In exchange, the lead agent never sees the reviews. Whatever the summaries leave out, it doesn't know. The total comes to ${fmt(N.total)} tokens, more than reading alone (${fmt(N.soloTotal)}), because every helper reads its own setup and writes its own summary.`,
      ),
    ],
    forBuilders: T(
      `"${SPECIFIC.title.ko}" 레슨처럼, 맡긴 글에 돌려받을 꼴(항목과 길이)을 적어요. 요약을 구조화 출력으로 받으면 지휘 에이전트가 견주기 쉬워요.`,
      `As in "${SPECIFIC.title.en}," say in the handoff what shape to send back (which items, how long). Asking for the summary as structured output makes the summaries easy to compare.`,
    ),
    changes: [
      T('- 바닥 영역 · 배지', '- The floor area and badges'),
      T(`+ 띠: 요약 ×4가 붙어 ${N.lead}토큰`, `+ Strip: summaries ×4 added, ${N.lead} tokens`),
      T('+ 지휘 에이전트 · 보조 에이전트 · 읽기 선', '+ Lead agent, helpers and read line'),
      T('+ 보조 에이전트 → 요약 구간: 요약, 문서 카드: 요약', '+ Helpers → summaries: summary, document card: summary'),
      T('~ 지표 칩: 토큰 합 나빠짐', '~ Metric chips: total tokens is worse'),
    ],
    metrics: chips({ fullest: N.peak, total: N.total, checked: 0, tones: { total: 'bad' } }),
    scene: {
      entities: { window: leadStrip({ body: 'summaries' }), model: lead, helpers: helpersCard(), doc: summaryCard },
      links: { back: backLink, read: readLink },
      flows: [
        burst({ id: 'back-s5', route: 'back', kind: 'result', count: N_PRODUCTS, gap: 10 }),
        { ...readFlow({ id: 'read-s5', read: N.lead }), after: 'back-s5' },
      ],
    },
  },
  {
    short: T('나란히', 'Side by side'),
    chapter: 'technique',
    title: T('맡긴 일은 나란히 돌려야 빨라져요', 'Handed-off work only saves time side by side'),
    body: [
      T(
        `챗봇이 보조 에이전트 넷을 한꺼번에 나란히 부르면 기다림은 ${s1(N.side)}초예요. 하나씩 차례로 부르면 ${s1(N.line)}초가 걸려요.`,
        `If the chatbot runs all four helpers side by side, the wait is ${s1(N.side)} seconds. Running them one after another takes ${s1(N.line)} seconds.`,
      ),
      T(
        `창이 넉넉해 혼자 한 번에 읽었다면 ${s1(N.soloWait)}초였어요. 맡기면 보조 에이전트가 리뷰 찾기를 한 번 더 쓰고 요약까지 써서 ${s1(N.slower)}초 느려져요. 맡기는 까닭은 빠름이 아니라 창이에요.`,
        `If the window had room and the chatbot read everything alone, it would have taken ${s1(N.soloWait)} seconds. Handing off is ${s1(N.slower)} seconds slower, because each helper writes its own Find reviews call and then a summary. The reason to hand off is the window, not speed.`,
      ),
    ],
    changes: [
      T('- 읽기 · 요약 선 · 문서 카드', '- The read and summary lines and document card'),
      T(`+ 시간 줄: 지휘 · 보조 넷, ${s1(N.side)}초`, `+ Timeline: lead and four helpers, ${s1(N.side)} s`),
      T(`~ 지표 칩: 기다림 ${s1(N.side)}초`, `~ Metric chips: wait ${s1(N.side)} s`),
    ],
    metrics: chips({ fullest: N.peak, total: N.total, wait: N.side, checked: 0 }),
    scene: {
      entities: { window: leadStrip({ body: 'summaries' }), model: lead, helpers: helpersCard(), ...timelines(4) },
      links: {},
      flows: [],
    },
  },
  {
    short: T('몇에게', 'How many'),
    chapter: 'tradeoff',
    title: T('많이 나눌수록 빠르지만 토큰이 늘어요', 'More helpers are faster but use more tokens'),
    body: [
      T(
        `그림 아래 만져 보기에서 보조 에이전트를 1 · 2 · 4로 바꿔 볼 수 있어요. 하나면 그 하나가 리뷰 넷을 다 읽어 창이 ${fmt(RUNS[1].helper.peak)}토큰으로 넘쳐요. 넘침을 옮겼을 뿐이에요.`,
        `In Try it, under the picture, you can set the helpers to 1, 2 or 4. With one, it reads all four sets of reviews and its window overflows at ${fmt(RUNS[1].helper.peak)} tokens. All that moved was the overflow.`,
      ),
      T(
        `둘이면 보조 에이전트마다 ${fmt(RUNS[2].helper.peak)}토큰(창의 89%), 기다림 ${s1(RUNS[2].wait.side)}초, 토큰 합 ${fmt(RUNS[2].total)}이에요. 넷이면 ${fmt(N.peak)}토큰, ${s1(N.side)}초, ${fmt(N.total)}토큰이에요. 창과 기다림을 얻고 토큰을 더 써요.`,
        `With two, each window holds ${fmt(RUNS[2].helper.peak)} tokens (89% of the window), the wait is ${s1(RUNS[2].wait.side)} seconds and the total is ${fmt(RUNS[2].total)} tokens. With four, it's ${fmt(N.peak)} tokens, ${s1(N.side)} seconds and ${fmt(N.total)} tokens. You gain window room and time, and spend more tokens.`,
      ),
    ],
    changes: [
      T('+ 만져 보기: 보조 에이전트 수', '+ Try it: number of helpers'),
      T('~ 띠 · 보조 에이전트 · 시간 줄: 고른 수를 따라(하나면 넘쳐 시간 줄 없음)', '~ Strip, helpers and timeline follow the chosen count (with one, it overflows and the timeline goes)'),
      T('~ 배지: 보조 에이전트 수', '~ Badge: helper count'),
    ],
    control: {
      type: 'slider',
      id: 'helpers',
      label: T('보조 에이전트 수', 'Helper agents'),
      min: 0,
      max: HELPER_COUNTS.length - 1,
      step: 1,
      initial: SLIDER_DEFAULT,
      format: (v) => T(`${HELPER_COUNTS[v]}`, `${HELPER_COUNTS[v]}`),
    },
    view: countView,
    ...(() => {
      const s = countView(SLIDER_DEFAULT)
      return { metrics: s.metrics, scene: s.scene }
    })(),
  },
  {
    short: T('멈춤', 'Pausing'),
    chapter: 'solution',
    title: T('되돌릴 수 없는 일은 멈추고 확인받아요', 'Pause irreversible actions for an OK'),
    body: [
      T(
        `고객이 이어서 써요. "${FOLLOW_UP.ko}" 보조 에이전트에게는 찾아보는 도구만 줘요. 바꾸는 도구는 지휘 에이전트만 가져요. 그림의 띠에는 앞의 대화를 빼고 이번 도구 호출만 그렸어요.`,
        `The customer writes back: "${FOLLOW_UP.en}" The helper agents only get lookup tools. Only the lead agent has tools that change things. The strip in the picture leaves out the earlier conversation and shows only these tool calls.`,
      ),
      T(
        `주문 넣기는 되돌릴 수 있어 바로 실행해요. 이 쇼핑몰에서 환불은 한 번 보내면 되돌릴 수 없어, "${TRUST.title.ko}" 레슨의 확인 문에서 멈추고 상담원이 확인할 때까지 기다려요.`,
        `Placing the order can be undone, so it runs right away. In this shop, a refund can't be taken back once it's sent, so it stops at the checkpoint from "${TRUST.title.en}" and waits for the support team's OK.`,
      ),
    ],
    forBuilders: T(
      '바꾸는 도구는 서브에이전트의 도구 목록에서 빼요. 되돌릴 수 없는 도구 호출은 실행 전에 사람의 확인을 기다리게 해요(휴먼 인 더 루프).',
      "Leave tools that change things out of a subagent's tool list. Make irreversible tool calls wait for a person's OK before they run (human in the loop).",
    ),
    changes: [
      T('- 보조 에이전트 · 시간 줄 · 만져 보기', '- The helpers, timeline and Try it'),
      T('~ 띠: 앞의 대화를 빼고 고객의 둘째 말, 주문 넣기 · 환불 처리 도구 호출, 환불에 확인 기다림', '~ Strip: earlier conversation left out, the follow-up, Place order and Issue refund tool calls, Awaiting OK on the refund'),
      T('+ 주문 · 환불 도구, 상담원, 주문 넣기 → 도구: 실행, 환불 처리 → 상담원: 확인', '+ Order and refund tools, support team, Place order → tools: run, Issue refund → support team: check'),
      T('+ 표: 도구마다', '+ Table: each tool'),
      T('~ 지표 칩: 사람 확인 1번', '~ Metric chips: checked once'),
    ],
    metrics: chips({ checked: 1 }),
    scene: {
      entities: { window: pauseStrip(), model: lead, tools: shopTools, staff, panel: { ...toolsCard, only: 'tall' } },
      links: { run: orderRun, check: checkLink },
      flows: [burst({ id: 'run-s8', route: 'run', kind: 'call', count: 1 }), burst({ id: 'check-s8', route: 'check', kind: 'call', count: 1, after: 'run-s8' })],
    },
  },
  {
    short: T('언제', 'When'),
    chapter: 'insight',
    title: T('언제 맡기고 언제 묻나', 'When to hand off, when to ask'),
    body: [
      T(
        '읽을 것이 창보다 많으면 맡기고, 적으면 혼자 해요. 맡길 때마다 토큰과 요약 쓰기가 더 들어요.',
        'Hand off when there is more to read than the window holds, and do it alone when there is little. Every handoff costs tokens and a summary to write.',
      ),
      T(
        '고객의 말이 모호하면(예산을 말하지 않았으면) 맡기기 전에 고객에게 물어요. 되돌릴 수 없는 일은 누가 맡든 사람의 확인을 받아요.',
        "If the request is unclear (no budget given), ask the customer before handing anything off. Anything that can't be undone needs a person's OK, whoever runs it.",
      ),
    ],
    changes: [
      T('- 도구 · 상담원 · 표: 도구마다 · 실행 · 확인 선', '- The tools, support team, table: each tool, and run and check lines'),
      T(`~ 띠: 요약 ×4까지, ${N.lead}토큰`, `~ Strip: up to the summaries, ${N.lead} tokens`),
      T('+ 보조 에이전트, 표: 언제 맡기고 언제 묻나', '+ Helpers, table: when to hand off, when to ask'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: leadStrip({ body: 'summaries' }), model: lead, helpers: helpersCard(), panel: whenCard },
      links: {},
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('나눠 맡기기와 멈춤', 'Delegating and pausing'),
    body: [
      T(
        '읽을 것이 많은 일은 보조 에이전트에게 맡겨요. 보조 에이전트는 제 창에서 읽고 요약만 돌려주니, 지휘 에이전트의 창이 덜 차요. 대신 토큰 합이 늘고 지휘 에이전트는 요약만 봐요.',
        "Hand reading-heavy work to helper agents. Each reads in its own window and sends back only a summary, so the lead agent's window stays emptier. In exchange, total tokens go up and the lead agent sees only summaries.",
      ),
      T(
        `맡긴 일은 나란히 돌려야 빨라요. 되돌릴 수 없는 일은 맡기지 않고 멈춰서 확인받아요. 답까지 넣으면 지휘 에이전트의 띠는 ${N.lead + TK.answer}토큰이에요.`,
        `Run handed-off work side by side to save time. Keep irreversible actions away from helpers and pause them for an OK. With the answer added, the lead agent's strip is ${N.lead + TK.answer} tokens.`,
      ),
    ],
    callout: NEXT_READY
      ? {
          kind: 'next',
          text: T(
            `만드는 사람 길의 다음 레슨은 ${NEXT_MODULE!.number} ${NEXT_MODULE!.title.ko}의 "${NEXT_READY.title.ko}" 레슨이에요.`,
            `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in ${NEXT_MODULE!.number}, ${NEXT_MODULE!.title.en}.`,
          ),
        }
      : undefined,
    changes: [
      T('- 표: 언제 맡기고 언제 묻나', '- Table: when to hand off, when to ask'),
      T(`~ 띠: 답까지 ${N.lead + TK.answer}토큰`, `~ Strip: ${N.lead + TK.answer} tokens up to the answer`),
      T('+ 표: 나눠 맡기기와 멈춤', '+ Table: delegating and pausing'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: leadStrip({ body: 'summaries', answer: true }), model: lead, helpers: helpersCard(), panel: recap },
      links: {},
      flows: [],
    },
  },
]

export const delegationAndPausing: Lesson = {
  id: 'delegation-and-pausing',
  title: T('나눠 맡기기와 멈춤', 'Delegating and pausing'),
  summary: T(
    '읽을 것이 많은 일은 다른 에이전트에게 나눠 맡기고 요약만 받아요. 되돌릴 수 없는 일은 멈추고 확인받아요.',
    "Hand reading-heavy work to helper agents and take back only their summaries. Pause irreversible actions for a person's OK.",
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'fullest', label: T('가장 찬 창', 'Fullest window'), icon: 'window' },
    { id: 'total', label: T('토큰 합', 'Total tokens'), icon: 'network' },
    { id: 'wait', label: T('기다림', 'Wait'), icon: 'timer' },
    { id: 'checked', label: T('사람 확인', 'Checked'), icon: 'user' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('요청서', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('일을 다른 에이전트에게 맡기는 것도 도구 호출 하나라고 말할 수 있어요', 'Explain that handing work to another agent is one more tool call'), step: 3 },
    {
      text: T('지휘 에이전트는 요약만 보니, 맡긴 글에 돌려받을 것을 적어야 한다는 것을 알아요', 'Know that the lead agent sees only summaries, so the handoff must say what to report back'),
      step: 5,
    },
    { text: T('맡긴 일은 나란히 돌려야 빨라진다는 것을 알아요', 'Know that handed-off work only saves time when it runs side by side'), step: 6 },
    {
      text: T('보조 에이전트가 많을수록 빠르고 창은 덜 차지만 토큰 합은 는다는 것을 알아요', 'Know that more helper agents means faster runs and emptier windows, but more tokens in total'),
      step: 7,
    },
    { text: T('되돌릴 수 없는 일은 맡기지 않고 멈춰서 확인받게 만들 수 있어요', "Keep irreversible actions out of helpers' hands and pause them for a person's OK"), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_26 = { N, SOLO, NEXT_READY, leadStrip, timeline }
