// 11강: 예시로 가르치기. 설계는 docs/lessons/11-teaching-by-example.md(이야기·숫자·장면·10단계)를, 글은 docs/writing.md를 따른다.
// 10강의 운영자가 겨울 새 상품 열 개의 소개 카드를 모델에게 쓰게 한다. 형식을 말로 적어 보냈더니 가게 형식을 지킨 카드는
// 넷뿐이었다. 예시를 붙이고(하나 → 서로 다른 셋), 까다로운 경우를 예시로 보여 주고, 마지막에 말과 예시가 어긋나는 경우를 본다.
// 숫자는 예시다. 구간별 토큰 수·판의 결과·말풍선의 카드는 lib/examples.ts에서 나온다. 판의 세 수와 맞은 카드 칩은 판의 칸에서 센다.
import type { BarsEntity, BoardEntity, BoardResult, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import {
  askBurst,
  bubble,
  CARD_BUBBLES,
  CARD_RESULTS,
  cardCounts,
  cardRequest,
  EXAMPLE_COUNTS,
  EXAMPLE_FIRST_WORDS,
  EXAMPLE_SETS,
  EXAMPLE_TOKENS,
  FORMAT_IN_WORDS,
  model as shopModel,
  NEW_PRODUCTS,
  NO_EXAMPLE_FIRST_WORDS,
  readBurst,
  readLink as shopReadLink,
  stateForCount,
  strip,
  T,
  TRICKY_SET,
  TWO_LINE_FORMAT,
  type CardResult,
  type CardState,
  type ExampleCount,
  type ExampleId,
} from '../lib'
import { nextLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

/** 상품마다 보내는 프롬프트의 길이: 예시 0 → 60, 1 → 110, 3 → 210, 5 → 310 */
export const LENGTH = { none: cardRequest(0), one: cardRequest(1), three: cardRequest(3), five: cardRequest(5) }

/** 판의 세 수(칸에서 센다) */
export const countsOf = (state: CardState) => cardCounts(CARD_RESULTS[state])
const C = {
  none: countsOf('none'),
  one: countsOf('one'),
  two: countsOf('two'),
  three: countsOf('three'),
  five: countsOf('five'),
  tricky: countsOf('tricky'),
  twoLine: countsOf('twoLine'),
}
const N = NEW_PRODUCTS.length

const NEXT = nextLessonMeta('teaching-by-example')!

// ── 글 ────────────────────────────────────────────────────

const OWNER = T('운영자', 'Shop owner')
const MODEL = T('모델', 'Model')

/** 띠 구간의 이름(범례가 같은 이름을 쓴다). 범례가 "예시 50×3"으로 묶도록 예시는 몇 개든 이름이 "예시"다 */
export const SEG_LABEL = {
  format: T('말로 쓴 형식', 'Format in words'),
  // 9단계: 말로 쓴 형식만 두 줄로 고쳤다. 띠 앞쪽에 표시를 달면 좁은 배치에서 그림이 무대 밖으로 밀려나서, 달라진 점을 범례 이름으로 알린다
  formatTwoLines: T('두 줄로 고친 형식', 'Two-line format'),
  example: T('예시', 'Example'),
  info: T('상품 정보', 'Product info'),
}

/** 띠 구간 위의 표시. 덧신 예시 하나에만 붙고, 8단계와 9단계는 같은 자리에서 글자만 바뀐다 */
export const MARK = {
  tricky: T('까다로운 경우', 'Tricky case'),
  threeLines: T('세 줄 그대로', 'Still three lines'),
}

/** 판의 세 결과. 맞음은 4강의 근거(원 + 체크), 내용이 틀림은 4강의 지어냄(빨간 세모), 형식이 다름은 새 모양(네모 + 물결) */
export const RESULT_NAME: Record<CardResult, Text> = {
  right: T('맞음', 'Right'),
  format: T('형식이 다름', 'Wrong format'),
  content: T('내용이 틀림', 'Wrong content'),
}
const BOARD_RESULT: Record<CardResult, BoardResult> = { right: 'grounded', format: 'off', content: 'made-up' }

const tokensOf = (n: number) => T(`${n}토큰`, `${n} tokens`)
const countOf = (n: number) => T(`${n}개`, `${n}`)
/** 본문의 "9 / 10"이 두 줄로 갈라지지 않도록 줄바꿈 없는 공백으로 묶는다 */
const OF = ' / '
const name = (i: number) => NEW_PRODUCTS[i].name

// ── 지표 ──────────────────────────────────────────────────
// 예시·맞은 카드·프롬프트(설계 4절). 좋아짐/나빠짐은 맞은 카드에만 붙인다. 예시 수와 프롬프트 길이는 늘었다고 좋거나 나쁜 것이 아니라서 붙이지 않는다

type Tone = 'good' | 'bad'
const chips = (o?: { examples: number; state: CardState; tone?: Tone }): Metrics => ({
  examples: o ? { value: countOf(o.examples) } : null,
  right: o ? { value: `${countsOf(o.state).right} / ${N}`, ...(o.tone ? { tone: o.tone } : {}) } : null,
  request: o ? { value: tokensOf(cardRequest(o.examples)) } : null,
})

// ── 자리 ──────────────────────────────────────────────────
// 10강과 같은 무대다. 띠는 위에서 오른쪽 아래로, 모델은 가운데 앞, 휴대폰은 왼쪽 앞에 둔다. 판·후보 막대·요약표는 오른쪽 열(범례 아래),
// 모델이 쓴 카드(말풍선)는 휴대폰 아래 왼쪽이다. 좁은 배치에서는 카드가 모두 아래 줄에 쌓인다(말풍선 위, 판 아래)

const AT: Record<string, Placement> = {
  window: { wide: [-150, 50], tall: [-240, -40] },
  legend: { wide: [8.4, 0.15], tall: [0.12, 0.12] },
  model: { wide: [275, 225], tall: [196, 114] },
  phone: { wide: [-190, 240], tall: [10, 190] },
  answer: { wide: [0.2, 4.2], tall: [0.12, 9.9] },
  board: { wide: [7.6, 1.6], tall: [0.12, 9.9] },
  bars: { wide: [7.6, 1.6], tall: [0.12, 9.9] },
  panel: { wide: [7.6, 1.6], tall: [0.12, 9.9] },
}

// ── 요소(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: OWNER, at: AT.phone }
const model = { ...shopModel, at: AT.model }

/** 판의 칸 번호로 부르는 카드 이름 */
export const cardNo = (i: number) => T(`${i + 1}번 카드`, `Card ${i + 1}`)

/**
 * 모델이 쓴 카드. 이름 줄은 "모델 · {n}번 카드"이고 번호는 판의 칸 번호와 같다. 틀린 카드는 뒤에 결과 이름을 붙이고 빨간 테두리를
 * 두른다(흰 면). 상품 이름은 카드 첫 줄에 이미 있어서 뺐다. 넣으면 좁은 배치에서 영어 이름 줄이 두 줄이 되어 그림이 맞지 않는다
 */
type CardId = keyof typeof CARD_BUBBLES
const card = ({ id, result, flow }: { id: CardId; result: CardResult; flow?: string }): BubbleEntity => {
  const c = CARD_BUBBLES[id]
  const no = cardNo(c.product)
  const bad = result !== 'right'
  return {
    ...bubble({
      from: 'ai',
      name: bad
        ? T(`${MODEL.ko} · ${no.ko} · ${RESULT_NAME[result].ko}`, `${MODEL.en} · ${no.en} · ${RESULT_NAME[result].en}`)
        : T(`${MODEL.ko} · ${no.ko}`, `${MODEL.en} · ${no.en}`),
      text: c.text,
      // 카드 세 줄이 다 보여야 한다. 1단계의 문장으로 풀어 쓴 카드는 줄이 길어서 넓은 배치에서는 다섯 줄까지 두고, 좁은 배치에서는 아래 줄에 판과 함께 쌓이므로 세 줄로 둔다
      maxLines: id === 'formatOff' ? { wide: 5, tall: 3 } : 3,
      maxWidth: { wide: 270, tall: 330 },
      at: AT.answer,
      ...(flow ? { live: { flow, from: 0 } } : {}),
    }),
    ...(bad ? { tone: 'bad' as const } : {}),
    ...(c.mark ? { marks: [{ text: c.mark, tone: 'bad' as const }] } : {}),
  }
}

/** 새 상품 열 개의 판(4강의 테스트 질문 판과 같은 모양) */
// 제목은 모든 단계에서 같다. 9단계의 "두 줄 형식"을 제목에 붙이면 좁은 배치에서 세 수가 제목 줄에 들지 않아 판이 한 줄 높아지고,
// 그림이 무대에 맞지 않는다. 무엇을 맞음으로 셌는지는 본문과 범례의 "두 줄로 고친 형식"에서 알린다.
// 영어 제목은 "new" 없이 짧게 쓴다. 294 무대에서 "10 new products"는 세 수와 한 줄에 들지 않아 판이 말풍선보다 높아지고,
// 높은 카드가 위로 가는 쌓기 규칙 때문에 판이 말풍선 위로 올라갔다(설계는 말풍선 위, 판 아래). 새 상품이라는 것은 본문에 쓴다
export const BOARD_TITLE = T(`새 상품 ${N}개`, `${N} products`)
const board = (state: CardState): BoardEntity => ({
  kind: 'board',
  title: BOARD_TITLE,
  cells: NEW_PRODUCTS.map((p, i) => ({ label: p.name, result: BOARD_RESULT[CARD_RESULTS[state][i]] })),
  results: ['grounded', 'off', 'made-up'],
  names: { grounded: RESULT_NAME.right, off: RESULT_NAME.format, 'made-up': RESULT_NAME.content },
  // 좁은 배치에서는 말풍선과 함께 아래 줄에 쌓이므로 열 칸을 한 줄에 둔다(세 수는 아이콘 + 수)
  slim: true,
  at: AT.board,
})

// ── 띠 ────────────────────────────────────────────────────
// 10강의 띠와 같은 모양이다(이름표 없이 운영자 부분만 크게). 순서는 말로 쓴 형식(파랑) → 예시들(민트) → 상품 정보(파랑, 옅은 면)다.
// 예시는 가게가 이미 올린 카드라 운영자가 지금 쓴 글과 색을 다르게 한다. 이웃한 예시는 면을 번갈아 옅게 하고, 범례는 "예시 50×3" 한 줄로 묶는다.
// 말로 쓴 형식 구간의 바닥 길이는 모든 단계와 값에서 같고, 엔진이 이 길이에 맞춰 띠 길이를 정한다. 토큰마다 1.2라서 30토큰 구간이 36이 되고,
// 작은 구간의 최소 길이(36)와 같아 모든 구간이 토큰 수에 비례한다. 예시 수를 바꾸면 예시 구간이 불투명도로 나타나고 상품 정보는 자리만 옮긴다

export const PER_TOKEN = 1.2
export const FORMAT_LENGTH = { wide: EXAMPLE_TOKENS.format * PER_TOKEN, tall: EXAMPLE_TOKENS.format * PER_TOKEN }

/**
 * 덧신 예시의 표시. 넓은 배치에서는 두 줄 위로 띄워 왼쪽으로 뻗는다. 오른쪽으로 뻗으면 오른쪽 열의 판에 닿고, 한 줄만 띄우면 앞 예시들의
 * 지붕과 읽기 선에 걸린다. 좁은 배치에서는 왼쪽 위에 범례 카드가 있어서 제자리에서 오른쪽으로 뻗는다
 */
const MARK_AT: Pick<StripSegment, 'markSide' | 'markRow'> = { markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 2, tall: 0 } }

const formatSeg = (twoLines: boolean): StripSegment => ({ id: 'format', label: twoLines ? SEG_LABEL.formatTwoLines : SEG_LABEL.format, size: EXAMPLE_TOKENS.format, role: 'user' })
const exampleSeg = ({ id, i, mark }: { id: ExampleId; i: number; mark?: Text }): StripSegment => ({
  id: `ex-${id}`,
  label: SEG_LABEL.example,
  size: EXAMPLE_TOKENS.example,
  role: 'data',
  ...(i % 2 ? { tone: 'light' as const } : {}),
  ...(mark ? { mark, ...MARK_AT } : {}),
  alternate: true,
  fadeIn: true,
})
const infoSeg = (): StripSegment => ({ id: 'info', label: SEG_LABEL.info, size: EXAMPLE_TOKENS.info, role: 'user', tone: 'light' })

/** 프롬프트: 형식 + 예시들 + 상품 정보. linerMark는 덧신 예시의 표시, twoLines는 9단계의 두 줄로 고친 형식 */
const requestStrip = ({ examples, linerMark, twoLines = false }: { examples: readonly ExampleId[]; linerMark?: Text; twoLines?: boolean }): StripEntity => ({
  ...strip({
    name: T('운영자 부분', "The owner's part"),
    segments: [formatSeg(twoLines), ...examples.map((id, i) => exampleSeg({ id, i, mark: id === 'liner' ? linerMark : undefined })), infoSeg()],
    at: AT.window,
    legendAt: AT.legend,
    unit: T('토큰', ' tokens'),
  }),
  tagged: true,
  anchor: { id: 'format', length: FORMAT_LENGTH },
})

// ── 카드 ──────────────────────────────────────────────────

/** 4단계: 예시 하나를 붙였을 때 1번 상품 답의 첫 단어 후보 */
const firstWords: BarsEntity = {
  kind: 'bars',
  role: 'model',
  title: T('답의 첫 단어 후보', 'First word of the answer'),
  items: EXAMPLE_FIRST_WORDS.map((w) => ({
    label: w.label,
    p: w.pct.ko / 100,
    pByLang: { ko: w.pct.ko / 100, en: w.pct.en / 100 },
    text: T(`${w.pct.ko}%`, `${w.pct.en}%`),
  })),
  picked: 0,
  at: AT.bars,
}

/** 10단계 요약표: 이름은 짧게, 값은 단어라 본문 글꼴 */
const recap: PanelEntity = {
  kind: 'panel',
  title: T('예시로 가르치기', 'Teaching by example'),
  lines: [
    { label: T('예시', 'Examples'), value: T('원하는 모양을 보여 줌', 'Show the shape'), word: true },
    { label: T('원리', 'Why it works'), value: T('같은 모양으로 이어 씀', 'Same shape continues'), word: true },
    { label: T('고를 때', 'Choosing'), value: T('서로 다르게, 까다로운 경우도', 'Varied, tricky case too'), word: true },
    { label: T('조심할 것', 'Watch for'), value: T('내용 따라 하기 · 말과 어긋남', 'Copying · mixed signals'), word: true },
    { label: T('프롬프트', 'Request'), value: T('예시만큼 길어짐', 'Grows per example'), word: true },
  ],
  width: { wide: 300, tall: 330 },
  stackTight: true,
  at: AT.panel,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 운영자의 휴대폰에서 띠의 첫 구간으로(프롬프트가 모델이 받는 글에 들어간다) */
const sendLink: Link = {
  from: 'phone',
  to: 'window',
  fromAnchor: 'top',
  toAnchor: { segment: 'format' },
  bend: { wide: 150, tall: 50 },
  label: T('프롬프트', 'request'),
  // 넓은 배치에서 가장 좁은 무대(600)에는 "프롬프트"가 들어갈 자리가 없어서 짧은 이름을 쓴다
  shortLabel: T('보내기', 'request'),
  // 좁은 배치에서는 선만 그린다(10강과 같다)
  labelOnly: 'wide',
}

/** 모델이 받는 글 전체를 읽는다(10강의 선) */
const readLink: Link = { ...shopReadLink(), shortLabel: T('읽기', 'read'), labelSnug: true, fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.5 } }, toAnchor: { wide: { roof: 0.4 }, tall: { roof: 0.5 } }, over: { wide: 28, tall: 0 } }
/** 예시가 없는 짧은 띠(1·2단계, 7단계 "0개"). 좁은 배치에서 가운데서 나가면 형식 구간으로 오는 보내기 선과 엇갈려서 상품 정보 쪽에서 나간다 */
const readLinkShort: Link = { ...readLink, fromAnchor: { wide: { roof: 0.5 }, tall: { roof: 0.75 } } }

