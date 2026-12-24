// 5강: 단어가 숫자가 되는 법. 설계는 docs/lessons/05-words-as-numbers.md(이야기·숫자·장면·11단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 고객이 안내에 없는 말("반품")로 물었는데 챗봇이 환불 규정으로 맞게 답했고, 운영자는 그 이유가 궁금하다.
// 숫자는 예시다. 지도의 좌표는 lib/wordMap.ts의 데이터이고, 거리와 가까운 순서는 그 파일에서 계산한다.
// 본문·칩·지도의 거리 글자·요약표가 같은 계산을 쓰므로 서로 어긋날 수 없다.
import type { BlankEntity, BubbleEntity, CardEntity, DeviceEntity, Flow, Link, MapEntity, MapLine, PanelEntity, Placement, Scene, StripEntity, StripSegment, Text, TokensEntity } from '../../engine/types'
import { distance, distanceText, nearest, wordOf, WORDS, type WordId } from '../lib/wordMap'
import { bubble, metricsOf, model as shopModel, readBurst, readLink as shopReadLink, segment, SHOP_AT, strip, T, WINDOW_NAME } from '../lib'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────
// 모델이 받는 글의 구간(토큰). 질문은 2단계 토큰 카드의 토큰 수와 같다(ko 3, en 4. 설계의 6에서 바꿨다, 설계 8절)

export const SIZE = { notes: 820, question: { ko: 3, en: 4 } } as const
export const TOTAL = { ko: SIZE.notes + SIZE.question.ko, en: SIZE.notes + SIZE.question.en }

/** 2단계 토큰 카드: 질문의 토큰과 그 번호(예시). 영어는 영어 단어에 맞춰 나누고, 같은 단어에는 같은 번호를 쓴다 */
export const QUESTION_TOKENS = {
  ko: { items: ['운동화', '반품', '하고 싶어요'], numbers: ['18342', '9071', '512'] },
  en: { items: ['I want to', 'return', 'my', 'sneakers'], numbers: ['512', '9071', '1301', '18342'] },
}
/** "환불"의 번호와, "반품" 바로 옆 번호의 아무 상관 없는 토큰 */
export const REFUND_NUMBER = '30552'
export const NEXT_NUMBER = '9072'
const NEXT_TOKEN = T('구름', 'cloud')

/** 3단계 숫자 목록의 앞부분("반품", 예시). 지도는 줄여 그린 것이라 지도 좌표와 맞추지 않는다 */
export const LIST_START = ['0.12', '−0.48', '0.91', '0.05']

/** 9단계 직접 해 보기의 단어(기본은 반품) */
export const CHOICES: WordId[] = ['return', 'parcel', 'shoes', 'discount']
const DEFAULT_WORD: WordId = 'return'

// ── 글 ────────────────────────────────────────────────────

export const ASK = T('운동화 반품하고 싶어요', 'I want to return my sneakers')
export const ANSWER = T('받은 날부터 7일 안에 환불할 수 있어요.', 'You can get a refund within 7 days of delivery.')

/** 단어 이름(지도 점의 이름과 같다) */
const L = (id: WordId) => wordOf(id).label
/** 단어를 따옴표로. 온전한 단어라 조사를 붙여도 된다(글쓰기 안내 2절) */
const q = (id: WordId) => T(`"${L(id).ko}"`, `"${L(id).en}"`)
const dText = (a: WordId, b: WordId) => distanceText(distance(a, b))

// 본문에 쓰는 거리(모두 wordMap.ts의 계산에서)
const D = {
  refund: dText('return', 'refund'),
  exchange: dText('return', 'exchange'),
  delivery: dText('return', 'delivery'),
  coupon: dText('return', 'coupon'),
  freePaid: dText('free', 'paid'),
}
const NEAR = Object.fromEntries(CHOICES.map((id) => [id, nearest({ id, count: 3 })])) as Record<WordId, { id: WordId; d: number }[]>
const FREE_NEAR = nearest({ id: 'free', count: 3 })
/** 9단계 본문: 반품·택배·신발에서 가까운 둘의 가장 먼 거리, 셋째의 가장 가까운 거리. 할인은 따로 읽어 준다 */
const GROUPED: WordId[] = ['return', 'parcel', 'shoes']
export const NINE = {
  pairMax: distanceText(Math.max(...GROUPED.map((id) => NEAR[id][1].d))),
  thirdMin: distanceText(Math.min(...GROUPED.map((id) => NEAR[id][2].d))),
}

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'word' | 'nearest' | 'distance'

const chips = (values: Partial<Record<ChipId, Text>>): Metrics => metricsOf({ values: { word: values.word, nearest: values.nearest, distance: values.distance } })
const num = (d: number) => T(distanceText(d), distanceText(d))
/** 보는 단어, 가까운 단어(가장 가까운 것), 거리(그 단어까지) */
const wordChips = (id: WordId, { near = true }: { near?: boolean } = {}) => {
  const first = nearest({ id, count: 1 })[0]
  return near ? chips({ word: q(id), nearest: q(first.id), distance: num(first.d) }) : chips({ word: q(id) })
}

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행]. 단어 지도가 그림의 가장 큰 물건이다.
// 넓은 배치: 띠는 왼쪽 위, 휴대폰은 그 앞, 모델은 가운데 앞, 지도(270)는 모델의 오른쪽 뒤(바닥 −y)에서 무대 오른쪽 절반을 차지한다.
//   모델 → 지도는 바닥 선이다. 더 안쪽에 닿으면 선이 모델 몸 뒤로 지나 가려지므로 판의 앞 변 끝(앞 꼭짓점 가까이)에 닿게 했다.
//   판을 더 키우면 662 무대의 맞춤이 1강 목표(0.74) 아래로 내려간다.
// 좁은 배치: 지도(240)가 무대 폭의 대부분을 차지하고, 그 위 두 삼각형 자리에 휴대폰(1·8단계, 왼쪽)·띠(가운데 왼쪽)·모델(오른쪽)을 둔다.
//   휴대폰의 왼쪽 끝과 모델의 오른쪽 끝이 그림의 폭을 정한다. 지도는 모델 앞(바닥 +y)이라 모델 → 지도는 다리 선이다.
//   자리는 356·326·294 무대에서 물건끼리 12px 띄우고 이름 라벨이 판·선 끝을 가리지 않는 것 가운데 356의 맞춤이 0.62가 되는 것을 찾아 골랐다.
// 카드: 넓은 배치는 아래 줄(질문·카드 왼쪽, 답 오른쪽)과 왼쪽 위(요약표), 좁은 배치는 모두 아래 줄이다(요약표를 위에 두면 모델과 겹친다).

