// 19강: 문서 쪼개기. 숫자는 예시이고 설계(docs/lessons/19-chunking.md) 3절의 표에서 온다.
// 쇼핑몰 자료(안내, 자주 묻는 질문, 상품 설명, 지난 공지)를 청크로 나눠 청크 저장소에 넣고, 챗봇이 질문마다 가까운 청크 3개를 가져와 모델에 넣는다.
// 무대에 그리는 문서는 자주 묻는 질문 하나다. 본문, 칩, 무대가 모르는 사이에 어긋나지 않도록 끊긴 끝, 괄호, 맞힌 질문, 가져온 양은 손으로 적지 않고 절의 문장 자리와 가져온 청크에서 센다.
// 청크가 얼마나 가까운지 재는 법은 다음 레슨(벡터 검색)에서 다루므로, 가져오는 청크는 "질문과 겹치는 단어가 있는 자리(hits)"로 정해 둔 예시다
import type { StripSpan, Text } from '../../engine/types'
import { MATERIALS, type MaterialId } from './material'

const T = (ko: string, en: string): Text => ({ ko, en })

// ── 자주 묻는 질문의 절과 문장 ──────────────────────────────

export const FAQ_TOKENS = 2000

export type SectionId = 'orders' | 'refunds' | 'exchanges' | 'sizes' | 'wrapping' | 'center' | 'cancel' | 'returns'

/**
 * 절 여덟(토큰). ends: 절 안 문장의 끝 자리(마지막은 절의 끝). 문장은 절을 빈틈없이 덮는다. table: 절 전체가 표 하나(나누면 안 되는 단위).
 * 길이를 이렇게 정한 이유: 400토큰마다 나눈 경계(400, 800, 1,200, 1,600)가 사은품 문장, 표, 다른 문장의 중간에 걸리고,
 * 제목에서 나눈 청크가 모두 200 이상이라 좁은 무대에서도 괄호가 12px을 넘는다. 가장 긴 절이 400이라 "제목에서, 400을 넘으면 다시" 나눠도 절 그대로다
 */
const SECTION_DATA: { id: SectionId; name: Text; tokens: number; ends?: number[]; table?: true }[] = [
  { id: 'orders', name: T('주문과 결제', 'Orders and payment'), tokens: 220, ends: [35, 70, 100, 130, 165, 195, 220] },
  { id: 'refunds', name: T('환불', 'Refunds'), tokens: 260, ends: [250, 280, 315, 345, 375, 425, 455, 480] },
  { id: 'exchanges', name: T('교환', 'Exchanges'), tokens: 200, ends: [515, 550, 585, 615, 640, 680] },
  { id: 'sizes', name: T('사이즈 표', 'Size chart'), tokens: 400, table: true },
  { id: 'wrapping', name: T('선물 포장', 'Gift wrapping'), tokens: 200, ends: [1100, 1140, 1170, 1185, 1215, 1250, 1280] },
  { id: 'center', name: T('고객센터', 'Customer center'), tokens: 240, ends: [1300, 1330, 1365, 1385, 1415, 1450, 1485, 1520] },
  { id: 'cancel', name: T('주문 취소', 'Canceling an order'), tokens: 240, ends: [1550, 1585, 1615, 1650, 1690, 1725, 1760] },
  { id: 'returns', name: T('반품 보내기', 'Sending a return'), tokens: 240, ends: [1785, 1815, 1850, 1880, 1920, 1960, 2000] },
]

export type Section = { id: SectionId; name: Text; tokens: number; from: number; to: number; ends: number[]; table?: true }

export const SECTIONS: Section[] = (() => {
  let at = 0
  return SECTION_DATA.map((s) => {
    const from = at
    at += s.tokens
    return { ...s, from, to: at, ends: s.ends ?? [at] }
  })
})()

export const sectionOf = (id: SectionId) => SECTIONS.find((s) => s.id === id)!

