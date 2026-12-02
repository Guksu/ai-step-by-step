// 3강 — 왜 매번 답이 다른가. 설계는 docs/lessons/03-why-answers-differ.md(이야기·숫자·장면·10단계), 글은 docs/writing.md.
// 1강과 같은 쇼핑몰이다. 이번에는 고객 두 명이 같은 시각에 똑같이 묻고, 챗봇의 답이 서로 다르다.
// 일의 나눔: 모델은 후보마다 가능성을 매기고(모델이 매긴 가능성), 챗봇의 뽑기가 그중 하나를 뽑는다.
// 무작위 정도는 모델이 매긴 가능성을 바꾸지 않는다 — 뽑기가 쓰는 "뽑힐 가능성"의 모양만 바꾼다.
// 숫자는 견본이다. 모든 %·횟수는 lib/sampling.ts의 식 하나에서 나온다: 뽑힐 가능성 ∝ (모델이 매긴 가능성)^(1 / 무작위 정도),
// 정수 %(숫자 자리는 0.5 단위)로 반올림하고 합이 100이 아니면 가장 큰 값을 맞춘다. 본문·칩·막대·셈판이 같은 값을 쓴다.
import type { BarItem, BarPick, BarsEntity, BubbleEntity, DeviceEntity, Flow, Link, PanelEntity, Placement, Scene, StripSegment, Text } from '../../engine/types'
import { PICK } from '../../engine/pick'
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

/** 무작위 정도. 이 쇼핑몰의 챗봇은 1.0 — 모델이 매긴 가능성 그대로 뽑는다 */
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

/** 9단계: 환불 안내에 알맞은 낮은 값(0~0.3의 위 끝) */
export const LOW_R = 0.3

/** 두 고객 모두 대화를 막 시작했다 — 모델이 받는 글은 쇼핑몰 안내 + 질문뿐이고, 두 고객에게 똑같다(두 언어 모두 829) */
export const INPUT = { ko: SHOP_NOTES.ko + QUESTION.ko, en: SHOP_NOTES.en + QUESTION.en }

/** 무작위 정도 r에서 뽑힐 가능성(0~1)과 반올림한 %(한 곳에서 셈한다). r = 1.0이면 모델이 매긴 가능성 그대로 */
export const firstAt = (r: number) => {
  const p = reshape({ probs: FIRST_P, randomness: r })
  return { p, pct: roundPercents({ values: p }) }
}
export const digitAt = (r: number) => {
  const p = reshape({ probs: DIGIT_P, randomness: r })
  return { p, pct: roundPercents({ values: p, step: DIGIT_STEP }) }
}
/** 잘라 낸 뒤 남은 후보끼리 다시 나눈 뽑힐 가능성(%). 빠진 후보는 0 */
export const digitCutAt = (r: number) => {
  const { pct } = digitAt(r)
  const keep = keepTop({ percents: pct, until: CUT_UNTIL })
  const kept = pct.reduce((a, p, i) => a + (keep[i] ? p : 0), 0)
  return { keep, pct: roundPercents({ values: pct.map((p, i) => (keep[i] ? p / kept : 0)), step: DIGIT_STEP }) }
}
/** 틀린 숫자가 나올 가능성(%): "7"이 아닌 후보의 합. cut이면 잘라 내고 남은 후보끼리 다시 나눈 값 */
export const wrongAt = ({ r, cut = false }: { r: number; cut?: boolean }) => {
  if (!cut) return digitAt(r).pct.slice(1).reduce((a, b) => a + b, 0)
  const { pct } = digitAt(r)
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
/** 토큰을 따옴표로 — "받은 46%"는 동사로 읽힌다. 따옴표 바로 뒤에는 조사를 붙이지 않는다(글쓰기 안내 2절) */
const q = (t: Text) => T(`"${t.ko}"`, `"${t.en}"`)
/** 영어는 미국식으로 따옴표 뒤의 쉼표·마침표를 따옴표 안에 넣는다: "You," */
const qp = (t: Text, mark: ',' | '.') => `"${t.en}${mark}"`

// 본문에 쓰는 수(모두 위의 식에서)
const F = { at05: firstAt(0.5).pct, at1: firstAt(1).pct, at15: firstAt(1.5).pct, at0: firstAt(0).pct }
const D = { at1: digitAt(1).pct, at15: digitAt(1.5).pct }
export const WRONG = { at15: wrongAt({ r: 1.5 }), at1: wrongAt({ r: 1 }), at1Cut: wrongAt({ r: 1, cut: true }), at15Cut: wrongAt({ r: 1.5, cut: true }) }
const T100 = { at0: tallyAt(0)[0], at05: tallyAt(0.5)[0], at1: tallyAt(1)[0], at15: tallyAt(1.5)[0] }
const RECEIVED = q(FIRST_LABELS[0])
const PRODUCT = q(FIRST_LABELS[1])

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'randomness' | 'top' | 'picked' | 'wrong'

const chips = ({ values, bad = [] }: { values: Partial<Record<ChipId, Text>>; bad?: ChipId[] }): Metrics =>
  metricsOf({ values: { randomness: values.randomness, top: values.top, picked: values.picked, wrong: values.wrong }, bad })

// 칩은 고정폭 글꼴이라 띄어쓰기가 넓다 — 값은 짧게, 토큰은 따옴표로
const topChip = ({ label, pct }: { label: Text; pct: number }) => T(`${q(label).ko} ${pctOf(pct)}`, `${q(label).en} ${pctOf(pct)}`)
const rChip = (r: number) => T(rText(r), rText(r))
const wrongChip = (s: string) => T(s, s)
/** 1등 후보는 무작위 정도와 상관없이 같은 후보다(순서가 바뀌지 않는다) */
const firstTop = (r: number) => topChip({ label: FIRST_LABELS[0], pct: firstAt(r).pct[0] })
const digitTop = (r: number) => topChip({ label: DIGIT_LABELS[0], pct: digitAt(r).pct[0] })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행].
// 넓은 배치: 띠(위, 모델 바로 뒤) · 모델(가운데) · 고객 A(왼쪽) · 고객 B(왼쪽 앞). 모델에서 두 휴대폰으로 가는 쓰기 선이 갈라진다.
//   카드는 모두 오른쪽 한 열(범례 아래) — 그림이 왼쪽을 다 쓰므로 맞춤이 1강보다 줄지 않는다.
// 좁은 배치: 띠(위) · 고객 A(왼쪽) · 모델(오른쪽) · 고객 B(그 사이 앞). 카드는 아래 줄 — 후보 막대 왼쪽, 셈판·말풍선 오른쪽.
//   휴대폰 둘을 옆으로 세우면 무대 폭이, 위아래로 세우면 무대 높이가 모자라서 B를 A의 이름 알약 오른쪽 앞에 둔다(이름 알약은 짧은 이름 "A"·"B").
//   A로 가는 선이 B의 몸 뒤로 지나지 않게 B를 조금 앞(아래)에 둔다

