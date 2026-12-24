// 문맥을 읽는 법(6강). 질문을 단어마다 나눈 단어 줄, 보는 단어가 앞의 단어를 보는 강도, 섞은 자리, 연결 수.
// 강도와 지도 좌표만 데이터로 두고 섞은 자리·거리·연결 수는 여기서 계산한다. 무대의 연결과 강도 글자, 지표 칩,
// 본문, 9단계 스크린 리더 안내, 요약표가 모두 이 파일의 값을 쓰므로 서로 어긋날 수 없다.
// 숫자는 예시다(설계 docs/lessons/06-looking-around.md 3절). 단어 하나를 토큰 하나로 둔다.
import type { Lang, Text } from '../../engine/types'

/** 질문을 단어마다 나눈 줄(두 언어 모두 일곱 단어) */
export const ROW = {
  ko: ['운동화랑', '양말을', '주문했는데', '운동화만', '왔어요', '그건', '언제 와요?'],
  en: ['I ordered', 'sneakers', 'and socks,', 'but only the sneakers', 'came.', 'When do I get', 'them?'],
} as const satisfies Record<Lang, readonly string[]>

/** 9단계에서 고를 수 있는 보는 단어(기본은 them = "그건") */
export const FOCUS_IDS = ['them', 'came', 'only', 'when'] as const
export type FocusId = (typeof FOCUS_IDS)[number]

type Look = { index: Record<Lang, number>; strengths: Record<Lang, number[]> }

/** 보는 단어마다: 줄 안의 자리(0부터)와 앞의 단어·자기를 보는 강도(%, 줄 순서, 합 100) */
const LOOKS: Record<FocusId, Look> = {
  them: { index: { ko: 5, en: 6 }, strengths: { ko: [9, 46, 7, 18, 14, 6], en: [6, 9, 44, 18, 11, 6, 6] } },
  came: { index: { ko: 4, en: 4 }, strengths: { ko: [10, 12, 14, 52, 12], en: [14, 10, 12, 52, 12] } },
  only: { index: { ko: 3, en: 3 }, strengths: { ko: [48, 20, 22, 10], en: [22, 48, 20, 10] } },
  when: { index: { ko: 6, en: 5 }, strengths: { ko: [4, 16, 8, 10, 20, 38, 4], en: [14, 6, 18, 12, 30, 20] } },
}

export const focusIndex = ({ id, lang }: { id: FocusId; lang: Lang }) => LOOKS[id].index[lang]
export const strengthsOf = ({ id, lang }: { id: FocusId; lang: Lang }) => LOOKS[id].strengths[lang]

/** 두 언어의 자리와 강도(무대의 단어 줄이 받는 형식) */
export const lookOf = (id: FocusId) => ({ focus: { ...LOOKS[id].index }, strengths: { ko: [...LOOKS[id].strengths.ko], en: [...LOOKS[id].strengths.en] } })

/** 가장 센 연결(자기 자신은 빼고). 같은 강도면 앞의 단어 */
export const strongestOf = ({ id, lang }: { id: FocusId; lang: Lang }) => {
  const s = strengthsOf({ id, lang })
  const f = focusIndex({ id, lang })
  let index = 0
  for (let i = 1; i < f; i += 1) if (s[i] > s[index]) index = i
  return { index, word: ROW[lang][index] as string, pct: s[index] }
}

/** 강도 글자: "46%" */
export const pctText = (n: number) => `${n}%`

/** 칩·본문에 쓰는 단어: 끝의 쉼표·마침표·물음표는 뺀다("and socks," → "and socks") */
export const bareWord = (word: string) => word.replace(/[,.?]+$/, '')

// ── 섞은 자리(5단계) ──────────────────────────────────────

export const MAP_WORD_IDS = ['sneakers', 'socks', 'gloves', 'order', 'get', 'come', 'them', 'this', 'that'] as const
export type MapWordId = (typeof MAP_WORD_IDS)[number]
export type AttentionMapWord = { id: MapWordId; label: Text; x: number; y: number }

const mw = (id: MapWordId, ko: string, en: string, x: number, y: number): AttentionMapWord => ({ id, label: { ko, en }, x, y })

/** 지도에 그리는 단어 9개(5강 지도와 같은 형식, 좌표 0~10) */
export const MAP_WORDS: AttentionMapWord[] = [
  mw('sneakers', '운동화', 'sneakers', 2.4, 3.0),
  mw('socks', '양말', 'socks', 4.6, 3.4),
  mw('gloves', '장갑', 'gloves', 5.4, 2.6),
  mw('order', '주문', 'order', 6.0, 6.0),
  mw('get', '받다', 'get', 6.6, 5.8),
  mw('come', '오다', 'come', 7.0, 5.0),
  mw('them', '그건', 'them', 7.6, 7.4),
  mw('this', '이거', 'this', 8.2, 7.8),
  mw('that', '저거', 'that', 7.0, 8.2),
]

