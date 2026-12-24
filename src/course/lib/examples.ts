// 11강: 예시로 가르치기. 숫자는 예시이고 설계(docs/lessons/11-teaching-by-example.md) 3절의 표에서 온다.
// 10강의 운영자가 겨울 새 상품 열 개의 소개 카드를 모델에게 쓰게 한다. 상품마다 보내는 프롬프트는
// 말로 쓴 형식(30) + 예시(50씩) + 쓸 상품의 정보(30)다. 두 언어의 토큰 수는 10강처럼 같게 맞췄다.
// 본문·칩·띠·판·말풍선·후보 막대·알리는 글이 모두 여기 값을 쓴다. 판의 세 수는 따로 적지 않고 칸에서 센다.
import type { Text } from '../../engine/types'

/** 프롬프트 구간별 토큰 수 */
export const EXAMPLE_TOKENS = { format: 30, example: 50, info: 30 } as const

/** 말로 쓴 형식(1~8단계) */
export const FORMAT_IN_WORDS: Text = {
  ko: '새 상품 소개를 우리 가게 형식으로 써 줘요. 이름, 특징 한 줄, 발볼과 사이즈를 세 줄로요.',
  en: "Write a product card in our shop's format: the name, one line on what stands out, then fit and sizing. Three lines.",
}

/** 9단계: 말로 쓴 형식만 두 줄로 바꿨다(예시는 세 줄 그대로). 토큰 수는 같다 */
export const TWO_LINE_FORMAT: Text = {
  ko: '새 상품 소개를 두 줄로 써 줘요. 첫 줄에 이름과 특징, 둘째 줄에 발볼과 사이즈를요.',
  en: 'Write each product card in two lines: name and what stands out first, then fit and sizing.',
}

/** 쓸 상품의 정보(1번 털 안감 부츠). 그림의 띠 끝 구간이다 */
export const FIRST_INFO: Text = {
  ko: '털 안감 부츠 · 발목 높이 · 털 안감 · 발볼 보통 · 정사이즈',
  en: 'Fleece-lined boots · ankle height · fleece lining · regular width · true to size',
}

/** 상품마다 보내는 프롬프트의 길이(토큰): 형식 + 예시 × n + 상품 정보 */
export const cardRequest = (examples: number) => EXAMPLE_TOKENS.format + EXAMPLE_TOKENS.example * examples + EXAMPLE_TOKENS.info

// ── 예시(가게가 이미 올린 카드) ───────────────────────────
// 상품 정보 → 카드 한 쌍이 예시 하나다. 카드는 세 줄(줄바꿈 \n): 이름 / 특징 한 줄(명사로 끝남) / 발볼 · 사이즈.
// 영어 셋째 줄은 모든 카드가 같은 형식이다: "Fit: {narrow · wide · regular · —} · {Half size up · One size up · One size down · True to size · Pick S, M, or L}".
// 사이즈 조언은 상품 정보와 반대다. 작게 나오는 상품이면 "크게", 크게 나오는 상품이면 "작게"라고 쓴다

export type ExampleId = 'chelsea' | 'rain' | 'slipper' | 'liner' | 'platform' | 'rainboot'

export const EXAMPLES: Record<ExampleId, { info: Text; card: Text }> = {
  chelsea: {
    info: { ko: '첼시 부츠 · 소가죽 · 옆 고무 밴드 · 발볼 좁게 나옴 · 반 치수 작게 나옴', en: 'Chelsea boots · leather · elastic side panels · runs narrow · runs half a size small' },
    card: { ko: '첼시 부츠\n끈 없이 신고 벗는 소가죽\n발볼 좁음 · 반 치수 크게', en: 'Chelsea boots\nLeather that slips on with no laces\nFit: narrow · Half size up' },
  },
  rain: {
    info: { ko: '방수 운동화 · 방수 겉감 · 280그램 · 발볼 넓게 나옴 · 정사이즈', en: 'Waterproof sneakers · waterproof upper · 280 grams · runs wide · true to size' },
    card: { ko: '방수 운동화\n비 오는 날에도 젖지 않는 겉감\n발볼 넓음 · 정사이즈', en: 'Waterproof sneakers\nAn upper that stays dry in the rain\nFit: wide · True to size' },
  },
  slipper: {
    info: { ko: '실내 슬리퍼 · 양털 안감 · 미끄럼 방지 바닥 · 발볼 보통 · 한 치수 크게 나옴', en: 'House slippers · wool lining · non-slip sole · regular width · runs a size large' },
    card: { ko: '실내 슬리퍼\n미끄러지지 않는 바닥과 양털 안감\n발볼 보통 · 한 치수 작게', en: 'House slippers\nWool lining and a non-slip sole\nFit: regular · One size down' },
  },
  // 8단계: 발볼 정보가 없는 상품. 정보에 없는 항목은 "—"로 쓴다는 것을 보여 준다
  liner: {
    info: { ko: '덧신 · 면 · 발볼 정보 없음 · 사이즈 S, M, L', en: 'Liner socks · cotton · no width info · sizes S, M, L' },
    card: { ko: '덧신\n신발 안에 숨는 얇은 면\n발볼 — · S, M, L 중 고르기', en: 'Liner socks\nThin cotton that hides inside your shoes\nFit: — · Pick S, M, or L' },
  },
  // 7단계 "5개"에만 쓰는 두 예시. 둘 다 발볼이 있는 신발이라 털 양말은 여전히 틀린다
  platform: {
    info: { ko: '키높이 운동화 · 도톰한 쿠션 밑창 · 발볼 보통 · 정사이즈', en: 'Platform sneakers · thick cushioned sole · regular width · true to size' },
    card: { ko: '키높이 운동화\n키를 높여 주는 도톰한 쿠션 밑창\n발볼 보통 · 정사이즈', en: 'Platform sneakers\nA thick cushioned sole that adds height\nFit: regular · True to size' },
  },
  rainboot: {
    info: { ko: '레인 부츠 · 통고무 · 무릎 아래 높이 · 발볼 넓게 나옴 · 반 치수 작게 나옴', en: 'Rain boots · solid rubber · just below the knee · runs wide · runs half a size small' },
    card: { ko: '레인 부츠\n무릎 아래까지 오는 통고무\n발볼 넓음 · 반 치수 크게', en: 'Rain boots\nSolid rubber up to just below the knee\nFit: wide · Half size up' },
  },
}

