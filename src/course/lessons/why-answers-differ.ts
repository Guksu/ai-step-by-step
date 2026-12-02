// 3강 — 왜 매번 답이 다른가. 설계는 docs/lessons/03-why-answers-differ.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 1강과 같은 쇼핑몰이다. 이번에는 고객 두 명이 같은 시각에 똑같이 묻고, 챗봇의 답이 서로 다르다.
// 숫자는 견본이다. 모든 %·횟수는 lib/sampling.ts의 식 하나에서 나온다: 새 가능성 ∝ (원래 가능성)^(1 / 무작위 정도),
// 정수 %(숫자 자리는 0.5 단위)로 반올림하고 합이 100이 아니면 가장 큰 값을 맞춘다. 본문·칩·막대·셈판이 같은 값을 쓴다.
// 그림은 "모델은 가능성을 매기고, 뽑기가 그중 하나를 정하며, 첫 토큰이 갈리면 답이 갈린다"를 말해야 한다.
import type { BarItem, BarPick, BarsEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripSegment, Text } from '../../engine/types'
import {
  ASK,
  bubble,
  keepTop,
  metricsOf,
  model as shopModel,
  modelGhost as shopModelGhost,
  percentText,
  QUESTION,
  readBurst,
  readLink as shopReadLink,
  reshape,
  roundPercents,
  segment,
  SHOP_AT,
  SHOP_NOTES,
  strip,
  T,
  tally,
  WINDOW_NAME,
} from '../lib'
import type { Lesson, Metrics, Step } from '../types'

// ── 숫자(견본, 설계 3절) ──────────────────────────────────

/** 무작위 정도. 기본은 1.0 — 모델이 매긴 가능성 그대로 뽑는다 */
export const RANDOMNESS = [0, 0.5, 1, 1.5]
const DEFAULT_R = 1

/** 첫 토큰의 후보(1강 5단계와 같다). 순서는 가능성이 큰 것부터 */
const FIRST_LABELS: Text[] = [T('받은', 'You'), T('상품', 'Yes'), T('구매', 'Items'), T('7일', 'Our'), T('환불', 'Sure')]
export const FIRST_P = [0.46, 0.18, 0.14, 0.12, 0.1]

/** 숫자 자리의 후보("받은 날부터 " 다음). "7"만 쇼핑몰 안내의 규정과 맞는다 */
const DIGIT_LABELS: Text[] = [T('7', '7'), T('14', '14'), T('3', '3'), T('30', '30')]
export const DIGIT_P = [0.97, 0.015, 0.01, 0.005]
/** 숫자 자리는 1% 아래의 후보가 있어 0.5 단위로 반올림한다(1.0에서 97 · 1.5 · 1 · 0.5) */
const DIGIT_STEP = 0.5

/** 잘라 내기: 위에서부터 더해 이 %에 닿을 때까지만 남긴다 */
export const CUT_UNTIL = 90

/** 두 고객 모두 대화를 막 시작했다 — 모델이 받는 글은 쇼핑몰 안내 + 질문뿐이고, 두 고객에게 똑같다(두 언어 모두 829) */
export const INPUT = { ko: SHOP_NOTES.ko + QUESTION.ko, en: SHOP_NOTES.en + QUESTION.en }

/** 무작위 정도 r에서 후보의 가능성(0~1)과 반올림한 %(한 곳에서 셈한다) */
export const firstAt = (r: number) => {
  const p = reshape({ probs: FIRST_P, randomness: r })
  return { p, pct: roundPercents({ values: p }) }
}
export const digitAt = (r: number) => {
  const p = reshape({ probs: DIGIT_P, randomness: r })
  return { p, pct: roundPercents({ values: p, step: DIGIT_STEP }) }
}
/** 틀린 숫자가 나올 가능성(%): "7"이 아닌 후보의 합. cut이면 잘라 내고 남은 후보끼리 다시 나눈 값 */
export const wrongAt = ({ r, cut = false }: { r: number; cut?: boolean }) => {
  const { pct } = digitAt(r)
  if (!cut) return pct.slice(1).reduce((a, b) => a + b, 0)
  const keep = keepTop({ percents: pct, until: CUT_UNTIL })
  const kept = pct.filter((_, i) => keep[i])
  const wrong = pct.filter((_, i) => keep[i] && i > 0).reduce((a, b) => a + b, 0)
  return Math.round((wrong / kept.reduce((a, b) => a + b, 0)) * 1000) / 10
}
/** 100번 물으면: 그 후보로 시작하는 답의 수 */
export const tallyAt = (r: number) => tally({ percents: firstAt(r).pct })

const pctOf = (n: number) => `${n}%`
/** 무작위 정도의 글자: 0 · 0.5 · 1.0 · 1.5 */
export const rText = (r: number) => (Number.isInteger(r) && r > 0 ? r.toFixed(1) : String(r))

// 본문에 쓰는 수(모두 위의 식에서)
const F = { at05: firstAt(0.5).pct, at1: firstAt(1).pct, at15: firstAt(1.5).pct, at0: firstAt(0).pct }
const D = { at1: digitAt(1).pct, at15: digitAt(1.5).pct }
const WRONG15 = wrongAt({ r: 1.5 })
const WRONG1_CUT = wrongAt({ r: 1, cut: true })
const WRONG15_CUT = wrongAt({ r: 1.5, cut: true })
const T100 = { at0: tallyAt(0)[0], at05: tallyAt(0.5)[0], at1: tallyAt(1)[0], at15: tallyAt(1.5)[0] }

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'randomness' | 'top' | 'picked' | 'wrong'

const chips = ({ values, bad = [] }: { values: Partial<Record<ChipId, Text>>; bad?: ChipId[] }): Metrics =>
  metricsOf({ values: { randomness: values.randomness, top: values.top, picked: values.picked, wrong: values.wrong }, bad })

const topChip = ({ labels, pct }: { labels: Text[]; pct: number[] }) => T(`${labels[0].ko} ${pctOf(pct[0])}`, `${labels[0].en} ${pctOf(pct[0])}`)
const rChip = (r: number) => T(rText(r), rText(r))
const wrongChip = (n: number) => T(pctOf(n), pctOf(n))
/** 1등 후보는 무작위 정도와 상관없이 같은 후보다(순서가 바뀌지 않는다) */
const firstTop = (r: number) => topChip({ labels: FIRST_LABELS, pct: firstAt(r).pct })
/** 숫자 자리의 1등은 따옴표로 — "7 88%"는 수 두 개로 읽힌다 */
const digitTop = (r: number) => topChip({ labels: DIGIT_LABELS.map((l) => T(`"${l.ko}"`, `"${l.en}"`)), pct: digitAt(r).pct })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행].
// 넓은 배치: 띠(위, 모델 바로 뒤) · 모델(가운데) · 고객 A(왼쪽) · 고객 B(왼쪽 앞). 모델에서 두 휴대폰으로 가는 쓰기 선이 갈라진다.
//   카드는 모두 오른쪽 한 열(범례 아래) — 그림이 왼쪽을 다 쓰므로 맞춤이 1강보다 줄지 않는다(822 → 0.8, 662 → 0.74).
// 좁은 배치: 띠(위) · 고객 A(왼쪽) · 모델(오른쪽) · 고객 B(그 사이 앞). 카드는 아래 줄 — 후보 막대 왼쪽, 셈판·말풍선 오른쪽.
//   휴대폰 둘을 옆으로 세우면 무대 폭이, 위아래로 세우면 무대 높이가 모자라서 B를 A의 이름 알약 오른쪽 앞에 둔다(이름 알약은 짧은 이름 "A"·"B")

