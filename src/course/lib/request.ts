// 10강: 구체적으로 말하기. 숫자는 예시이고 설계(docs/lessons/10-being-specific.md) 3절의 표에서 온다.
// 운영자가 모델에게 쓴 프롬프트는 여러 조각(부탁 한 줄, 사실, 목적, 읽는 사람, 형식, 8단계의 가게 이야기)을 이어 붙인 글이다.
// 본문·칩·띠 제목·범례·말풍선·요약표의 수는 모두 여기서 계산한다. 두 언어의 토큰 수는 1강처럼 같게 맞췄다.
// 날짜는 8강의 DATES를 그대로 쓰고, 배송을 다시 시작하는 날만 더한다.
import type { Text } from '../../engine/types'
import { DATES } from './training'

/** 운영자가 안내문을 부탁한 날(8강의 오늘 12월 8일 다음 날) */
export const ASKED_ON = { ko: '12월 9일', en: 'December 9' } as const

/** 연말 마감 뒤에 들어온 주문을 보내기 시작하는 날 */
export const RESTART = { ko: '1월 2일', en: 'January 2', short: 'Jan 2' } as const

/** 첫 프롬프트에서 빠진 네 가지 정보(띠에 놓이는 차례) */
export const PIECES = ['facts', 'goal', 'reader', 'format'] as const
export type RequestPiece = (typeof PIECES)[number]

/** 조각별 토큰 수 */
export const PIECE_TOKENS = { ask: 9, facts: 24, goal: 14, reader: 13, format: 15, story: 300 } as const

/** 가게를 시작한 해(8단계 답의 셋째 문장에도 이 해가 나온다) */
export const STORY_YEAR = 2015

/** 프롬프트를 이루는 조각의 글 */
export const REQUEST: Record<'ask' | RequestPiece | 'story', Text> = {
  ask: { ko: '연말 배송 안내문 잘 써 줘요.', en: 'Write a good holiday shipping notice.' },
  facts: {
    ko: `${DATES.deadline.ko} 주문까지 올해 안에 도착하고, 그 뒤 주문은 ${RESTART.ko}부터 보내요.`,
    en: `Orders placed by ${DATES.deadline.en} arrive this year, and orders after that ship from ${RESTART.en}.`,
  },
  goal: { ko: '마감 전에 주문하게 하는 게 목적이에요.', en: 'The goal is to get people to order before the cutoff.' },
  reader: { ko: '단골 고객이 휴대폰 알림으로 읽어요.', en: 'Regular customers will read it as a phone notification.' },
  format: { ko: '두 문장으로, 날짜를 맨 앞에 써 줘요.', en: 'Keep it to two sentences, with the date first.' },
  story: {
    ko: `${STORY_YEAR}년에 작은 신발 가게로 시작한 이야기, 단골이 늘어난 이야기 …`,
    en: `The story of how the shop started as a small shoe store in ${STORY_YEAR}, and how its regulars grew …`,
  },
}

/** 프롬프트 하나: 네 가지 가운데 넣은 것과 가게 이야기를 붙였는지 */
export type RequestPlan = { pieces: readonly RequestPiece[]; story?: boolean }

/** 프롬프트 길이(토큰): 부탁 한 줄 + 넣은 조각 + 가게 이야기 */
export const requestLength = ({ pieces, story = false }: RequestPlan) =>
  PIECE_TOKENS.ask + pieces.reduce((a, p) => a + PIECE_TOKENS[p], 0) + (story ? PIECE_TOKENS.story : 0)
/** 칩 "넣은 정보": 네 가지 가운데 프롬프트에 넣은 수 */
export const infoGiven = ({ pieces }: RequestPlan) => pieces.length
/** 칩 "수정 요청"(예시 값): 빠진 정보 하나에 한 번, 가게 이야기가 답에 끼어들면 한 번 더 */
export const reAsks = ({ pieces, story = false }: RequestPlan) => PIECES.length - pieces.length + (story ? 1 : 0)

/** 단계별 프롬프트: 1~3단계, 4단계(사실), 5단계(목적, 읽는 사람), 6단계(형식), 8단계(가게 이야기) */
export const STAGES: RequestPlan[] = [
  { pieces: [] },
  { pieces: ['facts'] },
  { pieces: ['facts', 'goal', 'reader'] },
  { pieces: PIECES },
  { pieces: PIECES, story: true },
]

