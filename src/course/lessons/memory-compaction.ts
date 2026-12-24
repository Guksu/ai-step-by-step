// 25강: 기억과 압축(개발자 과정, 도구와 에이전트 모듈의 다섯째). 설계는 docs/lessons/25-memory-compaction.md(이야기, 숫자, 장면, 10단계), 글은 docs/writing.md 7.20, 7.27절.
// 한 고객이 세 가지를 한꺼번에 바꾸려 하고, 에이전트(16강)는 상품마다 왕복을 세 번 한다. 도구 결과가 쌓여 질문 하나로 창이 넘친다.
// 다루는 차례는 2강처럼 오래된 것부터 빼기(맨 처음 조건을 잃음) → 압축(요약 하나로 바꿈) → 요약이 빠뜨린 사실 → 메모 → 압축 시점 → 도구 결과 지우기다.
// 숫자는 예시다. 채운 양, 압축, 넘침, 잃은 사실은 lib/memory.ts의 runTask가 센다.
// 무대는 16강의 도구 장면(띠, 모델, 도구 상자)에 창을 달고, 6단계부터 메모(원기둥)를 세운다
import type { BubbleEntity, CardEntity, Flow, Link, PanelEntity, Placement, Scene, StoreEntity, StripEntity, StripSegment, Text } from '../../engine/types'
import { fmt, packetsOf, strip, T } from '../lib'
import {
  ASK_AGAIN,
  FIXED,
  type Frame,
  ITEMS,
  MEMO_TEXT,
  MEMORY_TOKENS,
  MESSAGE,
  type Piece,
  type Point,
  POINTS,
  runTask,
  SUMMARY_TEXT,
  TRIP_SIZE,
  WINDOW,
} from '../lib/memory'
import { burst, callLinkTo, emptyBot, fillLink, model, panel, readCount, readLink, reply, resultLinkTo, runLinkTo, tag, TOOL_AT, WINDOW_NAME, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const TK = MEMORY_TOKENS
const AT = TOOL_AT

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'memory-compaction', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const TOKENS_LESSON = lessonMeta('tokens-and-memory')!

// ── 경우 ──────────────────────────────────────────────────

export const RUNS = {
  none: runTask({ memo: false }),
  noMemo: runTask({ point: 70, memo: false }),
  memo: Object.fromEntries(POINTS.map((p) => [p, runTask({ point: p, memo: true })])) as Record<Point, ReturnType<typeof runTask>>,
  clear: runTask({ point: 70, memo: true, clear: true }),
}
/** 단계마다 그리는 순간(왕복 번호는 0부터) */
const AT_TRIP = { first: 2, overflow: 7, compact: 4, missing: 7 } as const
const F = {
  s1: RUNS.none.frames[AT_TRIP.first],
  s2: RUNS.none.frames[AT_TRIP.overflow],
  s4: RUNS.noMemo.frames[AT_TRIP.compact],
  s5: RUNS.noMemo.frames[AT_TRIP.missing],
  s6: RUNS.memo[70].frames.at(-1)!,
  s8: RUNS.clear.frames.at(-1)!,
}
const ITEM_TRIP = TRIP_SIZE.order + TRIP_SIZE.exchange + TRIP_SIZE.stock
const pct = (p: number) => (WINDOW * p) / 100

// ── 이름 ──────────────────────────────────────────────────

export const SEG_LABEL = {
  setup: T('설정', 'Setup'),
  memo: T('메모', 'Memo'),
  message: T('메시지', 'Message'),
  call: T('도구 호출', 'Tool call'),
  result: T('도구 결과', 'Tool result'),
  cleared: T('지운 결과', 'Cleared'),
  summary: T('요약', 'Summary'),
  answer: T('답', 'Answer'),
}

// ── 지표 ──────────────────────────────────────────────────
// 채운 양, 압축 횟수, 잃은 사실(설계 4절). 채운 양은 그 단계 그림의 순간에 잰다(왕복이 끝나고 챗봇이 줄인 뒤. 2단계만 줄이기 전)

type Tone = 'good' | 'bad'
type ChipTones = Partial<Record<'filled' | 'compactions' | 'lost', Tone>>
const chips = (o?: { filled: number; compactions: number; lost: number; tones?: ChipTones }): Metrics => {
  if (!o) return { filled: null, compactions: null, lost: null }
  const t = (k: keyof ChipTones) => (o.tones?.[k] ? { tone: o.tones[k] } : {})
  return {
    filled: { value: `${fmt(o.filled)} / ${fmt(WINDOW)}`, ...t('filled') },
    compactions: { value: T(`${o.compactions}번`, `${o.compactions}`), ...t('compactions') },
    lost: { value: T(`${o.lost}개`, `${o.lost}`), ...t('lost') },
  }
}

// ── 띠 ────────────────────────────────────────────────────
// 16강의 이름표 띠에 창(1,800)을 달았다. 왕복마다 네 구간을 그리면 왕복 아홉 번에 36구간이 되므로 2강처럼 묶는다(설계 15절 3번).
// 설정은 한 구간, 고객 부분은 이름표와 메시지, 왕복은 이어진 같은 상품끼리 도구 호출 구간 하나와 도구 결과 구간 하나로 그린다(이름표는 그 안에 넣는다).
// 띠 길이는 창 길이로 고정한다(dense). 넘친 부분은 창 뒤에 빨간 윤곽으로 그리고, 뺀 조각은 띠 시작점 앞 바닥에 놓는다

const WIDTH = { wide: 530, tall: 415 }
/** 이어진 같은 상품의 왕복 조각을 묶는다 */
const groupsOf = (pieces: Piece[]) => {
  const out: { key: string; trips: Extract<Piece, { kind: 'trip' }>[] }[] = []
  for (const p of pieces) {
    if (p.kind !== 'trip') continue
    const last = out.at(-1)
    if (last && last.key === p.item && last.trips.at(-1) === pieces[pieces.indexOf(p) - 1]) last.trips.push(p)
    else out.push({ key: p.item, trips: [p] })
  }
  return out
}
const segmentsOf = ({ pieces, dropped = false, ids }: { pieces: Piece[]; dropped?: boolean; ids?: Ids }): StripSegment[] => {
  const d = dropped ? { dropped: true as const } : {}
  const groups = groupsOf(pieces)
  const out: StripSegment[] = []
  for (const p of pieces) {
    if (p.kind === 'message') out.push({ ...tag('customer', 'user'), ...d }, { id: 'message', label: SEG_LABEL.message, size: TK.message, role: 'user', ...d })
    else if (p.kind === 'summary')
      out.push({ id: 'summary', label: SEG_LABEL.summary, size: p.size, role: 'model', overlay: 'summary', ...d, ...(ids?.summarize ? { fill: { flow: ids.summarize, pieces: packetsOf(p.size) } } : {}) })
    else {
      const g = groups.find((x) => x.trips[0] === p)
      if (!g) continue
      const cleared = g.trips.every((t) => t.cleared)
      const calls = g.trips.length * (TK.call + TK.tag)
      const results = g.trips.reduce((a, t) => a + (t.cleared ? TK.cleared : t.result) + TK.tag, 0)
      out.push(
        { id: `${g.key}-calls`, label: SEG_LABEL.call, size: calls, role: 'model', tone: 'light', ...d },
        { id: `${g.key}-results`, label: cleared ? SEG_LABEL.cleared : SEG_LABEL.result, size: results, role: 'tool', ...(cleared ? { tone: 'light' as const } : {}), ...d },
      )
    }
  }
  return out
}

/**
 * 구간이 많으면 최소 길이가 쌓여 좁은 배치에서 띠 시작점 앞이 길어진다(재 봤다). 그래서 뺀 조각은 이름표, 도구 호출, 도구 결과를 나누지 않고
 * 조각마다 구간 하나로 바닥에 놓는다. 뺀 양은 범례의 밀려남 한 줄에 나온다
 */
const droppedSegment = (p: Piece): StripSegment => {
  if (p.kind === 'message') return { id: `dropped-${p.id}`, label: SEG_LABEL.message, size: p.size, role: 'user', dropped: true }
  if (p.kind === 'summary') return { id: `dropped-${p.id}`, label: SEG_LABEL.summary, size: p.size, role: 'model', overlay: 'summary', dropped: true }
  return { id: `dropped-${p.id}`, label: SEG_LABEL.result, size: p.size, role: 'tool', dropped: true }
}

type Ids = { read: string; fill: string; run: string; result: string; summarize: string; memo: string; memoIn: string }
/** 흐름 id(단계마다 다른 접미사를 붙여서, 단계를 넘기면 처음부터 다시 흐른다) */
const idsOf = (key: string): Ids => ({
  read: `read-${key}`,
  fill: `fill-${key}`,
  run: `run-${key}`,
  result: `result-${key}`,
  summarize: `sum-${key}`,
  memo: `memo-${key}`,
  memoIn: `memoin-${key}`,
})

const windowStrip = ({ pieces, memo, dropped = [], answer = false, ids }: { pieces: Piece[]; memo: boolean; dropped?: Piece[]; answer?: boolean; ids?: Ids }): StripEntity => {
  const setup: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'setup', label: SEG_LABEL.setup, size: TK.notes + TK.today + TK.descriptions, role: 'system' },
    ...(memo ? [tag('memo', 'data'), { id: 'memo', label: SEG_LABEL.memo, size: TK.memo, role: 'data' as const }] : []),
  ]
  const end: StripSegment[] = [tag('bot', 'model'), answer ? { id: 'answer', label: SEG_LABEL.answer, size: TK.answer, role: 'model' } : emptyBot('next')]
  const segments = [...setup, ...dropped.map(droppedSegment), ...segmentsOf({ pieces, ...(ids ? { ids } : {}) }), ...end]
  const base = strip({ name: WINDOW_NAME, segments, at: AT.window, legendAt: AT.legend, capacity: WINDOW, baseCapacity: WINDOW, width: WIDTH })
  return { ...base, tagged: true, dense: true }
}
const frameStrip = ({ frame, memo, before = false, dropped, ids }: { frame: Frame; memo: boolean; before?: boolean; dropped?: Piece[]; ids?: Ids }) =>
  windowStrip({ pieces: before ? frame.piecesBefore : frame.pieces, memo, dropped: dropped ?? (before ? [] : frame.dropped), ...(ids ? { ids } : {}) })

