// 7강: 층을 쌓으면. 설계는 docs/lessons/07-stacking-layers.md(이야기·숫자·장면·11단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 운영자가 작은 모델과 큰 모델에 같은 날짜 질문을 넣었고, 작은 모델로는 챗봇이 틀리게 답했다.
// 숫자는 예시다. 층 수·목록 길이·맞힌 비율·쓰는 속도·첫 토큰 후보는 lib/layers.ts의 데이터이고, 숫자 개수와 토큰당 계산 횟수는
// 그 파일에서 계산한다. 본문·칩·층을 쌓은 기둥·모델 카드·9단계 스크린 리더 안내·요약표가 같은 값을 쓰므로 서로 어긋날 수 없다.
import type { BarsEntity, BubbleEntity, DeviceEntity, Flow, Lang, Link, PanelEntity, Placement, Scene, StackEntity, StackGroup, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  bubble,
  computeText,
  firstOf,
  fmt,
  GATHER,
  groupsOf,
  metricsOf,
  MODEL_IDS,
  MODELS,
  numbersText,
  readBurst,
  segment,
  strip,
  STRIP_SIZE,
  STRIP_TOTAL,
  T,
  WINDOW_NAME,
  type ModelId,
} from '../lib'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const SMALL = MODELS.small
const MEDIUM = MODELS.medium
const BIG = MODELS.big
const both = (f: (lang: Lang) => string): Text => ({ ko: f('ko'), en: f('en') })
const pct = (n: number) => `${n}%`

/** 3단계에서 꺼내 보이는 판(가운데쯤의 한 층) */
const PICKED_LAYER = 40

/** 모델 이름(작은 · 중간 · 큰) */
const MODEL_NAME: Record<ModelId, Text> = {
  small: T('작은 모델', 'Small model'),
  medium: T('중간 모델', 'Medium model'),
  big: T('큰 모델', 'Big model'),
}
/** 층을 쌓은 기둥의 이름: "큰 모델 · 80층" / "Big model · 80 layers" */
const stackName = (id: ModelId) => both((lang) => (lang === 'ko' ? `${MODEL_NAME[id].ko} · ${MODELS[id].layers}층` : `${MODEL_NAME[id].en} · ${MODELS[id].layers} layers`))

/** 쓰는 속도: "초당 50토큰" / "50 tokens/s" */
const speedText = (id: ModelId) => T(`초당 ${MODELS[id].speed}토큰`, `${MODELS[id].speed} tokens/s`)
/** 본문의 쓰는 속도: "초당 50토큰" / "50 tokens a second"(본문에는 칩에 쓰는 줄임말 "tokens/s"를 쓰지 않는다) */
const speedProse = (id: ModelId) => T(speedText(id).ko, `${MODELS[id].speed} tokens a second`)
/** 말풍선 이름이 수와 단위 사이에서 줄이 바뀌지 않도록 줄바꿈하지 않는 띄어쓰기를 쓴다("초당 150토큰", "150 tokens/s") */
const keepTogether = (t: string) => t.replace(/ /g, '\u00a0')

/** 첫 후보(큰 것부터)의 한 줄 */
const FIRST = Object.fromEntries(MODEL_IDS.map((id) => [id, firstOf(id)])) as Record<ModelId, ReturnType<typeof firstOf>>
/** 후보를 따옴표로 묶는다: '"네" 토큰'(인용한 토큰 뒤에는 "토큰"을 넣고 조사를 붙인다. 글쓰기 안내 2절) */
const qTok = ({ id, i, lang }: { id: ModelId; i: number; lang: Lang }) => `"${FIRST[id][i].label[lang]}"`

// ── 글 ────────────────────────────────────────────────────

export const ASK = T('11월 28일에 받은 운동화, 오늘 반품할 수 있나요?', 'My sneakers came on November 28. Can I still return them today?')
export const ANSWER_BIG = T('네, 받은 지 5일이라 12월 5일까지 반품할 수 있어요.', "Yes. It's been 5 days, so you can return them until December 5.")
export const ANSWER_SMALL = T('아니요, 반품 기간이 지났어요.', 'No, the return period has ended.')
export const EASY_ASK = T('영업시간이 언제예요?', 'What are your hours?')
export const EASY_ANSWER = T('평일 오전 10시부터 오후 6시까지예요.', 'Weekdays, 10 a.m. to 6 p.m.')

const MARK_RULE = T('환불·교환: 7일', '7-day refunds')
const MARK_TODAY = T('오늘: 12월 3일', 'Today: Dec 3')

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'layers' | 'correct' | 'speed'

const chips = ({ values, bad = [] }: { values: Partial<Record<ChipId, Text>>; bad?: ChipId[] }): Metrics =>
  metricsOf({ values: { layers: values.layers, correct: values.correct, speed: values.speed }, bad })
const layersChip = (id: ModelId) => T(String(MODELS[id].layers), String(MODELS[id].layers))
const correctChip = (n: number) => T(pct(n), pct(n))
/** 맞힌 비율이 절반에 못 미치면 나빠진 값 */
const allChips = (id: ModelId): Metrics =>
  chips({ values: { layers: layersChip(id), correct: correctChip(MODELS[id].correct), speed: speedText(id) }, bad: MODELS[id].correct < 50 ? ['correct'] : [] })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행]. 층을 쌓은 기둥이 그림의 가장 큰 물건이다.
// 넓은 배치: 더미가 왼쪽, 말풍선·표·후보 막대는 오른쪽 열(8.2열)에 모은다. 띠는 더미의 오른쪽(+x)에서 곧은 선으로 들어간다.
// 좁은 배치: 더미가 위, 띠는 더미의 오른쪽 앞, 카드는 아래쪽 행에 둔다. 한꺼번에 읽기 선은 꺾여 더미의 앞 변(맨 아래 판)으로 들어간다.
// 8단계(좁은 배치)는 휴대폰이 더미의 오른쪽 뒤에 서므로 띠를 조금 뒤로 물린다(window8). 답 말풍선은 왼쪽 아래에 들어간다

export const AT: Record<string, Placement> = {
  window: { wide: [134, -101], tall: [250, 200] },
  window8: { wide: [134, -101], tall: [270, 126] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 8.55] },
  big: { wide: [0, 0], tall: [0, 0] },
  // 작은 더미: 1단계, 7단계(혼자, 괄호와 함께), 10~11단계의 자리가 다르다(단계 사이에 들어오고 나가므로 옮겨 가지 않는다).
  // 1단계의 작은 더미는 넓은 배치에만 있어 small의 좁은 배치 값은 쓰이지 않는다
  small: { wide: [-338, -108], tall: [258, 277] },
  small7: { wide: [-162, 70], tall: [239, 252] },
  small10: { wide: [-445, -214], tall: [-111, -327] },
  phone: { wide: [-161, 94], tall: [15, -215] },
  ask: { wide: [8.2, 0.15], tall: [0.12, 6.45] },
  // 1단계 좁은 배치: 빨간 답이 큰 더미의 이름 옆에 붙어 큰 모델의 답으로 읽히지 않도록, 큰 모델의 답을 위(큰 더미의 이름 라벨 옆)에, 작은 모델의 틀린 답을 그 아래에 둔다
  answerSmall: { wide: [8.2, 1.45], tall: [3.4, 2.5] },
  answerBig: { wide: [8.2, 2.9], tall: [3.4, 0.2] },
  answerBig8: { wide: [8.2, 1.45], tall: [0.12, 6.55] },
  panel: { wide: [8.2, 0.6], tall: [0.12, 5.7] },
  // 7단계: 큰 더미가 없어 좁은 배치에서는 표와 후보 막대가 위에 선다
  panel7: { wide: [8.2, 0.6], tall: [0.12, 0.12] },
  bars: { wide: [8.2, 3.4], tall: [0.12, 7.6] },
  // 6단계: 점이 맨 위에 닿을 때 나오므로 넓은 배치에서는 기둥 꼭대기 높이에 둔다(이 단계에는 표가 없다)
  bars6: { wide: [8.2, 0.6], tall: [0.12, 7.6] },
  bars7: { wide: [8.2, 3.4], tall: [0.12, 2.9] },
  card: { wide: [8.2, 0.6], tall: [0.12, 5.6] },
  // 10단계 좁은 배치: 작은 더미가 오른쪽 뒤(화면 오른쪽), 큰 더미가 왼쪽이고, 답 말풍선도 각자의 더미 아래에 둔다
  easySmall: { wide: [8.2, 1.45], tall: [3.2, 7.1] },
  easyBig: { wide: [8.2, 2.9], tall: [0.12, 7.1] },
  easyAsk: { wide: [8.2, 0.15], tall: [0.12, 5.7] },
  recap: { wide: [8.2, 0.6], tall: [0.12, 5.7] },
}
/** 띠 길이(넓은 배치, 좁은 배치) */
const STRIP_WIDTH = { wide: 196, tall: 232 }