/** 7단계 "예시 수"의 값 */
export const EXAMPLE_COUNTS = [0, 1, 2, 3, 5] as const
export type ExampleCount = (typeof EXAMPLE_COUNTS)[number]

/** 예시 수마다 프롬프트에 넣는 예시(앞에서부터 쌓인다) */
export const EXAMPLE_SETS: Record<ExampleCount, ExampleId[]> = {
  0: [],
  1: ['chelsea'],
  2: ['chelsea', 'rain'],
  3: ['chelsea', 'rain', 'slipper'],
  5: ['chelsea', 'rain', 'slipper', 'platform', 'rainboot'],
}

/** 8·9단계: 셋째 예시(실내 슬리퍼)를 덧신으로 바꾼 묶음 */
export const TRICKY_SET: ExampleId[] = ['chelsea', 'rain', 'liner']

// ── 새 상품 열 개(판의 칸, 순서 고정) ──────────────────────

/** fit: 맞은 카드의 셋째 줄(발볼 · 사이즈) */
export const NEW_PRODUCTS: { name: Text; fit: Text }[] = [
  { name: { ko: '털 안감 부츠', en: 'Fleece-lined boots' }, fit: { ko: '발볼 보통 · 정사이즈', en: 'Fit: regular · True to size' } },
  { name: { ko: '패딩 슬립온', en: 'Padded slip-ons' }, fit: { ko: '발볼 넓음 · 정사이즈', en: 'Fit: wide · True to size' } },
  { name: { ko: '등산화', en: 'Hiking boots' }, fit: { ko: '발볼 보통 · 반 치수 크게', en: 'Fit: regular · Half size up' } },
  { name: { ko: '어린이 장화', en: "Kids' rain boots" }, fit: { ko: '발볼 넓음 · 한 치수 크게', en: 'Fit: wide · One size up' } },
  { name: { ko: '러닝화', en: 'Running shoes' }, fit: { ko: '발볼 보통 · 정사이즈', en: 'Fit: regular · True to size' } },
  { name: { ko: '로퍼', en: 'Loafers' }, fit: { ko: '발볼 좁음 · 정사이즈', en: 'Fit: narrow · True to size' } },
  { name: { ko: '스노 부츠', en: 'Snow boots' }, fit: { ko: '발볼 넓음 · 반 치수 크게', en: 'Fit: wide · Half size up' } },
  { name: { ko: '방한 운동화', en: 'Insulated sneakers' }, fit: { ko: '발볼 보통 · 정사이즈', en: 'Fit: regular · True to size' } },
  { name: { ko: '털 슬리퍼', en: 'Fuzzy slippers' }, fit: { ko: '발볼 보통 · 한 치수 작게', en: 'Fit: regular · One size down' } },
  { name: { ko: '털 양말', en: 'Wool socks' }, fit: { ko: '발볼 — · S, M, L 중 고르기', en: 'Fit: — · Pick S, M, or L' } },
]

// ── 판의 결과 ─────────────────────────────────────────────
// 맞음 = 고치지 않고 올릴 수 있는 카드, 형식이 다름 = 세 줄 형식이 아님, 내용이 틀림 = 형식은 맞지만 정보와 다른 말이 들어감.
// 맞음이 아닌 칸의 번호(1부터)만 적고 나머지는 맞음이다. 세 수는 칸에서 센다(cardCounts)

export type CardResult = 'right' | 'format' | 'content'
export const CARD_STATES = ['none', 'one', 'two', 'three', 'five', 'tricky', 'twoLine'] as const
export type CardState = (typeof CARD_STATES)[number]