// ── 물건, 카드 ────────────────────────────────────────────
// 넓은 배치에서 메모는 16강 휴대폰 자리에 선다. 띠 시작점의 +y 쪽이라 바닥에 놓인 뺀 조각들(−x)과 닿지 않는다.
// 메모와 도구 상자는 한 단계에 함께 서지 않으므로, 좁은 배치에서는 도구 상자 자리에 세운다

export const POS: Record<'memo', Placement> = { memo: { wide: [-190, 240], tall: AT.tools.tall } }
const tools: CardEntity = { kind: 'card', icon: 'tool', label: T('도구', 'Tools'), role: 'tool', at: AT.tools }
const memoStore: StoreEntity = { kind: 'store', label: SEG_LABEL.memo, role: 'data', at: POS.memo }

const docCard = ({ name, text, marks, mono }: { name: Text; text: Text; marks?: Text[]; mono?: true }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  ...(mono ? { mono } : {}),
  ...(marks ? { marks: marks.map((m) => ({ text: m, tone: 'bad' as const })) } : {}),
  at: AT.panel,
})
const PANTS_LINE = T('바지도 교환 원함.', 'Pants: wants an exchange too.')
const summaryCard = (missing: boolean) => docCard({ name: SEG_LABEL.summary, text: SUMMARY_TEXT, ...(missing ? { marks: [PANTS_LINE] } : {}) })
const memoCard = docCard({ name: SEG_LABEL.memo, text: MEMO_TEXT, mono: true })

