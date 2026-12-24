// 8강: 어디서 배웠나. 설계는 docs/lessons/08-where-it-learned.md(이야기·숫자·장면·11단계), 글은 docs/writing.md.
// 같은 쇼핑몰이다. 12월 8일, 고객이 세탁법과 연말 배송을 물었고, 챗봇은 쇼핑몰 안내에 없는 세탁법은 맞히고 12월 5일의 배송 공지는 몰랐다.
// 숫자는 예시다. 읽은 글의 양·연습 문제·학습 진행률에 따른 후보·오차 곡선·학습 시점·띠의 구간은 lib/training.ts의 데이터이고,
// 층 수(80)와 숫자 개수(약 644억 개)는 lib/layers.ts에서 온다. 본문·칩·학습 데이터·곡선·후보 막대·7단계 스크린 리더 안내·요약표가 같은 값을 쓴다.
import type { BarsEntity, BubbleEntity, CurveEntity, DeviceEntity, Flow, Lang, Link, PanelEntity, Placement, Scene, SheetEntity, StackEntity, StripEntity, Text, TokensEntity } from '../../engine/types'
import {
  answerPct,
  bubble,
  candidatesAt,
  CURVE,
  curveIndex,
  DATES,
  errorAt,
  fmt,
  LEARNED,
  learnedText,
  litSheets,
  metricsOf,
  MODELS,
  NOTICE,
  numbersText,
  PRACTICE,
  readAt,
  readBurst,
  readChip,
  readProse,
  segment,
  SHEET_TOKENS,
  SHEETS,
  SHIP_ASK,
  SHIP_RIGHT,
  SHIP_WRONG,
  sciText,
  strip,
  STRIP,
  STRIP_AFTER,
  STRIP_BEFORE,
  T,
  TEXT_READ,
  tokenAmount,
  TOKENS_PER_NUMBER,
  TRAIN_COMPUTE,
  WASH_ANSWER,
  WASH_ASK,
  WINDOW_NAME,
  type Guess,
  type Learned,
} from '../lib'
import { findModuleOf, nextLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

// ── 숫자(예시, 설계 3절) ──────────────────────────────────

const BIG = MODELS.big
const both = (f: (lang: Lang) => string): Text => ({ ko: f('ko'), en: f('en') })
const pct = (n: number) => `${n}%`
/** 큰 모델의 숫자 개수: "약 644억" / "about 64 billion"(7강과 같은 값) */
const NUMBERS = numbersText('big')
/** 종이 한 장이 나타내는 토큰 수: "약 7,500억 토큰" / "about 750 billion tokens" */
const SHEET_PROSE = T(`약 ${tokenAmount({ n: SHEET_TOKENS, lang: 'ko' })} 토큰`, `about ${tokenAmount({ n: SHEET_TOKENS, lang: 'en', long: true })} tokens`)

/** 후보를 따옴표로 묶는다. 인용한 토큰 뒤에는 '"안에" 토큰'처럼 "토큰"을 넣고 조사를 붙인다(글쓰기 안내 2절) */
const q = (t: string) => `"${t}"`
const ANSWER = PRACTICE.answer
/** 그 줄에서 정답의 순위(1부터) */
const answerRank = (at: Learned | 'once') => candidatesAt(at).findIndex((c) => c.answer) + 1

/** 다음 레슨과 그 모듈(콜아웃): 강의 목록(modules.ts)의 이름을 그대로 쓴다 */
const NEXT = nextLessonMeta('where-it-learned')!
const NEXT_MODULE = findModuleOf(NEXT.id)!.module

const EN_ORDINAL = ['first', 'second', 'third', 'fourth']

// ── 글 ────────────────────────────────────────────────────

const CUSTOMER = T('고객', 'Customer')
const CHATBOT = T('챗봇', 'Chatbot')

/** 띠의 공지 구간 표시(10단계) */
const MARK_NOTICE = T(`${DATES.deadline.ko} 주문까지`, `Order by ${DATES.deadline.short}`)
/** 학습 데이터 밖에 따로 놓인 종이의 이름(9단계) */
const SHEET_NAME = T(`${DATES.notice.ko} 공지`, `${DATES.notice.short} notice`)

// ── 지표 ──────────────────────────────────────────────────

type ChipId = 'read' | 'error' | 'until'

// 처음의 100은 나빠진 값이 아니라 출발점이므로 오차 칩은 "나빠짐"으로 표시하지 않는다. 1등이 오답이라는 것은 막대의 빨간색으로 알린다
const chips = ({ values }: { values: Partial<Record<ChipId, Text>> }): Metrics => metricsOf({ values: { read: values.read, error: values.error, until: values.until } })
const errorChip = (n: number) => T(String(n), String(n))
const UNTIL_CHIP = T(DATES.cutoff.ko, DATES.cutoff.en)
const READ_ALL = readChip(TEXT_READ)
/** 학습 진행률에 따른 칩: 읽은 글, 오차 */
const learnedChips = (at: Learned): Metrics => chips({ values: { read: readChip(readAt(at)), error: errorChip(errorAt(at)) } })

// ── 자리 ──────────────────────────────────────────────────
// 물건은 바닥 좌표 [x, y](뒤 모서리), 카드는 격자 칸 [열, 행]. 큰 모델(80층 기둥)이 그림의 가장 큰 물건이다.
// 넓은 배치: 학습 데이터는 기둥의 왼쪽 앞에 놓고, 읽기 선은 학습 데이터의 오른쪽 변에서 나와 꺾여 기둥의 앞 변(보이는 변)으로 들어간다.
// 오른쪽 열(8.2열)은 말풍선·후보 막대·곡선·표가 쓴다. 학습 데이터를 오른쪽에 두면 폭 600~662의 넓은 배치에서 카드와 부딪힌다.
// 1단계의 띠도 학습 데이터 자리(왼쪽 앞)에 놓는다. 10단계의 띠는 7강처럼 기둥의 오른쪽 뒤에 놓고, 한꺼번에 읽기 선이 기둥의 오른쪽 변으로 들어간다.
// 좁은 배치: 기둥은 왼쪽에, 학습 데이터는 기둥의 오른쪽 위(뒤)에 붙여 놓는다. 카드는 기둥 아래 행에 모은다.
// 따로 놓인 종이(9단계)는 학습 데이터 앞에 둔다. 넓은 배치는 왼쪽 앞, 좁은 배치는 오른쪽 앞이고, 어느 쪽이든 읽기 선을 가리지 않는다.
// 좁은 배치에서 이 종이를 더 뒤에 두면 종이의 이름 라벨이 "읽기" 이름의 자리를 차지해 9단계에만 선 이름이 나오지 않는다. 그래서 읽기 선의 꺾인 점보다 조금 앞(바닥 y −10)에 둔다

export const AT: Record<string, Placement> = {
  model: { wide: [0, 0], tall: [0, 0] },
  pile: { wide: [-235, 60], tall: [10, -270] },
  sheet: { wide: [-30, 300], tall: [245, -15] },
  window: { wide: [-250, 100], tall: [250, 200] },
  window10: { wide: [150, -70], tall: [220, 120] },
  phone: { wide: [-161, 94], tall: [15, -215] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 8.55] },
  // 10단계(넓은 배치): 왼쪽 위로는 휴대폰으로 건너가는 답 선이 지나므로 범례를 오른쪽 열의 답 아래에 둔다
  legend10: { wide: [8.2, 2.45], tall: [0.12, 8.55] },
  ask: { wide: [8.2, 0.15], tall: [0.12, 5.7] },
  answer: { wide: [8.2, 1.2], tall: [3.4, 0.2] },
  ask2: { wide: [8.2, 2.4], tall: [0.12, 6.6] },
  answer2: { wide: [8.2, 3.4], tall: [3.4, 2.5] },
  // 8·9단계: 질문 말풍선(넓은 배치에만)과 답, 표. 좁은 배치의 9단계는 따로 놓인 종이의 이름 아래에서 시작한다
  ask8: { wide: [8.2, 0.15], tall: [0.12, 5.25] },
  answer8: { wide: [8.2, 1.2], tall: [0.12, 5.25] },
  answer9: { wide: [8.2, 1.2], tall: [0.12, 6.15] },
  panel9: { wide: [8.2, 2.6], tall: [0.12, 6.25] },
  panel8: { wide: [8.2, 2.6], tall: [0.12, 5.35] },
  answer10: { wide: [8.2, 1.45], tall: [0.12, 6.55] },
  practice: { wide: [8.2, 0.6], tall: [0.12, 5.25] },
  bars: { wide: [8.2, 2.3], tall: [0.12, 6.6] },
  curve: { wide: [8.2, 0.15], tall: [0.12, 5.25] },
  bars6: { wide: [8.2, 3.2], tall: [0.12, 7.4] },
  recap: { wide: [8.2, 0.6], tall: [0.12, 5.25] },
}
/** 띠 길이(넓은 배치, 좁은 배치) */
const STRIP_WIDTH = { wide: 196, tall: 180 }

// ── 그림 요소(id는 단계 사이에 유지한다) ────────────────────

const phone: DeviceEntity = { kind: 'device', label: CUSTOMER, at: AT.phone }