const AT: Record<string, Placement> = {
  window: { wide: [-60, 55], tall: SHOP_AT.window.tall },
  legend: SHOP_AT.legend,
  model: { wide: [250, 250], tall: SHOP_AT.model.tall },
  phoneA: { wide: [-40, 230], tall: [-150, 166] },
  phoneB: { wide: [170, 540], tall: [80, 270] },
  // 카드는 넓은 배치에서 오른쪽 한 열(범례 아래), 좁은 배치에서 아래 줄
  askA: { wide: [7.6, 1.0], tall: [0.12, 8.0] },
  ansA: { wide: [7.6, 1.8], tall: [0.12, 9.9] },
  askB: { wide: [7.6, 3.1], tall: [3.05, 8.0] },
  ansB: { wide: [7.6, 3.9], tall: [3.05, 9.9] },
  outA: { wide: [7.6, 3.6], tall: [3.45, 8.0] },
  outB: { wide: [7.6, 4.6], tall: [3.45, 9.9] },
  next: { wide: [7.6, 1.0], tall: [0.12, 9.9] },
  tally: { wide: [7.6, 1.0], tall: [3.45, 9.9] },
  digit: { wide: [7.6, 1.0], tall: [0.12, 9.9] },
  wrongAnswer: { wide: [7.6, 4.2], tall: [3.45, 9.9] },
  low: { wide: [7.6, 1.0], tall: [0.12, 9.9] },
  high: { wide: [7.6, 2.8], tall: [3.05, 9.9] },
  recap: { wide: [7.6, 1.0], tall: [0.12, 9.9] },
}

// ── 부품(id는 단계 사이에 유지한다) ────────────────────────

const WHO = { A: T('A', 'A'), B: T('B', 'B') }
const CUSTOMER_A = T('고객 A', 'Customer A')
const CUSTOMER_B = T('고객 B', 'Customer B')
const phoneA: DeviceEntity = { kind: 'device', label: CUSTOMER_A, shortLabel: WHO.A, at: AT.phoneA }
const phoneB: DeviceEntity = { kind: 'device', label: CUSTOMER_B, shortLabel: WHO.B, at: AT.phoneB }
const model = { ...shopModel, at: AT.model }
const modelGhost = { ...shopModelGhost, at: AT.model }

/** 두 고객이 받은 답. A는 "받은", B는 "상품"으로 시작한다(두 답 모두 쇼핑몰 안내의 7일) */
export const ANSWER_A = T('받은 날부터 7일 안에 신청하면 돼요.', 'You can return them within 7 days.')
export const ANSWER_B = T('상품을 받으신 뒤 7일까지 환불할 수 있어요.', 'Yes, you have 7 days from delivery to return them.')
/** 7단계: 무작위 1.5에서 숫자 자리가 "14"로 뽑힌 답. "받은 날부터"(영어 "You can return them within")까지는 이미 썼다 */
export const ANSWER_14 = T('받은 날부터 14일 안에 신청하면 돼요.', 'You can return them within 14 days.')
/** 그 앞까지 이미 쓴 낱말 수 — 말풍선은 여기서부터 늘어난다 */
const WRITTEN_BEFORE_NUMBER = { ko: 2, en: 5 }

const ask = ({ name, at }: { name: Text; at: Placement }) => bubble({ from: 'user', name, text: ASK, maxWidth: { wide: 230, tall: 158 }, at })
const reply = ({ name, text, at, live, tone, maxLines }: { name: Text; text: Text; at: Placement; live?: BubbleEntity['live']; tone?: 'bad'; maxLines?: number }): BubbleEntity =>
  bubble({ from: 'ai', name, text, live, maxWidth: { wide: 250, tall: 158 }, at, ...(tone ? { tone } : {}), ...(maxLines ? { maxLines } : {}) })

const TO_A = T('챗봇 → 고객 A', 'Chatbot → A')
const TO_B = T('챗봇 → 고객 B', 'Chatbot → B')

const seg = {
  // 7단계: 쇼핑몰 안내에 적힌 규정을 표시로 보인다 — 챗봇의 "14일"과 견줄 수 있게
  notes: ({ mark = false }: { mark?: boolean } = {}): StripSegment =>
    segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SHOP_NOTES, role: 'system', ...(mark ? { mark: T('7일', '7 days') } : {}) }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: QUESTION, role: 'user' }),
}

/** 띠의 바닥 길이. 넓은 배치는 1강(340)보다 짧다 — 오른쪽 열에 후보 막대·셈판·범례가 들어갈 자리를 둔다 */
const STRIP_WIDTH = { wide: 240, tall: 200 }

/** 띠: 창 없음. 제목은 "모델이 받는 글 · 829토큰"(2강부터 본문이 토큰을 쓴다) */
const windowStrip = ({ ghost = false, mark = false }: { ghost?: boolean; mark?: boolean } = {}) =>
  strip({ name: WINDOW_NAME, segments: [seg.notes({ mark }), seg.question()], at: AT.window, legendAt: AT.legend, width: STRIP_WIDTH, ghost, unit: T('토큰', ' tokens') })

const NEXT_TITLE = T('다음 토큰 후보', 'Next token options')
const DIGIT_TITLE = T('숫자 자리 후보', 'Number options')
const TALLY_TITLE = T('100번 물으면', 'Asked 100 times')

/**
 * 가능성 막대 한 벌: 막대 길이와 글자는 반올림 규칙을 거친 같은 값(100%가 꽉 찬다) — 본문·칩·셈판과 어긋나지 않게.
 * "거의 100%"인지는 반올림 전의 값으로 가린다
 */
const items = ({ labels, p, pct, cut }: { labels: Text[]; p: number[]; pct: number[]; cut?: boolean[] }): BarItem[] =>
  labels.map((label, i) => ({ label, p: pct[i] / 100, text: percentText({ value: p[i], rounded: pct[i] }), ...(cut && !cut[i] ? { cut: true as const } : {}) }))

const firstBars = ({ r, picks, picked }: { r: number; picks?: BarPick[]; picked?: number }): BarsEntity => {
  const { p, pct } = firstAt(r)
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title: NEXT_TITLE,
    items: items({ labels: FIRST_LABELS, p, pct }),
    ...(picks ? { picks } : {}),
    ...(picked !== undefined ? { picked } : {}),
    at: AT.next,
  }
}

const digitBars = ({ r, cut = false, landing }: { r: number; cut?: boolean; landing: number }): BarsEntity => {
  const { p, pct } = digitAt(r)
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title: DIGIT_TITLE,
    items: items({ labels: DIGIT_LABELS, p, pct, cut: cut ? keepTop({ percents: pct, until: CUT_UNTIL }) : undefined }),
    picks: [{ index: landing, spin: true }],
    at: AT.digit,
  }
}

