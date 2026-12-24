// 31강: 스트리밍(개발자 과정, 운영 모듈의 둘째). 설계는 docs/lessons/31-streaming.md, 글은 docs/writing.md 7.33절.
// 9초 동안 빈 화면 → 모델은 이미 쓰고 있었다 → 쓰는 대로 보내면 0.4초 → 전체는 그대로 → 답 길이를 바꿔 본다 →
// 멈추기, 반쯤 온 도구 호출, 보여 주기 전 검사, 끊긴 답(모두 답이 스트리밍으로 오는 도중이라서 생기는 일).
// 숫자는 예시이고 lib/streaming.ts에서 계산한다. 두 경우에 달라지는 곳은 가운데 앱이라 고객, 챗봇 앱, 모델을 한 줄로 세운다
import { speedOf } from '../../engine/packets'
import type { BubbleEntity, CardEntity, DeviceEntity, Entity, Link, PanelEntity, PanelLine, Placement, Scene, Text, TimelineEntity, TimelineRow } from '../../engine/types'
import { bubble, fmt, metricsOf, model as shopModel, phone as shopPhone, s1, seconds, T } from '../lib'
import { ANSWER_LENGTHS, ASK_ALL, FIRST_WAIT, REFUND_TOKENS, WRITE_SPEED } from '../lib/shop'
import { CHECK_SECONDS, CUT, LENGTH_STEPS, LONG, READ_SPEED, SENTENCE_TOKENS, showAt, SPEED_RATIO, STOP, TOOL_TRIP } from '../lib/streaming'
import { ORDER_DAY, TOOLS, VALUE_NAME } from '../lib/tools'
import { burst, FILL_GAP, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'streaming', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const TOOL_USE = lessonMeta('tool-use')!
const STRUCTURED = lessonMeta('structured-output')!
const CACHE = lessonMeta('prompt-cache')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!

// ── 수 ────────────────────────────────────────────────────

const WHOLE = showAt({ tokens: LONG, mode: 'whole' })
const STREAM = showAt({ tokens: LONG, mode: 'stream' })
const SENTENCE = showAt({ tokens: LONG, mode: 'sentence' })
const CHECKED = showAt({ tokens: LONG, mode: 'checked' })
const WRITING = LONG / WRITE_SPEED
const SHORT = showAt({ tokens: REFUND_TOKENS, mode: 'whole' })

// ── 이름 ──────────────────────────────────────────────────

/** 고객 화면에 뜨는 때를 잰다. 모델의 첫 토큰은 늘 0.4초쯤이라 영어 이름을 1강의 "Time to first token"과 다르게 쓴다 */
const FIRST_LABEL = T('첫 글자까지', 'Time to first text')
const TOTAL_LABEL = T('전체', 'Total time')
const WRITTEN_LABEL = T('쓴 토큰', 'Tokens written')
const WHOLE_ROW = T('한꺼번에', 'All at once')
const STREAM_ROW = T('스트리밍', 'Streaming')
const LENGTH_LABEL = T('답 길이', 'Answer length')
const SCREEN = T('고객 화면', "Customer's screen")
/** 고객 화면의 이름 줄: "고객 화면 · 430토큰" */
const screenName = (note: Text) => T(`${SCREEN.ko} · ${note.ko}`, `${SCREEN.en} · ${note.en}`)
const tokens = (n: number) => T(`${fmt(n)}토큰`, `${fmt(n)} tokens`)
const BUSY = T('주문을 찾고 있어요', 'Looking it up')
const CUT_NOTE = T('답이 끊겼어요', 'The answer was cut off')

// ── 지표 ──────────────────────────────────────────────────

/** 첫 글자까지, 전체, 쓴 토큰. 나쁨 톤은 다 쓸 때까지 빈 화면인 1~2단계의 첫 글자에만 쓴다 */
const chips = (o: { first?: number; total?: number; written?: number; bad?: true } = {}): Metrics =>
  metricsOf({
    values: {
      first: o.first === undefined ? undefined : seconds(o.first),
      total: o.total === undefined ? undefined : seconds(o.total),
      written: o.written === undefined ? undefined : T(fmt(o.written), fmt(o.written)),
    },
    bad: o.bad ? ['first'] : [],
  })

// ── 요소 ──────────────────────────────────────────────────
// 고객 ← 챗봇 앱 ← 모델이 화면의 가로줄(바닥 +x −y)에 한 줄로 선다. 좁은 배치에서는 앱을 오른쪽에 고정하고 왼쪽에 하나만 둔다.
// 1단계는 고객, 나머지는 모델이다. 그때 고객 화면이라는 것은 말풍선의 이름으로 알린다

const BESIDE_TALL: [number, number] = [-70, 70]
export const POS: Record<'phone' | 'app' | 'model' | 'tool' | 'left' | 'right', Placement> = {
  phone: { wide: [-190, 240], tall: BESIDE_TALL },
  app: { wide: [-60, 110], tall: [60, -60] },
  model: { wide: [70, -20], tall: BESIDE_TALL },
  tool: { wide: [-240, -160], tall: BESIDE_TALL },
  left: { wide: [0.2, 0.3], tall: [0.12, 0.12] },
  right: { wide: [7.4, 0.3], tall: [0.12, 9.6] },
}
const phone: DeviceEntity = { ...shopPhone, at: POS.phone }
const app: CardEntity = { kind: 'card', icon: 'chat', label: T('챗봇 앱', 'Chatbot app'), role: 'system', at: POS.app }
const model: CardEntity = { ...shopModel, at: POS.model }
const tool: CardEntity = { kind: 'card', icon: 'tool', label: T(TOOLS.order.name.ko, TOOLS.order.name.en), role: 'tool', at: POS.tool, only: 'wide' }
const stage = ({ beside = 'model', cards }: { beside?: 'phone' | 'model'; cards: Record<string, Entity> }): Record<string, Entity> => ({
  phone: beside === 'phone' ? phone : { ...phone, only: 'wide' },
  app,
  model: beside === 'model' ? model : { ...model, only: 'wide' },
  ...cards,
})

// ── 고객 화면 ─────────────────────────────────────────────

type Live = NonNullable<BubbleEntity['live']>
/**
 * 고객 화면의 답. 넓은 배치에서는 휴대폰에 닿은 토큰(show)이, 휴대폰이 없는 좁은 배치에서는 앱에 닿은 토큰(write)이 글을 늘린다.
 * 그려지지 않은 선의 흐름은 도착을 세지 않으므로 배치마다 말풍선을 따로 둔다
 */
const screen = ({ wide, tall, ...rest }: Pick<BubbleEntity, 'text' | 'name' | 'source' | 'tone'> & { wide: Live; tall: Live }): Record<'screen' | 'screenTall', Entity> => {
  const base = bubble({ from: 'ai', maxLines: 3, maxWidth: { wide: 260, tall: 330 }, at: POS.left, ...rest })
  return { screen: { ...base, live: wide, only: 'wide' }, screenTall: { ...base, live: tall, only: 'tall' } }
}
/** 세 줄에 다 들어가는 좁은 배치에서 이것이 답의 전부로 보이지 않도록, 앞부분만 적은 답은 "…"로 끝낸다 */
const shownText = ({ text, partial }: (typeof ANSWER_LENGTHS)[number]) => (partial ? T(`${text.ko} …`, `${text.en} …`) : text)
const LONG_TEXT = shownText(ANSWER_LENGTHS.at(-1)!)
const askCard = bubble({ from: 'user', name: T('고객', 'Customer'), text: ASK_ALL, maxWidth: { wide: 260, tall: 330 }, at: POS.left })
const blankCard = bubble({ from: 'ai', name: screenName(T(`${s1(WHOLE.first)}초 동안`, `for ${s1(WHOLE.first)} s`)), text: T('(빈 화면)', '(blank)'), maxWidth: { wide: 260, tall: 330 }, at: POS.right })

// ── 카드 ──────────────────────────────────────────────────

const table = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.right })