/** 큰 모델의 이름 라벨: "큰 모델 · 80층" / "Big model · 80 layers"(7강과 같은 이름) */
const MODEL_NAME = T(`큰 모델 · ${BIG.layers}층`, `Big model · ${BIG.layers} layers`)

type ModelOpts = Partial<Pick<StackEntity, 'climb' | 'fix'>>
const model = (opts: ModelOpts = {}): StackEntity => ({
  kind: 'stack',
  label: MODEL_NAME,
  // 좁은 배치: 영어 이름에서 "model"을 뺀다(7강과 같다)
  shortLabel: { ko: MODEL_NAME.ko, en: `Big · ${BIG.layers} layers` },
  layers: BIG.layers,
  at: AT.model,
  ...opts,
})

/**
 * 학습 데이터의 이름: "학습 데이터 · 15조 토큰" / "Training data · 15T tokens". 칩 "읽은 글"은 지금까지 읽은 양이라 4·5단계에서 0토큰이다.
 * 학습 데이터는 읽으려고 모아 둔 글 전체라서 칩이 0이어도 15조 토큰이 맞다. 두 값이 어긋나 보이지 않도록 이름을 나눈다
 */
const PILE_NAME = both((lang) => (lang === 'ko' ? `학습 데이터 · ${READ_ALL.ko}` : `Training data · ${READ_ALL.en}`))
/** 9단계의 이름: "3월까지의 글" / "Text until March" */
const PILE_UNTIL = T(`${DATES.cutoff.ko}까지의 글`, `Text until ${DATES.cutoff.en}`)
/** 좁은 배치의 짧은 이름. 학습 데이터가 기둥의 오른쪽 위에 붙어 있어서 긴 이름 라벨은 기둥에 닿는다. 토큰 수는 본문과 칩에 나온다 */
const PILE_SHORT = T('학습 데이터', 'Training data')

const pile = ({ label = PILE_NAME, ...opts }: { label?: Text } & Partial<Pick<StackEntity, 'lit' | 'build'>> = {}): StackEntity => ({
  kind: 'stack',
  paper: true,
  label,
  shortLabel: label === PILE_NAME ? PILE_SHORT : label,
  // 폭 654 미만의 넓은 무대(600~653)에서는 긴 이름 라벨이 기둥에 닿으므로 짧은 이름 "학습 데이터"·"Training data"를 쓴다
  shortBelow: 654,
  layers: SHEETS,
  at: AT.pile,
  ...opts,
})

const sheet: SheetEntity = { kind: 'sheet', label: SHEET_NAME, at: AT.sheet }

const washAsk = (at: Placement = AT.ask): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: WASH_ASK, maxWidth: { wide: 240, tall: 170 }, at })
const washAnswer = (at: Placement = AT.answer): BubbleEntity => bubble({ from: 'ai', name: CHATBOT, text: WASH_ANSWER, maxWidth: { wide: 230, tall: 170 }, at })
const shipAsk = (at: Placement = AT.ask2): BubbleEntity => bubble({ from: 'user', name: CUSTOMER, text: SHIP_ASK, maxWidth: { wide: 240, tall: 170 }, at })
/** 틀린 답(빨간 테두리). 색만으로 알리지 않도록 이름 줄에도 "틀림"이라고 적는다 */
const shipWrong = (at: Placement = AT.answer2): BubbleEntity =>
  bubble({ from: 'ai', name: T('챗봇 · 틀림', 'Chatbot · wrong'), text: SHIP_WRONG, maxWidth: { wide: 230, tall: 230 }, at, tone: 'bad' })
const shipRight = (): BubbleEntity =>
  bubble({ from: 'ai', name: CHATBOT, text: SHIP_RIGHT, maxWidth: { wide: 230, tall: 200 }, at: AT.answer10, live: { flow: 'write', from: 0 } })

// ── 띠 ────────────────────────────────────────────────────

const seg = {
  notes: () => segment({ id: 'notes', label: T('쇼핑몰 안내', 'Shop notes'), size: STRIP.notes, role: 'system' }),
  notice: () => segment({ id: 'notice', label: T('새 공지', 'New notice'), size: STRIP.notice, role: 'data', mark: MARK_NOTICE, markSide: { wide: 'right', tall: 'right' } as const }),
  question: () => segment({ id: 'question', label: T('질문', 'Question'), size: STRIP.question, role: 'user' }),
}

/** notice: 10단계에 새 공지 구간을 쇼핑몰 안내와 질문 사이에 끼운다 */
const windowStrip = ({ notice = false }: { notice?: boolean } = {}): StripEntity =>
  strip({
    name: WINDOW_NAME,
    segments: notice ? [seg.notes(), seg.notice(), seg.question()] : [seg.notes(), seg.question()],
    at: notice ? AT.window10 : AT.window,
    legendAt: notice ? AT.legend10 : AT.legend,
    width: STRIP_WIDTH,
    unit: T('토큰', ' tokens'),
  })

// ── 카드 ──────────────────────────────────────────────────

/** 연습 문제(3~5단계): 가린 자리 앞까지의 단어와 마지막 칸. 3단계에는 빈칸 "?"와 설명을 두고, 4단계부터 정답을 보여 준다 */
const practice = (reveal: boolean): TokensEntity => ({
  kind: 'tokens',
  role: 'data',
  caption: T('연습 문제', 'Practice question'),
  items: { ko: [...PRACTICE.words.ko, reveal ? ANSWER.ko : '?'], en: [...PRACTICE.words.en, reveal ? ANSWER.en : '?'] },
  last: reveal ? 'answer' : 'blank',
  ...(reveal ? {} : { note: T('정답: 원래 글에 있어요', "Answer: it's in the original text") }),
  maxWidth: { wide: 250, tall: 330 },
  at: AT.practice,
})

const BARS_TITLE = T('빈칸의 후보', 'Candidates for the blank')

/**
 * 후보 막대(3강과 같은 형식). 정답 줄에는 강조 색과 "정답" 글자를 쓴다. 정답보다 높은 1등(같은 값 포함)은 빨간색이고, 처음(하늘, 의자)과 1%(의) 줄이 그렇다.
 * 막대 길이는 언어마다 다른 값(pByLang)을 쓴다
 */
const guessBars = ({ at, place = AT.bars }: { at: Learned | 'once'; place?: Placement }): BarsEntity => {
  const cs = candidatesAt(at)
  const top = (lang: Lang) => Math.max(...cs.map((c) => c.pct[lang]))
  const answerOf = (lang: Lang) => cs.find((c) => c.answer)!.pct[lang]
  const red = (c: Guess) => !c.answer && (['ko', 'en'] as Lang[]).some((lang) => c.pct[lang] === top(lang) && answerOf(lang) < top(lang))
  return {
    kind: 'bars',
    role: 'model',
    size: 'large',
    scale: 'whole',
    title: BARS_TITLE,
    items: cs.map((c) => ({
      label: { ...c.label },
      p: c.pct.ko / 100,
      pByLang: { ko: c.pct.ko / 100, en: c.pct.en / 100 },
      text: T(pct(c.pct.ko), pct(c.pct.en)),
      ...(c.answer ? { tone: 'answer' as const } : red(c) ? { tone: 'bad' as const } : {}),
    })),
    at: place,
  }
}

/** 곡선의 가로 눈금: 직접 해 보기의 네 자리(0, 1%, 10%, 100%) */
const CURVE_TICKS = LEARNED.map((l) => ({ at: curveIndex(l), text: learnedText(l) }))

const curveCard = (at: Learned): CurveEntity => ({
  kind: 'curve',
  title: T('오차 곡선', 'Error curve'),
  points: CURVE.map((p) => p.error),
  max: 100,
  current: curveIndex(at),
  value: errorChip(errorAt(at)),
  axes: { x: T('읽은 글', 'Text read'), y: T('오차', 'Error') },
  ticks: CURVE_TICKS,
  maxWidth: { wide: 250, tall: 330 },
  at: AT.curve,
})

const PANEL_WIDTH = { wide: 240, tall: 332 }

/**
 * 8단계: 모델에 남은 것(예시 세 줄). 값에는 경향을 단어 몇 개로 적는다. 날짜 줄도 한 번의 계산(11월 28일 + 5일)이 아니라 계산하는 방식을 적는다.
 * 값은 이름 아래 한 줄이라 600 무대의 카드 안쪽(154px)에 들어야 한다(영어 "cold water"를 "cold"로)
 */
const keptCard: PanelEntity = {
  kind: 'panel',
  title: T('남은 것(예시)', 'What stayed (examples)'),
  lines: [
    { label: T('세탁 이야기 뒤', 'After laundry'), value: T('세탁망 · 찬물 · 그늘', 'mesh bag · cold · shade'), word: true },
    { label: T('비슷한 자리의 단어', 'Words in similar spots'), value: T('환불 · 반품', 'refund · return'), word: true },
    { label: T('날짜 세기', 'Counting dates'), value: T('날짜 + 며칠 = 새 날짜', 'date + days = new date'), word: true },
  ],
  width: PANEL_WIDTH,
  stackTight: true,
  at: AT.panel8,
}

