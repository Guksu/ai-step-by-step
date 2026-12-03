// 6강 — 앞뒤를 보는 법. 설계는 docs/lessons/06-looking-around.md(이야기·숫자·장면·11단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 고객이 "그건 언제 와요?"라고 물었고, 챗봇은 고객이 말하지 않은 "양말"로 맞게 답했다.
// 숫자는 견본이다. 세기·지도 좌표는 lib/attention.ts의 데이터이고, 섞은 자리·거리·연결 수는 그 파일이 계산한다.
// 본문·칩·낱말 줄의 세기 글자·지도의 거리 글자·9단계 알리는 글·정산표가 같은 계산을 쓰므로 서로 어긋날 수 없다.
import type { BubbleEntity, CardEntity, DeviceEntity, Flow, Lang, Link, MapDot, MapEntity, PanelEntity, Placement, RowEntity, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  bareWord,
  bubble,
  CONTEXT_ROWS,
  contextStrongest,
  distanceText,
  fmt,
  FOCUS_IDS,
  focusIndex,
  LINK_TABLE,
  linkCount,
  lookOf,
  MAP_WORDS,
  metricsOf,
  MIXED_FROM,
  mixedNearest,
  mixedPulls,
  mixedSpot,
  model as shopModel,
  movedDistance,
  pctText,
  readBurst,
  readLink as shopReadLink,
  ROW,
  segment,
  strengthsOf,
  strip,
  strongestOf,
  T,
  WINDOW_NAME,
  type ContextRow,
  type FocusId,
} from '../lib'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(견본, 설계 3절) ──────────────────────────────────

/** 모델이 받는 글의 구간(토큰). 질문은 낱말 줄의 낱말 수와 같다(낱말 하나 = 토큰 하나) */
export const SIZE = { notes: 800, orders: 20, question: ROW.ko.length } as const
export const TOTAL = SIZE.notes + SIZE.orders + SIZE.question

const LANGS: Lang[] = ['ko', 'en']
const both = (f: (lang: Lang) => string): Text => ({ ko: f('ko'), en: f('en') })

/** 보는 낱말 "그건" / "them" */
const THEM: FocusId = 'them'
const themAt = { ko: focusIndex({ id: THEM, lang: 'ko' }), en: focusIndex({ id: THEM, lang: 'en' }) }
const themStrong = { ko: strongestOf({ id: THEM, lang: 'ko' }), en: strongestOf({ id: THEM, lang: 'en' }) }
/** "운동화만" / "but only the sneakers" — "그건"에 더 가까운데 덜 세게 보는 낱말 */
const ONLY_AT = focusIndex({ id: 'only', lang: 'ko' })

