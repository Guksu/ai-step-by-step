// 어디서 배웠나(8강). 학습 데이터의 양, 연습 문제, 학습 진행률에 따른 후보와 오차, 학습 시점, 모델이 받는 글.
// 수는 모두 여기에 데이터로 두고, 본문의 "약 15조"·칩의 "1,500억"·곡선 위의 자리도 여기서 만든다.
// 무대의 학습 데이터와 곡선 카드, 후보 막대, 지표 칩, 본문, 7단계 스크린 리더 안내, 요약표가 모두 이 파일의 값을 쓰므로 서로 어긋날 수 없다.
// 숫자는 예시다(설계 docs/lessons/08-where-it-learned.md 3절). 7강과 겹치는 수(층 수, 숫자 개수)는 layers.ts에서 가져온다.
import type { Lang, Text } from '../../engine/types'
import { numbersOf } from './layers'

// ── 학습 데이터의 양과 학습 시점 ──────────────────────────

/** 학습 데이터 전체의 토큰 수 */
export const TEXT_READ = 15_000_000_000_000

const fmt = (n: number) => n.toLocaleString('en-US')

/**
 * 토큰 수의 어림. 한국어는 조·억("15조", "1,500억", "1.5조"), 영어는 trillion·billion을 T·B로 줄여 쓴다("15T", "150B", "1.5T").
 * long이면 본문에 쓰는 영어("15 trillion")
 */
export const tokenAmount = ({ n, lang, long = false }: { n: number; lang: Lang; long?: boolean }): string => {
  if (n === 0) return '0'
  const trim = (v: number) => String(Number(v.toPrecision(3)))
  if (lang === 'ko') return n >= 1e12 ? `${trim(n / 1e12)}조` : `${fmt(Math.round(n / 1e8))}억`
  const t = n >= 1e12
  const v = trim(n / (t ? 1e12 : 1e9))
  return long ? `${v} ${t ? 'trillion' : 'billion'}` : `${v}${t ? 'T' : 'B'}`
}

/** 칩 "읽은 글": "15조 토큰" / "15T tokens" */
export const readChip = (n: number): Text => ({
  ko: n === 0 ? '0토큰' : `${tokenAmount({ n, lang: 'ko' })} 토큰`,
  en: `${tokenAmount({ n, lang: 'en' })} tokens`,
})

/** 본문의 "약 15조 토큰" / "about 15 trillion tokens" */
export const readProse: Text = { ko: `약 ${tokenAmount({ n: TEXT_READ, lang: 'ko' })} 토큰`, en: `about ${tokenAmount({ n: TEXT_READ, lang: 'en', long: true })} tokens` }

/** 날짜(예시): 글을 다 모은 달, 쇼핑몰이 배송 공지를 올린 날, 오늘, 공지의 마감, 챗봇이 틀리게 말한 날 */
export const DATES = {
  cutoff: { ko: '3월', en: 'March' },
  notice: { ko: '12월 5일', en: 'December 5', short: 'Dec 5' },
  today: { ko: '12월 8일', en: 'December 8', short: 'Dec 8' },
  deadline: { ko: '12월 19일', en: 'December 19', short: 'Dec 19' },
  wrong: { ko: '12월 23일', en: 'December 23', short: 'Dec 23' },
  /** 지난 레슨(7강)의 오늘 날짜. 운영자가 모델이 받는 글에 넣어 준 날짜이고, 9단계에서 다시 말한다 */
  lastLesson: { ko: '12월 3일', en: 'December 3', short: 'Dec 3' },
} as const

// ── 두 질문과 답 ──────────────────────────────────────────

export const WASH_ASK: Text = { ko: '운동화를 세탁기에 빨아도 되나요?', en: 'Can I put my sneakers in the washing machine?' }
export const WASH_ANSWER: Text = {
  ko: '세탁망에 넣어 찬물로 빨고, 그늘에서 말려 주세요.',
  en: 'Put them in a mesh bag, wash them in cold water, and let them dry in the shade.',
}
export const SHIP_ASK: Text = { ko: '연말 배송은 언제까지 주문해야 해요?', en: 'When do I need to order to get it before the new year?' }
export const SHIP_WRONG: Text = {
  ko: `보통 ${DATES.wrong.ko}까지 주문하면 연내에 받을 수 있어요.`,
  en: `Usually, if you order by ${DATES.wrong.en}, it arrives before the new year.`,
}
export const SHIP_RIGHT: Text = {
  ko: `${DATES.deadline.ko}까지 주문하면 연내에 받을 수 있어요.`,
  en: `If you order by ${DATES.deadline.en}, it arrives before the new year.`,
}
/** 10단계에 띠에 넣는 공지의 글 */
export const NOTICE: Text = {
  ko: `연말 배송: ${DATES.deadline.ko} 주문까지 연내 도착`,
  en: `Holiday shipping: order by ${DATES.deadline.short} for delivery this year`,
}

// ── 모델이 받는 글(띠) ────────────────────────────────────

/** 쇼핑몰 안내, 새 공지(10단계), 질문(토큰) */
export const STRIP = { notes: 800, notice: 30, question: 12 } as const
export const STRIP_BEFORE = STRIP.notes + STRIP.question
export const STRIP_AFTER = STRIP.notes + STRIP.notice + STRIP.question

// ── 연습 문제(3~7단계) ────────────────────────────────────

/** 가린 자리 앞까지의 글(단어 하나가 토큰 하나인 예시)과 정답(원래 글에 있던 다음 토큰) */
export const PRACTICE = {
  words: { ko: ['환불은', '받은 날부터', '7일'], en: ['Refunds', 'are', 'accepted', 'within', '7'] },
  answer: { ko: '안에', en: 'days' },
} as const satisfies { words: Record<Lang, readonly string[]>; answer: Text }