/** 셈판: 100번 물으면 그 후보로 시작하는 답이 몇 번쯤인가(막대 칸을 10칸으로 나눈다) */
const tallyCard = (r: number): BarsEntity => {
  const counts = tallyAt(r)
  return {
    kind: 'bars',
    role: 'model',
    scale: 'whole',
    ticks: 10,
    title: TALLY_TITLE,
    items: FIRST_LABELS.map((label, i) => ({ label, p: counts[i] / 100, text: T(`${counts[i]}번`, `${counts[i]}×`) })),
    at: AT.tally,
  }
}

/** 9단계의 표: 무작위 정도의 값(줄) · 그러면 생기는 일(아래 글, 줄바꿈된다). 좁은 배치에서 둘이 나란히 놓인다 */
const jobCard = ({ title, value, note, at }: { title: Text; value: Text; note: Text; at: Placement }): PanelEntity => ({
  kind: 'panel',
  title,
  lines: [{ label: T('무작위 정도', 'Randomness'), value, strong: true }],
  note,
  width: { wide: 250, tall: 160 },
  at,
})

const SLOGANS = T('"봄맞이 운동화 10% 할인" · "새 신발로 봄 마중하세요"', '"10% off sneakers for spring" · "Step into spring in new shoes"')

// 정산표의 값 칸은 고정폭 글꼴이라 띄어쓰기가 넓다 — 값은 띄어쓰기 없는 짧은 글자만 쓰고 설명은 아래 글자 줄에 둔다
const recap: PanelEntity = {
  kind: 'panel',
  title: T('답이 달라지는 까닭', 'Why the answers differ'),
  lines: [
    {
      label: T('모델: 가능성 매기기', 'Model: scoring'),
      value: T('같음', 'same'),
      detail: T(`두 고객 모두 받은 ${pctOf(F.at1[0])} · 상품 ${pctOf(F.at1[1])}`, `Both: You ${pctOf(F.at1[0])} · Yes ${pctOf(F.at1[1])}`),
    },
    {
      label: T('뽑기 → 갈라짐', 'Pick → split'),
      value: T('다름', 'differs'),
      detail: T('A는 받은, B는 상품 · 두 답 모두 7일', 'A: You, B: Yes · both say 7 days'),
    },
    {
      label: T('틀린 숫자 막기', 'Wrong numbers'),
      value: T(`${pctOf(WRONG15)}→${pctOf(WRONG1_CUT)}`, `${pctOf(WRONG15)}→${pctOf(WRONG1_CUT)}`),
      detail: T('무작위 정도 낮추기 · 잘라 내기', 'Lower the randomness · cut off'),
    },
  ],
  width: { wide: 290, tall: 330 },
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/** 띠가 모델 바로 뒤(위)에 있다 — 띠의 앞쪽 지붕에서 나가야 건너가는 선이 비스듬히 보인다(가운데서 나가면 곧게 내리꽂힌다) */
const readLink: Link = { ...shopReadLink(), fromAnchor: { wide: { roof: 0.84 }, tall: { roof: 0.84 } }, toAnchor: { roof: 0.5 } }

/** 모델에서 고객 A로: 모델 왼쪽 변에서 A의 오른쪽 변으로 곧게(모델 앞쪽에 가깝게 나가야 모델 몸에 덜 가린다) */
const writeA: Link = {
  from: 'model',
  to: 'phoneA',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'left', at: 0.9 } },
  toAnchor: { wide: 'right', tall: 'right' },
  label: T('A에게', 'to A'),
}
/** 모델에서 고객 B로: 모델 앞 변에서 내려가 B의 오른쪽 변으로(ㄱ자). A로 가는 선과 모델에서 갈라진다 */
const writeB: Link = {
  from: 'model',
  to: 'phoneB',
  fromAnchor: { wide: { side: 'bottom', at: 0.3 }, tall: { side: 'bottom', at: 0.85 } },
  toAnchor: { wide: 'right', tall: 'right' },
  label: T('B에게', 'to B'),
}

/** 답 토큰이 하나씩. 뽑기가 멈춘 뒤에 흐른다(글이 그림보다 앞서지 않게) */
const PICK_DONE = 1.6
const writeStream = (id: 'writeA' | 'writeB'): Flow => ({ id, route: [id], kind: 'token', mode: 'stream', rate: 2, delay: PICK_DONE })

// ── 6단계: 무작위 정도 조절 막대 ───────────────────────────

const rAt = (v: number | boolean | string) => {
  const n = typeof v === 'number' ? v : DEFAULT_R
  return RANDOMNESS.reduce((best, r) => (Math.abs(r - n) < Math.abs(best - n) ? r : best), RANDOMNESS[0])
}