/** 막대 길이를 단계 사이에서도 비교할 수 있도록 가로축은 모든 단계에서 같다 */
const timeline = ({ title, rows }: { title: Text; rows: TimelineRow[] }): TimelineEntity => ({
  kind: 'timeline',
  title,
  rows,
  span: 10,
  ticks: [0, 3, 6, 9].map((n) => ({ at: n, text: T(`${n}초`, `${n} s`) })),
  maxWidth: { wide: 300, tall: 400 },
  at: POS.right,
})
const spent = timeline({
  title: T(`${s1(WHOLE.total)}초가 걸린 곳`, `Where the ${s1(WHOLE.total)} seconds went`),
  rows: [
    { id: 'read', label: T('읽기', 'Reading'), bars: [{ id: 'read', from: 0, to: FIRST_WAIT, role: 'user', label: seconds(FIRST_WAIT) }] },
    { id: 'write', label: T('쓰기', 'Writing'), bars: [{ id: 'write', from: FIRST_WAIT, to: WHOLE.total, role: 'model', label: seconds(WRITING) }] },
  ],
})
/** 회색 = 빈 화면, 모델 색 = 글이 보이는 동안. 막대에는 첫 글자가 뜨는 때 하나만 적는다. 보라색 막대의 길이로 읽히지 않도록 "~"를 붙인다("부터"는 600 무대에서 빠진다) */
const showRow = ({ id, label, first, total }: { id: string; label: Text; first: number; total: number }): TimelineRow => ({
  id,
  label,
  bars:
    first >= total
      ? [{ id: 'blank', from: 0, to: first, label: seconds(first) }]
      : [
          { id: 'blank', from: 0, to: first },
          { id: 'shown', from: first, to: total, role: 'model', label: T(`${s1(first)}초~`, `${s1(first)} s+`) },
        ],
})
const SHOWN_TITLE = T('첫 글자가 뜨는 때', 'When the first text appears')
const compare = (n: number) =>
  timeline({
    title: SHOWN_TITLE,
    rows: [
      showRow({ id: 'whole', label: WHOLE_ROW, ...showAt({ tokens: n, mode: 'whole' }) }),
      showRow({ id: 'stream', label: STREAM_ROW, ...showAt({ tokens: n, mode: 'stream' }) }),
    ],
  })
