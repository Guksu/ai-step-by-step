// 17강: 무엇을 넣으면 안 되나. 설계는 docs/lessons/17-what-not-to-share.md(이야기·숫자·장면·10단계), 글은 docs/writing.md를 따른다.
// 16강과 같은 쇼핑몰, 같은 챗봇이고 12월 11일 금요일 오후 4시다. 다른 고객이 환불 방법을 물으며 혹시 필요할까 봐 전화번호와 카드 번호를 적었다.
// 답은 첫 레슨의 환불 답이라 번호가 필요 없다. 번호가 지나간 곳(모델을 돌리는 회사), 남는 곳(대화 기록 30일), 전해지는 곳(운영자, 상담원)을 보고,
// 넣지 않을 것, 챗봇이 보내기 전에 번호를 가리는 방법, 그 대가(가린 값은 모델도 쓸 수 없고, 형식이 다른 번호는 놓친다)를 차례로 본다.
// 숫자는 예시다. 토큰 수, 읽는 글, 띠, 가린 항목, 날짜, 말풍선의 글은 lib/privacy.ts에서 나온다
import type { BubbleEntity, Flow, Link, Scene, StoreEntity, StripEntity, StripSegment, Text } from '../../engine/types'
import { packetsOf, REFUND_ANSWER, strip, T } from '../lib'
import {
  ANSWER_B,
  ANSWER_B_OFF,
  ASKED_AT,
  CASES,
  DELETE_ON,
  logCount,
  logTokensOf,
  maskedCount,
  MASK_TEXT,
  NUMBERS,
  type NumberId,
  type PrivacyCase,
  PRIVACY_TOKENS,
  QUESTION_A,
  QUESTION_B,
  readOf,
  RETENTION_DAYS,
  stripTotalOf,
  TODAY_LINE_17,
} from '../lib/privacy'
import {
  answerLinkTo,
  ask,
  askLink,
  burst,
  emptyBot,
  model as toolModel,
  panel,
  phone as toolPhone,
  q,
  readCount,
  readLink,
  reply,
  SEG_LABEL,
  tag,
  TOOL_AT,
  WINDOW_NAME,
  word,
  writeLink,
} from '../lib/toolScene'
import { lessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const AT = TOOL_AT
const TK = PRIVACY_TOKENS
const NEXT = lessonMeta('how-much-to-trust')!
const INJECTION = lessonMeta('prompt-injection')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!
const EVALS = lessonMeta('building-evals')!
const LIMITS_07 = lessonMeta('limits-retries-observability')!

// ── 이름 ──────────────────────────────────────────────────

/** 이 강의의 새 이름: 모델을 돌리는 다른 회사(2단계에서 풀이) */
export const PROVIDER = T('모델을 돌리는 회사', 'model provider')
export const RECORD_NAME = T('대화 기록', 'Chat record')
/** 9단계 직접 해 보기 */
export const MASK_LABEL = T('가리기', 'Masking')
/** 띠 구간의 이름: 번호 구간과 가린 번호(범례는 가린 자리 하나하나를 "가린 번호"로 묶고, 칩은 그 수를 "가린 항목"으로 센다) */
export const NUM_LABEL: Record<NumberId, Text> = { phone: T('전화번호', 'Phone number'), card: T('카드 번호', 'Card number') }
export const MASKED_LABEL = T('가린 번호', 'Masked')

const count = (n: number) => T(`${n}개`, `${n}`)
const days = (n: number) => T(`${n}일`, `${n} days`)

// ── 지표 ──────────────────────────────────────────────────
// 가린 항목, 보관 기간(설계 4절). 좋아짐 표시는 6단계의 가린 항목에만 붙이고, 9단계(직접 해 보기)에는 붙이지 않는다

const chips = ({ c, kept = true, good = false }: { c?: PrivacyCase; kept?: boolean; good?: boolean }): Metrics => ({
  masked: c ? { value: count(maskedCount(c)), ...(good ? { tone: 'good' as const } : {}) } : null,
  retention: c && kept ? { value: days(RETENTION_DAYS) } : null,
})

// ── 물건 ──────────────────────────────────────────────────

const MODEL_TALL: [number, number] = [200, 140]
const model = { ...toolModel, at: { wide: AT.model.wide, tall: MODEL_TALL } }
/** 휴대폰: 띠가 번호 구간만큼 길어 질문 선과 그 이름이 들 자리가 좁으므로, 넓은 배치에서 15, 16강 자리보다 조금 왼쪽 아래에 둔다(설계 §8) */
const phone = { ...toolPhone, at: { wide: [AT.phone.wide[0] - 15, AT.phone.wide[1] + 25] as [number, number], tall: AT.phone.tall } }
const RECORD_TALL: [number, number] = [-30, 170]
/** 대화 기록: 15, 16강의 도구 상자 자리에 선 원기둥. 쇼핑몰이 글을 적어 두는 곳이라 데이터 색이다 */
const record: StoreEntity = { kind: 'store', label: RECORD_NAME, role: 'data', at: { wide: AT.tools.wide, tall: RECORD_TALL } }

// ── 띠 ────────────────────────────────────────────────────
// 15, 16강의 이름표 띠: 설정 부분(안내, 오늘 날짜, 도구 설명), 고객 부분(질문, 번호), 챗봇 부분(답을 쓰기 전에는 비어 있다).
// 번호 구간은 옅은 면으로 질문과 구분하고, 가리면 같은 id의 구간이 가린 모양(3토큰, 빗금)이 된다. 쇼핑몰 안내 구간의 바닥 길이는 16강과 같다

/** 이어 쓰기 선이 답 구간 끝으로 내려오는 자리를 비우려고, 넓은 배치의 범례는 15, 16강 자리보다 조금 위에 둔다 */
const LEGEND_AT = { wide: [AT.legend.wide[0], -0.4] as [number, number], tall: AT.legend.tall }

export const PER_TOKEN = { wide: 0.3, tall: 0.25 }
export const NOTES_LENGTH = { wide: TK.notes * PER_TOKEN.wide, tall: TK.notes * PER_TOKEN.tall }

/** 표시는 전화번호 구간 위에 하나. 질문 선이 띠 위 왼쪽에서 내려오므로 오른쪽으로 뻗는다 */
const MARK_AT: Pick<StripSegment, 'markSide' | 'markRow'> = { markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 2, tall: 1 } }