// ── 학습 진행률(7단계 직접 해 보기)과 후보 ───────────────────

/** 직접 해 보기의 네 자리: 학습 데이터 가운데 읽은 비율(%) */
export const LEARNED = [0, 1, 10, 100] as const
export type Learned = (typeof LEARNED)[number]

/** 후보 하나: 이름과 확률(%). 확률은 언어마다 다를 수 있다(10%와 100% 줄) */
export type Guess = { label: Text; pct: Record<Lang, number>; answer?: true }

type Row = { ko: [string, number][]; en: [string, number][] }

/** 후보(확률 %). 확률이 큰 것부터 적고, 같으면 여기에 적은 순서를 따른다. 앞 셋에 정답이 없으면 정답을 넷째 줄로 둔다 */
const ROWS: Record<Learned, Row> = {
  0: {
    ko: [
      ['하늘', 2],
      ['의자', 2],
      ['달리', 1],
      ['안에', 1],
    ],
    en: [
      ['banana', 2],
      ['chair', 2],
      ['ran', 1],
      ['days', 1],
    ],
  },
  1: {
    ko: [
      ['의', 9],
      ['이', 7],
      ['안에', 5],
    ],
    en: [
      ['the', 9],
      ['and', 7],
      ['days', 5],
    ],
  },
  10: {
    ko: [
      ['안에', 31],
      ['이내', 22],
      ['동안', 12],
    ],
    en: [
      ['days', 34],
      ['of', 18],
      ['weeks', 9],
    ],
  },
  100: {
    ko: [
      ['안에', 62],
      ['이내', 21],
      ['까지', 9],
    ],
    en: [
      ['days', 71],
      ['business', 14],
      ['of', 5],
    ],
  },
}

/** 5단계: 숫자를 한 번 고친 뒤. 처음 줄에서 정답만 1 → 2로 올랐다 */
const ONCE: Row = {
  ko: [
    ['하늘', 2],
    ['의자', 2],
    ['안에', 2],
    ['달리', 1],
  ],
  en: [
    ['banana', 2],
    ['chair', 2],
    ['days', 2],
    ['ran', 1],
  ],
}

/** 두 언어의 줄을 후보 목록으로. 두 언어의 줄 수와 정답의 자리는 같다(테스트) */
const candidates = (row: Row): Guess[] =>
  row.ko.map(([ko, pct], i) => {
    const [en, enPct] = row.en[i]
    return { label: { ko, en }, pct: { ko: pct, en: enPct }, ...(ko === PRACTICE.answer.ko ? { answer: true as const } : {}) }
  })

export const candidatesAt = (at: Learned | 'once'): Guess[] => candidates(at === 'once' ? ONCE : ROWS[at])

/** 언어별 정답의 확률(%) */
export const answerPct = ({ at, lang }: { at: Learned | 'once'; lang: Lang }) => {
  const row = (at === 'once' ? ONCE : ROWS[at])[lang]
  return row.find(([w]) => w === PRACTICE.answer[lang])![1]
}

// ── 오차 곡선(6·7단계) ────────────────────────────────────

/** x = 읽은 비율(%), y = 오차(처음을 100으로 놓은 값) */
export const CURVE: { read: number; error: number }[] = [
  { read: 0, error: 100 },
  { read: 1, error: 45 },
  { read: 2, error: 38 },
  { read: 5, error: 32 },
  { read: 10, error: 27 },
  { read: 20, error: 23 },
  { read: 50, error: 20 },
  { read: 100, error: 18 },
]

export const errorAt = (read: number) => CURVE.find((p) => p.read === read)!.error
/** 곡선 위의 자리(0부터) */
export const curveIndex = (read: number) => CURVE.findIndex((p) => p.read === read)

/** 학습 진행률만큼 읽은 글(토큰) */
export const readAt = (learned: Learned) => (TEXT_READ * learned) / 100

/** 학습 진행률의 이름: "0", "1%", "10%", "100%" */
export const learnedText = (learned: Learned) => (learned === 0 ? '0' : `${learned}%`)

// ── 학습 데이터 ───────────────────────────────────────────────

/** 학습 데이터를 그린 종이 수 */
export const SHEETS = 20

/** 읽은 부분의 종이 수. 비율만큼 세되, 1%도 보이도록 0이 아니면 적어도 한 장으로 한다 */
export const litSheets = (learned: number) => (learned <= 0 ? 0 : Math.max(1, Math.round((SHEETS * learned) / 100)))

/** 종이 한 장이 나타내는 토큰 수. 2단계 본문의 "종이 한 장이 약 7,500억 토큰" */
export const SHEET_TOKENS = TEXT_READ / SHEETS

// ── 개발자 노트(본문의 수와 어긋나지 않도록 계산은 여기서 한다) ──

/** 학습에 든 계산량의 어림값: 6 × 숫자 개수(7강 큰 모델) × 읽은 토큰(개발자 노트: 학습 FLOPs ≈ 6ND) */
export const TRAIN_COMPUTE = 6 * numbersOf('big') * TEXT_READ

/** 숫자 하나에 읽은 토큰(개발자 노트: 파라미터당 토큰 수) */
export const TOKENS_PER_NUMBER = Math.round(TEXT_READ / numbersOf('big'))

const SUPER: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' }

/** 유효숫자 두 자리의 지수 표기: 5.798…e24 → "5.8 × 10²⁴" */
export const sciText = (n: number) => {
  const [m, e] = n.toExponential(1).split('e')
  return `${m} × 10${String(Number(e)).split('').map((c) => SUPER[c]).join('')}`
}