const checks = timeline({
  title: SHOWN_TITLE,
  rows: [
    showRow({ id: 'stream', label: T('바로 보내기', 'Right away'), ...STREAM }),
    showRow({ id: 'sentence', label: T('문장마다 검사', 'By sentence'), ...SENTENCE }),
    showRow({ id: 'whole', label: T('다 쓰고 검사', 'After it ends'), ...CHECKED }),
  ],
})
const SAME = T('그대로', 'same')
const sameCard = table({
  title: T('스트리밍하면 바뀌는 것', 'What streaming changes'),
  lines: [
    word(T('첫 글자', 'First text'), T(`${s1(WHOLE.first)}초 → ${s1(STREAM.first)}초`, `${s1(WHOLE.first)} s → ${s1(STREAM.first)} s`), true),
    word(TOTAL_LABEL, T(`${s1(STREAM.total)}초 ${SAME.ko}`, `${SAME.en}, ${s1(STREAM.total)} s`)),
    word(WRITTEN_LABEL, T(`${LONG} ${SAME.ko}`, `${SAME.en}, ${LONG}`)),
    word(T('비용', 'Cost'), SAME),
  ],
})
const stopCard = table({
  title: T(`${s1(STOP.at)}초에 멈췄을 때`, `Stopped at ${s1(STOP.at)} seconds`),
  lines: [word(WRITTEN_LABEL, T(fmt(STOP.written), fmt(STOP.written))), word(T('쓰지 않은 토큰', 'Tokens never written'), T(fmt(STOP.left), fmt(STOP.left)), true)],
})
const callDoc: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('작성 중인 도구 호출', 'Tool call being written'),
  text: T(
    `도구: ${TOOLS.order.name.ko}\n${VALUE_NAME.date.ko}: 12월 ${ORDER_DAY}일\n${VALUE_NAME.item.ko}: 운동화`,
    `Tool: ${TOOLS.order.name.en}\n${VALUE_NAME.date.en}: Dec ${ORDER_DAY}\n${VALUE_NAME.item.en}: sneakers`,
  ),
  maxWidth: { wide: 260, tall: 330 },
  at: POS.left,
  live: { flow: 'call-write', from: 0, over: 8 },
}
const callCard = table({
  title: T('앱이 하는 일', 'What the app does'),
  lines: [
    word(T('반쯤 왔을 때', 'Half received'), T('실행하지 않음', "doesn't run it")),
    word(T('다 왔을 때', 'Fully received'), T('실행', 'runs it'), true),
    word(T('그동안 화면', 'On screen'), BUSY),
  ],
})
const cutCard = table({
  title: T('앱에 온 것', 'What reached the app'),
  lines: [word(T('토큰', 'Tokens'), T(fmt(CUT.written), fmt(CUT.written))), word(T('종료 신호', 'End signal'), T('없음', 'none'), true)],
})
const recapCard = table({
  title: T('스트리밍', 'Streaming'),
  lines: [
    word(T('첫 글자', 'First text'), T('훨씬 빨리 뜸', 'much sooner'), true),
    word(T('전체 · 비용', 'Total and cost'), SAME),
    word(T('도구 호출', 'Tool call'), T('다 온 뒤 실행', 'run when complete')),
    word(T('종료 신호 없음', 'No end signal'), T('끊긴 답', 'cut off')),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────

/** 지붕을 건너 오른쪽 요소로 간다 */
const ARCH = { fromAnchor: { roof: 0.7, across: 0.4 }, toAnchor: { roof: 0.5, across: 0.4 } } as const
const FLOOR = { fromAnchor: { side: 'bottom', at: 0.5 }, toAnchor: { side: 'right', at: 0.5 } } as const
const askLink: Link = { from: 'phone', to: 'app', ...ARCH, over: { wide: 50, tall: 40 }, label: T('질문', 'question') }
// 모델은 넓은 배치에서 앱의 오른쪽, 좁은 배치에서 왼쪽이라 지붕을 건너는 선이 서로 바뀐다
const sendLink: Link = {
  from: 'app',
  to: 'model',
  fromAnchor: { wide: ARCH.fromAnchor, tall: FLOOR.fromAnchor },
  toAnchor: { wide: ARCH.toAnchor, tall: FLOOR.toAnchor },
  over: { wide: 50, tall: false },
  label: T('질문', 'question'),
}
const writeLink: Link = {
  from: 'model',
  to: 'app',
  fromAnchor: { wide: FLOOR.fromAnchor, tall: ARCH.fromAnchor },
  toAnchor: { wide: FLOOR.toAnchor, tall: ARCH.toAnchor },
  over: { wide: false, tall: 40 },
  label: T('답 토큰', 'answer tokens'),
}
const showLink: Link = { from: 'app', to: 'phone', ...FLOOR, label: T('화면에 표시', 'shown') }
const runLink: Link = { from: 'app', to: 'tool', fromAnchor: 'left', toAnchor: { side: 'bottom', at: 0.5 }, label: T('실행', 'run'), heads: 'both' }

type Run = Pick<Scene, 'links' | 'flows'>
type Play = Run & { wide: Live; tall: Live }
const NO_RUN: Run = { links: {}, flows: [] }

/** 앞 토큰이 모델에서 앱까지 가는 데 걸리는 대략의 시간(초). 스트리밍할 때 앱이 오는 대로 넘기는 것처럼 보이도록 show를 그만큼 늦게 내보낸다 */
const PASS = 0.7
/** 답 하나를 스트리밍한다: 앱에서 멈추지 않고 고객에게 간다. n은 화면에 보이는 묶음의 길이이고 실제 토큰 수가 아니다 */
const streamed = ({ key, n }: { key: string; n: number }): Play => {
  const write = `write-${key}`
  const show = `show-${key}`
  return {
    links: { write: writeLink, show: showLink },
    flows: [burst({ id: write, route: 'write', kind: 'token', count: n }), burst({ id: show, route: 'show', kind: 'token', count: n, delay: PASS })],
    wide: { flow: show, from: 0, over: n },
    tall: { flow: write, from: 0, over: n },
  }
}
/** 2단계: 앱이 다 모은 뒤에 한 묶음으로 보낸다. 화면의 글은 한꺼번에 나타난다 */
const held: Play = {
  links: { write: writeLink, show: showLink },
  flows: [burst({ id: 'write-held', route: 'write', kind: 'token', count: 14 }), burst({ id: 'show-held', route: 'show', kind: 'token', count: 14, gap: 10, after: 'write-held' })],
  wide: { flow: 'show-held', from: 0, over: 1, whole: true },
  tall: { flow: 'write-held', from: 0, over: 14, whole: true },
}
const LONG_PLAY = streamed({ key: 'long', n: 16 })

/**
 * 6단계: 답이 오는 동안 멈추기가 가고, 모델에 닿을 즈음 토큰이 그친다. 멈추기가 답이 다 온 뒤에 떠나면 멈추기 때문에 그친 것으로 보이지 않는다.
 * 앞 토큰이 오는 동안 고객의 멈추기가 앱에 닿고, 그 뒤 토큰은 앱의 멈추기와 함께 간다(좁은 배치에는 고객이 없어 앱의 멈추기만 간다)
 */
const STOP_LABEL = T('멈추기', 'stop')
const BEFORE_STOP = 14
const UNTIL_STOP = 10
const AT_APP = ['write-stop', 'stop-app']
const stopped: Play = {
  links: { ask: { ...askLink, label: STOP_LABEL }, send: { ...sendLink, label: STOP_LABEL }, write: writeLink, show: showLink },
  flows: [
    burst({ id: 'write-stop', route: 'write', kind: 'token', count: BEFORE_STOP }),
    burst({ id: 'show-stop', route: 'show', kind: 'token', count: BEFORE_STOP, delay: PASS }),
    burst({ id: 'stop-app', route: 'ask', kind: 'prompt', count: 1, delay: 0.6 }),
    burst({ id: 'stop-model', route: 'send', kind: 'prompt', count: 1, after: AT_APP }),
    burst({ id: 'write-last', route: 'write', kind: 'token', count: UNTIL_STOP, after: AT_APP }),
    burst({ id: 'show-last', route: 'show', kind: 'token', count: UNTIL_STOP, after: AT_APP, delay: PASS }),
  ],
  wide: { flow: ['show-stop', 'show-last'], from: 0, over: BEFORE_STOP + UNTIL_STOP },
  tall: { flow: ['write-stop', 'write-last'], from: 0, over: BEFORE_STOP + UNTIL_STOP },
}
/** 7단계: 도구 호출이 다 온 뒤에야 실행한다 */
const calling: Run = {
  links: { write: { ...writeLink, label: T('도구 호출', 'tool call') }, run: runLink },
  flows: [
    burst({ id: 'call-write', route: 'write', kind: 'call', count: 8 }),
    { ...burst({ id: 'call-run', route: 'run', kind: 'call', count: 1, after: 'call-write' }), bounce: true, returnKind: 'result', hold: TOOLS.order.run },
  ],
}
/**
 * 8단계: 문장 하나가 다 올 때마다 검사하고 보낸다. 화면의 글도 문장(줄)마다 나타난다.
 * 문장의 마지막 토큰을 따로 둔다. 좁은 배치의 말풍선이 그 토큰만 보고 줄을 한꺼번에 보여 주므로 다 오기 전의 글이 보이지 않는다
 */
const SENTENCES = [1, 2, 3]
const PER_SENTENCE = 5
/** 마지막 토큰이 앞 토큰들 뒤에 같은 간격으로 이어지는 시간(초) */
const LAST_DELAY = ((PER_SENTENCE - 1) * FILL_GAP) / speedOf('token')
const bySentence: Play = {
  links: { write: writeLink, show: showLink },
  flows: SENTENCES.flatMap((i) => {
    const after = i > 1 ? { after: `end-s${i - 1}` } : {}
    return [
      burst({ id: `write-s${i}`, route: 'write', kind: 'token', count: PER_SENTENCE - 1, ...after }),
      burst({ id: `end-s${i}`, route: 'write', kind: 'token', count: 1, delay: LAST_DELAY, ...after }),
      burst({ id: `show-s${i}`, route: 'show', kind: 'token', count: PER_SENTENCE, gap: 10, after: `end-s${i}`, delay: CHECK_SECONDS }),
    ]
  }),
  wide: { flow: SENTENCES.map((i) => `show-s${i}`), from: 0, over: SENTENCES.map(() => PER_SENTENCE) },
  tall: { flow: SENTENCES.map((i) => `end-s${i}`), from: 0, over: SENTENCES.map(() => 1) },
}
const SENTENCE_TEXT = T(
  '환불 규정 전부를 알려 드릴게요.\n첫째, 받은 날부터 7일 안에 신청해요.\n둘째, 신지 않은 새 상품이어야 해요.',
  'Here is the whole return policy.\nFirst, apply within 7 days.\nSecond, the item must be unworn.',
)
/** 9단계: 아홉 번째 묶음에서 끊긴다 */
const cutOff: Play = {
  links: { write: { ...writeLink, label: T('끊김', 'cut off') }, show: showLink },
  flows: [
    { ...burst({ id: 'write-cut', route: 'write', kind: 'token', count: 9 }), failAt: [8] },
    burst({ id: 'show-cut', route: 'show', kind: 'token', count: 8, delay: PASS }),
  ],
  wide: { flow: 'show-cut', from: 0, over: 8 },
  tall: { flow: 'write-cut', from: 0, over: 8 },
}
const LAST_SENTENCE = T('마음이 바뀐 경우에는 배송비를 고객이 내요.', 'If you changed your mind, you pay the return shipping.')
const CUT_TEXT = T(`… 셋째, 배송비예요. ${LAST_SENTENCE.ko}`, `… Third, shipping costs. ${LAST_SENTENCE.en}`)

const run = ({ links, flows }: Run): Run => ({ links, flows })

// ── 5단계 직접 해 보기 ───────────────────────────────────────

const LENGTH_START = LENGTH_STEPS.indexOf(REFUND_TOKENS)
/** 눈으로 비교할 묶음의 길이. 긴 답일수록 길다 */
const LENGTH_BURST = [4, 6, 9, 12, 16]
export const lengthView = (value: ControlValue) => {
  const i = typeof value === 'number' && LENGTH_STEPS[value] !== undefined ? value : LENGTH_START
  const n = LENGTH_STEPS[i]
  const whole = showAt({ tokens: n, mode: 'whole' })
  const stream = showAt({ tokens: n, mode: 'stream' })
  const play = streamed({ key: `n${n}`, n: LENGTH_BURST[i] })
  const scene: Scene = {
    entities: stage({ cards: { ...screen({ text: shownText(ANSWER_LENGTHS[i]), name: screenName(tokens(n)), wide: play.wide, tall: play.tall }), time: compare(n) } }),
    ...run(play),
  }
  const announce = T(
    `${LENGTH_LABEL.ko} ${n}토큰. 첫 글자는 한꺼번에 보내면 ${s1(whole.first)}초, 스트리밍하면 ${s1(stream.first)}초. 전체는 둘 다 ${s1(stream.total)}초.`,
    `${n}-token answer. First text at ${s1(whole.first)} seconds all at once, ${s1(stream.first)} seconds with streaming. Total time is ${s1(stream.total)} seconds either way.`,
  )
  return { scene, metrics: chips({ ...stream, written: n }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('빈 화면', 'Blank screen'),
    chapter: 'problem',
    title: T('긴 답을 기다리는 동안 화면이 비어 있어요', 'The screen stays blank during a long answer'),
    body: [
      T(
        `쇼핑몰 운영자가 챗봇을 모든 고객에게 열었어요. 어떤 고객이 "${ASK_ALL.ko}"라고 묻자, ${s1(WHOLE.first)}초 동안 화면에 아무것도 뜨지 않다가 긴 답이 한꺼번에 나타났어요.`,
        `The shop owner has opened the chatbot to every customer. One of them wrote, "${ASK_ALL.en}." Nothing showed up for ${s1(WHOLE.first)} seconds, and then a long answer appeared all at once.`,
      ),
      T(
        '답은 맞았어요. 하지만 빈 화면을 보다가 챗봇이 멈춘 줄 알고 창을 닫는 고객도 있어요. 그동안 무슨 일이 있었는지 따라가 봐요. 숫자는 모두 설명을 위한 예시예요.',
        'The answer was correct. But some customers look at the blank screen, assume the chatbot has frozen, and close the window. This lesson looks at what was going on during that wait. All the numbers are examples.',
      ),
    ],
    changes: [
      T('+ 고객 · 챗봇 앱 · 모델(좁은 화면에서는 고객 · 챗봇 앱)', '+ Customer, chatbot app and model (on narrow screens, customer and chatbot app)'),
      T('+ 고객 → 앱 → 모델: 질문(좁은 화면에서는 고객 → 앱만)', '+ Customer → app → model: question (on narrow screens, only customer → app)'),
      T(`+ 말풍선: 고객의 질문, ${s1(WHOLE.first)}초 동안 빈 고객 화면`, `+ Bubbles: the customer's question, and a screen that stays blank for ${s1(WHOLE.first)} seconds`),
    ],
    metrics: chips({ ...WHOLE, written: LONG, bad: true }),
    scene: {
      entities: stage({ beside: 'phone', cards: { ask: askCard, blank: blankCard } }),
      links: { ask: askLink, send: sendLink },
      flows: [burst({ id: 'ask-app', route: 'ask', kind: 'prompt', count: 4, gap: 12 }), burst({ id: 'ask-model', route: 'send', kind: 'prompt', count: 4, gap: 12, after: 'ask-app' })],
    },
  },
  {
    short: T('모아 둔 답', 'Held back'),
    chapter: 'setup',
    title: T('모델은 이미 답을 쓰고 있었어요', 'The model was already writing'),
    body: [
      T(
        '고객의 휴대폰과 모델 사이에는 <span class="term">챗봇 앱</span>이 있어요. 고객의 질문을 모델에게 보내고, 모델이 쓴 글을 받아 고객 화면에 보여 주는 프로그램이에요.',
        'Between the customer\'s phone and the model sits the <span class="term">chatbot app</span>. It\'s the program that sends the customer\'s question to the model, receives what the model writes, and shows it on the customer\'s screen.',
      ),
      T(
        `모델은 ${s1(FIRST_WAIT)}초 동안 읽은 다음, 답을 토큰(모델이 글을 읽고 쓰는 단위) 하나씩 써요. 1초에 ${WRITE_SPEED}토큰을 쓰니 ${LONG}토큰짜리 답을 쓰는 데 ${s1(WRITING)}초가 걸려요. 토큰은 모델이 쓰는 대로 앱에 왔어요. 하지만 이 앱은 답이 다 올 때까지 모아 두었다가 한꺼번에 보여 줬어요.`,
        `The model reads for ${s1(FIRST_WAIT)} seconds, then writes the answer one token at a time (a token is the small piece of text a model reads and writes in). At ${WRITE_SPEED} tokens a second, a ${LONG}-token answer takes ${s1(WRITING)} seconds to write. The tokens reached the app as they were written, but this app saved them up and showed the answer only when all of it was in.`,
      ),
    ],
    forBuilders: T(
      '그림에서는 답을 모으는 곳을 앱 하나로 단순하게 그렸어요. 실제로는 API가 답을 모았다가 한 번에 줄 때도 많아요. 보통은 요청할 때 스트리밍 옵션을 켜야 토큰이 쓰는 대로 와요.',
      'The picture puts the holding back in one place, the app. In practice the API often does it, collecting the answer and returning it in one response. You usually have to turn streaming on in the request to get tokens as they\'re written.',
    ),
    changes: [
      T('- 질문 선 · 말풍선 둘', '- The question lines and both bubbles'),
      T('~ 좁은 화면: 고객 자리에 모델', "~ Narrow screens: the model in the customer's place"),
      T('+ 모델 → 앱: 답 토큰이 모임', '+ Model → app: answer tokens pile up'),
      T('+ 앱 → 고객: 다 모은 뒤 한꺼번에(넓은 화면에서만)', '+ App → customer: all at once at the end (wide screens only)'),
      T('+ 말풍선: 한꺼번에 나타나는 답', '+ Bubble: the answer, appearing all at once'),
      T(`+ 타임라인: 읽기 ${s1(FIRST_WAIT)}초, 쓰기 ${s1(WRITING)}초`, `+ Timeline: reading ${s1(FIRST_WAIT)} s, writing ${s1(WRITING)} s`),
    ],
    metrics: chips({ ...WHOLE, written: LONG, bad: true }),
    scene: { entities: stage({ cards: { ...screen({ text: LONG_TEXT, name: screenName(tokens(LONG)), wide: held.wide, tall: held.tall }), time: spent } }), ...run(held) },
  },
  {
    short: T('스트리밍', 'Streaming'),
    chapter: 'technique',
    title: T(`쓰는 대로 보내면 ${s1(STREAM.first)}초에 첫 글자가 떠요`, `Send it as it's written, and text appears at ${s1(STREAM.first)} seconds`),
    body: [
      T(
        '이번에는 앱이 답을 모아 두지 않고, 토큰이 오는 대로 고객 화면에 보내요. 이것을 <span class="term">스트리밍</span>(streaming)이라고 해요.',
        'This time the app doesn\'t save up the answer. It passes each token to the customer\'s screen as soon as it arrives. This is called <span class="term">streaming</span>.',
      ),
      T(
        `첫 글자가 뜨는 때가 ${s1(WHOLE.first)}초에서 ${s1(STREAM.first)}초로 앞당겨졌어요. 타임라인에서 회색은 빈 화면, 보라색은 글이 보이는 동안이에요. 모델이 다 읽고 쓰기 시작하면 고객 화면에도 바로 글이 보여요. 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.`,
        `The first text now appears at ${s1(STREAM.first)} seconds, down from ${s1(WHOLE.first)}. On the timeline, gray is a blank screen and purple is text showing. As soon as the model finishes reading and starts to write, the customer sees it. The picture runs slower than real life so you can follow it.`,
      ),
    ],
    forBuilders: T(
      '서버가 연결 하나를 열어 두고 데이터를 조금씩 이어서 보내는 SSE(server-sent events)를 흔히 써요. 모델에서 앱까지, 앱에서 고객 화면까지 두 구간 모두 스트리밍해야 해요. 중간의 프록시나 CDN이 응답을 모았다가 보내면 화면에는 여전히 한꺼번에 떠요.',
      'A common choice is SSE (server-sent events), where the server keeps one connection open and sends pieces down it. Both legs have to stream, from model to app and from app to screen. If a proxy or CDN in between buffers the response, the text still shows up all at once.',
    ),
    changes: [
      T('~ 앱 → 고객: 토큰이 오는 대로 지나감(넓은 화면에서만)', '~ App → customer: tokens pass through as they arrive (wide screens only)'),
      T('~ 말풍선: 답이 조금씩 늘어남', '~ Bubble: the answer grows bit by bit'),
      T('- 타임라인: 읽기 · 쓰기', '- Timeline: reading and writing'),
      T(`+ 타임라인: 한꺼번에 ${s1(WHOLE.first)}초, 스트리밍 ${s1(STREAM.first)}초`, `+ Timeline: all at once ${s1(WHOLE.first)} s, streaming ${s1(STREAM.first)} s`),
      T(`~ 지표 칩: 첫 글자까지 ${s1(STREAM.first)}초`, `~ Metric chips: ${s1(STREAM.first)} s to first text`),
    ],
    metrics: chips({ ...STREAM, written: LONG }),
    scene: { entities: stage({ cards: { ...screen({ text: LONG_TEXT, name: screenName(tokens(LONG)), wide: LONG_PLAY.wide, tall: LONG_PLAY.tall }), time: compare(LONG) } }), ...run(LONG_PLAY) },
  },
  {
    short: T('그대로인 것', 'What stays'),
    chapter: 'insight',
    title: T(`답이 끝나는 때는 그대로 ${s1(STREAM.total)}초예요`, `The answer still ends at ${s1(STREAM.total)} seconds`),
    body: [
      T(
        `스트리밍한다고 모델이 빨라지지는 않아요. 답은 여전히 ${s1(STREAM.total)}초에 끝나고, 쓴 토큰도 ${LONG}개 그대로라서 비용도 같아요.`,
        `Streaming doesn't make the model any faster. The answer still ends at ${s1(STREAM.total)} seconds, and the model still writes ${LONG} tokens, so the cost is the same too.`,
      ),
      T(
        `그런데도 빠르게 느껴지는 것은 고객이 읽는 속도 때문이에요. 고객이 1초에 ${READ_SPEED}토큰쯤 읽는다고 하면 모델은 그보다 ${SPEED_RATIO}배 빨리 써요. 첫 줄을 읽는 동안 다음 줄이 이미 와 있어서, 첫 글자가 뜬 뒤로는 기다릴 일이 거의 없어요.`,
        `It feels faster because of how people read. Say a customer reads about ${READ_SPEED} tokens a second. The model writes ${SPEED_RATIO} times faster than that. While the customer reads the first line, the next one is already there, so once the first text appears there's hardly any more waiting.`,
      ),
    ],
    forBuilders: T(
      '첫 토큰까지의 시간(TTFT)과 전체 시간을 따로 측정해요. 전체 시간만 재면 스트리밍을 켠 효과가 보이지 않고, 첫 토큰까지의 시간만 재면 쓰는 속도가 느려진 것을 놓쳐요. TTFT는 모델의 첫 토큰이 앱에 도착한 때라서, 고객 화면에 첫 글자가 뜬 때도 따로 측정해요.',
      "Measure time to first token (TTFT) and total time separately. If you only track the total, you won't see what streaming did for you. If you only track TTFT, you'll miss a drop in writing speed. TTFT is when the model's first token reaches your app, so also measure when text first appears on the customer's screen.",
    ),
    changes: [T('- 타임라인', '- The timeline'), T('+ 표: 스트리밍하면 바뀌는 것', '+ Table: what streaming changes')],
    metrics: chips({ ...STREAM, written: LONG }),
    scene: { entities: stage({ cards: { ...screen({ text: LONG_TEXT, name: screenName(tokens(LONG)), wide: LONG_PLAY.wide, tall: LONG_PLAY.tall }), same: sameCard } }), ...run(LONG_PLAY) },
  },
  {
    short: T('답 길이', 'Answer length'),
    chapter: 'tradeoff',
    title: T('짧은 답은 스트리밍해도 차이가 작아요', 'Streaming matters less for short answers'),
    body: [
      T(
        `${REFUND_TOKENS}토큰짜리 짧은 답이라면 한꺼번에 보내도 ${s1(SHORT.first)}초에 떠요. 스트리밍하면 ${s1(STREAM.first)}초이니 차이가 1초도 안 돼요. 그림 아래 직접 해 보기에서 "${LENGTH_LABEL.ko}"를 늘려 보세요. 한꺼번에 보낼 때는 빈 화면이 보이는 시간이 점점 길어지고, 스트리밍할 때는 늘 ${s1(STREAM.first)}초예요.`,
        `A short ${REFUND_TOKENS}-token answer shows up at ${s1(SHORT.first)} seconds even when it's sent all at once. Streaming brings that to ${s1(STREAM.first)}, a difference of less than a second. In Try it, under the picture, raise "${LENGTH_LABEL.en}." Sent all at once, the blank screen keeps getting longer. With streaming it's always ${s1(STREAM.first)} seconds.`,
      ),
      T(
        '사람이 기다리지 않는 답도 있어요. 밤사이에 문의를 종류별로 나눠 저장하는 일이라면 화면을 보는 사람이 없으니 스트리밍할 이유가 없어요. 스트리밍은 답이 길고 사람이 기다리고 있을 때 효과가 커요.',
        "Some answers have nobody waiting for them. If the model sorts customer questions into categories overnight, no one is watching a screen, so there's no reason to stream. Streaming helps most when the answer is long and a person is waiting.",
      ),
    ],
    forBuilders: T(
      `스트리밍으로는 첫 글자가 뜨기까지의 ${s1(FIRST_WAIT)}초, 즉 모델이 읽는 시간은 줄이지 못해요. 모델이 받는 글이 길어지면 이 시간도 늘어요. 매번 같은 앞부분을 다시 읽지 않게 하는 방법은 "${CACHE.title.ko}" 레슨에서 다뤄요.`,
      `Streaming can't shorten the ${s1(FIRST_WAIT)} seconds before the first token, which is reading time. It grows as the model input gets longer. "${CACHE.title.en}" covers how to avoid rereading an opening that never changes.`,
    ),
    changes: [
      T(`+ 직접 해 보기: ${LENGTH_LABEL.ko}(처음은 ${REFUND_TOKENS}토큰)`, `+ Try it: ${LENGTH_LABEL.en} (starts at ${REFUND_TOKENS} tokens)`),
      T('- 표: 스트리밍하면 바뀌는 것', '- Table: what streaming changes'),
      T('+ 타임라인: 고른 길이의 한꺼번에 · 스트리밍', '+ Timeline: all at once and streaming for the length you pick'),
      T('~ 말풍선 · 답 토큰 · 지표 칩: 고른 길이를 따라요', '~ Bubble, answer tokens and metric chips: follow the length you pick'),
    ],
    control: {
      type: 'slider',
      id: 'length',
      label: LENGTH_LABEL,
      min: 0,
      max: LENGTH_STEPS.length - 1,
      step: 1,
      initial: LENGTH_START,
      format: (v) => tokens(LENGTH_STEPS[v]),
    },
    view: lengthView,
    ...(() => {
      const v = lengthView(LENGTH_START)
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('멈추기', 'Stopping'),
    chapter: 'insight',
    title: T('고객이 멈추면 나머지는 쓰지 않아도 돼요', "If the customer stops, the rest doesn't have to be written"),
    body: [
      T(
        `답이 스트리밍으로 오면 고객은 끝까지 기다리지 않아도 돼요. 규정 전부를 물었지만 기간만 알면 됐던 고객이 앞부분에서 "7일"을 읽고 ${s1(STOP.at)}초에 멈추기를 눌렀어요.`,
        `When an answer streams in, the customer doesn't have to wait for the end. One customer asked for the whole policy but only needed the time limit. They read "7 days" near the start and pressed stop at ${s1(STOP.at)} seconds.`,
      ),
      T(
        `그때까지 모델은 ${STOP.written}토큰을 썼어요. 앱이 모델에게도 그만 쓰라고 알리면 남은 ${STOP.left}토큰은 쓰지 않아요. 고객 화면만 멈추고 모델에게 알리지 않으면, 모델은 아무도 보지 않는 답을 끝까지 쓸 수 있어요.`,
        `By then the model had written ${STOP.written} tokens. If the app tells the model to stop too, the other ${STOP.left} are never written. If it only freezes the customer's screen, the model may go on and finish an answer nobody is reading.`,
      ),
    ],
    forBuilders: T(
      '고객이 창을 닫았을 때도 똑같이 해요. 고객 쪽 연결이 끊기면 모델 쪽 요청도 취소하게 만들어요. 취소한 요청에 요금을 어떻게 매기는지는 회사마다 달라서 확인해야 해요. 멈춘 답을 대화 기록에 남길 때는 도중에 멈췄다고 표시해요.',
      "Do the same when the customer closes the window. When their connection drops, cancel the request to the model as well. How a canceled request is billed varies by company, so check. If you keep the partial answer in the chat history, mark it as stopped.",
    ),
    changes: [
      T('- 직접 해 보기 · 타임라인', '- Try it and the timeline'),
      T('+ 고객 → 앱 → 모델: 멈추기(좁은 화면에서는 앱 → 모델만)', '+ Customer → app → model: stop (on narrow screens, only app → model)'),
      T('~ 답 토큰 · 말풍선: 긴 답이 도중에 그침', '~ Answer tokens and bubble: the long answer ends partway'),
      T(`+ 표: 쓴 토큰 ${STOP.written}, 쓰지 않은 토큰 ${STOP.left}`, `+ Table: ${STOP.written} tokens written, ${STOP.left} never written`),
      T(`~ 지표 칩: 전체 ${s1(STOP.at)}초, 쓴 토큰 ${STOP.written}`, `~ Metric chips: ${s1(STOP.at)} s in total, ${STOP.written} tokens written`),
    ],
    metrics: chips({ first: STREAM.first, total: STOP.at, written: STOP.written }),
    scene: { entities: stage({ cards: { ...screen({ text: LONG_TEXT, name: screenName(T('멈춤', 'stopped')), wide: stopped.wide, tall: stopped.tall }), stop: stopCard } }), ...run(stopped) },
  },
  {
    short: T('도구 호출', 'Tool calls'),
    chapter: 'insight',
    title: T('반쯤 온 도구 호출은 실행하지 않아요', "Don't run a half-received tool call"),
    body: [
      T(
        `스트리밍으로 답이 아닌 것이 올 때도 있어요. 다른 고객이 어제 주문한 운동화가 언제 오는지 물으면, 모델은 답보다 먼저 <span class="term">도구 호출</span>(tool call)을 보내요. 도구 호출은 어느 도구(주문 조회처럼 앱이 실행하는 프로그램)를 어떤 값으로 쓸지 적은 짧은 글이에요. 자세한 내용은 "${TOOL_USE.title.ko}" 레슨에서 다뤄요.`,
        `Sometimes what streams in isn't an answer. When another customer asks when the sneakers they ordered yesterday will arrive, the model first writes a <span class="term">tool call</span>, a short text that says which tool (a program the app runs, such as an order lookup) to use and with what values (see "${TOOL_USE.title.en}").`,
      ),
      T(
        `도구 호출도 한 토큰씩 와요. 날짜가 "12월 1"까지만 왔을 때 실행하면 엉뚱한 날의 주문을 찾게 돼요. 그래서 앱은 도구 호출이 다 올 때까지 기다렸다가 실행해요. 모델은 도구가 찾은 결과까지 읽어야 답을 쓸 수 있어서 첫 글자가 ${s1(TOOL_TRIP.first)}초에야 떠요. 그동안 앱은 미리 정해 둔 문구인 "${BUSY.ko}"를 화면에 보여 줘요.`,
        `A tool call also arrives one token at a time. If the app ran it when the date had only come in as "Dec 1," it would look up the wrong day. So the app waits for the whole call before running it. The model can't start the answer until it has read what the tool found, so the first text appears at ${s1(TOOL_TRIP.first)} seconds. Meanwhile the app shows a message prepared in advance, "${BUSY.en}."`,
      ),
    ],
    forBuilders: T(
      `구조화 출력도 마찬가지예요. 마지막 괄호가 오기 전에는 온전한 JSON이 아니에요. 그 블록이 끝났다는 이벤트를 받은 뒤에 파싱하고 검증해요("${STRUCTURED.title.ko}" 레슨).`,
      `Structured output works the same way. Until the last bracket arrives, it isn't valid JSON. Parse and validate only after you get the event that says the block is complete ("${STRUCTURED.title.en}").`,
    ),
    changes: [
      T('- 멈추기 선 · 말풍선 · 표', '- The stop lines, the bubble and the table'),
      T('- 앱 → 고객 선(넓은 화면에서만)', '- The app → customer line (wide screens only)'),
      T('+ 주문 조회, 앱 → 주문 조회: 실행(넓은 화면에서만)', '+ Order lookup, and app → order lookup: run (wide screens only)'),
      T('~ 모델 → 앱: 답 토큰 대신 도구 호출', '~ Model → app: a tool call in place of answer tokens'),
      T('+ 문서 카드: 도구 호출이 조금씩 채워짐', '+ Document card: the tool call fills in bit by bit'),
      T('+ 표: 앱이 하는 일', '+ Table: what the app does'),
      T(
        `~ 지표 칩: 첫 글자까지 ${s1(TOOL_TRIP.first)}초, 전체 ${s1(TOOL_TRIP.total)}초, 쓴 토큰 ${TOOL_TRIP.written}`,
        `~ Metric chips: ${s1(TOOL_TRIP.first)} s to first text, ${s1(TOOL_TRIP.total)} s in total, ${TOOL_TRIP.written} tokens written`,
      ),
    ],
    metrics: chips(TOOL_TRIP),
    scene: { entities: stage({ cards: { tool, call: callDoc, does: callCard } }), ...calling },
  },
  {
    short: T('검사', 'Checking'),
    chapter: 'tradeoff',
    title: T('이미 보여 준 글은 되돌릴 수 없어요', "You can't take back text that's been shown"),
    body: [
      T(
        '다시 환불 질문으로 돌아와요. 스트리밍하면 잃는 것도 있어요. 답을 모아 두었다가 보낼 때는 보여 주기 전에 답 전체를 검사할 수 있었어요. 스트리밍하면 답에 규정에 없는 약속이 섞여 있어도 고객이 먼저 읽어요. 나중에 지워도 고객은 이미 읽은 뒤예요.',
        "Back to the question about returns. Streaming has a downside too. When the app held the answer back, it could check all of it before showing any. With streaming, if the answer includes a promise that isn't in the policy, the customer reads it first. Deleting it later doesn't undo that.",
      ),
      T(
        `그래서 문장 하나가 다 올 때마다 검사하고 보내기도 해요. 그러면 문제가 있는 문장을 보여 주기 전에 걸러 낼 수 있어요. 문장 하나(${SENTENCE_TOKENS}토큰)를 쓰는 데 ${s1(SENTENCE_TOKENS / WRITE_SPEED)}초, 검사하는 데 ${s1(CHECK_SECONDS)}초가 걸린다면 첫 글자는 ${s1(SENTENCE.first)}초에 떠요. 바로 보낼 때보다 조금 늦고, 다 쓰고 검사할 때의 ${s1(CHECKED.first)}초보다는 훨씬 빨라요.`,
        `One middle ground is to check each sentence once it's complete, then send it. That gives the app a chance to catch a bad sentence before anyone sees it. If a ${SENTENCE_TOKENS}-token sentence takes ${s1(SENTENCE_TOKENS / WRITE_SPEED)} seconds to write and ${s1(CHECK_SECONDS)} to check, the first text appears at ${s1(SENTENCE.first)} seconds. That's a little later than sending it right away, and far sooner than the ${s1(CHECKED.first)} seconds it takes to check the finished answer.`,
      ),
    ],
    forBuilders: T(
      `문장마다 검사하면 여러 문장을 합쳐 봐야 드러나는 문제를 놓칠 수 있어요. 틀렸을 때 피해가 큰 답은 다 쓴 뒤에 검사하고, 그동안 진행 상태를 보여 줘요. 답을 검사하는 방법은 "${GUARDRAILS.title.ko}" 레슨에서 다뤄요.`,
      `Checking sentence by sentence can miss problems that only show up across several sentences. For answers where a mistake does real harm, check the finished text and show progress while the customer waits. "${GUARDRAILS.title.en}" covers how to check outgoing text.`,
    ),
    changes: [
      T('- 주문 조회 · 실행 선(넓은 화면에서만)', '- Order lookup and the run line (wide screens only)'),
      T('- 문서 카드 · 표', '- The document card and the table'),
      T('~ 모델 → 앱: 다시 답 토큰, 문장마다 끊어서', '~ Model → app: answer tokens again, a sentence at a time'),
      T('+ 앱 → 고객: 검사한 문장(넓은 화면에서만)', '+ App → customer: checked sentences (wide screens only)'),
      T('+ 말풍선: 문장마다 나타나는 답', '+ Bubble: the answer, one sentence at a time'),
      T(
        `+ 타임라인: 바로 보내기 ${s1(STREAM.first)}초, 문장마다 검사 ${s1(SENTENCE.first)}초, 다 쓰고 검사 ${s1(CHECKED.first)}초`,
        `+ Timeline: right away ${s1(STREAM.first)} s, by sentence ${s1(SENTENCE.first)} s, after it ends ${s1(CHECKED.first)} s`,
      ),
      T(
        `~ 지표 칩: 문장마다 검사할 때 첫 글자까지 ${s1(SENTENCE.first)}초, 전체 ${s1(SENTENCE.total)}초, 쓴 토큰 ${LONG}`,
        `~ Metric chips when checking by sentence: ${s1(SENTENCE.first)} s to first text, ${s1(SENTENCE.total)} s in total, ${LONG} tokens written`,
      ),
    ],
    metrics: chips({ ...SENTENCE, written: LONG }),
    scene: { entities: stage({ cards: { ...screen({ text: SENTENCE_TEXT, name: screenName(T('문장마다', 'by sentence')), wide: bySentence.wide, tall: bySentence.tall }), time: checks } }), ...run(bySentence) },
  },
  {
    short: T('끊긴 답', 'Cut off'),
    chapter: 'solution',
    title: T('종료 신호가 와야 다 온 답이에요', 'An answer is complete only with an end signal'),
    body: [
      T(
        `답이 스트리밍으로 오다가 ${s1(CUT.at)}초에 모델과 앱 사이의 연결이 끊겼어요. 앱에는 ${CUT.written}토큰만 왔어요. 마침 문장 하나가 끝난 곳("${LAST_SENTENCE.ko}")에서 끊겨서 다 온 답처럼 보여요. 상자와 구성품도 보내야 한다는 뒷부분이 빠졌지만, 이대로 보여 주면 고객은 알 수 없어요.`,
        `Partway through an answer, at ${s1(CUT.at)} seconds, the connection between the model and the app drops. Only ${CUT.written} tokens reached the app. It happened to stop at the end of a sentence ("${LAST_SENTENCE.en}"), so the answer looks finished. The part about including the box and all parts is missing, and if the app shows the answer as is, the customer has no way to know.`,
      ),
      T(
        `모델이 답을 다 쓰면 앱에는 답이 끝났다는 종료 신호가 따로 와요. 앱은 이 종료 신호를 받았을 때만 다 온 답으로 처리해요. 종료 신호 없이 연결이 끊겼으면 "${CUT_NOTE.ko}"라고 알리고 고객이 답을 다시 받을 수 있게 해요.`,
        `When the model finishes an answer, the app gets a separate signal that says so. The app treats an answer as complete only when that end signal arrives. If the connection drops without one, it says "${CUT_NOTE.en}" and lets the customer try again.`,
      ),
    ],
    forBuilders: T(
      '종료 이벤트와 함께 모델이 멈춘 이유(stop_reason 같은 값)도 확인해요. 길이 한도에 걸려 잘린 답에도 종료 신호는 정상적으로 와요. 답을 다시 받을 때는 보통 처음부터 새로 요청하므로 읽는 비용이 또 들고, 답도 앞의 것과 달라질 수 있어요.',
      'Along with the end event, look at why the model stopped (a value such as stop_reason). An answer cut short by a length limit still ends with a normal signal. A retry is usually a new request from the start, so you pay for reading again, and the answer may differ from the first one.',
    ),
    changes: [
      T('- 타임라인', '- The timeline'),
      T('~ 모델 → 앱: 답 토큰이 오다가 끊김', '~ Model → app: answer tokens stop partway'),
      T(`~ 말풍선: 도중에 끊긴 답, "${CUT_NOTE.ko}"`, `~ Bubble: an unfinished answer, "${CUT_NOTE.en}"`),
      T(`+ 표: 토큰 ${CUT.written}, 종료 신호 없음`, `+ Table: ${CUT.written} tokens, no end signal`),
      T(`~ 지표 칩: 첫 글자까지 ${s1(STREAM.first)}초, 전체 —, 쓴 토큰 ${CUT.written}`, `~ Metric chips: ${s1(STREAM.first)} s to first text, total —, ${CUT.written} tokens written`),
    ],
    metrics: chips({ first: STREAM.first, written: CUT.written }),
    scene: {
      entities: stage({ cards: { ...screen({ text: CUT_TEXT, name: SCREEN, source: { text: CUT_NOTE, tone: 'bad' }, wide: cutOff.wide, tall: cutOff.tall }), cut: cutCard } }),
      ...run(cutOff),
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('스트리밍', 'Streaming'),
    body: [
      T(
        `긴 답을 기다리는 고객은 ${s1(WHOLE.first)}초 동안 빈 화면을 봤어요. 앱이 답을 모아 두지 않고 모델이 쓰는 대로 보내자 첫 글자가 ${s1(STREAM.first)}초에 떴어요. 전체 시간과 비용은 그대로였어요.`,
        `A customer waiting for a long answer looked at a blank screen for ${s1(WHOLE.first)} seconds. Once the app stopped saving up the answer and sent it as it was written, the first text appeared at ${s1(STREAM.first)} seconds. Total time and cost didn't change.`,
      ),
      T(
        '스트리밍하면 답이 끝나기 전에 글이 보이기 때문에 챙겨야 할 것도 생겨요. 도구 호출은 다 온 뒤에 실행하고, 보여 주면 안 되는 글이 섞이지 않았는지 문장마다 검사하고, 종료 신호가 없으면 끊긴 답이라고 알려요.',
        "Because the text shows before the answer is done, there's more to look after. Run a tool call only when all of it is in, check sentence by sentence for text that mustn't be shown, and if there's no end signal, say the answer was cut off.",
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
    changes: [T('- 답 토큰 · 말풍선 · 표', '- The answer tokens, the bubble and the table'), T('+ 표: 스트리밍', '+ Table: streaming'), T('~ 지표 칩: 모두 —', '~ Metric chips: all —')],
    metrics: chips(),
    scene: { entities: stage({ cards: { recap: recapCard } }), ...NO_RUN },
  },
]

export const streaming: Lesson = {
  id: 'streaming',
  title: T('스트리밍', 'Streaming'),
  summary: T(
    '답을 다 쓴 뒤에 보여 줄 때와 쓰는 대로 보여 줄 때를 비교하고, 스트리밍할 때 챙겨야 할 것을 알아봐요.',
    "Compare showing an answer once it's finished with showing it as it's written, and see what to look after when you stream.",
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'first', label: FIRST_LABEL, icon: 'clock' },
    { id: 'total', label: TOTAL_LABEL, icon: 'timer' },
    { id: 'written', label: WRITTEN_LABEL, icon: 'pen' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('질문 · 멈추기', 'Question or stop'),
    token: T('답 토큰', 'Answer tokens'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('답을 스트리밍하면 첫 글자가 왜 빨리 뜨는지 설명할 수 있어요', 'Explain why the first text appears sooner with streaming'), step: 3 },
    { text: T('스트리밍해도 전체 시간과 비용은 그대로라는 것을 알아요', "Know that streaming doesn't change total time or cost"), step: 4 },
    { text: T('답 길이를 보고 스트리밍할 만한지 정할 수 있어요', 'Decide from the answer length whether streaming is worth it'), step: 5 },
    { text: T('반쯤 온 도구 호출을 실행하면 안 되는 이유를 알아요', "Know why a half-received tool call mustn't run"), step: 7 },
    { text: T('끊긴 답과 다 온 답을 구별할 수 있어요', 'Tell a cut-off answer from a complete one'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_31 = { NEXT_READY, LENGTH_START }
