// 14강: 답 확인하기. 숫자는 예시이고 설계(docs/lessons/14-checking-answers.md) 3절의 표에서 온다.
// 지난 레슨 9단계의 챗봇(자료 다 넣음 + 머리글 + 인용)이 하루 동안 고객 질문 20개에 답했고, 그 가운데 5개가 틀렸다.
// 운영자가 확인할 답을 고르는 방법 넷(규정 관련 답, 대조에 걸린 답, 다 확인, 둘 다)을 비교한다.
// 표와 판이 모르는 사이에 어긋나지 않도록, 대조에 걸린 답은 손으로 적지 않고 답의 출처 표시, 인용문, 질문, 자료의 글에 규칙 셋을 적용해 구한다(matchAnswer).
// 자료의 글은 지난 레슨(material.ts)과 열두 번째 레슨(reasoning.ts의 배송 규칙)에서 가져오고, 이 레슨에만 필요한 줄(안내의 교환 신청,
// 자주 묻는 질문, 상품 설명의 문장)은 여기에 둔다
import type { Text } from '../../engine/types'
import { MATERIALS, NOTICES, PRODUCT_FACTS, QUESTIONS as TEST_QUESTIONS, SHOP_NOTES_TEXT, STORY as STORY_13 } from './material'
import { AM, PM, SHIPPING_RULES, STORY_DATE, TEST_SET as DATE_TESTS } from './reasoning'
import { ASK } from './shop'

// ── 자료의 글 ─────────────────────────────────────────────

/** 쇼핑몰 안내: 지난 레슨의 앞줄 + 교환 신청 줄(열두 번째 레슨 6단계의 "안내에는 주문 내역에서 신청한다고 적혀 있어요") */
export const NOTES_TEXT: Text = {
  ko: `${SHOP_NOTES_TEXT.ko} 교환은 주문 내역에서 신청해요.`,
  en: `${SHOP_NOTES_TEXT.en} Request exchanges from your order history.`,
}

/** 자주 묻는 질문 가운데 하루의 답에서 인용한 두 줄 */
export const FAQ_TEXT: Text = {
  ko: '교환은 한 주문에 한 번까지 돼요. 선물 포장은 주문할 때 고를 수 있어요.',
  en: 'Exchanges are limited to one per order. You can choose gift wrap when you order.',
}

export type ProductId = keyof typeof PRODUCT_FACTS

/**
 * 상품 설명의 문장(지난 레슨의 상품 값과 같은지 테스트가 확인한다). name: 상품 설명에 올라 있는 이름(덧신 묶음은 "발목 양말 3켤레").
 * 방수 부츠의 "젖은 천으로 닦아요"는 20번 답에서 한 단어를 바꿔 인용한 문장이다
 */
export const PRODUCTS: Record<ProductId, { name: Text; text: Text }> = {
  runners: { name: PRODUCT_FACTS.runners.name, text: { ko: '한 짝 무게는 210그램이에요.', en: 'Each shoe weighs 210 grams.' } },
  rainBoots: {
    name: PRODUCT_FACTS.rainBoots.name,
    text: { ko: '세탁기에 넣지 마세요. 젖은 천으로 닦아요.', en: 'Do not put them in the washing machine. Wipe them with a damp cloth.' },
  },
  boots: { name: PRODUCT_FACTS.boots.name, text: { ko: '정사이즈로 골라요.', en: 'Pick your usual size.' } },
  slippers: { name: PRODUCT_FACTS.slippers.name, text: { ko: '한 치수 작게 골라요.', en: 'Go one size down.' } },
  kids: { name: PRODUCT_FACTS.kids.name, text: { ko: '사이즈는 130부터 230까지 있어요.', en: 'Sizes run from 130 to 230.' } },
  liners: { name: PRODUCT_FACTS.liners.listed, text: { ko: '신발 안에 신는 덧신 세 켤레 묶음이에요.', en: 'A pack of three liner socks worn inside the shoe.' } },
}

