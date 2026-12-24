// 20강: 벡터 검색. 숫자는 예시이고 설계(docs/lessons/20-vector-search.md) 3절의 표에서 온다.
// 청크마다 임베딩(숫자 목록)을 만들어 지도에 놓고, 질문 점에서 가까운 청크를 가져온다. 실제 임베딩은 숫자가 수백에서 수천 개지만, 지도는 2차원 예시다.
// 본문, 칩, 지도, 목록의 숫자가 서로 어긋나지 않도록 거리, 순위, 구역, 검색 결과, 재현율, 시간, 가져온 토큰은 손으로 적지 않고 점의 자리에서 계산한다
import type { Text } from '../../engine/types'
import { chunksOf, HEADER_TOKENS, INSTRUCTION_TOKENS } from './chunks'
import { MATERIALS } from './material'

const T = (ko: string, en: string): Text => ({ ko, en })

export type Point = { x: number; y: number }

// ── 저장소 ────────────────────────────────────────────────

/**
 * 지금 저장소(지난 레슨): 자주 묻는 질문을 제목에서 나눈 8개 + 쇼핑몰 안내를 제목에서 나눈 8개(평균 125토큰)
 * + 상품 설명 300개(100토큰씩) + 지난 공지 100개(150토큰씩) = 416개.
 * 오픈마켓으로 커지면 입점 상품 10만 개의 설명과 후기를 넣는다. 상품마다 청크가 20개쯤 나와서 모두 200만 개다
 */
const PARTS = {
  faq: chunksOf('headers').length,
  notes: 8,
  products: MATERIALS.products.tokens / 100,
  notices: MATERIALS.notices.tokens / 150,
}
export const STORE = {
  parts: PARTS,
  now: PARTS.faq + PARTS.notes + PARTS.products + PARTS.notices,
  marketProducts: 100_000,
  perProduct: 20,
  big: 100_000 * 20,
}

// ── 지도와 구역 ───────────────────────────────────────────

/** 데이터 범위 0~10(가로, 세로) */
export const DOMAIN: [number, number] = [0, 10]
/** 구역은 판을 GRID × GRID로 나눈다 */
export const GRID = 4
/** 엔진의 지도 판 여백(MAP.margin). 점은 여백 안쪽에 펼치고, 구역의 경계선은 판 전체(여백 포함)를 나눈다. 엔진 값과 같은지는 테스트에서 확인한다 */
export const MAP_MARGIN = 0.05
/** 판 한 변이 덮는 데이터 길이와 시작(데이터 0~10이 판의 90%) */
const EXTENT = (DOMAIN[1] - DOMAIN[0]) / (1 - 2 * MAP_MARGIN)
const ORIGIN = (DOMAIN[0] + DOMAIN[1]) / 2 - EXTENT / 2
const CELL = EXTENT / GRID

export type Region = [number, number]

/** 점이 든 구역 [열, 행]. 열은 x가 커지는 쪽으로, 행은 판의 뒤(데이터 y가 큰 쪽)부터 센다. 엔진의 regions.lit과 같은 형식이다 */
export const regionOf = (p: Point): Region => [Math.floor((p.x - ORIGIN) / CELL), Math.floor((ORIGIN + EXTENT - p.y) / CELL)]

const centerOf = ([c, r]: Region): Point => ({ x: ORIGIN + (c + 0.5) * CELL, y: ORIGIN + EXTENT - (r + 0.5) * CELL })

export const distanceOf = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** 재는 구역의 순서: 질문 점에서 구역 중심이 가까운 순서(근사 색인은 구역 중심까지의 거리를 먼저 잰다) */
export const probeOrder = (query: Point): Region[] => {
  const all: Region[] = []
  for (let c = 0; c < GRID; c += 1) for (let r = 0; r < GRID; r += 1) all.push([c, r])
  return all.sort((a, b) => distanceOf(centerOf(a), query) - distanceOf(centerOf(b), query))
}

// ── 점 ────────────────────────────────────────────────────

export type ChunkDot = Point & {
  id: string
  /** 이름 없는 점(흐린 점)은 name이 없다 */
  name?: Text
  /** 출처(자료) */
  source?: Text
  tokens: number
  /** 왜 여기 있는지(테스트와 설계만 읽는다) */
  note?: string
}

const PRODUCT = T('상품 설명', 'Product descriptions')
const NOTICE = T('지난 공지', 'Past notices')

/** 질문 점. wide: 1단계의 겨울 신발 질문, number: 9단계의 상품 번호 질문 */
export const QUESTIONS = {
  wide: { x: 5.6, y: 3.9 },
  // 번호에는 뜻이 거의 없어서 점의 자리를 거의 바꾸지 못한다. 그래서 번호 질문 점은 발볼을 다룬 청크 쪽(발볼 넓은 깔창과 패딩 슬립온 사이)에 놓인다
  number: { x: 3.2, y: 3.0 },
} satisfies Record<string, Point>