// ── 요소(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: AT.phone }

const CUSTOMER = T('고객', 'Customer')

/** 층 묶음(5·7단계): 아래, 가운데, 위. 강조하는 묶음은 두 모델이 달라지는 가운데다 */
const stackGroups = (id: 'small' | 'big'): StackGroup[] =>
  groupsOf(id).map((g) => ({ from: g.from, to: g.to, label: { ...g.name }, ...(g.id === 'middle' ? { active: true as const } : {}) }))

const stack = ({ id, at, ...opts }: { id: ModelId; at: Placement } & Partial<Pick<StackEntity, 'slots' | 'pick' | 'groups' | 'climb' | 'build'>>): StackEntity => ({
  kind: 'stack',
  label: stackName(id),
  // 좁은 배치: 이름 라벨이 좁은 무대의 폭을 덜 쓰도록 영어 이름에서 "model"을 뺀다. 한국어는 그대로 둔다
  shortLabel: { ko: stackName(id).ko, en: `${MODEL_NAME[id].en.replace(' model', '')} · ${MODELS[id].layers} layers` },
  layers: MODELS[id].layers,
  at,
  ...opts,
})
const bigStack = (opts: Partial<Pick<StackEntity, 'slots' | 'pick' | 'groups' | 'climb' | 'build'>> = {}) => stack({ id: 'big', at: AT.big, ...opts })
const smallStack = (opts: Partial<Pick<StackEntity, 'slots' | 'pick' | 'groups' | 'climb' | 'build' | 'at'>> = {}) => stack({ id: 'small', at: AT.small, ...opts })

const ask = (): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: ASK, maxWidth: { wide: 250, tall: 160 }, at: AT.ask })
/** 1단계의 답 둘. 작은 모델의 답은 틀린 답이라 테두리가 빨갛고, 이름에도 틀렸다고 적는다 */
const smallAnswer = (): BubbleEntity =>
  bubble({ from: 'ai', name: T('작은 모델 · 틀림', 'Small model · wrong'), text: ANSWER_SMALL, maxWidth: { wide: 200, tall: 170 }, at: AT.answerSmall, tone: 'bad' })
const bigAnswer = ({ live, at = AT.answerBig }: { live?: BubbleEntity['live']; at?: Placement } = {}): BubbleEntity =>
  bubble({ from: 'ai', name: T('큰 모델', 'Big model'), text: ANSWER_BIG, maxWidth: { wide: 200, tall: 150 }, at, ...(live ? { live } : {}) })

// ── 띠 ────────────────────────────────────────────────────

const seg = {
  notes: ({ mark }: { mark: boolean }): StripSegment =>
    segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: STRIP_SIZE.notes, role: 'system', ...(mark ? { mark: MARK_RULE, markSide: { wide: 'left', tall: 'right' } as const } : {}) }),
  date: ({ mark }: { mark: boolean }): StripSegment =>
    segment({ id: 'date', label: T('오늘 날짜', "Today's date"), size: STRIP_SIZE.date, role: 'data', ...(mark ? { mark: MARK_TODAY } : {}) }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: STRIP_SIZE.question, role: 'user' }),
}

/** mark: 쇼핑몰 안내의 "환불·교환: 7일"과 오늘 날짜의 "오늘: 12월 3일" 표시(1단계). at: 8단계는 좁은 배치의 자리가 다르다 */
const windowStrip = ({ mark = false, at = AT.window }: { mark?: boolean; at?: Placement } = {}): StripEntity =>
  strip({
    name: WINDOW_NAME,
    segments: [seg.notes({ mark }), seg.date({ mark }), seg.question()],
    at,
    legendAt: AT.legend,
    width: STRIP_WIDTH,
    unit: T('토큰', ' tokens'),
  })

// ── 카드 ──────────────────────────────────────────────────

/** 3단계: 층 하나가 하는 두 가지 일 */
const layerCard: PanelEntity = {
  kind: 'panel',
  title: T('한 층이 하는 일', 'What one layer does'),
  lines: [
    { label: T('① 목록 섞기', '① Look and mix'), value: T('앞의 단어와 자기', 'Earlier words, itself'), word: true },
    { label: T('② 목록 고치기', '② Refine on its own'), value: T('자기 목록만', 'Its own list'), word: true },
  ],
  width: { wide: 230, tall: 332 },
  stackTight: true,
  at: AT.panel,
}

const GATHER_TITLE = T('"?" 토큰이 모은 정보', 'What the "?" token got')
const GROUP_SHORT: Record<'lower' | 'middle' | 'upper', Text> = { lower: T('아래', 'Lower'), middle: T('가운데', 'Middle'), upper: T('위', 'Upper') }

/** 5·7단계: 묶음마다 "?" 토큰의 목록이 다룬 것(한 단어 + 그 아래 한 줄) */
const gatherCard = (id: 'small' | 'big', at: Placement = AT.panel): PanelEntity => ({
  kind: 'panel',
  title: GATHER_TITLE,
  lines: groupsOf(id).map((g) => ({ label: GROUP_SHORT[g.id], value: { ...GATHER[id][g.id].word }, word: true as const, detail: { ...GATHER[id][g.id].detail } })),
  width: { wide: 230, tall: 332 },
  stackTight: true,
  at,
})

const BARS_TITLE = T('첫 토큰 후보', 'First token options')

/** 후보 막대(3강과 같은 모양): 1등이 틀린 답의 첫 토큰이면 그 줄을 빨갛게 그린다 */
const firstBars = (id: ModelId, at: Placement = AT.bars): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  size: 'large',
  scale: 'whole',
  title: BARS_TITLE,
  items: FIRST[id].map((c, i) => ({ label: { ...c.label }, p: c.pct / 100, text: T(pct(c.pct), pct(c.pct)), ...(c.wrong && i === 0 ? { tone: 'bad' as const } : {}) })),
  at,
})

/** 9단계의 모델 카드: 목록 길이, 숫자 개수, 토큰당 계산 횟수 */
const modelCard = (id: ModelId): PanelEntity => ({
  kind: 'panel',
  title: both((lang) => `${MODEL_NAME[id][lang]}`),
  lines: [
    { label: T('목록 길이', 'List length'), value: T(fmt(MODELS[id].width), fmt(MODELS[id].width)) },
    { label: T('숫자 개수', 'How many numbers'), value: both((lang) => (lang === 'ko' ? `${numbersText(id).ko} 개` : numbersText(id).en.replace(/^about /, '~'))) },
    { label: T('토큰당 계산 횟수', 'Math per token'), value: both((lang) => (lang === 'ko' ? `${computeText(id).ko} 번` : computeText(id).en.replace(/^about /, '~'))), strong: true },
  ],
  width: { wide: 230, tall: 332 },
  stackTight: true,
  at: AT.card,
})

const recap: PanelEntity = {
  kind: 'panel',
  title: T('층을 쌓으면', 'Stacking layers'),
  lines: [
    { label: T('한 층', 'One layer'), value: T('목록 섞기 · 고치기', 'Look and mix, refine'), word: true },
    { label: T('층 수', 'Layers'), value: T(`${SMALL.layers} · ${BIG.layers}`, `${SMALL.layers} · ${BIG.layers}`) },
    { label: T('날짜 질문 맞힌 비율', 'Date question correct'), value: T(`${pct(SMALL.correct)} · ${pct(BIG.correct)}`, `${pct(SMALL.correct)} · ${pct(BIG.correct)}`) },
    { label: T('쓰는 속도(초당 토큰)', 'Tokens per second'), value: T(`${SMALL.speed} · ${BIG.speed}`, `${SMALL.speed} · ${BIG.speed}`), strong: true },
  ],
  width: { wide: 230, tall: 332 },
  stackTight: true,
  at: AT.recap,
}