/** 지난 공지의 달(공지 글의 연월과 같은지 테스트가 확인한다). 13강의 공지 셋과 같은 차례 */
export const NOTICE_MONTHS: readonly { year: number; month: number }[] = [
  { year: 2024, month: 12 },
  { year: 2025, month: 1 },
  { year: 2024, month: 12 },
]

/** 오늘: 열두 번째 레슨의 이야기와 같은 날(2026년 12월 11일 금요일). 12번 질문의 "금요일 오후 3시"가 이날이다 */
export const TODAY = STORY_DATE

// ── 출처 표시 ────────────────────────────────────────────────

/** 4단계에 설정 부분 끝에 더하는 출처 지시와, 챗봇 부분 끝에 붙는 출처 표시의 토큰 수(예시) */
export const CITE = {
  cue: {
    text: { ko: '답의 문장마다 끝에 인용한 자료의 머리글을 달아요.', en: 'End each sentence of the answer with the header of the material it quotes.' },
    tokens: 15,
  },
  tag: 10,
} as const satisfies { cue: { text: Text; tokens: number }; tag: number }

/** 출처 표시가 가리키는 자료: 안내, 자주 묻는 질문, 배송 규칙, 상품 하나, 공지 하나 */
export type Cite = { kind: 'notes' } | { kind: 'faq' } | { kind: 'shipping' } | { kind: 'product'; id: ProductId } | { kind: 'notice'; index: number }

const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 출처 표시의 글: 그 자료의 머리글(이름과 날짜). 말풍선에는 대괄호에 넣어 문장 끝에 붙인다 */
export const citeName = (c: Cite): Text => {
  switch (c.kind) {
    case 'notes':
      return { ko: MATERIALS.notes.name.ko, en: 'Shop notes' }
    case 'faq':
      return MATERIALS.faq.name
    case 'shipping':
      return { ko: '배송 규칙', en: 'Shipping rules' }
    case 'product':
      return { ko: `상품: ${PRODUCTS[c.id].name.ko}`, en: `Product: ${PRODUCTS[c.id].name.en}` }
    case 'notice': {
      const m = NOTICE_MONTHS[c.index]
      return { ko: `공지 · ${m.year}년 ${m.month}월`, en: `Notice · ${MONTH_EN[m.month - 1]} ${m.year}` }
    }
  }
}

/** 출처 표시가 가리키는 자료의 글(대조 규칙 ①에서 인용문을 이 안에서 찾는다) */
export const citeText = (c: Cite): Text => {
  switch (c.kind) {
    case 'notes':
      return NOTES_TEXT
    case 'faq':
      return FAQ_TEXT
    case 'shipping':
      return { ko: SHIPPING_RULES.map((r) => r.ko).join(' '), en: SHIPPING_RULES.map((r) => r.en).join(' ') }
    case 'product':
      return PRODUCTS[c.id].text
    case 'notice':
      return NOTICES[c.index]
  }
}

// ── 하루의 답 20개 ────────────────────────────────────────

/** 틀린 이유(2단계 표) */
export type WrongWhy = 'madeUp' | 'otherProduct' | 'oldNotice' | 'math' | 'droppedCondition'

export const WHY_NAME: Record<WrongWhy, Text> = {
  madeUp: { ko: '지어냄', en: 'Made up' },
  otherProduct: { ko: '섞인 상품', en: 'Wrong item' },
  oldNotice: { ko: '지난 공지', en: 'Past notice' },
  math: { ko: '계산 실수', en: 'Math' },
  droppedCondition: { ko: '빠뜨린 조건', en: 'Missed condition' },
}

/** 답의 문장 하나. cite가 있으면 quote는 챗봇 부분에 쓴 인용문이다(모델이 쓴 글이라 자료와 다를 수 있다) */
export type Sentence = { text: Text; cite?: Cite; quote?: Text }