/** 9단계: 학습 시점과 그 뒤 */
const untilCard: PanelEntity = {
  kind: 'panel',
  title: T('학습 시점', 'Learned until'),
  lines: [
    { label: T(DATES.cutoff.ko, DATES.cutoff.en), value: T('글을 다 모음', 'Text collected'), word: true },
    { label: T(DATES.notice.ko, DATES.notice.short), value: T('배송 공지 · 읽지 못함', 'Shipping notice · unread'), word: true, strong: true },
    { label: T(DATES.today.ko, DATES.today.short), value: T('오늘', 'Today'), word: true },
  ],
  width: PANEL_WIDTH,
  stackTight: true,
  at: AT.panel9,
}

const recap: PanelEntity = {
  kind: 'panel',
  title: T('어디서 배웠나', 'Where it learned'),
  lines: [
    { label: T('학습 데이터', 'Training data'), value: READ_ALL },
    { label: T('연습', 'Practice'), value: T('다음 토큰 맞히기', 'Guess the next token'), word: true },
    { label: T('오차', 'Error'), value: T(`${errorAt(0)} → ${errorAt(100)}`, `${errorAt(0)} → ${errorAt(100)}`) },
    { label: T('학습 시점', 'Learned until'), value: UNTIL_CHIP, word: true },
    { label: T('새 소식', 'New facts'), value: T('모델이 받는 글에 넣기', 'Put in the model input'), word: true, strong: true },
  ],
  width: PANEL_WIDTH,
  stackTight: true,
  at: AT.recap,
}

// ── 선과 흐름 ─────────────────────────────────────────────

/**
 * 학습 데이터에서 큰 모델의 맨 아래로. 보이는 변(앞·오른쪽)으로만 들어간다.
 * 넓은 배치: 학습 데이터(기둥의 왼쪽 앞)의 오른쪽 변 → 꺾여 기둥의 앞 변. 좁은 배치: 학습 데이터(기둥의 오른쪽 뒤)의 앞 변 → 꺾여 기둥의 오른쪽 변
 */
const readLink: Link = {
  from: 'pile',
  to: 'model',
  fromAnchor: { wide: { side: 'right', at: 0.6 }, tall: { side: 'bottom', at: 0.73 } },
  toAnchor: { wide: { side: 'bottom', at: 0.4 }, tall: { side: 'right', at: 0.52 } },
  via: { wide: [[40, 130]], tall: [[120, 50]] },
  label: T('읽기', 'reading'),
}

/** 10단계: 띠에서 큰 모델의 맨 아래로(7강 8단계와 같은 길). 좁은 배치에서 꺾이는 점의 y는 띠의 y + 25 */
const inputLink: Link = {
  from: 'window',
  to: 'model',
  fromAnchor: 'left',
  toAnchor: { wide: { side: 'right', at: 0.45 }, tall: { side: 'bottom', at: 0.85 } },
  via: { tall: [[82, AT.window10.tall[1] + 25]] },
  label: T('한꺼번에 읽기', 'read all at once'),
  // 320·360 화면(326·294 무대)은 띠와 기둥 사이 꺾은선이 짧아 긴 라벨이 들어가지 않으므로 짧은 이름으로 다시 자리를 찾는다
  shortLabel: T('읽기', 'read'),
}

/** 답은 맨 위 층을 지나 나오므로 지붕에서 다리 선으로 건너가 휴대폰에 내려앉는다(7강 8단계와 같다) */
const writeLink: Link = { from: 'model', to: 'phone', fromAnchor: { roof: 0.5 }, toAnchor: { roof: 0.5 }, over: 0 }

const writeStream: Flow = { id: 'write', route: ['write'], kind: 'token', mode: 'stream', rate: 2, delay: 1.2 }
/** 3단계: 연습 문제의 토큰이 다시 읽힌다(2단계의 읽기 묶음과 id가 달라 새로 흐른다) */
const practiceBurst: Flow = { ...readBurst(6), id: 'practice' }
const inputBurst: Flow = { ...readBurst(10), id: 'input', route: ['input'] }

/** 올라가기의 시간(초). 3단계는 읽기 묶음이 닿은 뒤에 오르고, 4단계는 맨 위에 닿은 뒤 후보 막대가 나온다 */
const CLIMB = { step3: 5, step4: 4, step6: 4 }
const CLIMB_AFTER_READ = 1.2
/** 점은 한 바퀴의 86%에서 맨 위에 닿고(stage.css의 stack-climb), 그때 후보 막대가 들어온다 */
const BARS_AFTER_CLIMB = Math.round(CLIMB.step4 * 0.86 * 1000)
/** 수정 신호: 세모 하나가 맨 위에서 맨 아래까지 내려가는 시간(초). 6단계에서는 점이 반쯤 올라간 뒤에 시작한다 */
const FIX = { seconds: 4, delay6: 2 }

// ── 7단계: 직접 해 보기 ──────────────────────────────────────

/** 조절 막대의 자리(1, 2, 3, 4) → 학습 진행률 0, 1, 10, 100% */
const learnedAt = (v: ControlValue): Learned => LEARNED[Math.max(0, Math.min(LEARNED.length - 1, Math.round(Number(v)) - 1))]
const DEFAULT_SLOT = LEARNED.length

const sliderText = (at: Learned) =>
  T(`${at === 0 ? '처음' : learnedText(at)} · ${readChip(readAt(at)).ko}`, `${at === 0 ? 'Start' : learnedText(at)} · ${readChip(readAt(at)).en}`)

