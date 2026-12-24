// 23강: 구조화 출력. 숫자는 예시이고 설계(docs/lessons/23-structured-output.md) 3, 4절의 표에서 가져왔다.
// 사이즈 교환 문의가 하루 20개 온다. 모델이 교환 신청서를 쓰고 챗봇이 주문 시스템에 넣는다. 말로 부탁한 형식은 3개가 깨지고,
// 스키마를 강제하면 형식은 깨지지 않지만 값이 둘 틀린다. 검사와 재시도로 고치고(그만큼 왕복이 는다), 받은 글에 없는 값은 "모름"으로 받는다.
// 본문, 칩, 띠 제목, 판, 표, 스크린 리더 알림이 같은 값을 쓰도록 띠의 합, 읽는 양, 기다림, 판의 칸, 칩의 값은 여기서 계산한다
import type { BoardResult, Text } from '../../engine/types'
import { FIRST_WAIT, WRITE_SPEED } from './shop'

// ── 토큰 수(두 언어 같다) ─────────────────────────────────

/** 띠의 구간. 이름표와 쇼핑몰 안내는 9, 15강과 같은 수 */
export const TOKENS = { tag: 3, notes: 200, ask: 20, format: 20, schema: 60, message: 40, prose: 40, form: 30, check: 20 } as const

/** 하루 교환 문의 수(판의 칸) */
export const REQUESTS = 20
/** 최대 재시도 횟수(8단계). 16강의 최대 왕복과 같은 방식이다 */
export const MAX_RETRIES = 2
/** 검사에 드는 시간(정해진 규칙대로 하는 계산이라 바로 끝나므로 예시에서는 0) */
export const CHECK_S = 0

// ── 단계의 상태 ───────────────────────────────────────────
// prose: 지시만(1단계, 정리한 글). words: 형식을 말로(2, 3, 5 끔). schema: 스키마 강제(4, 5 켬). shown: 값까지 봄(6).
// checked: 검사 + 재시도(7, 8). unknown: "모름" 허용(9)

export const STAGES = ['prose', 'words', 'schema', 'shown', 'checked', 'unknown'] as const
export type StructStage = (typeof STAGES)[number]

/** 문의 20개 가운데 결과가 다른 칸(설계 3절 표). 나머지는 모든 단계에서 맞음 */
export const REQUESTS_TABLE: { id: number; broken?: 'preface' | 'renamed' | 'merged'; wrong?: 'swapped' | 'madeUp' }[] = Array.from(
  { length: REQUESTS },
  (_, i) => {
    const id = i + 1
    const broken = ({ 4: 'preface', 9: 'renamed', 17: 'merged' } as const)[id as 4 | 9 | 17]
    const wrong = ({ 12: 'madeUp', 14: 'swapped' } as const)[id as 12 | 14]
    return { id, ...(broken ? { broken } : {}), ...(wrong ? { wrong } : {}) }
  },
)

/** 판의 칸 20개. 2, 5단계의 판은 형식만 보고 값은 보지 않으므로 12, 14번도 맞음이다 */
export const boardOf = ({ stage }: { stage: StructStage }): BoardResult[] =>
  REQUESTS_TABLE.map((r): BoardResult => {
    if (stage === 'prose') return 'off'
    if (stage === 'words') return r.broken ? 'off' : 'grounded'
    if (stage === 'shown') return r.wrong ? 'made-up' : 'grounded'
    // 검사 + 재시도: 14번은 재시도로 고쳐지고, 12번은 최대 재시도 횟수에 닿아 넣지 못한다
    if (stage === 'checked') return r.wrong === 'madeUp' ? 'unknown' : 'grounded'
    return 'grounded'
  })

/** 넣은 신청서: 주문 시스템이 읽고 받은 칸(형식이 다름, 넣지 못함이 아닌 칸) */
export const filedOf = ({ stage }: { stage: StructStage }) => boardOf({ stage }).filter((r) => r === 'grounded' || r === 'made-up').length
/** 주문 시스템에 들어간 틀린 값 */
export const wrongOf = ({ stage }: { stage: StructStage }) => boardOf({ stage }).filter((r) => r === 'made-up').length
/** 하루의 재시도: 검사(7, 8)는 14번 한 번 + 12번 두 번, "모름"(9)은 14번 한 번 */
export const retriesOf = ({ stage }: { stage: StructStage }) => (stage === 'checked' ? 1 + MAX_RETRIES : stage === 'unknown' ? 1 : 0)

// ── 띠, 읽는 양, 기다림 ───────────────────────────────────

const T = TOKENS
/** 설정 부분: 안내 + 지시 + (말로 쓴 형식 또는 스키마) */
const setupOf = ({ stage }: { stage: StructStage }) => T.notes + T.ask + (stage === 'prose' ? 0 : stage === 'words' ? T.format : T.schema)