const randomnessView = (value: number | boolean | string) => {
  const r = rAt(value)
  const scene: Scene = {
    // 뽑을 후보는 늘 1등이다(어느 값에서나 1등은 "받은") — 이 단계는 막대의 모양과 셈판을 본다
    entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r, picked: 0 }), tally: tallyCard(r) },
    links: { read: readLink },
    flows: [],
  }
  return { scene, metrics: chips({ values: { randomness: rChip(r), top: firstTop(r) } }) }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('다른 답', 'Two answers'),
    chapter: 'problem',
    title: T('똑같이 물었는데 답이 달라요', 'Same question, different answers'),
    body: [
      T(
        '지난 레슨들의 그 쇼핑몰이에요. 같은 시각에 고객 두 명이 챗봇에게 똑같이 <b>"운동화 환불 며칠까지 돼요?"</b>라고 물었어요. 그림의 고객 A와 고객 B예요. 두 사람 모두 챗봇과 대화를 막 시작한 참이었어요.',
        'Back to the same online shop. At the same moment, two customers asked the chatbot the very same question, <b>"How many days do I have to return sneakers?"</b> They\'re customer A and customer B in the picture, and both had only begun chatting with the bot.',
      ),
      T(
        `그런데 두 사람이 받은 답은 서로 달랐어요. 고객 A에게는 <b>"${ANSWER_A.ko}"</b>라는 답이, 고객 B에게는 <b>"${ANSWER_B.ko}"</b>라는 답이 갔어요. 기한은 둘 다 7일이라 뜻은 같고 말만 달라요.`,
        `The answers they got weren't the same. Customer A got <b>"${ANSWER_A.en}"</b> Customer B got <b>"${ANSWER_B.en}"</b> Both say 7 days, so they mean the same thing in different words.`,
      ),
      T(
        '대화 기록을 살펴보던 쇼핑몰 운영자는 이 차이를 보고 챗봇이 고장 난 줄 알고 걱정했어요. 이 레슨에서는 같은 질문에 답이 왜 달라지는지, 그래도 괜찮은지 알아봐요. 그림에서 점선으로 그린 부분은 뒤에서 차례로 나와요.',
        "The shop owner noticed the difference while reading the chat logs and worried that the chatbot was broken. This lesson looks at why the same question gets different answers, and whether that's a problem. The dotted outlines in the picture are parts that show up in later steps.",
      ),
    ],
    changes: [
      T('+ 고객 A와 고객 B의 휴대폰', "+ Customer A's and customer B's phones"),
      T('+ 같은 질문 둘: "운동화 환불 며칠까지 돼요?"', '+ The same question twice: "How many days do I have to return sneakers?"'),
      T('+ 서로 다른 답 둘', '+ Two different answers'),
      T('+ 앞으로 나올 자리(점선): 띠 · 모델', '+ Dotted outlines of what comes next: the strip · model'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip({ ghost: true }),
        model: modelGhost,
        askA: ask({ name: CUSTOMER_A, at: AT.askA }),
        ansA: reply({ name: TO_A, text: ANSWER_A, at: AT.ansA }),
        askB: ask({ name: CUSTOMER_B, at: AT.askB }),
        ansB: reply({ name: TO_B, text: ANSWER_B, at: AT.ansB }),
      },
      links: {},
      flows: [],
    },
  },
  {
    short: T('다시 보기', 'Look back'),
    chapter: 'setup',
    title: T('모델은 후보마다 가능성을 매겨요', 'The model scores every candidate'),
    body: [
      T(
        `챗봇은 고객의 질문을 쇼핑몰 안내 끝에 붙여 모델에게 보내요. 두 고객 모두 지난 대화가 없으니, 모델이 받는 글은 쇼핑몰 안내 ${SHOP_NOTES.ko}토큰에 질문 ${QUESTION.ko}토큰을 더한 ${INPUT.ko}토큰이에요. 토큰은 지난 레슨들에서 본, 모델이 글을 읽고 쓰는 조각이에요. 두 고객에게 이 글은 똑같아요.`,
        `The chatbot puts the customer's question at the end of the shop notes and sends it to the model. Neither customer had any past chat, so the model input is ${SHOP_NOTES.en} tokens of shop notes plus an ${QUESTION.en}-token question, ${INPUT.en} tokens in all. Tokens, as in the earlier lessons, are the small pieces of text the model reads and writes. The input is exactly the same for both customers.`,
      ),
      T(
        `모델은 이 글을 한꺼번에 읽고, 다음에 올 토큰의 후보마다 가능성을 매겨요. 첫 레슨에서 본 장면이에요. 그림의 후보 막대에서 <span class="term">1등 후보</span>는 ${pctOf(F.at1[0])}인 "받은" 토큰이고, 그다음은 ${pctOf(F.at1[1])}인 "상품" 토큰이에요.`,
        `The model reads it all at once and gives each candidate for the next token a likelihood, the scene you saw in lesson 1. In the bars, the <span class="term">top candidate</span> is "You" at ${pctOf(F.at1[0])}, followed by "Yes" at ${pctOf(F.at1[1])}.`,
      ),
      T(
        '두 고객의 글이 같으니 모델이 매긴 가능성도 같아요. 답이 갈린 까닭은 그다음 일에 있어요.',
        'Same input, same likelihoods for both customers. The reason the answers split lies in what happens next.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '후보와 가능성은 설명을 위한 견본이에요. 실제 가능성은 모델과 글마다 달라요.',
        'The candidates and likelihoods here are examples. Real ones vary with the model and the text.',
      ),
    },
    forBuilders: T(
      '모델이 내는 것은 어휘 전체(수만 개 토큰)에 대한 확률 분포예요. 그림은 위의 다섯만 그리고 그 다섯의 합을 100%로 맞췄어요.',
      'The model outputs a probability distribution over its whole vocabulary, tens of thousands of tokens. The picture shows only the top five and scales them to add up to 100%.',
    ),
    changes: [
      T('- 말풍선 넷', '- The four bubbles'),
      T(`+ 띠(모델이 받는 글): 쇼핑몰 안내 ${SHOP_NOTES.ko} · 질문 ${QUESTION.ko}`, `+ The strip (model input): shop notes ${SHOP_NOTES.en} · question ${QUESTION.en}`),
      T('+ 모델, 띠 → 모델: 한꺼번에 읽기', '+ Model, and strip → model: read all at once'),
      T('+ 다음 토큰 후보 5개', '+ 5 next-token candidates'),
      T(`~ 1등 후보 받은 ${pctOf(F.at1[0])}`, `~ Top candidate You ${pctOf(F.at1[0])}`),
    ],
    metrics: chips({ values: { top: firstTop(DEFAULT_R) } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: DEFAULT_R }) },
      links: { read: readLink },
      flows: [readBurst(14)],
    },
  },
  {
    short: T('뽑기', 'Pick'),
    chapter: 'technique',
    title: T('가능성대로 하나를 뽑아요', 'One candidate is picked by chance'),
    body: [
      T(
        '첫 레슨에서는 "받은" 토큰이 가장 높아서 모델이 그 토큰을 골랐다고 했고, 모델이 늘 가장 높은 후보를 고르지는 않는다고도 했어요. 이 레슨에서는 그 일을 둘로 나눠 볼게요. 모델이 하는 일은 후보마다 가능성을 매기는 데까지이고, 그중 어느 후보를 답에 쓸지는 챗봇의 뽑는 방법이 따로 정해요.',
        'Lesson 1 said the model picked "You" because it came out highest, and also that it doesn\'t always pick the top candidate. This lesson splits that job in two. The model\'s part ends at giving each candidate a likelihood. Which candidate goes into the answer is decided separately, by the way the chatbot picks.',
      ),
      T(
        `대부분의 챗봇은 늘 1등 후보만 쓰지 않고, 매긴 가능성대로 하나를 <span class="term">뽑아요</span>. 그러면 ${pctOf(F.at1[0])}짜리 후보는 100번 중 ${F.at1[0]}번쯤 뽑히고, ${pctOf(F.at1[1])}짜리 "상품" 토큰도 100번 중 ${F.at1[1]}번쯤은 뽑혀요.`,
        `Most chatbots don't always take the top one. They <span class="term">pick</span> one at random, weighted by the likelihoods. A ${pctOf(F.at1[0])} candidate gets picked about ${F.at1[0]} times in 100, and "Yes," at ${pctOf(F.at1[1])}, still gets picked about ${F.at1[1]} times in 100.`,
      ),
      T(
        '그림에서 보라색 테두리가 후보들 위를 오르내리다 한 줄에 멈추는 장면이 그 뽑기예요. 고객 A의 답을 쓸 때는 "받은" 토큰에 멈췄고, 이 토큰이 고객 A가 받은 답의 첫 토큰이 됐어요.',
        'In the picture, the purple highlight running up and down the candidates and stopping on one row is that pick. For customer A\'s answer it stopped on "You," which became the first token of A\'s answer.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델은 가능성을 매기고, 뽑기가 그중 하나를 정해요.', 'The model scores the candidates, and the pick chooses one of them.'),
    },
    forBuilders: T(
      '가능성대로 뽑는 것을 샘플링(sampling), 늘 1등만 쓰는 것을 그리디 디코딩(greedy decoding)이라고 해요. 채팅 서비스는 대개 샘플링을 기본으로 써요.',
      'Picking by likelihood is called sampling. Always taking the top token is greedy decoding. Chat products usually sample by default.',
    ),
    changes: [T('+ 뽑기 테두리: 후보 위를 오가다 "받은"에 멈춰요', '+ The highlight: runs over the candidates and stops on "You"'), T('~ 뽑은 토큰 받은(고객 A)', '~ Picked token You (customer A)')],
    metrics: chips({ values: { top: firstTop(DEFAULT_R), picked: T('받은(A)', 'You(A)') } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: DEFAULT_R, picks: [{ index: 0, who: WHO.A, spin: true }] }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('갈라짐', 'Branch'),
    chapter: 'insight',
    title: T('첫 토큰이 다르면 답이 갈라져요', 'A different first token, a different answer'),
    body: [
      T(
        `고객 B의 질문에도 모델은 같은 글을 받아 같은 가능성을 매겼어요. 하지만 이번 뽑기는 ${pctOf(F.at1[1])}짜리 "상품" 토큰에 멈췄어요. 그림의 후보 막대에서 A 표시는 "받은" 토큰에, B 표시는 "상품" 토큰에 있어요.`,
        `For customer B's question the model got the same input and gave the same likelihoods. This time, though, the pick stopped on "Yes," the ${pctOf(F.at1[1])} candidate. In the bars, the A tag sits on "You" and the B tag on "Yes."`,
      ),
      T(
        '뽑힌 토큰은 모델이 받는 글 끝에 붙고, 모델은 늘어난 글을 다시 읽어 그다음 토큰을 뽑아요. 첫 레슨에서 본 한 바퀴예요. 첫 토큰이 다르면 끝에 붙는 글이 다르니 그다음 후보와 가능성도 달라져요. 그래서 두 답은 첫 토큰부터 다른 길로 갈라져요.',
        'The picked token goes on the end of the model input, and the model reads the longer text again to pick the next token. That\'s the loop from lesson 1. With a different first token, a different text goes on the end, so the next candidates and their likelihoods change too. From the first token on, the two answers go their own ways.',
      ),
      T(
        '그림에서는 모델이 두 휴대폰으로 답 토큰을 따로 보내요. 그래도 두 답 모두 쇼핑몰 안내에 적힌 7일을 따랐으니 뜻은 같아요. 운영자가 본 차이는 고장 때문이 아니었어요.',
        "In the picture, the model sends answer tokens to the two phones separately. Both answers still follow the 7 days written in the shop notes, so they mean the same thing. The difference the shop owner saw wasn't a fault.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('뽑기는 토큰마다 일어나요. 앞에서 하나만 달라져도 그 뒤가 모두 달라질 수 있어요.', 'A pick happens for every token. One early difference can change everything after it.'),
    },
    forBuilders: T(
      '같은 요청을 다시 보내면 샘플링도 다시 하므로 응답이 달라져요. 테스트처럼 같은 결과가 필요하면 temperature를 낮추고, seed를 받는 API라면 seed를 고정하세요.',
      'Send the same request again and it is sampled again, so the response changes. When you need repeatable output, as in tests, lower the temperature and fix the seed if the API accepts one.',
    ),
    changes: [
      T('+ 뽑기 테두리 B: "상품"에 멈춰요', '+ Highlight B: stops on "Yes"'),
      T('+ 모델 → 고객 A·B: 답 토큰이 따로', '+ Model → customers A and B: answer tokens, separately'),
      T('+ 답 말풍선 A·B: 한 토큰씩 늘어나요', '+ Answer bubbles A and B: grow one token at a time'),
      T('~ 뽑은 토큰 A 받은 · B 상품', '~ Picked tokens A: You · B: Yes'),
    ],
    metrics: chips({ values: { top: firstTop(DEFAULT_R), picked: T('받은(A)·상품(B)', 'You(A)·Yes(B)') } }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip(),
        model,
        next: firstBars({ r: DEFAULT_R, picks: [{ index: 0, who: WHO.A }, { index: 1, who: WHO.B, spin: true }] }),
        outA: reply({ name: TO_A, text: ANSWER_A, at: AT.outA, live: { flow: 'writeA', from: 0 }, maxLines: 2 }),
        outB: reply({ name: TO_B, text: ANSWER_B, at: AT.outB, live: { flow: 'writeB', from: 0 }, maxLines: 2 }),
      },
      links: { read: readLink, writeA, writeB },
      flows: [writeStream('writeA'), writeStream('writeB')],
    },
  },
  {
    short: T('무작위 정도', 'Randomness'),
    chapter: 'technique',
    title: T('뽑는 방법은 조절할 수 있어요', 'The pick can be tuned'),
    body: [
      T(
        `뽑는 방법에는 조절할 수 있는 값이 있어요. 뽑기에 우연이 얼마나 끼어들지 정하는 값이라서, 이 강의에서는 <span class="term">무작위 정도</span>라고 부를게요. 지금까지 본 가능성은 무작위 정도가 ${rText(DEFAULT_R)}일 때의 값이에요.`,
        `The pick has a setting you can adjust. It controls how much chance goes into the pick, so this course calls it <span class="term">randomness</span>. The likelihoods so far were at a randomness of ${rText(DEFAULT_R)}.`,
      ),
      T(
        `무작위 정도를 0.5로 낮추면 높은 후보는 더 높아지고 낮은 후보는 더 낮아져요. 그림의 막대에서 "받은" 토큰은 ${pctOf(F.at1[0])}에서 ${pctOf(F.at05[0])}로 올랐고, "상품" 토큰은 ${pctOf(F.at1[1])}에서 ${pctOf(F.at05[1])}로 내려갔어요.`,
        `Lower the randomness to 0.5 and the high candidates get higher while the low ones get lower. In the bars, "You" rises from ${pctOf(F.at1[0])} to ${pctOf(F.at05[0])}, and "Yes" drops from ${pctOf(F.at1[1])} to ${pctOf(F.at05[1])}.`,
      ),
      T(
        '막대의 길이만 바뀌고 순서는 그대로예요. 1등은 여전히 "받은" 토큰이고, 낮은 후보도 뽑힐 수는 있지만 그 횟수가 줄어요.',
        'Only the lengths of the bars change, not their order. "You" is still on top, and the low candidates can still be picked, only less often.',
      ),
    ],
    callout: {
      kind: 'next',
      text: T('무작위 정도를 0까지 내리거나 1.5로 올리면 어떻게 되는지는 다음 단계에서 직접 바꿔 보며 봐요.', 'In the next step you can move it yourself, down to 0 or up to 1.5.'),
    },
    forBuilders: T(
      '이 값이 temperature예요. 확률을 1/temperature 제곱한 뒤 합이 1이 되게 다시 나눠요. 기본값과 범위(0~1, 0~2 등)는 서비스마다 달라요.',
      'This setting is the temperature. Each probability is raised to the power 1/temperature, then everything is rescaled to add up to 1. Defaults and ranges (0–1, 0–2 and so on) vary by provider.',
    ),
    changes: [
      T('- 뽑기 테두리, 답 말풍선, 모델 → 고객 선', '- The highlights, the answer bubbles and the model → customer lines'),
      T(`~ 후보 막대: 무작위 정도 0.5의 모양(받은 ${pctOf(F.at05[0])})`, `~ The bars: the shape at randomness 0.5 (You ${pctOf(F.at05[0])})`),
      T(`~ 무작위 정도 0.5 · 1등 후보 받은 ${pctOf(F.at05[0])}`, `~ Randomness 0.5 · top candidate You ${pctOf(F.at05[0])}`),
    ],
    metrics: chips({ values: { randomness: rChip(0.5), top: firstTop(0.5) } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: 0.5 }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('만져 보기', 'Try it'),
    chapter: 'insight',
    title: T('무작위 정도를 바꿔 보세요', 'Change the randomness'),
    body: [
      T(
        '그림 아래의 무작위 정도 조절 막대를 움직여 보세요. 값은 0, 0.5, 1.0, 1.5 네 가지이고, 후보 막대와 새로 나온 <span class="term">셈판</span>이 함께 바뀌어요.',
        'Move the randomness slider under the picture. It has four settings, 0, 0.5, 1.0 and 1.5, and the bars and the new <span class="term">tally</span> change together.',
      ),
      T(
        `셈판은 같은 질문을 100번 물었을 때 답이 어느 토큰으로 몇 번쯤 시작하는지 보여 줘요. 가능성대로 뽑으니 횟수도 가능성을 따라가요. 무작위 정도 1.0에서는 100번 중 ${T100.at1}번쯤 "받은" 토큰으로 시작해요.`,
        `The tally shows roughly how many of 100 answers to the same question would start with each token. The picks follow the likelihoods, so the counts do too. At 1.0, about ${T100.at1} of the 100 start with "You."`,
      ),
      T(
        `0에서는 뽑기 없이 1등 후보만 써서 100번 모두 "받은" 토큰으로 시작하고, 늘 같은 답이 나와요. 0.5에서는 ${T100.at05}번, 1.5에서는 ${T100.at15}번으로 줄고 다른 토큰으로 시작하는 답이 늘어요. 어느 값에서나 1등은 "받은" 토큰이에요.`,
        `At 0 there's no chance involved. The top candidate is always used, all ${T100.at0} answers start with "You," and the answer is the same every time. At 0.5 it's ${T100.at05}, at 1.5 only ${T100.at15}, and more answers start with other tokens. At every setting, "You" stays on top.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('셈판의 수는 가능성에서 셈한 대략의 수예요. 실제로 100번 물으면 조금씩 다르게 나와요.', 'The tally is worked out from the likelihoods. Asking 100 times for real would give slightly different counts.'),
    },
    forBuilders: T(
      'temperature 0은 그리디 디코딩과 같아요. 다만 실제 서비스에서는 0이어도 아주 드물게 결과가 달라질 수 있어요(계산 순서, 여러 요청을 함께 처리하는 방식 등).',
      'Temperature 0 is the same as greedy decoding. Even so, real services can occasionally return different results at 0, because of things like the order of floating-point operations or how requests are batched together.',
    ),
    changes: [
      T('+ 셈판: 100번 물으면', '+ The tally: asked 100 times'),
      T('+ 만져 보기: 무작위 정도', '+ Try it: randomness'),
      T(`~ 무작위 정도 ${rText(DEFAULT_R)}(조절 막대로 바꿔요)`, `~ Randomness ${rText(DEFAULT_R)} (change it with the slider)`),
    ],
    control: {
      type: 'slider',
      id: 'randomness',
      label: T('무작위 정도', 'Randomness'),
      min: RANDOMNESS[0],
      max: RANDOMNESS[RANDOMNESS.length - 1],
      step: 0.5,
      initial: DEFAULT_R,
      format: (v) => {
        const r = rAt(v)
        const top = firstAt(r).pct[0]
        return T(`${rText(r)} · 받은 ${pctOf(top)}`, `${rText(r)} · You ${pctOf(top)}`)
      },
    },
    view: randomnessView,
    ...randomnessView(DEFAULT_R),
  },
  {
    short: T('엉뚱한 숫자', 'Wrong number'),
    chapter: 'problem',
    title: T('너무 크면 틀린 숫자가 나와요', 'Too much randomness, a wrong number'),
    body: [
      T(
        '무작위 정도를 1.5로 높이면 문제가 생길 수 있어요. 고객 A의 답이 "받은 날부터"까지 왔고, 이제 기한의 숫자를 뽑을 차례예요.',
        'Raising the randomness to 1.5 can cause trouble. Customer A\'s answer has reached "You can return them within," and the next pick is the number of days.',
      ),
      T(
        `쇼핑몰 안내에는 7일이라고 적혀 있어서, 무작위 정도 1.0에서는 "7" 토큰이 ${pctOf(D.at1[0])}예요. 1.5에서는 이 가능성이 ${pctOf(D.at15[0])}로 내려가고, "14"·"3"·"30" 같은 틀린 숫자가 모두 합쳐 ${pctOf(WRONG15)}가 돼요. 100번 중 ${WRONG15}번쯤은 틀린 숫자가 나와요.`,
        `The shop notes say 7 days, so at a randomness of 1.0 "7" is at ${pctOf(D.at1[0])}. At 1.5 it falls to ${pctOf(D.at15[0])}, and wrong numbers such as "14," "3" and "30" add up to ${pctOf(WRONG15)}. About ${WRONG15} answers in 100 would get the number wrong.`,
      ),
      T(
        `이번 뽑기는 ${pctOf(D.at15[1])}짜리 "14" 토큰에 멈췄어요. 그래서 챗봇은 "${ANSWER_14.ko}"라고 답했고, 띠의 쇼핑몰 안내에 적힌 7일과 다른 답이 고객에게 갔어요.`,
        `This time the pick stopped on "14," at ${pctOf(D.at15[1])}. So the chatbot replied, "${ANSWER_14.en}" The customer got an answer that doesn't match the 7 days in the shop notes on the strip.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '규정의 기한이나 수량처럼 정답이 하나인 자리에서 무작위 정도가 크면, 그럴듯하지만 틀린 답이 나올 수 있어요.',
        'Where there is only one right answer, like a deadline or a quantity in a policy, high randomness can produce an answer that sounds right but is wrong.',
      ),
    },
    forBuilders: T(
      '무작위가 크면 확률이 아주 낮은 토큰도 뽑혀요. 그림은 숫자 자리 후보를 넷만 그렸지만, 실제로는 수만 개의 토큰이 조금씩 확률을 나눠 가져서 틀린 토큰의 합이 이보다 클 수 있어요.',
      'With high randomness, even very unlikely tokens get picked. The picture shows only four candidates for the number, but in reality tens of thousands of tokens each hold a sliver of probability, so the total for wrong tokens can be larger than this.',
    ),
    changes: [
      T('- 셈판, 만져 보기(무작위 정도)', '- The tally, and Try it (randomness)'),
      T(`~ 후보 막대: 숫자 자리 후보 4개, 무작위 정도 1.5`, '~ The bars: 4 options for the number, randomness 1.5'),
      T('+ 뽑기 테두리: "14"에 멈춰요', '+ The highlight: stops on "14"'),
      T(`+ 답 말풍선: "${ANSWER_14.ko}"`, `+ Answer bubble: "${ANSWER_14.en}"`),
      T('+ 띠의 쇼핑몰 안내에 표시: 7일', '+ Tag on the shop notes in the strip: 7 days'),
      T(`~ 무작위 정도 1.5 · 틀린 숫자 가능성 ${pctOf(WRONG15)}`, `~ Randomness 1.5 · chance of a wrong number ${pctOf(WRONG15)}`),
    ],
    metrics: chips({
      values: { randomness: rChip(1.5), top: digitTop(1.5), picked: T('"14"', '"14"'), wrong: wrongChip(WRONG15) },
      bad: WRONG15 > 0 ? ['wrong'] : [],
    }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip({ mark: true }),
        model,
        digit: digitBars({ r: 1.5, landing: 1 }),
        wrongAnswer: reply({
          name: T('챗봇 · 틀린 답', 'Chatbot · wrong'),
          text: ANSWER_14,
          at: AT.wrongAnswer,
          live: { flow: 'writeA', from: WRITTEN_BEFORE_NUMBER },
          tone: 'bad',
        }),
      },
      links: { read: readLink, writeA },
      flows: [writeStream('writeA')],
    },
  },
  {
    short: T('잘라 내기', 'Cut off'),
    chapter: 'solution',
    title: T('낮은 후보는 아예 빼고 뽑아요', 'Leave the unlikely candidates out'),
    body: [
      T(
        '틀린 숫자를 막는 방법은 두 가지예요. 하나는 앞에서 본 대로 무작위 정도를 낮추는 방법이고, 다른 하나는 가능성이 아주 낮은 후보를 뽑기 전에 빼 두는 방법이에요. 이 강의에서는 뒤의 것을 <span class="term">잘라 내기</span>라고 부를게요.',
        'There are two ways to keep wrong numbers out. One is to lower the randomness, as you saw. The other is to remove the very unlikely candidates before the pick. This course calls that <span class="term">cutting off</span>.',
      ),
      T(
        `잘라 내기는 가능성이 큰 후보부터 차례로 더해 ${CUT_UNTIL}%에 닿을 때까지만 남겨요. 무작위 정도 1.0에서는 "7" 토큰 하나가 ${pctOf(D.at1[0])}라서 혼자 ${CUT_UNTIL}%를 넘어요. 그래서 "14"·"3"·"30" 토큰은 모두 빠져요.`,
        `Cutting off adds up the candidates from the most likely down and keeps only those needed to reach ${CUT_UNTIL}%. At a randomness of 1.0, "7" alone is ${pctOf(D.at1[0])}, already past ${CUT_UNTIL}%, so "14," "3" and "30" are all cut.`,
      ),
      T(
        `남은 후보가 "7" 토큰 하나뿐이니 뽑기는 늘 "7" 토큰에 멈춰요. 그림의 막대에서 빠진 세 후보는 옅어지고 줄이 그어졌어요. 틀린 숫자가 나올 가능성은 ${pctOf(WRONG1_CUT)}예요.`,
        `With "7" as the only candidate left, the pick always stops on "7." In the bars, the three cut candidates are faded and struck through. The chance of a wrong number is ${pctOf(WRONG1_CUT)}.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('무작위 정도는 막대의 모양을 바꾸고, 잘라 내기는 아래쪽 후보를 빼요. 둘을 함께 쓰는 챗봇이 많아요.', 'Randomness reshapes the bars, and cutting off removes the ones at the bottom. Many chatbots use both.'),
    },
    forBuilders: T(
      `이 방법이 top-p(nucleus) 샘플링이고, 여기서는 top_p ${CUT_UNTIL / 100}예요. 남은 후보의 확률은 합이 1이 되게 다시 나눠요. 다만 temperature 1.5에서는 "7"(${pctOf(D.at15[0])})만으로 ${CUT_UNTIL}%에 못 미쳐 "14"(${pctOf(D.at15[1])})도 남고, 다시 나누면 "14"가 뽑힐 가능성은 약 ${Math.round(WRONG15_CUT)}%예요. 낮은 후보를 개수로 자르는 top-k도 있어요.`,
      `This is top-p (nucleus) sampling, here with top_p ${CUT_UNTIL / 100}. The kept candidates are rescaled to add up to 1. At temperature 1.5, though, "7" (${pctOf(D.at15[0])}) falls short of ${CUT_UNTIL}% on its own, so "14" (${pctOf(D.at15[1])}) stays in, and after rescaling it still has about a ${Math.round(WRONG15_CUT)}% chance. There's also top-k, which keeps a fixed number of candidates.`,
    ),
    changes: [
      T('- 답 말풍선, 모델 → 고객 A 선, 띠의 표시', "- The answer bubble, the model → customer A line and the strip's tag"),
      T(`~ 후보 막대: 무작위 정도 1.0, 위에서부터 ${CUT_UNTIL}%까지만 남겨요`, `~ The bars: randomness 1.0, keep from the top until ${CUT_UNTIL}%`),
      T('~ "14"·"3"·"30"에 빠짐 표시, 뽑기 테두리는 "7"에 멈춰요', '~ "14," "3" and "30" marked cut, and the highlight stops on "7"'),
      T(`~ 무작위 정도 1.0 · 틀린 숫자 가능성 ${pctOf(WRONG1_CUT)}`, `~ Randomness 1.0 · chance of a wrong number ${pctOf(WRONG1_CUT)}`),
    ],
    metrics: chips({ values: { randomness: rChip(1), top: digitTop(1), picked: T('"7"', '"7"'), wrong: wrongChip(WRONG1_CUT) }, bad: WRONG1_CUT > 0 ? ['wrong'] : [] }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, digit: digitBars({ r: 1, cut: true, landing: 0 }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('쓰임', 'Use'),
    chapter: 'tradeoff',
    title: T('일마다 알맞은 정도가 달라요', 'Each job needs a different setting'),
    body: [
      T(
        '무작위 정도는 맡긴 일에 맞춰 정해요. 환불 안내처럼 정답이 하나인 일은 0에서 0.3쯤으로 낮게 둬요. 그러면 고객마다 거의 같은 말이 가고 틀린 숫자도 거의 나오지 않아요.',
        'Set the randomness to suit the job. For something with one right answer, like return questions, keep it low, around 0 to 0.3. Every customer then gets nearly the same reply, and wrong numbers almost never appear.',
      ),
      T(
        '할인 행사 문구를 지을 때는 반대예요. 1.0 안팎으로 높이면 같은 요청에도 매번 새 문구가 나와서 "봄맞이 운동화 10% 할인", "새 신발로 봄 마중하세요"처럼 여러 안을 받아 볼 수 있어요. 이런 일에서는 답이 매번 다른 편이 쓸모 있어요.',
        'Writing slogans for a sale is the opposite. Raise it to about 1.0 and the same request brings a new line each time, like "10% off sneakers for spring" or "Step into spring in new shoes," so you get several ideas to choose from. For this kind of job, a different answer each time is useful.',
      ),
      T(
        '그림의 두 표가 이 두 경우예요. 운영자의 챗봇은 환불 안내를 맡고 있으니, 무작위 정도를 낮추면 두 고객이 거의 같은 말을 받아요.',
        "The two cards in the picture show these two cases. The shop owner's chatbot answers return questions, so with the randomness turned down, both customers would get almost the same words.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('챗봇의 답이 마음에 들지 않으면 같은 질문을 다시 해 보세요. 다시 뽑으니 다른 답이 나올 수 있어요.', "If you don't like a chatbot's answer, ask again. It picks again, so the answer may come out differently."),
    },
    forBuilders: T(
      '분류·추출·규정 안내처럼 정답이 정해진 일은 temperature 0~0.3, 문구·이름 짓기처럼 여러 안이 필요한 일은 0.7~1.0에서 시작해 보세요. temperature와 top_p를 함께 크게 바꾸면 결과를 가늠하기 어려우니 보통 하나만 조절해요.',
      'For tasks with a fixed right answer, such as classification, extraction or policy questions, start with a temperature of 0–0.3. For tasks that need options, such as slogans or names, start at 0.7–1.0. Changing temperature and top_p a lot at the same time makes results hard to predict, so usually adjust just one of them.',
    ),
    changes: [
      T('- 숫자 자리 후보', '- The options for the number'),
      T('+ 표 둘: 환불 안내(낮게) · 할인 행사 문구(높게)', '+ Two cards: return questions (low) · sale slogans (high)'),
      T('~ 무작위 정도 0~0.3 · 1.0 안팎', '~ Randomness 0–0.3 · about 1.0'),
    ],
    metrics: chips({ values: { randomness: T('0~0.3·1.0', '0–0.3·1.0') } }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip(),
        model,
        low: jobCard({
          title: T('환불 안내', 'Return questions'),
          value: T('0~0.3', '0–0.3'),
          note: T('낮게: 늘 같은 말, 틀린 숫자는 거의 없어요', 'Low: the same reply every time, hardly ever a wrong number'),
          at: AT.low,
        }),
        high: jobCard({
          title: T('할인 행사 문구', 'Sale slogans'),
          value: T('1.0', '1.0'),
          note: T(`높게: 매번 새 문구 ${SLOGANS.ko}`, `High: a new line every time, ${SLOGANS.en}`),
          at: AT.high,
        }),
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('답이 달라지는 까닭', 'Why the answers differ'),
    body: [
      T(
        `처음 문제로 돌아가 볼게요. 두 고객은 똑같은 질문을 했고, 모델이 받은 글도 ${INPUT.ko}토큰으로 같았어요. 그래서 모델이 매긴 가능성도 두 번 모두 같았어요.`,
        `Back to the problem we started with. The two customers asked exactly the same question, and the model input was the same ${INPUT.en} tokens, so the model gave the same likelihoods both times.`,
      ),
      T(
        `달라진 곳은 뽑기예요. 고객 A의 뽑기는 ${pctOf(F.at1[0])}짜리 "받은" 토큰에, 고객 B의 뽑기는 ${pctOf(F.at1[1])}짜리 "상품" 토큰에 멈췄어요. 첫 토큰이 다르니 그 뒤의 답 전체가 갈라졌고, 두 답 모두 7일을 따랐으니 운영자가 걱정한 고장은 아니었어요.`,
        `What differed was the pick. For customer A it stopped on "You" (${pctOf(F.at1[0])}), and for customer B on "Yes" (${pctOf(F.at1[1])}). The first tokens differed, so the rest of each answer went its own way. Both answers kept to 7 days, so nothing was broken.`,
      ),
      T(
        `다만 무작위 정도가 크면 틀린 숫자가 끼어들 수 있어요. 1.5에서는 그 가능성이 ${pctOf(WRONG15)}였어요. 막는 방법은 그림의 정산표에 적은 두 가지, 무작위 정도를 낮추기와 잘라 내기예요. 1.0에서 잘라 내기를 쓰면 ${pctOf(WRONG1_CUT)}가 됐어요.`,
        `High randomness, though, can let a wrong number slip in. At 1.5 the chance was ${pctOf(WRONG15)}. The panel in the picture lists the two fixes, lowering the randomness and cutting off. At 1.0 with cutting off, it went down to ${pctOf(WRONG1_CUT)}.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        '다음 레슨은 "왜 지어내는가"예요. 무작위 정도를 낮춰도 모델이 없는 사실을 그럴듯하게 쓰는 까닭을 봐요.',
        'The next lesson, "Why it makes things up," looks at why a model can write a convincing fact that isn\'t true, even with the randomness turned down.',
      ),
    },
    forBuilders: T(
      '모델은 확률 분포를 내고, 디코딩 설정(temperature·top_p·top_k)이 거기서 토큰을 뽑아요. 같은 결과가 꼭 필요하면 temperature 0에 seed(지원하는 곳에서)를 쓰되, 그래도 완전히 같다고 보장되지는 않아요.',
      'The model produces a probability distribution, and the decoding settings (temperature, top_p, top_k) pick tokens from it. When you need the same output every time, use temperature 0 plus a seed where supported, though even that isn\'t a guarantee.',
    ),
    changes: [
      T('- 표 둘', '- The two cards'),
      T('+ 정산표: 가능성 매기기 → 뽑기 → 갈라짐, 틀린 숫자 막기', '+ Panel: scoring → picking → branching, and stopping wrong numbers'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const whyAnswersDiffer: Lesson = {
  id: 'why-answers-differ',
  title: T('왜 매번 답이 다른가', 'Why the answer changes every time'),
  summary: T(
    '같은 질문에 챗봇의 답이 매번 조금씩 다른 까닭을, 모델이 다음 토큰을 뽑는 방법에서 찾아봐요.',
    "See why a chatbot answers the same question a little differently each time, by looking at how the next token gets picked.",
  ),
  minutes: 11,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 무작위 정도 · 1등 후보 · 뽑은 토큰 · 틀린 숫자 가능성
  metrics: [
    { id: 'randomness', label: T('무작위 정도', 'Randomness'), icon: 'dice' },
    { id: 'top', label: T('1등 후보', 'Top candidate'), icon: 'rank' },
    { id: 'picked', label: T('뽑은 토큰', 'Picked token'), icon: 'pick' },
    { id: 'wrong', label: T('틀린 숫자 가능성', 'Wrong-number chance'), icon: 'alert' },
  ],
  legend: ['prompt', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('가능성을 매기는 일과 뽑는 일을 구분해요', 'Tell scoring the candidates apart from picking one'), step: 3 },
    { text: T('첫 토큰 하나로 답 전체가 갈라지는 까닭을 알아요', 'Know why one first token can change the whole answer'), step: 4 },
    { text: T('무작위 정도가 뽑기를 어떻게 바꾸는지 말할 수 있어요', 'Explain how randomness changes the pick'), step: 6 },
    { text: T('무작위 정도가 너무 크면 틀린 숫자가 끼어드는 까닭을 알아요', 'Know why too much randomness lets a wrong number in'), step: 7 },
    { text: T('일에 맞게 무작위 정도를 정할 수 있어요', 'Choose a randomness that suits the job'), step: 9 },
  ],
  steps,
}