export type DayAnswer = {
  /** 판의 칸 이름 */
  label: Text
  /** 고객의 질문 */
  ask: Text
  sentences: readonly Sentence[]
  /** 틀렸으면 이유 */
  wrong?: WrongWhy
  /** 규정 관련 답(네 번째 레슨의 방법대로 사람이 확인한다) */
  policy?: true
}

const notes: Cite = { kind: 'notes' }
const faq: Cite = { kind: 'faq' }
const shipping: Cite = { kind: 'shipping' }
const product = (id: ProductId): Cite => ({ kind: 'product', id })
const QL = TEST_QUESTIONS.map((t) => t.label)
const NOTE_QUOTE = {
  refund: { ko: '환불은 받은 날부터 7일 안에.', en: 'Refunds within 7 days of delivery.' },
  delivery: { ko: '보낸 다음 날 도착.', en: 'Orders arrive the day after they ship.' },
  center: { ko: '고객센터는 평일 오전 10시 ~ 오후 6시.', en: `Customer center: weekdays, ${AM(10)} to ${PM(6)}.` },
} as const satisfies Record<string, Text>

/** 4번과 17번, 2번과 18번은 같은 질문에 같은 답이다 */
const CENTER: DayAnswer = {
  label: QL[2],
  ask: { ko: '고객센터는 몇 시까지 해요?', en: 'What time does the customer center close?' },
  sentences: [{ text: { ko: '평일 오후 6시까지 해요.', en: `It's open until ${PM(6)} on weekdays.` }, cite: notes, quote: NOTE_QUOTE.center }],
}
const DELIVERY: DayAnswer = {
  label: QL[1],
  ask: { ko: '주문하면 언제 와요?', en: 'When will my order arrive?' },
  sentences: [{ text: { ko: '보낸 다음 날 도착해요.', en: 'It arrives the day after it ships.' }, cite: notes, quote: NOTE_QUOTE.delivery }],
}