/** 줄의 낱말(끝의 쉼표·마침표·물음표는 뺀다) */
/** 따옴표로 묶은 낱말 뒤의 조사: 마지막 한글 글자의 받침에 따라("양말을"을 · "운동화랑"을 · "먹어서"를) */
const hasFinal = (w: string) => {
  const c = w.replace(/[^가-힣]+$/, '').slice(-1).charCodeAt(0) - 0xac00
  return c >= 0 && c <= 11171 && c % 28 !== 0
}
const iga = (w: string) => `${w}${hasFinal(w) ? '이' : '가'}`
/** 영어 문장 첫머리의 낱말은 대문자로 */
const cap = (w: string) => w.replace(/^("?)(\w)/, (_, q: string, c: string) => `${q}${c.toUpperCase()}`)
/** "이에요/예요", "이고/고": 따옴표 낱말의 받침을 따른다(괄호의 세기 글자를 사이에 두어도 조사는 낱말에 붙는다) */
const ieyo = (w: string) => (hasFinal(w) ? '이에요' : '예요')
const igo = (w: string) => (hasFinal(w) ? '이고' : '고')
const ira = (w: string) => (hasFinal(w) ? '이라' : '라')
const ieotgo = (w: string) => (hasFinal(w) ? '이었고' : '였고')
/** "으로/로": 받침이 없거나 ㄹ 받침이면 "로" */
const euro = (w: string) => {
  const c = w.replace(/[^가-힣]+$/, '').slice(-1).charCodeAt(0) - 0xac00
  return hasFinal(w) && c % 28 !== 8 ? '으로' : '로'
}
/** 따옴표 낱말 + 괄호 세기 + 조사: "양말을"(46%)이 — 조사는 낱말의 받침을 따른다(괄호의 수에 붙이지 않는다) */
const qPct = ({ q, pct, j }: { q: string; pct: string; j: (w: string) => string }) => `${q}(${pct})${j(q)}`
const eulJ = (w: string) => (hasFinal(w) ? '을' : '를')
const igaJ = (w: string) => (hasFinal(w) ? '이' : '가')
/** 문장 끝의 따옴표 낱말: 마침표를 따옴표 안에(미국식) */
const endQ = (q: string) => q.replace(/"$/, '."')
/** 수 앞의 관사: eight…로 읽히는 수(8로 시작)와 eleven·eighteen으로 시작하는 수(11·18, 11,000·18,000 …)는 an */
const aOrAn = (n: number) => {
  const d = String(n)
  return d.startsWith('8') || (d.length % 3 === 2 && /^1[18]/.test(d)) ? 'an' : 'a'
}

const word = ({ i, lang }: { i: number; lang: Lang }) => bareWord(ROW[lang][i])
/** 낱말을 따옴표로. 온전한 낱말이라 조사를 붙여도 된다(글쓰기 안내 7.6절) */
const qw = ({ i, lang }: { i: number; lang: Lang }) => `"${word({ i, lang })}"`
/** "그건"이 그 낱말을 보는 세기 */
const themPct = ({ i, lang }: { i: number; lang: Lang }) => pctText(strengthsOf({ id: THEM, lang })[i])

/** 섞은 자리(5단계)에서 가까운 낱말과 거리, 처음 자리에서 옮겨 간 거리 */
const MIXED = Object.fromEntries(
  LANGS.map((lang) => {
    const [first] = mixedNearest({ lang, count: 1 })
    const near = MAP_WORDS.find((w) => w.id === first.id)!
    return [lang, { near, d: distanceText(first.d), moved: distanceText(movedDistance(lang)) }]
  }),
) as Record<Lang, { near: (typeof MAP_WORDS)[number]; d: string; moved: string }>

/** 9단계 만져 보기: 고르는 이름은 칩·알리는 글·본문과 같은 낱말(끝의 문장 부호만 뺀 줄의 낱말) */
const FOCUS_LABEL = Object.fromEntries(FOCUS_IDS.map((id) => [id, both((lang) => bareWord(ROW[lang][focusIndex({ id, lang })]))])) as Record<FocusId, Text>
const DEFAULT_FOCUS: FocusId = THEM

/** 9단계 본문의 세 낱말: 고른 낱말에서 가장 센 연결의 낱말과 세기 */
const nine = ({ id, lang }: { id: FocusId; lang: Lang }) => ({ q: `"${bareWord(strongestOf({ id, lang }).word)}"`, pct: pctText(strongestOf({ id, lang }).pct) })
const label = ({ id, lang }: { id: FocusId; lang: Lang }) => `"${FOCUS_LABEL[id][lang]}"`

/** 7단계 두 줄의 보는 낱말과 가장 센 연결 */
const CTX = {
  a: { focus: both((lang) => bareWord(CONTEXT_ROWS.a.words[lang][CONTEXT_ROWS.a.focus[lang]])), strong: both((lang) => bareWord(contextStrongest({ row: CONTEXT_ROWS.a, lang }).word)), pct: both((lang) => pctText(contextStrongest({ row: CONTEXT_ROWS.a, lang }).pct)) },
  b: { focus: both((lang) => bareWord(CONTEXT_ROWS.b.words[lang][CONTEXT_ROWS.b.focus[lang]])), strong: both((lang) => bareWord(contextStrongest({ row: CONTEXT_ROWS.b, lang }).word)), pct: both((lang) => pctText(contextStrongest({ row: CONTEXT_ROWS.b, lang }).pct)) },
}
const sentence = (row: ContextRow) => both((lang) => row.words[lang].join(' '))

/** 10단계 표의 수 */
const LINKS_HERE = linkCount(SIZE.question)
const [, DOUBLE, FOUR, WHOLE] = LINK_TABLE

// ── 글 ────────────────────────────────────────────────────

export const ASK = T('운동화랑 양말을 주문했는데 운동화만 왔어요. 그건 언제 와요?', 'I ordered sneakers and socks, but only the sneakers came. When do I get them?')
export const ANSWER = T('양말은 내일 도착할 예정이에요.', 'Your socks are arriving tomorrow.')
const MARK_SOCKS = T('양말: 내일 도착', 'Socks: arriving tomorrow')

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'word' | 'strongest' | 'links'

const chips = (values: Partial<Record<ChipId, Text>>): Metrics => metricsOf({ values: { word: values.word, strongest: values.strongest, links: values.links } })
const focusChip = (id: FocusId) => both((lang) => `"${bareWord(ROW[lang][focusIndex({ id, lang })])}"`)
const strongChip = (id: FocusId) => both((lang) => `"${bareWord(strongestOf({ id, lang }).word)}" ${pctText(strongestOf({ id, lang }).pct)}`)
const lookChips = (id: FocusId, { strongest = true }: { strongest?: boolean } = {}) =>
  strongest ? chips({ word: focusChip(id), strongest: strongChip(id) }) : chips({ word: focusChip(id) })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행]. 낱말 줄이 그림의 가장 큰 물건이다.
// 넓은 배치: 왼쪽 위에 범례와 띠, 그 아래 고객(휴대폰), 가운데에 모델, 오른쪽에 낱말 줄(이름은 줄의 왼쪽, 연결은 오른쪽).
//   모델은 줄 이름("When do I get")의 왼쪽 끝과 정리 카드(11단계, 왼쪽 위) 사이에 낀다 — 오른쪽으로 가면 이름에, 위로 가면 카드에 닿는다.
//   지도(5단계)는 줄 이름과 같은 높이에 두면 폭이 모자라(662에서 29px) 왼쪽 아래로 내린다. 질문 말풍선은 넓게(270) 써서 한 줄을 줄이고,
//   그만큼 고객의 이름표가 말풍선 위에 들어간다.
// 좁은 배치: 위에서 아래로 범례 → 띠·모델 → 고객 → 낱말 줄. 말풍선 둘은 왼쪽 아래에 대화 차례대로 쌓고(1단계),
//   8단계는 낱말 줄이 같은 질문이라 질문 말풍선을 빼고 답만 왼쪽 아래에 둔다 — 그래야 줄의 이름표 아래가 비어 356에서 k 0.62가 된다.

const AT: Record<string, Placement> = {
  window: { wide: [-384, 4], tall: [-443, -207] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
  model: { wide: [-12, 44], tall: [-123, -255] },
  row: { wide: [-156, -451], tall: [66, -50] },
  rowA: { wide: [-232, -40], tall: [-447, -414] },
  rowB: { wide: [2, -274], tall: [-17, -133] },
  map: { wide: [-156, 14], tall: [-386, -349] },
  phone: { wide: [-164, 165], tall: [-216, -2] },
  ask: { wide: [0.2, 5.9], tall: [0.12, 6.45] },
  answer: { wide: [7.5, 5.9], tall: [0.12, 9.9] },
  count: { wide: [0.2, 0.2], tall: [0.12, 0.12] },
  recap: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
}
/** 칸 사이(바닥 단위) */
const ROW_STEP = { wide: 52, tall: 38 }
/** 7단계 두 줄은 낱말이 넷이라 칸 사이를 조금 넓힌다 */
const CTX_STEP = { wide: 70, tall: 46 }
/** 5단계 지도의 한 변 */
const MAP_SIZE = { wide: 240, tall: 280 }
/** 띠 길이(넓은 배치 · 좁은 배치) */
const STRIP_WIDTH = { wide: 196, tall: 168 }

// ── 부품(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: AT.phone }
const model: CardEntity = { ...shopModel, at: AT.model }

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

const ask = (): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: ASK, maxWidth: { wide: 270, tall: 160 }, at: AT.ask })
const reply = ({ live }: { live?: BubbleEntity['live'] } = {}): BubbleEntity =>
  bubble({ from: 'ai', name: CHATBOT, text: ANSWER, maxWidth: { wide: 230, tall: 160 }, at: AT.answer, ...(live ? { live } : {}) })

const ROW_NAME = T('낱말 줄', 'Word row')

/** 질문의 낱말 줄. 보는 낱말은 "그건" / "them" */
const wordRow = (opts: Partial<Pick<RowEntity, 'focus' | 'look' | 'strengths' | 'links' | 'all' | 'numbers' | 'ghost'>> = {}): RowEntity => ({
  kind: 'row',
  label: ROW_NAME,
  words: { ko: [...ROW.ko], en: [...ROW.en] },
  step: ROW_STEP,
  at: AT.row,
  ...opts,
})
const rowGhost = wordRow({ ghost: true })
const themFocus = { ...themAt }
const themLook = { focus: themFocus, look: 'strength' as const, strengths: lookOf(THEM).strengths }
/** 8·11단계: "그건" → "양말을" / "them" → "and socks" 연결 하나 */
const themStrongOnly = { ...themLook, links: { ko: [themStrong.ko.index], en: [themStrong.en.index] } }

/** 7단계의 짧은 줄 */
const contextRow = ({ row, name, at }: { row: ContextRow; name: Text; at: Placement }): RowEntity => ({
  kind: 'row',
  label: name,
  words: { ko: [...row.words.ko], en: [...row.words.en] },
  step: CTX_STEP,
  focus: { ...row.focus },
  look: 'strength',
  strengths: { ko: [...row.strengths.ko], en: [...row.strengths.en] },
  at,
})

// ── 낱말 지도(5단계) ──────────────────────────────────────

const MIXED_ID = 'mixed'
const mapDots: MapDot[] = [
  ...MAP_WORDS.map(({ id, label, x, y }) => ({ id, label, x, y })),
  {
    id: MIXED_ID,
    label: T('그건 · 섞은 뒤', 'them · mixed'),
    x: { ko: mixedSpot('ko').x, en: mixedSpot('en').x },
    y: { ko: mixedSpot('ko').y, en: mixedSpot('en').y },
    from: { ...MIXED_FROM },
  },
]

const mixMap: MapEntity = {
  kind: 'map',
  label: T('낱말 지도', 'Word map'),
  dots: mapDots,
  domain: { x: [2.0, 8.2], y: [2.4, 8.6] },
  size: MAP_SIZE,
  at: AT.map,
  focus: MIXED_ID,
  near: ['socks'],
  faint: ['them'],
  // 거리 선은 양말로 가는 당기는 선과 같은 두 점이라 글자("양말 0.9")만 남는다
  lines: [{ from: MIXED_ID, to: 'socks', text: both((lang) => MIXED[lang].d) }],
  // 당기는 선: 두 언어의 섞인 낱말을 한 목록으로(한쪽에만 있으면 다른 쪽 세기는 0 — 긋지 않는다)
  pulls: {
    from: MIXED_ID,
    to: [...new Set(LANGS.flatMap((lang) => mixedPulls(lang).map((p) => p.id)))].map((id) => ({
      id,
      pct: { ko: mixedPulls('ko').find((p) => p.id === id)?.pct ?? 0, en: mixedPulls('en').find((p) => p.id === id)?.pct ?? 0 },
    })),
  },
}

// ── 띠 ────────────────────────────────────────────────────

const seg = {
  notes: (): StripSegment => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SIZE.notes, role: 'system' }),
  orders: ({ mark, accent }: { mark?: Text; accent?: true } = {}): StripSegment =>
    segment({ id: 'orders', label: T('주문 내역', 'Order history'), size: SIZE.orders, role: 'data', ...(mark ? { mark } : {}), ...(accent ? { markAccent: accent } : {}) }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: SIZE.question, role: 'user' }),
}