/**
 * 이름 있는 점 13개. 상품 설명은 100토큰, 지난 공지는 150토큰(지난 레슨의 저장소와 같다).
 * A~J는 겨울 신발 질문 점 둘레(가까운 10개), N1~N3은 번호 질문 점 둘레(다른 상품의 발볼 청크). 자리를 고른 이유는 설계 3절에 있다
 */
export const NAMED: ChunkDot[] = [
  { id: 'A', name: T('스노 부츠', 'Snow boots'), source: PRODUCT, tokens: 100, x: 6.1, y: 3.5, note: '필요한 청크: 발볼 넓음, 반 치수 크게' },
  { id: 'C', name: T('털 안감 부츠', 'Fleece-lined boots'), source: PRODUCT, tokens: 100, x: 5.8, y: 4.6, note: '겨울 부츠라 가깝지만 발볼은 보통' },
  { id: 'D', name: T('패딩 슬립온', 'Padded slip-ons'), source: PRODUCT, tokens: 100, x: 4.8, y: 3.5, note: '필요한 청크: 발볼 넓음, 정사이즈. 상품 번호 30412가 적혀 있다. 질문 구역의 옆 구역' },
  { id: 'B', name: T('겨울 신상품 공지', 'Winter arrivals notice'), source: NOTICE, tokens: 150, x: 6.4, y: 3.1 },
  { id: 'E', name: T('방한 운동화', 'Insulated sneakers'), source: PRODUCT, tokens: 100, x: 6.7, y: 4.4 },
  // 어린이 장화는 발볼이 넓지만 어린이 신발이라서, 겨울 신발 질문(어른 신발)에 필요한 청크로 세지 않는다
  { id: 'F', name: T('어린이 장화', "Kids' rain boots"), source: PRODUCT, tokens: 100, x: 4.6, y: 4.7, note: '발볼은 넓지만 어린이 신발이라 필요한 청크가 아니다' },
  { id: 'G', name: T('털 슬리퍼', 'Fuzzy slippers'), source: PRODUCT, tokens: 100, x: 7.0, y: 4.0 },
  { id: 'H', name: T('겨울 배송 공지', 'Winter shipping notice'), source: NOTICE, tokens: 150, x: 4.2, y: 4.6 },
  { id: 'J', name: T('발볼 넓은 깔창', 'Wide-fit insoles'), source: PRODUCT, tokens: 100, x: 4.1, y: 2.9 },
  { id: 'I', name: T('털 양말', 'Wool socks'), source: PRODUCT, tokens: 100, x: 7.4, y: 3.0 },
  // 번호 질문 둘레: 발볼 넓은 다른 상품의 설명. 30412는 패딩 슬립온의 청크에만 적혀 있지만, 번호 질문 점의 자리는 뜻(발볼)으로 정해져서 이 셋이 더 가깝다
  { id: 'N1', name: T('발볼 넓은 샌들', 'Wide sandals'), source: PRODUCT, tokens: 100, x: 3.4, y: 2.7, note: '다른 상품의 발볼 청크. 30412는 없다' },
  { id: 'N2', name: T('발볼 넓은 구두', 'Wide dress shoes'), source: PRODUCT, tokens: 100, x: 2.7, y: 3.3, note: '다른 상품의 발볼 청크' },
  { id: 'N3', name: T('발볼 넓은 등산화', 'Wide hiking boots'), source: PRODUCT, tokens: 100, x: 3.0, y: 2.3, note: '다른 상품의 발볼 청크' },
]

/** 흐린 점(이름 없는 청크 점): 정해진 수열(씨앗 23)로 뽑고, 아래 조건을 지키는 점만 남긴다 */
export const FAINT_COUNT = 34
/** 질문 점 둘레의 빈 원. 흐린 점이 겨울 신발 질문의 가까운 10개나 번호 질문의 가까운 5개(발볼 청크 셋, 발볼 넓은 깔창, 패딩 슬립온) 사이에 끼지 않게 한다 */
export const FAINT_CLEAR = { wide: 2.1, number: 1.8 }
/** 두 점 사이의 최소 거리. 좁은 무대(지도 250px, 1단위 약 22px)에서 점이 포개 보이지 않게 한다 */
export const FAINT_GAP = 0.25

const FAINT: ChunkDot[] = (() => {
  let seed = 23
  const r = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const out: ChunkDot[] = []
  while (out.length < FAINT_COUNT) {
    const p = { x: 0.4 + r() * 9.2, y: 0.4 + r() * 9.2 }
    if (distanceOf(p, QUESTIONS.wide) <= FAINT_CLEAR.wide || distanceOf(p, QUESTIONS.number) <= FAINT_CLEAR.number) continue
    if ([...NAMED, ...out].some((d) => distanceOf(d, p) < FAINT_GAP)) continue
    // 흐린 점은 상품 설명, 지난 공지, 쇼핑몰 안내의 다른 청크다. 길이는 다른 계산에 쓰지 않으므로 상품 설명 길이로 둔다
    out.push({ id: `f${out.length + 1}`, tokens: 100, ...p })
  }
  return out
})()