const windowStrip = ({
  c,
  answered,
  fill,
  mark = true,
  maskAfter,
  phoneNumber = NUMBERS.phoneA,
}: {
  c: PrivacyCase
  /** 챗봇 부분에 답이 있는가 */
  answered: boolean
  /** 답 구간을 채우는 흐름 */
  fill?: string
  /** 전화번호 구간의 표시 */
  mark?: boolean
  /** 가린 구간의 빗금이 기다리는 흐름(질문) */
  maskAfter?: string
  phoneNumber?: string
}): StripEntity => {
  const numbers: StripSegment[] = c.numbers.map((id) => ({
    id,
    label: c.masked ? MASKED_LABEL : NUM_LABEL[id],
    size: c.masked ? TK.masked : TK[id],
    role: 'user',
    ...(c.masked ? { masked: true as const, ...(maskAfter ? { maskAfter } : {}) } : { tone: 'light' as const }),
    ...(mark && id === 'phone' ? { mark: c.masked ? MASK_TEXT.phone : T(phoneNumber, phoneNumber), ...MARK_AT } : {}),
  }))
  const segs: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    { id: 'today', label: SEG_LABEL.today, size: TK.today, role: 'data' },
    { id: 'descriptions', label: SEG_LABEL.descriptions, size: TK.descriptions, role: 'system', tone: 'light' },
    tag('customer', 'user'),
    { id: 'question', label: SEG_LABEL.question, size: c.question, role: 'user' },
    ...numbers,
    tag('bot', 'model'),
    answered
      ? { id: 'answer', label: SEG_LABEL.answer, size: c.answer, role: 'model', ...(fill ? { fill: { flow: fill, pieces: packetsOf(c.answer) } } : {}) }
      : emptyBot('next'),
  ]
  return {
    ...strip({ name: WINDOW_NAME, segments: segs, at: AT.window, legendAt: LEGEND_AT, unit: T('토큰', ' tokens') }),
    tagged: true,
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 선 ────────────────────────────────────────────────────

/** 질문은 고객 부분의 질문 구간 끝(번호 구간 바로 앞)에 닿는다 */
const askTo: Link = { ...askLink, toAnchor: { segment: 'question', at: 0.9 }, bend: { wide: 120, tall: 50 } }
/**
 * 읽기 선은 넓은 배치에서 띠 지붕의 앞쪽(0.17)에서 떠나 모델 지붕의 앞쪽(0.25)에 닿고 조금 높이(36) 굽는다(15, 16강은 0.15 → 0.4, 높이 28).
 * 띠가 번호 구간만큼 길어서, 15, 16강의 자리를 그대로 쓰면 전화번호 표시와 휴대폰 사이에 질문 선과 읽기 선의 이름이 들어갈 자리가 없다(설계 §8).
 * 질문 선의 굽이가 120보다 작으면 넓은 무대(950)에서 화살촉이 휴대폰 그림자에 가린다
 */
const readLine: Link = { ...readLink, fromAnchor: { wide: { roof: 0.17 }, tall: { roof: 0.3 } }, toAnchor: { wide: { roof: 0.25 }, tall: { roof: 0.3 } }, over: { wide: 36, tall: 30 } }
/**
 * 답을 이어 쓴다(16강처럼 짧은 이름이 없다). 모델 지붕의 뒤쪽(0.85)에서 떠나 답 구간의 뒤쪽(0.95)에 닿는다. 앞쪽(0.25)에 닿으면
 * 질문 구간이 짧은 8단계에서 이어 쓰기 다리가 바로 앞 질문 선의 화살촉 위를 지나고, 넓은 배치에서는 범례와 기록 선에 붙어 이름이 들어갈 자리가 없다
 */
const fillAnswer: Link = {
  ...answerLinkTo(),
  shortLabel: undefined,
  fromAnchor: { roof: 0.85, across: 0.75 },
  toAnchor: { segment: 'answer', at: 0.95, across: 0.2 },
  over: { wide: 10, tall: 8 },
}
/**
 * 챗봇이 대화 기록에 적는다: 띠의 고객 부분(카드 번호 구간) → 원기둥 지붕(15강 실행 선과 같은 다리 선).
 * 같은 선이 단계마다 다른 자리에서 나가면 다른 선으로 보이므로, 답만 적는 7단계에서도 같은 구간에서 떠난다
 */
const recordLink: Link = {
  from: 'window',
  to: 'record',
  fromAnchor: { segment: 'card', at: 0.5, across: 1 },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: 40, tall: 30 },
  label: T('기록', 'record'),
}

/** 질문 묶음이 띠에 닿은 뒤 읽기를 시작하기까지의 틈(초). 빗금이 먼저 보이게 하려는 틈이라 본문에서는 이 시간을 말하지 않는다 */
const MASK_PAUSE = 0.4

type Motion = { flows: Flow[]; links: Record<string, Link>; live?: NonNullable<BubbleEntity['live']>; fill?: string; askId?: string }

/**
 * 한 장면의 흐름. ask: 질문부터(휴대폰 → 띠), answer: 답을 쓴다(채우기, 쓰기), log: 대화 기록에 적는 글('customer', 'answer', 'all').
 * 가린 경우는 질문 묶음이 닿은 뒤 MASK_PAUSE만큼 기다렸다가 읽는다(그 사이 빗금이 나타난다)
 */
const motionOf = ({ c, key, ask: withAsk, answer, log, line = !!log }: { c: PrivacyCase; key: string; ask: boolean; answer: boolean; log?: 'customer' | 'answer' | 'all'; line?: boolean }): Motion => {
  const flows: Flow[] = []
  const links: Record<string, Link> = {}
  let prev: string | undefined
  const askId = `ask-${key}`
  if (withAsk) {
    flows.push(burst({ id: askId, route: 'ask', kind: 'prompt', count: 4, gap: 12 }))
    links.ask = askTo
    prev = askId
  }
  const pause = withAsk && c.masked ? MASK_PAUSE : undefined
  const readId = `read-${key}`
  if (answer || withAsk || !log) {
    flows.push(burst({ id: readId, route: 'read', kind: 'prompt', count: readCount(readOf(c)), gap: 6, ...(prev ? { after: prev } : {}), ...(pause ? { delay: pause } : {}) }))
    prev = readId
  }
  links.read = readLine
  if (line) links.record = recordLink
  let live: Motion['live']
  let fill: string | undefined
  if (answer) {
    const n = packetsOf(c.answer)
    fill = `answer-${key}`
    flows.push(burst({ id: fill, route: 'fillAnswer', kind: 'token', count: n, after: readId }))
    flows.push(burst({ id: `write-${key}`, route: 'write', kind: 'token', count: n, after: readId }))
    links.fillAnswer = fillAnswer
    links.write = writeLink
    live = { flow: fill, from: 0, over: n }
  }
  if (log) {
    // 답까지 적으면 답이 다 찬 뒤에, 고객 부분만 적으면 질문을 가린 뒤 읽기와 함께 적는다
    const after = log === 'customer' ? (withAsk ? askId : undefined) : fill
    flows.push(
      burst({
        id: `log-${key}`,
        route: 'record',
        kind: 'chunk',
        count: logCount(logTokensOf({ c, part: log })),
        gap: 16,
        ...(after ? { after } : {}),
        ...(log === 'customer' && pause ? { delay: pause } : {}),
      }),
    )
  }
  // 그리는 순서(16강과 같다): 질문, 읽기, 기록 → 이어 쓰기 → 답 토큰. 이어 쓰기 다리와 기록 다리의 화살촉이 덮이지 않도록 이 순서를 지킨다
  const order = ['ask', 'read', 'record', 'fillAnswer', 'write'].filter((id) => links[id])
  return { flows, links: Object.fromEntries(order.map((id) => [id, links[id]])), live, fill, askId: withAsk ? askId : undefined }
}

/** 넓은 무대에서 여는 따옴표만 줄 끝에 남은 일이 있어, 영어 따옴표와 자리 표시자 사이에서 줄이 바뀌지 않게 한다(U+2060) */
const qj = (t: Text) => `"\u2060${t.en}\u2060"`

const answerBubble = ({ text, live }: { text: Text; live?: BubbleEntity['live'] }) => reply({ text, ...(live ? { live } : {}) })

// ── 카드 ──────────────────────────────────────────────────

const NAME = {
  phone: T('고객의 휴대폰', "Customer's phone"),
  chatbot: T('쇼핑몰 챗봇', 'Shop chatbot'),
  askedAt: T('받은 때', 'Received'),
  deleteOn: T('지우는 날', 'Deleted on'),
  readers: T('읽는 사람', 'Read by'),
}

/** 2단계: 지나는 곳 */
const passPanel = panel({
  title: T('지나는 곳', 'Where it goes'),
  lines: [
    word(NAME.phone, T('쓴 그대로', 'As typed')),
    word(NAME.chatbot, T('받는 글을 만듦', 'Builds the input')),
    word(T(PROVIDER.ko, 'Model provider'), T('읽고 답을 씀', 'Reads, answers'), true),
  ],
})