const AT: Record<string, Placement> = {
  window: { wide: [-97, -30], tall: [-242, -123] },
  legend: { wide: SHOP_AT.legend.wide, tall: [0.12, 0.12] },
  model: { wide: [206, 93], tall: [-95, -244] },
  map: { wide: [113, -289], tall: [0, 0] },
  phone: { wide: [2, 165], tall: [-246, -32] },
  ask: { wide: [0.2, 5.9], tall: [0.12, 9.9] },
  answer: { wide: [7.5, 5.9], tall: [3.0, 9.9] },
  card: { wide: [0.2, 5.9], tall: [0.12, 9.9] },
  recap: { wide: [0.2, 0.2], tall: [0.12, 9.9] },
}

/** 판의 한 변(바닥 단위). 지도가 그림의 주인공이라 맞춤 목표(넓은 662 무대 0.74, 좁은 356 무대 0.62)를 지키는 가장 큰 판 */
const MAP_SIZE = { wide: 270, tall: 240 }

/** 띠 길이: 쇼핑몰 안내 구간이 4강과 같은 길이(넓은 130, 좁은 80)가 되게 정했다. 질문은 작은 구간이라 최소 길이 48을 받는다 */
const STRIP_WIDTH = { wide: 178, tall: 128 }

// ── 요소(id는 단계 사이에 유지한다) ────────────────────────

const phone: DeviceEntity = { kind: 'device', label: T('고객', 'Customer'), at: AT.phone }
const model: CardEntity = { ...shopModel, at: AT.model }

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

const ask = (): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: ASK, maxWidth: { wide: 230, tall: 150 }, at: AT.ask })
const reply = ({ live }: { live?: BubbleEntity['live'] } = {}): BubbleEntity =>
  bubble({ from: 'ai', name: CHATBOT, text: ANSWER, maxWidth: { wide: 250, tall: 160 }, at: AT.answer, ...(live ? { live } : {}) })

const MAP_NAME = T('단어 지도', 'Word map')
const DOTS = WORDS.map(({ id, label, x, y }) => ({ id, label, x, y }))

const lineTo = (from: WordId, to: WordId): MapLine => ({ from, to, text: dText(from, to) })

/** 단어 지도. 점은 좌표 그대로 놓이고, 이름만 겹치지 않는 자리로 옮긴다 */
const wordMap = (opts: Partial<Pick<MapEntity, 'shown' | 'focus' | 'near' | 'dim' | 'lines' | 'appear' | 'ghost'>> = {}): MapEntity => ({
  kind: 'map',
  label: MAP_NAME,
  dots: DOTS,
  domain: { x: [1.6, 7.6], y: [2.0, 8.4] },
  size: MAP_SIZE,
  at: AT.map,
  ...opts,
})
const mapGhost = wordMap({ ghost: true, shown: [] })

/** 9단계: 보는 단어에서 가까운 셋으로 선 셋 */
const focusMap = (id: WordId, { count = 3, dim = false }: { count?: number; dim?: boolean } = {}) => {
  const near = nearest({ id, count })
  return wordMap({ focus: id, near: near.map((n) => n.id), lines: near.map((n) => lineTo(id, n.id)), ...(dim ? { dim: true as const } : {}) })
}

// ── 띠 ────────────────────────────────────────────────────

const MARK_REFUND = T('환불·교환: 7일', 'Refunds: 7 days')

const seg = {
  notes: (mark?: Text): StripSegment => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SIZE.notes, role: 'system', ...(mark ? { mark } : {}) }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: { ...SIZE.question }, role: 'user' }),
}

const windowStrip = ({ mark = false }: { mark?: boolean } = {}): StripEntity =>
  strip({
    name: WINDOW_NAME,
    segments: [seg.notes(mark ? MARK_REFUND : undefined), seg.question()],
    at: AT.window,
    legendAt: AT.legend,
    width: STRIP_WIDTH,
    unit: T('토큰', ' tokens'),
  })

// ── 카드 ──────────────────────────────────────────────────

const tokensCard: TokensEntity = {
  kind: 'tokens',
  role: 'user',
  caption: T('질문의 토큰 번호', 'Token numbers in the question'),
  items: { ko: QUESTION_TOKENS.ko.items, en: QUESTION_TOKENS.en.items },
  numbers: { ko: QUESTION_TOKENS.ko.numbers, en: QUESTION_TOKENS.en.numbers },
  note: T(`${L('refund').ko} ${REFUND_NUMBER} · ${NEXT_TOKEN.ko} ${NEXT_NUMBER}`, `${L('refund').en} ${REFUND_NUMBER} · ${NEXT_TOKEN.en} ${NEXT_NUMBER}`),
  maxWidth: { wide: 260, tall: 330 },
  at: AT.card,
}

const listCard: TokensEntity = {
  kind: 'tokens',
  role: 'model',
  caption: T(`${q('return').ko}의 숫자 목록`, `List of numbers for ${q('return').en}`),
  items: [...LIST_START.map((n) => T(n, n)), T('…', '…')],
  note: T('모두 수백~수천 개', 'Hundreds to thousands in all'),
  maxWidth: { wide: 260, tall: 330 },
  at: AT.card,
}

const BLANK_TITLE = T('같은 자리에 쓰이는 말', 'Words used in the same spot')

const refundBlank: BlankEntity = {
  kind: 'blank',
  title: BLANK_TITLE,
  text: T('___ 신청은 받은 날부터 7일 안에 해 주세요', '___ requests: within 7 days of delivery'),
  options: (['refund', 'return', 'exchange'] as WordId[]).map(L),
  maxWidth: { wide: 260, tall: 300 },
  at: AT.card,
}

const shippingBlank: BlankEntity = {
  kind: 'blank',
  title: BLANK_TITLE,
  text: T('배송비는 ___예요', '___ shipping on every order'),
  options: (['free', 'paid'] as WordId[]).map(L),
  maxWidth: { wide: 260, tall: 300 },
  at: AT.card,
}

const pair = (a: WordId, b: WordId) => T(`${L(a).ko}–${L(b).ko}`, `${L(a).en}–${L(b).en}`)
const dVal = (a: WordId, b: WordId) => T(dText(a, b), dText(a, b))