/** 지도의 청크 점 47개(질문 점은 따로) */
export const CHUNK_DOTS: ChunkDot[] = [...NAMED, ...FAINT]

// ── 찾기 ──────────────────────────────────────────────────

const byDistance = (query: Point) => (a: ChunkDot, b: ChunkDot) => distanceOf(a, query) - distanceOf(b, query)

/** 정확 검색: 모든 청크와 거리를 재고 가까운 k개 */
export const searchExact = ({ query, k }: { query: Point; k: number }): ChunkDot[] => [...CHUNK_DOTS].sort(byDistance(query)).slice(0, k)

/** 근사 검색: 질문 점에서 중심이 가까운 구역 probes개 안의 청크만 재고 가까운 k개 */
export const searchRegions = ({ query, k, probes }: { query: Point; k: number; probes: number }): ChunkDot[] => {
  const cells = probeOrder(query).slice(0, probes)
  const inside = CHUNK_DOTS.filter((d) => {
    const [c, r] = regionOf(d)
    return cells.some(([cc, rr]) => cc === c && rr === r)
  })
  return inside.sort(byDistance(query)).slice(0, k)
}

/** 구역 probes개가 덮는 청크(재는 점). 지도에서 재지 않은 점을 옅게 할 때 쓴다 */
export const regionsOfQuery = ({ query, probes }: { query: Point; probes: number }) => probeOrder(query).slice(0, probes)

export const measuredIds = ({ query, probes }: { query: Point; probes: number }) => {
  const cells = regionsOfQuery({ query, probes })
  return CHUNK_DOTS.filter((d) => cells.some(([c, r]) => regionOf(d)[0] === c && regionOf(d)[1] === r)).map((d) => d.id)
}

/** 정확 검색의 순위(1부터) */
export const rankOf = ({ query, id }: { query: Point; id: string }) => [...CHUNK_DOTS].sort(byDistance(query)).findIndex((d) => d.id === id) + 1

// ── 평가 세트와 재현율 ─────────────────────────────────

export type VectorQuestion = { id: keyof typeof QUESTIONS; ask: Text; needed: string[] }

/** 평가 세트에 더한 두 질문과 필요한 청크(사람이 표시해 둔 것) */
export const VECTOR_EVAL: VectorQuestion[] = [
  { id: 'wide', ask: T('겨울에 신을 발볼 넓은 신발 있어요?', 'Do you have winter shoes for wide feet?'), needed: ['A', 'D'] },
  { id: 'number', ask: T('상품 번호 30412 발볼 넓어요?', 'Does product 30412 run wide?'), needed: ['D'] },
]

/** 재현율: 질문에 필요한 청크 가운데 가져온 비율(0~1) */
export const recallOf = ({ fetched, needed }: { fetched: { id: string }[]; needed: string[] }) => needed.filter((id) => fetched.some((d) => d.id === id)).length / needed.length

// ── 시간(예시) ────────────────────────────────────────────

/** 청크 하나와 거리를 재는 데 1마이크로초(청크 1,000개에 1밀리초) */
export const US_PER_CHUNK = 1

/**
 * 검색 시간(밀리초). probes가 없으면 정확 검색(모든 청크), 있으면 구역 중심 GRID² 개를 먼저 재고 구역 probes개의 청크를 잰다.
 * 구역마다 청크 수는 같다고 가정한다(실제 색인은 구역마다 다르다. 설계 2절)
 */
export const searchMs = ({ chunks, probes }: { chunks: number; probes?: number }) =>
  (probes === undefined ? chunks * US_PER_CHUNK : GRID * GRID * US_PER_CHUNK + ((chunks * probes) / (GRID * GRID)) * US_PER_CHUNK) / 1000

/** 밀리초 글자: 10보다 작으면 소수 한 자리, 크면 정수(쉼표) */
export const msText = (ms: number) => (ms < 10 ? ms.toFixed(1) : Math.round(ms).toLocaleString('en-US'))

// ── 글자와 막대 ───────────────────────────────────────────

/** 거리 글자: 소수 한 자리(다섯 번째 레슨과 같다) */
export const distText = (d: number) => d.toFixed(1)

/** 막대 길이: 가까울수록 길다. 2.5보다 먼 점은 0 */
export const barP = (d: number) => Math.min(1, Math.max(0, 1 - d / 2.5))

/** 가져온 토큰: 청크마다 (길이 + 머리글) + 지시 하나(지난 레슨의 마지막 나누는 법) */
export const fetchedTokens = (dots: { tokens: number }[]) => dots.reduce((a, d) => a + d.tokens + HEADER_TOKENS, 0) + INSTRUCTION_TOKENS
