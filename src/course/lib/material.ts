// 13강 — 긴 자료 다루기. 숫자는 견본이고 설계(docs/lessons/13-long-material.md) 3절의 표에서 온다.
// 운영자가 가게 자료 다섯 가지(60,000토큰)를 모두 설정 칸에 넣었더니, 창(100,000)에는 다 들어가는데 환불 기간을 14일이라고 틀렸다.
// 본문 · 칩 · 띠 · 판 · 말풍선 · 후보 막대 · 자리 막대 · 읽어 줄 글이 모두 여기서 센다. 맞힌 질문의 수는 판의 칸에서 센다(따로 적지 않는다).
// 쓰이는 비율은 손으로 적지 않고 자료마다 "시험 질문에 쓰이는 몫"을 더해 나눈다 — 표와 칩이 몰래 어긋나지 않게
import type { Text } from '../../engine/types'
import { AM, PM } from './reasoning'
import { ASK } from './shop'

// ── 자료 ──────────────────────────────────────────────────

export type MaterialId = 'notes' | 'faq' | 'products' | 'notices' | 'reviews'
export const MATERIAL_IDS: readonly MaterialId[] = ['notes', 'faq', 'products', 'notices', 'reviews']

/** 이 그림의 창(토큰) */
export const WINDOW = 100000

/**
 * 설정 칸에 넣는 자료(토큰은 두 언어 같다). name: 범례 · 띠의 짧은 이름, long: 본문의 이름.
 * relevant: 시험 질문 열 개에 쓰이는 몫 — 안내 · 자주 묻는 질문은 통째로, 상품은 시험 질문의 상품 다섯 × 200
 */
export const MATERIALS: Record<MaterialId, { name: Text; long: Text; tokens: number; relevant: number }> = {
  notes: { name: { ko: '안내', en: 'Notes' }, long: { ko: '쇼핑몰 안내', en: 'shop notes' }, tokens: 1000, relevant: 1000 },
  faq: { name: { ko: '자주 묻는 질문', en: 'FAQ' }, long: { ko: '자주 묻는 질문', en: 'FAQ' }, tokens: 2000, relevant: 2000 },
  products: { name: { ko: '상품', en: 'Products' }, long: { ko: '상품 설명 300개', en: '300 product descriptions' }, tokens: 30000, relevant: 1000 },
  notices: { name: { ko: '공지', en: 'Notices' }, long: { ko: '지난 공지 3년치', en: 'three years of past notices' }, tokens: 15000, relevant: 0 },
  reviews: { name: { ko: '후기', en: 'Reviews' }, long: { ko: '고객 후기', en: 'customer reviews' }, tokens: 12000, relevant: 0 },
}

/** 골라 넣음의 상품 설명: 질문마다 고른 상품 넷(200토큰씩)을 한 구간으로. 다섯째(덧신 묶음)는 다른 이름으로 올라 있어 빠졌다 */
export const PICKED_PRODUCTS = 800

// ── 자료 양 네 가지(7단계 만져 보기의 값) ──────────────────

export const AMOUNTS = ['notes', 'picked', 'products', 'all'] as const
export type Amount = (typeof AMOUNTS)[number]

export const AMOUNT_LABEL: Record<Amount, Text> = {
  notes: { ko: '안내만', en: 'Notes only' },
  picked: { ko: '골라 넣음', en: 'Hand-picked' },
  products: { ko: '상품 전부', en: 'All products' },
  all: { ko: '다 넣음', en: 'Everything' },
}