// 요약표: 값 칸은 짧은 글자만
const recap: PanelEntity = {
  kind: 'panel',
  title: T('단어가 숫자가 되는 법', 'How words become numbers'),
  lines: [
    { label: T('토큰 번호', 'Token number'), value: T('구별용일 뿐', 'A label only'), word: true },
    { label: pair('return', 'refund'), value: dVal('return', 'refund') },
    { label: T('자리를 정한 것', 'What set the spots'), value: T('읽은 글', 'Text it read'), word: true },
    { label: pair('free', 'paid'), value: dVal('free', 'paid'), strong: true },
  ],
  width: { wide: 260, tall: 330 },
  stackTight: true,
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 받는 글 전체를 읽는다(4강과 같은 다리 선). 356 무대에서는 이름("한꺼번에 읽기")이 범례 카드와 모델 사이에 들어가지 않아 모든 단계에서 그리지 않는다 */
const readLink: Link = { ...shopReadLink(), fromAnchor: { wide: { roof: 0.05 }, tall: { roof: 0.02 } }, toAnchor: { roof: 0.4 }, over: { wide: 12, tall: 0 } }

/** 8단계의 읽기 선: 이름은 넓은 배치에서만. 좁은 배치는 왼쪽 끝에서 나가면 띠 위의 표시가 선을 덮으므로 띠의 가운데에서 나간다 */
const readTallUnnamed: Link = { ...readLink, labelOnly: 'wide', fromAnchor: { wide: { roof: 0.05 }, tall: { roof: 0.5 } } }

/**
 * 모델에서 단어 지도로: 토큰 번호로 숫자 목록을 꺼낸다.
 * 넓은 배치는 지도가 모델 뒤(바닥 −y)라 바닥 선이 모델의 오른 변에서 나가 판의 앞 변(보이는 변)의 끝(0.9)에 닿는다. 화살촉은 판의 가장자리에서 끝난다.
 * 좁은 배치는 지도가 모델 앞이라 바닥 선은 판의 안 보이는 변(뒤)에 닿는다. 그래서 모델 지붕에서 건너가 판의 위 오른쪽 변 바로 안(가로 0.32, 깊이 0.02)에 내려앉는 다리 선으로 그린다.
 * 이렇게 하면 화살촉이 판의 가장자리에서 끝나고, 모델의 이름 라벨(작은 무대에서는 판에 비해 크다)에 가리지 않는다.
 * 이름("번호로 꺼내기")은 넓은 배치에만 둔다. 좁은 배치에서는 판을 키운 뒤에도 다리 선 둘레가 판의 이름과 모델 이름 라벨로 막혀 8개 단계 가운데 1개에만 들어간다(단계마다 나왔다 사라지지 않도록 아예 두지 않는다)
 */
const lookupLink: Link = {
  from: 'model',
  to: 'map',
  label: T('번호로 꺼내기', 'look up by number'),
  labelOnly: 'wide',
  fromAnchor: { wide: { side: 'right', at: 0.85 }, tall: { roof: 0.95 } },
  toAnchor: { wide: { side: 'bottom', at: 0.9 }, tall: { roof: 0.32, across: 0.02 } },
  over: { wide: false, tall: 27 },
}

/** 모델에서 고객의 휴대폰으로(두 배치 모두 4강 좁은 배치와 같은 자리) */
const writeLink: Link = {
  from: 'model',
  to: 'phone',
  fromAnchor: { side: 'bottom', at: 0.15 },
  toAnchor: { side: 'right', at: 0.45 },
}

/** 8단계: 읽은 질문의 토큰이 지도로 간다(읽기 묶음이 모델에 닿은 뒤) */
const lookupBurst: Flow = { id: 'lookup', route: ['lookup'], kind: 'prompt', mode: 'burst', count: 3, gap: 0.12, delay: 0.9 }
const writeStream: Flow = { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, delay: 1.6 }

// ── 9단계: 직접 해 보기 ──────────────────────────────────────

const wordAt = (v: ControlValue): WordId => (CHOICES as string[]).includes(String(v)) ? (v as WordId) : DEFAULT_WORD

const wordView = (value: ControlValue) => {
  const id = wordAt(value)
  const scene: Scene = {
    entities: { window: windowStrip(), model, map: focusMap(id) },
    links: { read: readLink, lookup: lookupLink },
    flows: [],
  }
  const near = nearest({ id, count: 3 })
  const list = (lang: 'ko' | 'en') => near.map((n) => `${L(n.id)[lang]} ${distanceText(n.d)}`).join(' · ')
  // 고른 단어가 바뀔 때 스크린 리더가 가까운 셋을 읽어 준다(LessonPage의 aria-live 문단).
  // 조사 "에서"는 단어의 받침(반품·할인은 "과", 택배는 "와")에 따라 바뀌지 않는다
  const announce = T(`${q(id).ko}에서 가까운 단어: ${list('ko')}`, `Nearest to ${q(id).en}: ${list('en')}`)
  return { scene, metrics: wordChips(id), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('다른 말', 'A different word'),
    chapter: 'problem',
    title: T('안내에 없는 말인데 알아들었어요', "The chatbot understood a word the notes don't use"),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 한 고객이 챗봇에게 <b>"${ASK.ko}"</b>라고 물었고, 챗봇은 <b>"${ANSWER.ko}"</b>라고 답했어요.`,
        `Back to the same online shop. A customer told the chatbot, <b>"${ASK.en}."</b> The chatbot answered, <b>"${ANSWER.en}"</b>`,
      ),
      T(
        `쇼핑몰 안내에는 "반품"이라는 말이 없어요. 안내는 환불과 교환이라는 말로만 7일 규정을 적어 두었어요. 그림의 띠(모델이 받는 글)에서 쇼핑몰 안내 위에 붙은 "${MARK_REFUND.ko}" 표시가 그 규정이에요. 그래도 챗봇은 환불 규정을 찾아 맞게 답했어요.`,
        `The shop notes never use the word "return." As the "${MARK_REFUND.en}" tag on the shop notes in the strip (the model input) shows, they state the 7-day rule only in terms of refunds and exchanges. Even so, the chatbot found the refund rule and answered correctly, going by the notes.`,
      ),
      T(
        '지난 레슨에서는 챗봇이 없는 쿠폰을 지어냈어요. 이번에는 안내대로 맞게 답한 경우예요. 운영자는 안내에 없는 말을 챗봇이 어떻게 알아들었는지 궁금해요. 이 레슨에서는 모델이 단어를 숫자로 바꾸는 첫 단계를 봐요. 그림에서 점선으로 그린 판은 뒤 단계에서 나와요.',
        "In the last lesson the chatbot made up a coupon. This time it got the answer right. The shop owner wonders how the chatbot understood a word the notes don't contain. This lesson looks at the first thing the model does with words: turn them into numbers. The dotted plate in the picture shows up in a later step.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '이 레슨의 숫자는 토큰 번호부터 거리까지 모두 설명을 위한 예시예요. 실제 값은 모델마다 달라요.',
        'Every number in this lesson, from token numbers to distances, is an example. Real values vary from model to model.',
      ),
    },
    changes: [
      T('+ 고객의 휴대폰', "+ The customer's phone"),
      T(`+ 질문: "${ASK.ko}"`, `+ The question: "${ASK.en}"`),
      T('+ 챗봇의 답: 7일 안에 환불', "+ The chatbot's answer: a refund within 7 days"),
      T(`+ 띠: 쇼핑몰 안내 ${SIZE.notes} · 질문 ${SIZE.question.ko}`, `+ The strip: shop notes ${SIZE.notes} · question ${SIZE.question.en}`),
      T(`+ 쇼핑몰 안내에 표시: ${MARK_REFUND.ko}`, `+ Tag on the shop notes: ${MARK_REFUND.en}`),
      T('+ 모델, 앞으로 나올 자리(점선): 단어 지도', '+ The model, and a dotted outline of what comes next: the word map'),
    ],
    metrics: chips({}),
    scene: {
      entities: { phone, window: windowStrip({ mark: true }), model, map: mapGhost, ask: ask(), answer: reply() },
      links: {},
      flows: [],
    },
  },
  {
    short: T('토큰 번호', 'Token numbers'),
    chapter: 'setup',
    title: T('토큰마다 번호가 있어요', 'Every token has a number'),
    body: [
      T(
        `챗봇은 질문을 쇼핑몰 안내 끝에 붙여 모델에게 보내요. 모델이 받는 글은 쇼핑몰 안내 ${SIZE.notes}토큰과 질문 ${SIZE.question.ko}토큰을 더한 ${TOTAL.ko}토큰이에요. 토큰(모델이 글을 읽고 쓰는 단위)에는 저마다 번호가 있어요. 모델이 아는 토큰을 모두 모은 목록에서 그 토큰에 붙은 번호예요. 그림의 카드에서 "운동화"는 ${QUESTION_TOKENS.ko.numbers[0]}번, "반품"은 ${QUESTION_TOKENS.ko.numbers[1]}번이에요. 이 레슨에서는 단어 하나를 토큰 하나로 그려요. 첫 레슨에서 본 것처럼 "운동화" 같은 말은 실제로는 토큰 여러 개로 나뉘어요.`,
        `The chatbot puts the question at the end of the shop notes and sends it to the model. The model input is ${SIZE.notes} tokens of shop notes plus a ${SIZE.question.en}-token question, ${TOTAL.en} tokens in all. Each token (a piece of text the model reads and writes) has a number in the model's list of tokens it knows. On the card, "sneakers" is number ${QUESTION_TOKENS.en.numbers[3]} and "return" is number ${QUESTION_TOKENS.en.numbers[1]}. This lesson draws each word as one token. As the first lesson showed, a word like "sneakers" is really split into several tokens.`,
      ),
      T(
        `이 번호는 사물함 번호처럼 토큰을 구별하려고 붙인 번호예요. ${QUESTION_TOKENS.ko.numbers[1]}번 바로 옆의 ${NEXT_NUMBER}번은 "${NEXT_TOKEN.ko}"이라는 토큰이라 "반품"과 아무 상관이 없어요. 번호로 토큰을 찾을 수는 있어도 번호에 뜻이 담겨 있지는 않아요.`,
        `These numbers work like locker numbers. Number ${NEXT_NUMBER}, right next to ${QUESTION_TOKENS.en.numbers[1]}, is the token "${NEXT_TOKEN.en}," which has nothing to do with "return." A number is a label for finding a token, not a value that carries meaning.`,
      ),
      T(
        `"환불"은 ${REFUND_NUMBER}번이에요. 번호만 봐서는 "반품"과 "환불"이 비슷한 말인지 알 수 없어요.`,
        `"Refund" is number ${REFUND_NUMBER}. The numbers alone can't tell you that "return" and "refund" are similar words.`,
      ),
    ],
    forBuilders: T(
      '모델이 아는 토큰 목록을 어휘(vocabulary)라고 하고, 토큰의 번호를 토큰 ID라고 해요. 어휘의 크기와 번호는 모델마다 달라요.',
      "The list of tokens a model knows is its vocabulary, and a token's number is its token ID. Vocabulary size and the numbers differ from model to model.",
    ),
    changes: [
      T('- 휴대폰, 말풍선 둘, 쇼핑몰 안내의 표시', '- The phone, the two bubbles and the tag on the shop notes'),
      T('+ 띠 → 모델: 한꺼번에 읽기', '+ Strip → model: read all at once'),
      T(`+ 토큰 카드: 질문의 토큰과 번호, ${L('refund').ko} ${REFUND_NUMBER} · ${NEXT_TOKEN.ko} ${NEXT_NUMBER}`, `+ Token card: the question's tokens and numbers, ${L('refund').en} ${REFUND_NUMBER} · ${NEXT_TOKEN.en} ${NEXT_NUMBER}`),
      T(`~ 보는 단어 ${q('return').ko}`, `~ Word in focus: ${q('return').en}`),
    ],
    metrics: wordChips('return', { near: false }),
    scene: {
      entities: { window: windowStrip(), model, map: mapGhost, tokens: tokensCard },
      links: { read: readLink },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('숫자 목록', 'List of numbers'),
    chapter: 'insight',
    title: T('번호로 숫자 목록을 꺼내요', 'Looking up a list by number'),
    body: [
      T(
        `모델은 토큰마다 숫자 목록을 하나씩 갖고 있어요. 토큰을 읽으면 그 번호로 그 토큰의 목록을 꺼내요. 그림의 카드가 "반품"의 숫자 목록 앞부분이고, ${LIST_START.join(', ')}처럼 이어져요.`,
        `The model keeps one list of numbers for each token. When it reads a token, it uses the token number to look up that token's list. The card shows how the list for "return" starts: ${LIST_START.join(', ')} and so on.`,
      ),
      T(
        '실제 목록에는 숫자가 수백에서 수천 개 있어요. 숫자 하나하나에 사람이 붙인 뜻은 없어요. 첫째 숫자는 "크기", 둘째 숫자는 "값"을 나타낸다는 식으로 정해져 있지 않아요.',
        'A real list holds hundreds to thousands of numbers. No person gave any single number a meaning. None of them stands for "size" or "amount."',
      ),
    ],
    forBuilders: T(
      '토큰마다 있는 이 숫자 목록을 임베딩(embedding)이라고 해요. 모델은 행이 어휘 크기만큼, 열이 차원(dimension) 수만큼 있는 행렬을 갖고 있고, 토큰 ID로 그 행렬의 한 행을 꺼내요. 차원 수는 모델마다 달라요.',
      "Each token's list of numbers is its embedding. The model holds a matrix of vocabulary size by dimension, and the token ID picks out one row of it. The number of dimensions differs from model to model.",
    ),
    changes: [
      T('- 토큰 카드', '- The token card'),
      T(`+ 숫자 목록 카드: ${q('return').ko}, ${LIST_START.join(' · ')} · …`, `+ List card: ${q('return').en}, ${LIST_START.join(' · ')} · …`),
    ],
    metrics: wordChips('return', { near: false }),
    scene: {
      entities: { window: windowStrip(), model, map: mapGhost, list: listCard },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('지도 위의 자리', 'A spot on a map'),
    chapter: 'insight',
    title: T('숫자 목록은 지도 위의 자리예요', 'A list of numbers is a spot on a map'),
    body: [
      T(
        '목록에 숫자가 둘뿐이라면 종이 위에 점 하나로 찍을 수 있어요. 첫째 숫자만큼 옆으로, 둘째 숫자만큼 위로 가면 돼요. 숫자가 셋이면 방 안의 점이 되고, 수백 개면 그릴 수 없는 공간의 점이 돼요.',
        "If a list had only two numbers, you could mark it as a dot on paper: go across by the first number and up by the second. Three numbers make a dot in a room. Hundreds make a dot in a space nobody can draw.",
      ),
      T(
        `그래서 이 레슨에서는 목록을 숫자 두 개로 줄여서 그린 예시 지도를 써요. 그림의 판이 그 <span class="term">단어 지도</span>이고, 지금은 "반품"의 자리 하나만 찍혀 있어요.`,
        `So this lesson uses a sample map that shrinks each list down to two numbers. The plate in the picture is that <span class="term">word map</span>, and so far it shows only the spot for "return."`,
      ),
      T(
        '지도의 가로와 세로에는 이름이 없어요. 목록의 숫자처럼 어느 방향에도 사람이 정한 뜻이 없으니, 이 지도에서는 어느 점과 어느 점이 가까운지만 보면 돼요.',
        "The map's two directions have no names. Like the numbers in a list, neither direction has a meaning someone gave it, so on this map, look at which dots sit close together.",
      ),
    ],
    forBuilders: T(
      '수백~수천 차원을 2차원으로 줄일 때는 PCA, t-SNE, UMAP 같은 방법을 써요. 차원을 줄이면 거리가 조금씩 왜곡되므로 이런 그림은 대략적인 모양을 볼 때만 써요.',
      'Squeezing hundreds or thousands of dimensions down to two takes a method like PCA, t-SNE or UMAP. The squeeze distorts distances a little, so a picture like this is only good for the rough shape.',
    ),
    changes: [
      T('- 숫자 목록 카드', '- The list card'),
      T(`+ 단어 지도: ${q('return').ko} 점 하나`, `+ The word map: one dot, ${q('return').en}`),
      T('+ 모델 → 단어 지도: 번호로 꺼내기', '+ Model → word map: look up by number'),
    ],
    metrics: wordChips('return', { near: false }),
    scene: {
      entities: { window: windowStrip(), model, map: wordMap({ shown: ['return'], focus: 'return' }) },
      links: { read: readLink, lookup: lookupLink },
      flows: [],
    },
  },
  {
    short: T('가까이 모인 말', 'Words that group'),
    chapter: 'insight',
    title: T('비슷한 말은 가까이 있어요', 'Similar words sit close together'),
    body: [
      T(
        `이제 단어 ${WORDS.length}개의 자리를 같은 지도에 찍어 볼게요. 점이 하나씩 나타나면서 물건을 돌려보낼 때 쓰는 말, 배송에 관한 말, 신발 종류, 값에 관한 말이 따로따로 모여요. 그림에는 묶음 이름이 없지만 점이 모인 모양만으로 네 묶음이 보여요.`,
        `Next, ${WORDS.length} words go on the same map. As the dots appear one by one, words about sending things back, words about delivery, things you wear on your feet and words about deals each gather in their own corner. The picture names no groups, yet the four groups show from the dots alone.`,
      ),
      T(
        `"반품" 바로 옆에는 "환불"과 "교환"이 있어요. 안내에 적힌 두 말과 고객이 질문에 쓴 말이 한 묶음이에요.`,
        `Right next to "return" are "refund" and "exchange." The two words the notes use are in the same group as the word the customer used.`,
      ),
    ],
    changes: [
      T(`+ 단어 ${WORDS.length}개의 점(묶음마다 차례로)`, `+ Dots for ${WORDS.length} words, appearing group by group`),
      T(`~ 가까운 단어 ${q('refund').ko}`, `~ Nearest: ${q('refund').en}`),
    ],
    metrics: chips({ word: q('return'), nearest: q('refund') }),
    scene: {
      entities: { window: windowStrip(), model, map: wordMap({ focus: 'return', near: ['refund', 'exchange'], appear: WORDS.map((w) => w.id).filter((id) => id !== 'return') }) },
      links: { read: readLink, lookup: lookupLink },
      flows: [],
    },
  },
  {
    short: T('거리', 'Distance'),
    chapter: 'insight',
    title: T('가까운 정도는 거리로 재요', 'Closeness is measured as distance'),
    body: [
      T(
        `두 점 사이의 길이가 <span class="term">거리</span>예요. 그림에서는 "반품"에서 네 단어까지 선을 긋고, 단어 이름 뒤에 거리를 적었어요. "환불"까지 ${D.refund}, "교환"까지 ${D.exchange}, "배송"까지 ${D.delivery}, "쿠폰"까지 ${D.coupon}만큼 떨어져 있어요.`,
        `The length between two dots is the <span class="term">distance</span>. The picture draws lines from "return" to four words and writes each distance after the word's name: ${D.refund} to "refund," ${D.exchange} to "exchange," ${D.delivery} to "delivery" and ${D.coupon} to "coupon."`,
      ),
      T(
        '거리가 짧을수록 비슷하게 쓰이는 말이에요. 목록을 숫자 두 개로 줄이면 거리가 조금씩 달라지니, 이 거리도 예시 지도 위에서 잰 값이에요. 단위는 없어요.',
        'The shorter the distance, the more similarly the two words are used. Shrinking the lists to two numbers shifts distances a little, so these too are measured on the sample map. They have no unit.',
      ),
    ],
    forBuilders: T(
      '실제로는 두 목록이 가리키는 방향이 얼마나 같은지를 재는 코사인 유사도(cosine similarity)를 많이 써요. 그림에서는 같은 개념을 눈에 보이는 거리로 나타냈어요.',
      'In practice people often use cosine similarity, which measures how closely two lists point the same way. The distances in the picture show the same idea in a form you can see.',
    ),
    changes: [
      T(`+ ${q('return').ko}에서 네 단어로 점선, 단어 이름 뒤에 거리: ${L('refund').ko} ${D.refund} · ${L('exchange').ko} ${D.exchange} · ${L('delivery').ko} ${D.delivery} · ${L('coupon').ko} ${D.coupon}`, `+ Dotted lines from ${q('return').en} to four words, each with its distance after its name: ${L('refund').en} ${D.refund} · ${L('exchange').en} ${D.exchange} · ${L('delivery').en} ${D.delivery} · ${L('coupon').en} ${D.coupon}`),
      T(`~ 거리 ${D.refund}`, `~ Distance ${D.refund}`),
    ],
    metrics: wordChips('return'),
    scene: {
      entities: {
        window: windowStrip(),
        model,
        map: wordMap({ focus: 'return', near: ['refund', 'exchange', 'delivery', 'coupon'], lines: [lineTo('return', 'refund'), lineTo('return', 'exchange'), lineTo('return', 'delivery'), lineTo('return', 'coupon')] }),
      },
      links: { read: readLink, lookup: lookupLink },
      flows: [],
    },
  },
  {
    short: T('읽은 글에서', 'From what it read'),
    chapter: 'insight',
    title: T('자리는 읽은 글에서 정해졌어요', 'The spots came from what it read'),
    body: [
      T(
        '이 자리는 사람이 그려 넣지 않았어요. 모델은 많은 글을 읽으면서 다음 토큰을 맞히도록 배웠고, 그동안 숫자 목록도 함께 조정됐어요.',
        "No person drew these spots in. The model learned by reading a huge amount of text and trying to guess the next token, and the lists of numbers were adjusted along the way.",
      ),
      T(
        `그림의 카드처럼 "환불", "반품", "교환"은 같은 문장의 같은 빈칸에 들어가요. 이렇게 쓰이는 자리가 비슷한 말은 숫자 목록도 비슷해져서 지도에서 가까이 모여요. 모델이 어디서 그 많은 글을 읽었는지는 같은 모듈의 "어디서 배웠나"에서 봐요.`,
        `As the card shows, "refund," "return" and "exchange" all fit the same blank in the same sentence. Words used in similar spots end up with similar lists of numbers, so they gather close together on the map. Where the model read all that text is covered in "Where it learned," later in this module.`,
      ),
    ],
    forBuilders: T(
      '임베딩은 학습 중에 다음 토큰 예측의 손실(loss)을 줄이는 방향으로 다른 가중치와 함께 조정돼요. 따로 뜻을 가르치지 않아도 비슷한 문맥에 나오는 토큰끼리 가까워져요.',
      "Embeddings are trained along with the model's other weights to lower the next-token prediction loss. Nobody teaches meanings separately, and tokens that appear in similar contexts still end up close together.",
    ),
    changes: [
      T('- 거리 선', '- The distance lines'),
      T(`+ 빈칸 문장 카드: ${L('refund').ko} · ${L('return').ko} · ${L('exchange').ko}`, `+ Fill-in card: ${L('refund').en} · ${L('return').en} · ${L('exchange').en}`),
      T('~ 단어 지도: 세 점만 진하게', '~ The word map: only three dots stay dark'),
    ],
    metrics: wordChips('return'),
    scene: {
      entities: { window: windowStrip(), model, map: wordMap({ focus: 'return', near: ['refund', 'exchange'], dim: true }), blank: refundBlank },
      links: { read: readLink, lookup: lookupLink },
      flows: [],
    },
  },
  {
    short: T('알아들은 이유', 'Why it understood'),
    chapter: 'solution',
    title: T('그래서 "반품"을 알아들어요', 'That\'s why "return" worked'),
    body: [
      T(
        `이제 1단계의 질문을 다시 봐요. 모델은 "${ASK.ko}"를 읽고 "반품"의 숫자 목록을 꺼내요. 그림에서 읽은 토큰이 지도로 가고, "반품"과 "환불" 사이에 거리 ${D.refund}의 선이 생겨요.`,
        `Now take the question from step 1 again. The model reads "${ASK.en}" and looks up the list of numbers for "return." In the picture, the tokens it read travel to the map, and a line of distance ${D.refund} appears between "return" and "refund."`,
      ),
      T(
        `두 목록이 가까우니 모델은 "반품"을 "환불"과 비슷하게 다뤄요. 그래서 질문이 띠의 "${MARK_REFUND.ko}" 표시가 가리키는 환불 규정과 이어져요. 이것이 챗봇이 안내에 없는 말을 알아들은 이유 가운데 하나예요.`,
        `Because the two lists are close, the model handles "return" much like "refund." That ties the question to the refund rule the "${MARK_REFUND.en}" tag points to. It's one of the reasons the chatbot understood a word the notes don't use.`,
      ),
      T(
        '모델은 꺼낸 목록으로 계산을 이어 가고, 끝에서 다음 토큰 후보마다 확률을 매겨요. 챗봇이 그중 하나를 뽑아 이어 붙이기를 되풀이하면서 답이 한 토큰씩 길어져요.',
        'The model carries on computing from those lists and, at the end, gives each candidate for the next token a likelihood. The chatbot picks one at a time, and the answer grows again.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '목록을 꺼낸 뒤 계산이 어떻게 이어지는지는 다음 레슨 "문맥을 읽는 법"과 그다음 "층을 쌓으면"에서 봐요.',
        'How the computing goes on after the lookup is covered in the next lesson, "How it reads the words around a word," and the one after it, "What stacking layers does."',
      ),
    },
    changes: [
      T('- 빈칸 문장 카드', '- The fill-in card'),
      T('+ 휴대폰, 질문·답 말풍선(1단계와 같은 대화)', '+ The phone and the question and answer bubbles (the same chat as step 1)'),
      T(`+ 쇼핑몰 안내에 표시: ${MARK_REFUND.ko}`, `+ Tag on the shop notes: ${MARK_REFUND.en}`),
      T(`+ 거리 선: ${L('return').ko}–${L('refund').ko} ${D.refund}`, `+ Distance line: ${L('return').en}–${L('refund').en} ${D.refund}`),
      T('+ 읽은 토큰이 지도로, 모델 → 고객: 답을 다시 써요', '+ The tokens read travel to the map, and model → customer: the answer is written again'),
    ],
    metrics: wordChips('return'),
    scene: {
      entities: {
        phone,
        window: windowStrip({ mark: true }),
        model,
        map: wordMap({ focus: 'return', near: ['refund'], lines: [lineTo('return', 'refund')] }),
        ask: ask(),
        answer: reply({ live: { flow: 'write', from: 0 } }),
      },
      // 좁은 배치의 8단계는 띠 위의 표시와 휴대폰이 "한꺼번에 읽기" 이름의 자리를 막는다(2~7단계에서 이미 본 이름이고, 흐름이 같은 내용을 보여 준다)
      links: { read: readTallUnnamed, lookup: lookupLink, write: writeLink },
      flows: [readBurst(10), lookupBurst, writeStream],
    },
  },
  {
    short: T('직접 해 보기', 'Try it'),
    chapter: 'insight',
    title: T('단어를 골라 보세요', 'Pick a word'),
    body: [
      T(
        `그림 아래에서 보는 단어를 "반품", "택배", "신발", "할인" 가운데 하나로 바꿀 수 있어요. 고른 단어에서 가장 가까운 세 단어까지 선이 그어지고 이름 뒤에 거리가 붙어요. 위의 칩도 함께 바뀌어요.`,
        `Under the picture you can switch the word in focus between "return," "parcel," "shoes" and "discount." Lines run from the chosen word to its three nearest words, with each distance after the name, and the chips above change with it.`,
      ),
      T(
        `"반품", "택배", "신발"은 가장 가까운 두 단어가 같은 묶음에 있고 거리가 ${NINE.pairMax} 안쪽이에요. 셋째로 가까운 단어는 다른 묶음에 있어서 거리가 ${NINE.thirdMin} 이상이에요.`,
        `For "return," "parcel" and "shoes," the nearest two are in the same group and within ${NINE.pairMax}. The third comes from another group and is at least ${NINE.thirdMin} away.`,
      ),
      T(
        `"할인"과 가까운 단어는 ${distanceText(NEAR.discount[0].d)}만큼 떨어진 "${L(NEAR.discount[0].id).ko}" 하나예요. "${L(NEAR.discount[1].id).ko}"와 "${L(NEAR.discount[2].id).ko}"도 값에 관한 말이지만 ${distanceText(NEAR.discount[1].d)}, ${distanceText(NEAR.discount[2].d)}만큼 떨어져 있어요. 한 묶음 안에서도 더 가까운 짝이 있어요.`,
        `"Discount" is close only to "${L(NEAR.discount[0].id).en}," at ${distanceText(NEAR.discount[0].d)}. "${L(NEAR.discount[1].id).en}" and "${L(NEAR.discount[2].id).en}" are deal words too, yet sit ${distanceText(NEAR.discount[1].d)} and ${distanceText(NEAR.discount[2].d)} away. Even within one group, some pairs are closer than others.`,
      ),
    ],
    changes: [
      T('- 휴대폰, 말풍선 둘, 쇼핑몰 안내의 표시, 읽은 토큰과 답의 흐름', '- The phone, the two bubbles, the tag on the shop notes, and the tokens and answer in motion'),
      T('+ 직접 해 보기: 보는 단어', '+ Try it: word in focus'),
      T('~ 거리 선: 고른 단어에서 가까운 셋으로', '~ Distance lines: from the chosen word to its nearest three'),
    ],
    control: {
      type: 'choice',
      id: 'word',
      label: T('보는 단어', 'Word in focus'),
      options: CHOICES.map((value) => ({ value, label: L(value) })),
      initial: DEFAULT_WORD,
    },
    view: wordView,
    ...wordView(DEFAULT_WORD),
  },
  {
    short: T('반대말', 'Opposites'),
    chapter: 'tradeoff',
    title: T('반대말도 가까워요', 'Opposites sit close too'),
    body: [
      T(
        `이번에는 "무료"를 볼게요. 가장 가까운 단어는 "유료"이고, ${D.freePaid}만큼 떨어져 있어요. "반품"과 "환불" 사이(${D.refund})와 같은 거리예요.`,
        `Now look at "free." Its nearest word is "paid," at a distance of ${D.freePaid}, the same as the ${D.refund} between "return" and "refund."`,
      ),
      T(
        '두 말은 뜻이 반대인데도, 그림의 카드처럼 "배송비는 ___예요"의 같은 빈칸에 들어가요. 쓰이는 자리가 같으니 숫자 목록도 가까워졌어요.',
        'The two words mean opposite things, yet both fit the same blank, as the card shows: "___ shipping on every order." They\'re used in the same spot, so their lists of numbers ended up close.',
      ),
      T(
        '지도에서 가까운 두 말은 쓰이는 자리가 비슷할 뿐, 뜻까지 같지는 않아요. "무료"와 "유료"를 구별하려면 모델은 그 단어 앞뒤의 말을 함께 봐야 해요.',
        'So being close on the map means two words are used in similar spots. It says nothing about whether they share a meaning. To tell "free" from "paid," the model has to look at the words around them as well.',
      ),
    ],
    forBuilders: T(
      '반대말이 가까운 것은 임베딩에서 흔한 현상이에요. 같은 원리로 문장 전체의 임베딩을 만들어 검색에도 써요. 그때도 "환불 가능"과 "환불 불가"가 가깝게 나올 수 있어요("벡터 검색" 레슨).',
      'Opposites landing close together is common in embeddings. The same idea gives whole-sentence embeddings used for search, and there too "refundable" and "non-refundable" can come out close (the "Vector search" lesson).',
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T(`+ 거리 선: ${FREE_NEAR.map((n) => `${L(n.id).ko} ${distanceText(n.d)}`).join(' · ')}`, `+ Distance lines: ${FREE_NEAR.map((n) => `${q(n.id).en} ${distanceText(n.d)}`).join(' · ')}`),
      T(`+ 빈칸 문장 카드: ${L('free').ko} · ${L('paid').ko}`, `+ Fill-in card: ${q('free').en} · ${q('paid').en}`),
      T(`~ 보는 단어 ${q('free').ko} · 가까운 단어 ${q('paid').ko} · 거리 ${D.freePaid}`, `~ Word ${q('free').en} · nearest ${q('paid').en} · distance ${D.freePaid}`),
    ],
    metrics: wordChips('free'),
    scene: {
      entities: { window: windowStrip(), model, map: focusMap('free'), blank: shippingBlank },
      links: { read: readLink, lookup: lookupLink },
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('단어가 숫자가 되는 법', 'How words become numbers'),
    body: [
      T(
        `정리해 볼게요. 모델은 "반품"을 ${QUESTION_TOKENS.ko.numbers[1]}번 토큰으로 읽었고, 그 번호에는 "환불"과 어떤 관계인지가 담겨 있지 않았어요. 모델은 그 번호로 숫자 목록을 꺼냈고, 예시 지도에서 그 목록의 자리는 "환불"과 ${D.refund}만큼 가까웠어요.`,
        `To sum up, the model read "return" as token number ${QUESTION_TOKENS.en.numbers[1]}, and that number said nothing about how it relates to "refund." The model used it to look up a list of numbers, and on the sample map that list's spot sat ${D.refund} from "refund."`,
      ),
      T(
        `그 자리는 모델이 많은 글을 읽으며 배우는 동안 정해졌어요. 같은 자리에 쓰이는 말이 가까이 모였고, 그래서 모델은 "반품"을 "환불"과 비슷하게 다뤘어요. 다만 "무료"와 "유료"도 ${D.freePaid}만큼 가까워서, 가깝다는 것만으로는 뜻이 같은지 알 수 없어요.`,
        `That spot was set while the model learned from a huge amount of text. Words used in the same spots gathered close, so the model handled "return" much like "refund." Then again, "free" and "paid" are equally close, at ${D.freePaid}, so closeness alone can't tell you whether two words mean the same.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨은 "문맥을 읽는 법"이에요. "과일 세트에 배가 빠졌어요"의 배와 "많이 먹어서 배가 아파요"의 배는 다른 말이지만, 지도의 자리는 하나예요. 모델이 앞의 단어로 둘을 구별하는 방법을 봐요.',
        'The next lesson is "How it reads the words around a word." A "case" can be a case for a cracked phone or a case of water, yet the word has one spot on the map. The lesson shows how the model tells the two apart from the words before it.',
      ),
    },
    forBuilders: T(
      '첫 층의 임베딩은 문맥과 상관없이 토큰마다 하나예요. 층을 지나면서 앞뒤 토큰의 정보가 섞여 같은 토큰도 문장마다 다른 값이 돼요. 그리고 실제로는 긴 단어가 여러 토큰으로 나뉘어 토큰마다 목록이 따로 있어요.',
      "First-layer embeddings are one per token, whatever the context. As they pass through the layers, information from neighboring tokens mixes in, so the same token ends up with different values in different sentences. And in practice, longer words split into several tokens, each with its own list.",
    ),
    changes: [
      T('- 띠, 빈칸 문장 카드, 거리 선', '- The strip, the fill-in card and the distance lines'),
      T(
        `+ 요약표: 토큰 번호 구별용일 뿐 · ${L('return').ko}–${L('refund').ko} ${D.refund} · 자리를 정한 것 읽은 글 · ${L('free').ko}–${L('paid').ko} ${D.freePaid}`,
        `+ Panel: token number a label only · ${L('return').en}–${L('refund').en} ${D.refund} · what set the spots text it read · ${q('free').en}–${q('paid').en} ${D.freePaid}`,
      ),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({}),
    scene: {
      // 넓은 배치에서 요약표가 띠(와 그 범례)의 자리인 왼쪽 위에 들어가므로 띠는 뺀다
      entities: { model, map: wordMap(), recap },
      links: { lookup: lookupLink },
      flows: [],
    },
  },
]

export const wordsAsNumbers: Lesson = {
  id: 'words-as-numbers',
  title: T('단어가 숫자가 되는 법', 'How words become numbers'),
  summary: T(
    '모델이 토큰마다 꺼내는 숫자 목록을 지도 위의 자리로 보고, 안내에 없는 말을 챗봇이 알아듣는 이유를 찾아봐요.',
    "See each token's list of numbers as a spot on a map, and find out why the chatbot understands a word the notes don't use.",
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 보는 단어, 가까운 단어, 거리(390 화면에서 세 칩이 한 줄에 들도록 칩 이름은 짧게 쓴다)
  metrics: [
    { id: 'word', label: T('보는 단어', 'Word'), icon: 'focus' },
    { id: 'nearest', label: T('가까운 단어', 'Nearest'), icon: 'near' },
    { id: 'distance', label: T('거리', 'Distance'), icon: 'ruler' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('토큰 번호만으로는 뜻이 가까운지 알 수 없다는 것을 알아요', "Know that token numbers alone can't show which words are alike"), step: 2 },
    { text: T('토큰마다 있는 숫자 목록을 지도 위의 자리로 볼 수 있어요', "See each token's list of numbers as a spot on a map"), step: 4 },
    { text: T('비슷하게 쓰이는 말이 가까이 있고, 가까운 정도를 거리로 잰다는 것을 알아요', 'Know that words used alike sit close, and that closeness is measured as distance'), step: 6 },
    { text: T('자리는 모델이 읽은 글에서 정해졌다는 것을 알아요', 'Know that the spots came from the text the model read'), step: 7 },
    { text: T('반대말도 가까운 이유를 말할 수 있어요', 'Explain why opposites can sit close'), step: 10 },
  ],
  steps,
}