// ── 답 ────────────────────────────────────────────────────

export type Answer = { text: Text; sentences: number; tokens: number }

/** A는 부탁만 보냈을 때의 답이다. B는 사실, C는 목적과 읽는 사람, D는 형식까지 네 가지 모두, E는 가게 이야기까지 넣었을 때의 답이다 */
export const ANSWERS: Record<'A' | 'B' | 'C' | 'D' | 'E', Answer> = {
  A: {
    text: {
      ko: `고객님께 안내드립니다. 연말을 맞아 주문이 많아져 배송이 평소보다 늦어질 수 있습니다. ${DATES.wrong.ko}까지 주문하시면 연내에 받아 보실 수 있습니다. 이후 주문 건은 새해에 순차적으로 출고될 예정입니다. 택배사 사정에 따라 일부 지역은 하루 이틀 더 걸릴 수 있습니다. 배송 관련 문의는 고객센터로 연락해 주시기 바랍니다. 올 한 해도 저희 쇼핑몰을 이용해 주셔서 진심으로 감사드립니다.`,
      en: `Dear valued customers, holiday demand may delay deliveries. Orders placed by ${DATES.wrong.en} will arrive before the new year. Orders placed after that date will ship in the new year. Some areas may take a day or two longer, depending on the carrier. For shipping questions, please contact our customer service team. We truly appreciate your continued support. Wishing you a happy holiday season.`,
    },
    sentences: 7,
    tokens: 180,
  },
  B: {
    text: {
      ko: `고객님께 안내드립니다. 연말을 맞아 주문이 많아져 배송이 평소보다 늦어질 수 있습니다. ${DATES.deadline.ko}까지 주문하신 상품은 연내에 도착하며, 이후 주문 건은 ${RESTART.ko}부터 순차 출고됩니다. 택배사 사정에 따라 일부 지역은 하루 이틀 더 걸릴 수 있습니다. 배송 관련 문의는 고객센터로 연락해 주시기 바랍니다. 올 한 해도 저희 쇼핑몰을 이용해 주셔서 진심으로 감사드립니다. 따뜻한 연말 보내시기 바랍니다.`,
      en: `Dear valued customers, holiday demand may delay deliveries. Orders placed by ${DATES.deadline.en} will arrive this year, and later orders will ship in sequence from ${RESTART.en}. Some areas may take a day or two longer, depending on the carrier. For shipping questions, please contact our customer service team. We truly appreciate your continued support. Wishing you a happy holiday season. We look forward to serving you in the new year.`,
    },
    sentences: 7,
    tokens: 170,
  },
  C: {
    text: {
      ko: `${DATES.deadline.ko}까지 주문하면 올해 안에 받을 수 있어요. 그 뒤 주문은 ${RESTART.ko}부터 보내 드려요. 연말 선물은 조금 서둘러 준비해 보세요. 늘 찾아 주셔서 고마워요.`,
      en: `Order by ${DATES.deadline.en} and it'll arrive this year. Orders after that ship from ${RESTART.en}. If you're shopping for gifts, now's the time. Thanks for being with us.`,
    },
    sentences: 4,
    tokens: 70,
  },
  D: {
    text: {
      ko: `${DATES.deadline.ko}까지 주문하면 올해 안에 받아요. 그 뒤 주문은 ${RESTART.ko}부터 보내 드려요.`,
      en: `Order by ${DATES.deadline.short} to get it this year. Orders after that ship from ${RESTART.short}.`,
    },
    sentences: 2,
    tokens: 30,
  },
  E: {
    text: {
      ko: `${DATES.deadline.ko}까지 주문하면 올해 안에 받아요. 그 뒤 주문은 ${RESTART.ko}부터 보내 드려요. ${STORY_YEAR}년부터 함께해 주셔서 고마워요.`,
      en: `Order by ${DATES.deadline.short} to get it this year. Orders after that ship from ${RESTART.short}. Thank you for being with us since ${STORY_YEAR}.`,
    },
    sentences: 3,
    tokens: 42,
  },
}