/** 1단계: 왕복마다 늘어나는 토큰 */
const tripCard = panel({
  title: T('왕복마다 늘어나는 토큰', 'Added each round trip'),
  lines: [
    word(T('주문 조회', 'Order lookup'), T(`${TRIP_SIZE.order}`, `${TRIP_SIZE.order}`)),
    word(T('교환 확인', 'Exchange check'), T(`${TRIP_SIZE.exchange}`, `${TRIP_SIZE.exchange}`)),
    word(T('재고 조회', 'Stock check'), T(`${TRIP_SIZE.stock}`, `${TRIP_SIZE.stock}`)),
    word(T('상품 하나', 'Per item'), T(`${ITEM_TRIP}`, `${ITEM_TRIP}`), true),
  ],
})
/** 7단계: 압축 시점의 결과(계산 줄 없이 단어 줄) */
const pointCard = (p: Point): PanelEntity => {
  const r = RUNS.memo[p]
  return panel({
    title: T(`압축 시점 ${p}%`, `Compact at ${p}%`),
    lines: [
      word(T('압축', 'Compactions'), T(`${r.compactions}번`, `${r.compactions}`)),
      word(T('넘침', 'Overflows'), T(`${r.overflows}번`, `${r.overflows}`)),
      word(T('잃은 사실', 'Facts lost'), T(`${r.lost.length}개`, `${r.lost.length}`), true),
    ],
  })
}
/** 8단계: 지우기 전과 뒤 */
const ITEM_RESULTS = TK.results.order + TK.results.exchange + TK.results.stock
const clearCard = panel({
  title: T('지운 도구 결과', 'Cleared tool results'),
  lines: [
    word(T(`${ITEMS.sneakers.name.ko} 결과`, `${ITEMS.sneakers.name.en} results`), T(`${ITEM_RESULTS} → ${TK.cleared * 3}`, `${ITEM_RESULTS} → ${TK.cleared * 3}`)),
    word(T(`${ITEMS.tshirt.name.ko} 결과`, `${ITEMS.tshirt.name.en} results`), T(`${ITEM_RESULTS} → ${TK.cleared * 3}`, `${ITEM_RESULTS} → ${TK.cleared * 3}`)),
    word(T('도구 호출', 'Tool calls'), T('그대로', 'kept'), true),
  ],
  width: { wide: 300, tall: 330 },
})
/** 9단계: 줄이는 방법 */
const waysCard = panel({
  title: T('줄이는 방법', 'Ways to make room'),
  lines: [
    word(T('빼기', 'Drop'), T('맨 앞부터 잃음', 'loses the start')),
    word(T('요약', 'Summary'), T('한 번 더 호출, 누락', 'extra write, can miss')),
    word(T('도구 결과 지우기', 'Clear results'), T('다시 호출 가능', 'call again')),
    word(T('메모', 'Memo'), T(`매번 ${FIXED.memo - FIXED.plain}토큰`, `${FIXED.memo - FIXED.plain} tokens each time`), true),
  ],
  width: { wide: 330, tall: 330 },
})
/** 10단계 요약표 */
const recap = panel({
  title: T('기억과 압축', 'Memory and compaction'),
  lines: [
    word(T('창이 차면', 'When full'), T('넘치기 전에 압축', 'compact first')),
    word(T('꼭 남길 것', 'Must keep'), T('메모', 'memo')),
    word(T('가벼운 방법', 'Lighter'), T('도구 결과 지우기', 'clear results')),
    word(T('압축 시점', 'Compact at'), T('큰 결과만큼 여유', 'room for a big result'), true),
  ],
  width: { wide: 330, tall: 300 },
})

// ── 선 ────────────────────────────────────────────────────

const SIDE = { run: 0.15, result: 0.45 }
const fillCall = (item: string) => callLinkTo({ segment: `${item}-calls`, from: { roof: 0.6, across: 0.25 }, at: 0.8 })
const runOf = (item: string) => runLinkTo({ segment: `${item}-calls`, side: SIDE, at: 0.3 })
const resultOf = (item: string) => resultLinkTo({ segment: `${item}-results`, side: SIDE, at: 0.6 })
const summarizeLink = fillLink({ segment: 'summary', from: { roof: 0.6, across: 0.25 }, label: T('요약 쓰기', 'writes the summary'), shortLabel: T('요약', 'summary'), at: 0.5 })
const memoWriteLink: Link = {
  from: 'model',
  to: 'memo',
  // 가운데서 떠나면 선의 절반이 모델 이름 라벨에 가려서(재 봤다), 좁은 배치에서는 모델 왼변 앞쪽에서 떠난다
  fromAnchor: { wide: { side: 'left', at: 0.5 }, tall: { side: 'left', at: 0.8 } },
  toAnchor: 'right',
  label: T('메모 쓰기', 'writes the memo'),
  shortLabel: T('쓰기', 'writes'),
}
const memoInLink: Link = {
  from: 'memo',
  to: 'window',
  fromAnchor: { wide: { side: 'top', at: 0.5 }, tall: { roof: 0.5, across: 0.5 } },
  toAnchor: { segment: 'memo', at: 0.5, across: 1 },
  over: { wide: false, tall: 40 },
  label: T('매번 넣기', 'added every time'),
  shortLabel: T('넣기', 'added'),
}

// ── 흐름 ──────────────────────────────────────────────────

const readFlow = ({ ids, read }: { ids: Ids; read: number }) => burst({ id: ids.read, route: 'read', kind: 'prompt', count: readCount(read), gap: 6 })
/** 왕복 한 번: 읽기 → 도구 호출 → 실행 → 도구 결과 */
const tripFlows = ({ ids, read, result }: { ids: Ids; read: number; result: number }): Flow[] => [
  readFlow({ ids, read }),
  burst({ id: ids.fill, route: 'fill', kind: 'token', count: packetsOf(TK.call), after: ids.read }),
  burst({ id: ids.run, route: 'run', kind: 'call', count: 1, after: ids.fill }),
  burst({ id: ids.result, route: 'result', kind: 'result', count: Math.min(12, packetsOf(result)), after: ids.run }),
]

// ── 7단계: 압축 시점 ──────────────────────────────────────

const SLIDER_DEFAULT = 1 // 70%
const pointOf = (value: ControlValue): Point => POINTS[Math.max(0, Math.min(POINTS.length - 1, Number(value)))]
export const pointView = (value: ControlValue) => {
  const p = pointOf(value)
  const r = RUNS.memo[p]
  const last = r.frames.at(-1)!
  const dropped = r.frames.flatMap((f) => f.dropped)
  const scene: Scene = {
    entities: { window: windowStrip({ pieces: last.pieces, memo: true, dropped }), model, memo: memoStore, calc: pointCard(p) },
    links: { read: readLink },
    flows: [],
  }
  const metrics = chips({
    filled: last.fill,
    compactions: r.compactions,
    lost: r.lost.length,
    tones: { ...(p === 50 ? { compactions: 'bad' as const } : {}), ...(r.lost.length ? { lost: 'bad' as const } : {}) },
  })
  const announce = T(
    `압축 시점 ${p}%. 압축 ${r.compactions}번, 넘침 ${r.overflows}번, 잃은 사실 ${r.lost.length}개.`,
    `Compact at ${p}%. ${r.compactions} compactions, ${r.overflows} overflows, ${r.lost.length} facts lost.`,
  )
  return { scene, metrics, announce }
}