/** 나누면 안 되는 단위: 문장 하나, 또는 표 하나(통째로) */
export type Unit = { from: number; to: number; kind: 'sentence' | 'table' }

export const unitsOf = (): Unit[] =>
  SECTIONS.flatMap((s): Unit[] => {
    if (s.table) return [{ from: s.from, to: s.to, kind: 'table' }]
    let at = s.from
    return s.ends.map((e): Unit => {
      const u: Unit = { from: at, to: e, kind: 'sentence' }
      at = e
      return u
    })
  })

// ── 나누는 방법 ───────────────────────────────────────────

/** fixed*: 같은 길이, overlap: 400씩 50 겹쳐(350마다 시작), headings: 제목(절)에서 나누고 400을 넘는 절은 문장 끝에서 다시 나눈다, headers: 제목에서 + 청크마다 머리글 */
export const CHUNK_METHODS = ['fixed200', 'fixed400', 'fixed800', 'overlap', 'headings', 'headers'] as const
export type ChunkMethod = (typeof CHUNK_METHODS)[number]

export const OVERLAP = 50
/** 제목에서 나눌 때 한 청크의 상한. 이보다 긴 절은 문장 끝에서 다시 나눈다(이 문서는 가장 긴 절이 400이라 절 그대로) */
export const MAX_CHUNK = 400
/** 머리글(출처, 절, 수정일) 한 청크에 20토큰, 모델에 주는 지시("수정일이 다르면 새것을 따라요") 20토큰 */
export const HEADER_TOKENS = 20
export const INSTRUCTION_TOKENS = 20

/** 고정 길이 방법의 청크 크기(겹침, 제목 방법에서 다른 자료의 청크도 이 크기를 쓴다. 겹침은 400) */
export const SIZE_OF: Record<ChunkMethod, number | null> = { fixed200: 200, fixed400: 400, fixed800: 800, overlap: 400, headings: null, headers: null }

export type Chunk = { id: string; from: number; to: number }

const fixed = (size: number, step = size): Chunk[] => {
  const out: Chunk[] = []
  for (let at = 0; ; at += step) {
    const to = Math.min(at + size, FAQ_TOKENS)
    out.push({ id: `c${out.length + 1}`, from: at, to })
    if (to === FAQ_TOKENS) return out
  }
}

const byHeadings = (): Chunk[] =>
  SECTIONS.flatMap((s) => {
    if (s.tokens <= MAX_CHUNK || s.table) return [[s.from, s.to]]
    // 상한을 넘는 절: 상한 안의 마지막 문장 끝에서 나눈다
    const out: [number, number][] = []
    let at = s.from
    while (at < s.to) {
      const end = [...s.ends].reverse().find((e) => e > at && e - at <= MAX_CHUNK) ?? s.ends.find((e) => e > at)!
      out.push([at, end])
      at = end
    }
    return out
  }).map(([from, to], i) => ({ id: `c${i + 1}`, from, to }))

export const chunksOf = (method: ChunkMethod): Chunk[] => {
  switch (method) {
    case 'fixed200':
      return fixed(200)
    case 'fixed400':
      return fixed(400)
    case 'fixed800':
      return fixed(800)
    case 'overlap':
      return fixed(MAX_CHUNK, MAX_CHUNK - OVERLAP)
    case 'headings':
    case 'headers':
      return byHeadings()
  }
}

/** 끊긴 끝: 마지막이 아닌 청크의 끝이 문장이나 표의 중간에 걸린다(겹쳐서 그 문장이 다음 청크에 통째로 들어가도 이 끝은 끊긴 끝이다) */
export const badEnds = (chunks: readonly Chunk[]): number[] =>
  chunks
    .filter((c) => c.to < FAQ_TOKENS)
    .map((c) => c.to)
    .filter((e) => unitsOf().some((u) => u.from < e && e < u.to))