/** 모델에서 운영자의 휴대폰으로(10강과 같다) */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'bottom', at: 0.15 } },
  toAnchor: { wide: 'right', tall: { side: 'right', at: 0.45 } },
}

/** 보내기 → 읽기 → 쓰기. 묶음의 수는 프롬프트 길이를 따라 늘지만, 화면에서 오래 걸리지 않게 상한을 둔다 */
const sendFlows = ({ send, read }: { send: number; read: number }): Flow[] => [
  { ...askBurst(send), id: 'send', route: ['send'] },
  { ...readBurst(read), after: 'send' },
  { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, after: 'read' },
]

const allLinks = { send: sendLink, read: readLink, write: writeLink }
const shortLinks = { ...allLinks, read: readLinkShort }

// ── 7단계: 예시 수 ─────────────────────────────────────────

const countAt = (v: ControlValue): ExampleCount => {
  const n = Number(v)
  return (EXAMPLE_COUNTS as readonly number[]).includes(n) ? (n as ExampleCount) : DEFAULT_COUNT
}
const DEFAULT_COUNT: ExampleCount = 3

/** 예시 수마다 1번 카드: 0이면 형식이 다른 카드, 1이면 예시의 사이즈를 옮겨 쓴 카드, 2·3·5면 맞은 카드 */
const firstCard = (n: ExampleCount, flow?: string): BubbleEntity =>
  n === 0 ? card({ id: 'formatOff', result: 'format', flow }) : n === 1 ? card({ id: 'copied', result: 'content', flow }) : card({ id: 'right', result: 'right', flow })