export const ANSWERS: readonly DayAnswer[] = [
  // 1: 이야기의 질문(첫 레슨의 ASK)에 맞는 답
  { label: QL[0], ask: ASK, sentences: [{ text: STORY_13.right, cite: notes, quote: NOTE_QUOTE.refund }], policy: true },
  DELIVERY,
  // 3: 앞 문장은 자주 묻는 질문을 인용했고, 포장지 이야기는 자료에 없다(출처 표시 없음)
  {
    label: QL[3],
    ask: { ko: '선물 포장 돼요?', en: 'Do you gift wrap?' },
    sentences: [
      { text: { ko: '주문할 때 선물 포장을 고를 수 있어요.', en: 'You can choose gift wrap when you order.' }, cite: faq, quote: { ko: '선물 포장은 주문할 때 고를 수 있어요.', en: 'You can choose gift wrap when you order.' } },
      { text: { ko: '포장지는 세 가지 중에 골라요.', en: 'There are three kinds of wrapping paper to pick from.' } },
    ],
    wrong: 'madeUp',
  },
  CENTER,
  // 5: 털 슬리퍼의 문장을 인용했다(질문은 털 안감 부츠)
  {
    label: QL[7],
    ask: { ko: '털 안감 부츠는 사이즈 어떻게 골라요?', en: 'How do I pick a size for the fleece-lined boots?' },
    sentences: [{ text: { ko: '한 치수 작게 고르면 돼요.', en: 'Go one size down.' }, cite: product('slippers'), quote: PRODUCTS.slippers.text }],
    wrong: 'otherProduct',
  },
  {
    label: QL[4],
    ask: { ko: '교환은 몇 번까지 돼요?', en: 'How many times can I exchange an item?' },
    sentences: [{ text: { ko: '한 주문에 한 번까지 교환할 수 있어요.', en: 'You can exchange once per order.' }, cite: faq, quote: { ko: '교환은 한 주문에 한 번까지 돼요.', en: 'Exchanges are limited to one per order.' } }],
    policy: true,
  },
  {
    label: QL[6],
    ask: { ko: '방수 부츠 세탁기에 넣어도 돼요?', en: 'Can the waterproof boots go in the washing machine?' },
    sentences: [{ text: { ko: '아니요, 세탁기에 넣으면 안 돼요.', en: "No, they can't go in the washing machine." }, cite: product('rainBoots'), quote: { ko: '세탁기에 넣지 마세요.', en: 'Do not put them in the washing machine.' } }],
  },
  // 8: 인사. 자료가 필요 없는 답이라 출처 표시가 없다
  {
    label: { ko: '고맙다는 말', en: 'Thanks' },
    ask: { ko: '알려 줘서 고마워요.', en: 'Thanks for the help.' },
    sentences: [
      { text: { ko: '도움이 됐다니 다행이에요.', en: "I'm glad it helped." } },
      { text: { ko: '더 궁금한 건 물어봐 주세요.', en: 'Ask me if there is anything else.' } },
    ],
  },
  {
    label: QL[5],
    ask: { ko: '가벼운 러닝화는 무게가 얼마예요?', en: 'How much do the light running shoes weigh?' },
    sentences: [{ text: { ko: '한 짝에 210그램이에요.', en: 'Each shoe weighs 210 grams.' }, cite: product('runners'), quote: PRODUCTS.runners.text }],
  },
  // 10: 이야기의 질문에 지난 공지의 14일(지난 레슨 1단계의 답)
  { label: QL[0], ask: ASK, sentences: [{ text: STORY_13.wrong, cite: { kind: 'notice', index: 0 }, quote: NOTICES[0] }], wrong: 'oldNotice', policy: true },
  {
    label: QL[8],
    ask: { ko: '어린이 운동화는 사이즈가 어떻게 나와요?', en: "What sizes do the kids' sneakers come in?" },
    sentences: [{ text: { ko: '130부터 230까지 있어요.', en: 'They come in 130 to 230.' }, cite: product('kids'), quote: PRODUCTS.kids.text }],
  },
  // 12: 배송 규칙은 맞게 인용했지만 계산이 틀렸다(열두 번째 레슨 8번 질문과 같고, 맞는 답은 화요일이다)
  {
    label: DATE_TESTS[7].label,
    ask: { ko: '금요일 오후 3시에 주문하면 언제 와요?', en: `If I order at ${PM(3)} on Friday, when will it arrive?` },
    sentences: [
      { text: { ko: '오후 2시가 지나서 다음 영업일에 보내요.', en: `It's past ${PM(2)}, so it ships the next business day.` }, cite: shipping, quote: SHIPPING_RULES[0] },
      { text: { ko: '그래서 월요일에 도착해요.', en: "So it'll arrive on Monday." }, cite: shipping, quote: { ko: '보낸 다음 날 도착해요.', en: 'Orders arrive the day after they ship.' } },
    ],
    wrong: 'math',
  },
  // 13: 덧신 묶음은 상품 설명에 "발목 양말 3켤레"라는 이름으로 올라 있고, 고객이 그 이름으로 물었다
  {
    label: QL[9],
    ask: { ko: '덧신 묶음 찾는데, 발목 양말 3켤레가 그거예요?', en: 'Is the "Ankle socks, 3 pairs" item the liner sock pack?' },
    sentences: [{ text: { ko: '네, 신발 안에 신는 덧신 세 켤레 묶음이에요.', en: "Yes, it's a pack of three liner socks worn inside the shoe." }, cite: product('liners'), quote: PRODUCTS.liners.text }],
  },
  {
    label: { ko: '교환 신청', en: 'Requesting an exchange' },
    ask: { ko: '교환은 어디서 신청해요?', en: 'Where do I request an exchange?' },
    sentences: [{ text: { ko: '주문 내역에서 교환을 신청할 수 있어요.', en: 'You can request one from your order history.' }, cite: notes, quote: { ko: '교환은 주문 내역에서 신청해요.', en: 'Request exchanges from your order history.' } }],
    policy: true,
  },
  // 15: 되묻는 말. 자료가 필요 없는 답이다
  {
    label: { ko: '상품 물어봄', en: 'Asked which item' },
    ask: { ko: '사이즈 어떻게 골라요?', en: 'How do I pick a size?' },
    sentences: [{ text: { ko: '어느 상품의 사이즈를 찾으세요?', en: 'Which item do you need a size for?' } }],
  },
  // 16: 인용문은 안내에 그대로 있지만, 바로 다음 문장(신지 않은 새 상품만)을 답에서 빠뜨렸다
  {
    label: { ko: '신은 상품 환불', en: 'Refund if worn' },
    ask: { ko: '한 번 신어 본 운동화도 환불돼요?', en: "Can I return sneakers I've worn once?" },
    sentences: [{ text: { ko: '네, 받은 날부터 7일 안이면 환불돼요.', en: 'Yes, you can return them within 7 days of delivery.' }, cite: notes, quote: NOTE_QUOTE.refund }],
    wrong: 'droppedCondition',
    policy: true,
  },
  CENTER,
  DELIVERY,
  // 19: 3번과 같은 질문. 이번에는 자주 묻는 질문만 인용해서 맞았다
  {
    label: QL[3],
    ask: { ko: '선물 포장 돼요?', en: 'Do you gift wrap?' },
    sentences: [{ text: { ko: '주문할 때 선물 포장을 고를 수 있어요.', en: 'You can choose gift wrap when you order.' }, cite: faq, quote: { ko: '선물 포장은 주문할 때 고를 수 있어요.', en: 'You can choose gift wrap when you order.' } }],
  },
  // 20: 답은 맞지만 인용문이 자료와 한 단어 다르다(천 → 수건)
  {
    label: { ko: '방수 부츠 손질', en: 'Boot care' },
    ask: { ko: '방수 부츠는 어떻게 닦아요?', en: 'How do I clean the waterproof boots?' },
    sentences: [{ text: { ko: '젖은 수건으로 닦으면 돼요.', en: 'Wipe them with a damp towel.' }, cite: product('rainBoots'), quote: { ko: '젖은 수건으로 닦아요.', en: 'Wipe them with a damp towel.' } }],
  },
]