// ── 10단계: 쉬운 질문 ─────────────────────────────────────

const easyAsk = (): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: EASY_ASK, maxWidth: { wide: 220, tall: 160 }, at: AT.easyAsk })
const easyAnswer = ({ id, at }: { id: ModelId; at: Placement }): BubbleEntity =>
  bubble({ from: 'ai', name: both((lang) => `${MODEL_NAME[id][lang]} · ${keepTogether(speedText(id)[lang])}`), text: EASY_ANSWER, maxWidth: { wide: 200, tall: 150 }, at })

// ── 선과 흐름 ─────────────────────────────────────────────

/** 받는 글 전체를 큰 모델의 맨 아래 판으로 읽는다. viaY: 좁은 배치에서 선이 꺾이는 점의 y(띠의 자리마다 다르다) */
const readLinkAt = (viaY: number): Link => ({
  from: 'window',
  to: 'big',
  // 넓은 배치: 띠가 더미의 오른쪽(+x)에 있어, 띠 앞머리에서 더미의 오른쪽 변으로 곧게 간다.
  // 좁은 배치: 띠가 더미의 오른쪽 앞에 있어, 띠 앞머리에서 왼쪽으로 가다 꺾여 더미의 앞 변으로 들어간다
  fromAnchor: 'left',
  toAnchor: { wide: { side: 'right', at: 0.45 }, tall: { side: 'bottom', at: 0.85 } },
  via: { tall: [[82, viaY]] },
  label: T('한꺼번에 읽기', 'read all at once'),
})
/** 꺾이는 점의 y는 띠의 좁은 배치 y + 25(띠 앞머리의 가운데) */
const readLink = readLinkAt(AT.window.tall[1] + 25)
const readLink8 = readLinkAt(AT.window8.tall[1] + 25)

/**
 * 큰 모델에서 고객의 휴대폰으로. 답은 맨 위 층을 지나 나오므로 두 배치 모두 맨 위 판(지붕)에서 다리 선으로 건너가 휴대폰에 내려앉는다.
 * 바닥에서 나가면 토큰이 맨 아래 층으로 드나드는 것처럼 보여 6단계와 어긋난다.
 * 넓은 배치: 휴대폰이 더미의 왼쪽 앞. 좁은 배치: 휴대폰이 더미의 오른쪽 뒤(화면 오른쪽 위)
 */
const writeLink: Link = {
  from: 'big',
  to: 'phone',
  fromAnchor: { roof: 0.5 },
  toAnchor: { roof: 0.5 },
  over: 0,
}

const writeStream: Flow = { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, delay: 1.2 }

/** 올라가기의 시간(초). 4단계는 천천히, 6단계는 맨 위에 닿은 뒤 후보 막대가 나온다 */
const CLIMB = { step4: 6, step6: 4 }
/** 올라가기는 한 바퀴의 86%에서 맨 위에 닿고(stage.css의 stack-climb), 그때 후보 막대가 들어온다 */
const BARS_AFTER_CLIMB = Math.round(CLIMB.step6 * 0.86 * 1000)
/** 10단계: 토큰 하나가 모든 층을 지나는 시간은 쓰는 속도에 반비례한다(150 : 50 → 1 : 3). 큰 모델은 눈으로 따라갈 수 있도록 4.5초로 둔다 */
const BIG_CLIMB_SECONDS = 4.5
const climbSeconds = (id: ModelId) => (BIG_CLIMB_SECONDS * BIG.speed) / MODELS[id].speed

// ── 9단계: 직접 해 보기 ──────────────────────────────────────

/** 조절 막대의 자리(1, 2, 3) → 작은, 중간, 큰 모델 */
const modelAt = (v: ControlValue): ModelId => MODEL_IDS[Math.max(0, Math.min(MODEL_IDS.length - 1, Math.round(Number(v)) - 1))] ?? 'big'
const DEFAULT_SLOT = MODEL_IDS.indexOf('big') + 1