export const mapWordOf = (id: MapWordId): AttentionMapWord => {
  const found = MAP_WORDS.find((w) => w.id === id)
  if (!found) throw new Error(`6강 지도에 없는 단어: ${id}`)
  return found
}

/** 줄의 단어 → 지도 단어(한국어 "언제 와요?"는 "그건" 뒤라 섞기에 들지 않는다) */
export const ROW_TO_MAP: Record<Lang, (MapWordId | null)[]> = {
  ko: ['sneakers', 'socks', 'order', 'sneakers', 'come', 'them', null],
  en: ['order', 'sneakers', 'socks', 'sneakers', 'come', 'get', 'them'],
}

/** "그건"의 처음 자리(섞기 전) */
export const MIXED_FROM = { x: mapWordOf('them').x, y: mapWordOf('them').y }

/** 섞은 자리 = 본 단어 자리의 강도 평균("그건" / "them"이 보는 단어 모두, 자기 포함) */
export const mixedSpot = (lang: Lang) => {
  const s = strengthsOf({ id: 'them', lang })
  let x = 0
  let y = 0
  let sum = 0
  s.forEach((w, i) => {
    const id = ROW_TO_MAP[lang][i]
    if (!id) return
    const p = mapWordOf(id)
    x += p.x * w
    y += p.y * w
    sum += w
  })
  return { x: x / sum, y: y / sum }
}

/** 당기는 선(5단계): 섞인 지도 단어마다 강도의 합("운동화랑"·"운동화만"은 같은 운동화). 자기 자신은 처음 자리라 빼고, 센 것부터 */
export const mixedPulls = (lang: Lang): { id: MapWordId; pct: number }[] => {
  const sum = new Map<MapWordId, number>()
  strengthsOf({ id: 'them', lang }).forEach((w, i) => {
    const id = ROW_TO_MAP[lang][i]
    if (id && id !== 'them') sum.set(id, (sum.get(id) ?? 0) + w)
  })
  return [...sum].map(([id, pct]) => ({ id, pct })).sort((a, b) => b.pct - a.pct)
}

const round1 = (v: number) => Math.round(v * 10) / 10

/** 섞은 자리에서 가까운 지도 단어(처음 자리의 "그건"은 빼고, 가까운 것부터). 순서는 반올림 전 거리로 */
export const mixedNearest = ({ lang, count }: { lang: Lang; count: number }): { id: MapWordId; d: number }[] => {
  const m = mixedSpot(lang)
  return MAP_WORDS.filter((w) => w.id !== 'them')
    .map((w) => ({ id: w.id, raw: Math.hypot(w.x - m.x, w.y - m.y) }))
    .sort((a, b) => a.raw - b.raw)
    .slice(0, count)
    .map((w) => ({ id: w.id, d: round1(w.raw) }))
}

/** 처음 자리에서 섞은 자리까지 옮겨 간 거리(소수 한 자리) */
export const movedDistance = (lang: Lang) => {
  const m = mixedSpot(lang)
  return round1(Math.hypot(m.x - MIXED_FROM.x, m.y - MIXED_FROM.y))
}

// ── 같은 말, 다른 강도(7단계) ─────────────────────────────

export type ContextRow = { words: Record<Lang, string[]>; focus: Record<Lang, number>; strengths: Record<Lang, number[]> }

/** A: 과일 세트의 배 / 깨진 휴대폰의 case, B: 먹어서 아픈 배 / 물 한 case */
export const CONTEXT_ROWS: { a: ContextRow; b: ContextRow } = {
  a: {
    words: { ko: ['과일', '세트에', '배가', '빠졌어요'], en: ['Phone', 'cracked.', 'Need a new', 'case.'] },
    focus: { ko: 2, en: 3 },
    strengths: { ko: [58, 30, 12], en: [60, 14, 16, 10] },
  },
  b: {
    words: { ko: ['많이', '먹어서', '배가', '아파요'], en: ['Out of', 'water.', 'Ordered a', 'case.'] },
    focus: { ko: 2, en: 3 },
    strengths: { ko: [22, 62, 16], en: [12, 62, 16, 10] },
  },
}

/** 줄의 가장 센 연결(자기 자신은 빼고) */
export const contextStrongest = ({ row, lang }: { row: ContextRow; lang: Lang }) => {
  const s = row.strengths[lang]
  let index = 0
  for (let i = 1; i < row.focus[lang]; i += 1) if (s[i] > s[index]) index = i
  return { index, word: row.words[lang][index], pct: s[index] }
}

// ── 연결 수(10단계) ───────────────────────────────────────

/** 단어가 n개면 연결은 n(n+1)/2개(앞의 단어와 자기 자신) */
export const linkCount = (n: number) => (n * (n + 1)) / 2

/** 연결 수 표: 이 질문(7) · 두 배 · 네 배 · 모델이 받는 글 전체(827) */
export const LINK_TABLE = [7, 14, 28, 827].map((words) => ({ words, links: linkCount(words) }))