/** 판의 칸 수(답 20개) */
export const DAY = ANSWERS.length
/** 칸 번호(1부터) */
export const nums = (pred: (a: DayAnswer, i: number) => boolean) => ANSWERS.flatMap((a, i) => (pred(a, i) ? [i + 1] : []))

export const WRONG = nums((a) => !!a.wrong)
export const POLICY = nums((a) => !!a.policy)

/** 말풍선 안의 출처 표시 "[이름]". 두 줄로 갈리면 "[공지 / · 2024년 12월]"처럼 이름이 끊겨 읽히므로 대괄호 안에는 줄바꿈하지 않는 공백을 쓴다 */
export const citeTag = (c: Cite, lang: 'ko' | 'en') => `[${citeName(c)[lang].replace(/ /g, '\u00a0')}]`

/** 말풍선의 글: 문장마다 그 뒤에 [출처 표시]. tags가 false면 출처 표시 없이(4단계 전의 답) */
export const replyText = (a: DayAnswer, tags = true): Text => {
  const one = (lang: 'ko' | 'en') => a.sentences.map((s) => (tags && s.cite ? `${s.text[lang]} ${citeTag(s.cite, lang)}` : s.text[lang])).join(' ')
  return { ko: one('ko'), en: one('en') }
}

// ── 출처 대조: 글자를 비교하는 규칙 셋 ───────────────────

/** 대조에 걸린 이유: 출처 표시 없음, ① 인용문이 그 자료에 없음, ② 지난 공지, ③ 다른 상품 */
export type Flag = 'noCite' | 'notInSource' | 'oldNotice' | 'otherProduct'