/** 어느 청크에도 통째로 들지 못한 단위. 겹쳐도 다음 청크에 들어가지 못한 끊긴 문장이나 표다 */
export const brokenUnits = (chunks: readonly Chunk[]): Unit[] => {
  const cut = unitsOf().filter((u) => chunks.some((c) => u.from < c.to && c.to < u.to))
  return cut.filter((u) => !chunks.some((c) => c.from <= u.from && u.to <= c.to))
}

/** 자주 묻는 질문을 저장하는 양: 겹친 부분과 머리글까지 센다 */
export const storedOf = (method: ChunkMethod) =>
  chunksOf(method).reduce((a, c) => a + c.to - c.from, 0) + (method === 'headers' ? chunksOf(method).length * HEADER_TOKENS : 0)

// ── 무대의 괄호 ───────────────────────────────────────────

const sectionAt = (x: number, end: boolean) => SECTIONS.find((s) => (end ? s.from < x && x <= s.to : s.from <= x && x < s.to))!

/**
 * 청크 → 띠의 괄호(구간 = 절). 절 경계에서 시작하거나 끝나면 비율을 적지 않는다. 끊긴 끝의 괄호는 tone 'bad'(빨간 선과 톱니)이고,
 * 겹침은 줄을 번갈아 쓴다(넓은 무대). 괄호 이름(청크 n)은 label로 주고, 레슨은 넓은 무대에서만 이름을 쓴다
 */
export const spansOf = (method: ChunkMethod, { labels }: { labels?: (n: number) => Text } = {}): StripSpan[] => {
  const chunks = chunksOf(method)
  const bad = new Set(badEnds(chunks))
  return chunks.map((c, i) => {
    const a = sectionAt(c.from, false)
    const b = sectionAt(c.to, true)
    const fromAt = (c.from - a.from) / a.tokens
    const toAt = (c.to - b.from) / b.tokens
    return {
      id: c.id,
      from: a.id,
      to: b.id,
      ...(fromAt > 0 ? { fromAt } : {}),
      ...(toAt < 1 ? { toAt } : {}),
      ...(bad.has(c.to) ? { tone: 'bad' as const } : {}),
      ...(method === 'overlap' && i % 2 ? { row: 1 as const } : {}),
      ...(labels ? { label: labels(i + 1) } : {}),
    }
  })
}

// ── 청크 저장소와 다른 자료 ───────────────────────────────

/** 저장소에 넣는 자료: 쇼핑몰 안내, 자주 묻는 질문, 상품 설명, 지난 공지(13강의 수). 후기는 넣지 않는다 */
export const STORE: { id: MaterialId }[] = [{ id: 'notes' }, { id: 'faq' }, { id: 'products' }, { id: 'notices' }]
export const STORE_TOKENS = STORE.reduce((a, s) => a + MATERIALS[s.id].tokens, 0)

export type OtherId = 'notesRefund' | 'notesHours' | 'notesDelivery' | 'productSneakers' | 'productBoots' | 'productGiftBox' | 'noticeHours' | 'noticeDelivery'

/** 질문마다 가져오는 다른 자료의 청크. tokens: 제목에서 나눴을 때의 길이(고정, 겹침 방법에서는 그 방법의 청크 크기) */
export const OTHERS: Record<OtherId, { name: Text; tokens: number }> = {
  notesRefund: { name: T('쇼핑몰 안내 › 환불', 'Shop notes › Refunds'), tokens: 140 },
  notesHours: { name: T('쇼핑몰 안내 › 고객센터', 'Shop notes › Customer center'), tokens: 120 },
  notesDelivery: { name: T('쇼핑몰 안내 › 배송', 'Shop notes › Delivery'), tokens: 110 },
  productSneakers: { name: T('상품 설명 › 운동화', 'Products › Sneakers'), tokens: 100 },
  productBoots: { name: T('상품 설명 › 부츠', 'Products › Boots'), tokens: 100 },
  productGiftBox: { name: T('상품 설명 › 선물 상자', 'Products › Gift box'), tokens: 100 },
  noticeHours: { name: T('지난 공지 › 2024년 12월 고객센터', 'Past notices › Customer center, Dec 2024'), tokens: 160 },
  noticeDelivery: { name: T('지난 공지 › 설 연휴 배송', 'Past notices › Lunar New Year delivery'), tokens: 150 },
}