/** E의 셋째 문장. 가게 이야기가 답에 끼어든 문장이라 8단계 말풍선에서 표시한다 */
export const STORY_SENTENCE: Text = {
  ko: `${STORY_YEAR}년부터 함께해 주셔서 고마워요.`,
  en: `Thank you for being with us since ${STORY_YEAR}.`,
}

/** 7단계 하나씩 빼기: 고를 수 있는 것(없음 + 네 가지) */
export const OMIT = ['none', ...PIECES] as const
export type OmitId = (typeof OMIT)[number]

/** 하나를 뺀 프롬프트의 답. 아무것도 빼지 않으면 D, 형식을 빼면 C다. 사실, 목적, 읽는 사람을 뺀 답의 토큰 수(28, 34, 40)는 이 레슨에서 정한 예시 값이다 */
export const OMIT_ANSWERS: Record<OmitId, Answer> = {
  none: ANSWERS.D,
  facts: {
    text: {
      ko: `${DATES.wrong.ko}까지 주문하면 올해 안에 받아요. 그 뒤 주문은 새해에 보내 드려요.`,
      en: `Order by ${DATES.wrong.short} to get it this year. Orders after that ship in the new year.`,
    },
    sentences: 2,
    tokens: 28,
  },
  goal: {
    text: {
      ko: `${DATES.deadline.ko} 주문까지 올해 안에 도착하고, ${RESTART.ko}부터 다시 보내 드려요. 배송이 늦어져 죄송해요.`,
      en: `Orders placed by ${DATES.deadline.short} arrive this year, and shipping resumes on ${RESTART.short}. Sorry for the delay.`,
    },
    sentences: 2,
    tokens: 34,
  },
  reader: {
    text: {
      ko: `${DATES.deadline.ko} 주문 건까지 연내 배송되며, 이후 주문 건은 ${RESTART.ko}부터 순차 출고됩니다. 기한 내 주문 부탁드립니다.`,
      en: `Orders received by ${DATES.deadline.short} will be delivered within the year; subsequent orders will be dispatched sequentially from ${RESTART.short}. Kindly place your order by the deadline.`,
    },
    sentences: 2,
    tokens: 40,
  },
  format: ANSWERS.C,
}

/** 1단계: 운영자의 수정 요청 넷(빠진 네 가지와 차례가 같다) */
export const RE_ASK_LINES: Record<RequestPiece, Text> = {
  facts: { ko: '날짜가 틀렸어요, 19일이에요', en: "Wrong date, it's the 19th" },
  goal: { ko: '주문하라는 말이 없어요', en: 'It never tells them to order' },
  reader: { ko: '너무 딱딱해요', en: 'Too stiff' },
  format: { ko: '너무 길어요', en: 'Too long' },
}

// ── 3단계: 부탁 한 줄만 받았을 때 답의 첫 단어 후보 ────────

/** 언어마다 후보와 확률이 다르다. 나머지 후보는 막대로 그리지 않는다 */
export const FIRST_WORDS: { label: Text; pct: { ko: number; en: number } }[] = [
  { label: { ko: '고객님께', en: 'Dear' }, pct: { ko: 41, en: 44 } },
  { label: { ko: '안녕하세요', en: 'Hello' }, pct: { ko: 26, en: 22 } },
  { label: { ko: '연말', en: 'Holiday' }, pct: { ko: 12, en: 13 } },
  { label: { ko: '12월', en: 'Order' }, pct: { ko: 4, en: 4 } },
]

// ── 9단계: 먼저 물어보게 하기 ──────────────────────────────

export const ASK_FIRST = {
  text: {
    ko: '연말 배송 안내문을 써 줘요. 쓰기 전에 모르는 게 있으면 먼저 물어봐 줘요.',
    en: "Write a holiday shipping notice. Before you start, ask me about anything you don't know.",
  } as Text,
  tokens: 20,
}

/** 모델의 질문 셋과 그 질문이 묻는 빠진 정보(목적은 묻지 않는다) */
export const QUESTIONS: { gap: RequestPiece; text: Text }[] = [
  { gap: 'facts', text: { ko: '연내 도착 주문 마감이 언제예요?', en: "What's the order cutoff for delivery this year?" } },
  { gap: 'reader', text: { ko: '누가 어디서 읽어요?', en: "Who'll read it, and where?" } },
  { gap: 'format', text: { ko: '길이는 어느 정도가 좋아요?', en: 'How long should it be?' } },
]