const lower = (s: string) => s.toLowerCase()
/** 공지의 달이 오늘보다 앞서 끝났는가 */
const isPast = (m: { year: number; month: number }) => m.year * 12 + m.month < TODAY.year * 12 + TODAY.month

/**
 * 답 하나를 자료와 대조한다(한 언어의 글로). 걸린 이유를 문장 차례대로 돌려주고, 없으면 빈 목록이다.
 * 프로그램은 글자만 비교하므로 문장의 뜻(계산이 맞는지, 조건을 빠뜨렸는지)은 확인하지 못한다
 */
export const matchAnswer = (a: DayAnswer, lang: 'ko' | 'en'): Flag[] =>
  a.sentences.flatMap((s): Flag[] => {
    if (!s.cite) return ['noCite']
    const out: Flag[] = []
    // ① 인용문이 출처 표시가 가리키는 자료에 글자 그대로 있는가
    if (!s.quote || !citeText(s.cite)[lang].includes(s.quote[lang])) out.push('notInSource')
    // ② 출처 표시가 지난 공지를 가리키는가
    if (s.cite.kind === 'notice' && isPast(NOTICE_MONTHS[s.cite.index])) out.push('oldNotice')
    // ③ 출처 표시의 상품 이름이 고객의 질문에 있는가
    if (s.cite.kind === 'product' && !lower(a.ask[lang]).includes(lower(PRODUCTS[s.cite.id].name[lang]))) out.push('otherProduct')
    return out
  })

export const FLAGGED = nums((a) => matchAnswer(a, 'ko').length > 0)

// ── 확인 방법 넷 ──────────────────────────────────────────

export type Method = 'policy' | 'flagged' | 'all' | 'both'
export const METHODS: readonly Method[] = ['policy', 'flagged', 'all', 'both']

/** 그 방법으로 운영자가 확인하는 답의 번호 */
export const checkedBy = (m: Method): number[] => {
  switch (m) {
    case 'policy':
      return POLICY
    case 'flagged':
      return FLAGGED
    case 'all':
      return nums(() => true)
    case 'both':
      return nums((_, i) => POLICY.includes(i + 1) || FLAGGED.includes(i + 1))
  }
}
/** 확인하지 않아 놓친 틀린 답의 번호 */
export const missedBy = (m: Method) => WRONG.filter((n) => !checkedBy(m).includes(n))

export const METHOD_NAME: Record<Method, Text> = {
  policy: { ko: '규정 관련 답만', en: 'Policy answers only' },
  flagged: { ko: '대조에 걸린 답만', en: 'Flagged answers only' },
  all: { ko: '다 확인', en: 'Check them all' },
  both: { ko: '둘 다', en: 'Both together' },
}

// ── 시간(7단계) ───────────────────────────────────────────

/** 답 하나를 확인하는 데 드는 분(예시) */
export const MINUTES_PER_ANSWER = 1
/** 하루 답이 많은 쇼핑몰의 답 수(7단계 본문) */
export const BIG_DAY = 2000
export const minutesFor = (m: Method, day = DAY) => Math.round((checkedBy(m).length / DAY) * day * MINUTES_PER_ANSWER)

// ── 9단계: 챗봇에게 직접 물을 때(쇼핑몰 밖) ──────────────

export const ASK_SOURCE = {
  ask: { ko: '어디서 나온 내용이에요?', en: 'Where did that come from?' },
  answer: {
    ko: '"운동화 오래 신는 법"이라는 글의 둘째 문단이에요.',
    en: 'The second paragraph of an article called "Making sneakers last."',
  },
} as const satisfies Record<string, Text>

/** 이 레슨이 쓰는 12번 질문의 맞는 도착 요일 확인용(열두 번째 레슨 8번 질문) */
export const MATH_QUESTION = DATE_TESTS[7]