const results = ({ format = [], content = [] }: { format?: number[]; content?: number[] }): CardResult[] =>
  NEW_PRODUCTS.map((_, i) => (format.includes(i + 1) ? 'format' : content.includes(i + 1) ? 'content' : 'right'))

/** 상태마다 열 칸의 결과(9단계의 "맞음"은 바꾼 두 줄 형식에 맞은 카드) */
export const CARD_RESULTS: Record<CardState, CardResult[]> = {
  none: results({ format: [1, 3, 5, 6, 8, 10] }),
  // 1·6번은 첼시 부츠의 "반 치수 크게"를 옮겨 썼고, 10번은 양말에 없는 발볼을 지어냈다
  one: results({ format: [8], content: [1, 6, 10] }),
  two: results({ content: [6, 10] }),
  three: results({ content: [10] }),
  five: results({ content: [10] }),
  tricky: results({}),
  // 말로 쓴 형식만 두 줄로 바꿔서, 여덟은 예시대로 세 줄로 왔다
  twoLine: results({ format: [1, 2, 3, 5, 6, 7, 8, 10] }),
}

export const cardCounts = (cells: readonly CardResult[]): Record<CardResult, number> => {
  const out: Record<CardResult, number> = { right: 0, format: 0, content: 0 }
  for (const c of cells) out[c] += 1
  return out
}

const STATE_OF: Record<ExampleCount, CardState> = { 0: 'none', 1: 'one', 2: 'two', 3: 'three', 5: 'five' }
export const stateForCount = (n: ExampleCount): CardState => STATE_OF[n]

// ── 말풍선: 모델이 쓴 카드 ────────────────────────────────
// product는 새 상품 열 개 가운데 몇 번째(0부터). mark는 카드 안의 틀린 말(빨간 밑줄)

export const CARD_BUBBLES: Record<'formatOff' | 'bullets' | 'copied' | 'right' | 'socks', { product: number; text: Text; mark?: Text }> = {
  // 1단계: 예시가 없어서 머리말을 붙이고 문장으로 풀어 썼다
  formatOff: {
    product: 0,
    text: {
      ko: '털 안감 부츠\n특징: 털 안감이 발목을 감싸요!\n발볼 보통이라 평소 사이즈면 돼요.',
      en: 'Fleece-lined boots\nFeatures: fleece keeps you warm!\nRegular width, so pick your usual size.',
    },
  },
  // 2단계: 5번 러닝화. 글머리 기호를 붙인 목록으로 썼다
  bullets: {
    product: 4,
    text: { ko: '• 가벼운 쿠션\n• 발볼 보통\n• 정사이즈', en: '• Light cushioning\n• Regular width\n• True to size' },
  },
  // 3~5단계: 예시가 하나라 모양은 맞지만 첼시 부츠의 "반 치수 크게"를 옮겨 썼다
  copied: {
    product: 0,
    text: { ko: '털 안감 부츠\n발목까지 따뜻한 털 안감\n발볼 보통 · 반 치수 크게', en: 'Fleece-lined boots\nWarm fleece up to the ankle\nFit: regular · Half size up' },
    mark: { ko: '반 치수 크게', en: 'Half size up' },
  },
  // 6·7단계(맞음), 9단계(두 줄 형식에는 맞지 않는 세 줄)
  right: {
    product: 0,
    text: { ko: '털 안감 부츠\n발목까지 따뜻한 털 안감\n발볼 보통 · 정사이즈', en: 'Fleece-lined boots\nWarm fleece up to the ankle\nFit: regular · True to size' },
  },
  // 8단계: 10번 털 양말. 덧신 예시처럼 발볼을 "—"로 썼다
  socks: {
    product: 9,
    text: { ko: '털 양말\n두 겹으로 짠 도톰한 양털\n발볼 — · S, M, L 중 고르기', en: 'Wool socks\nThick wool knit in two layers\nFit: — · Pick S, M, or L' },
  },
}

// ── 4단계: 1번 상품 정보 뒤 답의 첫 단어 후보 ──────────────

/** 예시 하나를 붙인 뒤(막대) */
export const EXAMPLE_FIRST_WORDS: { label: Text; pct: { ko: number; en: number } }[] = [
  { label: { ko: '털', en: 'Fleece' }, pct: { ko: 82, en: 81 } },
  { label: { ko: '특징', en: 'Features' }, pct: { ko: 7, en: 7 } },
  { label: { ko: '발목', en: 'Ankle' }, pct: { ko: 5, en: 5 } },
  { label: { ko: '따뜻한', en: 'Warm' }, pct: { ko: 3, en: 3 } },
]

/** 예시가 없을 때(본문에서만) */
export const NO_EXAMPLE_FIRST_WORDS: { label: Text; pct: { ko: number; en: number } }[] = [
  { label: { ko: '특징', en: 'Features' }, pct: { ko: 31, en: 30 } },
  { label: { ko: '털', en: 'Fleece' }, pct: { ko: 24, en: 25 } },
]