const AT: Record<string, Placement> = {
  window: { wide: [-60, 55], tall: SHOP_AT.window.tall },
  legend: SHOP_AT.legend,
  model: { wide: [250, 250], tall: SHOP_AT.model.tall },
  phoneA: { wide: [-40, 230], tall: [-150, 166] },
  phoneB: { wide: [170, 540], tall: [100, 296] },
  // 카드는 넓은 배치에서 오른쪽 한 열(범례 아래), 좁은 배치에서 아래 줄
  askA: { wide: [7.6, 1.25], tall: [0.12, 8.0] },
  ansA: { wide: [7.6, 2.05], tall: [0.12, 9.9] },
  askB: { wide: [7.6, 3.2], tall: [3.05, 8.0] },
  ansB: { wide: [7.6, 4.0], tall: [3.05, 9.9] },
  outA: { wide: [7.6, 3.8], tall: [3.32, 8.0] },
  outB: { wide: [7.6, 4.8], tall: [3.32, 9.9] },
  // 범례가 4단계에서 한 줄 늘어도(뽑은 토큰) 후보 막대가 밀려 내려가지 않게 조금 아래에 둔다
  next: { wide: [7.6, 1.25], tall: [0.12, 9.9] },
  tally: { wide: [7.6, 1.25], tall: [3.32, 9.9] },
  digit: { wide: [7.6, 1.25], tall: [0.12, 9.9] },
  wrongAnswer: { wide: [7.6, 4.2], tall: [3.32, 9.9] },
  // 좁은 배치의 표 둘은 같은 줄에서 시작한다(아래 끝에 맞추면 덧말 길이에 따라 윗변이 어긋난다)
  low: { wide: [7.6, 1.25], tall: [0.12, 7.0] },
  high: { wide: [7.6, 3.1], tall: [3.05, 7.0] },
  recap: { wide: [7.6, 1.25], tall: [0.12, 9.9] },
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
/** 7단계: 무작위 정도가 1.5였다면 숫자 자리에서 "14"가 뽑혔을 수 있다 — 실제로 고객에게 간 답이 아니다(고객 A는 7일을 받았다) */
export const ANSWER_14 = T('받은 날부터 14일 안에 신청하면 돼요.', 'You can return them within 14 days.')

const ask = ({ name, at }: { name: Text; at: Placement }) => bubble({ from: 'user', name, text: ASK, maxWidth: { wide: 230, tall: 158 }, at })
const reply = ({
  name,
  text,
  at,
  live,
  tone,
  maxLines,
  enterDelay,
}: {
  name: Text
  text: Text
  at: Placement
  live?: BubbleEntity['live']
  tone?: 'bad'
  maxLines?: number
  enterDelay?: number
}): BubbleEntity =>
  bubble({
    from: 'ai',
    name,
    text,
    live,
    maxWidth: { wide: 250, tall: 158 },
    at,
    ...(tone ? { tone } : {}),
    ...(maxLines ? { maxLines } : {}),
    ...(enterDelay ? { enterDelay } : {}),
  })

const TO_A = T('챗봇 → 고객 A', 'Chatbot → A')
const TO_B = T('챗봇 → 고객 B', 'Chatbot → B')

const seg = {
  // 7단계: 쇼핑몰 안내에 적힌 규정을 표시로 보인다 — 틀린 "14일"과 견줄 수 있게
  notes: ({ mark = false }: { mark?: boolean } = {}): StripSegment =>
    segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: SHOP_NOTES, role: 'system', ...(mark ? { mark: T('7일', '7 days') } : {}) }),
  question: (): StripSegment => segment({ id: 'question', label: T('질문', 'Question'), size: QUESTION, role: 'user' }),
  // 띠 끝의 작은 꼬리. 띠 위의 표시 알약은 넓은 배치에서, 범례의 한 줄은 좁은 배치에서 그림을 줄여서(0.74 → 0.54, 0.58 → 0.54)
  // 띠 제목("829 + 답 1토큰")이 말하고, 누구의 토큰인지는 후보 막대의 A·B 동그라미가 말한다
  picked: (): StripSegment => segment({ id: 'picked', label: T('뽑은 토큰', 'Picked token'), size: 1, role: 'model', legend: false }),
}

/** 띠의 바닥 길이. 넓은 배치는 1강(340)보다 짧다 — 오른쪽 열에 후보 막대·셈판·범례가 들어갈 자리를 둔다 */
const STRIP_WIDTH = { wide: 240, tall: 200 }

/** 띠: 창 없음. 제목은 "모델이 받는 글 · 829토큰"(2강부터 본문이 토큰을 쓴다). 4단계는 끝에 뽑은 토큰 하나가 붙는다 */
const windowStrip = ({ ghost = false, mark = false, picked = false }: { ghost?: boolean; mark?: boolean; picked?: boolean } = {}) =>
  strip({
    name: WINDOW_NAME,
    segments: [seg.notes({ mark }), seg.question(), ...(picked ? [seg.picked()] : [])],
    at: AT.window,
    legendAt: AT.legend,
    width: STRIP_WIDTH,
    ghost,
    answerId: 'picked',
    unit: T('토큰', ' tokens'),
    answerUnit: T('토큰', ' token'),
  })

// 카드 제목: 2단계는 모델이 매긴 가능성, 3·4단계는 그 위에서 챗봇이 뽑고, 5단계부터는 무작위 정도로 바뀐 뽑힐 가능성
const SCORES_TITLE = T('다음 토큰 후보', 'Next token options')
const PICK_TITLE = T('후보 · 뽑기는 챗봇', 'Chatbot picks')
const ODDS_TITLE = T('뽑힐 가능성 · 챗봇', 'Pick odds · chatbot')
const DIGIT_TITLE = T('숫자 · 뽑힐 가능성', 'Number · pick odds')
const TALLY_TITLE = T('100번 물으면', 'Asked 100 times')

/**
 * 가능성 막대 한 벌: 막대 길이와 글자는 반올림 규칙을 거친 같은 값(100%가 꽉 찬다) — 본문·칩·셈판과 어긋나지 않게.
 * "거의 100%"인지는 반올림 전의 값으로 가린다. ref가 있으면 모델이 매긴 원래 값(1.0)의 자리에 옅은 눈금
 */
const items = ({ labels, p, pct, ref }: { labels: Text[]; p: number[]; pct: number[]; ref?: number[] }): BarItem[] =>
  labels.map((label, i) => ({ label, p: pct[i] / 100, text: percentText({ value: p[i], rounded: pct[i] }), ...(ref ? { ref: ref[i] / 100 } : {}) }))

const firstBars = ({ r, title, picks, picked, ref = false }: { r: number; title: Text; picks?: BarPick[]; picked?: number; ref?: boolean }): BarsEntity => {
  const { p, pct } = firstAt(r)
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title,
    items: items({ labels: FIRST_LABELS, p, pct, ref: ref ? F.at1 : undefined }),
    ...(picks ? { picks } : {}),
    ...(picked !== undefined ? { picked } : {}),
    at: AT.next,
  }
}

/** 7단계: 무작위 1.5의 숫자 자리. 틀린 숫자(14·3·30)는 빨강 */
const digitWrongBars = (): BarsEntity => {
  const { p, pct } = digitAt(1.5)
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title: DIGIT_TITLE,
    items: items({ labels: DIGIT_LABELS, p, pct }).map((it, i) => (i > 0 ? { ...it, tone: 'bad' as const } : it)),
    picks: [{ index: 1, spin: true }],
    at: AT.digit,
  }
}