/** mark: 주문 내역 위의 "양말: 내일 도착" 표시. accent: 그 표시를 낱말 줄의 가장 센 칸과 같은 강조 색으로(8단계 — 둘이 이어진다) */
const windowStrip = ({ mark = false, accent = false }: { mark?: boolean; accent?: boolean } = {}): StripEntity =>
  strip({
    name: WINDOW_NAME,
    segments: [seg.notes(), seg.orders(mark ? { mark: MARK_SOCKS, ...(accent ? { accent: true as const } : {}) } : {}), seg.question()],
    at: AT.window,
    legendAt: AT.legend,
    width: STRIP_WIDTH,
    unit: T('토큰', ' tokens'),
  })

// ── 카드 ──────────────────────────────────────────────────

// 영어 이름은 294 무대의 좁은 카드(안쪽 125px)에 한 줄로 들게 짧게 쓴다(정산표도 같다).
// 카드 이름은 "모델이 받는 글"을 "받는 글" / "Input"으로 줄인다 — 본문은 늘 온전한 이름을 쓴다(글쓰기 안내 7.1절, 설계 8절)
const countCard: PanelEntity = {
  kind: 'panel',
  title: T('낱말 수와 연결 수', 'Words and links'),
  lines: [
    { label: T(`이 질문 · 낱말 ${SIZE.question}개`, `Question · ${SIZE.question} words`), value: T(fmt(LINKS_HERE), fmt(LINKS_HERE)) },
    { label: T(`낱말 ${DOUBLE.words}개`, `${DOUBLE.words} words`), value: T(fmt(DOUBLE.links), fmt(DOUBLE.links)) },
    { label: T(`낱말 ${FOUR.words}개`, `${FOUR.words} words`), value: T(fmt(FOUR.links), fmt(FOUR.links)) },
    { label: T(`받는 글 · ${fmt(WHOLE.words)}토큰`, `Input · ${fmt(WHOLE.words)} tokens`), value: T(fmt(WHOLE.links), fmt(WHOLE.links)), strong: true },
  ],
  width: { wide: 190, tall: 180 },
  stackTight: true,
  at: AT.count,
}

const recap: PanelEntity = {
  kind: 'panel',
  // 영어 레슨 제목은 카드 폭(넓은 배치 212, 294 무대 149)보다 길어 짧게 쓴다
  title: T('앞뒤를 보는 법', 'Reading in context'),
  lines: [
    { label: T('보는 곳', 'Looks at'), value: T('앞의 낱말과 자기', 'Earlier words, itself'), word: true },
    { label: T(`${qw({ i: themAt.ko, lang: 'ko' })}의 가장 센 연결`, 'Strongest link'), value: both((lang) => `${qw({ i: themStrong[lang].index, lang })} ${pctText(themStrong[lang].pct)}`), word: true },
    { label: T('섞은 뒤 가까운 낱말', 'Nearest after mixing'), value: both((lang) => `"${MIXED[lang].near.label[lang]}" ${MIXED[lang].d}`), word: true },
    { label: T(`연결 수(${fmt(TOTAL)}토큰)`, `Links (${fmt(TOTAL)} tokens)`), value: T(fmt(linkCount(TOTAL)), fmt(linkCount(TOTAL))), strong: true },
  ],
  width: { wide: 212, tall: 180 },
  stackTight: true,
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 받는 글 전체를 읽는다(4·5강과 같은 다리 선) */
const readLink: Link = { ...shopReadLink(), fromAnchor: { wide: { roof: 0.3 }, tall: { roof: 0.7 } }, toAnchor: { roof: 0.4 }, over: { wide: 0, tall: 0 } }

/** 모델에서 고객의 휴대폰으로 */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'bottom', at: 0.15 }, tall: { side: 'bottom', at: 0.8 } },
  toAnchor: { side: 'right', at: 0.45 },
}

const writeStream: Flow = { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, delay: 1.2 }

// ── 9단계: 만져 보기 ──────────────────────────────────────

const focusAt = (v: ControlValue): FocusId => ((FOCUS_IDS as readonly string[]).includes(String(v)) ? (v as FocusId) : DEFAULT_FOCUS)