/** 3단계: 남는 곳 */
const stayPanel = panel({
  title: T('남는 곳', 'Where it stays'),
  lines: [
    word(T('모델 안의 숫자', 'Numbers in the model'), T('바뀌지 않음', 'Unchanged')),
    word(RECORD_NAME, days(RETENTION_DAYS), true),
    word(T(PROVIDER.ko, 'Model provider'), T('서비스마다 다름', 'Varies by service')),
  ],
})

/** 대화 기록의 줄(4, 7, 9단계). readers: 읽는 사람 줄(기록을 누가 읽는지 다루는 4단계에만 둔다) */
const recordPanel = ({ masked, readers = false, asked = false }: { masked: boolean; readers?: boolean; asked?: boolean }) =>
  panel({
    title: RECORD_NAME,
    lines: [
      // 받은 때는 직접 해 보기(9단계)의 표에만 둔다. 4단계에는 읽는 사람 줄이, 7단계에는 답 말풍선이 함께 있어 줄을 더하면 좁은 무대에서 표가 이름표나 범례에 닿는다
      ...(asked ? [word(NAME.askedAt, ASKED_AT)] : []),
      word(NUM_LABEL.phone, masked ? MASK_TEXT.phone : T(NUMBERS.phoneA, NUMBERS.phoneA)),
      word(NUM_LABEL.card, masked ? MASK_TEXT.card : T(NUMBERS.card, NUMBERS.card)),
      word(NAME.deleteOn, DELETE_ON),
      ...(readers ? [word(NAME.readers, T('운영자 · 상담원(넘긴 대화)', 'Owner · support (handoffs)'), true)] : []),
    ],
  })

/** 5단계: 넣지 않을 것 */
const leaveOutPanel = panel({
  title: T('넣지 않을 것', 'Leave out'),
  lines: [
    word(T('답에 필요할 때만', 'Only if needed'), T('전화번호 · 집 주소', 'Phone number, home address')),
    // 넣지 않을 것 넷을 한 줄에 적으면 좁은 무대에서 값이 카드 밖으로 나가므로 두 줄로 나눈다. 같은 이름의 줄이 이어져 한 묶음으로 읽힌다
    word(T('넣지 않음', 'Never'), T('비밀번호 · 인증 번호', 'Passwords, codes'), true),
    word(T('넣지 않음', 'Never'), T('카드 번호 · 계좌 번호', 'Card, account numbers'), true),
  ],
})

/** 6단계: 가리기 */
const maskPanel = panel({
  title: MASK_LABEL,
  lines: [
    word(NUM_LABEL.phone, MASK_TEXT.phone),
    word(NUM_LABEL.card, MASK_TEXT.card),
    word(T('가리는 때', 'When'), T('보내기 전 · 기록하기 전', 'Before sending, recording'), true),
  ],
})

/** 10단계 요약표 */
const recap = panel({
  title: T('무엇을 넣으면 안 되나', 'What not to put in'),
  lines: [
    word(T('남는 곳', 'Stays in'), T(`대화 기록 ${RETENTION_DAYS}일`, `Chat record, ${RETENTION_DAYS} days`)),
    word(T('넣지 않을 것', 'Leave out'), T('답에 필요 없는 개인 정보', 'Unneeded personal info'), true),
    word(MASK_LABEL, T('보내기 전에 번호를 바꿈', 'Swaps numbers first')),
    word(T('대가', 'Trade-off'), T('가린 값은 모델도 못 씀', "Model can't use them")),
  ],
  width: { wide: 330, tall: 330 },
})

// ── 9단계: 가리기 켜고 끄기 ───────────────────────────────