const layersView = (value: ControlValue) => {
  const id = modelAt(value)
  const scene: Scene = {
    entities: { big: stack({ id, at: AT.big, slots: BIG.layers }), card: modelCard(id), bars: firstBars(id) },
    links: {},
    flows: [],
  }
  // 값을 바꾸면 스크린 리더가 읽어 준다(LessonPage의 aria-live 문단). 수 바로 뒤에는 조사를 붙이지 않는다
  const top = FIRST[id][0]
  const announce = both((lang) =>
    lang === 'ko'
      ? `${MODEL_NAME[id].ko}: 층 수 ${MODELS[id].layers} · 맞힌 비율 ${pct(MODELS[id].correct)} · 쓰는 속도 ${speedText(id).ko} · 숫자 개수 ${numbersText(id).ko} 개 · 첫 후보 "${top.label.ko}" ${pct(top.pct)}${top.wrong ? '(틀린 답)' : ''}`
      : `${MODEL_NAME[id].en}: ${MODELS[id].layers} layers · ${pct(MODELS[id].correct)} correct · ${speedText(id).en} · ${numbersText(id).en} numbers · top option "${top.label.en}" ${pct(top.pct)}${top.wrong ? ' (wrong answer)' : ''}`,
  )
  return { scene, metrics: allChips(id), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const G = { big: groupsOf('big'), small: groupsOf('small') }
const range = ({ id, i }: { id: 'small' | 'big'; i: number }) => `${G[id][i].from}–${G[id][i].to}`

const steps: Step[] = [
  {
    short: T('두 모델', 'Two models'),
    chapter: 'problem',
    title: T('작은 모델만 틀렸어요', 'Wrong only with the small model'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 한 고객이 챗봇에게 <b>"${ASK.ko}"</b>라고 물었어요. 챗봇 뒤의 모델을 바꿀지 고민하던 운영자는 작은 모델과 큰 모델에 이 질문을 넣어 봤어요.`,
        `Back to the same online shop. A customer asked the chatbot, <b>"${ASK.en}"</b> The shop owner was thinking about switching the model behind the chatbot, so they gave this same question to a small model and a big model.`,
      ),
      T(
        `운영자는 두 모델에 똑같은 글 ${fmt(STRIP_TOTAL)}토큰을 넣었어요. 이 글에는 쇼핑몰 안내와 오늘 날짜, 질문이 차례로 들어 있어요. 그림의 띠(모델이 받는 글)에 표시한 "${MARK_RULE.ko}"과 "${MARK_TODAY.ko}"이 답에 필요한 정보예요.`,
        `Both models got the same model input: ${fmt(STRIP_TOTAL)} tokens holding the shop notes, today's date and the question, in that order. In the strip (the model input), the "${MARK_RULE.en}" and "${MARK_TODAY.en}" tags show what the answer needs.`,
      ),
      T(
        `큰 모델을 쓴 챗봇은 <b>"${ANSWER_BIG.ko}"</b>라고 맞게 답했어요. 작은 모델을 쓴 챗봇은 더 빨리 답했는데, <b>"${ANSWER_SMALL.ko}"</b>라고 틀리게 답했어요. 운영자는 두 모델의 안쪽이 어떻게 다른지 궁금해요.`,
        `With the big model, the chatbot answered correctly: <b>"${ANSWER_BIG.en}"</b> With the small model, it answered faster but got it wrong: <b>"${ANSWER_SMALL.en}"</b> The shop owner wonders what differs inside the two models.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('이 레슨의 층 수, 맞힌 비율, 속도는 모두 설명을 위한 예시예요. 실제 값은 모델마다 달라요.', 'Every layer count, accuracy rate and speed in this lesson is an example. Real values vary from model to model.'),
    },
    changes: [
      T(`+ 질문 말풍선(넓은 화면에만): "${ASK.ko}"`, `+ The question bubble (wide screens only): "${ASK.en}"`),
      T(
        `+ 띠: 쇼핑몰 안내 ${STRIP_SIZE.notes} · 오늘 날짜 ${STRIP_SIZE.date} · 질문 ${STRIP_SIZE.question}`,
        `+ The strip: shop notes ${STRIP_SIZE.notes} · today's date ${STRIP_SIZE.date} · question ${STRIP_SIZE.question}`,
      ),
      T(`+ 띠의 표시 둘: ${MARK_RULE.ko} · ${MARK_TODAY.ko}`, `+ Two tags on the strip: ${MARK_RULE.en} · ${MARK_TODAY.en}`),
      T(
        `+ 층을 쌓은 기둥: ${stackName('big').ko}(넓은 화면에는 ${stackName('small').ko}도)`,
        `+ Layer stacks: ${stackName('big').en} (on wide screens, also ${stackName('small').en})`,
      ),
      T('+ 답 둘: 작은 모델은 틀린 답(빨간 테두리), 큰 모델은 맞는 답', '+ Two answers: the small model wrong (red border), the big model right'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      // 휴대폰은 이 단계에서 하는 일이 없어 두지 않는다(질문은 말풍선으로 보인다). 답을 쓰는 8단계에 나온다
      // 좁은 배치에서는 큰 더미, 표시가 붙은 띠, 두 답이 무대를 다 쓰므로 작은 더미와 질문 말풍선을 두지 않는다(질문은 본문에 있다)
      entities: { window: windowStrip({ mark: true }), small: { ...smallStack(), only: 'wide' }, big: bigStack(), ask: { ...ask(), only: 'wide' }, answerSmall: smallAnswer(), answerBig: bigAnswer() },
      links: {},
      flows: [],
    },
  },
  {
    short: T('층', 'Layers'),
    chapter: 'setup',
    title: T('모델 안에는 층이 쌓여 있어요', 'A model is a stack of layers'),
    body: [
      T(
        `큰 모델 안을 들여다볼게요. 앞의 레슨에서 상자 하나로 그린 모델을 열면 <span class="term">층</span>이 차례로 쌓여 있어요. 층은 모델 안의 계산 단계 하나를 가리키고, 층마다 같은 방식으로 계산해요. 큰 모델은 ${BIG.layers}층, 작은 모델은 ${SMALL.layers}층이에요.`,
        `Here's a look inside the big model. Open the model the earlier lessons drew as one box, and you find <span class="term">layers</span> stacked in order. A layer is one level of the model that runs the same kind of computation as the others. The big model has ${BIG.layers} layers, and the small model has ${SMALL.layers}.`,
      ),
      T(
        `그림에서는 층 하나를 얇은 판 하나로 그렸고, 판이 ${BIG.layers}장이라 기둥이 높아요. 챗봇이 모델에게 보낸 ${fmt(STRIP_TOTAL)}토큰은 토큰마다 숫자 목록 하나로 바뀌어 맨 아래 층으로 들어가요. 다섯 번째 레슨에서 본 그 숫자 목록이에요.`,
        `The picture draws each layer as one thin slab, so ${BIG.layers} slabs make a tall column. When the chatbot sends the ${fmt(STRIP_TOTAL)}-token model input, each token's list of numbers goes into the bottom layer. These are the same lists of numbers you saw in the fifth lesson.`,
      ),
    ],
    forBuilders: T(
      '층 하나를 트랜스포머 블록(transformer block)이라고 해요. 토큰은 임베딩을 거쳐 첫 블록에 들어가고, 블록의 출력은 입력과 모양이 같아요(토큰 수 × d_model).',
      "Each layer is a transformer block. Tokens enter the first block as embeddings, and each block's output has the same shape as its input (tokens × d_model).",
    ),
    changes: [
      T('- 말풍선, 작은 모델, 띠의 표시 둘', "- The bubbles, the small model and the strip's two tags"),
      T('+ 띠 → 큰 모델의 맨 아래: 한꺼번에 읽기', '+ Strip → bottom of the big model: read all at once'),
      T(`~ 큰 모델: 판 ${BIG.layers}장이 아래부터 하나씩 쌓여요`, `~ Big model: ${BIG.layers} slabs stack up from the bottom`),
      T(`~ 층 수 ${BIG.layers}`, `~ Layers: ${BIG.layers}`),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: { window: windowStrip(), big: bigStack({ build: true }) },
      links: { read: readLink },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('한 층', 'One layer'),
    chapter: 'insight',
    title: T('층 하나가 두 가지 일을 해요', 'Each layer does two things'),
    body: [
      T(
        `판 하나를 꺼내 볼게요. 층 하나는 두 가지 일을 차례로 해요. 먼저 지난 레슨에서 본 것처럼, 단어마다 앞의 단어와 자기를 보고 강도만큼 목록을 <span class="term">섞어요</span>.`,
        `Here's one slab pulled out. A layer does two things, one after the other. The first is <span class="term">look and mix</span>, from the last lesson: each word looks at the words before it and at itself, then mixes the lists by strength.`,
      ),
      T(
        '그다음에는 단어마다 자기 목록 하나만 가지고 계산을 한 번 더 해서 목록을 <span class="term">고쳐요</span>. 이때는 다른 단어를 보지 않아요. 모델이 글을 읽으며 배운 것 가운데 많은 부분이 이 계산에 쓰는 숫자에 들어 있어요.',
        `The second is <span class="term">refine on its own</span>: each word runs one more computation on its own list and updates it, without looking at other words. Much of what the model learned from reading a huge amount of text sits in the numbers this step uses.`,
      ),
      T(
        `그림의 판 ${BIG.layers}장이 모두 이 두 가지 일을 하고, 계산에 쓰는 숫자는 층마다 달라요.`,
        `All ${BIG.layers} slabs in the picture do these two things, each with its own numbers.`,
      ),
    ],
    forBuilders: T(
      '목록을 섞는 일은 어텐션(attention)이, 목록을 고치는 일은 피드포워드 신경망(feed-forward network, MLP)이 맡아요. 두 부분 모두 앞에 정규화(layer norm)를 두고, 결과를 입력에 더해요(잔차 연결, residual connection). 파라미터의 약 3분의 2가 피드포워드에 있어요.',
      'Look and mix is attention, and refine on its own is the feed-forward network (MLP). Both parts sit behind a layer norm and add their result back to the input (a residual connection). About two thirds of the parameters live in the feed-forward parts.',
    ),
    changes: [
      T('- 띠, 한꺼번에 읽기 선', '- The strip and the read line'),
      T(`+ 꺼낸 판 하나(${PICKED_LAYER}층)와 괄호 "한 층"`, `+ One slab pulled out (layer ${PICKED_LAYER}) with the bracket "One layer"`),
      T('+ 표 "한 층이 하는 일": ① 목록 섞기 · ② 목록 고치기', '+ Panel "What one layer does": ① look and mix · ② refine on its own'),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: { big: bigStack({ pick: PICKED_LAYER, groups: [{ from: PICKED_LAYER, to: PICKED_LAYER, label: T('한 층', 'One layer'), active: true }] }), panel: layerCard },
      links: {},
      flows: [],
    },
  },
  {
    short: T('올라가기', 'Moving up'),
    chapter: 'insight',
    title: T('목록이 층을 올라가요', 'The lists move up the layers'),
    body: [
      T(
        `한 층이 일을 마치면 그 결과가 바로 위 층으로 <span class="term">올라가요</span>. 위 층은 그 목록을 받아 다시 섞고 고쳐요. 이렇게 맨 아래 층부터 맨 위 ${BIG.layers}층까지 차례로 지나요.`,
        `When a layer finishes, its result <span class="term">moves up</span> to the layer above. That layer takes the lists and looks and mixes, then refines, all over again. The lists pass through every layer in order, from the bottom to layer ${BIG.layers} at the top.`,
      ),
      T(
        '층을 지나도 토큰 수와 목록에 든 숫자의 개수는 그대로이고, 숫자의 값만 바뀌어요. 다섯 번째 레슨의 단어 지도에 그린다면, 층을 지날 때마다 토큰의 자리가 조금씩 옮겨 가요.',
        "The number of tokens and the count of numbers in each list stay the same from layer to layer. Only the values change. On the word map from the fifth lesson, each token's spot shifts a little with every layer.",
      ),
      T(
        '그림에서는 토큰 하나를 점 하나로 그렸고, 이 점이 기둥의 앞 모서리를 따라 판을 하나씩 지나며 올라가요. 실제로는 한 층이 모든 토큰을 한꺼번에 계산하고, 토큰들은 함께 다음 층으로 올라가요.',
        'The picture draws one token as a dot that climbs the front edge slab by slab. In reality, a layer computes all the tokens at once, and they move up to the next layer together.',
      ),
    ],
    forBuilders: T(
      '블록의 입력과 출력은 모양이 같아서 블록을 얼마든지 쌓을 수 있어요. 잔차 연결이 있으면 블록마다 원래 목록에 값을 조금씩 더하는 구조가 되고, 이렇게 이어지는 흐름을 잔차 스트림(residual stream)이라고 불러요.',
      "A block's input and output have the same shape, so blocks can be stacked as deep as you like. With residual connections, each block adds a little to the vectors, and people call this running sum the residual stream.",
    ),
    changes: [
      T('- 꺼낸 판, 표 "한 층이 하는 일"', '- The pulled-out slab and the panel "What one layer does"'),
      T('+ 앞 모서리의 점선과, 그 선을 따라 판을 하나씩 지나며 올라가는 점', '+ A dotted line up the front edge, and a dot that climbs it slab by slab'),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: { big: bigStack({ climb: { kind: 'prompt', seconds: CLIMB.step4 } }) },
      links: {},
      flows: [],
    },
  },
  {
    short: T('층마다', 'By layer'),
    chapter: 'insight',
    title: T('층마다 다루는 것이 달라요', 'Different layers handle different things'),
    body: [
      T(
        `질문의 마지막 토큰 "?" 하나를 따라가 볼게요. 그림에서는 ${BIG.layers}층을 아래, 가운데, 위 세 묶음으로 나누고, 묶음마다 "?" 토큰이 모은 정보를 표에 적었어요.`,
        `Now follow one token, the "?" at the end of the question. The picture splits the ${BIG.layers} layers into three groups (lower, middle and upper), and the panel shows what the "?" token's list handled in each.`,
      ),
      T(
        `<span class="term">아래 층</span>(${range({ id: 'big', i: 0 })}층)에서는 토큰마다 가까운 단어를 묶어요. "11월 28일"의 토큰들이 날짜 하나가 되는 식이에요. <span class="term">가운데 층</span>(${range({ id: 'big', i: 1 })}층)에서는 "?" 토큰이 멀리 떨어진 정보를 연결해요. 받은 날 11월 28일과 오늘 12월 3일, 쇼핑몰 안내의 7일 규칙이 여기서 한데 모여요. <span class="term">위 층</span>(${range({ id: 'big', i: 2 })}층)에서는 답을 준비해요. 받은 지 5일이고 7일 안이라 첫 토큰이 "네" 쪽으로 기울어요.`,
        `In the <span class="term">lower layers</span> (${range({ id: 'big', i: 0 })}), each token groups with the words near it, so the tokens of "November 28" become one date. In the <span class="term">middle layers</span> (${range({ id: 'big', i: 1 })}), the "?" token uses look and mix to join facts that sit far apart: the delivery date of November 28, today's date of December 3 and the 7-day rule from the shop notes. The <span class="term">upper layers</span> (${range({ id: 'big', i: 2 })}) get the answer ready. It's been 5 days, which is within 7, so the first token leans toward "Yes."`,
      ),
      T(
        '실제로는 층마다 하는 일이 서로 많이 겹쳐요. 아래 층일수록 가까운 단어와 단어의 모양을, 위 층일수록 답에 가까운 내용을 다루는 경향이 있어요. 표의 세 줄은 그 경향을 보여 주는 예시예요.',
        'In a real model, the work of the layers overlaps a lot. Lower layers tend to handle nearby words and word shapes, and higher layers tend to handle what is closer to the answer. The three rows of the panel are an example of that tendency.',
      ),
    ],
    forBuilders: T(
      '층마다 무엇을 다루는지는 프로빙(probing)이라는 방법으로 연구해요. 한 층의 활성값에서 품사나 날짜 같은 정보를 읽어 내는 작은 분류기를 학습시키는 방법이에요. 경향은 보이지만 층마다 일이 깔끔하게 나뉘지는 않고, 분류기가 어떤 정보를 읽어 냈다고 해서 모델이 그 정보를 쓴다는 보장도 없어요.',
      "Researchers study what each layer handles with probes: small classifiers trained to read information such as part of speech or dates from one layer's activations. The trends are real, but the layers don't split the work cleanly, and a probe reading something doesn't prove the model uses it.",
    ),
    changes: [
      T('- 앞 모서리의 점선과 올라가는 점', '- The dotted line and the climbing dot'),
      T(
        `+ 괄호 셋: ${G.big.map((g) => g.name.ko).join(' · ')}(가운데를 강조)`,
        `+ Three brackets: ${G.big.map((g) => g.name.en).join(' · ')}, with the middle one highlighted`,
      ),
      T(
        `+ 표 ${GATHER_TITLE.ko}: ${G.big.map((g) => GATHER.big[g.id].word.ko).join(' · ')}`,
        `+ The panel '${GATHER_TITLE.en}': ${G.big.map((g) => GATHER.big[g.id].word.en).join(' · ')}`,
      ),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: { big: bigStack({ groups: stackGroups('big') }), panel: gatherCard('big') },
      links: {},
      flows: [],
    },
  },
  {
    short: T('맨 위', 'The top'),
    chapter: 'insight',
    title: T('맨 위에서 후보마다 확률을 매겨요', "The top layer's lists set the likelihoods"),
    body: [
      T(
        `"?" 토큰의 목록이 맨 위 ${BIG.layers}층까지 지나면, 모델은 이 목록으로 다음 토큰 후보마다 확률을 매겨요. 세 번째 레슨에서 본 그 확률이에요. 큰 모델은 ${qTok({ id: 'big', i: 0, lang: 'ko' })} 토큰에 ${pct(FIRST.big[0].pct)}, ${qTok({ id: 'big', i: 1, lang: 'ko' })} 토큰에 ${pct(FIRST.big[1].pct)}, ${qTok({ id: 'big', i: 2, lang: 'ko' })} 토큰에 ${pct(FIRST.big[2].pct)}를 매겼어요.`,
        `Once the "?" token's list has passed layer ${BIG.layers} at the top, the model uses it to give each candidate for the next token a likelihood, as in the third lesson. The big model gave the ${qTok({ id: 'big', i: 0, lang: 'en' })} token ${pct(FIRST.big[0].pct)}, the ${qTok({ id: 'big', i: 1, lang: 'en' })} token ${pct(FIRST.big[1].pct)} and the ${qTok({ id: 'big', i: 2, lang: 'en' })} token ${pct(FIRST.big[2].pct)}.`,
      ),
      T(
        `그림에서 점이 맨 위에 닿으면 후보 막대가 나타나요. 챗봇이 후보 하나를 뽑아 답 끝에 붙이면, 그 토큰도 ${BIG.layers}층을 모두 지나요. 답을 한 토큰 쓸 때마다 새 토큰 하나가 맨 아래 층부터 다시 올라가요.`,
        `In the picture, the options appear once the dot reaches the top. When the chatbot picks one and adds it to the answer, that token also passes through all ${BIG.layers} layers. Each new token of the answer makes the climb from the bottom again.`,
      ),
    ],
    forBuilders: T(
      '마지막 블록의 출력을 정규화한 뒤 언임베딩 행렬(unembedding, LM head)을 곱해 어휘 크기의 로짓을 내고, 소프트맥스를 거쳐 확률로 바꿔요. 답을 쓸 때는 앞 토큰들의 키와 값을 층마다 KV 캐시에 저장해 두므로, 새 토큰 하나만 모든 층을 지나면 돼요.',
      "The last block's output goes through a final norm and the unembedding matrix (the LM head) to give vocabulary-sized logits, which softmax turns into probabilities. While writing, each layer keeps earlier tokens' keys and values in a KV cache, so only the new token passes through every layer.",
    ),
    changes: [
      T(`- 괄호 셋, 표 ${GATHER_TITLE.ko}`, `- The three brackets and the panel '${GATHER_TITLE.en}'`),
      T('+ 앞 모서리의 점선과 올라가는 점(다시)', '+ The dotted line and the climbing dot, back again'),
      T(
        `+ 후보 막대: ${FIRST.big.map((c) => `${c.label.ko} ${c.pct}`).join(' · ')}(점이 맨 위에 닿은 뒤)`,
        `+ Options: ${FIRST.big.map((c) => `${c.label.en} ${c.pct}`).join(' · ')}, once the dot reaches the top`,
      ),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: { big: bigStack({ climb: { kind: 'prompt', seconds: CLIMB.step6 } }), bars: { ...firstBars('big', AT.bars6), enterDelay: BARS_AFTER_CLIMB } },
      links: {},
      flows: [],
    },
  },
  {
    short: T('층이 적으면', 'Fewer layers'),
    chapter: 'insight',
    title: T('작은 모델은 날짜를 연결하지 못했어요', "The small model didn't join the dates"),
    body: [
      T(
        `작은 모델의 ${SMALL.layers}층도 똑같이 세 묶음으로 나눠 볼게요. 아래 층(${range({ id: 'small', i: 0 })}층)은 큰 모델처럼 단어를 묶어요. 가운데 층(${range({ id: 'small', i: 1 })}층)은 "반품"과 "7일"만 연결했고, 받은 날과 오늘 날짜는 연결하지 못했어요. 그래서 위 층(${range({ id: 'small', i: 2 })}층)은 "반품 기간"을 묻는 말에 흔히 나오는 답 쪽으로 기울었어요.`,
        `Now split the small model's ${SMALL.layers} layers the same way. The lower layers (${range({ id: 'small', i: 0 })}) group words, as in the big model. The middle layers (${range({ id: 'small', i: 1 })}) joined "return" with "7 days" but never joined the delivery date to today's date. So the upper layers (${range({ id: 'small', i: 2 })}) leaned toward the answer that usually follows a question about a "return period."`,
      ),
      T(
        `후보 막대에서도 1등이 틀린 답의 첫 토큰이에요. 작은 모델은 ${qTok({ id: 'small', i: 0, lang: 'ko' })} 토큰에 ${pct(FIRST.small[0].pct)}, ${qTok({ id: 'small', i: 1, lang: 'ko' })} 토큰에 ${pct(FIRST.small[1].pct)}를 매겼고, 그림에서는 틀린 후보를 빨갛게 칠했어요.`,
        `That's why the top option is the first token of a wrong answer. The small model gave the ${qTok({ id: 'small', i: 0, lang: 'en' })} token ${pct(FIRST.small[0].pct)} and the ${qTok({ id: 'small', i: 1, lang: 'en' })} token ${pct(FIRST.small[1].pct)}, and the picture colors the wrong option red.`,
      ),
      T(
        '두 모델의 차이는 층 수만이 아니에요. 큰 모델은 <span class="term">목록 길이</span>(숫자 목록 하나에 든 숫자의 개수)도 길고, 대개 더 많은 글로 배워요. 이 레슨에서는 그중 층 수의 차이를 봐요.',
        "The number of layers isn't the only difference between the two models. The big model also has a longer <span class=\"term\">list length</span> (how many numbers each list holds), and it usually learns from more text. This lesson follows the layers.",
      ),
    ],
    forBuilders: T(
      '작은 모델이 여러 단계를 거치는 추론(multi-hop)에 약한 이유로 깊이(층 수)를 드는 연구가 있어요. 실제 성능 차이는 깊이, 폭(d_model), 학습 데이터, 연산량이 함께 만들고, 이들과 성능의 관계를 다룬 것이 스케일링 법칙(scaling laws)이에요.',
      'Some studies point to depth (the number of layers) as one reason small models struggle with multi-hop reasoning. Real performance gaps come from depth, width (d_model), training data and compute together, and scaling laws describe how those relate to performance.',
    ),
    changes: [
      T('- 큰 모델', '- The big model'),
      T(
        `+ ${stackName('small').ko}, 괄호 셋: ${G.small.map((g) => g.name.ko).join(' · ')}(가운데를 강조)`,
        `+ ${stackName('small').en}, with three brackets: ${G.small.map((g) => g.name.en).join(' · ')}, the middle one highlighted`,
      ),
      T(
        `+ 표 ${GATHER_TITLE.ko}(작은 모델): ${G.small.map((g) => GATHER.small[g.id].word.ko).join(' · ')}`,
        `+ The panel '${GATHER_TITLE.en}' (small model): ${G.small.map((g) => GATHER.small[g.id].word.en).join(' · ')}`,
      ),
      T(
        `~ 후보 막대: ${FIRST.small.map((c) => `${c.label.ko} ${c.pct}`).join(' · ')}(1등이 틀린 답이라 빨강)`,
        `~ Options: ${FIRST.small.map((c) => `${c.label.en} ${c.pct}`).join(' · ')}, the top one red because it starts a wrong answer`,
      ),
      T(`~ 층 수 ${SMALL.layers}`, `~ Layers: ${SMALL.layers}`),
    ],
    metrics: chips({ values: { layers: layersChip('small') } }),
    scene: {
      entities: { small: smallStack({ at: AT.small7, groups: stackGroups('small') }), panel: gatherCard('small', AT.panel7), bars: firstBars('small', AT.bars7) },
      links: {},
      flows: [],
    },
  },
  {
    short: T('맞힌 이유', 'Why it was right'),
    chapter: 'solution',
    title: T('큰 모델은 날짜를 연결했어요', 'The big model joined the dates'),
    body: [
      T(
        '운영자가 처음 넣어 본 질문으로 돌아가요. 이번에는 챗봇이 큰 모델로 답을 쓰는 장면을 봐요.',
        'Back to the question the shop owner tried first. This time, watch the chatbot write the answer with the big model.',
      ),
      T(
        `큰 모델에는 오늘 날짜와 질문 속 받은 날, 쇼핑몰 안내의 7일 규칙을 연결할 가운데 층이 있었고, 받은 지 며칠인지 계산해서 "네" 쪽으로 기울 위 층도 있었어요. 이것이 큰 모델이 맞게 답한 이유 가운데 하나예요.`,
        "The big model had middle layers to join today's date, the delivery date in the question and the 7-day rule in the shop notes, and upper layers to count the 5 days and lean toward \"Yes.\" That's one of the reasons the chatbot answered correctly with the big model.",
      ),
      T(
        `그림에서 띠 전체가 큰 모델의 맨 아래 층으로 들어가고, 답은 맨 위에서 한 토큰씩 나와요. 토큰마다 목록이 ${BIG.layers}층을 모두 지나면 모델이 후보마다 확률을 매기고, 챗봇이 하나씩 뽑아 이어 붙여요.`,
        `In the picture, the whole strip goes into the big model's bottom layer, and the answer comes out of the top one token at a time. For every token, the lists pass through all ${BIG.layers} layers, the model gives each candidate a likelihood, and the chatbot picks one and adds it on.`,
      ),
    ],
    forBuilders: T(
      '여러 사실을 연결하는 계산이 여러 층에 걸쳐 일어난다는 관찰은 회로(circuit) 분석 연구에서 나왔어요. 다만 실제 모델의 날짜 계산이 그림처럼 세 묶음으로 나뉘어 있다는 보장은 없어요.',
      "The view that joining several facts happens across layers comes from circuit analysis research. Still, there's no guarantee a real model splits its date math into three groups like the picture.",
    ),
    changes: [
      T(`- 작은 모델, 괄호 셋, 표 ${GATHER_TITLE.ko}, 후보 막대`, `- The small model, the three brackets, the panel '${GATHER_TITLE.en}' and the options`),
      T('+ 휴대폰', '+ The phone'),
      T('+ 질문 말풍선(넓은 화면에만)', '+ The question bubble (wide screens only)'),
      T('+ 띠(표시 없이)', '+ The strip, without the tags'),
      T(`+ ${stackName('big').ko}, 띠 → 맨 아래: 한꺼번에 읽기`, `+ ${stackName('big').en}, with the strip → bottom: read all at once`),
      T('+ 큰 모델의 맨 위 → 고객: 답을 써요', '+ Top of the big model → customer: the answer is written'),
      T(`~ 층 수 ${BIG.layers}`, `~ Layers: ${BIG.layers}`),
    ],
    metrics: chips({ values: { layers: layersChip('big') } }),
    scene: {
      entities: {
        phone,
        window: windowStrip({ at: AT.window8 }),
        big: bigStack(),
        // 띠에 질문이 있고 왼쪽 아래를 답 말풍선이 쓰므로, 좁은 배치에는 질문 말풍선을 두지 않는다
        ask: { ...ask(), only: 'wide' },
        answerBig: bigAnswer({ live: { flow: 'write', from: 0 }, at: AT.answerBig8 }),
      },
      links: { read: readLink8, write: writeLink },
      flows: [readBurst(10), writeStream],
    },
  },
  {
    short: T('직접 해 보기', 'Try it'),
    chapter: 'insight',
    title: T('층 수를 바꿔 보세요', 'Change the number of layers'),
    body: [
      T(
        `그림 아래의 조절 막대로 층 수를 ${MODEL_IDS.map((id) => `${MODELS[id].layers}층`).join(', ')} 가운데 하나로 바꿀 수 있어요. 차례로 작은 모델, 중간 모델, 큰 모델이에요. 기둥의 높이와 모델 카드, 후보 막대, 칩이 함께 바뀌어요.`,
        `With the slider under the picture, you can set the number of layers to ${SMALL.layers}, ${MEDIUM.layers} or ${BIG.layers}: the small, medium and big models. The column's height, the model card, the options and the chips change together.`,
      ),
      T(
        `층이 많아질수록 날짜 질문의 맞힌 비율은 ${MODEL_IDS.map((id) => pct(MODELS[id].correct)).join(', ')}로 오르고, 쓰는 속도는 초당 ${MODEL_IDS.map((id) => `${MODELS[id].speed}토큰`).join(', ')}으로 내려가요. 작은 모델에서는 후보 막대의 1등이 틀린 답이에요.`,
        `With more layers, the share of date questions answered correctly rises from ${MODEL_IDS.map((id) => pct(MODELS[id].correct)).join(' to ')}, and the writing speed falls from ${MODEL_IDS.map((id) => MODELS[id].speed).join(' to ')} tokens per second. With the small model, the top option starts a wrong answer.`,
      ),
      T(
        `모델 카드의 <span class="term">숫자 개수</span>(모델 안에 든 모든 숫자의 개수)는 층 수보다 훨씬 빨리 늘어요. 층이 많은 모델은 목록 길이도 ${fmt(SMALL.width)}개에서 ${fmt(BIG.width)}개까지 길어지고, 숫자 개수는 층 수에 목록 길이를 두 번 곱한 만큼 커지거든요. 그래서 작은 모델은 ${numbersText('small').ko} 개, 큰 모델은 ${numbersText('big').ko} 개예요.`,
        `On the model card, <span class="term">how many numbers</span> (the count of all the numbers inside the model) grows much faster than the number of layers. Models with more layers also have longer lists, from ${fmt(SMALL.width)} to ${fmt(BIG.width)}, and the count scales with the layers times the list length times the list length again. So the small model holds ${numbersText('small').en} numbers, and the big model ${numbersText('big').en}.`,
      ),
    ],
    forBuilders: T(
      '임베딩을 빼면 파라미터 수는 대략 12 × 층 수 × d_model²이에요(어텐션 4d², 피드포워드 8d²). 토큰 하나를 처리하는 연산은 약 2 × 파라미터 FLOPs예요. 모델 카드의 목록 길이가 d_model이에요.',
      'Leaving out embeddings, the parameter count is roughly 12 × layers × d_model² (4d² for attention, 8d² for the feed-forward part). Processing one token takes about 2 × parameters FLOPs. The list length on the model card is d_model.',
    ),
    changes: [
      T('- 휴대폰, 띠, 말풍선, 한꺼번에 읽기 선, 답을 쓰는 선', '- The phone, the strip, the bubbles, the read line and the answer line'),
      T('+ 직접 해 보기: 층 수', '+ Try it: number of layers'),
      T('+ 모델 카드: 목록 길이 · 숫자 개수 · 토큰당 계산 횟수', '+ Model card: list length · how many numbers · math per token'),
      T('+ 후보 막대', '+ The options'),
      T('~ 칩: 층 수 · 맞힌 비율 · 쓰는 속도', '~ Chips: layers · correct · writing speed'),
    ],
    control: {
      type: 'slider',
      id: 'layers',
      label: T('층 수', 'Number of layers'),
      min: 1,
      max: MODEL_IDS.length,
      step: 1,
      initial: DEFAULT_SLOT,
      format: (v) => {
        const id = modelAt(v)
        return T(`${MODELS[id].layers}층 · ${MODEL_NAME[id].ko}`, `${MODELS[id].layers} layers · ${MODEL_NAME[id].en.toLowerCase()}`)
      },
    },
    view: layersView,
    ...layersView(DEFAULT_SLOT),
  },
  {
    short: T('속도', 'Speed'),
    chapter: 'tradeoff',
    title: T('큰 모델은 느리고 계산이 많아요', 'A big model is slower and does more math'),
    body: [
      T(
        `답을 한 토큰 쓸 때마다 새 토큰은 모든 층을 차례로 지나요. 앞 층이 끝나야 다음 층이 시작되어서, 층이 많은 모델은 토큰 하나를 쓰는 데 더 오래 걸리고 계산도 많아요. 토큰 하나를 쓸 때 큰 모델은 ${computeText('big').ko} 번, 작은 모델은 ${computeText('small').ko} 번 계산해요.`,
        `For every token of the answer, the new token passes through all the layers in order. A layer can't start until the one below it finishes, so a model with more layers takes longer per token and does more math. For one token, the big model does ${computeText('big').en} calculations and the small model ${computeText('small').en}.`,
      ),
      T(
        `그림에서는 점이 맨 위에 닿는 시간으로 이 차이를 보여 주고, 답 말풍선의 이름에 두 속도를 적었어요. 작은 모델은 ${speedProse('small').ko}, 큰 모델은 ${speedProse('big').ko}을 써요. 한 층 안의 계산은 한꺼번에 하므로, 계산이 수백 배 많아도 시간은 그만큼 늘지 않아요. 그림은 눈으로 따라갈 수 있게 실제보다 훨씬 느리게 그렸어요. 첫 레슨에서 본 ${speedProse('big').ko}이 이 쇼핑몰이 쓰던 큰 모델의 속도였어요.`,
        `In the picture, the gap is how long each dot takes to reach the top, and the answer bubbles name both speeds. The small model writes ${speedProse('small').en}, and the big model ${speedProse('big').en}. A layer does its math all at once, so hundreds of times more math doesn't take hundreds of times longer. The picture is much slower than real life so your eyes can follow. The ${speedProse('big').en} in the first lesson was the speed of this shop's big model.`,
      ),
      T(
        `쉬운 질문에는 작은 모델로도 충분해요. "${EASY_ASK.ko}"에는 두 모델 모두 맞게 답했고, 이런 쉬운 질문은 작은 모델이 ${pct(SMALL.easy)}, 큰 모델이 ${pct(BIG.easy)}를 맞혀요. 이 단계의 맞힌 비율 칩에는 쉬운 질문의 값을 적었어요. 일에 맞는 크기의 모델을 쓰면 답이 빨리 와요.`,
        `For easy questions, the small model is enough. Both models answered "${EASY_ASK.en}" correctly, and on easy questions like it, the small model gets ${pct(SMALL.easy)} right and the big model ${pct(BIG.easy)}. In this step, the correct chip shows the easy-question rate. Using a model sized for the job gets answers back faster.`,
      ),
    ],
    forBuilders: T(
      '층은 앞 층의 출력이 있어야 계산할 수 있어서, 층을 여러 GPU에 나누는 파이프라인 병렬(pipeline parallelism)은 처리량은 늘려도 토큰 하나의 지연은 줄이지 못해요. 그래서 큰 모델을 작게 만드는 증류(distillation)나 양자화(quantization)를 쓰거나, 쉬운 요청은 작은 모델로 보내는 라우팅(routing)으로 응답 시간과 비용을 함께 줄여요. 전문가 혼합(MoE)은 토큰마다 피드포워드의 일부만 계산하므로, 파라미터 수에 비해 계산량이 적어요.',
      "A layer needs the previous layer's output, so splitting layers across GPUs (pipeline parallelism) raises throughput but can't cut the latency of one token. Teams shrink big models with distillation or quantization, or route easy requests to a small model, which lowers both response time and cost. Mixture of experts (MoE) computes only part of the feed-forward layers for each token, so it does less math for its parameter count.",
    ),
    changes: [
      T('- 직접 해 보기, 모델 카드, 후보 막대', '- Try it, the model card and the options'),
      T(`+ ${stackName('small').ko}`, `+ ${stackName('small').en}`),
      T(
        `+ 두 기둥을 오르는 점: 작은 모델의 점이 세 배 빨리 맨 위에 닿아요(${SMALL.speed} : ${BIG.speed})`,
        `+ Dots climbing both columns: the small model's dot reaches the top three times as often (${SMALL.speed} : ${BIG.speed})`,
      ),
      T(`+ 쉬운 질문: "${EASY_ASK.ko}"`, `+ An easy question: "${EASY_ASK.en}"`),
      T(`+ 답 둘: "${EASY_ANSWER.ko}"(두 모델 같아요)`, `+ Two answers: "${EASY_ANSWER.en}" (the same from both)`),
      T(`~ 맞힌 비율 ${pct(BIG.easy)}(쉬운 질문), 쓰는 속도 ${speedText('big').ko}`, `~ Correct: ${pct(BIG.easy)} (easy question), writing speed: ${speedText('big').en}`),
    ],
    metrics: chips({ values: { layers: layersChip('big'), correct: correctChip(BIG.easy), speed: speedText('big') } }),
    scene: {
      entities: {
        small: smallStack({ at: AT.small10, climb: { kind: 'token', seconds: climbSeconds('small') } }),
        big: bigStack({ climb: { kind: 'token', seconds: climbSeconds('big') } }),
        easyAsk: easyAsk(),
        answerSmall: easyAnswer({ id: 'small', at: AT.easySmall }),
        answerBig: easyAnswer({ id: 'big', at: AT.easyBig }),
      },
      links: {},
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('층을 쌓으면', 'What stacking layers does'),
    body: [
      T(
        '정리해 볼게요. 모델 안에는 같은 방식으로 계산하는 층이 쌓여 있고, 층마다 목록을 섞고 고쳐요. 토큰의 목록은 맨 아래 층부터 한 층씩 올라가며 바뀌고, 모델은 맨 위의 목록으로 다음 토큰 후보마다 확률을 매겨요.',
        'To sum up, a model is a stack of layers of the same shape, and each layer looks and mixes, then refines each word on its own. The tokens\' lists change as they move up one layer at a time, and the model uses the lists at the top to give each candidate for the next token a likelihood.',
      ),
      T(
        `큰 모델(${BIG.layers}층)에서는 가운데 층이 받은 날과 오늘 날짜, 7일 규칙을 연결했어요. 이것이 큰 모델이 날짜 질문에 맞게 답한 이유 가운데 하나예요. 작은 모델(${SMALL.layers}층)은 날짜 질문을 ${pct(SMALL.correct)}만 맞혔지만 ${speedProse('small').ko}으로 세 배 빨리 써요.`,
        `One reason the big model (${BIG.layers} layers) got the date question right is that its middle layers joined the delivery date, today's date and the 7-day rule. The small model (${SMALL.layers} layers) got only ${pct(SMALL.correct)} of date questions right, but it writes three times as fast, at ${speedProse('small').en}.`,
      ),
      T(
        '그래서 운영자는 날짜를 따지는 질문에는 큰 모델이 알맞고, 영업시간 같은 질문에는 작은 모델로 충분하다는 것을 알게 됐어요.',
        'So the shop owner now knows the big model fits date questions, and the small one is enough for questions like store hours.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `다음 레슨은 "어디서 배웠나"예요. 큰 모델의 층 안에 든 숫자 ${numbersText('big').ko} 개가 어떻게 정해졌는지 봐요.`,
        `The next lesson is "Where it learned." It looks at how the ${numbersText('big').en.replace(/^about /, 'roughly ')} numbers in the big model got their values.`,
      ),
    },
    forBuilders: T(
      '이 레슨의 모델 셋은 예시예요. 실제 모델은 층 수, d_model, 어텐션 헤드(head) 수, 피드포워드 폭을 함께 정하고, 파라미터 수가 같아도 깊고 좁은 모델과 얕고 넓은 모델은 성질이 달라요.',
      'The three models in this lesson are examples. Real models set the number of layers, d_model, the number of attention heads and the feed-forward width together, and at the same parameter count, deep narrow models behave differently from shallow wide ones.',
    ),
    changes: [
      T('- 쉬운 질문과 답 둘, 올라가는 점', '- The easy question, the two answers and the climbing dots'),
      T(
        `+ 요약표: 한 층 · 층 수 ${SMALL.layers} · ${BIG.layers} · 날짜 질문 맞힌 비율 ${pct(SMALL.correct)} · ${pct(BIG.correct)} · 쓰는 속도 ${SMALL.speed} · ${BIG.speed}`,
        `+ Panel: one layer · layers ${SMALL.layers} · ${BIG.layers} · date question correct ${pct(SMALL.correct)} · ${pct(BIG.correct)} · tokens per second ${SMALL.speed} · ${BIG.speed}`,
      ),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: { small: smallStack({ at: AT.small10 }), big: bigStack(), recap },
      links: {},
      flows: [],
    },
  },
]

export const stackingLayers: Lesson = {
  id: 'stacking-layers',
  title: T('층을 쌓으면', 'What stacking layers does'),
  summary: T(
    '작은 모델과 큰 모델의 안을 층이 쌓인 기둥으로 그려 보고, 같은 날짜 질문을 큰 모델만 맞힌 이유와 큰 모델이 느린 이유를 찾아봐요.',
    'Open a small and a big model as stacks of layers, and find out why only the big one got the same date question right and why it is slower.',
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 층 수, 맞힌 비율, 쓰는 속도(390 화면에서 세 칩이 한 줄에 들도록 칩 이름은 짧게 쓴다)
  metrics: [
    { id: 'layers', label: T('층 수', 'Layers'), icon: 'layers' },
    { id: 'correct', label: T('맞힌 비율', 'Correct'), icon: 'pick' },
    { id: 'speed', label: T('쓰는 속도', 'Writing speed'), icon: 'pen' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('층 하나가 목록을 섞고 고치는 두 가지 일을 한다는 것을 알아요', 'Know that each layer looks and mixes, then refines each word on its own'), step: 3 },
    { text: T('목록이 층을 올라가며 바뀌고, 맨 위의 목록으로 다음 토큰의 확률을 매긴다는 것을 알아요', 'Know that the lists change as they move up, and the top lists give the next token its likelihoods'), step: 6 },
    { text: T('층이 모자라면 여러 정보를 연결해야 하는 질문을 틀리기 쉬운 이유를 말할 수 있어요', 'Explain why too few layers makes it easy to miss a question that joins several facts'), step: 7 },
    { text: T('큰 모델은 층이 많고 목록이 길어서 숫자가 훨씬 많다는 것을 알아요', 'Know that a big model has more layers and longer lists, and so far more numbers'), step: 9 },
    { text: T('큰 모델이 느린 이유와, 쉬운 질문에는 작은 모델로 충분하다는 것을 말할 수 있어요', 'Explain why a big model is slower, and why a small model is enough for easy questions'), step: 10 },
  ],
  steps,
}