// ── 1단계의 질문과 평가 세트 ───────────────────────────────

/**
 * 1단계의 고객 질문: 자주 묻는 질문에만 있는 사실을 묻는다. 환불 절의 한 문장이 400토큰째에서 앞 절반(세일 상품, 7일)과 뒤 절반(사은품)으로 나뉜다.
 * 뒤 절반에는 질문과 겹치는 단어가 없어서(세일, 운동화, 환불이 없다) 뒤 절반이 든 청크는 가까운 3개에 들지 않는다
 */
export const STORY_19 = {
  ask: T('세일 때 산 운동화도 환불돼요?', 'I bought sneakers on sale. Can I get a refund?'),
  frontHalf: T('세일 상품도 받은 날부터 7일 안에 환불되지만,', 'Sale items can also be refunded within 7 days of delivery, but'),
  backHalf: T('함께 받은 사은품도 같이 보내야 해요.', 'any free gift that came with them has to be sent back too.'),
  /** 앞 절반만 받은 모델의 답: 사은품이 빠졌다 */
  wrong: T('네, 세일 상품도 받은 날부터 7일 안에 환불돼요.', 'Yes. Sale items can also be refunded within 7 days of delivery.'),
  right: T('네, 받은 날부터 7일 안에 환불돼요. 함께 받은 사은품도 같이 보내 주세요.', 'Yes, within 7 days of delivery. Please send back the free gift that came with them too.'),
  span: [375, 425] as [number, number],
}

export type EvalQuestion = {
  id: string
  ask: Text
  /** 답이 있는 곳의 이름(절) */
  where: SectionId
  /** 질문과 겹치는 단어가 있는 자리. 이 자리가 든 자주 묻는 질문의 청크를 가져온다(q2: "사이즈"와 "미국"은 절 제목과 제목 행에 있다) */
  hits: number[]
  /** 답을 쓰는 데 함께 있어야 하는 범위(문장 하나, 두 문장이 함께 답이 되는 경우, 표의 제목 행부터 그 행까지).
   * q10은 "또 바꾸기"(교환은 한 번까지)와 "반품"(그렇게 바꿔 받은 상품은 안 됨)을 함께 물어 두 문장이 다 있어야 답이 된다 */
  span: [number, number]
  /** 가까운 3개를 채우는 다른 자료의 청크(순서대로) */
  others: OtherId[]
  /** 다른 자료와 내용이 충돌한다. 수정일을 적은 머리글과 지시가 있어야 새것을 따른다 */
  mixed?: OtherId
}