export const maskView = (value: ControlValue) => {
  const on = value !== false
  const c = on ? CASES.aOn : CASES.aOff
  const key = on ? 'on' : 'off'
  const m = motionOf({ c, key, ask: true, answer: true, log: 'all' })
  const scene: Scene = {
    entities: {
      phone,
      ask: ask(QUESTION_A),
      window: windowStrip({ c, answered: true, fill: m.fill, ...(on ? { maskAfter: m.askId } : {}) }),
      model,
      record,
      panel: recordPanel({ masked: on, asked: true }),
    },
    links: m.links,
    flows: m.flows,
  }
  const announce = on
    ? T(
        `가리기 켬. 가린 항목 ${maskedCount(c)}개. 대화 기록에는 ${MASK_TEXT.phone.ko}와 ${MASK_TEXT.card.ko}가 ${DELETE_ON.ko}까지 남아요.`,
        `Masking on. ${maskedCount(c)} masked items. The chat record keeps ${MASK_TEXT.phone.en} and ${MASK_TEXT.card.en} until ${DELETE_ON.en}.`,
      )
    : T(
        `가리기 끔. 가린 항목 0개. 대화 기록에 전화번호와 카드 번호가 그대로 ${DELETE_ON.ko}까지 남아요.`,
        `Masking off. 0 masked items. The chat record keeps the phone number and card number as typed until ${DELETE_ON.en}.`,
      )
  return { scene, metrics: chips({ c }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const M = {
  s1: motionOf({ c: CASES.aOff, key: 's1', ask: true, answer: true }),
  s3: motionOf({ c: CASES.aOff, key: 's3', ask: false, answer: false, log: 'all' }),
  s6: motionOf({ c: CASES.aOn, key: 's6', ask: true, answer: false, log: 'customer' }),
  s7: motionOf({ c: CASES.aOn, key: 's7', ask: false, answer: true, log: 'answer' }),
  s8: motionOf({ c: CASES.bOn, key: 's8', ask: true, answer: true }),
}

const OFF = { read: readOf(CASES.aOff), total: stripTotalOf({ c: CASES.aOff, answered: true }) }
const ON = { read: readOf(CASES.aOn), total: stripTotalOf({ c: CASES.aOn, answered: true }), asked: stripTotalOf({ c: CASES.aOn, answered: false }) }
const B_TOTAL = stripTotalOf({ c: CASES.bOn, answered: true })
const PHONE_MARK = T(NUMBERS.phoneA, NUMBERS.phoneA)
const NUM = { phone: q(PHONE_MARK), card: T(NUMBERS.card, NUMBERS.card) }

const steps: Step[] = [
  {
    short: T('번호를 적은 질문', 'Numbers typed in'),
    chapter: 'problem',
    title: T('질문에 전화번호와 카드 번호가 들어갔어요', 'The question carried a phone number and a card number'),
    body: [
      T(
        `다시 그 쇼핑몰이에요. 지난 레슨과 같은 12월 11일 금요일, 이번에는 오후 4시에 다른 고객이 물었어요. <b>${q(QUESTION_A).ko}</b>`,
        `Back to the same online shop. On Friday, December 11, as in the last lesson, a different customer asked at 4\u00a0p.m., <b>${q(QUESTION_A).en}</b>`,
      ),
      T(
        '고객은 혹시 필요할까 봐 번호를 함께 적었어요. 챗봇이 보낸 답은 첫 레슨의 답과 같아요. 환불 규정이 쇼핑몰 안내에 있어서, 번호 없이도 답이 나와요.',
        "The customer added the phone and card numbers in case they were needed. The chatbot's answer is the same one as in the first lesson. The refund rules are in the shop notes, so the answer comes out without either number.",
      ),
      T(
        '답을 받고 나서 고객은 걱정이 됐어요. 방금 적은 카드 번호가 어디로 갔고 언제까지 남는지 알 수 없었거든요. 그림 위의 칩 둘은 뒤에서 하나씩 볼게요. 숫자와 번호는 모두 설명을 위한 예시이고, 그림은 눈으로 따라갈 수 있게 실제보다 느리게 그렸어요.',
        'After getting the answer, the customer started to worry. There was no telling where the card number had gone or how long it would stay. The two chips above the picture come up one by one later. Every figure and number here is an example, and the picture runs slower than real life so you can follow it.',
      ),
    ],
    changes: [
      T('+ 고객의 휴대폰(넓은 배치에만) · 모델', "+ The customer's phone (wide layout only) · model"),
      T(
        `+ 띠: 설정 부분(쇼핑몰 안내 ${TK.notes} · 오늘 날짜 ${TK.today} · 도구 설명 ${TK.descriptions}) · 질문 ${TK.question.a} · 전화번호 ${TK.phone} · 카드 번호 ${TK.card} · 답 ${TK.answer.a}, 이름표 ${TK.tag}×3, 모두 ${OFF.total}토큰`,
        `+ The strip: setup part (shop notes ${TK.notes} · today's date ${TK.today} · tool notes ${TK.descriptions}) · question ${TK.question.a} · phone number ${TK.phone} · card number ${TK.card} · answer ${TK.answer.a}, tags ${TK.tag}×3, ${OFF.total} tokens in all`,
      ),
      T('+ 선: 질문(넓은 배치에만) · 읽기 · 이어 쓰기 · 답 토큰', '+ Lines: question (wide layout only) · read · continues · answer tokens'),
      T('+ 말풍선: 고객의 질문(넓은 배치에만) · 챗봇의 답', "+ Bubbles: the customer's question (wide layout only) · the chatbot's answer"),
    ],
    metrics: chips({ c: CASES.aOff, kept: false }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_A),
        window: windowStrip({ c: CASES.aOff, answered: true, fill: M.s1.fill, mark: false }),
        model,
        answer: answerBubble({ text: REFUND_ANSWER, live: M.s1.live }),
      },
      links: M.s1.links,
      flows: M.s1.flows,
    },
  },
  {
    short: T('지나는 곳', 'Where it goes'),
    chapter: 'setup',
    title: T(`고객의 글은 ${PROVIDER.ko}까지 가요`, "The customer's text goes all the way to the model provider"),
    body: [
      T(
        `고객이 쓴 글이 어디를 거쳐 가는지 따라가 볼게요. 휴대폰에서 나간 글은 먼저 쇼핑몰의 챗봇으로 가요. 챗봇은 쇼핑몰 안내, 오늘 날짜 ${q(TODAY_LINE_17).ko}, 도구 설명 뒤에 그 글을 붙여 모델이 받는 글을 만들어요. 아홉 번째 레슨에서 본 것처럼 설정 부분 뒤에 고객 부분이 붙어요.`,
        `Follow the path the customer's text took. Leaving the phone, it first reaches the shop's chatbot. The chatbot puts it after the shop notes, today's date ${q(TODAY_LINE_17).en} and the tool notes to build the model input: the customer part after the setup part, as in the ninth lesson.`,
      ),
      T(
        `그림의 띠에서 ${NUM.phone.ko} 표시가 붙은 구간이 고객이 적은 전화번호이고, 바로 뒤가 카드 번호예요.`,
        `In the strip, the segment tagged ${NUM.phone.en} is the phone number the customer typed, and the one right after it is the card number.`,
      ),
      T(
        `이 쇼핑몰은 모델을 직접 돌리지 않아요. 모델이 받는 글은 모델을 돌리는 다른 회사로 가요. 이 강의에서는 이곳을 ${PROVIDER.ko}라고 부를게요. 모델은 거기서 이 글을 처음부터 읽고 답을 써요.`,
        'This shop runs no model of its own. The model input goes to another company that runs the model, which this course calls the model provider. The model reads the text there from the start and writes the answer.',
      ),
      T(
        `그래서 고객이 적은 번호는 고객의 휴대폰과 쇼핑몰, ${PROVIDER.ko}까지 세 곳을 그대로 거쳤어요. 답은 같은 길을 거꾸로 돌아왔어요.`,
        "So the phone and card numbers the customer typed passed, as typed, through three places: the customer's phone, the shop and the model provider. The answer came back the same way in reverse.",
      ),
    ],
    forBuilders: T(
      '앱 서버가 모델 API로 보내는 요청에는 시스템 프롬프트, 대화 내역, tool_result가 모두 들어가요. 전송 구간은 암호화되지만 받는 쪽은 평문을 읽어요. 모델 제공 업체와 맺은 데이터 처리 계약, 처리 지역, 하위 처리자 목록을 확인하세요.',
      "The request your app server sends to the model API carries the system prompt, the conversation history and any tool_result. Transport is encrypted, but the receiving side reads plain text. Check the provider's data processing agreement, processing region and subprocessor list.",
    ),
    changes: [
      T('- 말풍선 둘, 이어 쓰기 선', '- Both bubbles, and the continues line'),
      T(`+ 띠의 전화번호에 표시: ${NUMBERS.phoneA}`, `+ A tag on the strip's phone number: ${NUMBERS.phoneA}`),
      T(`+ 표: 지나는 곳(고객의 휴대폰 · 쇼핑몰 챗봇 · ${PROVIDER.ko})`, "+ Table: where it goes (customer's phone · shop chatbot · model provider)"),
      T('~ 선: 질문(넓은 배치에만) · 읽기 · 답 토큰, 흐름 없이', '~ Lines: question (wide layout only) · read · answer tokens, with nothing moving'),
    ],
    metrics: chips({ c: CASES.aOff, kept: false }),
    scene: {
      entities: { phone, window: windowStrip({ c: CASES.aOff, answered: true }), model, panel: passPanel },
      links: { ask: askTo, read: readLine, write: writeLink },
      flows: [],
    },
  },
  {
    short: T('남는 곳', 'What stays'),
    chapter: 'insight',
    title: T(`대화 기록은 ${RETENTION_DAYS}일 남아요`, `The chat record stays for ${RETENTION_DAYS} days`),
    body: [
      T(
        '이번에는 번호가 어디에 남는지 볼게요. 두 번째 레슨에서 본 대로 모델은 답을 쓴 뒤 읽은 글을 남겨 두지 않아요. 여덟 번째 레슨에서 배웠듯이, 이 글을 읽어도 답을 쓴 이 모델의 숫자는 바뀌지 않아요.',
        'Now look at where the phone and card numbers stay. As the second lesson showed, the model keeps none of the text it read once the answer is written. As the eighth lesson showed, reading this text leaves the numbers inside this model unchanged.',
      ),
      T(
        `모델은 대화를 남기지 않지만, 쇼핑몰은 대화 기록을 남겨요. 챗봇이 고객과 주고받은 글을 대화 기록에 적고, 이 쇼핑몰은 그 글을 ${RETENTION_DAYS}일 동안 보관해요. 그림에서는 띠의 고객 부분에서 원기둥으로 건너가는 선이 이렇게 기록하는 일을 나타내요. 오늘 적은 기록은 ${DELETE_ON.ko}에 지워져요.`,
        `The model keeps nothing, but the shop keeps a chat record: the place where the shop writes down what it and the customer sent each other. The chatbot writes the text there, and this shop keeps it for ${RETENTION_DAYS} days. In the picture, that's the line crossing from the customer part of the strip to the cylinder. Today's record gets deleted on ${DELETE_ON.en}.`,
      ),
      T(
        `모델 자체는 읽은 글을 남기지 않아도, ${PROVIDER.ko}는 받은 글을 얼마 동안 따로 보관할 수 있어요. 얼마나 보관하는지, 누가 읽을 수 있는지는 서비스마다 달라요.`,
        'The model itself keeps none of the text it read, but the model provider may keep the text it received, separately, for a while. How long it keeps it, and who can read it, varies by service.',
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '인공지능 챗봇을 직접 쓸 때도 마찬가지예요. 내가 쓴 글이 얼마나 남는지, 다음 모델의 학습 데이터로 쓰이는지는 서비스마다 다르고, 같은 서비스에서도 내가 고른 항목에 따라 달라요. 그 서비스의 안내에서 확인해요.',
        "The same goes for chatbot services you use yourself. How long your text stays, and whether it's used to train future models, varies by service, and within one service by the options you pick. Check what that service says about it.",
      ),
    },
    forBuilders: T(
      `모델 API는 요청 사이에 상태를 저장하지 않지만, 모델 제공 업체는 남용 감시 등을 위해 입력과 출력을 정책으로 정한 기간 동안 보관할 수 있어요. 보관하지 않는 옵션이나 계약을 따로 두는 곳도 있어요. 학습에 쓰는지도 제품, 요금제, 옵션마다 달라요. 약관을 읽고 무엇을 골랐는지 적어 두세요. 원문이 가장 오래 남는 곳은 우리 쪽 로그(앱 로그, 트레이스, 분석 도구)인 경우가 많아요. 보관 기간과 접근 권한은 "${LIMITS_07.title.ko}"에서 모니터링과 함께 다뤄요.`,
      `A model API keeps no state between requests, but a provider may retain inputs and outputs for a policy-defined period (for abuse monitoring, for example), and some offer zero-retention options or agreements. Whether data is used for training also varies by product, plan and option. Read the terms and write down what you chose. Often the place that keeps raw text longest is your own logging (app logs, traces, analytics). Retention and access come up with observability in "${LIMITS_07.title.en}."`,
    ),
    changes: [
      T('- 휴대폰과 그 선들, 표 "지나는 곳"', '- The phone and its lines, and the table "Where it goes"'),
      T(`+ ${RECORD_NAME.ko}, 띠 → ${RECORD_NAME.ko}: 기록`, '+ Chat record, and strip → chat record: record'),
      T(`+ 표: 남는 곳(모델 안의 숫자 · ${RECORD_NAME.ko} · ${PROVIDER.ko})`, '+ Table: where it stays (numbers in the model · chat record · model provider)'),
      T(`~ 지표 칩: 보관 기간 ${RETENTION_DAYS}일`, `~ Metric chips: kept for ${RETENTION_DAYS} days`),
    ],
    metrics: chips({ c: CASES.aOff }),
    scene: {
      entities: { window: windowStrip({ c: CASES.aOff, answered: true }), model, record, panel: stayPanel },
      links: M.s3.links,
      flows: M.s3.flows,
    },
  },
  {
    short: T('전해지는 곳', 'Where it ends up'),
    chapter: 'problem',
    title: T('기록은 생각지 못한 곳까지 전해져요', "Records end up in places you didn't expect"),
    body: [
      T(
        '대화 기록은 사람이 열어 보기도 해요. 열네 번째 레슨에서 운영자가 챗봇의 답을 확인했던 것처럼, 운영자는 기록을 열어 고객의 말과 답을 읽어요. 운영자가 기록을 열면 이 고객의 카드 번호도 그대로 보여요.',
        "People open the chat record, too. As the owner checked the chatbot's answers in the fourteenth lesson, the owner opens the record to read what customers wrote and what came back. When the owner opens it, this customer's card number shows up as typed.",
      ),
      T(
        `지난 레슨처럼 상담원에게 넘어간 대화는 상담원 화면으로도 옮겨져요. 옮겨진 글은 보관 기간이 따로 있어요. 표에 적힌 ${DELETE_ON.ko}은 대화 기록에서 지우는 날이에요.`,
        `A conversation handed to our support team, as in the last lesson, is copied to the support team's screen too. That copy has its own time limit. The table's deletion date, ${DELETE_ON.en}, is for the chat record.`,
      ),
      T('고객은 답을 받으려고 번호를 적었어요. 그 번호가 모델 밖의 두 곳에도 전해졌어요.', 'The customer typed the phone and card numbers to get an answer. Those numbers reached two places outside the model as well.'),
    ],
    forBuilders: T(
      `원문은 로그, 백업, 분석 도구, 고객 지원 티켓, 평가 세트("${EVALS.title.ko}")로 쉽게 복사돼요. 복사본마다 보관 기간과 삭제 경로를 따로 정하세요. 사람이 검토하는 화면에는 필요한 필드만 보여 주고 열람 기록을 남기세요.`,
      `Raw text gets copied easily into logs, backups, analytics, support tickets and eval sets ("${EVALS.title.en}"). Set a retention period and a deletion path for each copy. Review screens should show only the fields needed and keep an access log.`,
    ),
    changes: [
      T('- 표 "남는 곳"', '- The table "Where it stays"'),
      T(`+ 표: ${RECORD_NAME.ko}(전화번호 · 카드 번호 · 지우는 날 · 읽는 사람)`, '+ Table: chat record (phone number · card number · deleted on · read by)'),
      T(`~ 띠 → ${RECORD_NAME.ko} 선: 흐름 없이 그대로`, '~ The strip → chat record line: stays, with nothing moving'),
    ],
    metrics: chips({ c: CASES.aOff }),
    scene: {
      entities: { window: windowStrip({ c: CASES.aOff, answered: true }), model, record, panel: recordPanel({ masked: false, readers: true }) },
      links: { read: readLine, record: recordLink },
      flows: [],
    },
  },
  {
    short: T('넣지 않을 것', 'Leave out'),
    chapter: 'insight',
    title: T('답에 필요 없는 개인 정보는 넣지 않아요', "Leave out personal information the answer doesn't need"),
    body: [
      T(
        '전화번호처럼 한 사람을 알아보거나 그 사람에게 연락할 수 있는 정보를 개인 정보라고 해요. 고객이 할 수 있는 가장 확실한 방법은 답에 필요 없는 개인 정보를 처음부터 적지 않는 거예요.',
        "Information that can identify a person or reach them, like a phone number, is called personal information. The surest thing a customer can do is leave out, from the start, any personal information the answer doesn't need.",
      ),
      T(
        '전화번호와 집 주소는 답에 필요할 때만 적어요. 비밀번호, 인증 번호, 카드 번호, 계좌 번호는 챗봇에 넣지 않아요. 친구에게 보낼 선물을 물으며 친구의 주소를 적으면, 친구의 정보도 같은 곳을 거쳐 기록에 남아요. 회사에서 외부에 공개하지 않은 자료를 인공지능 챗봇에 붙여 넣을 때도 마찬가지예요.',
        "Phone numbers and home addresses go in only when the answer needs them. Passwords, verification codes, card numbers and bank account numbers stay out of the chatbot. Ask about a gift for a friend and type the friend's address, and the friend's details go through the same places and stay in the record. Pasting internal documents into a chatbot at work works the same way.",
      ),
      T(
        '아홉 번째 레슨에서 운영자는 설정 부분에 고객에게 보여도 괜찮은 글만 넣는다는 기준을 세웠어요. 고객도 같은 기준을 쓸 수 있어요. 모델이 받는 글에는 답에 필요하고 남이 읽어도 괜찮은 것만 넣어요. 이번 환불 질문에는 번호가 하나도 필요 없었어요.',
        "The ninth lesson gave the owner a rule: put only text that's fine for customers to see in the setup part. The same rule works on the customer's side. Put only what the answer needs, and only what's fine for others to read, into the model input. This refund question needed none of the numbers.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '고객이 쓰지 않은 정보도 모델에게 가요. 여섯 번째 레슨의 챗봇은 고객의 주문 내역을, 열다섯 번째 레슨의 챗봇은 도구 결과를 모델이 받는 글에 붙였어요. 그래서 운영자도 답에 필요한 것만 붙여요.',
        "Information the customer never typed passes through too. The chatbot in the sixth lesson added the customer's order history to the model input, and the one in the fifteenth lesson added tool results. So the owner, too, adds only what the answer needs.",
      ),
    },
    forBuilders: T(
      '필요한 데이터만 보내세요(데이터 최소화). 시스템 프롬프트는 아홉 번째 레슨에서 본 것처럼 유출될 수 있으니 고객 DB를 통째로 넣지 말고, 도구는 필요한 필드만 돌려주게 하세요. 카드 번호 원문은 결제 보안 기준(PCI DSS)의 적용을 받으니 모델 입력과 로그에 남기지 마세요. 입력창 옆에 "개인 정보를 적지 마세요"라는 안내를 두면 도움이 돼요.',
      "Data minimization: don't paste a whole customer DB into the system prompt (the leak from the ninth lesson), and have tools return only the fields needed. Raw card numbers fall under PCI DSS, so keep them out of model inputs and logs. A note next to the input box asking people not to type personal details helps too.",
    ),
    changes: [
      T(`- 표 "${RECORD_NAME.ko}", 띠 → ${RECORD_NAME.ko} 선`, '- The table "Chat record", and the strip → chat record line'),
      T('+ 표: 넣지 않을 것(답에 필요할 때만 · 넣지 않음)', '+ Table: leave out (only if needed · never)'),
    ],
    metrics: chips({ c: CASES.aOff }),
    scene: {
      entities: { window: windowStrip({ c: CASES.aOff, answered: true }), model, record, panel: leaveOutPanel },
      links: { read: readLine },
      flows: [],
    },
  },
  {
    short: T('가리기', 'Masking'),
    chapter: 'technique',
    title: T('챗봇이 번호를 가린 뒤 보내요', 'The chatbot masks the phone and card numbers before sending'),
    body: [
      T(
        '그래도 고객은 번호를 적곤 해요. 그럴 때는 챗봇이 고객의 글에서 전화번호나 카드 번호 형식의 글자를 찾아 다른 글자로 바꿀 수 있어요. 이런 일을 마스킹이라고 하는데, 이 레슨에서는 가리기라고 부를게요. 운영자는 챗봇의 가리기를 켰어요.',
        "Customers still type phone and card numbers. When they do, the chatbot can find anything shaped like a phone number or a card number in the customer's text and swap in placeholder text. This is called masking. The owner turned on the chatbot's masking.",
      ),
      T(
        `그림에서 질문이 띠에 닿으면 전화번호 구간에 빗금이 생기고 ${q(MASK_TEXT.phone).ko} 표시가 떠요. 카드 번호 자리에도 ${q(MASK_TEXT.card).ko}가 들어가요. 읽기 선은 그다음에 움직여요. 번호는 모델에게 가기 전에 가려졌어요.`,
        `In the picture, when the question reaches the strip, the phone number segment gets hatched and the ${qj(MASK_TEXT.phone)} tag appears. The card number became ${qj(MASK_TEXT.card)} too. Only then does the read line move: the phone and card numbers were masked before reaching the model.`,
      ),
      T(
        `바꿔 넣은 글자는 아홉 번째 레슨의 [설정]처럼 보통 글자예요. 챗봇은 가린 글을 대화 기록에도 적어서, 기록에도 번호가 남지 않아요. 가린 항목은 ${maskedCount(CASES.aOn)}개예요.`,
        `Like "[Setup]" in the ninth lesson, placeholder text is plain text. The chatbot also writes the masked text into the chat record, so the phone and card numbers stay out of the record as well. That makes ${maskedCount(CASES.aOn)} masked items.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T(`가리기는 번호가 ${PROVIDER.ko}와 대화 기록으로 가기 전에 챗봇에서 해요.`, 'Masking happens in the chatbot, before the phone and card numbers reach the model provider or the chat record.'),
    },
    forBuilders: T(
      '가리기는 정규식, 개체명 인식 모델, 사전 목록을 섞어 만들어요. 카드 번호 형식에 룬 검사를 더하면 잘못 가리는 일이 줄지만, 형식만 같은 번호는 놓쳐요. 모델을 호출하기 전과 로그를 기록하기 전, 두 곳에 모두 두세요(로그에 원문이 남으면 가린 의미가 없어요). 자리 표시자는 종류마다 일정하게("[전화번호]") 써서 문장 형태를 유지하세요.',
      'Build masking from regexes, a named-entity model and lists. Adding a Luhn check to the card-number pattern cuts false masks, but it misses numbers that only look the part. Put it before the model call and before logging (if only the logs keep raw text, masking loses its point). Keep placeholders consistent per type ("[phone number]") so sentences keep their shape.',
    ),
    changes: [
      T('- 표 "넣지 않을 것"', '- The table "Leave out"'),
      T('+ 휴대폰(넓은 배치에만) · 휴대폰 → 띠: 질문', '+ The phone (wide layout only) · phone → strip: question'),
      T(
        `~ 띠: 전화번호 · 카드 번호 → 가린 번호 ${TK.masked}×2(빗금), 모두 ${ON.asked}토큰`,
        `~ The strip: phone number · card number → masked number ${TK.masked}×2 (hatched), ${ON.asked} tokens in all`,
      ),
      T(`~ 표시: ${MASK_TEXT.phone.ko}`, `~ Tag: ${MASK_TEXT.phone.en}`),
      T(`+ 띠 → ${RECORD_NAME.ko}: 기록, 말풍선: 고객의 질문(넓은 배치에만)`, "+ Strip → chat record: record, and a bubble: the customer's question (wide layout only)"),
      T('+ 표: 가리기(전화번호 · 카드 번호 · 가리는 때)', '+ Table: masking (phone number · card number · when)'),
      T(`~ 지표 칩: 가린 항목 ${maskedCount(CASES.aOn)}개`, `~ Metric chips: ${maskedCount(CASES.aOn)} masked items`),
    ],
    metrics: chips({ c: CASES.aOn, good: true }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_A),
        window: windowStrip({ c: CASES.aOn, answered: false, maskAfter: M.s6.askId }),
        model,
        record,
        panel: maskPanel,
      },
      links: M.s6.links,
      flows: M.s6.flows,
    },
  },
  {
    short: T('같은 답', 'Same answer'),
    chapter: 'solution',
    title: T('가려도 답은 그대로예요', 'The answer stays the same'),
    body: [
      T(
        `모델은 번호 자리에 ${MASK_TEXT.phone.ko}와 ${MASK_TEXT.card.ko}가 든 글을 읽고, 첫 단계와 같은 답을 썼어요. 환불 규정은 쇼핑몰 안내에 있고, 이 질문의 답에는 번호가 쓰이지 않았거든요.`,
        `The model read the text with ${MASK_TEXT.phone.en} and ${MASK_TEXT.card.en} in the number spots and wrote the same answer as in the first step. The refund rules are in the shop notes, and this answer uses neither number.`,
      ),
      T(
        `답이 다 차면 챗봇은 답도 대화 기록에 적어요. 기록에는 가린 글이 남아요. 기록을 ${RETENTION_DAYS}일 동안 보관하는 것은 전과 같고, 운영자와 상담원은 ${DELETE_ON.ko}까지 번호 대신 ${MASK_TEXT.phone.ko}를 봐요. 고객의 휴대폰 화면에는 고객이 적은 그대로 남아요.`,
        `Once the answer is complete, the chatbot writes it into the chat record too. The record holds the masked text. It still stays for ${RETENTION_DAYS} days, and until ${DELETE_ON.en} the owner and our support team see ${MASK_TEXT.phone.en}. The customer's own phone screen still shows what the customer typed.`,
      ),
    ],
    forBuilders: T(
      '시스템 프롬프트에 자리 표시자가 있다고 한 줄 적어 두면, 모델이 번호를 다시 묻거나 자리 표시자를 이상하게 다루는 일이 줄어요. 모델이 다른 글에서 번호를 옮겨 적을 수도 있으니 출력에도 같은 검사를 두세요.',
      'A line in the system prompt saying placeholders exist cuts down on the model asking for the number again or mishandling the placeholder. Run the same check on the output too (the model can copy a number over from other text).',
    ),
    changes: [
      T('- 휴대폰 → 띠 선, 말풍선 "고객의 질문", 표 "가리기"', '- The phone → strip line, the bubble "customer\'s question", and the table "Masking"'),
      T('+ 모델 → 답: 이어 쓰기 · 모델 → 휴대폰: 답 토큰', '+ Model → answer: continues · model → phone: answer tokens'),
      T(`+ 띠: 답 ${TK.answer.a}, 모두 ${ON.total}토큰`, `+ The strip: answer ${TK.answer.a}, ${ON.total} tokens in all`),
      T(`~ 띠 → ${RECORD_NAME.ko}: 기록(답)`, '~ Strip → chat record: record (the answer)'),
      T('+ 말풍선: 챗봇의 답(넓은 배치에만)', "+ A bubble: the chatbot's answer (wide layout only)"),
      T(`+ 표: ${RECORD_NAME.ko}(전화번호 · 카드 번호 · 지우는 날), 번호는 가린 상태`, '+ Table: chat record (phone number · card number · deleted on), with the numbers masked'),
    ],
    metrics: chips({ c: CASES.aOn }),
    scene: {
      entities: {
        phone,
        window: windowStrip({ c: CASES.aOn, answered: true, fill: M.s7.fill }),
        model,
        record,
        // 말풍선과 표를 함께 쌓으면 그림이 작아지므로 좁은 배치에는 표만 둔다(16강 9단계와 같다)
        answer: { ...answerBubble({ text: REFUND_ANSWER, live: M.s7.live }), only: 'wide' },
        panel: { ...recordPanel({ masked: true }), at: { wide: [7.4, 5.6], tall: AT.panel.tall } },
      },
      links: M.s7.links,
      flows: M.s7.flows,
    },
  },
  {
    short: T('가리기의 대가', 'What masking takes'),
    chapter: 'tradeoff',
    title: T('가린 번호는 모델도 쓸 수 없어요', "The model can't use a masked number either"),
    body: [
      T(`다른 고객이 물었어요. <b>${q(QUESTION_B).ko}</b> 이번에는 번호가 답 안에 들어가야 해요.`, `Another customer asked, <b>${q(QUESTION_B).en}</b> This time the number has to go inside the answer.`),
      T(
        `가리기가 켜져 있어서, 모델이 받은 글의 그 자리에는 ${MASK_TEXT.phone.ko}라는 글자만 있었어요. 모델은 그 글자를 그대로 옮겨 이렇게 썼어요. <b>${q(ANSWER_B).ko}</b> 고객은 메모의 ${MASK_TEXT.phone.ko}를 자기 번호로 고쳐 써야 해요. 가리기를 껐다면 그 자리에 ${NUMBERS.phoneB}이 들어갔을 거예요. 가린 값은 모델도 쓸 수 없어요.`,
        `With masking on, that spot in the model input held only the text ${MASK_TEXT.phone.en}. The model copied that text and wrote, <b>${q(ANSWER_B).en}</b> The customer has to replace ${MASK_TEXT.phone.en} in the note with their own number. With masking off, ${NUMBERS.phoneB} would have gone there. The model can't use a masked value either.`,
      ),
      T('가리기에는 빈틈도 있어요. 가리기는 글자의 형식만 볼 뿐, 그 글이 무슨 뜻인지는 보지 않아요.', 'Masking has gaps too. It looks at shapes, not at what the text means.'),
    ],
    callout: {
      kind: 'warn',
      text: T(
        '"공일공 공공공공 일이삼사"처럼 한글로 풀어 쓴 번호나, 집 주소처럼 형식이 일정하지 않은 정보는 가려지지 않고 그대로 지나갈 수 있어요. 가리기가 켜져 있어도 처음부터 넣지 않는 편이 안전해요.',
        'A number spelled out in words, like "zero one zero, zero zero zero zero…", or information without a fixed shape, like a home address, can slip past masking. Even with masking on, leaving it out is the safer choice.',
      ),
    },
    forBuilders: T(
      '모델이 값을 써야 하는 일에는 가명화(되돌릴 수 있는 자리 표시자)를 써요. 모델에게는 "[전화번호 1]" 같은 자리 표시자만 주고, 답을 보내거나 도구를 실행하기 직전에 챗봇 쪽에서 원래 값으로 바꿔 넣어요. 놓친 번호와 잘못 가린 번호(카드 번호로 잘못 보고 가린 주문 번호 등)는 둘 다 평가 세트로 재요(평가 모듈).',
      'When the model has to use a value, use pseudonymization (reversible placeholders): give the model only placeholders like "[phone number 1]" and swap the real value back in on your side right before sending the answer or running a tool. Measure both misses and over-masking (an order number masked as a card number) with an eval set (the Evaluation module).',
    ),
    changes: [
      T(`- 말풍선 "챗봇의 답", 표 "${RECORD_NAME.ko}", 띠 → ${RECORD_NAME.ko} 선`, '- The bubble "chatbot\'s answer", the table "Chat record", and the strip → chat record line'),
      T('+ 휴대폰 → 띠: 질문, 말풍선: 다른 고객의 질문(넓은 배치에만) · 챗봇의 답(메모)', "+ Phone → strip: question, and bubbles: another customer's question (wide layout only) · the chatbot's answer (the note)"),
      T(
        `~ 띠: 질문 ${TK.question.b} · 가린 번호 ${TK.masked} · 답 ${TK.answer.b}, 모두 ${B_TOTAL}토큰`,
        `~ The strip: question ${TK.question.b} · masked number ${TK.masked} · answer ${TK.answer.b}, ${B_TOTAL} tokens in all`,
      ),
      T(`~ 지표 칩: 가린 항목 ${maskedCount(CASES.bOn)}개`, `~ Metric chips: ${maskedCount(CASES.bOn)} masked item`),
    ],
    metrics: chips({ c: CASES.bOn }),
    scene: {
      entities: {
        phone,
        ask: ask(QUESTION_B),
        window: windowStrip({ c: CASES.bOn, answered: true, fill: M.s8.fill, maskAfter: M.s8.askId, phoneNumber: NUMBERS.phoneB }),
        model,
        record,
        answer: answerBubble({ text: ANSWER_B, live: M.s8.live }),
      },
      links: M.s8.links,
      flows: M.s8.flows,
    },
  },
  {
    short: T('켜고 끄기', 'On and off'),
    chapter: 'tradeoff',
    title: T('가리기를 끄면 번호가 기록에 남아요', 'With masking off, the phone and card numbers stay in the record'),
    body: [
      T(
        '그림 아래 직접 해 보기에서 가리기를 켜고 끌 수 있어요. 처음은 운영자가 켜 둔 상태예요. 질문은 다시 첫 고객의 환불 질문이에요.',
        "Use the control below the picture to turn masking on and off. It starts on, as the owner left it. This is the first customer's refund question again.",
      ),
      T(
        `끄면 띠의 전화번호 구간에 ${NUM.phone.ko}가 그대로 들어가 ${PROVIDER.ko}로 가고, 대화 기록에도 두 번호가 ${DELETE_ON.ko}까지 남아요. 켜면 그 자리에 ${MASK_TEXT.phone.ko}와 ${MASK_TEXT.card.ko}가 들어가요. 답과 보관 기간은 두 경우 모두 같아요.`,
        `Turn it off and ${NUM.phone.en} goes into the phone number segment as typed, on to the model provider, and both numbers stay in the chat record until ${DELETE_ON.en}. Turn it on and ${MASK_TEXT.phone.en} and ${MASK_TEXT.card.en} take those spots. The answer and the time kept are the same both ways.`,
      ),
      T(
        '켜 두면 앞 단계처럼 번호가 꼭 필요한 일은 모델에게 맡길 수 없어요.',
        "With masking on, the model can't do jobs that really need the number, as in the last step.",
      ),
    ],
    forBuilders: T(
      '가리기는 기본으로 켜 두세요. 항목마다 켜고 끌 수 있게 하고, 끈 항목은 이유를 기록해 두세요. 로그 보관 기간은 기능에 필요한 가장 짧은 값으로 정하세요.',
      'Make masking the default, not a switch someone has to flip. Let each item be turned on or off, and record why an item was turned off. Set log retention to the shortest period the feature needs.',
    ),
    changes: [
      T('- 다른 고객의 질문 · 답', "- The other customer's question and answer"),
      T('+ 직접 해 보기: 가리기(켬 · 끔, 처음 켬)', '+ Control: masking (on · off, starting on)'),
      T(`+ 말풍선: 첫 고객의 질문(넓은 배치에만), 띠 → ${RECORD_NAME.ko}: 기록`, "+ A bubble: the first customer's question (wide layout only), and strip → chat record: record"),
      T(`+ 표: ${RECORD_NAME.ko}(받은 때 · 전화번호 · 카드 번호 · 지우는 날)`, '+ Table: chat record (received · phone number · card number · deleted on)'),
      T('~ 띠 · 표시 · 표의 번호 · 지표 칩: 고른 값을 따라요', "~ Strip, tag, the table's numbers and metric chips: follow the chosen value"),
    ],
    control: { type: 'toggle', id: 'masking', label: MASK_LABEL, initial: true },
    view: maskView,
    ...(() => {
      const v = maskView(true)
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('무엇을 넣으면 안 되나', 'What not to put in'),
    body: [
      T(
        `정리해 볼게요. 고객이 적은 카드 번호는 쇼핑몰의 챗봇을 거쳐 ${PROVIDER.ko}까지 갔고, 답은 같은 길로 돌아왔어요. 답을 쓴 이 모델의 숫자는 바뀌지 않았어요. 대화 기록에는 ${RETENTION_DAYS}일 동안 남아서 운영자와 상담원이 읽을 수 있었어요. ${PROVIDER.ko}에 얼마나 남고 누가 읽는지는 서비스마다 달라요.`,
        `To sum up, the card number the customer typed went through the shop's chatbot to the model provider, and the answer came back the same way. The numbers inside the model that wrote the answer stayed unchanged. In the chat record it stayed for ${RETENTION_DAYS} days, where the owner and our support team could read it. How long it stays with the model provider, and who reads it there, varies by service.`,
      ),
      T(
        '그래서 답에 필요 없는 개인 정보와 비밀은 넣지 않아요. 운영자는 챗봇이 보내기 전에 번호를 가리게 했어요. 답은 그대로였고, 번호는 모델에게도 대화 기록에도 가지 않았어요.',
        "So personal information and secrets the answer doesn't need stay out. The owner had the chatbot mask the phone and card numbers before sending, so the answer stayed the same while those numbers never reached the model or the record.",
      ),
      T(
        '가린 값은 모델도 쓸 수 없는 데다, 가리기는 형식이 다른 번호를 놓치기도 해요. 필요 없는 번호는 처음부터 넣지 않는 편이 안전해요.',
        "The model can't use a masked value either, and masking can miss numbers written in other shapes. Leaving out numbers the answer doesn't need is the safer choice.",
      ),
    ],
    callout: {
      kind: 'next',
      text: T(
        `다음 레슨 "${NEXT.title.ko}"에서는 모델에게 어떤 일까지 맡겨도 되는지 봐요.`,
        `The next lesson, "${NEXT.title.en}," looks at where to draw the line on what the model is trusted to do.`,
      ),
    },
    forBuilders: T(
      `이 레슨에서는 모델이 무엇을 보는지를 다뤘어요. 문서나 웹 페이지에 숨긴 지시로 모델이 도구를 써서 데이터를 내보내게 만드는 공격은 "${INJECTION.title.ko}"에서, 모델이 접근할 수 있는 도구와 데이터의 범위는 "${GUARDRAILS.title.ko}"에서 다뤄요. 로그 보관과 모니터링은 운영 모듈에서 다뤄요.`,
      `This lesson is about what the model sees. Instructions hidden in documents or web pages that get the model to send data out through tools are in "${INJECTION.title.en}," and the tools and data a model can reach are in "${GUARDRAILS.title.en}." Log retention and observability are in the Operations module.`,
    ),
    changes: [
      T(`- 직접 해 보기 · 휴대폰 · 말풍선 · 표 "${RECORD_NAME.ko}", 띠 → ${RECORD_NAME.ko} 선과 표시`, '- The control, phone, bubble and the table "Chat record", and the strip → chat record line and tag'),
      T(`~ 띠: 일곱 번째 단계와 같음(모두 ${ON.total}토큰)`, `~ The strip: as in step 7 (${ON.total} tokens in all)`),
      T('+ 표: 무엇을 넣으면 안 되나(남는 곳 · 넣지 않을 것 · 가리기 · 대가)', '+ Table: what not to put in (stays in · leave out · masking · trade-off)'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips({}),
    scene: {
      entities: { window: windowStrip({ c: CASES.aOn, answered: true, mark: false }), model, record, panel: recap },
      links: { read: readLine },
      flows: [],
    },
  },
]

export const whatNotToShare: Lesson = {
  id: 'what-not-to-share',
  title: T('무엇을 넣으면 안 되나', 'What not to put in'),
  summary: T(
    '고객이 카드 번호까지 적은 질문이 어디를 거쳐 어디에 얼마나 남는지 따라가 보고, 챗봇에 넣지 않을 정보와 챗봇이 보내기 전에 번호를 가리는 방법, 그 대가를 배워요.',
    "Follow a customer's question, card number and all, to see where it goes and how long it stays. Then see what to leave out, how the chatbot can mask numbers before sending, and what you give up by masking.",
  ),
  minutes: 10,
  level: 'beginner',
  track: 'everyone',
  metrics: [
    { id: 'masked', label: T('가린 항목', 'Masked items'), icon: 'hide' },
    { id: 'retention', label: T('보관 기간', 'Kept for'), icon: 'calendar' },
  ],
  legend: ['prompt', 'token', 'chunk'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    chunk: T('기록되는 글', 'Text being recorded'),
  },
  goals: [
    { text: T(`고객이 쓴 글은 챗봇을 거쳐 ${PROVIDER.ko}까지 가고, 답은 같은 길로 돌아온다는 것을 알아요`, 'Know that what a customer types goes through the chatbot to the model provider, and the answer comes back the same way'), step: 2 },
    {
      text: T(
        '답을 쓴 모델의 숫자는 바뀌지 않지만, 대화 기록은 정한 기간 남고 사람이 읽거나 다른 곳으로 옮겨지기도 한다는 것을 말할 수 있어요',
        'Explain that the numbers in the model that answered stay unchanged, while the chat record stays for a set time and can be read by people or copied elsewhere',
      ),
      step: 4,
    },
    { text: T('답에 필요 없는 개인 정보와 비밀은 넣지 않는다는 것을 알아요', "Know to leave out personal information and secrets the answer doesn't need"), step: 5 },
    { text: T('챗봇이 모델에게 보내고 기록하기 전에 번호를 다른 글자로 바꿔 가릴 수 있다는 것을 알아요', 'Know that the chatbot can mask numbers with placeholder text before sending and recording'), step: 6 },
    { text: T('가린 값은 모델도 쓸 수 없고 가리기가 놓치는 번호도 있어서, 처음부터 넣지 않는 편이 안전하다는 것을 알아요', "Know that the model can't use a masked value and that masking can miss things, so leaving it out is the safer choice"), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_17 = { OFF, ON, B_TOTAL, ANSWER_B_OFF, MASK_PAUSE }