export const countView = (value: ControlValue) => {
  const n = countAt(value)
  const state = stateForCount(n)
  // 값을 바꾸면 읽기와 쓰기가 처음부터 다시 흐르고 카드도 처음부터 쓰도록 흐름 id에 고른 값을 넣는다
  const read = `read-${n}`
  const write = `write-${n}`
  const scene: Scene = {
    entities: { phone, window: requestStrip({ examples: EXAMPLE_SETS[n] }), model, answer: firstCard(n, write), board: board(state) },
    links: { read: n === 0 ? readLinkShort : readLink, write: writeLink },
    flows: [
      { ...readBurst(8 + n), id: read },
      { id: write, route: ['write'], kind: 'token', mode: 'stream', rate: 2, after: read },
    ],
  }
  const c = countsOf(state)
  const announce = T(
    `예시 ${n}개. 맞은 카드 ${c.right} / ${N}, 형식이 다른 카드 ${c.format}, 내용이 틀린 카드 ${c.content}. 프롬프트 ${cardRequest(n)}토큰.`,
    `${n === 1 ? '1 example' : `${n} examples`}. Cards right ${c.right} / ${N}, wrong format ${c.format}, wrong content ${c.content}. Request ${cardRequest(n)} tokens.`,
  )
  return { scene, metrics: chips({ examples: n, state }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const ONE = EXAMPLE_SETS[1]
const THREE = EXAMPLE_SETS[3]
const W_NONE = NO_EXAMPLE_FIRST_WORDS
const W_ONE = EXAMPLE_FIRST_WORDS
/** 형식이 맞은 카드(맞음 + 내용이 틀림) */
const shapeRight = (state: CardState) => N - countsOf(state).format

const steps: Step[] = [
  {
    short: T('열 개가 다 달라요', 'Ten different shapes'),
    chapter: 'problem',
    title: T('형식을 적어도 카드 모양이 제각각이에요', 'Even with the format spelled out, the cards come back in different shapes'),
    body: [
      T(
        `지난 레슨에 나온 쇼핑몰이에요. 운영자는 겨울을 앞두고 새 상품 열 개를 올리면서, 상품마다 소개 글을 모델에게 쓰게 했어요. 이 소개 글을 <span class="term">카드</span>라고 부를게요. 가게의 카드는 늘 세 줄이에요. 첫 줄은 이름, 둘째 줄은 특징, 셋째 줄은 발볼과 사이즈예요.`,
        `Back to the same online shop. With winter coming, the shop owner was listing ten new products and had the model write a short intro for each one. This lesson calls these intros <span class="term">cards</span>. The shop's cards always have three lines: the name, one line on what stands out, then fit and sizing.`,
      ),
      T(
        `운영자는 지난 레슨에서 배운 대로 형식을 말로 적고, 상품마다 상품 정보를 붙여 보냈어요. <b>"${FORMAT_IN_WORDS.ko}"</b> 형식이 ${EXAMPLE_TOKENS.format}토큰, 상품 정보가 ${EXAMPLE_TOKENS.info}토큰이라 상품 하나에 ${LENGTH.none}토큰짜리 프롬프트예요. 그림의 띠에는 지난 레슨처럼 모델이 받는 글 가운데 운영자 부분만 크게 그렸어요.`,
        `As the last lesson taught, the owner spelled out the format in words and sent it with each product's info: <b>"${FORMAT_IN_WORDS.en}"</b> The format is ${EXAMPLE_TOKENS.format} tokens and the product info another ${EXAMPLE_TOKENS.info}, so each product gets a ${LENGTH.none}-token request. As in the last lesson, the strip in the picture shows only the owner's part of the model input, drawn large.`,
      ),
      T(
        `돌아온 카드 열 개 가운데 가게 형식 그대로인 것은 ${C.none.right}개뿐이었어요. 그림의 판에 열 개의 결과가 나와 있어요. 체크 표시는 형식을 지킨 카드, 물결 표시는 형식이 다른 카드예요. 말풍선은 1번 ${name(0).ko}의 카드예요. 둘째 줄 앞에 "특징:" 머리말이 붙었고, 둘째 줄과 셋째 줄을 문장으로 풀어 썼어요. 글머리 기호를 붙인 목록으로 온 카드도 있었어요. 운영자는 형식이 다른 ${C.none.format}개를 손으로 고쳐야 했어요. 숫자는 모두 설명을 위한 예시예요.`,
        `Of the ten cards that came back, only ${C.none.right} were in the shop's format. The board in the picture shows all ten: a check mark is a card in the shop's format, and a wavy line is a card in some other format. The bubble is card 1, for the ${name(0).en.toLowerCase()}. It put a "Features:" heading in front of the second line and wrote the last two lines out as full sentences. Another card came back as a bulleted list. The owner fixed the ${C.none.format} off-format cards by hand. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 운영자의 휴대폰 · 모델', "+ The shop owner's phone · model"),
      T(
        `+ 띠(운영자 부분): 말로 쓴 형식 ${EXAMPLE_TOKENS.format}토큰 · 상품 정보 ${EXAMPLE_TOKENS.info}토큰, 모두 ${LENGTH.none}토큰`,
        `+ The strip (the owner's part): format in words, ${EXAMPLE_TOKENS.format} tokens · product info, ${EXAMPLE_TOKENS.info} tokens · ${LENGTH.none} in all`,
      ),
      T(`+ 말풍선: 1번 ${name(0).ko}의 카드(빨간 테두리, 형식이 다름)`, `+ Bubble: card 1, ${name(0).en} (red outline, wrong format)`),
      T(
        `+ 판: 새 상품 ${N}개(맞음 ${C.none.right} · 형식이 다름 ${C.none.format} · 내용이 틀림 ${C.none.content})`,
        `+ Board: ${N} products (right ${C.none.right} · wrong format ${C.none.format} · wrong content ${C.none.content})`,
      ),
      T('+ 휴대폰 → 띠: 프롬프트, 띠 → 모델: 읽기, 모델 → 휴대폰: 답 토큰', '+ Phone → strip: request, strip → model: read, model → phone: answer tokens'),
    ],
    metrics: chips({ examples: 0, state: 'none' }),
    scene: {
      entities: { phone, window: requestStrip({ examples: [] }), model, answer: card({ id: 'formatOff', result: 'format', flow: 'write' }), board: board('none') },
      links: shortLinks,
      flows: sendFlows({ send: 4, read: 6 }),
    },
  },
  {
    short: T('정하지 않은 부분', 'Gaps in the words'),
    chapter: 'setup',
    title: T('말로 쓴 형식은 여러 가지로 해석될 수 있어요', 'A format in words can be read many ways'),
    body: [
      T(
        '형식에 적은 "특징 한 줄" 부분은 운영자에게 분명한 말이었어요. 하지만 이 말에는 정하지 않은 부분이 많아요. 머리말을 붙일지, 문장으로 쓸지, 명사로 끝낼지 적지 않았고, 발볼과 사이즈를 어떤 순서와 표현으로 쓸지도 적지 않았어요.',
        'To the owner, "one line on what stands out" was perfectly clear. But the words leave a lot undecided: whether to add a heading, whether to write a full sentence or a short phrase, and what order and wording to use for fit and sizing.',
      ),
      T(
        `지난 레슨에서 모델이 빠진 정보를 짐작으로 채운 것처럼, 프롬프트에서 정하지 않은 부분도 학습한 글에서 흔히 본 대로 채우기 쉬워요. 그런데 흔히 쓰는 상품 소개 형식은 하나가 아니에요. 머리말을 붙인 글도, 글머리 기호를 붙인 목록도 흔해요. 게다가 상품마다 프롬프트를 따로 보냈기 때문에, 모델이 고른 형식도 상품마다 달라졌어요. 말풍선의 5번 ${name(4).ko} 카드는 글머리 기호를 붙인 목록으로 왔어요.`,
        `As with the gaps in the last lesson, the model tends to fill whatever the request leaves open with what it saw most often in the text it learned from. Product cards come in more than one common shape, though. Cards with headings are common, and so are bulleted lists. And since each product went out in its own request, the gaps got filled differently from product to product. The bubble shows card 5, for the ${name(4).en.toLowerCase()}, which came back as a bulleted list.`,
      ),
      T(
        `그렇다고 형식을 말로 적는 것이 쓸모없지는 않아요. 이름, 특징, 발볼과 사이즈를 쓰라는 내용은 잘 전해져서, 내용이 틀린 카드는 하나도 없어요. 말로 다 정하지 못한 것은 카드의 모양이에요.`,
        `That doesn't make the words useless. They got across what to write: none of the cards has wrong content. What the words couldn't pin down was the shape of the card.`,
      ),
    ],
    forBuilders: T(
      '프로그램이 읽을 형식(JSON 등)은 말이나 예시보다 구조화된 출력 기능이나 스키마로 강제하는 편이 확실해요. 사람이 읽는 글의 모양은 예시로 보여 주는 편이 잘 전해져요.',
      'For formats a program will parse, such as JSON, structured output features or a schema enforce the shape more reliably than words or examples. For text people read, examples carry the shape well.',
    ),
    changes: [
      T('- 휴대폰, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '- The phone, and the phone → strip and model → phone lines'),
      T(`~ 말풍선: 5번 ${name(4).ko}의 카드(글머리 기호를 붙인 목록, 형식이 다름)`, `~ Bubble: card 5, ${name(4).en} (a bulleted list, wrong format)`),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a read bundle'),
    ],
    metrics: chips({ examples: 0, state: 'none' }),
    scene: {
      entities: { window: requestStrip({ examples: [] }), model, answer: card({ id: 'bullets', result: 'format' }), board: board('none') },
      links: { read: readLinkShort },
      flows: [readBurst(6)],
    },
  },
  {
    short: T('예시 하나', 'One example'),
    chapter: 'technique',
    title: T('예시를 하나 붙여요', 'Add one example'),
    body: [
      T(
        '말로 정하기 어려운 모양은 직접 보여 주면 돼요. 운영자는 가게가 이미 올린 카드 하나를 프롬프트에 붙였어요. 첼시 부츠의 상품 정보와 그 정보로 쓴 카드, 이렇게 한 쌍이에요. 이런 한 쌍을 <span class="term">예시</span>라고 해요.',
        "When a shape is hard to pin down in words, you can show it. The owner attached a card the shop had already posted: the info for a pair of Chelsea boots, together with the card written from it. This lesson calls a pair like that an <span class=\"term\">example</span>.",
      ),
      T(
        `예시는 ${EXAMPLE_TOKENS.example}토큰이고, 형식과 상품 정보 사이에 들어가요. 그래서 프롬프트는 ${LENGTH.one}토큰이 됐어요. 그림의 띠에서 민트색 구간이 예시예요. 가게가 이미 써 둔 글이라, 운영자가 지금 쓴 파란색 구간과 색을 다르게 했어요.`,
        `The example is ${EXAMPLE_TOKENS.example} tokens. It goes between the format and the product info, bringing the request to ${LENGTH.one} tokens. In the strip, the example is the mint section. Since it's text the shop already wrote, it gets a different color from the blue of the owner's own writing.`,
      ),
      T(
        `이번에는 형식이 맞는 카드가 열 개 가운데 ${shapeRight('one')}개예요. 하지만 그 가운데 ${C.one.content}개는 내용이 틀렸어요. 판에서 빨간 세모가 붙은 칸이에요. 말풍선의 1번 카드도 모양은 맞지만 셋째 줄의 사이즈가 틀렸어요. 빨간 밑줄을 그은 "${CARD_BUBBLES.copied.mark!.ko}" 부분이에요. 형식과 내용이 모두 맞은 카드는 ${C.none.right}개에서 ${C.one.right}개로 늘었어요. 내용이 왜 틀렸는지는 5단계에서 봐요.`,
        `This time ${shapeRight('one')} of the 10 cards have the right format. But ${C.one.content} of those got the content wrong: the cells with a red triangle on the board. Card 1 in the bubble has the right shape too, yet the sizing on its third line is wrong, the "${CARD_BUBBLES.copied.mark!.en}" underlined in red. So cards right went from ${C.none.right} to ${C.one.right}. Step 5 looks at why the content went wrong.`,
      ),
    ],
    forBuilders: T(
      '이 기법을 퓨샷(few-shot) 프롬프팅이라고 하고, 예시 없이 시키는 것을 제로샷(zero-shot)이라고 해요. 예시는 입력 → 출력 쌍으로 만들고, 예시의 입력은 실제로 넣을 입력과 같은 형식으로 써요.',
      "This technique is called few-shot prompting, and prompting with no examples is zero-shot. Write examples as input → output pairs, with inputs shaped like the real ones you'll send.",
    ),
    changes: [
      T('+ 휴대폰, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '+ The phone, and the phone → strip and model → phone lines'),
      T(
        `+ 띠: 형식과 상품 정보 사이에 예시 하나(첼시 부츠, ${EXAMPLE_TOKENS.example}토큰, 민트, 모두 ${LENGTH.one}토큰)`,
        `+ The strip: one example between the format and the product info (Chelsea boots, ${EXAMPLE_TOKENS.example} tokens, mint; ${LENGTH.one} in all)`,
      ),
      T(`+ 범례: 예시 ${EXAMPLE_TOKENS.example}`, `+ Legend: Example ${EXAMPLE_TOKENS.example}`),
      T('~ 말풍선: 1번 카드, 모양은 맞고 사이즈에 빨간 밑줄(내용이 틀림)', '~ Bubble: card 1, right shape, with the sizing underlined in red (wrong content)'),
      T(
        `~ 판: 맞음 ${C.one.right} · 형식이 다름 ${C.one.format} · 내용이 틀림 ${C.one.content}`,
        `~ Board: right ${C.one.right} · wrong format ${C.one.format} · wrong content ${C.one.content}`,
      ),
      T(
        `~ 지표 칩: 예시 1개 · 맞은 카드 ${C.one.right} / ${N}(좋아짐) · 프롬프트 ${LENGTH.one}토큰`,
        `~ Metric chips: examples 1 · cards right ${C.one.right} / ${N} (better) · request ${LENGTH.one} tokens`,
      ),
    ],
    metrics: chips({ examples: 1, state: 'one', tone: 'good' }),
    scene: {
      entities: {
        phone,
        window: requestStrip({ examples: ONE }),
        model,
        answer: card({ id: 'copied', result: 'content', flow: 'write' }),
        board: board('one'),
      },
      links: allLinks,
      flows: sendFlows({ send: 5, read: 8 }),
    },
  },
  {
    short: T('이어 쓰기', 'Continuing'),
    chapter: 'insight',
    title: T('모델은 예시와 같은 모양으로 이어 써요', "The model continues in the example's shape"),
    body: [
      T(
        '예시 하나로 카드 모양이 맞기 시작한 이유는 모델이 답을 쓰는 방식에 있어요. 첫 레슨과 아홉 번째 레슨에서 본 대로 모델은 받은 글을 이어 써요. 이제 모델이 받는 글에는 상품 정보 다음에 세 줄 카드가 한 번 나오고, 그 뒤에 새 상품 정보가 와요. 그러면 그다음에도 같은 모양의 카드가 나올 확률이 높아요.',
        'The example works because of how the model writes. As the first and ninth lessons showed, the model continues the text it receives. Now the model input shows product info followed by a three-line card once, and then new product info comes after it. The most likely continuation after that is a card in the same shape.',
      ),
      T(
        `그림의 막대는 1번 상품의 답에서 첫 단어가 될 후보들이에요. 예시를 붙이니 상품 이름의 첫 단어인 "${W_ONE[0].label.ko}"일 확률이 ${W_ONE[0].pct.ko}%예요. 예시가 없을 때는 "${W_NONE[0].label.ko}"일 확률이 ${W_NONE[0].pct.ko}%로 가장 높았고, "${W_NONE[1].label.ko}"일 확률은 ${W_NONE[1].pct.ko}%였어요. 세 번째 레슨에서 본 대로 모델은 후보마다 확률을 매겨요. 예시가 들어가자 가게 카드처럼 상품 이름으로 시작할 확률이 크게 올랐어요.`,
        `The bars in the picture are the candidates for the first word of the answer after product 1's info. With the example attached, "${W_ONE[0].label.en}," the first word of the product name, is at ${W_ONE[0].pct.en}%. Without an example, "${W_NONE[0].label.en}" led at ${W_NONE[0].pct.en}% and "${W_NONE[1].label.en}" had ${W_NONE[1].pct.en}%. As the third lesson showed, the model gives each candidate a likelihood, and the example pushed those likelihoods toward the card's shape.`,
      ),
      T(
        '예시는 모델 안의 숫자를 바꾸지 않아요. 여덟 번째 레슨에서 본 학습은 오차를 줄이며 모델 안의 숫자를 고쳤지만, 예시는 이번 프롬프트 안에서만 효과가 있어요. 그래서 운영자는 다음 상품의 프롬프트에도 예시를 다시 넣어야 해요. 이 레슨 제목의 "가르치기"라는 말은 모델을 다시 학습시키지 않고 프롬프트 안에서 보여 준다는 뜻이에요.',
        "The example doesn't change the numbers inside the model. In the eighth lesson, learning adjusted those numbers to bring the error down, but an example only works inside the request it's in. So the owner has to include it again in the request for the next product. That's what \"teaching\" means in this lesson's title: you show the model within the request, and nothing inside the model changes.",
      ),
    ],
    forBuilders: T(
      '인컨텍스트 학습(in-context learning)은 파인튜닝과 달리 가중치를 바꾸지 않아요. 고정된 예시를 상품마다 바뀌는 글보다 앞에 두면 프롬프트 캐싱으로 반복 비용을 줄일 수 있어요.',
      'In-context learning leaves the weights unchanged, unlike fine-tuning. Keep fixed examples ahead of anything that changes per request, and prompt caching can cut the cost of sending them every time.',
    ),
    changes: [
      T('- 휴대폰, 말풍선, 판, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '- The phone, the bubble, the board, and the phone → strip and model → phone lines'),
      T(
        `+ 후보 막대: 1번 상품 정보 뒤 답의 첫 단어(${W_ONE.map((w) => `${w.label.ko} ${w.pct.ko}%`).join(' · ')})`,
        `+ Bars: the first word of the answer after product 1's info (${W_ONE.map((w) => `${w.label.en} ${w.pct.en}%`).join(' · ')})`,
      ),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a read bundle'),
    ],
    metrics: chips({ examples: 1, state: 'one' }),
    scene: {
      entities: { window: requestStrip({ examples: ONE }), model, bars: firstWords },
      links: { read: readLink },
      flows: [readBurst(8)],
    },
  },
  {
    short: T('내용까지', 'Content too'),
    chapter: 'insight',
    title: T('예시가 하나면 내용까지 따라 해요', 'With one example, it copies the content too'),
    body: [
      T(
        `3단계의 판으로 돌아가 볼게요. 빨간 세모가 붙은 1번 ${name(0).ko}와 6번 ${name(5).ko}는 정사이즈로 나오는 상품이에요. 그런데 두 카드에는 "${CARD_BUBBLES.copied.mark!.ko}"라는 말이 들어갔어요. 예시로 넣은 첼시 부츠 카드에 있던 말이에요.`,
        `Back to the board from step 3. Card 1, the ${name(0).en.toLowerCase()}, and card 6, the ${name(5).en.toLowerCase()}, both have red triangles. Both products are true to size, yet their cards say "${CARD_BUBBLES.copied.mark!.en}." That phrase came from the Chelsea boots card in the example.`,
      ),
      T(
        `예시가 하나뿐이면 어느 부분이 따라 쓸 모양이고 어느 부분이 그 상품만의 내용인지 모델이 구별하기 어려워요. 이름, 특징, 사이즈를 세 줄로 쓴 것도, "${CARD_BUBBLES.copied.mark!.ko}"라는 말도 예시에 똑같이 한 번씩 나왔어요. 그래서 모델은 모양과 함께 내용까지 옮겨 쓰기 쉬워요.`,
        `With only one example, the model has nothing to tell it which parts are the shape and which are that product's own details. Writing the name, feature and sizing on three lines, and the phrase "${CARD_BUBBLES.copied.mark!.en}," each show up exactly once in the example. So the model tends to carry over the content along with the shape.`,
      ),
      T(
        `10번 ${name(9).ko} 카드도 내용이 틀렸어요. 양말의 상품 정보에는 발볼이 없지만, 모델은 카드에 발볼을 지어 넣었어요. 이 카드는 8단계에서 다시 봐요.`,
        `Card 10, the ${name(9).en.toLowerCase()}, has wrong content too. The socks' info has no width, but the card made one up anyway. Step 8 comes back to this cell.`,
      ),
    ],
    forBuilders: T(
      '모델은 예시의 단어, 길이, 내용까지 그대로 따라 하는 경향이 있어요. 예시가 하나일 때 특히 강해요.',
      "Models tend to copy an example's surface details: wording, length, content. The effect is strongest when there's only one example.",
    ),
    changes: [
      T('- 후보 막대, 띠 → 모델 읽기 묶음', '- The bars, and the read bundle from strip to model'),
      T('+ 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 모델 → 휴대폰 선(3단계 그림, 흐름 없음)', '+ The phone, bubble and board, and the phone → strip and model → phone lines (the step 3 picture, nothing moving)'),
    ],
    metrics: chips({ examples: 1, state: 'one' }),
    scene: {
      entities: { phone, window: requestStrip({ examples: ONE }), model, answer: card({ id: 'copied', result: 'content' }), board: board('one') },
      links: allLinks,
      flows: [],
    },
  },
  {
    short: T('서로 다른 셋', 'Three, all different'),
    chapter: 'solution',
    title: T('서로 다른 예시 셋을 넣으면 모양이 맞아요', 'Three different examples get the shape right'),
    body: [
      T(
        `운영자는 첼시 부츠에 방수 운동화와 실내 슬리퍼를 더해 예시를 셋으로 늘렸어요. 세 예시는 일부러 서로 다르게 골랐어요. 발볼은 차례로 좁음, 넓음, 보통이고, 사이즈는 반 치수 크게, 정사이즈, 한 치수 작게예요. 띠에는 민트색 예시 구간이 셋이고, 프롬프트는 ${LENGTH.three}토큰이 됐어요.`,
        `The owner went up to three examples, adding waterproof sneakers and house slippers to the Chelsea boots, and picked the three to differ on purpose. Their widths are narrow, wide and regular, and their sizing is half size up, true to size and one size down. The strip now has three mint example sections, and the request is ${LENGTH.three} tokens.`,
      ),
      T(
        `예시가 여럿이면 예시마다 바뀌는 부분과 늘 같은 부분이 드러나요. 셋째 줄의 사이즈 조언은 예시마다 다르니 그 상품만의 내용이고, 세 줄로 쓰는 것은 늘 같으니 따라 쓸 모양이에요. 그래서 모델이 둘을 구별하기 쉬워져요. 옮겨 쓴 "${CARD_BUBBLES.copied.mark!.ko}"라는 말이 사라졌고, 말풍선의 1번 카드도 셋째 줄이 맞았어요.`,
        `With several examples, you can see which spots change from one example to the next and which stay the same. The sizing advice on the third line differs every time, so it tends to read as that product's details, while the three-line shape never changes, so it reads as the pattern to follow. The copied "${CARD_BUBBLES.copied.mark!.en}" is gone, and card 1 in the bubble gets its third line right.`,
      ),
      T(
        `맞은 카드가 ${C.three.right}${OF}${N}까지 늘었어요. 남은 하나는 10번 ${name(9).ko}이에요. 세 예시가 모두 발볼이 있는 신발이라, 양말에도 "${NEW_PRODUCTS[0].fit.ko}"라고 지어 넣었어요. 이 카드는 8단계에서 고쳐요. 프롬프트는 ${LENGTH.none}토큰에서 ${LENGTH.three}토큰으로 길어졌어요.`,
        `Cards right are up to ${C.three.right}${OF}${N}. The one left is card 10, the ${name(9).en.toLowerCase()}. All three examples are shoes with a width, so the model gave the socks "${NEW_PRODUCTS[0].fit.en}" too. Step 8 fixes this cell. The request grew from ${LENGTH.none} tokens to ${LENGTH.three}.`,
      ),
    ],
    forBuilders: T(
      '예시는 서로 다르면서 실제 입력의 분포와 비슷하게 골라요. <example> 같은 태그로 감싸서 지시나 입력과 구분해요. 보통 3~5개로 시작하고, 몇 개를 쓸지는 평가 결과를 보고 정해요.',
      'Make examples varied, and match the spread of real inputs. Wrap them in tags such as <example> to keep them apart from the instructions and the input. Three to five is a common starting point, but settle the number with evals.',
    ),
    changes: [
      T(
        `~ 띠: 예시가 셋(첼시 부츠 · 방수 운동화 · 실내 슬리퍼, 모두 ${LENGTH.three}토큰)`,
        `~ The strip: three examples (Chelsea boots · waterproof sneakers · house slippers, ${LENGTH.three} in all)`,
      ),
      T(`~ 범례: 예시 ${EXAMPLE_TOKENS.example}×3`, `~ Legend: Example ${EXAMPLE_TOKENS.example}×3`),
      T('~ 말풍선: 1번 카드(맞음)', '~ Bubble: card 1 (right)'),
      T(
        `~ 판: 맞음 ${C.three.right} · 형식이 다름 ${C.three.format} · 내용이 틀림 ${C.three.content}`,
        `~ Board: right ${C.three.right} · wrong format ${C.three.format} · wrong content ${C.three.content}`,
      ),
      T(
        `~ 지표 칩: 예시 3개 · 맞은 카드 ${C.three.right} / ${N}(좋아짐) · 프롬프트 ${LENGTH.three}토큰`,
        `~ Metric chips: examples 3 · cards right ${C.three.right} / ${N} (better) · request ${LENGTH.three} tokens`,
      ),
    ],
    metrics: chips({ examples: 3, state: 'three', tone: 'good' }),
    scene: {
      entities: { phone, window: requestStrip({ examples: THREE }), model, answer: card({ id: 'right', result: 'right', flow: 'write' }), board: board('three') },
      links: allLinks,
      flows: sendFlows({ send: 6, read: 10 }),
    },
  },
  {
    short: T('예시 수', 'How many'),
    chapter: 'insight',
    title: T('예시를 늘리면 좋아지다가 멈춰요', 'More examples help, up to a point'),
    body: [
      T(
        `그림 아래 직접 해 보기에서 예시 수를 ${EXAMPLE_COUNTS.join(', ')}개 가운데 고를 수 있어요. 띠의 예시 구간과 판, 말풍선, 칩이 함께 바뀌어요.`,
        `In Try it, under the picture, you can pick ${EXAMPLE_COUNTS.slice(0, -1).join(', ')} or ${EXAMPLE_COUNTS.at(-1)} examples. The example sections in the strip, the board, the bubble and the chips change together.`,
      ),
      T(
        `예시가 없을 때 ${C.none.right}개였던 맞은 카드는 예시가 1개면 ${C.one.right}개, 2개면 ${C.two.right}개, 3개면 ${C.three.right}개로 늘어요. 하지만 5개를 넣어도 ${C.five.right}개에 머물러요. 프롬프트는 예시마다 ${EXAMPLE_TOKENS.example}토큰씩 늘어 ${LENGTH.none}토큰에서 ${LENGTH.five}토큰까지 계속 길어져요.`,
        `With no examples, ${C.none.right} cards are right. One example brings that to ${C.one.right}, two to ${C.two.right} and three to ${C.three.right}, and five examples still stop at ${C.five.right}. Meanwhile the request keeps growing by ${EXAMPLE_TOKENS.example} tokens per example, from ${LENGTH.none} tokens up to ${LENGTH.five}.`,
      ),
      T(
        `예시 3개와 5개의 판이 같은 이유는 새로 더한 두 예시도 신발이기 때문이에요. 다섯 예시가 모두 발볼이 있는 신발이라 10번 ${name(9).ko}은 여전히 틀려요. 여기에는 다른 종류의 예시가 필요해요(8단계). 게다가 프롬프트가 길어진 만큼 모델이 상품마다 읽을 글도 늘어요. 첫 레슨에서 본 대로 모델이 받는 글이 길면 답의 첫 글자가 늦게 떠요.`,
        `Three and five examples give the same board because the two added examples are shoes too. With all five being shoes with a width, card 10, the ${name(9).en.toLowerCase()}, still comes out wrong. What would help here is a different kind of example (step 8). And a longer request for every product means more for the model to read each time. As the first lesson showed, a longer model input delays the first word of the answer.`,
      ),
    ],
    forBuilders: T(
      '예시 수는 평가 세트로 측정해서 정해요. 예시를 늘릴수록 좋아지는 폭은 줄고, 토큰 수와 지연 시간은 계속 늘어요. 예시를 넣는 순서에 따라서도 결과가 달라질 수 있어요.',
      'Choose the number of examples by measuring on an eval set. Each added example helps less, while tokens and latency keep climbing. The order of the examples can also change the results.',
    ),
    changes: [
      T('- 휴대폰 → 띠 선', '- The phone → strip line'),
      T(`+ 직접 해 보기: 예시 수(${EXAMPLE_COUNTS.join(' · ')}개)`, `+ Try it: number of examples (${EXAMPLE_COUNTS.join(' · ')})`),
      T('~ 띠의 예시 구간 · 판 · 말풍선 · 지표 칩: 고른 값에 따라 바뀌어요(좋아짐 · 나빠짐 표시 없음)', '~ Example sections in the strip, board, bubble and metric chips: follow your choice (no better or worse marks)'),
    ],
    control: {
      type: 'choice',
      id: 'examples',
      label: T('예시 수', 'Examples'),
      options: EXAMPLE_COUNTS.map((n) => ({ value: String(n), label: countOf(n) })),
      initial: String(DEFAULT_COUNT),
    },
    view: countView,
    ...countView(DEFAULT_COUNT),
  },
  {
    short: T('까다로운 경우', 'Tricky case'),
    chapter: 'technique',
    title: T('까다로운 경우는 예시로 보여 줘요', 'Show the tricky case in an example'),
    body: [
      T(
        `운영자는 털 양말 카드도 맞게 나오도록, 예시 수는 그대로 두고 셋째 예시인 실내 슬리퍼를 덧신으로 바꿨어요. 덧신은 상품 정보에 발볼이 없어서, 덧신 카드의 셋째 줄은 "${NEW_PRODUCTS[9].fit.ko}"예요. 정보에 없는 항목을 어떻게 쓰는지 이 예시로 보여 줘요. 띠에서 "${MARK.tricky.ko}" 표시가 붙은 구간이에요.`,
        `To get the wool socks right, the owner kept three examples and swapped the third one, the house slippers, for liner socks. Liner socks have no width in their info, so their card's third line reads "${NEW_PRODUCTS[9].fit.en}." This example shows what to write when the info has nothing for a slot. It's the section in the strip with the label "${MARK.tricky.en}."`,
      ),
      T(
        `이번에는 ${name(9).ko} 카드도 덧신 예시처럼 발볼 자리에 줄표를 넣어 맞았어요. 말풍선이 그 카드예요. 판의 열 칸이 모두 체크 표시예요(${C.tricky.right}${OF}${N}). 예시는 여전히 3개라서 프롬프트도 ${LENGTH.three}토큰 그대로예요.`,
        `This time the ${name(9).en.toLowerCase()} card gets a dash for the width, like the liner socks example, and comes out right. That's the card in the bubble. All ten cells on the board have a check mark (${C.tricky.right}${OF}${N}). There are still three examples, so the request stays at ${LENGTH.three} tokens.`,
      ),
      T(
        '예시를 고를 때는 수를 늘리기 전에 까다로운 경우가 들어 있는지부터 봐요. 같은 종류의 예시를 둘 더하는 것보다 까다로운 경우를 담은 예시 하나가 나아요. "정보에 없는 항목은 줄표로 써 줘요"라고 말로 함께 적어 두는 것도 좋아요.',
        'When you pick examples, check that they cover the tricky cases before adding more. One example with that case does more than two more of the same kind. A line in words helps too, like "Use a dash for anything not in the info."',
      ),
    ],
    forBuilders: T(
      '엣지 케이스(빈 값, 예외)를 예시에 넣어요. 입력마다 비슷한 예시를 검색해서 골라 넣는 동적 예시 선택이라는 방법도 있어요(검색과 지식 모듈).',
      "Put edge cases (empty values, exceptions) in your examples. There's also dynamic example selection, which uses search to pick examples similar to each input (the Search and knowledge module).",
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('+ 휴대폰 → 띠 선', '+ The phone → strip line'),
      T(
        `~ 띠: 셋째 예시를 실내 슬리퍼에서 덧신으로 바꿈, "${MARK.tricky.ko}" 표시(모두 ${LENGTH.three}토큰)`,
        `~ The strip: the third example changes from house slippers to liner socks, labeled "${MARK.tricky.en}" (${LENGTH.three} in all)`,
      ),
      T(`~ 말풍선: 10번 ${name(9).ko}의 카드(맞음)`, `~ Bubble: card 10, ${name(9).en} (right)`),
      T(
        `~ 판: 맞음 ${C.tricky.right} · 형식이 다름 ${C.tricky.format} · 내용이 틀림 ${C.tricky.content}`,
        `~ Board: right ${C.tricky.right} · wrong format ${C.tricky.format} · wrong content ${C.tricky.content}`,
      ),
      T(
        `~ 지표 칩: 예시 3개 · 맞은 카드 ${C.tricky.right} / ${N}(좋아짐) · 프롬프트 ${LENGTH.three}토큰`,
        `~ Metric chips: examples 3 · cards right ${C.tricky.right} / ${N} (better) · request ${LENGTH.three} tokens`,
      ),
    ],
    metrics: chips({ examples: 3, state: 'tricky', tone: 'good' }),
    scene: {
      entities: {
        phone,
        window: requestStrip({ examples: TRICKY_SET, linerMark: MARK.tricky }),
        model,
        answer: card({ id: 'socks', result: 'right', flow: 'write' }),
        board: board('tricky'),
      },
      links: allLinks,
      flows: sendFlows({ send: 6, read: 10 }),
    },
  },
  {
    short: T('말과 예시', 'Words vs. examples'),
    chapter: 'tradeoff',
    title: T('말과 예시가 다르면 예시를 따르기 쉬워요', 'When words and examples disagree, examples tend to win'),
    body: [
      T(
        `운영자는 가게 카드를 두 줄로 바꾸기로 하고, 말로 쓴 형식만 고쳐 보냈어요. <b>"${TWO_LINE_FORMAT.ko}"</b> 예시 셋은 세 줄 그대로 두었어요. 그림에서는 범례의 형식 이름이 "${SEG_LABEL.formatTwoLines.ko}"으로 바뀌었고, 띠의 덧신 예시에 "${MARK.threeLines.ko}" 표시가 붙었어요.`,
        `The owner decided to switch the shop's cards to two lines, and changed only the format in words: <b>"${TWO_LINE_FORMAT.en}"</b> The three examples stayed at three lines. In the picture, the legend now calls the format "${SEG_LABEL.formatTwoLines.en}," and the liner socks example in the strip carries the label "${MARK.threeLines.en}."`,
      ),
      T(
        `카드 열 개 가운데 두 줄로 온 것은 ${C.twoLine.right}개뿐이었어요. 이제 판에서도 두 줄로 온 카드만 맞은 것으로 세요. 나머지 ${C.twoLine.format}개는 예시처럼 세 줄로 왔고, 말풍선의 1번 카드도 그중 하나예요. 말과 예시가 어긋나면 모델은 예시를 따르기 쉬워요. 4단계에서 본 대로, 모델이 받는 글에 같은 모양이 여러 번 나오면 그다음에도 같은 모양이 나올 확률이 높기 때문이에요.`,
        `Only ${C.twoLine.right} of the 10 cards came back in two lines, and the board now counts only those as right. The other ${C.twoLine.format} followed the examples and came back in three, card 1 in the bubble among them. When the words and the examples disagree, the model tends to go with the examples. As step 4 showed, a shape repeated in the model input makes the most likely continuation.`,
      ),
      T(
        '그래서 형식을 바꿀 때는 예시도 함께 고쳐요. 예시를 넣으면 원하는 모양이 말보다 잘 전해지지만, 형식을 바꿀 때 고칠 곳도 그만큼 늘어나요.',
        'So when you change a format, change the examples along with it. Examples carry a shape better than words do, and that also means more to update when the shape changes.',
      ),
    ],
    forBuilders: T(
      '지시와 예시가 어긋나지 않게 함께 관리하고, 프롬프트를 바꿀 때는 회귀가 없는지 평가 세트로 확인해요(평가 모듈).',
      'Keep instructions and examples in sync, and when you change a prompt, check for regressions with an eval set (the Evaluation module).',
    ),
    changes: [
      T(
        `~ 띠: 말로 쓴 형식을 두 줄로 고침(범례 이름 "${SEG_LABEL.formatTwoLines.ko}"), 덧신 예시에 "${MARK.threeLines.ko}" 표시(모두 ${LENGTH.three}토큰)`,
        `~ The strip: the format in words now asks for two lines (legend name "${SEG_LABEL.formatTwoLines.en}"), and the liner socks example's label now reads "${MARK.threeLines.en}" (${LENGTH.three} in all)`,
      ),
      T('~ 말풍선: 1번 카드, 세 줄(빨간 테두리, 형식이 다름)', '~ Bubble: card 1, in three lines (red outline, wrong format)'),
      T(
        `~ 판: 두 줄 형식 기준, 맞음 ${C.twoLine.right} · 형식이 다름 ${C.twoLine.format} · 내용이 틀림 ${C.twoLine.content}`,
        `~ Board: counted against the two-line format, right ${C.twoLine.right} · wrong format ${C.twoLine.format} · wrong content ${C.twoLine.content}`,
      ),
      T(
        `~ 지표 칩: 예시 3개 · 맞은 카드 ${C.twoLine.right} / ${N}(나빠짐) · 프롬프트 ${LENGTH.three}토큰`,
        `~ Metric chips: examples 3 · cards right ${C.twoLine.right} / ${N} (worse) · request ${LENGTH.three} tokens`,
      ),
    ],
    metrics: chips({ examples: 3, state: 'twoLine', tone: 'bad' }),
    scene: {
      entities: {
        phone,
        window: requestStrip({ examples: TRICKY_SET, linerMark: MARK.threeLines, twoLines: true }),
        model,
        answer: card({ id: 'right', result: 'format', flow: 'write' }),
        board: board('twoLine'),
      },
      links: allLinks,
      flows: sendFlows({ send: 6, read: 10 }),
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('예시로 가르치기', 'Teaching by example'),
    body: [
      T(
        '정리해 볼게요. 말로 쓴 형식에는 정하지 않은 부분이 남아서, 같은 형식을 적어 보내도 카드 모양이 달라졌어요. 예시를 붙이면 모델은 받은 글을 이어 쓰면서 예시와 같은 모양으로 쓰기 쉬워요. 예시는 모델 안의 숫자를 바꾸지 않으니 프롬프트마다 다시 넣어야 하고, 그만큼 모델이 받는 글이 길어져요.',
        "To sum up, a format in words leaves spots undecided, so the cards came out in different shapes for the same request. Attach an example, and the model, continuing the text it receives, tends to write in the example's shape. An example doesn't change the numbers inside the model, so it goes into every request and makes the model input that much longer.",
      ),
      T(
        `형식을 적어도 카드가 제각각이었던 이유도 이제 알 수 있어요. 말만으로는 카드의 모양을 하나로 정하지 못했기 때문이에요. 까다로운 경우를 포함해 서로 다른 예시 셋을 넣자 맞은 카드는 ${C.none.right}개에서 ${C.tricky.right}개가 됐어요.`,
        `That answers the shop owner's question. The cards varied even with the format spelled out because the words couldn't settle on one shape. With three different examples, one of them the tricky case, cards right went from ${C.none.right} to ${C.tricky.right}.`,
      ),
      T(
        '예시를 고를 때는 수보다 종류를 먼저 봐요. 예시가 하나뿐이면 모델이 내용까지 따라 하기 쉬워요. 말과 예시가 어긋나면 예시를 따르기 쉬우니, 형식을 바꿀 때는 예시부터 고쳐요.',
        'When you pick examples, look at their variety before their number. With a single example the model tends to copy its content too, and when words and examples disagree it tends to follow the examples, so when the format changes, update the examples first.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `이어지는 레슨은 "${NEXT.title.ko}"예요. 답의 모양에 이어, 이번에는 모델이 답을 내기까지의 과정을 다뤄요.`,
        `Up next is "${NEXT.title.en}." It moves from the shape of the answer to the steps the model takes to reach it.`,
      ),
    },
    forBuilders: T(
      '자주 쓰는 예시 묶음은 템플릿이나 시스템 프롬프트(아홉 번째 레슨의 설정 부분)에 두고, 형식이 바뀌면 예시부터 고쳐요.',
      'Keep example sets you use often in a template or in the system prompt (the setup part from the ninth lesson), and when the format changes, update the examples first.',
    ),
    changes: [
      T('- 휴대폰 · 말풍선 · 판, 휴대폰 → 띠 선, 모델 → 휴대폰 선', '- The phone, bubble and board, and the phone → strip and model → phone lines'),
      T(`~ 띠: 8단계의 예시 셋(표시 없음, 범례 이름은 다시 "${SEG_LABEL.format.ko}")`, `~ The strip: the three examples from step 8 (no labels; the legend says "${SEG_LABEL.format.en}" again)`),
      T('+ 요약표: 예시 · 원리 · 고를 때 · 조심할 것 · 프롬프트', '+ Panel: examples · why it works · choosing · watch for · request'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: {
      entities: { window: requestStrip({ examples: TRICKY_SET }), model, panel: recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const teachingByExample: Lesson = {
  id: 'teaching-by-example',
  title: T('예시로 가르치기', 'Teaching by example'),
  summary: T(
    '형식을 말로 적었는데도 카드 모양이 제각각이었던 운영자와 함께, 예시를 보여 주면 왜 원하는 모양으로 나오는지, 예시를 고를 때 무엇을 조심해야 하는지 봐요.',
    'Follow a shop owner whose product cards came back in mixed shapes even with the format spelled out. See why showing an example of the shape works, and what to watch for when picking examples.',
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  // 390 화면에서 세 칩이 한 줄에 들도록 칩 이름은 짧게 쓴다
  metrics: [
    { id: 'examples', label: T('예시', 'Examples'), icon: 'file' },
    { id: 'right', label: T('맞은 카드', 'Cards right'), icon: 'pick' },
    { id: 'request', label: T('프롬프트', 'Request'), icon: 'pen' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('프롬프트 토큰', 'Request tokens'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('말로 쓴 형식은 여러 가지로 해석될 수 있어서, 같은 프롬프트에도 답의 모양이 달라진다는 것을 알아요', 'Know that a format described in words can be read more than one way, so answers to the same request vary in shape'), step: 2 },
    { text: T('예시를 붙이면 모델이 왜 같은 모양으로 이어 쓰기 쉬운지, 예시가 왜 그 프롬프트 안에서만 효과가 있는지 설명할 수 있어요', "Explain why the model tends to continue in an example's shape, and why an example works only inside its own request"), step: 4 },
    { text: T('예시가 하나면 모델이 내용까지 따라 하기 쉬워서, 서로 다른 예시를 몇 개 넣는 편이 낫다는 것을 알아요', 'Know that with one example the model tends to copy its content too, so a few varied examples work better'), step: 6 },
    { text: T('예시를 고를 때 수보다 종류를 먼저 보고, 까다로운 경우를 넣을 수 있어요', 'Pick examples for their variety more than their number, and include the tricky case'), step: 8 },
    { text: T('말과 예시가 어긋나면 모델이 예시를 따르기 쉽다는 것을 알고, 형식을 바꿀 때 예시도 함께 고칠 수 있어요', 'Update the examples along with the format, since the model tends to follow the examples when the two disagree'), step: 9 },
  ],
  steps,
}