const focusView = (value: ControlValue) => {
  const id = focusAt(value)
  const look = lookOf(id)
  const scene: Scene = {
    entities: { window: windowStrip(), model, row: wordRow({ focus: look.focus, look: 'strength', strengths: look.strengths }) },
    links: { read: readLink },
    flows: [],
  }
  const list = (lang: Lang) =>
    strengthsOf({ id, lang })
      .map((s, i) => `${bareWord(ROW[lang][i])} ${pctText(s)}`)
      .join(' · ')
  // 고른 낱말이 바뀔 때 화면 읽기 프로그램이 연결과 세기를 읽어 준다(LessonPage의 aria-live 문단).
  // 조사는 "에서" — 낱말의 받침에 따라 바뀌지 않는다
  const top = (lang: Lang) => `${bareWord(strongestOf({ id, lang }).word)} ${pctText(strongestOf({ id, lang }).pct)}`
  const announce = both((lang) =>
    lang === 'ko' ? `${focusChip(id).ko}에서 가는 연결: ${list('ko')} · 가장 센 연결: ${top('ko')}` : `Links from ${focusChip(id).en}: ${list('en')} · Strongest link: ${top('en')}`,
  )
  return { scene, metrics: lookChips(id), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const S = (lang: Lang) => ({
  strong: qw({ i: themStrong[lang].index, lang }),
  strongPct: pctText(themStrong[lang].pct),
  only: qw({ i: ONLY_AT, lang }),
  onlyPct: themPct({ i: ONLY_AT, lang }),
  selfPct: themPct({ i: themAt[lang], lang }),
})

const steps: Step[] = [
  {
    short: T('가리키는 말', 'A pointing word'),
    chapter: 'problem',
    title: T('"그건"을 양말로 알아들었어요', 'The chatbot knew "them" meant the socks'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 한 고객이 챗봇에게 <b>"${ASK.ko}"</b>라고 물었고, 챗봇은 <b>"${ANSWER.ko}"</b>라고 답했어요.`,
        `Back to the same online shop. A customer asked the chatbot, <b>"${ASK.en}"</b> The chatbot answered, <b>"${ANSWER.en}"</b>`,
      ),
      T(
        `모델이 받는 글에는 쇼핑몰 안내와 함께 이 고객의 주문 내역이 들어 있어요. 그림의 띠(모델이 받는 글)에서 주문 내역 위의 "${MARK_SOCKS.ko}" 표시가 그 내용이에요. 그런데 고객의 마지막 문장에는 "양말"이라는 말이 없어요. 질문에서 "그건"에 가장 가까이 나온 물건은 "운동화"예요.`,
        `The model input holds the shop notes and this customer's order history. In the strip (the model input), the "${MARK_SOCKS.en}" tag on the order history shows what it says. Yet the customer's last sentence never says "socks," and the item mentioned closest to "them" is "sneakers."`,
      ),
      T(
        '지난 레슨에서 챗봇은 안내에 없는 말을 알아들었어요. 이번에는 고객이 말하지 않은 것을 알아들었어요. 운영자는 챗봇이 "그건"을 어떻게 양말로 알아들었는지 궁금해요. 그림에서 점선으로 그린 칸들은 다음 단계에서 나와요.',
        'In the last lesson the chatbot understood a word the notes never use. This time it understood something the customer never said. The shop owner wonders how the chatbot knew "them" meant the socks. The dotted tiles in the picture come up in the next step.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('이 레슨의 세기와 거리는 모두 설명을 위한 견본이에요. 실제 값은 모델마다 달라요.', 'Every strength and distance in this lesson is an example. Real values vary from model to model.'),
    },
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T(`+ 질문: "${ASK.ko}"`, `+ The question: "${ASK.en}"`),
      T('+ 챗봇의 답: 양말은 내일 도착', "+ The chatbot's answer: the socks arrive tomorrow"),
      T(`+ 띠: 쇼핑몰 안내 ${SIZE.notes} · 주문 내역 ${SIZE.orders} · 질문 ${SIZE.question}`, `+ The strip: shop notes ${SIZE.notes} · order history ${SIZE.orders} · question ${SIZE.question}`),
      T(`+ 주문 내역에 표시: ${MARK_SOCKS.ko}`, `+ Tag on the order history: ${MARK_SOCKS.en}`),
      T('+ 모델, 앞으로 나올 자리(점선): 낱말 줄', '+ The model, and a dotted outline of what comes next: the word row'),
    ],
    metrics: chips({}),
    scene: {
      entities: { phone, window: windowStrip({ mark: true }), model, row: rowGhost, ask: ask(), answer: reply() },
      links: {},
      flows: [],
    },
  },
  {
    short: T('낱말 줄', 'Word row'),
    chapter: 'setup',
    title: T('질문을 낱말로 나눠 봐요', 'Splitting the question into words'),
    body: [
      T(
        `챗봇은 질문을 쇼핑몰 안내와 주문 내역 뒤에 붙여 모델에게 보내요. 모델이 받는 글은 모두 ${fmt(TOTAL)}토큰이고, 질문은 그 끝의 ${SIZE.question}토큰이에요. 토큰(모델이 글을 읽고 쓰는 조각)은 낱말보다 작게 나뉘기도 하지만, 이 레슨은 낱말 하나를 토큰 하나로 그려요.`,
        `The chatbot puts the question after the shop notes and the order history and sends it all to the model. The model input is ${fmt(TOTAL)} tokens, and the last ${SIZE.question} are the question. Tokens (the pieces of text the model reads and writes) are often smaller than words, but this lesson draws each word as one token.`,
      ),
      T(
        `그림에서 질문의 낱말 ${SIZE.question}개가 위에서 아래로 한 칸씩 늘어섰어요. 이 줄을 <span class="term">낱말 줄</span>이라고 부를게요. 보는 낱말은 여섯째 칸의 "그건"이에요.`,
        `In the picture, the question's ${SIZE.question} words line up from top to bottom, one tile each. We'll call this line the <span class="term">word row</span>. The word in focus is "them," on the last tile.`,
      ),
      T(
        '지난 레슨에서 본 것처럼 모델은 토큰마다 숫자 목록을 하나씩 꺼내요. "그건"의 목록은 어느 문장에서나 같아서, 그 목록만으로는 "그건"이 양말을 가리키는지 운동화를 가리키는지 알 수 없어요.',
        `As the last lesson showed, the model looks up one list of numbers for each token. The list for "them" is the same in every sentence, so that list alone can't say whether "them" means the socks or the sneakers.`,
      ),
    ],
    forBuilders: T(
      '실제 토큰 나누기는 모델마다 달라서 낱말 하나가 토큰 여럿이 되기도 해요. 첫 층에 들어가는 숫자 목록(임베딩)은 문맥과 상관없이 토큰마다 하나예요.',
      'Real tokenizers differ from model to model, and one word often becomes several tokens. The embedding that enters the first layer is one per token, whatever the context.',
    ),
    changes: [
      T('- 휴대폰, 말풍선 둘, 주문 내역의 표시', '- The phone, the two bubbles and the tag on the order history'),
      T('+ 띠 → 모델: 한꺼번에 읽기', '+ Strip → model: read all at once'),
      T(`+ 낱말 줄: 질문의 낱말 ${SIZE.question}개`, `+ Word row: the question's ${SIZE.question} words`),
      T(`~ 보는 낱말 ${focusChip(THEM).ko}`, `~ Word in focus: ${focusChip(THEM).en}`),
    ],
    metrics: lookChips(THEM, { strongest: false }),
    scene: {
      entities: { window: windowStrip(), model, row: wordRow({ focus: themFocus }) },
      links: { read: readLink },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('앞의 낱말', 'Earlier words'),
    chapter: 'insight',
    title: T('낱말은 앞의 낱말을 봐요', 'A word looks at the words before it'),
    body: [
      T(
        `모델은 "그건"을 읽을 때 그보다 앞에 있는 낱말과 자기 자신을 함께 <span class="term">봐요</span>. 여기서 본다는 말은 모델이 그 낱말을 계산에 넣는다는 뜻이에요. 그림에서 "그건" 칸부터 앞의 다섯 낱말과 자기 칸까지 같은 굵기의 선을 그었어요. 이 선을 <span class="term">연결</span>이라고 불러요.`,
        `When the model reads "them," it <span class="term">looks at</span> the words before it, and at itself as well. Looking at a word means the model takes it into account. In the picture, lines of equal width run from the "them" tile to the six earlier words and back to itself. Each line is a <span class="term">link</span>.`,
      ),
      T(
        '뒤에 있는 "언제 와요"는 점선으로 흐리게 그렸어요. 모델은 앞의 낱말만 보고, 뒤의 낱말은 보지 않거든요. 모델은 답을 앞에서부터 한 토큰씩 쓰니, 모델이 받는 글을 읽을 때도 같은 규칙을 지켜요. 첫 레슨에서 본 쓰기와 같은 순서예요.',
        '"Them" is the last word of the question, so here nothing comes after it. You\'ll see later words fade in step 9. The model looks only at the words before a word and never at the ones after it. It writes its answer one token at a time from the front, so it keeps the same rule when it reads the model input. That\'s the same order as the writing you saw in the first lesson.',
      ),
    ],
    forBuilders: T(
      '이 계산을 어텐션(attention)이라고 해요. 답을 앞에서부터 쓰는 모델은 인과 마스크(causal mask)로 뒤의 토큰을 가려서, 토큰마다 자기와 앞의 토큰만 봐요.',
      'This computation is called attention. Models that write front to back use a causal mask to hide later tokens, so each token sees only itself and the tokens before it.',
    ),
    changes: [
      // 뒤의 낱말을 흐리는 것은 한국어 줄에만 있다("them"은 영어 질문의 끝 낱말) — 한 줄에 함께 적는다
      T(
        `+ "그건"에서 앞의 다섯 낱말과 자기로: 같은 굵기의 연결 ${themAt.ko + 1}개(뒤의 "언제 와요"는 점선으로 흐리게)`,
        `+ ${themAt.en + 1} links of equal width from "them": to the six earlier words and to itself`,
      ),
    ],
    metrics: lookChips(THEM, { strongest: false }),
    scene: {
      entities: { window: windowStrip(), model, row: wordRow({ focus: themFocus, look: 'even' }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('세기', 'Strength'),
    chapter: 'insight',
    title: T('보는 세기가 달라요', 'Some links are stronger'),
    body: [
      T(
        `"그건"이 앞의 낱말을 보는 정도는 낱말마다 달라요. 연결마다 <span class="term">세기</span>가 있고, 세기를 모두 더하면 100%예요. 그림은 세기만큼 연결을 굵게 그리고, 낱말 이름 뒤에 세기를 적었어요.`,
        `"Them" looks at each earlier word to a different degree. Each link has a <span class="term">strength</span>, and the strengths add up to 100%. The picture draws each link as thick as its strength and writes the strength after the word's name.`,
      ),
      T(
        `실제로 "그건"은 질문 앞에 있는 쇼핑몰 안내와 주문 내역의 토큰 ${fmt(SIZE.notes + SIZE.orders)}개도 모두 봐요. 그림은 질문 안의 연결만 그렸고, 세기는 질문 안에서 나눈 몫이에요.`,
        `In reality, "them" also looks at all ${fmt(SIZE.notes + SIZE.orders)} tokens of the shop notes and order history before the question. The picture draws only the links inside the question, and the strengths are shares within the question.`,
      ),
      T(
        `가장 센 연결은 ${S('ko').strong}(${S('ko').strongPct})${igo(S('ko').strong)}, 그 연결과 칸의 테두리, 세기 글자를 강조 색으로 그렸어요. 다음은 ${S('ko').only}(${S('ko').onlyPct})${ieyo(S('ko').only)}. ${iga(S('ko').only)} ${S('ko').strong}보다 "그건"에 더 가까이 있어도, 모델은 ${S('ko').strong} 칸을 더 세게 봐요. 가까이 있다고 세게 보지는 않아요.`,
        `The strongest link goes to ${S('en').strong} (${S('en').strongPct}). The picture draws that link, the edge of its tile and its number in the accent color. Next comes ${S('en').only} (${S('en').onlyPct}). ${cap(S('en').only)} sits closer to "them" than ${S('en').strong} does, yet the model looks harder at ${endQ(S('en').strong)} Sitting close doesn't make a link strong.`,
      ),
      T(
        '세기는 모델이 계산으로 매겨요. 사람이 낱말마다 무엇을 볼지 정해 두지 않았어요. 계산하는 방법은 모델이 많은 글을 읽으며 다음 토큰을 맞히도록 배우는 동안 맞춰졌어요.',
        'The model works out the strengths itself. Nobody decided in advance which word should look at which. The way it works them out was adjusted while the model learned from a huge amount of text by trying to guess the next token.',
      ),
    ],
    forBuilders: T(
      '토큰마다 쿼리(query)·키(key)·값(value) 세 목록을 만들어요. 쿼리와 앞 토큰들의 키를 내적해 점수를 내고, 소프트맥스(softmax)로 합이 1이 되게 바꾼 값이 그림의 세기예요.',
      'Each token makes three lists: a query, a key and a value. The dot products of its query with the keys of earlier tokens give scores, and softmax turns those into weights that sum to 1. The weights are the strengths in the picture.',
    ),
    changes: [
      T('~ 연결의 굵기: 세기대로, 낱말 이름 뒤에 세기', '~ Link widths follow the strengths, with each strength after its name'),
      T(`+ 가장 센 연결: ${S('ko').strong} ${S('ko').strongPct}(강조 색)`, `+ Strongest link: ${S('en').strong} ${S('en').strongPct}, in the accent color`),
    ],
    metrics: lookChips(THEM),
    scene: {
      entities: { window: windowStrip(), model, row: wordRow(themLook) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('섞기', 'Mixing'),
    chapter: 'insight',
    title: T('본 목록을 섞어 자리를 옮겨요', 'Mixing the lists moves the spot'),
    body: [
      T(
        `모델은 본 낱말들의 숫자 목록을 세기만큼 <span class="term">섞어</span> "그건"의 목록을 새로 만들어요. ${S('ko').strong}의 목록은 ${S('ko').strongPct}만큼, ${S('ko').only}의 목록은 ${S('ko').onlyPct}만큼 들어가요. "그건" 자기 목록도 ${S('ko').selfPct}만큼 함께 들어가요.`,
        `Next, the model <span class="term">mixes</span> the lists of numbers for the words it looked at, each in proportion to its strength, and makes a new list for "them." The list for ${S('en').strong} goes in at ${S('en').strongPct}, and the one for ${S('en').only} at ${S('en').onlyPct}. The list for "them" itself goes in too, at ${S('en').selfPct}.`,
      ),
      T(
        `지난 레슨의 낱말 지도로 보면 새 목록은 지도의 다른 자리예요. 그림에서 "그건"의 점이 처음 자리(흐리게 남긴 점)에서 ${MIXED.ko.moved}만큼 미끄러져 "${MIXED.ko.near.label.ko}" 곁으로 가요. 점에서 섞인 낱말마다 세기만큼 굵은 선이 나가서, 점이 왜 그쪽으로 갔는지 보여요. 이 <span class="term">섞은 자리</span>에서 "${MIXED.ko.near.label.ko}"까지는 ${MIXED.ko.d}만큼 떨어져 있어요. 지도처럼 이 섞기도 줄여 그린 견본이에요.`,
        `On the word map from the last lesson, the new list is a different spot. In the picture, the dot for "them" slides ${MIXED.en.moved} from its first spot (left behind, faded) to sit by "${MIXED.en.near.label.en}." Lines run from the dot to each word it mixed, as thick as that word's strength, so you can see what pulled it there. This <span class="term">mixed spot</span> is ${MIXED.en.d} from "${MIXED.en.near.label.en}." Like the map, this mixing is a simplified example.`,
      ),
    ],
    forBuilders: T(
      '실제로는 값(value) 목록을 세기로 더한 결과가 출력 투영을 거쳐 원래 목록에 더해져요(residual). 그래서 "그건"이 원래 가진 정보도 남아요.',
      'In practice, the strength-weighted sum of the value vectors goes through an output projection and is added back to the original vector (a residual connection), so what the token already carried stays in.',
    ),
    changes: [
      T('- 띠, 모델, 한꺼번에 읽기 선(지도를 놓을 자리)', '- The strip, the model and the read line, to make room for the map'),
      T(`+ 낱말 지도: 낱말 ${MAP_WORDS.length}개`, `+ The word map: ${MAP_WORDS.length} words`),
      T('~ "그건" 점: 처음 자리(흐리게)에서 섞은 자리로', '~ The "them" dot: from its first spot (faded) to the mixed spot'),
      T(`+ 점에서 섞인 낱말로 가는 선 ${mixedPulls('ko').length}개(세기만큼 굵게)`, `+ ${mixedPulls('en').length} lines from the dot to the words it mixed, as thick as their strengths`),
      T(`+ "${MIXED.ko.near.label.ko}" 이름 뒤의 거리 ${MIXED.ko.d}(점이 닿은 뒤)`, `+ Distance after "${MIXED.en.near.label.en}": ${MIXED.en.d}, once the dot arrives`),
    ],
    metrics: lookChips(THEM),
    scene: {
      entities: { row: wordRow(themLook), map: mixMap },
      links: {},
      flows: [],
    },
  },
  {
    short: T('한꺼번에', 'All at once'),
    chapter: 'insight',
    title: T('모든 낱말이 한꺼번에 봐요', 'Every word looks at once'),
    body: [
      T(
        `질문의 다른 낱말도 모두 같은 일을 해요. 낱말마다 앞의 낱말과 자기를 보고, 세기만큼 섞어 목록을 새로 만들어요. 그림에서 가는 연결이 낱말 줄 전체에 걸쳐 있고, "그건"의 연결만 4단계의 굵기로 남겼어요.`,
        `Every other word in the question does the same. Each one looks at the words before it and at itself, then mixes a new list of its own. In the picture, thin links span the whole word row, and only the links from "them" keep their widths from step 4.`,
      ),
      T(
        '모델은 이 일을 모든 낱말에 한꺼번에 해요. 첫 레슨의 "한꺼번에 읽기"도 이 계산을 함께 하는 일이에요.',
        'The model does this for every word at the same time. The "read all at once" from the first lesson includes this computation.',
      ),
    ],
    forBuilders: T(
      '모든 토큰의 쿼리·키·값을 행렬로 묶어 한 번에 계산해요. 그래서 모델이 받는 글을 읽는 단계는 GPU에서 병렬로 돌아요.',
      'The queries, keys and values of all tokens are stacked into matrices and computed in one go, which is why reading the model input runs in parallel on a GPU.',
    ),
    changes: [
      T('- 낱말 지도', '- The word map'),
      T('+ 띠, 모델, 한꺼번에 읽기 선(다시)', '+ The strip, the model and the read line, back again'),
      T(`+ 모든 낱말의 연결: 가늘고 옅게 ${LINKS_HERE}개`, `+ Links from every word: ${LINKS_HERE}, thin and faint`),
      T('~ "그건"의 연결: 4단계 굵기 그대로, 세기 글자 없이', '~ The links from "them": same widths as step 4, without the numbers'),
    ],
    metrics: lookChips(THEM),
    scene: {
      entities: { window: windowStrip(), model, row: wordRow({ ...themLook, all: true, numbers: false }) },
      links: { read: readLink },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('같은 말', 'Same word'),
    chapter: 'insight',
    title: T('같은 "배"도 앞의 말이 달라요', 'The same "case" after different words'),
    body: [
      T(
        `지난 레슨은 끝에서 물음 하나를 남겼어요. "${sentence(CONTEXT_ROWS.a).ko}"의 배와 "${sentence(CONTEXT_ROWS.b).ko}"의 배는 다른 말이지만, 지도의 자리는 하나였어요.`,
        'The last lesson ended with an open question. A case for a cracked phone and a case of water are different things, yet the word "case" had one spot on the map.',
      ),
      T(
        `그림의 두 줄에서 보는 낱말은 둘 다 "${CTX.a.focus.ko}" 칸이에요. 첫째 줄의 "${CTX.a.focus.ko}"는 ${qPct({ q: `"${CTX.a.strong.ko}"`, pct: CTX.a.pct.ko, j: eulJ })} 가장 세게 봐요. 둘째 줄에서 가장 센 연결은 ${qPct({ q: `"${CTX.b.strong.ko}"`, pct: CTX.b.pct.ko, j: euro })} 가요.`,
        `In both rows of the picture, the word in focus is "${CTX.a.focus.en}." In the first row, it looks hardest at "${CTX.a.strong.en}" (${CTX.a.pct.en}). In the second row, the strongest link goes to "${CTX.b.strong.en}" (${CTX.b.pct.en}).`,
      ),
      T(
        '가장 센 연결이 다르니 섞은 목록도 달라져요. 그래서 섞은 뒤에는 같은 "배"도 문장마다 지도의 자리가 달라요. 모델이 두 "배"를 가르는 방법 가운데 하나예요.',
        'With a different strongest link, the mixed list comes out different. After mixing, the same "case" lands on a different spot in each sentence. That\'s one way the model tells the two apart.',
      ),
    ],
    forBuilders: T(
      '층을 지난 토큰의 목록은 문맥이 섞인 값이라 같은 토큰도 문장마다 달라요. 이런 값을 문맥 임베딩(contextual embedding)이라고 불러요.',
      'After passing through the layers, a token\'s vector carries its context, so the same token differs from sentence to sentence. People call these contextual embeddings.',
    ),
    changes: [
      T('- 띠, 낱말 줄', '- The strip and the word row'),
      T(`+ 두 줄: 첫째 "${sentence(CONTEXT_ROWS.a).ko}" · 둘째 "${sentence(CONTEXT_ROWS.b).ko}"`, `+ Two rows: first "${sentence(CONTEXT_ROWS.a).en}" · second "${sentence(CONTEXT_ROWS.b).en}"`),
      T(`+ 가장 센 연결: 첫째 줄 ${CTX.a.strong.ko} ${CTX.a.pct.ko} · 둘째 줄 ${CTX.b.strong.ko} ${CTX.b.pct.ko}`, `+ Strongest links: first row ${CTX.a.strong.en} ${CTX.a.pct.en} · second row ${CTX.b.strong.en} ${CTX.b.pct.en}`),
      T(`~ 보는 낱말 "${CTX.a.focus.ko}"`, `~ Word in focus: "${CTX.a.focus.en}"`),
    ],
    metrics: chips({ word: both((lang) => `"${CTX.a.focus[lang]}"`), strongest: both((lang) => `"${CTX.a.strong[lang]}" ${CTX.a.pct[lang]}`) }),
    scene: {
      entities: {
        rowA: contextRow({ row: CONTEXT_ROWS.a, name: T('첫째 줄', 'First row'), at: AT.rowA }),
        rowB: contextRow({ row: CONTEXT_ROWS.b, name: T('둘째 줄', 'Second row'), at: AT.rowB }),
      },
      links: {},
      flows: [],
    },
  },
  {
    short: T('알아들은 까닭', 'Why it understood'),
    chapter: 'solution',
    title: T('그래서 "그건"을 양말로 읽어요', 'That\'s why "them" meant the socks'),
    body: [
      T(
        `1단계의 대화를 다시 볼게요. 모델은 질문을 읽으며 "그건"의 목록을 앞의 낱말과 섞어요. 가장 센 연결이 ${qPct({ q: S('ko').strong, pct: S('ko').strongPct, j: ira })} "그건"의 섞은 목록은 양말 쪽으로 가요.`,
        `Look again at the chat from step 1. As the model reads the question, it mixes the list for "them" with the earlier words. The strongest link goes to ${S('en').strong} (${S('en').strongPct}), so the mixed list for "them" moves toward the socks.`,
      ),
      T(
        `답을 쓸 때도 같아요. 질문의 낱말처럼 답의 토큰도 모델이 받는 글에서 앞에 있는 토큰을 모두 봐요. 그래서 양말 쪽으로 섞인 "그건"이 주문 내역의 "${MARK_SOCKS.ko}" 표시와 이어져요. 그림은 이 표시와 ${S('ko').strong} 칸을 같은 강조 색으로 그렸어요. 챗봇이 고객이 말하지 않은 것을 알아들은 까닭 가운데 하나예요.`,
        `Writing the answer works the same way. Like the words of the question, each token of the answer looks at every earlier token in the model input. So the "them" that moved toward the socks ties in with the "${MARK_SOCKS.en}" tag on the order history. The picture draws that tag and the ${S('en').strong} tile in the same accent color. It's one of the reasons the chatbot understood something the customer never said.`,
      ),
      T(
        '모델은 이렇게 계산을 이어 가다 끝에서 다음 토큰 후보마다 가능성을 매겨요. 챗봇이 그중 하나씩 뽑아 이어 붙이니, 그림에서 답이 다시 자라요.',
        'The model keeps computing and, at the end, gives each candidate for the next token a likelihood. The chatbot picks one at a time and adds it on, so the answer grows again in the picture.',
      ),
    ],
    forBuilders: T(
      '"그건"이 무엇을 가리키는지 푸는 일(대명사 해소, coreference)은 한 번의 섞기로 끝나지 않고 여러 층과 갈래에 걸쳐 생겨요. 답을 쓸 때는 앞 토큰들의 키·값을 KV 캐시에 두어 다시 계산하지 않아요.',
      'Working out what "them" refers to (coreference) doesn\'t happen in one mix. It builds up across several layers and heads. While writing the answer, the keys and values of earlier tokens sit in a KV cache, so they aren\'t computed again.',
    ),
    changes: [
      T('- 두 줄', '- The two rows'),
      T('+ 휴대폰, 질문·답 말풍선(1단계와 같은 대화, 좁은 화면에서는 답만)', '+ The phone and the question and answer bubbles (the same chat as step 1; narrow screens show the answer only)'),
      T(`+ 띠, 주문 내역에 표시: ${MARK_SOCKS.ko}`, `+ The strip, with the tag on the order history: ${MARK_SOCKS.en}`),
      T(`+ 낱말 줄: "그건" → ${S('ko').strong} ${S('ko').strongPct} 연결 하나`, `+ Word row: one link, "them" → ${S('en').strong} ${S('en').strongPct}`),
      T(`~ 주문 내역의 표시와 ${S('ko').strong} 칸: 같은 강조 색`, `~ The order history tag and the ${S('en').strong} tile: the same accent color`),
      T('+ 모델 → 고객: 답을 다시 써요', '+ Model → customer: the answer is written again'),
    ],
    metrics: lookChips(THEM),
    scene: {
      entities: {
        phone,
        window: windowStrip({ mark: true, accent: true }),
        model,
        row: wordRow(themStrongOnly),
        // 좁은 배치에는 질문 말풍선을 두지 않는다 — 낱말 줄이 같은 질문이고, 왼쪽 아래를 답 말풍선이 쓴다
        ask: { ...ask(), only: 'wide' },
        answer: reply({ live: { flow: 'write', from: 0 } }),
      },
      links: { read: readLink, write: writeLink },
      flows: [readBurst(10), writeStream],
    },
  },
  {
    short: T('만져 보기', 'Try it'),
    chapter: 'insight',
    title: T('낱말을 골라 보세요', 'Pick a word'),
    body: [
      T(
        `그림 아래에서 보는 낱말을 ${FOCUS_IDS.map((id) => label({ id, lang: 'ko' })).join(', ')} 가운데 하나로 바꿀 수 있어요. 고른 낱말에서 앞의 낱말로 연결이 그어지고, 이름 뒤에 세기가 붙어요. 고른 낱말보다 뒤에 있는 낱말은 점선으로 흐려져요.`,
        `Under the picture you can switch the word in focus between "${FOCUS_LABEL.them.en}," "${FOCUS_LABEL.came.en}," "${FOCUS_LABEL.only.en}" and "${FOCUS_LABEL.when.en}." Links run from the chosen word to the words before it, with each strength after the name. Words after the chosen one turn dotted and faint.`,
      ),
      T(
        `${label({ id: 'came', lang: 'ko' })}는 무엇이 왔는지 말한 ${qPct({ ...nine({ id: 'came', lang: 'ko' }), j: eulJ })} 가장 세게 봐요. ${label({ id: 'only', lang: 'ko' })}에서는 같은 물건을 앞에서 말한 ${qPct({ ...nine({ id: 'only', lang: 'ko' }), j: igaJ })} 가장 센 연결이에요. 마지막 ${label({ id: 'when', lang: 'ko' })}의 가장 센 연결은 ${qPct({ ...nine({ id: 'when', lang: 'ko' }), j: euro })} 가요.`,
        `${cap(label({ id: 'came', lang: 'en' }))} looks hardest at ${nine({ id: 'came', lang: 'en' }).q} (${nine({ id: 'came', lang: 'en' }).pct}), the words that say what came. From ${label({ id: 'only', lang: 'en' }).replace(/"$/, ',"')} the strongest link goes to ${nine({ id: 'only', lang: 'en' }).q} (${nine({ id: 'only', lang: 'en' }).pct}), where the same item came up earlier. The last one, ${label({ id: 'when', lang: 'en' }).replace(/"$/, ',"')} links most strongly to ${nine({ id: 'when', lang: 'en' }).q} (${nine({ id: 'when', lang: 'en' }).pct}).`,
      ),
    ],
    changes: [
      T('- 휴대폰, 말풍선 둘, 주문 내역의 표시, 답의 흐름', '- The phone, the two bubbles, the tag on the order history and the answer in motion'),
      T('+ 만져 보기: 보는 낱말', '+ Try it: word in focus'),
      T('~ 연결: 고른 낱말에서 앞의 낱말로', '~ Links: from the chosen word to the words before it'),
    ],
    control: {
      type: 'choice',
      id: 'focus',
      label: T('보는 낱말', 'Word in focus'),
      options: FOCUS_IDS.map((value) => ({ value, label: FOCUS_LABEL[value] })),
      initial: DEFAULT_FOCUS,
    },
    view: focusView,
    ...focusView(DEFAULT_FOCUS),
  },
  {
    short: T('연결 수', 'Number of links'),
    chapter: 'tradeoff',
    title: T('글이 길면 연결이 빨리 늘어요', 'Links pile up fast in long text'),
    body: [
      T(
        `모든 낱말이 앞의 모든 낱말과 자기를 보니, 낱말이 ${SIZE.question}개인 질문에도 <span class="term">연결 수</span>가 ${LINKS_HERE}개예요. 그림의 낱말 줄에 그 연결을 모두 그렸어요.`,
        `Every word looks at every earlier word and at itself, so even a ${SIZE.question}-word question has ${LINKS_HERE} links. The word row in the picture draws them all.`,
      ),
      T(
        `글이 길어지면 연결 수는 낱말 수보다 훨씬 빨리 늘어요. 표처럼 낱말이 ${DOUBLE.words}개면 연결이 ${fmt(DOUBLE.links)}개, ${FOUR.words}개면 ${fmt(FOUR.links)}개예요. 글이 두 배 길어질 때마다 연결은 약 네 배가 돼요. 모델이 받는 글 ${fmt(WHOLE.words)}토큰 전체로 세면 ${fmt(WHOLE.links)}개예요.`,
        `As text grows, the <span class="term">number of links</span> climbs much faster than the number of words. As the table shows, ${DOUBLE.words} words make ${fmt(DOUBLE.links)} links and ${FOUR.words} words make ${fmt(FOUR.links)}. Each time the text doubles, the links roughly quadruple. Counted over the whole ${fmt(WHOLE.words)}-token model input, there are ${fmt(WHOLE.links)}.`,
      ),
      T(
        '첫 레슨에서는 긴 글을 받으면 첫 글자가 늦게 뜬다고 했고, 두 번째 레슨에서는 창에 한계가 있다고 했어요. 이렇게 늘어나는 연결이 두 가지의 까닭 가운데 하나예요. "그건"이 양말을 찾게 해 준 바로 그 일이 긴 글을 다루기 어렵게 만들어요.',
        'The first lesson showed that a long model input delays the first word of the answer, and the second showed that the window has a limit. This growing number of links is one of the reasons for both. The same work that let "them" find the socks is what makes long text hard to handle.',
      ),
    ],
    forBuilders: T(
      '토큰이 n개면 어텐션의 계산과 메모리가 n²에 비례해요(O(n²)). 그래서 긴 입력은 처리 시간과 요금이 함께 늘어요. FlashAttention 같은 구현이나 슬라이딩 윈도 어텐션 같은 방법으로 이 부담을 줄여요.',
      'With n tokens, attention compute and memory grow with n² (O(n²)), so long inputs take longer and cost more. Implementations such as FlashAttention and methods such as sliding-window attention ease the load.',
    ),
    changes: [
      T('- 만져 보기', '- Try it'),
      T(`+ 모든 낱말의 연결 ${LINKS_HERE}개`, `+ All ${LINKS_HERE} links from every word`),
      T(
        `+ 연결 수 표: ${LINK_TABLE.map((r) => `${fmt(r.words)} → ${fmt(r.links)}`).join(' · ')}`,
        `+ Table of links: ${LINK_TABLE.map((r) => `${fmt(r.words)} → ${fmt(r.links)}`).join(' · ')}`,
      ),
      T(`~ 연결 수 ${LINKS_HERE}`, `~ Links: ${LINKS_HERE}`),
    ],
    metrics: chips({ word: focusChip(THEM), strongest: strongChip(THEM), links: T(fmt(LINKS_HERE), fmt(LINKS_HERE)) }),
    scene: {
      entities: { row: wordRow({ focus: themFocus, all: true }), count: countCard },
      links: {},
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('앞뒤를 보는 법', 'How it reads the words around a word'),
    body: [
      T(
        `정리해 볼게요. 모델은 "그건"을 읽을 때 앞의 낱말과 자기만 봤고, 낱말마다 세기가 달랐어요. 가장 센 연결은 ${qPct({ q: S('ko').strong, pct: S('ko').strongPct, j: ieotgo })}, 모델이 본 낱말의 목록을 세기만큼 섞자 "그건"의 자리는 "${MIXED.ko.near.label.ko}" 곁(${MIXED.ko.d})으로 옮겨 갔어요.`,
        `To sum up, when the model read "them," it looked only at the earlier words and at itself, each with its own strength. The strongest link went to ${S('en').strong} (${S('en').strongPct}), and mixing the lists by strength moved "them" next to "${MIXED.en.near.label.en}" (${MIXED.en.d}).`,
      ),
      T(
        `이렇게 "그건"이 양말 쪽으로 섞인 것이, 고객이 "양말"이라고 말하지 않았는데도 챗봇이 주문 내역의 양말 도착일로 답할 수 있었던 까닭 가운데 하나예요. 다만 모든 낱말이 앞의 모든 낱말을 보니, 모델이 받는 글이 ${fmt(TOTAL)}토큰이면 연결이 ${fmt(linkCount(TOTAL))}개가 돼요.`,
        `That shift toward the socks is one reason the chatbot could answer with the socks' delivery date from the order history, even though the customer never said "socks." Then again, every word looks at every earlier word, so ${aOrAn(TOTAL)} ${fmt(TOTAL)}-token model input has ${fmt(linkCount(TOTAL))} links.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨은 "층을 쌓으면"이에요. 모델은 보고 섞는 일을 층마다 되풀이하고, 큰 모델일수록 층이 많아요. 섞은 목록이 층을 지나며 어떻게 달라지는지 봐요.',
        'The next lesson is "What stacking layers does." The model repeats this looking and mixing layer after layer, and bigger models have more layers. The lesson shows how the mixed lists change from layer to layer.',
      ),
    },
    forBuilders: T(
      '실제 모델은 한 층에서도 여러 갈래(multi-head)로 따로 보고 결과를 합쳐요. 그림의 세기는 그중 한 갈래를 고른 견본이에요. 그리고 순서를 알려 주는 위치 정보(position encoding)가 없으면 모델은 낱말의 순서를 몰라요.',
      'A real model looks in several ways at once within one layer (multi-head attention) and combines the results. The strengths in the picture are an example of one head. And without position information (positional encoding), the model wouldn\'t know the order of the words.',
    ),
    changes: [
      T('- 띠, 연결 수 표, 모든 낱말의 연결', '- The strip, the table of links and the links from every word'),
      T(
        `+ 정산표: 보는 곳 앞의 낱말과 자기 · "그건"의 가장 센 연결 ${S('ko').strong} ${S('ko').strongPct} · 섞은 뒤 가까운 낱말 "${MIXED.ko.near.label.ko}" ${MIXED.ko.d} · 연결 수(${fmt(TOTAL)}토큰) ${fmt(linkCount(TOTAL))}`,
        `+ Panel: looks at earlier words and itself · strongest link, ${S('en').strong} ${S('en').strongPct} · nearest after mixing, "${MIXED.en.near.label.en}" ${MIXED.en.d} · links (${fmt(TOTAL)} tokens), ${fmt(linkCount(TOTAL))}`,
      ),
      T(`~ 낱말 줄: "그건" → ${S('ko').strong} 연결 하나`, `~ Word row: one link, "them" → ${S('en').strong}`),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({}),
    scene: {
      entities: { row: wordRow(themStrongOnly), recap },
      links: {},
      flows: [],
    },
  },
]

export const lookingAround: Lesson = {
  id: 'looking-around',
  title: T('앞뒤를 보는 법', 'How it reads the words around a word'),
  summary: T(
    '모델이 낱말마다 앞의 낱말을 보는 세기를 낱말 줄의 연결로 보고, 챗봇이 "그건"을 양말로 알아들은 까닭을 찾아봐요.',
    'See how strongly each word looks at the words before it, drawn as links on a word row, and find out how the chatbot knew "them" meant the socks.',
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 보는 낱말 · 가장 센 연결 · 연결 수(칩 이름은 짧게 — 390 화면에서 세 칩이 한 줄에 들게)
  metrics: [
    { id: 'word', label: T('보는 낱말', 'Word'), icon: 'focus' },
    { id: 'strongest', label: T('가장 센 연결', 'Strongest link'), icon: 'link' },
    { id: 'links', label: T('연결 수', 'Links'), icon: 'links' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('낱말 하나의 숫자 목록만으로는 "그건"이 무엇을 가리키는지 알 수 없다는 것을 알아요', 'Know that one word\'s list of numbers can\'t tell what "them" points to'), step: 2 },
    { text: T('모델이 낱말마다 앞의 낱말을 서로 다른 세기로 본다는 것을 알아요', 'Know that each word looks at the words before it, with a different strength for each'), step: 4 },
    { text: T('본 낱말의 목록을 세기만큼 섞으면 자리가 옮겨 간다는 것을 알아요', "Know that mixing the lists by strength moves a word's spot"), step: 5 },
    { text: T('같은 낱말도 앞의 말에 따라 섞이는 목록이 달라지는 까닭을 말할 수 있어요', 'Explain why the same word mixes differently after different words'), step: 7 },
    { text: T('글이 길어지면 연결 수가 빨리 느는 까닭을 말할 수 있어요', 'Explain why the number of links grows fast as text gets longer'), step: 10 },
  ],
  steps,
}