/** 8단계: 무작위 1.0 + 잘라 내기. 남은 "7"은 다시 나눈 값(97 → 100%), 빠진 후보는 원래 값에 줄을 긋는다 */
const digitCutBars = (): BarsEntity => {
  const { pct } = digitAt(1)
  const cut = digitCutAt(1)
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title: DIGIT_TITLE,
    items: DIGIT_LABELS.map((label, i) =>
      cut.keep[i]
        ? { label, p: cut.pct[i] / 100, text: T(`→${pctOf(cut.pct[i])}`, `→${pctOf(cut.pct[i])}`), ref: pct[i] / 100 }
        : { label, p: pct[i] / 100, text: T(pctOf(pct[i]), pctOf(pct[i])), cut: true as const },
    ),
    picks: [{ index: 0, spin: true }],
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

/** 9단계의 표: 무작위 정도의 값(줄), 첫 토큰의 뽑힐 가능성 모양(작은 막대), 그러면 생기는 일(덧말). 좁은 배치에서 둘이 나란히 놓인다 */
const jobCard = ({ title, r, note, at }: { title: Text; r: number; note: Text; at: Placement }): PanelEntity => ({
  kind: 'panel',
  title,
  lines: [{ label: T('무작위 정도', 'Randomness'), value: T(rText(r), rText(r)), strong: true }],
  spark: firstAt(r).pct.map((n) => n / 100),
  note,
  width: { wide: 250, tall: 160 },
  at,
})

// 정산표의 값 칸은 고정폭 글꼴이라 띄어쓰기가 넓다 — 값은 띄어쓰기 없는 짧은 글자만 쓰고 설명은 아래 글자 줄에 둔다
const recap: PanelEntity = {
  kind: 'panel',
  title: T('답이 달라지는 까닭', 'Why the answers differ'),
  // 설명 줄 없이 한 줄씩 — 좁은 배치에서 후보 막대 카드보다 높으면 그림 전체가 줄어든다(맞춤 0.58 → 0.56)
  lines: [
    { label: T('모델이 매긴 가능성', "Model's likelihoods"), value: T('같음', 'same') },
    { label: T('챗봇의 뽑기 → 답', "Chatbot's pick → answer"), value: T('다름', 'differ') },
    { label: T('낮추기 1.5→1.0', 'Lower 1.5→1.0'), value: T(`${pctOf(WRONG.at15)}→${pctOf(WRONG.at1)}`, `${pctOf(WRONG.at15)}→${pctOf(WRONG.at1)}`) },
    {
      label: T(`잘라 내기(${rText(DEFAULT_R)})`, `Cut off (${rText(DEFAULT_R)})`),
      value: T(`${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`, `${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`),
    },
  ],
  note: T('아래 두 줄: 틀린 숫자 가능성', 'Last two rows: wrong-number chance'),
  width: { wide: 260, tall: 330 },
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/**
 * 받는 글 전체를 읽는다 — 띠의 몸통 지붕에서 나가 조금 올라간 뒤 모델 지붕으로 건너간다(1강처럼).
 * 띠가 모델 바로 뒤에 있어 질문 구간 끝에서 나가면 바늘처럼 곧게 내리꽂혔다(검토 지적)
 */
const readLink: Link = { ...shopReadLink(), fromAnchor: { wide: { roof: 0.14 }, tall: { roof: 0.14 } }, toAnchor: { roof: 0.4 }, over: { wide: 28, tall: 22 } }

/** 모델에서 고객 A로: 모델 왼쪽 변에서 A의 오른쪽 변으로 곧게(모델 앞쪽에 가깝게 나가야 모델 몸에 덜 가린다) */
const writeA: Link = {
  from: 'model',
  to: 'phoneA',
  fromAnchor: { wide: { side: 'left', at: 0.45 }, tall: { side: 'left', at: 0.78 } },
  toAnchor: { wide: 'right', tall: 'right' },
  // 선 이름은 두지 않는다 — 좁은 배치와 600 무대에서 이름이 들어갈 자리가 없고, 선이 닿는 휴대폰의 이름 알약(A·B)이 같은 말을 한다
}
/** 모델에서 고객 B로: 모델 앞 변에서 내려가 B의 오른쪽 변으로(ㄱ자). A로 가는 선과 모델에서 갈라진다 */
const writeB: Link = {
  from: 'model',
  to: 'phoneB',
  // 넓은 배치: B의 오른쪽 변(x 270)보다 충분히 오른쪽에서 내려와야 마지막 마디가 길어 화살촉이 B의 몸에 묻히지 않는다
  fromAnchor: { wide: { side: 'bottom', at: 0.65 }, tall: { side: 'bottom', at: 0.85 } },
  toAnchor: { wide: 'right', tall: 'right' },
}

/** 답 토큰이 하나씩. 뽑기가 멈춘 뒤에 흐른다(글이 그림보다 앞서지 않게) */
const PICK_DONE = (PICK.delay + PICK.ms) / 1000 + 0.05
const writeStream = (id: 'writeA' | 'writeB'): Flow => ({ id, route: [id], kind: 'token', mode: 'stream', rate: 2, delay: PICK_DONE })
/** 뽑힌 토큰이 붙어 한 토큰 늘어난 글을 모델이 다시 읽는다 — 뽑기가 멈춘 뒤의 짧은 읽기 묶음 */
const rereadBurst: Flow = { ...readBurst(10), id: 'reread', delay: PICK_DONE }

// ── 6단계: 무작위 정도 조절 막대 ───────────────────────────

const rAt = (v: number | boolean | string) => {
  const n = typeof v === 'number' ? v : DEFAULT_R
  return RANDOMNESS.reduce((best, r) => (Math.abs(r - n) < Math.abs(best - n) ? r : best), RANDOMNESS[0])
}

const randomnessView = (value: number | boolean | string) => {
  const r = rAt(value)
  const scene: Scene = {
    // 뽑을 후보는 늘 1등이다(어느 값에서나 1등은 "받은") — 이 단계는 막대의 모양과 셈판을 본다
    entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r, title: ODDS_TITLE, picked: 0, ref: true }), tally: tallyCard(r) },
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
        'Back to the same online shop. At the same moment, two customers asked the chatbot the very same question, <b>"How many days do I have to return sneakers?"</b> They\'re customer A and customer B in the picture, and both had just started chatting with the chatbot.',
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
        `챗봇은 고객의 질문을 쇼핑몰 안내 끝에 붙여 모델에게 보내요. 이 글의 길이는 <span class="term">토큰</span>, 곧 모델이 글을 읽고 쓰는 조각의 수로 세요. 두 고객 모두 지난 대화가 없으니 모델이 받는 글은 쇼핑몰 안내 ${SHOP_NOTES.ko}토큰에 질문 ${QUESTION.ko}토큰을 더한 ${INPUT.ko}토큰이고, 두 고객에게 똑같아요.`,
        `The chatbot puts the customer's question at the end of the shop notes and sends it to the model. The text is counted in <span class="term">tokens</span>, the small pieces of text the model reads and writes. Neither customer had any past chat, so the model input is ${SHOP_NOTES.en} tokens of shop notes plus an ${QUESTION.en}-token question, ${INPUT.en} tokens in all, and it's exactly the same for both.`,
      ),
      T(
        `모델은 이 글을 한꺼번에 읽고, 다음에 올 토큰의 후보마다 가능성을 매겨요. 첫 레슨에서 본 장면이에요. 그림의 후보 막대에서 <span class="term">1등 후보</span>는 ${pctOf(F.at1[0])}인 ${RECEIVED.ko} 토큰이고, 그다음은 ${pctOf(F.at1[1])}인 ${PRODUCT.ko} 토큰이에요.`,
        `The model reads it all at once and gives each candidate for the next token a likelihood, the scene you saw in lesson 1. In the bars, the <span class="term">top candidate</span> is ${RECEIVED.en} at ${pctOf(F.at1[0])}, followed by ${PRODUCT.en} at ${pctOf(F.at1[1])}.`,
      ),
      T(
        '두 고객의 글이 같으니 모델이 매긴 가능성도 같아요. 답이 갈린 까닭은 그다음 일에 있어요.',
        'Same input, same likelihoods for both customers. The reason the answers split lies in what happens next.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('후보와 가능성은 설명을 위한 견본이에요. 실제 가능성은 모델과 글마다 달라요.', 'The candidates and likelihoods here are examples. Real ones vary with the model and the text.'),
    },
    forBuilders: T(
      '모델이 내는 것은 어휘 전체(수만 개 토큰)에 대한 확률 분포예요. 그림은 위의 다섯만 그리고 그 다섯의 합을 100%로 맞췄어요.',
      'The model outputs a probability distribution over its whole vocabulary, tens of thousands of tokens. The picture shows only the top five and scales them to add up to 100%.',
    ),
    changes: [
      T('- 말풍선 넷', '- The four bubbles'),
      T(`+ 띠(모델이 받는 글): 쇼핑몰 안내 ${SHOP_NOTES.ko} · 질문 ${QUESTION.ko}`, `+ The strip (model input): shop notes ${SHOP_NOTES.en} · question ${QUESTION.en}`),
      T('+ 모델, 띠 → 모델: 한꺼번에 읽기', '+ Model, and strip → model: read all at once'),
      T('+ 다음 토큰 후보 5개(모델이 매긴 가능성)', "+ 5 next-token candidates (the model's likelihoods)"),
      T(`~ 1등 후보 ${RECEIVED.ko} ${pctOf(F.at1[0])}`, `~ Top candidate ${RECEIVED.en} ${pctOf(F.at1[0])}`),
    ],
    metrics: chips({ values: { top: firstTop(DEFAULT_R) } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: DEFAULT_R, title: SCORES_TITLE }) },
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
        `첫 레슨에서는 ${RECEIVED.ko} 토큰이 가장 높아서 모델이 그 토큰을 골랐다고 했고, 늘 가장 높은 후보를 고르지는 않는다고도 했어요. 이 레슨에서는 그 일을 둘로 나눠 볼게요. 모델이 하는 일은 후보마다 가능성을 매기는 데까지이고, 그중 어느 후보를 답에 쓸지는 챗봇의 뽑는 방법이 따로 정해요.`,
        `Lesson 1 said the model picked ${RECEIVED.en} because it came out highest, and also that it doesn't always pick the top candidate. This lesson splits that job in two. The model's part ends at giving each candidate a likelihood. Which candidate goes into the answer is decided separately, by the way the chatbot picks.`,
      ),
      T(
        `대부분의 챗봇은 늘 1등 후보만 쓰지 않고, 모델이 매긴 가능성대로 하나를 <span class="term">뽑아요</span>. 그러면 ${pctOf(F.at1[0])}짜리 후보는 100번 중 ${F.at1[0]}번쯤 뽑히고, ${pctOf(F.at1[1])}짜리 ${PRODUCT.ko} 토큰도 100번 중 ${F.at1[1]}번쯤은 뽑혀요.`,
        `Most chatbots don't always take the top one. They <span class="term">pick</span> one at random, weighted by the model's likelihoods. A ${pctOf(F.at1[0])} candidate gets picked about ${F.at1[0]} times in 100, and ${qp(FIRST_LABELS[1], ',')} at ${pctOf(F.at1[1])}, still gets picked about ${F.at1[1]} times in 100.`,
      ),
      T(
        `그림에서 옅은 보라색 상자가 후보들 위를 오르내리다 한 줄에 멈춰 테두리가 생기는 장면이 챗봇의 뽑기예요. 고객 A의 답을 쓸 때는 ${RECEIVED.ko} 토큰에 멈췄고, 이 토큰이 고객 A가 받은 답의 첫 토큰이 됐어요.`,
        `In the picture, the pale purple highlight running up and down the candidates and settling, outlined, on one row is the chatbot's pick. For customer A's answer it stopped on ${qp(FIRST_LABELS[0], ',')} which became the first token of A's answer.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델은 가능성을 매기고, 챗봇의 뽑기가 그중 하나를 정해요.', "The model scores the candidates, and the chatbot's pick chooses one of them."),
    },
    forBuilders: T(
      '가능성대로 뽑는 것을 샘플링(sampling), 늘 1등만 쓰는 것을 그리디 디코딩(greedy decoding)이라고 해요. 채팅 서비스는 대개 샘플링을 기본으로 써요.',
      'Picking by likelihood is called sampling. Always taking the top token is greedy decoding. Chat products usually sample by default.',
    ),
    changes: [
      T(`+ 뽑기 상자: 후보 위를 오가다 ${RECEIVED.ko} 토큰에 멈춰요`, `+ The highlight: runs over the candidates and stops on ${RECEIVED.en}`),
      T('~ 후보 막대 제목: 뽑기는 챗봇', '~ Bars title: the chatbot picks'),
      T(`~ 뽑은 토큰 ${RECEIVED.ko}(고객 A)`, `~ Picked token ${RECEIVED.en} (customer A)`),
    ],
    metrics: chips({ values: { top: firstTop(DEFAULT_R), picked: T(`${RECEIVED.ko}(A)`, `${RECEIVED.en}(A)`) } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: DEFAULT_R, title: PICK_TITLE, picks: [{ index: 0, who: WHO.A, spin: true }] }) },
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
        `고객 B의 질문에도 모델은 같은 글을 받아 같은 가능성을 매겼어요. 하지만 이번 뽑기는 ${pctOf(F.at1[1])}짜리 ${PRODUCT.ko} 토큰에 멈췄어요. 그림의 후보 막대에서 A 표시는 ${RECEIVED.ko} 토큰에, B 표시는 ${PRODUCT.ko} 토큰에 있어요.`,
        `For customer B's question the model got the same input and gave the same likelihoods. This time, though, the pick stopped on ${qp(FIRST_LABELS[1], ',')} the ${pctOf(F.at1[1])} candidate. In the bars, the A tag sits on ${RECEIVED.en} and the B tag on ${qp(FIRST_LABELS[1], '.')}`,
      ),
      T(
        '뽑힌 토큰은 고객마다 제 글 끝에 붙어요. 그림에서 띠 끝에 붙은 작은 칸이 그 토큰이고, 띠 위의 수도 "829토큰 + 답 1토큰"이 됐어요. 모델은 한 토큰 늘어난 글을 다시 읽어요(읽기 선을 다시 지나가는 점들). 그다음 후보마다 가능성을 매기면 챗봇의 뽑기가 다시 그중 하나를 정해요. 첫 레슨에서 본 한 바퀴예요.',
        "Each picked token goes on the end of that customer's own text. In the picture it's the small extra piece at the end of the strip, and the number above the strip now reads 829 tokens + answer 1 token. The model reads the text again, now one token longer (the dots running down the read line again), and scores the next candidates. Then the chatbot's pick chooses one again. That's the loop from lesson 1.",
      ),
      T(
        '첫 토큰이 다르면 끝에 붙는 글이 다르니 그다음 후보와 가능성도 달라져요. 그래서 두 답은 첫 토큰부터 다른 길로 갈라져요. 그래도 두 답 모두 쇼핑몰 안내에 적힌 7일을 따랐으니 뜻은 같아요. 운영자가 본 차이는 고장 때문이 아니었어요.',
        "With a different first token, a different text goes on the end, so the next candidates and their likelihoods change too. From the first token on, the two answers go their own ways. Both answers still follow the 7 days written in the shop notes, so they mean the same thing. The difference the shop owner saw wasn't a fault.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('뽑기는 토큰마다 일어나요. 앞에서 하나만 달라져도 그 뒤가 모두 달라져요.', 'A pick happens for every token. One early difference changes everything after it.'),
    },
    forBuilders: T(
      '같은 요청을 다시 보내면 샘플링도 다시 하므로 응답이 달라져요. 테스트처럼 같은 결과가 필요하면 temperature를 낮추고, seed를 받는 API라면 seed를 고정하세요.',
      "Send the same request again and it's sampled again, so the response changes. When you need repeatable output, as in tests, lower the temperature and fix the seed if the API accepts one.",
    ),
    changes: [
      T(`+ 뽑기 상자 B: ${PRODUCT.ko} 토큰에 멈춰요`, `+ Highlight B: stops on ${PRODUCT.en}`),
      T('+ 띠 끝의 작은 칸: 뽑은 토큰(띠 위의 수 829토큰 + 답 1토큰)', '+ A small piece at the end of the strip: the picked token (829 tokens + answer 1 token above the strip)'),
      T('~ 띠 → 모델: 한 토큰 늘어난 글을 다시 읽기', '~ Strip → model: the text, one token longer, is read again'),
      T('+ 모델 → 고객 A·B: 답 토큰이 따로', '+ Model → customers A and B: answer tokens, separately'),
      T('+ 답 말풍선 A·B: 한 토큰씩 늘어나요', '+ Answer bubbles A and B: grow one token at a time'),
      T(`~ 뽑은 토큰 ${RECEIVED.ko}(A) · ${PRODUCT.ko}(B)`, `~ Picked tokens ${RECEIVED.en} (A) · ${PRODUCT.en} (B)`),
    ],
    metrics: chips({ values: { top: firstTop(DEFAULT_R), picked: T(`${RECEIVED.ko}(A)·${PRODUCT.ko}(B)`, `${RECEIVED.en}(A)·${PRODUCT.en}(B)`) } }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip({ picked: true }),
        model,
        next: firstBars({ r: DEFAULT_R, title: PICK_TITLE, picks: [{ index: 0, who: WHO.A }, { index: 1, who: WHO.B, spin: true }] }),
        outA: reply({ name: TO_A, text: ANSWER_A, at: AT.outA, live: { flow: 'writeA', from: 0 }, maxLines: 2 }),
        outB: reply({ name: TO_B, text: ANSWER_B, at: AT.outB, live: { flow: 'writeB', from: 0 }, maxLines: 2 }),
      },
      links: { read: readLink, writeA, writeB },
      flows: [rereadBurst, writeStream('writeA'), writeStream('writeB')],
    },
  },
  {
    short: T('무작위 정도', 'Randomness'),
    chapter: 'technique',
    title: T('뽑는 방법은 조절할 수 있어요', 'The pick can be tuned'),
    body: [
      T(
        `챗봇의 뽑기에는 조절할 수 있는 값이 있어요. 뽑기에 우연이 얼마나 끼어들지 정하는 값이라서, 이 강의에서는 <span class="term">무작위 정도</span>라고 부를게요. 이 쇼핑몰의 챗봇은 ${rText(DEFAULT_R)}이에요. ${rText(DEFAULT_R)}에서는 모델이 매긴 가능성 그대로 뽑아요.`,
        `The chatbot's pick has a setting you can adjust. It controls how much chance goes into the pick, so this course calls it <span class="term">randomness</span>. This shop's chatbot runs at ${rText(DEFAULT_R)}, and at ${rText(DEFAULT_R)} the pick uses the model's likelihoods as they are.`,
      ),
      T(
        `무작위 정도는 모델이 매긴 가능성을 바꾸지 않아요. ${RECEIVED.ko} 토큰은 여전히 ${pctOf(F.at1[0])}예요. 바뀌는 것은 뽑기가 쓰는 가능성, 곧 <span class="term">뽑힐 가능성</span>이에요. 무작위 정도를 0.5로 낮추면 1등은 더 높아지고 나머지는 낮아져요. 그림의 막대에서 ${RECEIVED.ko} 토큰은 ${pctOf(F.at05[0])}로 길어졌고, ${PRODUCT.ko} 토큰은 ${pctOf(F.at05[1])}로 짧아졌어요. 옅은 눈금이 모델이 매긴 원래 자리예요.`,
        `Randomness doesn't change the model's likelihoods. ${RECEIVED.en} is still ${pctOf(F.at1[0])} as far as the model goes. What changes is the odds the pick uses, the <span class="term">pick odds</span>. Lower the randomness to 0.5 and the top candidate gets higher while the rest get lower. In the bars, ${RECEIVED.en} grows to ${pctOf(F.at05[0])} and ${PRODUCT.en} shrinks to ${pctOf(F.at05[1])}. The faint ticks mark where the model's own likelihoods sit.`,
      ),
      T(
        `순서는 그대로예요. 1등은 여전히 ${RECEIVED.ko} 토큰이고, 낮은 후보도 뽑히기는 하지만 그 횟수가 줄어요.`,
        `The order stays the same. ${RECEIVED.en} is still on top, and the low candidates still get picked, only less often.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T('무작위 정도를 0까지 내리거나 1.5로 올리면 어떻게 되는지는 다음 단계에서 직접 바꿔 보며 봐요.', 'In the next step you can move it yourself, down to 0 or up to 1.5.'),
    },
    forBuilders: T(
      '이 값이 temperature예요. 확률을 1/temperature 제곱한 뒤 합이 1이 되게 다시 나눠요. 모델의 출력(logit)은 그대로이고 샘플링 단계에서만 바뀌어요. 기본값과 범위(0~1, 0~2 등)는 서비스마다 달라요.',
      "This setting is the temperature. Each probability is raised to the power 1/temperature, then everything is rescaled to add up to 1. The model's output (the logits) stays the same, and only the sampling step changes. Defaults and ranges (0–1, 0–2 and so on) vary by provider.",
    ),
    changes: [
      T('- 뽑기 상자, 답 말풍선, 띠 끝의 뽑은 토큰, 모델 → 고객 선', "- The highlights, the answer bubbles, the strip's picked token and the model → customer lines"),
      T(`~ 막대 제목: 뽑힐 가능성 · 챗봇, 무작위 정도 0.5의 모양(${RECEIVED.ko} ${pctOf(F.at05[0])})`, `~ Bars title: pick odds · chatbot, shaped by randomness 0.5 (${RECEIVED.en} ${pctOf(F.at05[0])})`),
      T('+ 옅은 눈금: 모델이 매긴 원래 가능성', "+ Faint ticks: the model's own likelihoods"),
      T(`~ 무작위 정도 0.5 · 1등 후보 ${RECEIVED.ko} ${pctOf(F.at05[0])}`, `~ Randomness 0.5 · top candidate ${RECEIVED.en} ${pctOf(F.at05[0])}`),
    ],
    metrics: chips({ values: { randomness: rChip(0.5), top: firstTop(0.5) } }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, next: firstBars({ r: 0.5, title: ODDS_TITLE, ref: true }) },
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
        '그림 아래의 무작위 정도 조절 막대를 움직여 보세요. 값은 0, 0.5, 1.0, 1.5 네 가지이고, 뽑힐 가능성 막대와 새로 나온 <span class="term">셈판</span>이 함께 바뀌어요.',
        'Move the randomness slider under the picture. It has four settings, 0, 0.5, 1.0 and 1.5, and the pick-odds bars and the new <span class="term">tally</span> change together.',
      ),
      T(
        `셈판은 같은 질문을 100번 물었을 때 답이 어느 토큰으로 몇 번쯤 시작하는지 보여 줘요. 뽑기가 뽑힐 가능성을 따르니 횟수도 그 가능성을 따라가요. 무작위 정도 1.0에서는 100번 중 ${T100.at1}번쯤 ${RECEIVED.ko} 토큰으로 시작해요.`,
        `The tally shows roughly how many of 100 answers to the same question would start with each token. The pick follows the pick odds, so the counts do too. At 1.0, about ${T100.at1} of the 100 start with ${qp(FIRST_LABELS[0], '.')}`,
      ),
      T(
        `0에서는 뽑기 없이 1등 후보만 써서 100번 모두 ${RECEIVED.ko} 토큰으로 시작하고, 늘 같은 답이 나와요. 0.5에서는 ${T100.at05}번, 1.5에서는 ${T100.at15}번으로 줄고 다른 토큰으로 시작하는 답이 늘어요. 어느 값에서나 1등은 ${RECEIVED.ko} 토큰이고, 옅은 눈금(모델이 매긴 가능성)은 움직이지 않아요.`,
        `At 0 there's no chance involved. The top candidate is always used, all ${T100.at0} answers start with ${qp(FIRST_LABELS[0], ',')} and the answer is the same every time. At 0.5 it's ${T100.at05}, at 1.5 only ${T100.at15}, and more answers start with other tokens. At every setting ${RECEIVED.en} stays on top, and the faint ticks, the model's own likelihoods, never move.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('셈판의 수는 뽑힐 가능성에서 셈한 대략의 수예요. 실제로 100번 물으면 조금씩 다르게 나와요.', 'The tally is worked out from the pick odds. Asking 100 times for real would give slightly different counts.'),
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
        return T(`${rText(r)} · ${RECEIVED.ko} ${pctOf(top)}`, `${rText(r)} · ${RECEIVED.en} ${pctOf(top)}`)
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
        '이 챗봇의 무작위 정도가 1.5였다면 어떤 일이 생겼을지 볼게요. 고객 A의 답에서 "받은 날부터" 다음, 기한의 숫자를 뽑는 자리예요. 실제로 고객 A는 7일이라는 답을 받았어요.',
        'Now picture this chatbot running at a randomness of 1.5. Take the spot in customer A\'s answer right after "You can return them within," where the number of days gets picked. Customer A really did get 7 days.',
      ),
      T(
        `쇼핑몰 안내에는 7일이라고 적혀 있어서, 모델은 "7" 토큰에 ${pctOf(D.at1[0])}를 매겨요. 무작위 정도 1.5에서는 "7" 토큰이 뽑힐 가능성이 ${pctOf(D.at15[0])}로 내려가고, 빨갛게 칠한 "14"·"3"·"30" 같은 틀린 숫자가 모두 합쳐 ${pctOf(WRONG.at15)}가 돼요. 100번 중 ${WRONG.at15}번쯤은 틀린 숫자가 나와요.`,
        `The shop notes say 7 days, so the model gives "7" ${pctOf(D.at1[0])}. At a randomness of 1.5, the pick odds for "7" fall to ${pctOf(D.at15[0])}, and the wrong numbers in red, "14," "3" and "30," add up to ${pctOf(WRONG.at15)}. About ${WRONG.at15} answers in 100 would get the number wrong.`,
      ),
      T(
        `그림의 뽑기는 ${pctOf(D.at15[1])}짜리 "14" 토큰에 멈췄어요. 그러면 답은 "${ANSWER_14.ko}"가 되고, 띠의 쇼핑몰 안내에 적힌 7일과 어긋나요.`,
        `In the picture the pick stopped on "14," at ${pctOf(D.at15[1])}. The answer would then read, "${ANSWER_14.en}" That doesn't match the 7 days in the shop notes on the strip.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '규정의 기한이나 수량처럼 정답이 하나인 자리에서 무작위 정도가 크면, 그럴듯하지만 틀린 답이 나와요.',
        'Where there is only one right answer, like a deadline or a quantity in a policy, high randomness produces answers that sound right but are wrong.',
      ),
    },
    forBuilders: T(
      '무작위가 크면 확률이 아주 낮은 토큰도 뽑혀요. 그림은 숫자 자리 후보를 넷만 그렸지만, 실제로는 수만 개의 토큰이 조금씩 확률을 나눠 가져서 틀린 토큰의 합이 이보다 커지기도 해요.',
      'With high randomness, even very unlikely tokens get picked. The picture shows only four candidates for the number, but in reality tens of thousands of tokens each hold a sliver of probability, so the total for wrong tokens is often larger than this.',
    ),
    changes: [
      T('- 셈판, 만져 보기(무작위 정도)', '- The tally, and Try it (randomness)'),
      T('~ 막대: 숫자 자리의 뽑힐 가능성(무작위 정도 1.5), 틀린 숫자는 빨강', '~ The bars: pick odds for the number at randomness 1.5, wrong numbers in red'),
      T('+ 뽑기 상자: "14" 토큰에 멈춰요', '+ The highlight: stops on "14"'),
      T(`+ 1.5였다면 나왔을 답: "${ANSWER_14.ko}"`, `+ The answer it would have given at 1.5: "${ANSWER_14.en}"`),
      T('+ 띠의 쇼핑몰 안내에 표시: 7일', '+ Tag on the shop notes in the strip: 7 days'),
      T(`~ 무작위 정도 1.5 · 틀린 숫자 가능성 ${pctOf(WRONG.at15)}`, `~ Randomness 1.5 · wrong-number chance ${pctOf(WRONG.at15)}`),
    ],
    metrics: chips({
      values: { randomness: rChip(1.5), top: digitTop(1.5), picked: T('"14"', '"14"'), wrong: wrongChip(pctOf(WRONG.at15)) },
      bad: WRONG.at15 > 0 ? ['wrong'] : [],
    }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip({ mark: true }),
        model,
        digit: digitWrongBars(),
        // 실제로 간 답이 아니다 — 휴대폰으로 가는 선 없이 막대 옆에, 뽑기가 "14"에 멈춘 뒤에 나타난다
        wrongAnswer: reply({ name: T('1.5였다면 · 틀린 답', 'At 1.5 · wrong answer'), text: ANSWER_14, at: AT.wrongAnswer, tone: 'bad', enterDelay: PICK.delay + PICK.ms }),
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('잘라 내기', 'Cut off'),
    chapter: 'solution',
    title: T('낮은 후보는 아예 빼고 뽑아요', 'Leave the unlikely candidates out'),
    body: [
      T(
        `이 쇼핑몰의 챗봇은 무작위 정도 ${rText(DEFAULT_R)}으로 돌아가요. ${rText(DEFAULT_R)}에서도 잘라 내기 전에는 틀린 숫자가 나올 가능성이 ${pctOf(WRONG.at1)}였어요("14" ${pctOf(D.at1[1])}, "3" ${pctOf(D.at1[2])}, "30" ${pctOf(D.at1[3])}). 무작위 정도를 낮추는 방법 말고도, 가능성이 아주 낮은 후보를 뽑기 전에 빼 두는 방법이 있어요. 이 강의에서는 이 방법을 <span class="term">잘라 내기</span>라고 부를게요.`,
        `This shop's chatbot runs at a randomness of ${rText(DEFAULT_R)}. Even at ${rText(DEFAULT_R)}, the chance of a wrong number was ${pctOf(WRONG.at1)} before cutting off ("14" ${pctOf(D.at1[1])}, "3" ${pctOf(D.at1[2])}, "30" ${pctOf(D.at1[3])}). Besides lowering the randomness, there's another way: remove the very unlikely candidates before the pick. This course calls that <span class="term">cutting off</span>.`,
      ),
      T(
        `잘라 내기는 가능성이 큰 후보부터 차례로 더해 ${CUT_UNTIL}%에 닿을 때까지만 남겨요. "7" 토큰 하나가 ${pctOf(D.at1[0])}라서 혼자 ${CUT_UNTIL}%를 넘으니, "14"·"3"·"30" 토큰은 모두 빠져요. 남은 후보끼리 다시 나누면 "7" 토큰의 뽑힐 가능성은 ${pctOf(digitCutAt(1).pct[0])}가 돼요.`,
        `Cutting off adds up the candidates from the most likely down and keeps only those needed to reach ${CUT_UNTIL}%. "7" alone is ${pctOf(D.at1[0])}, already past ${CUT_UNTIL}%, so "14," "3" and "30" are all cut. Shared out among what's left, the pick odds for "7" become ${pctOf(digitCutAt(1).pct[0])}.`,
      ),
      T(
        `그래서 뽑기는 늘 "7" 토큰에 멈춰요. 그림의 막대에서 빠진 세 후보는 옅어지고 줄이 그어졌어요. 틀린 숫자가 나올 가능성은 ${pctOf(WRONG.at1)}에서 ${pctOf(WRONG.at1Cut)}가 됐어요.`,
        `So the pick always stops on "7." In the bars, the three cut candidates are faded and struck through. The chance of a wrong number goes from ${pctOf(WRONG.at1)} to ${pctOf(WRONG.at1Cut)}.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('무작위 정도는 막대의 모양을 바꾸고, 잘라 내기는 아래쪽 후보를 빼요. 둘을 함께 쓰는 챗봇이 많아요.', 'Randomness reshapes the bars, and cutting off removes the ones at the bottom. Many chatbots use both.'),
    },
    forBuilders: T(
      `이 방법이 top-p(nucleus) 샘플링이고, 여기서는 top_p ${CUT_UNTIL / 100}예요. 남은 후보의 확률은 합이 1이 되게 다시 나눠요. 다만 temperature 1.5에서는 "7"(${pctOf(D.at15[0])})만으로 ${CUT_UNTIL}%에 못 미쳐 "14"(${pctOf(D.at15[1])})도 남고, 다시 나누면 "14"가 뽑힐 가능성은 약 ${Math.round(WRONG.at15Cut)}%예요. 낮은 후보를 개수로 자르는 top-k도 있어요.`,
      `This is top-p (nucleus) sampling, here with top_p ${CUT_UNTIL / 100}. The kept candidates are rescaled to add up to 1. At temperature 1.5, though, "7" (${pctOf(D.at15[0])}) falls short of ${CUT_UNTIL}% on its own, so "14" (${pctOf(D.at15[1])}) stays in, and after rescaling it still has about a ${Math.round(WRONG.at15Cut)}% chance. There's also top-k, which keeps a fixed number of candidates.`,
    ),
    changes: [
      T('- 1.5였다면 나왔을 답, 띠의 표시', "- The answer it would have given at 1.5, and the strip's tag"),
      T(`~ 막대: 무작위 정도 ${rText(DEFAULT_R)}, 위에서부터 ${CUT_UNTIL}%까지만 남겨요`, `~ The bars: randomness ${rText(DEFAULT_R)}, keep from the top until ${CUT_UNTIL}%`),
      T(`~ "14"·"3"·"30" 토큰에 빠짐 표시, "7" 토큰은 ${pctOf(D.at1[0])}→${pctOf(digitCutAt(1).pct[0])}, 뽑기는 "7" 토큰에 멈춰요`, `~ "14," "3" and "30" marked cut, "7" goes ${pctOf(D.at1[0])}→${pctOf(digitCutAt(1).pct[0])}, and the highlight lands on "7"`),
      T(`~ 무작위 정도 ${rText(DEFAULT_R)} · 틀린 숫자 가능성 ${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`, `~ Randomness ${rText(DEFAULT_R)} · wrong-number chance ${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`),
    ],
    metrics: chips({
      values: { randomness: rChip(DEFAULT_R), top: topChip({ label: DIGIT_LABELS[0], pct: digitCutAt(1).pct[0] }), picked: T('"7"', '"7"'), wrong: wrongChip(`${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`) },
      bad: WRONG.at1Cut > 0 ? ['wrong'] : [],
    }),
    scene: {
      entities: { phoneA, phoneB, window: windowStrip(), model, digit: digitCutBars() },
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
        `무작위 정도는 맡긴 일에 맞춰 정해요. 운영자의 챗봇은 ${rText(DEFAULT_R)}이라, 잘라 내기가 없으면 100번 중 ${WRONG.at1}번쯤은 틀린 숫자가 섞여요. 환불 안내처럼 정답이 하나인 일은 0에서 ${LOW_R}쯤으로 낮게 둬요. ${LOW_R}에서는 ${RECEIVED.ko} 토큰이 뽑힐 가능성이 ${pctOf(firstAt(LOW_R).pct[0])}라서 고객마다 거의 같은 말이 가요.`,
        `Set the randomness to suit the job. The shop owner's chatbot runs at ${rText(DEFAULT_R)}, so without cutting off about ${WRONG.at1} answers in 100 get a wrong number. For something with one right answer, like return questions, keep it low, around 0 to ${LOW_R}. At ${LOW_R} the pick odds for ${RECEIVED.en} are ${pctOf(firstAt(LOW_R).pct[0])}, so customers get nearly the same words.`,
      ),
      T(
        '할인 행사 문구를 지을 때는 반대예요. 1.0 안팎으로 높이면 같은 요청에도 매번 새 문구가 나와서 "봄맞이 운동화 10% 할인", "새 신발로 봄 마중하세요"처럼 여러 안을 받아 볼 수 있어요. 이런 일에서는 답이 매번 다른 편이 쓸모 있어요.',
        'Writing slogans for a sale is the opposite. Raise it to about 1.0 and the same request brings a new line each time, like "10% off sneakers for spring" or "Step into spring in new shoes," so you get several ideas to choose from. For this kind of job, a different answer each time is useful.',
      ),
      T(
        `그림의 두 표가 이 두 경우예요. 작은 막대는 첫 토큰의 뽑힐 가능성으로, ${LOW_R}에서는 1등 하나가 거의 다 차지하고 1.0에서는 여러 후보가 나눠 가져요.`,
        `The two cards in the picture show these two cases. Their small bars are the pick odds for the first token: at ${LOW_R} the top candidate takes almost everything, and at 1.0 several candidates share it.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('챗봇의 답이 마음에 들지 않으면 같은 질문을 다시 해 보세요. 다시 뽑으니 다른 답이 나오기도 해요.', "If you don't like a chatbot's answer, ask again. It picks again, so the answer often comes out differently."),
    },
    forBuilders: T(
      '분류·추출·규정 안내처럼 정답이 정해진 일은 temperature 0~0.3, 문구·이름 짓기처럼 여러 안이 필요한 일은 0.7~1.0에서 시작해 보세요. temperature와 top_p를 함께 크게 바꾸면 결과를 가늠하기 어려우니 보통 하나만 조절해요.',
      'For tasks with a fixed right answer, such as classification, extraction or policy questions, start with a temperature of 0–0.3. For tasks that need options, such as slogans or names, start at 0.7–1.0. Changing temperature and top_p a lot at the same time makes results hard to predict, so usually adjust just one of them.',
    ),
    changes: [
      T('- 숫자 자리의 막대', '- The bars for the number'),
      T(`+ 표 둘: 환불 안내(${LOW_R}) · 할인 행사 문구(1.0), 첫 토큰의 뽑힐 가능성 작은 막대`, `+ Two cards: return questions (${LOW_R}) · sale slogans (1.0), each with small bars of the first-token pick odds`),
      T(`~ 무작위 정도 0~${LOW_R} · 1.0 안팎`, `~ Randomness 0–${LOW_R} · about 1.0`),
    ],
    metrics: chips({ values: { randomness: T(`0~${LOW_R}·1.0`, `0–${LOW_R}·1.0`) } }),
    scene: {
      entities: {
        phoneA,
        phoneB,
        window: windowStrip(),
        model,
        low: jobCard({
          title: T('환불 안내', 'Return questions'),
          r: LOW_R,
          note: T('낮게: 1등이 거의 늘 뽑혀 거의 같은 말', 'Low: the top one nearly always wins'),
          at: AT.low,
        }),
        high: jobCard({
          title: T('할인 행사 문구', 'Sale slogans'),
          r: 1,
          note: T('높게: 여러 후보가 뽑혀 매번 새 문구', 'High: many get picked, new lines'),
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
        `달라진 곳은 챗봇의 뽑기예요. 고객 A의 뽑기는 ${pctOf(F.at1[0])}짜리 ${RECEIVED.ko} 토큰에, 고객 B의 뽑기는 ${pctOf(F.at1[1])}짜리 ${PRODUCT.ko} 토큰에 멈췄어요. 첫 토큰이 다르니 그 뒤의 답 전체가 갈라졌고, 두 답 모두 7일을 따랐으니 운영자가 걱정한 고장은 아니었어요.`,
        `What differed was the chatbot's pick. For customer A it stopped on ${RECEIVED.en} (${pctOf(F.at1[0])}), and for customer B on ${PRODUCT.en} (${pctOf(F.at1[1])}). The first tokens differed, so the rest of each answer went its own way. Both answers kept to 7 days, so nothing was broken.`,
      ),
      T(
        `다만 뽑기에는 틀린 숫자가 끼어들 틈이 있어요. 무작위 정도 1.5에서는 그 가능성이 ${pctOf(WRONG.at15)}, 이 챗봇의 ${rText(DEFAULT_R)}에서도 ${pctOf(WRONG.at1)}였어요. 그림의 정산표에 두 방법을 따로 적었어요. 무작위 정도를 낮추면 ${pctOf(WRONG.at15)}에서 ${pctOf(WRONG.at1)}로 줄고, 잘라 내기를 더하면 ${pctOf(WRONG.at1)}에서 ${pctOf(WRONG.at1Cut)}가 돼요.`,
        `There's still room for a wrong number in the pick. At a randomness of 1.5 the chance was ${pctOf(WRONG.at15)}, and even at this chatbot's ${rText(DEFAULT_R)} it was ${pctOf(WRONG.at1)}. The panel lists the two fixes separately. Lowering the randomness takes it from ${pctOf(WRONG.at15)} to ${pctOf(WRONG.at1)}, and cutting off takes it from ${pctOf(WRONG.at1)} to ${pctOf(WRONG.at1Cut)}.`,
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
      "The model produces a probability distribution, and the decoding settings (temperature, top_p, top_k) pick tokens from it. When you need the same output every time, use temperature 0 plus a seed where supported, though even that isn't a guarantee.",
    ),
    changes: [
      T('- 표 둘', '- The two cards'),
      T(
        `+ 정산표: 가능성 매기기(같음) · 뽑기 → 갈라짐(다름) · 무작위 정도 낮추기 ${pctOf(WRONG.at15)}→${pctOf(WRONG.at1)} · 잘라 내기 ${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`,
        `+ Panel: scoring (same) · pick → split (differs) · lower the randomness ${pctOf(WRONG.at15)}→${pctOf(WRONG.at1)} · cut off ${pctOf(WRONG.at1)}→${pctOf(WRONG.at1Cut)}`,
      ),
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
    '같은 질문에 챗봇의 답이 매번 조금씩 다른 까닭을, 챗봇이 다음 토큰을 뽑는 방법에서 찾아봐요.',
    "See why a chatbot answers the same question a little differently each time, by looking at how the chatbot picks the next token.",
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