// ── 단계 ──────────────────────────────────────────────────

const N = {
  s1: F.s1.fill,
  s2: F.s2.fillBefore,
  over2: F.s2.fillBefore - WINDOW,
  s3: F.s2.fill,
  before4: F.s4.fillBefore,
  covered4: F.s4.piecesBefore.slice(0, -1).reduce((a, p) => a + p.size, 0),
  s4: F.s4.fill,
  s5: F.s5.fill,
  s6: F.s6.fill,
  s8: F.s8.fill,
  memoIn: FIXED.memo - FIXED.plain,
  memoTrip: TRIP_SIZE.memo,
  skipFrom: RUNS.memo[90].frames[5].fillBefore,
  skipTo: RUNS.memo[90].frames[6].fillBefore,
}
const P = Object.fromEntries(POINTS.map((p) => [p, RUNS.memo[p]])) as Record<Point, ReturnType<typeof runTask>>
const S = ITEMS
const AGENT = lessonMeta('what-is-an-agent')!
const LONG = lessonMeta('long-material')!

const steps: Step[] = [
  {
    short: T('긴 작업', 'A long task'),
    chapter: 'setup',
    title: T('에이전트는 질문 하나에도 왕복을 여러 번 해요', 'An agent runs many round trips for one question'),
    body: [
      T(
        `같은 쇼핑몰 챗봇에 한 고객이 이런 메시지를 보냈어요. "${MESSAGE.ko}" 챗봇은 "${AGENT.title.ko}" 레슨의 에이전트처럼 상품마다 왕복을 세 번 해요. 주문 조회, 교환 확인, 재고 조회 순서예요. 상품이 셋이니 왕복은 아홉 번이에요.`,
        `A customer writes to the same shop chatbot: "${MESSAGE.en}" Like the agent in "${AGENT.title.en}," the chatbot runs three round trips per item: order lookup, exchange check, stock check. Three items make nine round trips.`,
      ),
      T(
        `왕복마다 모델이 쓴 도구 호출(tool call)과 도구 결과가 띠 끝에 붙어요. 이 챗봇의 주문 조회는 배송 기록까지 담은 주문 내역(${TK.results.order}토큰)을 돌려줘서, 상품 하나에 왕복 세 번이면 ${ITEM_TRIP}토큰이 늘어요. ${S.sneakers.name.ko}를 마쳤을 때 띠는 ${N.s1}토큰이에요.`,
        `Each round trip adds the model's tool call and the tool result to the end of the strip. This chatbot's order lookup returns the full order record, shipping history included (${TK.results.order} tokens), so the three round trips for one item come to ${ITEM_TRIP} tokens. When the sneakers are done, the strip is at ${N.s1} tokens.`,
      ),
      T('숫자는 모두 설명을 위한 예시예요.', 'All the numbers are examples.'),
    ],
    changes: [
      T('+ 띠 · 모델 · 도구', '+ The strip, model and tools'),
      T(`+ 띠: 창 ${fmt(WINDOW)}, 설정 · 메시지 · ${S.sneakers.name.ko}의 도구 호출 · 도구 결과`, `+ Strip: window ${fmt(WINDOW)}, setup, message, the sneakers' tool calls and tool results`),
      T('+ 표: 왕복마다 늘어나는 토큰', '+ Table: added each round trip'),
      T('+ 띠 → 모델: 읽기, 모델 → 도구 호출: 도구 호출 쓰기, 띠 → 도구: 실행, 도구 → 띠: 도구 결과', '+ Strip → model: read, model → tool call: writes the call, strip → tools: run, tools → strip: tool result'),
    ],
    metrics: chips({ filled: N.s1, compactions: 0, lost: 0 }),
    scene: {
      entities: { window: frameStrip({ frame: F.s1, memo: false }), model, tools, panel: tripCard },
      links: { read: readLink, fill: fillCall('sneakers'), run: runOf('sneakers'), result: resultOf('sneakers') },
      flows: tripFlows({ ids: idsOf('s1'), read: RUNS.none.frames[1].fill, result: TK.results.stock }),
    },
  },
  {
    short: T('창이 넘침', 'The window fills'),
    chapter: 'problem',
    title: T('도구 결과가 쌓여 질문 하나로 창이 넘쳐요', 'Tool results pile up until one question overflows the window'),
    body: [
      T(
        `"${TOKENS_LESSON.title.ko}" 레슨에서 본 창이 여기에도 있어요. 이 챗봇의 창은 ${fmt(WINDOW)}토큰이에요. ${S.tshirt.name.ko}까지 마치고 ${S.pants.name.ko}의 교환 확인 결과가 붙자, 띠가 ${fmt(N.s2)}토큰이 되어 창을 ${N.over2}토큰 넘었어요.`,
        `The window from "${TOKENS_LESSON.title.en}" is here too. This chatbot's window is ${fmt(WINDOW)} tokens. After the T-shirt, the pants' exchange check result arrives, and the strip reaches ${fmt(N.s2)} tokens, ${N.over2} over the window.`,
      ),
      T(
        '고객과 대화를 여러 번 주고받은 것도 아니에요. 고객의 메시지는 하나뿐이고, 띠의 대부분은 도구 결과예요. 에이전트는 이렇게 질문 하나로도 창을 채워요.',
        'There was no long back-and-forth. The customer sent one message, and most of the strip is tool results. An agent can fill the window on a single question.',
      ),
    ],
    forBuilders: T(
      '에이전트 루프에서는 왕복마다 메시지 배열이 길어져요. 모델을 호출하기 전에 토큰 수를 세어(토큰 세기 API를 쓰거나 글자 수로 어림해서) 창이 얼마나 남았는지 확인하세요.',
      'In an agent loop, the messages array grows every round trip. Count tokens before each model call (with a token-counting API or a rough character count) to see how much room is left.',
    ),
    changes: [
      T('- 표 · 읽기 · 도구 호출 쓰기 선', '- The table, and read and writes-the-call lines'),
      T(`~ 띠: ${S.tshirt.name.ko} · ${S.pants.name.ko}의 왕복까지, ${fmt(N.s2)}토큰(넘침 ${N.over2})`, `~ Strip: through the T-shirt and pants round trips, ${fmt(N.s2)} tokens (${N.over2} over)`),
      T('~ 실행 · 도구 결과 선: 바지의 왕복', "~ Run and tool result lines: the pants' round trip"),
      T('~ 지표 칩: 채운 양 나빠짐', '~ Metric chips: filled is worse'),
    ],
    metrics: chips({ filled: N.s2, compactions: 0, lost: 0, tones: { filled: 'bad' } }),
    scene: {
      entities: { window: frameStrip({ frame: F.s2, memo: false, before: true }), model, tools: { ...tools, only: 'wide' } },
      links: { run: runOf('pants'), result: resultOf('pants') },
      flows: [
        burst({ id: 'run-s2', route: 'run', kind: 'call', count: 1 }),
        burst({ id: 'result-s2', route: 'result', kind: 'result', count: packetsOf(TK.results.exchange), after: 'run-s2' }),
      ],
    },
  },
  {
    short: T('빼기', 'Dropping'),
    chapter: 'problem',
    title: T('오래된 것부터 빼면 고객이 말한 조건이 먼저 빠져요', 'Dropping the oldest part loses the task’s conditions first'),
    body: [
      T(
        `"${TOKENS_LESSON.title.ko}" 레슨처럼 챗봇이 오래된 것부터 빼면, 맨 처음에 온 고객의 메시지가 빠져요. 띠는 ${fmt(N.s3)}토큰으로 줄어 창 안에 들어가요. 그런데 바꿀 사이즈 셋(${S.sneakers.size}, ${S.tshirt.size}, ${S.pants.size})이 그 메시지에 있었어요.`,
        `If the chatbot drops the oldest part, as in "${TOKENS_LESSON.title.en}," the customer's first message goes. The strip fits again at ${fmt(N.s3)} tokens. The three sizes (${S.sneakers.size}, ${S.tshirt.size}, ${S.pants.size}) were in that message.`,
      ),
      T(
        '다음 재고 조회에는 바지 사이즈가 필요한데 띠에 없어요. 모델은 잊은 게 아니라 보지 못했어요. 그래서 고객에게 사이즈를 다시 묻는 답을 써요. 작업이 길어지면 이렇게 맨 처음에 말한 조건이 가장 먼저 빠져요.',
        "The next stock check needs the pants size, and it isn't in the strip. The model didn't forget it. It never saw it. So it writes a reply asking the customer again. The longer the task, the sooner the first conditions go.",
      ),
    ],
    changes: [
      T('- 도구 · 실행 · 도구 결과 선', '- The tools, and run and tool result lines'),
      T(`~ 띠: 고객의 메시지를 빼서 띠 시작점 앞 바닥에 둠, ${fmt(N.s3)}토큰`, `~ Strip: the customer's message is dropped onto the floor before the strip, ${fmt(N.s3)} tokens`),
      T('+ 띠 → 모델: 읽기, 챗봇의 말풍선: 다시 묻기', "+ Strip → model: read, the chatbot's bubble: asking again"),
      T('~ 지표 칩: 잃은 사실 3개(나빠짐)', '~ Metric chips: 3 facts lost (worse)'),
    ],
    metrics: chips({ filled: N.s3, compactions: 0, lost: F.s2.lost.length, tones: { lost: 'bad' } }),
    scene: {
      entities: { window: frameStrip({ frame: F.s2, memo: false }), model, answer: reply({ text: ASK_AGAIN }) },
      links: { read: readLink },
      flows: [readFlow({ ids: idsOf('s3'), read: N.s3 })],
    },
  },
  {
    short: T('압축', 'Compaction'),
    chapter: 'technique',
    title: T('창이 차기 전에 앞부분을 요약 하나로 바꿔요', 'Before the window fills, swap the early part for one summary'),
    body: [
      T(
        `<span class="term">압축</span>(compaction)은 창이 차기 전에 앞부분을 요약 하나로 바꾸는 일이에요. 작업을 맨 처음부터 다시 해 볼게요. 이번에는 압축 시점을 창의 70%(${fmt(pct(70))}토큰)로 정해 뒀어요. ${S.tshirt.name.ko}의 교환 확인이 끝나 띠가 ${fmt(N.before4)}토큰이 되자 챗봇이 압축해요.`,
        `<span class="term">Compaction</span> means swapping the early part of the strip for one summary before the window fills. If we set the compaction point at 70% of the window (${fmt(pct(70))} tokens), the chatbot compacts after the T-shirt's exchange check, when the strip is at ${fmt(N.before4)} tokens.`,
      ),
      T(
        `챗봇은 앞부분을 모델에게 보내 요약해 달라고 따로 요청해요. 그래서 모델이 한 번 더 읽고 써요. 고객의 메시지부터 ${S.tshirt.name.ko}의 주문 조회까지 ${N.covered4}토큰이 요약 ${TK.summary}토큰으로 줄었어요. 마지막 왕복의 도구 결과는 아직 써야 하니 그대로 둬요. 띠는 ${N.s4}토큰이에요.`,
        `The chatbot shows the early part to the model and asks for a summary separately, so the model reads and writes once more. This time the task runs again from the start. Everything from the customer's message through the T-shirt's order lookup, ${N.covered4} tokens, becomes a ${TK.summary}-token summary. The last round trip stays as is, since its tool result is still in use. The strip is now ${N.s4} tokens.`,
      ),
    ],
    forBuilders: T(
      '요약할 때도 모델을 한 번 호출해요(요약용 지시 + 앞부분). 요약 지시에는 "고객이 정한 조건, 끝낸 일, 남은 일"을 적어 달라고 쓰고, 나온 요약을 첫 메시지 자리에 넣어 이어 가요.',
      'Asking for a summary is one more model call (summary instructions plus the early part). Ask for "the customer\'s conditions, work done, work left," then put the summary where the first message was and carry on.',
    ),
    changes: [
      T('- 말풍선, 바닥의 메시지 · 바지의 왕복(압축 시점 70%로 처음부터 다시 함)', "- The bubble, the message on the floor and the pants' round trips (rerun from the start at 70%)"),
      T(`~ 띠: 앞 구간들이 요약 ${TK.summary} 하나로 모임, ${N.s4}토큰`, `~ Strip: the early segments gather into one ${TK.summary}-token summary, ${N.s4} tokens`),
      T('+ 모델 → 요약: 요약 쓰기, 문서 카드: 요약', '+ Model → summary: writes the summary, document card: summary'),
      T('~ 지표 칩: 채운 양 좋아짐 · 압축 1번 · 잃은 사실 0개', '~ Metric chips: filled is better, 1 compaction, 0 facts lost'),
    ],
    metrics: chips({ filled: N.s4, compactions: 1, lost: 0, tones: { filled: 'good' } }),
    scene: {
      entities: {
        window: (() => {
          const s = frameStrip({ frame: F.s4, memo: false, ids: idsOf('s4') })
          return { ...s, segments: s.segments.map((g) => (g.id === 'summary' ? { ...g, movedFrom: ['sneakers-calls', 'sneakers-results'] } : g)) }
        })(),
        model,
        doc: summaryCard(false),
      },
      links: { read: readLink, fill: summarizeLink },
      flows: [readFlow({ ids: idsOf('s4'), read: N.before4 }), burst({ id: idsOf('s4').summarize, route: 'fill', kind: 'token', count: packetsOf(TK.summary), after: idsOf('s4').read })],
    },
  },
  {
    short: T('빠진 사실', 'A missing fact'),
    chapter: 'problem',
    title: T('요약은 사실을 빠뜨릴 수 있어요', 'A summary can leave out facts'),
    body: [
      T(
        `요약에 바지 이야기는 "${PANTS_LINE.ko}" 한 줄뿐이고 사이즈 ${S.pants.size}는 없어요. ${S.pants.name.ko}의 교환 확인을 마치고 재고를 조회해야 하는데, 사이즈가 띠 어디에도 없어서 챗봇이 고객에게 또 물어요.`,
        `The summary mentions the pants only as "${PANTS_LINE.en}" with no size. After the pants' exchange check, the stock check needs the size and it is nowhere in the strip, so the chatbot asks the customer again.`,
      ),
      T(
        '요약은 모델이 줄여 쓴 글이라, 무엇이 남을지는 요약을 쓸 때 정해져요. 여기서는 예시로 바지 사이즈를 빠뜨렸어요. 요약 지시를 잘 쓰면 덜 빠뜨리지만 늘 막지는 못해요.',
        'A summary is text the model shortened, so what stays is settled at that moment. This omission is an example. Good summary instructions help, but they cannot always prevent it.',
      ),
    ],
    changes: [
      T('- 요약 쓰기 선', '- The writes-the-summary line'),
      T(`~ 띠: ${S.pants.name.ko}의 교환 확인까지, ${fmt(N.s5)}토큰`, `~ Strip: through the pants' exchange check, ${fmt(N.s5)} tokens`),
      T('~ 문서 카드: 요약, 바지 줄에 빨간 표시', '~ Document card: summary, the pants line marked red'),
      T('~ 지표 칩: 잃은 사실 1개(나빠짐)', '~ Metric chips: 1 fact lost (worse)'),
    ],
    metrics: chips({ filled: N.s5, compactions: 1, lost: F.s5.lost.length, tones: { lost: 'bad' } }),
    scene: {
      entities: { window: frameStrip({ frame: F.s5, memo: false }), model, doc: summaryCard(true) },
      links: { read: readLink },
      flows: [readFlow({ ids: idsOf('s5'), read: N.s5 })],
    },
  },
  {
    short: T('메모', 'Memo'),
    chapter: 'solution',
    title: T('꼭 남겨야 할 사실은 메모에 적어 두고 매번 넣어요', 'Keep must-keep facts in a memo and add it every time'),
    body: [
      T(
        `꼭 남겨야 할 사실은 띠 밖의 <span class="term">메모</span>에 적어요. 첫 왕복에서 모델이 "메모 쓰기" 도구를 호출해 사이즈 셋을 적고(${N.memoTrip}토큰), 챗봇은 그 메모를 설정 부분에 매번 넣어요(${N.memoIn}토큰). 무엇을 적을지는 우리가 지시에 미리 정해 둬요.`,
        `Facts that must survive go in a <span class="term">memo</span> outside the strip. In the first round trip, the model writes the three sizes with a "Write memo" tool call (${N.memoTrip} tokens), and the chatbot adds the memo to the setup part every time (${N.memoIn} tokens). We decide in the instructions what goes in it.`,
      ),
      T(
        `요약에서 무엇이 빠지든 메모는 늘 띠에 있어요. 압축 시점을 70%로 두고 작업을 끝까지 마치면 압축은 ${P[70].compactions}번, 잃은 사실은 0개이고, 띠는 ${fmt(N.s6)}토큰이에요.`,
        `Whatever a summary leaves out, the memo is always in the strip. Running to the end with the compaction point at 70% gives ${P[70].compactions} compactions, 0 facts lost, and a ${fmt(N.s6)}-token strip.`,
      ),
    ],
    forBuilders: T(
      '파일이나 키-값 저장소에 적는 메모 도구를 주고, 무엇을 적을지는 시스템 프롬프트에 써요. 메모도 매번 창을 차지하니 짧게 유지하세요.',
      'Give the model a memory tool (files or a key-value store) and say in the system prompt what to record. The memo takes window space every time, so keep it short.',
    ),
    changes: [
      T('- 띠 → 모델: 읽기', '- Strip → model: read'),
      T('~ 문서 카드: 요약 → 메모', '~ Document card: summary → memo'),
      T('+ 메모, 모델 → 메모: 메모 쓰기, 메모 → 띠: 매번 넣기', '+ Memo, model → memo: writes the memo, memo → strip: added every time'),
      T(`~ 띠: 설정 부분에 메모, 왕복 아홉 번을 마침, ${fmt(N.s6)}토큰`, `~ Strip: memo in the setup part, all nine round trips done, ${fmt(N.s6)} tokens`),
      T('~ 지표 칩: 압축 2번 · 잃은 사실 0개(좋아짐)', '~ Metric chips: 2 compactions, 0 facts lost (better)'),
    ],
    metrics: chips({ filled: N.s6, compactions: P[70].compactions, lost: 0, tones: { lost: 'good' } }),
    scene: {
      entities: { window: frameStrip({ frame: F.s6, memo: true }), model, memo: memoStore, doc: memoCard },
      links: { memoWrite: memoWriteLink, memoIn: memoInLink },
      flows: [
        burst({ id: idsOf('s6').memo, route: 'memoWrite', kind: 'call', count: 1 }),
        burst({ id: idsOf('s6').memoIn, route: 'memoIn', kind: 'prompt', count: packetsOf(TK.memo), after: idsOf('s6').memo }),
      ],
    },
  },
  {
    short: T('압축 시점', 'Compaction point'),
    chapter: 'tradeoff',
    title: T('압축 시점이 이르면 압축이 잦고, 늦으면 창이 넘쳐요', 'Compact early and it happens often, compact late and you overflow'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 압축 시점을 50, 70, 90%로 바꿔 볼 수 있어요. 50%면 압축을 ${P[50].compactions}번 해요. 모델이 요약을 그만큼 더 써야 하고, 앞서 쓴 요약을 다시 요약하게 돼요.`,
        `In Try it, under the picture, you can set the compaction point to 50, 70 or 90%. At 50% there are ${P[50].compactions} compactions. Each one is an extra summary write, and later ones summarize earlier summaries.`,
      ),
      T(
        `90%면 ${fmt(N.skipFrom)}토큰(창의 85%)일 때는 아직 압축하지 않아요. 그런데 여기에 주문 조회 결과 하나가 붙자 ${fmt(N.skipTo)}토큰이 되어, 압축할 틈도 없이 창이 넘쳐요. 모델은 창을 넘은 글을 읽을 수 없으니 요약도 할 수 없어요. 그래서 챗봇은 압축 시점 아래로 내려갈 때까지 오래된 것부터 빼요. 고객의 메시지, 메모 쓰기, ${S.sneakers.name.ko} 주문 조회가 빠져요. 사이즈는 메모에 남아 있지만 ${S.sneakers.name.ko} 주문 내역은 잃어요.`,
        `At 90%, one order lookup result takes the strip from ${fmt(N.skipFrom)} tokens (85% of the window) to ${fmt(N.skipTo)}. It jumps past the compaction point and overflows. The model can't read an overflowing strip, so it can't be summarized either, and the chatbot drops the oldest parts until the strip is below the point. Out go the customer's message, the memo write and the sneakers' order lookup. The memo keeps the sizes, but the sneakers' order record is lost.`,
      ),
      T(
        `70%면 압축은 ${P[70].compactions}번이고 창이 넘치지 않아요. 압축 시점은 가장 큰 도구 결과 하나가 더 들어갈 자리를 남기도록 정해요.`,
        `At 70% there are ${P[70].compactions} compactions and no overflow. A good point is early enough to leave room for the largest tool result.`,
      ),
    ],
    forBuilders: T(
      `"${LONG.title.ko}" 레슨에서 본 것처럼, 창이 꽉 차지 않아도 글이 아주 길면 모델이 가운데 내용을 덜 써요. 그래서 일찍 압축하는 편이 나을 때도 있어요.`,
      `As in "${LONG.title.en}," very long input gets less use in the middle even before the window is full. That is one more reason to compact early.`,
    ),
    changes: [
      T('- 메모 쓰기 · 매번 넣기 선, 문서 카드', '- The writes-the-memo and added-every-time lines, document card'),
      T('~ 띠: 고른 압축 시점으로 작업을 마친 모습(90%는 뺀 조각이 바닥에 놓임)', '~ Strip: run to the end at the chosen point (at 90%, dropped parts on the floor)'),
      T('+ 띠 → 모델: 읽기, 표: 압축 시점', '+ Strip → model: read, table: compaction point'),
    ],
    control: {
      type: 'slider',
      id: 'point',
      label: T('압축 시점', 'Compaction point'),
      min: 0,
      max: POINTS.length - 1,
      step: 1,
      initial: SLIDER_DEFAULT,
      format: (v) => T(`${POINTS[v]}%`, `${POINTS[v]}%`),
    },
    view: pointView,
    ...(() => {
      const s = pointView(SLIDER_DEFAULT)
      return { metrics: s.metrics, scene: s.scene }
    })(),
  },
  {
    short: T('도구 결과 지우기', 'Clearing results'),
    chapter: 'technique',
    title: T('도구 결과만 지우는 가벼운 방법도 있어요', 'A lighter option: clear only the tool results'),
    body: [
      T(
        `요약하는 대신 오래된 도구 결과만 "지운 결과"라는 짧은 글(${TK.cleared}토큰)로 바꿀 수도 있어요. 압축 시점 70%에서 이렇게 하면 도구 결과를 ${RUNS.clear.clears}번 지우고, 작업을 마쳤을 때 띠는 ${fmt(N.s8)}토큰이에요.`,
        `Instead of summarizing, the chatbot can swap old tool results for a short "cleared result" (${TK.cleared} tokens). Doing that at the 70% point clears ${RUNS.clear.clears} times, and the strip ends at ${fmt(N.s8)} tokens.`,
      ),
      T(
        '도구 호출은 남아 있어서 모델은 무엇을 호출했는지 볼 수 있고, 필요하면 같은 도구를 다시 호출할 수 있어요. 요약을 쓰지 않으니 모델을 한 번 더 호출할 필요가 없고, 요약하다가 사실을 빠뜨릴 일도 없어요.',
        'The tool calls stay, so the model can see what it called and write the same tool call again if it needs to. There is no summary to write, so no extra model call and nothing to leave out.',
      ),
      T(
        '다만 고객의 메시지와 모델이 쓴 글은 줄이지 못해요. 대화가 길어지면 압축도 필요해요.',
        "It can't shrink the customer's messages or the text the model wrote, though. As a conversation grows, compaction is still needed.",
      ),
    ],
    forBuilders: T(
      '오래된 tool_result의 내용을 짧은 자리 표시자로 바꾸는 방법이에요(컨텍스트 편집). 느린 검색처럼 다시 호출하기 부담스러운 도구의 결과는 지우지 말거나 메모에 적어 두세요.',
      'Replace the content of old tool_result blocks with a short placeholder (context editing). Keep results from tools that are expensive to call again (slow searches), or note them in the memo.',
    ),
    changes: [
      T('- 표: 압축 시점', '- Table: compaction point'),
      T(`~ 띠: 요약 대신 ${S.sneakers.name.ko} · ${S.tshirt.name.ko}의 도구 결과가 지운 결과로 바뀜, ${fmt(N.s8)}토큰`, `~ Strip: instead of a summary, the sneakers' and T-shirt's tool results become cleared results, ${fmt(N.s8)} tokens`),
      T('+ 표: 지운 도구 결과', '+ Table: cleared tool results'),
      T(`~ 지표 칩: 채운 양 ${fmt(N.s8)} · 압축 0번`, `~ Metric chips: filled ${fmt(N.s8)}, 0 compactions`),
    ],
    metrics: chips({ filled: N.s8, compactions: 0, lost: 0 }),
    scene: {
      entities: { window: frameStrip({ frame: F.s8, memo: true }), model, memo: memoStore, panel: clearCard },
      links: { read: readLink },
      flows: [readFlow({ ids: idsOf('s8'), read: N.s8 })],
    },
  },
  {
    short: T('고르기', 'Choosing'),
    chapter: 'insight',
    title: T('방법마다 장단점이 달라요', 'Each method loses and costs something different'),
    body: [
      T(
        '오래된 것부터 빼면 맨 처음 내용부터 잃어요. 요약하려면 모델을 한 번 더 호출해야 하고, 사실을 빠뜨릴 수도 있어요. 도구 결과 지우기는 가볍지만 도구 결과만 줄여요. 메모는 꼭 필요한 사실을 남기는 대신 매번 자리를 차지해요.',
        'Dropping loses the start first. A summary costs an extra model call and can leave out facts. Clearing tool results is light but shrinks only tool results. A memo protects what must survive, at the cost of room every time.',
      ),
      T(
        '도구 결과가 큰 에이전트라면 도구 결과 지우기를 먼저 쓰고, 대화가 긴 챗봇이라면 압축을 써요. 어느 쪽이든 꼭 남겨야 할 사실은 메모에 적어 둬요.',
        'Agents with large tool results clear first, and chatbots with long conversations compact. Either way, keep must-keep facts in a memo.',
      ),
    ],
    changes: [
      T('- 표: 지운 도구 결과', '- Table: cleared tool results'),
      T('~ 띠: 압축 70% + 메모', '~ Strip: 70% compaction with a memo'),
      T('+ 표: 줄이는 방법', '+ Table: ways to make room'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: frameStrip({ frame: F.s6, memo: true }), model, memo: memoStore, panel: waysCard },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('기억과 압축', 'Memory and compaction'),
    body: [
      T(
        '에이전트는 질문 하나로도 창을 채워요. 오래된 것부터 빼면 맨 처음에 말한 조건부터 잃어요. 압축은 창이 넘치기 전에 앞부분을 요약 하나로 바꾸는 방법이에요. 요약에서 빠질 수 있는 사실은 메모에 적어 둬요.',
        'An agent can fill the window on one question. Dropping the oldest part loses the starting conditions first. Compaction swaps the early part for a summary before overflow, and a memo protects the facts a summary might miss.',
      ),
      T(
        `압축 시점은 가장 큰 도구 결과가 들어갈 자리를 남기도록 정해요. 도구 결과 지우기는 요약하지 않고 자리를 만드는 가벼운 방법이에요. 답까지 넣으면 띠는 ${fmt(N.s6 + TK.answer)}토큰이에요.`,
        `Set the compaction point to leave room for the largest tool result. Clearing tool results makes room without a summary. With the answer added, the strip is ${fmt(N.s6 + TK.answer)} tokens.`,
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
    changes: [
      T('- 표: 줄이는 방법', '- Table: ways to make room'),
      T(`~ 띠: 답까지 ${fmt(N.s6 + TK.answer)}토큰`, `~ Strip: ${fmt(N.s6 + TK.answer)} tokens up to the answer`),
      T('+ 표: 기억과 압축', '+ Table: memory and compaction'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: windowStrip({ pieces: F.s6.pieces, memo: true, answer: true }), model, memo: memoStore, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const memoryCompaction: Lesson = {
  id: 'memory-compaction',
  title: T('기억과 압축', 'Memory and compaction'),
  summary: T(
    '에이전트가 긴 작업을 하다가 창이 차면 앞부분을 요약으로 줄여요. 요약에서 빠지면 안 되는 사실은 메모에 적어 둬요.',
    'When a long agent task fills the window, compact the early part into a summary, and keep the facts a summary might miss in a memo.',
  ),
  minutes: 12,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'filled', label: T('채운 양', 'Filled'), icon: 'window' },
    { id: 'compactions', label: T('압축 횟수', 'Compactions'), icon: 'fill' },
    { id: 'lost', label: T('잃은 사실', 'Facts lost'), icon: 'alert' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('도구 호출', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('에이전트는 질문 하나에도 도구 결과가 쌓여 창이 찬다는 것을 알아요', 'Know that an agent can fill the window on a single question as tool results pile up'), step: 2 },
    { text: T('압축은 창이 차기 전에 앞부분을 요약 하나로 바꾸는 일이라고 설명할 수 있어요', 'Explain compaction: swapping the early part for one summary before the window fills'), step: 4 },
    { text: T('꼭 남겨야 할 사실을 메모에 따로 적어 두고 매번 넣을 수 있어요', 'Keep must-keep facts in a memo and add it every time'), step: 6 },
    { text: T('압축 시점이 이르면 압축이 잦고, 늦으면 창이 넘친다는 것을 알아요', 'Know that compacting early means compacting often, and compacting late risks overflowing first'), step: 7 },
    { text: T('도구 결과만 지우는 방법이 요약과 어떻게 다른지 말할 수 있어요', 'Explain how clearing tool results differs from summarizing'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_25 = { N, F, NEXT_READY, windowStrip, segmentsOf }