const learnedView = (value: ControlValue) => {
  const at = learnedAt(value)
  const scene: Scene = {
    entities: { pile: pile({ lit: litSheets(at) }), model: model(), curve: curveCard(at), bars: guessBars({ at, place: AT.bars6 }) },
    links: { read: readLink },
    flows: [],
  }
  // 값을 바꾸면 스크린 리더가 읽어 준다(LessonPage의 aria-live 문단). 수 바로 뒤에는 조사를 붙이지 않는다
  const cs = candidatesAt(at)
  const announce = both((lang) => {
    const ranked = [...cs].sort((a, b) => b.pct[lang] - a.pct[lang])
    const top = ranked[0]
    const answer = cs.find((c) => c.answer)!
    const head =
      lang === 'ko'
        ? `학습 진행률 ${sliderText(at).ko}: 오차 ${errorAt(at)} · 1등 후보 "${top.label.ko}" ${pct(top.pct.ko)}`
        : `${at === 0 ? 'Start' : learnedText(at)} · ${tokenAmount({ n: readAt(at), lang: 'en', long: true })} tokens learned: error ${errorAt(at)} · top candidate "${top.label.en}" ${pct(top.pct.en)}`
    if (top.answer) return `${head}${lang === 'ko' ? '(정답)' : ' (right answer)'}`
    return lang === 'ko' ? `${head} · 정답 "${answer.label.ko}" ${pct(answer.pct.ko)}` : `${head} · right answer "${answer.label.en}" ${pct(answer.pct.en)}`
  })
  return { scene, metrics: learnedChips(at), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const row = ({ at, lang }: { at: Learned | 'once'; lang: Lang }) => candidatesAt(at).map((c) => `${c.label[lang]} ${c.pct[lang]}`).join(' · ')
const C0 = candidatesAt(0)
const C1 = candidatesAt(1)
const words = (lang: Lang) => PRACTICE.words[lang].join(' ')

const steps: Step[] = [
  {
    short: T('두 질문', 'Two questions'),
    chapter: 'problem',
    title: T('세탁법은 알고, 배송 공지는 몰라요', 'It knew the washing tip but not the shipping notice'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. ${DATES.today.ko}, 한 고객이 챗봇에게 두 가지를 물었어요. 챗봇 뒤의 모델은 지난 레슨의 큰 모델(${BIG.layers}층)이에요.`,
        `Back to the same online shop. On ${DATES.today.en}, a customer asked the chatbot two things. The model behind the chatbot is the big model (${BIG.layers} layers) from the last lesson.`,
      ),
      T(
        `첫째 질문은 <b>"${WASH_ASK.ko}"</b>였어요. 쇼핑몰 안내에는 세탁 이야기가 한 줄도 없어요. 그래도 챗봇은 <b>"${WASH_ANSWER.ko}"</b>라고 맞게 답했어요.`,
        `The first question was <b>"${WASH_ASK.en}"</b> The shop notes say nothing about washing, yet the chatbot answered correctly: <b>"${WASH_ANSWER.en}"</b>`,
      ),
      T(
        `둘째 질문은 <b>"${SHIP_ASK.ko}"</b>였어요. 쇼핑몰은 ${DATES.notice.ko}에 "${NOTICE.ko}" 공지를 올렸어요. 그런데 챗봇은 <b>"${SHIP_WRONG.ko}"</b>라고 틀리게 답했어요.`,
        `The second question was <b>"${SHIP_ASK.en}"</b> On ${DATES.notice.en}, the shop had posted a notice: "${NOTICE.en}." But the chatbot got it wrong: <b>"${SHIP_WRONG.en}"</b>`,
      ),
      T(
        `그림의 띠(모델이 받는 글)는 두 질문 모두 ${fmt(STRIP_BEFORE)}토큰이에요. 쇼핑몰 안내 ${STRIP.notes}토큰 뒤에 질문 ${STRIP.question}토큰이 붙었고, 배송 공지는 들어 있지 않아요. 운영자는 모델이 세탁법은 어디서 알았고, 배송 공지는 왜 몰랐는지 궁금해요.`,
        `In the picture, the strip (the model input) is ${fmt(STRIP_BEFORE)} tokens for both questions: ${STRIP.notes} tokens of shop notes followed by a ${STRIP.question}-token question, with no shipping notice in it. The shop owner wonders where the model got the washing tip, and why it missed the shipping notice.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('이 레슨의 토큰 수, 날짜, 확률은 모두 설명을 위한 예시예요. 실제 값은 모델마다 달라요.', 'Every token count, date and likelihood in this lesson is an example. Real values vary from model to model.'),
    },
    changes: [
      T(`+ 질문 말풍선 둘(넓은 화면에만): "${WASH_ASK.ko}" · "${SHIP_ASK.ko}"`, `+ Two question bubbles (wide screens only): "${WASH_ASK.en}" · "${SHIP_ASK.en}"`),
      T(`+ 띠: 쇼핑몰 안내 ${STRIP.notes} · 질문 ${STRIP.question}`, `+ The strip: shop notes ${STRIP.notes} · question ${STRIP.question}`),
      T(`+ 층을 쌓은 기둥: ${MODEL_NAME.ko}`, `+ Layer stack: ${MODEL_NAME.en}`),
      T('+ 답 둘: 세탁법은 맞는 답, 연말 배송은 틀린 답(빨간 테두리)', '+ Two answers: the washing tip right, the holiday shipping date wrong (red border)'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      // 휴대폰은 이 단계에서 하는 일이 없어서 두지 않는다(7강 1단계와 같다). 답을 쓰는 10단계에 나온다.
      // 좁은 배치에서는 기둥, 띠, 두 답이 무대를 다 쓰므로 질문 말풍선을 두지 않는다(질문은 본문에 있다)
      entities: {
        window: windowStrip(),
        model: model(),
        ask: { ...washAsk(), only: 'wide' },
        answer: washAnswer(),
        ask2: { ...shipAsk(), only: 'wide' },
        answer2: shipWrong(),
      },
      links: {},
      flows: [],
    },
  },
  {
    short: T('학습 데이터', 'Training data'),
    chapter: 'setup',
    title: T('모델은 아주 많은 글을 읽었어요', 'The model read a huge amount of text'),
    body: [
      T(
        `이유를 찾으려면 모델이 만들어질 때로 돌아가야 해요. 그때 모델은 웹 문서와 책, 여러 글 모음 같은 아주 많은 글을 읽어요. 이렇게 모델이 배우려고 읽는 글을 <span class="term">학습 데이터</span>라고 해요. 이 모델의 학습 데이터는 ${readProse.ko}이에요.`,
        `The reasons go back to when the model was made. While it's being made, a model reads a huge amount of text, such as web pages, books and other collections of writing. This text is called the <span class="term">training data</span>, and this model's training data comes to ${readProse.en}.`,
      ),
      T(
        `그림에서는 학습 데이터를 종이 ${SHEETS}장으로 쌓아 그렸어요. 종이 한 장이 ${SHEET_PROSE.ko}이라, 앞 단계의 띠에 그린 모델이 받는 글 ${fmt(STRIP_BEFORE)}토큰과는 크기가 아주 달라요. 이 레슨에서는 모델이 이 글로 무엇을 했는지 살펴봐요.`,
        `The picture draws the training data as a pile of ${SHEETS} paper sheets. Each sheet stands for ${SHEET_PROSE.en}, far more than the ${fmt(STRIP_BEFORE)}-token model input drawn as the strip in the last step. This lesson looks at what the model did with all this text.`,
      ),
    ],
    forBuilders: T(
      '이 단계를 사전 학습(pretraining)이라고 해요. 학습 데이터는 웹 크롤링으로 모은 글과 책, 코드, 논문 등으로 이루어진 말뭉치(corpus)이고, 중복 제거, 품질 필터링, 개인 정보 제거 같은 정제를 거쳐요. 요즘 큰 모델은 수조에서 수십조 토큰으로 학습해요.',
      'This stage is called pretraining. The training data is a corpus gathered from web crawls, books, code and papers, then cleaned with deduplication, quality filtering and removal of personal information. Large models today train on trillions to tens of trillions of tokens.',
    ),
    changes: [
      T('- 띠, 말풍선', '- The strip and the bubbles'),
      T(`+ 학습 데이터: ${READ_ALL.ko}(종이 ${SHEETS}장이 아래부터 쌓여요)`, `+ Training data: ${READ_ALL.en} (${SHEETS} sheets stack up from the bottom)`),
      T('+ 학습 데이터 → 큰 모델의 맨 아래: 읽기', '+ Training data → bottom of the big model: reading'),
      T(`~ 읽은 글 ${READ_ALL.ko}`, `~ Text read: ${READ_ALL.en}`),
    ],
    metrics: chips({ values: { read: READ_ALL } }),
    scene: {
      entities: { pile: pile({ build: true }), model: model() },
      links: { read: readLink },
      flows: [readBurst(10)],
    },
  },
  {
    short: T('연습 문제', 'Practice'),
    chapter: 'insight',
    title: T('다음 토큰을 맞히는 연습을 해요', 'It practices guessing the next token'),
    body: [
      T(
        '모델은 이 글을 읽으며 <span class="term">연습 문제</span>를 풀어요. 연습 문제는 학습 데이터로 바로 만들 수 있어요. 글의 한 자리에서 다음 토큰을 가리고, 모델이 앞의 글만 보고 가린 토큰을 맞혀 보게 해요.',
        'As it reads this text, the model works through <span class="term">practice questions</span>. The questions come straight from the text. At one spot, the next token is hidden, and the model guesses it from the text that comes before.',
      ),
      T(
        `그림의 연습 문제에서는 "${words('ko')}" 다음을 가렸어요. <span class="term">정답</span>은 원래 글에 있던 토큰이라, 사람이 문제마다 답을 달 필요가 없어요. 글의 자리마다 문제가 하나씩 나오므로 학습 데이터 전체가 연습 문제가 돼요.`,
        `The practice question in the picture hides what comes after "${words('en')}." The <span class="term">right answer</span> is the token that was in the original text, so no one has to write an answer for each question. Every spot in the text gives one question, so all of the training data turns into practice.`,
      ),
      T(
        '그림에서 연습 문제의 토큰은 학습 데이터에서 나와 모델의 맨 아래 층으로 들어가고, 지난 레슨처럼 맨 위 층까지 올라가요.',
        "In the picture, the question's tokens come from the training data and enter the model's bottom layer, then move up to the top layer as in the last lesson.",
      ),
    ],
    forBuilders: T(
      '정답을 글 자체에서 만드는 이 방식을 자기 지도 학습(self-supervised learning)이라고 해요. 다음 토큰 예측(next-token prediction)에서는 자리마다 앞의 토큰만 보게 하는 인과 마스크(causal mask)를 쓰므로, 글을 한 번 읽을 때 모든 자리의 다음 토큰을 함께 예측해요.',
      'Making the right answers from the text itself is called self-supervised learning. In next-token prediction, one pass over a text scores every position at once, thanks to a causal mask that lets each position see only the tokens before it.',
    ),
    changes: [
      T(`+ 연습 문제: ${PRACTICE.words.ko.join(' · ')} · ?(빈칸)`, `+ Practice question: ${PRACTICE.words.en.join(' · ')} · ? (the blank)`),
      T('+ 빈칸 아래 설명: "정답: 원래 글에 있어요"', "+ A note under the blank: Answer: it's in the original text"),
      T('~ 읽기: 연습 문제의 토큰이 다시 흘러요', "~ Reading: the practice question's tokens flow again"),
      T('+ 큰 모델의 앞 모서리를 오르는 점(읽기가 닿은 뒤)', "+ A dot climbing the big model's front edge, after the reading arrives"),
    ],
    metrics: chips({ values: { read: READ_ALL } }),
    scene: {
      entities: { pile: pile(), model: model({ climb: { kind: 'prompt', seconds: CLIMB.step3, delay: CLIMB_AFTER_READ } }), practice: practice(false) },
      links: { read: readLink },
      flows: [practiceBurst],
    },
  },
  {
    short: T('처음', 'At first'),
    chapter: 'insight',
    title: T('처음에는 엉뚱한 답을 내요', 'At first, its guesses are way off'),
    body: [
      T(
        `연습을 시작하기 전으로 가 볼게요. 지난 레슨에서 본 큰 모델의 숫자 ${NUMBERS.ko} 개는 처음에 무작위로 정해져요. 그래서 이때의 모델은 무엇을 읽어도 엉뚱한 후보에 확률을 매겨요.`,
        `Now go back to before the practice starts. ${NUMBERS.en.replace(/^about /, 'The roughly ')} numbers in the big model from the last lesson start out set at random. So at first, whatever the model reads, it gives its likelihoods to odd candidates.`,
      ),
      T(
        `연습 문제를 처음 풀 때 모델은 ${q(C0[0].label.ko)} 토큰과 ${q(C0[1].label.ko)} 토큰에 ${pct(C0[0].pct.ko)}씩, 정답 ${q(ANSWER.ko)} 토큰에는 ${pct(answerPct({ at: 0, lang: 'ko' }))}를 매겨요. 그림에서 점이 맨 위에 닿으면 후보 막대가 나타나요. 1등 후보 둘은 정답과 달라서 빨갛게 칠했어요. 빈칸 자리에는 이제 정답 ${q(ANSWER.ko)} 토큰이 드러나요.`,
        `On its first try at the practice question, the model gives the ${q(C0[0].label.en)} and ${q(C0[1].label.en)} tokens ${pct(C0[0].pct.en)} each, and the right answer, the ${q(ANSWER.en)} token, ${pct(answerPct({ at: 0, lang: 'en' }))}. In the picture, the candidate bars appear once the dot reaches the top, and the top two candidates are red because they differ from the right answer. The blank now shows the right answer, ${q(ANSWER.en)}.`,
      ),
      T(
        `연습 문제를 얼마나 틀렸는지는 <span class="term">오차</span>로 나타내요. 정답 토큰에 준 확률이 낮을수록 오차가 커요. 칩의 오차는 여러 연습 문제의 오차를 평균한 값이고, 연습을 시작하기 전의 값을 ${errorAt(0)}에 맞췄어요. 아직 연습하기 전이라 칩의 읽은 글은 ${readChip(0).ko}이고, 오차는 ${errorAt(0)}에서 시작해요.`,
        `The <span class="term">error</span> measures how far off a guess is. The lower the likelihood given to the right token, the bigger the error. The error on the chip is an average over many practice questions, with the start set to ${errorAt(0)}. The chips show the start too: the text read is still ${readChip(0).en}, and the error begins at ${errorAt(0)}.`,
      ),
    ],
    forBuilders: T(
      `파라미터는 작은 무작위 값으로 초기화(random initialization)해요. 실제로 재는 값은 정답 토큰 확률의 음의 로그(−log p)인 교차 엔트로피 손실(cross-entropy loss)이고, 이 레슨의 오차는 처음 값이 100이 되도록 맞춘 예시예요. 처음 모델은 어휘 전체에 확률을 거의 고르게 나눠 주므로 손실이 ln(어휘 크기) 근처예요. 어휘가 수만~수십만 토큰이라 실제 첫 확률은 토큰마다 0.001% 안팎이고, 그림의 ${pct(C0[0].pct.ko)}와 ${pct(answerPct({ at: 0, lang: 'ko' }))}는 눈에 보이도록 키운 예시예요.`,
      `Parameters start as small random values (random initialization). The error here is an example scaled so the start equals 100; the real quantity is the cross-entropy loss, the negative log of the probability given to the right token (−log p). An untrained model spreads probability almost evenly over the vocabulary, so its loss sits near ln(vocabulary size). With vocabularies of tens to hundreds of thousands of tokens, a real first guess gives each token around 0.001%; the picture's ${pct(C0[0].pct.en)} and ${pct(answerPct({ at: 0, lang: 'en' }))} are enlarged examples so they show up.`,
    ),
    changes: [
      T('- 빈칸 아래 설명', '- The note under the blank'),
      T(`~ 연습 문제: 빈칸에 정답 ${q(ANSWER.ko)} 토큰이 드러나요`, `~ Practice question: the blank shows the right answer, ${q(ANSWER.en)}`),
      T('~ 오르는 점: 맨 아래부터 다시', '~ The climbing dot starts again from the bottom'),
      T(`+ 후보 막대 "${BARS_TITLE.ko}": ${row({ at: 0, lang: 'ko' })}(점이 맨 위에 닿은 뒤, 1등 둘이 빨강)`, `+ Bars '${BARS_TITLE.en}': ${row({ at: 0, lang: 'en' })}, once the dot reaches the top (the top two red)`),
      T(`~ 읽은 글 ${readChip(0).ko}, 오차 ${errorAt(0)}`, `~ Text read: ${readChip(0).en}, error: ${errorAt(0)}`),
    ],
    metrics: learnedChips(0),
    scene: {
      entities: {
        pile: pile({ lit: 0 }),
        model: model({ climb: { kind: 'prompt', seconds: CLIMB.step4 } }),
        practice: practice(true),
        bars: { ...guessBars({ at: 0 }), enterDelay: BARS_AFTER_CLIMB },
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('고치기', 'Fixing'),
    chapter: 'insight',
    title: T('정답 쪽으로 숫자를 조금 고쳐요', 'The numbers move a little toward the right answer'),
    body: [
      T(
        `연습 문제를 풀 때마다 오차만큼 숫자를 <span class="term">고쳐요</span>. 정답 ${q(ANSWER.ko)} 토큰의 확률이 조금 오르도록, 숫자 ${NUMBERS.ko} 개를 모두 정답 쪽으로 아주 조금씩 바꿔요.`,
        `After each practice question, the numbers get <span class="term">fixed</span> in proportion to the error. All ${NUMBERS.en.replace(/^about /, 'of the roughly ')} numbers shift a tiny bit toward the right answer, so the likelihood of the ${q(ANSWER.en)} token rises a little.`,
      ),
      T(
        `${q(ANSWER.ko)} 토큰의 숫자 목록만 고쳐서는 이 문제를 더 잘 맞히지 못해요. 답은 ${BIG.layers}층을 모두 거친 계산에서 나오므로 모든 숫자를 함께 조금씩 고쳐요. 그림에서 왼쪽 모서리의 아래쪽 화살표를 따라 맨 위 판에서 맨 아래 판까지 내려가는 세모가 숫자를 고치는 신호예요. 실제로도 맨 위 층부터 한 층씩 내려가며 고칠 양을 정해요.`,
        `Fixing only the ${q(ANSWER.en)} token's own list wouldn't be enough: the answer comes out of all ${BIG.layers} layers, so every number moves a little at once. In the picture, the triangles traveling down the downward arrow on the left edge, from the top slab to the bottom slab, are the signal fixing the numbers. A real model also works out how much to fix layer by layer, starting at the top and going down.`,
      ),
      T(
        `한 번에 고치는 양은 아주 작아서, ${q(ANSWER.ko)} 토큰의 확률은 ${pct(answerPct({ at: 0, lang: 'ko' }))}에서 ${pct(answerPct({ at: 'once', lang: 'ko' }))}로 오를 뿐이에요. 이 문제 하나는 조금 나아졌지만 학습 데이터 전체의 오차는 거의 그대로라서, 칩도 ${errorAt(0)} 그대로예요.`,
        `Each fix is tiny. The ${q(ANSWER.en)} token only goes from ${pct(answerPct({ at: 0, lang: 'en' }))} to ${pct(answerPct({ at: 'once', lang: 'en' }))}. This one question got a little better, but the error across all the training data is almost unchanged, so the chip still reads ${errorAt(0)}.`,
      ),
    ],
    forBuilders: T(
      '역전파(backpropagation)가 손실의 기울기(gradient)를 맨 위 층부터 거꾸로 구하고, 경사 하강(gradient descent, 실제로는 Adam 같은 최적화 기법)이 모든 파라미터를 그 반대 방향으로 조금 옮겨요. 한 번에 옮기는 양은 학습률(learning rate)이 정하고, 너무 크면 학습이 불안정해져요.',
      'Backpropagation computes the gradient of the loss, working backward from the top layer, and gradient descent (in practice an optimizer such as Adam) moves every parameter a small step against it. The learning rate sets the step size; too large and training becomes unstable.',
    ),
    changes: [
      T('- 오르는 점', '- The climbing dot'),
      T('+ 맨 위 판에서 맨 아래 판으로 내려가는 세모 셋: 숫자를 고치는 신호(왼쪽 모서리의 안내 선과 아래 화살촉)', '+ Three triangles moving down from the top slab to the bottom slab: the signal fixing the numbers, with a guide line and a downward arrowhead on the left edge'),
      T(`~ 후보 막대: ${row({ at: 'once', lang: 'ko' })}(정답 ${answerPct({ at: 0, lang: 'ko' })} → ${answerPct({ at: 'once', lang: 'ko' })})`, `~ Candidate bars: ${row({ at: 'once', lang: 'en' })} (the right answer ${answerPct({ at: 0, lang: 'en' })} → ${answerPct({ at: 'once', lang: 'en' })})`),
    ],
    metrics: chips({ values: { read: readChip(0), error: errorChip(errorAt(0)) } }),
    scene: {
      entities: { pile: pile({ lit: 0 }), model: model({ fix: { seconds: FIX.seconds } }), practice: practice(true), bars: guessBars({ at: 'once' }) },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('되풀이', 'Repeat'),
    chapter: 'insight',
    title: T('숫자를 수백만 번 고쳐요', 'The numbers get fixed millions of times'),
    body: [
      T(
        '이제 학습 데이터 전체에서 연습 문제를 풀고 숫자를 고치는 일을 되풀이해요. 실제로는 수백만 토큰의 연습 문제를 한 묶음으로 풀고, 묶음마다 숫자를 한 번 고쳐요. 그래도 숫자를 고치는 횟수는 수백만 번이에요.',
        'Now the model works through practice questions across all of the training data, fixing its numbers again and again. In practice, it solves the questions for millions of tokens as one group and fixes the numbers once per group. Even so, the numbers still get fixed millions of times.',
      ),
      T(
        `그림의 곡선 카드는 그동안 오차가 어떻게 바뀌었는지 보여 줘요. 학습 데이터의 1%를 읽었을 때 ${errorAt(1)}, 10%를 읽었을 때 ${errorAt(10)}, 다 읽으면 ${errorAt(100)}까지 내려가요. 처음에는 빨리 내려가다가 뒤로 갈수록 천천히 내려가고, 0까지는 내려가지 않아요. 다음 토큰은 정답이 하나로 정해지지 않을 때가 많거든요. "7일" 다음에는 ${q(ANSWER.ko)} 토큰도, "이내" 토큰도 올 수 있어요.`,
        `The curve card shows the error along the way. It falls to ${errorAt(1)} after 1% of the text, ${errorAt(10)} after 10%, and ${errorAt(100)} once all of it is read. It drops fast at first, then more and more slowly, and it never reaches 0. The next token often has more than one good answer: after "within 7," both "days" and "business" can come next.`,
      ),
      T(
        '다섯 번째 레슨에서 본 단어의 숫자 목록도, 지난 레슨의 층 안 숫자도 모두 이렇게 정해졌어요. "환불"과 "반품"처럼 비슷한 자리에 쓰이는 단어는 비슷한 연습 문제의 정답으로 나와서, 고치는 동안 숫자 목록도 비슷해졌어요.',
        'The lists of numbers for each word in the fifth lesson and the numbers inside the layers in the last lesson were all set this way. Words used in similar spots, like "refund" and "return," turn up as the right answers to similar practice questions, so their lists of numbers grew alike as they were fixed.',
      ),
    ],
    forBuilders: T(
      `한 번에 묶는 토큰 수가 배치(batch) 크기이고, 큰 모델은 수백만 토큰을 한 배치로 써요. 배치 하나로 파라미터를 한 번 고치는 것이 스텝(step)이에요. 학습 연산은 대략 6 × 파라미터 수 × 토큰 수 FLOPs라서, 이 레슨의 큰 모델이면 6 × ${NUMBERS.ko.replace('약 ', '')} × ${tokenAmount({ n: TEXT_READ, lang: 'ko' })} ≈ ${sciText(TRAIN_COMPUTE)} FLOPs예요. 연산량, 데이터, 모델 크기가 늘수록 손실이 거듭제곱 법칙(power law)을 따라 줄어든다는 관찰을 스케일링 법칙(scaling laws)이라고 해요.`,
      `The number of tokens grouped together is the batch size, and large models use batches of millions of tokens. One parameter update per batch is a step. Training compute is roughly 6 × parameters × tokens FLOPs, so for this lesson's big model it's 6 × ${NUMBERS.en.replace('about ', '')} × ${tokenAmount({ n: TEXT_READ, lang: 'en', long: true })} ≈ ${sciText(TRAIN_COMPUTE)} FLOPs. Scaling laws describe how the loss falls as a power law in compute, data and model size.`,
    ),
    changes: [
      T('- 연습 문제', '- The practice question'),
      T(`+ 곡선 카드: 오차 ${errorAt(0)}에서 ${errorAt(100)}까지, 지금 자리 100%`, `+ Curve card: the error from ${errorAt(0)} down to ${errorAt(100)}, now at 100%`),
      T('+ 오르는 점(다시). 내려가는 세모도 함께 움직여요', '+ The climbing dot again, together with the triangles moving down'),
      T('~ 학습 데이터: 종이 모두 강조 색(다 읽음)', '~ Training data: every sheet highlighted (all read)'),
      T(`~ 후보 막대: ${row({ at: 100, lang: 'ko' })}(정답이 1등)`, `~ Candidate bars: ${row({ at: 100, lang: 'en' })} (the right answer on top)`),
      T(`~ 읽은 글 ${READ_ALL.ko}, 오차 ${errorAt(100)}`, `~ Text read: ${READ_ALL.en}, error: ${errorAt(100)}`),
    ],
    metrics: learnedChips(100),
    scene: {
      entities: {
        pile: pile({ lit: SHEETS }),
        model: model({ climb: { kind: 'prompt', seconds: CLIMB.step6 }, fix: { seconds: FIX.seconds, delay: FIX.delay6 } }),
        curve: curveCard(100),
        bars: guessBars({ at: 100, place: AT.bars6 }),
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('직접 해 보기', 'Try it'),
    chapter: 'insight',
    title: T('학습 진행률을 바꿔 보세요', 'Change how much it has learned'),
    body: [
      T(
        `그림 아래의 조절 막대로 <span class="term">학습 진행률</span>을 ${LEARNED.map(learnedText).join(', ')} 가운데 하나로 바꿀 수 있어요. 학습 진행률은 학습 데이터 가운데 지금까지 연습을 마친 비율이에요. 종이의 강조 색, 곡선 위의 점, 후보 막대, 칩이 함께 바뀌어요.`,
        `With the slider under the picture, you can set <span class="term">how much it has learned</span> to ${LEARNED.slice(0, -1).map(learnedText).join(', ')} or ${learnedText(100)}: the share of the training data that the model has practiced on. The highlighted sheets, the dot on the curve, the candidate bars and the chips change together.`,
      ),
      T(
        `1%만 읽어도 ${q(C1[0].label.ko)} 토큰과 ${q(C1[1].label.ko)} 토큰처럼 어느 글에나 흔한 토큰의 확률이 먼저 올라요. 정답 ${q(ANSWER.ko)} 토큰은 아직 ${answerRank(1)}등이에요. 10%쯤 읽으면 정답이 1등이 되고, 다 읽으면 정답의 확률이 ${pct(answerPct({ at: 100, lang: 'ko' }))}까지 올라요. 칩의 오차도 ${LEARNED.map(errorAt).join(', ')} 순으로 내려가요.`,
        `After only 1%, tokens that are common everywhere, like ${q(C1[0].label.en)} and ${q(C1[1].label.en)}, rise first. The right answer, ${q(ANSWER.en)}, is still ${EN_ORDINAL[answerRank(1) - 1]}. Around 10%, it becomes the top candidate, and after all the text, its likelihood reaches ${pct(answerPct({ at: 100, lang: 'en' }))}. The error chip falls along with it: ${LEARNED.slice(0, -1).map(errorAt).join(', ')} and ${errorAt(100)}.`,
      ),
    ],
    forBuilders: T(
      `이 예시 모델은 파라미터 하나에 약 ${TOKENS_PER_NUMBER} 토큰을 읽었어요(${tokenAmount({ n: TEXT_READ, lang: 'ko' })} ÷ ${NUMBERS.ko.replace('약 ', '')}). 연산량이 정해져 있을 때는 파라미터당 약 20 토큰이 가장 효율적이라는 연구(compute-optimal scaling, 2022)가 있지만, 요즘은 서비스 비용을 줄이려고 작은 모델을 그보다 훨씬 많은 토큰으로 학습시켜요.`,
      `This example model read about ${TOKENS_PER_NUMBER} tokens per parameter (${tokenAmount({ n: TEXT_READ, lang: 'en' })} ÷ ${NUMBERS.en.replace('about ', '')}). A 2022 study on compute-optimal scaling found about 20 tokens per parameter to be the most efficient for a fixed compute budget, but teams now train smaller models on far more tokens than that to cut serving costs.`,
    ),
    changes: [
      T('- 오르는 점과 내려가는 세모', '- The climbing dot and the triangles moving down'),
      T(`+ 직접 해 보기: 학습 진행률(${LEARNED.map(learnedText).join(' · ')})`, `+ Try it: how much it has learned (${LEARNED.map(learnedText).join(' · ')})`),
      T('~ 학습 데이터: 학습 진행률만큼 종이가 강조 색', '~ Training data: sheets highlighted as far as it has learned'),
      T('~ 곡선 카드의 점, 후보 막대, 칩이 학습 진행률을 따라 바뀌어요', '~ The dot on the curve card, the candidate bars and the chips follow how much it has learned'),
    ],
    control: {
      type: 'slider',
      id: 'learned',
      label: T('학습 진행률', 'How much it has learned'),
      min: 1,
      max: LEARNED.length,
      step: 1,
      initial: DEFAULT_SLOT,
      format: (v) => sliderText(learnedAt(v)),
    },
    view: learnedView,
    ...learnedView(DEFAULT_SLOT),
  },
  {
    short: T('경향', 'Patterns'),
    chapter: 'insight',
    title: T('글이 아니라 경향이 남아요', 'Patterns stay, not the text itself'),
    body: [
      T(
        `처음의 세탁 질문으로 돌아가요. 학습 데이터를 다 읽은 모델에는 글 자체가 아니라 글의 <span class="term">경향</span>이 남아요. 여기서 경향은 어떤 말 다음에 어떤 말이 흔히 오는지를 말해요. 숫자 ${NUMBERS.ko} 개에 ${readProse.ko}의 글을 그대로 담을 수는 없어서, 다음 토큰을 맞히는 데 도움이 된 경향이 숫자에 남았어요.`,
        `Back to the washing question. What stays in the model after all that reading is the <span class="term">patterns</span> in the text, not the text itself. A pattern is what tends to come after what in the training data. ${NUMBERS.en.replace(/^about/, 'About')} numbers can't hold ${readProse.en.replace(/^about /, '')} of text word for word, so the patterns that helped guess the next token stayed in the numbers.`,
      ),
      T(
        '학습 데이터에서 세탁 이야기 뒤에는 "세탁망", "찬물", "그늘" 같은 말이 흔히 왔어요. 모델은 처음 보는 질문에도 이 경향을 따라 그럴듯하게 이어 썼고, 이번에는 맞았어요. 이 경향이 세탁법을 맞힌 이유 가운데 하나예요. 네 번째 레슨에서 챗봇이 있지도 않은 첫 구매 쿠폰을 있다고 답한 것도 이런 경향에서 나왔어요. 첫 구매 쿠폰을 주는 쇼핑몰이 많아서 "네"라는 답이 흔했거든요.',
        'In the training data, words like "mesh bag," "cold" and "shade" often came after laundry talk. Following that pattern, the model wrote a likely continuation for a question it had never seen, and this time it was right. That pattern is one of the reasons it got the washing question right. The same kind of pattern led the chatbot in the fourth lesson to say a first-order coupon existed when there wasn\'t one: many shops offer one, so "Yes" was the common answer.',
      ),
      T(
        '모델은 글을 다 읽은 뒤에 질문과 좋은 답을 짝지은 대화 예시로 한 번 더 배워요. 그래서 고객의 질문을 받으면 질문 뒤에 이어질 법한 글 대신 답을 써요.',
        "After reading all the text, the model learns once more from chat examples that pair questions with good answers. That's why it answers a customer's question instead of continuing the text.",
      ),
    ],
    forBuilders: T(
      '모델에는 대체로 일반화된 경향이 남지만, 학습 데이터에 여러 번 나온 글은 거의 그대로 외우기도 해요(memorization). 그래서 개인 정보나 저작권이 있는 글이 그대로 나올 위험이 있고, 중복 제거가 이 위험을 줄여요. 대화 예시로 다시 배우는 단계를 사후 학습(post-training)이라고 해요. 지도 미세 조정(SFT)과, 사람이나 모델의 선호를 이용하는 강화 학습(RLHF, RLAIF)이 여기에 들어요.',
      'Models mostly capture general patterns, but text that appears many times in the training data can be memorized almost word for word. That risks reproducing personal information or copyrighted text, and deduplication reduces it. Learning again from chat examples is post-training: supervised fine-tuning (SFT) on instructions, then reinforcement learning from human or AI preferences (RLHF, RLAIF).',
    ),
    changes: [
      T('- 직접 해 보기, 곡선 카드, 후보 막대', '- Try it, the curve card and the candidate bars'),
      T(`+ 질문 말풍선(넓은 화면에만): "${WASH_ASK.ko}"`, `+ The question bubble (wide screens only): "${WASH_ASK.en}"`),
      T('+ 답 말풍선: 세탁법(맞는 답)', '+ The answer bubble: the washing tip (right)'),
      T('+ 표 "남은 것(예시)": 세탁 이야기 뒤 · 비슷한 자리의 단어 · 날짜 세기', "+ Panel 'What stayed (examples)': after laundry · words in similar spots · counting dates"),
    ],
    metrics: learnedChips(100),
    scene: {
      entities: { pile: pile({ lit: SHEETS }), model: model(), ask: { ...washAsk(AT.ask8), only: 'wide' }, answer: washAnswer(AT.answer8), panel: keptCard },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('학습 시점', 'Learned until'),
    chapter: 'problem',
    title: T(`${DATES.cutoff.ko} 뒤의 일은 몰라요`, `It knows nothing after ${DATES.cutoff.en}`),
    body: [
      T(
        `이번에는 배송 질문이에요. 모델을 만든 사람들은 올해 ${DATES.cutoff.ko}까지 나온 글을 모아 모델에게 읽혔어요. 이 강의에서는 이때를 <span class="term">학습 시점</span>이라고 불러요. 그 뒤에 생긴 일은 모델이 읽은 적이 없어서 숫자에 남아 있지 않아요.`,
        `Now the shipping question. The people who made the model gathered text written up to ${DATES.cutoff.en} of this year and had the model read it. This course calls ${DATES.cutoff.en} the model's "<span class="term">learned until</span>" point. Whatever happened after it never appeared in the training data, so it isn't in the numbers.`,
      ),
      T(
        `쇼핑몰은 ${DATES.notice.ko}에 배송 공지를 올렸어요. 학습 시점보다 한참 뒤라 모델은 이 공지를 읽은 적이 없어요. 그림에서는 "${SHEET_NAME.ko}" 종이를 학습 데이터 밖에 점선으로 따로 그렸어요.`,
        `The shop posted its shipping notice on ${DATES.notice.en}, long after that point, so the model never read it. In the picture, the "${SHEET_NAME.en}" sheet stands apart from the training data, outlined in dashes.`,
      ),
      T(
        `그래서 모델은 지난해까지의 글에 흔하던 날짜로 답했어요. 연말 배송 마감을 "${DATES.wrong.ko}" 무렵으로 적은 쇼핑몰이 많았고, 이것이 챗봇이 틀리게 답한 이유 가운데 하나예요. 모델은 오늘이 며칠인지도 몰라요. 지난 레슨의 오늘 날짜(${DATES.lastLesson.ko})도 운영자가 모델이 받는 글에 넣어 준 것이었어요.`,
        `So the model answered with a date that was common in text from past years. Many shops have listed holiday shipping deadlines around "${DATES.wrong.en}," and that's one of the reasons for the wrong answer. The model doesn't know today's date either. In the last lesson, today's date (${DATES.lastLesson.en}) was also something the shop owner put in the model input.`,
      ),
    ],
    forBuilders: T(
      '이 시점을 지식 컷오프(knowledge cutoff)라고 해요. 컷오프 뒤 출시까지 보통 몇 달이 걸리고 출시한 뒤에도 오래 쓰므로, 모델이 모르는 기간은 점점 길어져요. 오늘 날짜는 보통 시스템 프롬프트에 넣어 줘요.',
      'This date is the knowledge cutoff. Release usually comes months after it, and the model stays in use long after release, so the gap it knows nothing about keeps growing. Today\'s date is usually supplied in the system prompt.',
    ),
    changes: [
      T('- 표 "남은 것(예시)", 세탁 질문과 답', "- Panel 'What stayed (examples)', the washing question and answer"),
      T(`~ 학습 데이터의 이름: ${PILE_UNTIL.ko}`, `~ Name of the training data: ${PILE_UNTIL.en}`),
      T(`+ 따로 놓인 종이: ${SHEET_NAME.ko}(점선)`, `+ A separate sheet: ${SHEET_NAME.en} (dashed)`),
      T(`+ 표 "학습 시점": ${DATES.cutoff.ko} · ${DATES.notice.ko} · ${DATES.today.ko}`, `+ Panel 'Learned until': ${DATES.cutoff.en} · ${DATES.notice.short} · ${DATES.today.short}`),
      T(`+ 질문 말풍선(넓은 화면에만): "${SHIP_ASK.ko}"`, `+ The question bubble (wide screens only): "${SHIP_ASK.en}"`),
      T('+ 답 말풍선: 틀린 답(빨간 테두리)', '+ The answer bubble: the wrong answer (red border)'),
      T(`~ 학습 시점 ${DATES.cutoff.ko}`, `~ Learned until: ${DATES.cutoff.en}`),
    ],
    metrics: chips({ values: { read: READ_ALL, error: errorChip(errorAt(100)), until: UNTIL_CHIP } }),
    scene: {
      entities: {
        pile: pile({ label: PILE_UNTIL, lit: SHEETS }),
        sheet,
        model: model(),
        ask2: { ...shipAsk(AT.ask8), only: 'wide' },
        answer2: shipWrong(AT.answer9),
        panel: untilCard,
      },
      links: { read: readLink },
      flows: [],
    },
  },
  {
    short: T('공지 넣기', 'Add the notice'),
    chapter: 'solution',
    title: T('새 소식은 모델이 받는 글에 넣어요', 'New facts go in the model input'),
    body: [
      T(
        `운영자는 배송 공지를 모델이 받는 글에 넣기로 했어요. 그림의 띠에서 쇼핑몰 안내와 질문 사이에 새 공지 ${STRIP.notice}토큰이 끼워져, 모델이 받는 글은 ${fmt(STRIP_AFTER)}토큰이 됐어요.`,
        `The shop owner decided to put the shipping notice in the model input. In the strip, ${STRIP.notice} tokens of new notice slot in between the shop notes and the question, and the model input grows to ${fmt(STRIP_AFTER)} tokens.`,
      ),
      T(
        `이번에는 모델이 공지를 보고 <b>"${SHIP_RIGHT.ko}"</b>라고 맞게 답했어요. 모델은 다시 배우지 않았고 숫자도 그대로예요. 네 번째 레슨에서처럼 모델이 받는 글에 답의 근거를 넣어 준 거예요.`,
        `This time, the model read the notice and answered correctly: <b>"${SHIP_RIGHT.en}"</b> The model didn't learn anything new, and its numbers stayed the same. Putting the answer's source in the model input is the same method as in the fourth lesson.`,
      ),
      T(
        `공지가 ${DATES.cutoff.ko} 전에 올라왔더라도, 한 쇼핑몰의 공지 한 줄은 경향으로 남기 어려워요. 그래서 쇼핑몰에만 있는 정보는 모델이 받는 글에 넣어 줘요.`,
        `Even if the notice had gone up before ${DATES.cutoff.en}, one line from one shop would hardly stay as a pattern. That's why a shop's own facts go in the model input.`,
      ),
      T(
        '질문을 받을 때마다 알맞은 글을 찾아 모델이 받는 글에 넣는 방법은 네 번째 모듈 "검색과 지식"에서 다뤄요.',
        'How to find the right text and add it to the model input for each question is covered in the fourth module, "Search and knowledge."',
      ),
    ],
    forBuilders: T(
      '새 소식을 넣으려고 모델을 다시 학습시키면 비용과 시간이 많이 들어요. 그래서 보통 검색 증강 생성(RAG)을 써서, 질문을 받을 때마다 관련 문서를 찾아 프롬프트에 넣어요. 가격, 재고, 공지처럼 자주 바뀌는 정보일수록 이 방식이 알맞아요.',
      'Retraining a model to add new facts takes a lot of time and money. Teams usually use retrieval-augmented generation (RAG) instead, finding relevant documents for each request and adding them to the prompt. The more often a fact changes (prices, stock, notices), the better this fits.',
    ),
    changes: [
      T('- 학습 데이터, 따로 놓인 종이, 읽기 선, 표 "학습 시점"', "- The training data, the separate sheet, the reading line and the panel 'Learned until'"),
      T('+ 휴대폰', '+ The phone'),
      T(
        `+ 띠: 쇼핑몰 안내 ${STRIP.notes} · 새 공지 ${STRIP.notice} · 질문 ${STRIP.question}`,
        `+ The strip: shop notes ${STRIP.notes} · new notice ${STRIP.notice} · question ${STRIP.question}`,
      ),
      T(`+ 띠의 표시: ${MARK_NOTICE.ko}`, `+ A tag on the strip: ${MARK_NOTICE.en}`),
      T('+ 띠 → 큰 모델의 맨 아래: 한꺼번에 읽기', '+ Strip → bottom of the big model: read all at once'),
      T('+ 큰 모델의 맨 위 → 고객: 답을 써요', '+ Top of the big model → customer: the answer is written'),
      T('~ 답 말풍선: 맞는 답(공지를 보고)', '~ The answer bubble: the right answer, from the notice'),
    ],
    metrics: chips({ values: { read: READ_ALL, error: errorChip(errorAt(100)), until: UNTIL_CHIP } }),
    scene: {
      entities: {
        phone,
        window: windowStrip({ notice: true }),
        model: model(),
        ask2: { ...shipAsk(AT.ask8), only: 'wide' },
        answer2: shipRight(),
      },
      links: { input: inputLink, write: writeLink },
      flows: [inputBurst, writeStream],
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('어디서 배웠나', 'Where it learned'),
    body: [
      T(
        `정리해 볼게요. 모델은 만들어질 때 ${readProse.ko}의 글을 읽으며 다음 토큰을 맞히는 연습을 했어요. 처음에는 숫자가 무작위로 정해져 있어서 엉뚱한 답을 냈고, 연습 문제를 풀 때마다 오차만큼 모든 숫자를 정답 쪽으로 조금씩 고쳤어요. 이 과정을 되풀이하면서 오차가 ${errorAt(0)}에서 ${errorAt(100)}까지 내려갔어요.`,
        `To sum up, while it was being made, the model read ${readProse.en} and practiced guessing the next token. At first its numbers were random, so its guesses were way off. After each practice question, all the numbers got fixed a little toward the right answer, in proportion to the error. Repeating those fixes brought the error down from ${errorAt(0)} to ${errorAt(100)}.`,
      ),
      T(
        `그래서 모델에는 학습 데이터의 경향이 남았고, 학습 시점인 ${DATES.cutoff.ko} 뒤의 일은 남지 않았어요. 이제 운영자의 두 질문에 답할 수 있어요. 챗봇이 세탁법을 맞힌 이유 가운데 하나는 학습 데이터의 경향이에요. 배송 공지는 ${DATES.cutoff.ko} 뒤에 올라와 모델이 읽지 못했고, 모델이 받는 글에 넣어 주자 챗봇이 맞게 답했어요.`,
        `So the patterns in the training data stayed in the model, and nothing after its learned-until point of ${DATES.cutoff.en} did. That answers both of the shop owner's questions. One reason the washing tip came out right is the patterns in the training data. The shipping notice went up after ${DATES.cutoff.en}, so the model never read it, and once the notice was in the model input, the chatbot answered correctly.`,
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `이어지는 레슨은 ${NEXT_MODULE.title.ko} 모듈의 첫 레슨 "${NEXT.title.ko}"예요. 새 소식처럼 모델이 배우지 못한 것은 모델이 받는 글로 알려 줘야 하니, 그 글을 어떻게 구성하는지 봐요.`,
        `Up next is "${NEXT.title.en}," the first lesson of the ${NEXT_MODULE.title.en} module. Anything the model never learned, like new facts, has to reach it through the model input, so that lesson looks at how to put that input together.`,
      ),
    },
    forBuilders: T(
      '큰 모델의 사전 학습에는 수천 개의 GPU로 몇 주에서 몇 달이 걸리고, 비용이 수천만 달러를 넘기도 해요. 그래서 보통은 한 번 학습한 모델을 사후 학습과 검색으로 보완하며 오래 써요.',
      'Pretraining a large model takes thousands of GPUs for weeks to months, and the cost can run past tens of millions of dollars. So teams usually keep one pretrained model in use for a long time, adapting it with post-training and retrieval.',
    ),
    changes: [
      T('- 휴대폰, 띠, 말풍선, 한꺼번에 읽기 선, 답을 쓰는 선', '- The phone, the strip, the bubbles, the read line and the answer line'),
      T(`+ 학습 데이터(${READ_ALL.ko}, 종이 모두 강조 색)와 읽기 선`, `+ The training data (${READ_ALL.en}, every sheet highlighted) and the reading line`),
      T('+ 요약표: 학습 데이터 · 연습 · 오차 · 학습 시점 · 새 소식', '+ Panel: training data · practice · error · learned until · new facts'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({ values: {} }),
    scene: {
      entities: { pile: pile({ lit: SHEETS }), model: model(), recap },
      links: { read: readLink },
      flows: [],
    },
  },
]

export const whereItLearned: Lesson = {
  id: 'where-it-learned',
  title: T('어디서 배웠나', 'Where it learned'),
  summary: T(
    '모델이 아주 많은 글로 다음 토큰을 맞히는 연습을 하며 숫자를 고쳐 간 과정을 보고, 세탁법은 알고 며칠 전 배송 공지는 몰랐던 이유를 찾아봐요.',
    'See how a model sets its numbers by practicing next-token guesses on a huge amount of text, and find out why it knew a washing tip but missed a shipping notice from a few days earlier.',
  ),
  minutes: 12,
  level: 'beginner',
  track: 'everyone',
  // 칩 순서: 읽은 글, 오차, 학습 시점. 390 화면에서 세 칩이 한 줄에 들어가도록 칩 이름을 짧게 쓴다
  metrics: [
    { id: 'read', label: T('읽은 글', 'Text read'), icon: 'pile' },
    { id: 'error', label: T('오차', 'Error'), icon: 'curve' },
    { id: 'until', label: T('학습 시점', 'Learned until'), icon: 'calendar' },
  ],
  // 수정 신호(fix)는 흐름이 아니라 기둥의 움직임이지만, 아래로 내려가는 세모가 무엇인지 그림 밑에서 알 수 있도록 범례에 이름을 둔다(설계 5절)
  legend: ['prompt', 'fix', 'token'],
  legendNames: { prompt: T('모델이 읽는 토큰', 'Tokens being read'), fix: T('숫자를 고치는 신호', 'Fixing the numbers'), token: T('모델이 쓴 토큰', 'Tokens written') },
  goals: [
    { text: T('모델은 아주 많은 글을 읽으며 다음 토큰을 맞히는 연습으로 배운다는 것을 알아요', 'Know that a model learns by reading a huge amount of text and practicing guessing the next token'), step: 3 },
    { text: T('처음에는 숫자가 무작위로 정해져 있고, 연습 문제를 풀 때마다 오차만큼 모든 숫자를 정답 쪽으로 조금씩 고친다는 것을 알아요', 'Know that the numbers start out random, and that after each practice question, all of them get fixed toward the right answer in proportion to the error'), step: 5 },
    { text: T('연습을 되풀이할수록 오차가 줄고, 단어의 숫자 목록과 층 안의 숫자가 이렇게 정해진다는 것을 알아요', 'Know that repeated practice lowers the error, and that this sets both the lists of numbers for words and the numbers inside the layers'), step: 6 },
    { text: T('모델에는 학습 데이터가 통째로 남지 않고 경향이 남아서, 처음 보는 질문에도 그럴듯하게 답하는 이유를 말할 수 있어요', 'Explain why patterns stay in the model instead of whole texts, and why it can answer questions it has never seen'), step: 8 },
    { text: T('학습 시점 뒤의 일은 모르므로, 새 소식은 모델이 받는 글에 넣어 줘야 한다는 것을 말할 수 있어요', 'Explain why a model knows nothing after its learned-until point, and why new facts have to go in the model input'), step: 10 },
  ],
  steps,
}
