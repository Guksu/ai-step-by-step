// 층을 쌓으면(7강). 모델 셋(작은, 중간, 큰)의 층 수·목록 길이·맞힌 비율·쓰는 속도·첫 토큰 후보, 층 묶음과 묶음마다 모은 것.
// 숫자 개수(12 × 층 수 × 목록 길이²)와 토큰당 계산 횟수(2 × 숫자 개수)은 여기서 계산하고, 본문의 "약 ○억"도 여기서 만든다.
// 무대의 층을 쌓은 기둥과 모델 카드, 지표 칩, 본문, 9단계 스크린 리더 안내, 요약표가 모두 이 파일의 값을 쓰므로 서로 어긋날 수 없다.
// 숫자는 예시다(설계 docs/lessons/07-stacking-layers.md 3절).
import type { Text } from '../../engine/types'

export const MODEL_IDS = ['small', 'medium', 'big'] as const
export type ModelId = (typeof MODEL_IDS)[number]

type CandidateId = 'yes' | 'no' | 'hmm'

type ModelSpec = {
  /** 층 수 */
  layers: number
  /** 목록 길이: 숫자 목록 하나에 든 숫자의 개수 */
  width: number
  /** 날짜 질문 100개(예시) 가운데 맞힌 비율(%) */
  correct: number
  /** 쉬운 질문(영업시간)의 맞힌 비율(%) */
  easy: number
  /** 쓰는 속도(초당 토큰) */
  speed: number
  /** 날짜 질문의 첫 토큰 후보(%) */
  first: Record<CandidateId, number>
}

export const MODELS: Record<ModelId, ModelSpec> = {
  small: { layers: 12, width: 768, correct: 24, easy: 97, speed: 150, first: { no: 52, yes: 40, hmm: 8 } },
  medium: { layers: 32, width: 4096, correct: 71, easy: 99, speed: 80, first: { yes: 64, no: 31, hmm: 5 } },
  big: { layers: 80, width: 8192, correct: 93, easy: 99, speed: 50, first: { yes: 88, no: 9, hmm: 3 } },
}

/** 모델 안 숫자 전체의 개수 = 12 × 층 수 × 목록 길이²(개발자 노트: 임베딩을 뺀 파라미터 수의 어림) */
export const numbersOf = (id: ModelId) => 12 * MODELS[id].layers * MODELS[id].width ** 2

/** 토큰 하나를 쓸 때의 계산 횟수 = 2 × 숫자 개수(개발자 노트: 토큰당 FLOPs의 어림) */
export const computeOf = (id: ModelId) => 2 * numbersOf(id)

const fmt = (n: number) => n.toLocaleString('en-US')

/** 한국어 어림: 억에서 반올림("약 644억"). 영어: 유효숫자 두 자리의 million · billion("about 64 billion") */
const roughText = (n: number): Text => {
  const eok = Math.round(n / 1e8)
  const big = n >= 1e9
  const v = n / (big ? 1e9 : 1e6)
  const digits = Math.max(0, 1 - Math.floor(Math.log10(v)))
  const two = Number(v.toPrecision(2)).toFixed(digits).replace(/\.0+$/, '')
  return { ko: `약 ${fmt(eok)}억`, en: `about ${two} ${big ? 'billion' : 'million'}` }
}

export const numbersText = (id: ModelId) => roughText(numbersOf(id))
export const computeText = (id: ModelId) => roughText(computeOf(id))

const CANDIDATE: Record<CandidateId, Text> = {
  yes: { ko: '네', en: 'Yes' },
  no: { ko: '아니요', en: 'No' },
  hmm: { ko: '음', en: 'Hmm' },
}

/** 날짜 질문의 맞는 답은 "네"로 시작한다. "아니요"는 틀린 답의 첫 토큰이다 */
const WRONG: CandidateId = 'no'

export type Candidate = { id: CandidateId; label: Text; pct: number; wrong?: true }

/** 첫 토큰 후보(큰 것부터) */
export const firstOf = (id: ModelId): Candidate[] =>
  (Object.entries(MODELS[id].first) as [CandidateId, number][])
    .sort((a, b) => b[1] - a[1])
    .map(([c, pct]) => ({ id: c, label: { ...CANDIDATE[c] }, pct, ...(c === WRONG ? { wrong: true as const } : {}) }))

// ── 층 묶음(5·7단계) ──────────────────────────────────────

export type GroupId = 'lower' | 'middle' | 'upper'
export const GROUP_IDS: GroupId[] = ['lower', 'middle', 'upper']

/** 묶음의 끝 층(아래, 가운데). 위 묶음은 맨 위 층까지다 */
const GROUP_ENDS: Record<'small' | 'big', [number, number]> = { small: [4, 8], big: [20, 60] }

const GROUP_NAME: Record<GroupId, Text> = {
  lower: { ko: '아래', en: 'Lower' },
  middle: { ko: '가운데', en: 'Middle' },
  upper: { ko: '위', en: 'Upper' },
}

export type LayerGroup = { id: GroupId; from: number; to: number; name: Text }

/** 층 묶음 셋(아래부터). 이름은 "가운데 · 21–60층" / "Middle · 21–60" */
export const groupsOf = (id: 'small' | 'big'): LayerGroup[] => {
  const [a, b] = GROUP_ENDS[id]
  const top = MODELS[id].layers
  const spans: [number, number][] = [
    [1, a],
    [a + 1, b],
    [b + 1, top],
  ]
  return GROUP_IDS.map((g, i) => {
    const [from, to] = spans[i]
    return { id: g, from, to, name: { ko: `${GROUP_NAME[g].ko} · ${from}–${to}층`, en: `${GROUP_NAME[g].en} · ${from}–${to}` } }
  })
}

/** 묶음마다 마지막 토큰 "?"가 모은 정보(예시): 그 묶음이 하는 일의 짧은 이름과 그 아래 한 줄 */
export type Gathered = { word: Text; detail: Text }

// 아래 층에서는 토큰마다 곁의 단어를 묶는다("11월 28일"은 날짜 토큰들끼리 묶여 날짜 하나가 된다). 표에는 "?" 토큰이 모은 정보를 적으므로 "?" 곁의 단어를 쓴다
const LOWER: Gathered = { word: { ko: '단어 묶기', en: 'Grouping words' }, detail: { ko: '곁의 "반품할 수 있나요"', en: 'Nearby "return them today"' } }

export const GATHER: Record<'small' | 'big', Record<GroupId, Gathered>> = {
  big: {
    lower: LOWER,
    middle: { word: { ko: '정보 연결', en: 'Joining facts' }, detail: { ko: '11월 28일 · 12월 3일 · 7일', en: 'Nov 28 · Dec 3 · 7 days' } },
    upper: { word: { ko: '답 준비', en: 'Answer prep' }, detail: { ko: '5일 → 7일 안 → "네"', en: '5 days → within 7 → "Yes"' } },
  },
  small: {
    lower: LOWER,
    middle: { word: { ko: '일부만 연결', en: 'Joining some' }, detail: { ko: '"반품" + "7일", 날짜는 빠짐', en: '"return" + "7 days," not the dates' } },
    upper: { word: { ko: '흔한 답', en: 'Common answer' }, detail: { ko: '"반품 기간" → "아니요"', en: '"return period" → "No"' } },
  },
}

// ── 모델이 받는 글(띠) ────────────────────────────────────

/** 쇼핑몰 안내, 오늘 날짜, 질문(토큰) */
export const STRIP_SIZE = { notes: 800, date: 6, question: 14 } as const
export const STRIP_TOTAL = STRIP_SIZE.notes + STRIP_SIZE.date + STRIP_SIZE.question