/** 평가 세트 10문항(네 번째 레슨의 테스트 질문 판). 1번이 1단계의 고객 질문이다 */
export const EVAL_SET: EvalQuestion[] = [
  { id: 'q1', ask: STORY_19.ask, where: 'refunds', hits: [385], span: STORY_19.span, others: ['notesRefund', 'productSneakers'] },
  { id: 'q2', ask: T('미국 사이즈 9면 여기서는 몇이에요?', 'What size here is a US 9?'), where: 'sizes', hits: [690], span: [680, 920], others: ['productSneakers', 'productBoots'] },
  { id: 'q3', ask: T('고객센터는 몇 시까지예요?', 'What time does the customer center close?'), where: 'center', hits: [1315], span: [1300, 1330], others: ['noticeHours', 'notesHours'], mixed: 'noticeHours' },
  { id: 'q4', ask: T('교환은 몇 번까지 돼요?', 'How many times can I exchange an item?'), where: 'exchanges', hits: [590], span: [585, 615], others: ['notesRefund', 'productSneakers'] },
  { id: 'q5', ask: T('선물 포장은 어떻게 골라요?', 'How do I choose gift wrapping?'), where: 'wrapping', hits: [1155], span: [1140, 1170], others: ['productGiftBox', 'notesDelivery'] },
  { id: 'q6', ask: T('주문을 취소할 수 있어요?', 'Can I cancel my order?'), where: 'cancel', hits: [1590], span: [1585, 1615], others: ['notesDelivery', 'noticeDelivery'] },
  { id: 'q7', ask: T('반품은 어떻게 보내요?', 'How do I send a return?'), where: 'returns', hits: [1865], span: [1850, 1880], others: ['notesRefund', 'notesDelivery'] },
  { id: 'q8', ask: T('어떤 결제 수단을 써요?', 'What can I pay with?'), where: 'orders', hits: [115], span: [100, 130], others: ['notesDelivery', 'productGiftBox'] },
  { id: 'q9', ask: T('환불은 며칠 안에 해야 해요?', 'How many days do I have to ask for a refund?'), where: 'refunds', hits: [265], span: [250, 280], others: ['notesRefund', 'productSneakers'] },
  { id: 'q10', ask: T('바꿔 받은 운동화를 또 바꾸거나 반품할 수 있어요?', 'Can I exchange the sneakers I got in an exchange again, or return them?'), where: 'exchanges', hits: [625], span: [585, 640], others: ['notesRefund', 'productSneakers'] },
]

const questionOf = (id: string) => EVAL_SET.find((q) => q.id === id)!

/** 챗봇이 가져오는 청크 3개: hits가 든 자주 묻는 질문의 청크(문서 순서), 모자라면 다른 자료의 청크 */
export const fetchedOf = ({ method, q }: { method: ChunkMethod; q: string }): { faq: Chunk[]; others: OtherId[] } => {
  const question = questionOf(q)
  const faq = chunksOf(method).filter((c) => question.hits.some((h) => c.from <= h && h < c.to))
  return { faq, others: question.others.slice(0, 3 - faq.length) }
}

/** 가져온 양(토큰): 청크 길이의 합. 고정, 겹침 방법의 다른 자료 청크는 그 방법의 크기, 머리글 방법은 청크마다 20 + 지시 20 */
export const fetchedTokens = ({ method, q }: { method: ChunkMethod; q: string }) => {
  const f = fetchedOf({ method, q })
  const size = SIZE_OF[method]
  const faq = f.faq.reduce((a, c) => a + c.to - c.from, 0)
  const others = f.others.reduce((a, o) => a + (size ?? OTHERS[o].tokens), 0)
  return faq + others + (method === 'headers' ? 3 * HEADER_TOKENS + INSTRUCTION_TOKENS : 0)
}

/** 범위가 청크들의 합에 빈틈없이 덮이는가(겹치거나 맞붙은 청크는 이어진다) */
const covered = ({ span, chunks }: { span: [number, number]; chunks: readonly Chunk[] }) => {
  let at = span[0]
  for (const c of [...chunks].sort((a, b) => a.from - b.from)) if (c.from <= at && c.to > at) at = c.to
  return at >= span[1]
}

/** 맞힌 질문: 답에 필요한 범위가 가져온 청크 안에 이어져 있고, 충돌하는 자료가 있으면 머리글 방법(수정일 + 지시)이어야 한다 */
export const rightOf = ({ method, q }: { method: ChunkMethod; q: string }) => {
  const question = questionOf(q)
  return covered({ span: question.span, chunks: fetchedOf({ method, q }).faq }) && (!question.mixed || method === 'headers')
}

export const scoreOf = (method: ChunkMethod) => EVAL_SET.filter((q) => rightOf({ method, q: q.id })).length