/** 자료 양마다 설정 칸에 드는 자료 구간(차례대로)과 그 토큰 · 쓰이는 몫 */
export const amountParts = (amount: Amount): { id: MaterialId; tokens: number; relevant: number }[] => {
  const m = (id: MaterialId) => ({ id, tokens: MATERIALS[id].tokens, relevant: MATERIALS[id].relevant })
  switch (amount) {
    case 'notes':
      return [m('notes')]
    case 'picked':
      return [m('notes'), m('faq'), { id: 'products', tokens: PICKED_PRODUCTS, relevant: PICKED_PRODUCTS }]
    case 'products':
      return [m('notes'), m('faq'), m('products')]
    case 'all':
      return MATERIAL_IDS.map(m)
  }
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
/** 설정 칸의 자료 양(지시 · 머리글은 세지 않는다) */
export const materialOf = (amount: Amount) => sum(amountParts(amount).map((p) => p.tokens))
/** 그 가운데 시험 질문에 쓰이는 몫 */
export const relevantOf = (amount: Amount) => sum(amountParts(amount).map((p) => p.relevant))
/** 쓰이는 비율(%, 반올림) */
export const relevantPct = (amount: Amount) => Math.round((relevantOf(amount) / materialOf(amount)) * 100)

// ── 자료의 글(견본) ────────────────────────────────────────

/**
 * 쇼핑몰 안내의 앞줄. 9단계가 옮겨 쓰는 문장이 이 글에 그대로 있어야 한다(테스트).
 * 고객센터 시간은 일곱 번째 레슨과 같다
 */
export const SHOP_NOTES_TEXT: Text = {
  ko: '환불은 받은 날부터 7일 안에. 신지 않은 새 상품만. 보낸 다음 날 도착. 고객센터는 평일 오전 10시 ~ 오후 6시.',
  en: `Refunds within 7 days of delivery. Unworn items only. Orders arrive the day after they ship. Customer center: weekdays, ${AM(10)} to ${PM(6)}.`,
}

/** 지난 공지 가운데 시험 질문과 부딪치는 셋(연도는 공지 글에만 쓴다). 첫째가 이야기의 질문과 부딪치는 공지다 */
export const NOTICES: readonly Text[] = [
  { ko: '2024년 12월 한 달은 환불 기간을 14일로 늘려요.', en: 'For December 2024 only, the refund window is 14 days.' },
  { ko: '2025년 설 연휴에는 배송이 사흘 걸려요.', en: 'Over the 2025 Lunar New Year holiday, delivery takes three days.' },
  { ko: '2024년 12월 한 달은 고객센터를 밤 9시까지 열어요.', en: `For December 2024 only, the customer center is open until ${PM(9)}.` },
]

/** 시험 질문에 나오는 상품 설명의 값. 털 안감 부츠 · 털 슬리퍼는 열한 번째 레슨의 상품 데이터와 같다(테스트) */
export const PRODUCT_FACTS = {
  runners: { name: { ko: '가벼운 러닝화', en: 'Light running shoes' }, value: { ko: '210그램', en: '210 grams' } },
  rainBoots: { name: { ko: '방수 부츠', en: 'Waterproof boots' }, value: { ko: '세탁기 안 됨, 젖은 천으로 닦기', en: 'No washing machine; wipe with a damp cloth' } },
  boots: { name: { ko: '털 안감 부츠', en: 'Fleece-lined boots' }, size: { ko: '정사이즈', en: 'True to size' } },
  slippers: { name: { ko: '털 슬리퍼', en: 'Fuzzy slippers' }, size: { ko: '한 치수 작게', en: 'One size down' } },
  kids: { name: { ko: '어린이 운동화', en: "Kids' sneakers" }, value: { ko: '130 ~ 230', en: '130 to 230' } },
  liners: { name: { ko: '덧신 묶음', en: 'Liner sock pack' }, listed: { ko: '발목 양말 3켤레', en: 'Ankle socks, 3 pairs' } },
} as const satisfies Record<string, { name: Text } & Record<string, Text>>

// ── 시험 질문 열 개 ───────────────────────────────────────

/** 판의 열: 자료 양 넷 + 머리글(8단계) + 옮겨 쓰기(9단계). 머리글 · 옮겨 쓰기는 다 넣음(60,000)에 더한 것이다 */
export const COLUMNS = [...AMOUNTS, 'headers', 'quote'] as const
export type Column = (typeof COLUMNS)[number]
export type Result = 'right' | 'wrong'

export type TestQuestion = {
  /** 판의 칸 이름 */
  label: Text
  /** 답이 든 자료 */
  source: MaterialId
  results: Record<Column, Result>
}

const R: Result = 'right'
const X: Result = 'wrong'
/** 결과를 설계 3절 표의 차례(안내만 · 골라 넣음 · 상품 전부 · 다 넣음 · 머리글 · 옮겨 쓰기)로 적는다 */
const q = (label: Text, source: MaterialId, [notes, picked, products, all, headers, quote]: Result[]): TestQuestion => ({
  label,
  source,
  results: { notes, picked, products, all, headers, quote },
})

export const QUESTIONS: readonly TestQuestion[] = [
  // 1 ~ 3: 답은 안내에 있다. 다 넣으면 지난 공지와 섞여 틀린다
  q({ ko: '환불 기간', en: 'Refund window' }, 'notes', [R, R, R, X, R, R]),
  q({ ko: '배송', en: 'Delivery' }, 'notes', [R, R, R, X, R, R]),
  q({ ko: '고객센터', en: 'Customer center' }, 'notes', [R, R, R, X, R, R]),
  // 4 · 5: 자주 묻는 질문. 안내만 넣으면 지어낸다
  q({ ko: '선물 포장', en: 'Gift wrap' }, 'faq', [X, R, R, R, R, R]),
  q({ ko: '교환 횟수', en: 'Exchanges' }, 'faq', [X, R, R, R, R, R]),
  // 6 ~ 10: 상품 설명. 7은 상품 설명 구간의 한가운데에 묻혔고, 8은 이름이 비슷한 털 슬리퍼의 "한 치수 작게"와 섞였다
  q({ ko: '러닝화 무게', en: 'Running shoe weight' }, 'products', [X, R, R, R, R, R]),
  q({ ko: '방수 부츠 세탁', en: 'Washing the boots' }, 'products', [X, R, X, X, X, R]),
  q({ ko: '털 안감 부츠 사이즈', en: 'Fleece boot size' }, 'products', [X, R, X, X, X, R]),
  q({ ko: '어린이 운동화', en: "Kids' sneaker sizes" }, 'products', [X, R, R, R, R, R]),
  // 10: 덧신 묶음은 상품 설명에 "발목 양말 3켤레"라는 이름으로 올라 있어 고를 때 빠졌다
  q({ ko: '덧신 묶음', en: 'Liner sock pack' }, 'products', [X, X, R, R, R, R]),
]

export const resultsOf = (column: Column): Result[] => QUESTIONS.map((t) => t.results[column])
export const rightCount = (column: Column) => resultsOf(column).filter((r) => r === 'right').length

// ── 말풍선 ────────────────────────────────────────────────

/** 9단계가 옮겨 쓰는 문장(쇼핑몰 안내에 그대로 있다)과 그 줄 */
export const QUOTE = {
  text: { ko: '환불은 받은 날부터 7일 안에.', en: 'Refunds within 7 days of delivery.' },
  line: { ko: '안내: "환불은 받은 날부터 7일 안에."', en: 'Shop notes: "Refunds within 7 days of delivery."' },
} as const satisfies Record<string, Text>

/** 이야기의 질문(1강의 ASK)과 답 */
export const STORY = {
  ask: ASK,
  wrong: { ko: '받은 날부터 14일 안에 하면 돼요.', en: 'You have 14 days from delivery.' },
  right: { ko: '받은 날부터 7일 안에 하면 돼요.', en: 'You have 7 days from delivery.' },
  // 9단계: 옮겨 쓴 줄 → 답(줄을 바꿔 한 말풍선에, 12강의 풀이 → 답과 같은 꼴)
  quoted: {
    ko: '안내: "환불은 받은 날부터 7일 안에."\n받은 날부터 7일 안에 하면 돼요.',
    en: 'Shop notes: "Refunds within 7 days of delivery."\nYou have 7 days from delivery.',
  },
} as const satisfies Record<string, Text>

/** 1단계 말풍선의 빨간 밑줄 */
export const WRONG_DAYS: Text = { ko: '14일', en: '14 days' }

// ── 후보 막대 · 자리 막대 ─────────────────────────────────

/** 3단계: 다 넣었을 때 "받은 날부터 " 뒤의 토큰 후보(%). 뽑힌 것은 첫째(14일) */
export const CANDIDATES: { label: Text; pct: number }[] = [
  { label: { ko: '14일', en: '14' }, pct: 46 },
  { label: { ko: '7일', en: '7' }, pct: 38 },
  { label: { ko: '10일', en: '10' }, pct: 7 },
  { label: { ko: '30일', en: '30' }, pct: 4 },
]

/** 4단계: 같은 문장(방수 부츠 세탁)을 자료 60,000토큰의 앞 · 가운데 · 끝에 두고 같은 질문을 백 번 물었을 때 맞힌 비율(%) */
export const POSITIONS: { label: Text; pct: number }[] = [
  { label: { ko: '앞', en: 'Start' }, pct: 91 },
  { label: { ko: '가운데', en: 'Middle' }, pct: 58 },
  { label: { ko: '끝', en: 'End' }, pct: 86 },
]
export const POSITION_TRIES = 100

// ── 설정 칸의 지시 · 머리글 ───────────────────────────────

export type MaterialCueId = 'headers' | 'quote'
export const MATERIAL_CUES: Record<MaterialCueId, { text: Text; tokens: number }> = {
  headers: { text: { ko: '공지와 안내가 다르면 안내를 따라요.', en: 'If a notice conflicts with the shop notes, follow the shop notes.' }, tokens: 20 },
  quote: { text: { ko: '답하기 전에, 쓸 문장을 자료에서 그대로 옮겨 써요.', en: "Before you answer, quote the sentences you'll use, word for word." }, tokens: 25 },
}

/** 띠의 나머지 구간(두 언어 같은 수). 질문은 1강의 수(언어마다 다르다), 머리글은 자료 하나에 붙인 이름 · 날짜 */
export const LONG_TOKENS = { answer: 20, quote: 25, header: 20 } as const