/** 띠의 합(띠 제목. 15강처럼 이름표도 센다): 보여 주는 문의의 다 쓴 띠. 7, 8단계는 검사 결과 부분과 다시 쓴 신청서까지 */
export const stripTotalOf = ({ stage }: { stage: StructStage }) => {
  const first = T.tag * 3 + setupOf({ stage }) + T.message + (stage === 'prose' ? T.prose : T.form)
  return stage === 'checked' ? first + T.tag * 2 + T.check + T.form : first
}

/** 모델이 읽는 양(스키마가 있을 때): [처음, 재시도 1번째, …]. 다시 읽는 글 = 앞 읽기 + 쓴 신청서 + 이름표 둘 + 검사 결과 */
export const readsOf = ({ retries }: { retries: number }): number[] => {
  const first = stripTotalOf({ stage: 'schema' }) - T.form
  return Array.from({ length: retries + 1 }, (_, i) => first + i * (T.form + T.tag * 2 + T.check))
}

const round1 = (x: number) => Math.round(x * 10) / 10
/** 신청서 하나의 기다림(초) = 0.4 × 왕복 + 쓴 토큰 ÷ 50 + 검사(0) */
export const waitOf = ({ retries, prose }: { retries: number; prose?: true }) =>
  round1((retries + 1) * (FIRST_WAIT + (prose ? T.prose : T.form) / WRITE_SPEED) + retries * CHECK_S)

// ── 글 ────────────────────────────────────────────────────

/** 신청서의 네 필드: 이름(두 언어 같은 식별자)과 스키마(타입, 필수 여부) */
export const FORM = {
  fields: [
    { name: 'order_id', kind: { ko: '문자열 · 필수', en: 'text · required' } },
    { name: 'item', kind: { ko: '문자열 · 필수', en: 'text · required' } },
    { name: 'size_now', kind: { ko: '230 ~ 290 · 필수', en: '230–290 · required' } },
    { name: 'size_new', kind: { ko: '230 ~ 290 · 필수', en: '230–290 · required' } },
  ],
  item: { ko: '운동화', en: 'Sneakers' } as Text,
  /** 1번 문의(1 ~ 5단계에서 보여 주는 문의) */
  r1: { order_id: '51177', size_now: '260', size_new: '265' },
  /** 14번: 지금 275, 바꿀 280인데 모델이 서로 바꿔 썼다 */
  r14: { order_id: '51208', right: { size_now: '275', size_new: '280' }, wrong: { size_now: '280', size_new: '275' } },
  /** 12번: 주문 번호를 말하지 않았는데 모델이 지어낸 번호 */
  r12: { madeUp: '51280', size_now: '250', size_new: '255' },
} as const

/** 고객의 교환 문의(띠에는 쓰지 않고 본문과 문서 카드에서 인용한다) */
export const MESSAGES = {
  r1: { ko: '주문 51177 운동화 260이 커요. 265로 바꿔 주세요.', en: 'Order 51177, sneakers in 260 are too big. Please swap for 265.' },
  r14: {
    ko: `주문 ${FORM.r14.order_id} 운동화 ${FORM.r14.right.size_now} 샀는데 작아요. ${FORM.r14.right.size_new}으로 바꿔 주세요.`,
    en: `Order ${FORM.r14.order_id}: I bought sneakers in ${FORM.r14.right.size_now} and they're small. Please swap for ${FORM.r14.right.size_new}.`,
  },
  r12: { ko: '운동화 250이 작아요. 255로 바꿀 수 있어요?', en: 'My sneakers in 250 are small. Can I swap for 255?' },
} as const satisfies Record<string, Text>

/** 검사 결과(주문 시스템이 14번 신청서를 주문 기록과 대조한 글) */
export const CHECK_TEXT: Text = {
  ko: `size_now: 신청서 ${FORM.r14.wrong.size_now} · 주문 기록 ${FORM.r14.right.size_now}`,
  en: `size_now: form ${FORM.r14.wrong.size_now} · order record ${FORM.r14.right.size_now}`,
}

/** 1단계: 모델이 사람에게 말하듯 정리한 글 */
export const PROSE: Text = {
  ko: `고객님이 주문 ${FORM.r1.order_id}의 운동화를 ${FORM.r1.size_now}에서 ${FORM.r1.size_new}로 바꾸고 싶어 하세요.`,
  en: `The customer wants to swap the sneakers from order ${FORM.r1.order_id}, size ${FORM.r1.size_now}, for a ${FORM.r1.size_new}.`,
}

/** 3단계: 4번 신청서(말로 부탁한 형식이 깨진 예. 첫 줄에 말이 붙었다) */
export const BROKEN_4 = {
  preface: { ko: '네, 정리했어요!', en: 'Sure, here it is!' } as Text,
  lines: [
    { ko: '주문 번호: 51163', en: 'Order number: 51163' },
    { ko: '상품: 운동화', en: 'Item: sneakers' },
    { ko: '지금 사이즈: 245', en: 'Size now: 245' },
    { ko: '바꿀 사이즈: 250', en: 'New size: 250' },
  ] as Text[],
}
