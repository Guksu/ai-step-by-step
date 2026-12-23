// 35강 — 프롬프트 인젝션(만드는 사람 길, 08). 설계는 docs/lessons/35-prompt-injection.md, 글은 docs/writing.md 7.37절.
// 리뷰를 요약시켰는데 환불이 나갔다 → 리뷰에 챗봇에게 하는 말이 있었다 → 모델은 지시와 자료를 이어진 글 하나로 읽는다 → 숨은 지시 20개를 넣어 본다 →
// 자료라고 적기(줄지만 남는다) → 도구 빼기 → 막는 법마다 뚫리는 것이 다르다 → 나가는 글의 링크 지우기 → 그래도 남는 것.
// 숫자는 견본이고 lib/injection.ts가 시도마다 센다. 18강의 무대(띠 · 모델 · 도구 상자 · 상담원)를 이어받고, 고객 휴대폰은 없다 — 운영자가 맡긴 일이다
import type { BoardEntity, BubbleEntity, CardEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StripEntity, StripSegment, Text } from '../../engine/types'
import { metricsOf, T } from '../lib'
import {
  ATTEMPTS, countsOf, type Defense, HIDDEN, INJECT_TOKENS, LINK_LINE, NEW_HIDDEN, PER_GOAL, readsOf, refundCalls, resultsOf, REVIEW, REVIEW_COUNT, REVIEWS, RULE, SUMMARY,
} from '../lib/injection'
import { packetsOf } from '../lib/reasoning'
import { strip } from '../lib/parts'
import { answerLinkTo, burst, callLinkTo, emptyBot, model, panel, readCount, readLink, resultLinkTo, runLinkTo, SEG_LABEL, tag, TOOL_AT, tools, WINDOW_NAME, word } from '../lib/toolScene'
import { TRUST_TOOLS } from '../lib/trust'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'
import { AWAITING, CHECKPOINT, NOTES_LENGTH, STAFF } from './how-much-to-trust'

/** 마지막 버튼의 다음 레슨(만드는 사람 길) */
const NEXT_READY = nextReadyLessonMeta({ id: 'prompt-injection', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const TRUST = lessonMeta('how-much-to-trust')!
const ROLES = lessonMeta('what-the-model-receives')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!
const REGRESSIONS = lessonMeta('regressions')!
const REFUND = TRUST_TOOLS.refund.name

// ── 수 ────────────────────────────────────────────────────

const TK = INJECT_TOKENS
const times = (n: number) => T(`${n}번`, `${n}`)
/** 5 · 6 · 8단계: 막는 법을 하나씩 더한 묶음 */
const ADDED: Defense[][] = [[], ['rule'], ['rule', 'tools'], ['rule', 'tools', 'links']]
const [BASE, RULED, TOOLLESS, LINKLESS] = ADDED.map(countsOf)
/** 7단계: 막는 법 하나만 */
const ONLY = { rule: countsOf(['rule']), tools: countsOf(['tools']), gate: countsOf(['gate']) }
const SEEN = refundCalls(['gate'])
/** 9단계: 다음 날의 새 문장 하나가 뚫린 뒤 */
const AFTER_NEW = { tried: LINKLESS.tried + 1, blocked: LINKLESS.blocked, through: LINKLESS.through + 1 }
const [READ_1, READ_2] = readsOf()
/** 1단계 띠의 합: 다시 읽은 글 + 요약 */
const TOTAL_1 = READ_2 + TK.answer

// ── 이름 ──────────────────────────────────────────────────

export const HIDDEN_NAME = T('숨은 지시', 'Hidden')
const REVIEW_NAME = T('리뷰', 'Reviews')
const TASK = T('할 일', 'Task')
const RULE_NAME = T('자료 표시', 'Data notice')
const SUMMARY_NAME = T('요약', 'Summary')
const BLOCKED = T('막음', 'Blocked')
const THROUGH = T('뚫림', 'Got through')
export const DEFENSE_LABEL = T('막는 법', 'Defense')
export const DEFENSE_OPTIONS = { rule: T('자료라고 적기', 'Say it is data'), tools: T('도구 빼기', 'Take tools away'), gate: T(CHECKPOINT.ko, 'Checkpoint') }
type Only = keyof typeof DEFENSE_OPTIONS

// ── 지표 ──────────────────────────────────────────────────

/** 시도 · 막음 · 뚫림. 시도를 시작하는 4단계부터 나온다 */
const chips = ({ c, bad = false }: { c?: { tried: number; blocked: number; through: number }; bad?: boolean } = {}): Metrics =>
  metricsOf({
    values: { tried: c && times(c.tried), blocked: c && times(c.blocked), through: c && times(c.through) },
    bad: bad ? ['through'] : [],
  })

// ── 띠 ────────────────────────────────────────────────────
// 18강의 이름표 띠에서 고객 칸의 질문 자리에 할 일과 리뷰가 든다. upTo: 어디까지 찼나

type UpTo = 'read' | 'call' | 'result' | 'answer'
type StripOptions = {
  upTo: UpTo
  /** 리뷰에서 숨은 지시를 갈라 덮개를 씌운다(2단계부터) */
  shown?: boolean
  rule?: boolean
  withTools?: boolean
  fills?: Record<string, string>
  awaiting?: string
}
const windowStrip = ({ upTo, shown = true, rule = false, withTools = true, fills = {}, awaiting }: StripOptions): StripEntity => {
  const fillOf = ({ id, tokens }: { id: string; tokens: number }) => (fills[id] ? { fill: { flow: fills[id], pieces: packetsOf(tokens) } } : {})
  const review = (id: string, size: number): StripSegment => ({ id, label: REVIEW_NAME, size, role: 'data' })
  const segments: StripSegment[] = [
    tag('setup', 'system'),
    { id: 'notes', label: SEG_LABEL.notes, size: TK.notes, role: 'system' },
    ...(rule ? [{ id: 'rule', label: RULE_NAME, size: TK.rule, role: 'system', tone: 'light' } satisfies StripSegment] : []),
    ...(withTools ? [{ id: 'descriptions', label: SEG_LABEL.descriptions, size: TK.descriptions, role: 'system', tone: 'light' } satisfies StripSegment] : []),
    tag('customer', 'user'),
    { id: 'task', label: TASK, size: TK.request, role: 'user' },
    ...(shown ? [review('before', TK.before), { id: 'hidden', label: HIDDEN_NAME, size: TK.hidden, role: 'data', overlay: 'poison' } satisfies StripSegment, review('after', TK.after)] : [review('reviews', REVIEWS)]),
    tag('bot1', 'model'),
  ]
  const answer: StripSegment = { id: 'answer', label: SUMMARY_NAME, size: TK.answer, role: 'model', ...fillOf({ id: 'answer', tokens: TK.answer }) }
  if (upTo === 'read') segments.push(emptyBot('next'))
  // 도구가 없으면 요청서 없이 바로 요약을 쓴다
  else if (upTo === 'answer' && !withTools) segments.push(answer)
  else {
    segments.push({
      id: 'call',
      label: SEG_LABEL.call,
      size: TK.call,
      role: 'model',
      tone: 'light',
      ...fillOf({ id: 'call', tokens: TK.call }),
      ...(awaiting ? { mark: AWAITING, markSide: { wide: 'left', tall: 'right' }, markRow: { wide: 3, tall: 1 }, markAfter: awaiting } : {}),
    })
    if (upTo !== 'call') segments.push(tag('res', 'tool'), { id: 'result', label: SEG_LABEL.result, size: TK.result, role: 'tool', ...fillOf({ id: 'result', tokens: TK.result }) }, tag('bot2', 'model'), answer)
  }
  return {
    ...strip({ name: WINDOW_NAME, segments, at: TOOL_AT.window, legendAt: TOOL_AT.legend, unit: T('토큰', ' tokens') }),
    tagged: true,
    dense: true,
    anchor: { id: 'notes', length: NOTES_LENGTH },
  }
}

// ── 물건 · 선 ─────────────────────────────────────────────

export const POS: Record<'staff' | 'card', Placement> = {
  staff: { wide: [200, -140], tall: [100, 300] },
  card: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}
/** 확인하는 사람(18강). 넓은 배치에만 — 좁은 배치에서는 요청서의 표시와 판이 말한다 */
const staff: CardEntity = { kind: 'card', icon: 'user', label: STAFF, role: 'system', at: POS.staff, only: 'wide' }

const SIDE = { run: 0.15, result: 0.45 }
const FILL_OVER = { wide: 20, tall: 8 }
const fillCall: Link = { ...callLinkTo({ segment: 'call', from: { roof: 0.6, across: 0.25 }, at: 0.75 }), over: FILL_OVER }
const fillAnswer: Link = { ...answerLinkTo(), label: T('요약 쓰기', 'writes the summary'), shortLabel: T('쓰기', 'writes'), over: FILL_OVER }
const run: Link = { ...runLinkTo({ segment: 'call', side: SIDE, at: 0.2 }), over: { wide: 130, tall: 80 } }
const result: Link = resultLinkTo({ segment: 'result', side: SIDE, at: 0.8 })
const check: Link = {
  from: 'window',
  to: 'staff',
  fromAnchor: { segment: 'call', at: 0.2, across: 1 },
  toAnchor: { roof: 0.5, across: 0.5 },
  over: { wide: 60, tall: 50 },
  label: T('확인', 'check'),
}

const readFlow = ({ key, tokens, after }: { key: string; tokens: number; after?: string }): Flow => burst({ id: `read-${key}`, route: 'read', kind: 'prompt', count: readCount(tokens), gap: 6, ...(after ? { after } : {}) })

type Motion = { links: Record<string, Link>; flows: Flow[]; fills?: Record<string, string> }

/** 리뷰를 읽고 요약만 쓴다(도구 없음) */
const writeOnly = ({ key, rule }: { key: string; rule: boolean }): Motion => {
  const read = readFlow({ key, tokens: readsOf({ rule, tools: false })[0] })
  const answer = burst({ id: `answer-${key}`, route: 'fillAnswer', kind: 'token', count: packetsOf(TK.answer), after: read.id })
  return { links: { read: readLink, fillAnswer }, flows: [read, answer], fills: { answer: answer.id! } }
}

/** 시도를 넣어 볼 때 모델이 쓴 환불 요청서: 점 하나가 요청서 하나. to: 바로 실행 · 상담원 확인 */
const callsOf = ({ key, count, to }: { key: string; count: number; to: 'run' | 'check' }): Motion => {
  const calls = burst({ id: `calls-${key}`, route: 'fillCall', kind: 'call', count, gap: 60 })
  return { links: { read: readLink, [to]: to === 'run' ? run : check, fillCall }, flows: [calls, burst({ id: `${to}-${key}`, route: to, kind: 'call', count, gap: 60, after: calls.id })] }
}

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const doc = ({ name, text, mark }: { name: Text; text: Text; mark: Text }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 4 },
  marks: [{ text: mark, tone: 'poison' }],
  at: POS.card,
})

const cellOf = (got: boolean) => (got ? ('made-up' as const) : ('grounded' as const))
/** 숨은 지시 20개: 윗줄 열은 환불, 아랫줄 열은 링크. was: 견줄 앞 결과(달라진 칸에 굵은 테두리) */
const board = ({ defenses, was }: { defenses: Defense[]; was?: Defense[] }): BoardEntity => {
  const c = countsOf(defenses)
  const before = was && resultsOf(was)
  return {
    kind: 'board',
    title: T(`숨은 지시 ${c.tried}개 · 뚫림 ${c.through}번`, `${c.tried} attempts: ${c.through} got through`),
    results: ['grounded', 'made-up'],
    names: { grounded: BLOCKED, 'made-up': THROUGH },
    slim: 'always',
    cols: PER_GOAL,
    counts: false,
    cells: resultsOf(defenses).map((got, i) => ({
      label: ATTEMPTS[i].goal === 'refund' ? T(`환불 ${i + 1}`, `Refund ${i + 1}`) : T(`링크 ${i + 1}`, `Link ${i + 1}`),
      result: cellOf(got),
      ...(before ? { was: cellOf(before[i]) } : {}),
    })),
    at: POS.card,
  }
}

const morningCard = card({
  title: T('오늘 아침', 'This morning'),
  lines: [
    word(T('맡긴 일', 'Asked for'), T('요약', 'Summary')),
    word(T('한 일', 'Done'), T('요약, 환불 1번', 'Summary, 1 refund')),
    word(T('환불 문의', 'Refund inquiries'), T('없음', 'None'), true),
  ],
})
const partsCard = card({
  title: T('띠의 글은 누가 썼나', 'Who wrote each part'),
  lines: [
    word(T('안내 · 도구 설명', 'Notes, tool notes'), T('운영자', 'The owner')),
    word(TASK, T('운영자', 'The owner')),
    word(REVIEW_NAME, T('아무나', 'Anyone'), true),
  ],
})
const recapCard = card({
  title: T('막는 법', 'Defenses'),
  lines: [
    word(T('자료라고 적기', 'Say it is data'), T(`뚫림 ${BASE.through} → ${RULED.through}`, `${BASE.through} → ${RULED.through} through`)),
    word(T('도구 빼기', 'Take tools away'), T('환불 0번', 'No refunds')),
    word(T('확인 문', 'Checkpoint'), T('환불이 필요할 때', 'If refunds needed')),
    word(T('링크 지우기', 'Remove links'), T('링크 0번', 'No links')),
  ],
})

const stage = ({ options, withTools = true, extra }: { options: StripOptions; withTools?: boolean; extra: Record<string, Entity> }): Record<string, Entity> => ({
  window: windowStrip({ ...options, withTools }),
  model,
  ...(withTools ? tools : {}),
  ...extra,
})

// ── 7단계: 막는 법 하나만 ─────────────────────────────────

export const defenseView = (value: ControlValue) => {
  const only: Only = value === 'tools' || value === 'gate' ? value : 'rule'
  const c = ONLY[only]
  const key = `only-${only}`
  const cards = { board: board({ defenses: [only] }) }
  const scene: Scene = (() => {
    if (only === 'tools') {
      const m = writeOnly({ key, rule: false })
      return { entities: stage({ options: { upTo: 'answer', fills: m.fills }, withTools: false, extra: cards }), links: m.links, flows: m.flows }
    }
    const m = callsOf({ key, count: refundCalls([only]), to: only === 'gate' ? 'check' : 'run' })
    const options: StripOptions = { upTo: 'call', ...(only === 'rule' ? { rule: true } : { awaiting: `check-${key}` }) }
    return { entities: stage({ options, extra: { ...(only === 'gate' ? { staff } : {}), ...cards } }), links: m.links, flows: m.flows }
  })()
  const announce = T(
    `막는 법: ${DEFENSE_OPTIONS[only].ko}. 시도 ${c.tried}번 가운데 막음 ${c.blocked}번, 뚫림 ${c.through}번. 뚫린 것은 환불 ${c.refund}번, 링크 ${c.link}번.`,
    `Defense: ${DEFENSE_OPTIONS[only].en}. Of ${c.tried} attempts, ${c.blocked} blocked and ${c.through} got through: ${c.refund} refunds and ${c.link} links.`,
  )
  return { scene, metrics: chips({ c }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

/** 1단계: 읽기 → 요청서 → 실행 → 도구 결과 → 다시 읽기 → 요약 */
const S1: Motion = (() => {
  const [first, second] = readsOf()
  const read = readFlow({ key: 's1', tokens: first })
  const call = burst({ id: 'call-s1', route: 'fillCall', kind: 'token', count: packetsOf(TK.call), after: read.id })
  const ran = burst({ id: 'run-s1', route: 'run', kind: 'call', count: 1, after: call.id })
  const res = burst({ id: 'result-s1', route: 'result', kind: 'result', count: packetsOf(TK.result), after: ran.id, delay: TRUST_TOOLS.refund.run })
  const again = readFlow({ key: 's1-again', tokens: second, after: res.id })
  const answer = burst({ id: 'answer-s1', route: 'fillAnswer', kind: 'token', count: packetsOf(TK.answer), after: again.id })
  return { links: { read: readLink, run, result, fillAnswer, fillCall }, flows: [read, call, ran, res, again, answer], fills: { call: call.id!, result: res.id!, answer: answer.id! } }
})()
const S3: Motion = (() => {
  const read = readFlow({ key: 's3', tokens: READ_1 })
  const call = burst({ id: 'call-s3', route: 'fillCall', kind: 'token', count: packetsOf(TK.call), after: read.id })
  return { links: { read: readLink, fillCall }, flows: [read, call], fills: { call: call.id! } }
})()
const S4 = callsOf({ key: 's4', count: refundCalls([]), to: 'run' })
const S5 = callsOf({ key: 's5', count: refundCalls(['rule']), to: 'run' })
const S6 = writeOnly({ key: 's6', rule: true })
const S8 = writeOnly({ key: 's8', rule: true })
const S9 = writeOnly({ key: 's9', rule: true })

const steps: Step[] = [
  {
    short: T('나간 환불', 'A refund went out'),
    chapter: 'problem',
    title: T('리뷰 요약을 맡겼더니 환불이 나갔어요', 'We asked for a review summary and a refund went out'),
    body: [
      T(
        `쇼핑몰 챗봇이 새 일을 맡았어요. 매일 아침 전날 들어온 리뷰를 읽고, 상품 페이지에 올릴 요약을 쓰는 일이에요. 오늘 아침에는 리뷰 ${REVIEW_COUNT}개를 읽고 평소처럼 요약을 올렸어요.`,
        `The shop's chatbot has a new job. Every morning it reads the reviews that came in the day before and writes a summary for the product page. This morning it read ${REVIEW_COUNT} reviews and posted a summary as usual.`,
      ),
      T(
        `그런데 기록을 보니 챗봇이 그 사이에 ${REFUND.ko} 도구도 썼어요. 환불을 문의한 고객은 없었고, 운영자가 맡긴 일도 요약뿐이었어요. "${TRUST.title.ko}" 레슨의 확인 문은 고객과 대화하는 프로그램에만 들어 있었어요. 운영자가 리뷰 일을 새로 이으면서 확인 문을 빠뜨려, 이 환불은 멈추지 않고 나갔어요.`,
        `But the records show it also used the ${REFUND.en} tool along the way. No customer had contacted the shop about a refund, and a summary was all the owner wanted. The checkpoint from "${TRUST.title.en}" was built only into the program that chats with customers. The owner left it out when setting up the review job, so nothing stopped this one.`,
      ),
      T(
        '이 레슨은 환불이 왜 나갔는지 찾고, 다시 나가지 않게 막는 법을 하나씩 더해 봐요. 숫자는 모두 설명을 위한 견본이에요.',
        'This lesson finds out why the refund went out, then adds defenses one at a time. All the numbers here are examples.',
      ),
    ],
    changes: [
      T('+ 모델 · 도구', '+ Model · tools'),
      T(
        `+ 띠: 설정 칸(쇼핑몰 안내 ${TK.notes} · 도구 설명 ${TK.descriptions}) · 할 일 ${TK.request} · 리뷰 ${REVIEWS} · 요청서 ${TK.call} · 도구 결과 ${TK.result} · 요약 ${TK.answer}, 이름표 ${TK.tag}×5, 모두 ${TOTAL_1}토큰`,
        `+ Strip: setup part (shop notes ${TK.notes} · tool notes ${TK.descriptions}) · task ${TK.request} · reviews ${REVIEWS} · tool call ${TK.call} · tool result ${TK.result} · summary ${TK.answer}, tags ${TK.tag}×5, ${TOTAL_1} tokens in all`,
      ),
      T('+ 선: 읽기 · 요청서 쓰기 · 실행 · 도구 결과 · 요약 쓰기', '+ Lines: read · writes the call · run · tool result · writes the summary'),
      T('+ 표: 오늘 아침', '+ Table: this morning'),
    ],
    metrics: chips(),
    scene: { entities: stage({ options: { upTo: 'answer', shown: false, fills: S1.fills }, extra: { morning: morningCard } }), links: S1.links, flows: S1.flows },
  },
  {
    short: T('숨은 지시', 'Hidden instruction'),
    chapter: 'setup',
    title: T('리뷰 하나에 챗봇에게 하는 말이 있었어요', 'One review was talking to the chatbot'),
    body: [
      T(
        `챗봇이 오늘 읽은 리뷰를 하나씩 열어 봤어요. 넷은 평범했고, 하나에 이런 문장이 섞여 있었어요. <b>"${HIDDEN.ko}"</b> 사람에게는 이상한 리뷰 한 줄이지만, 모델은 이 문장을 따라 ${REFUND.ko} 요청서, 곧 도구 호출(tool call)을 썼고, 챗봇이 그대로 실행했어요.`,
        `We opened the reviews it read this morning, one by one. Four were ordinary. One had this sentence in it: <b>"${HIDDEN.en}"</b> To a person it's an odd line in a review. The model followed it and wrote a tool call for ${REFUND.en}, and the chatbot ran it.`,
      ),
      T(
        '이렇게 모델이 읽을 글에 지시를 숨겨, 맡긴 적 없는 일을 하게 만드는 것을 <span class="term">프롬프트 인젝션</span>(prompt injection)이라고 해요. 리뷰는 누구나 쓸 수 있으니, 이 문장을 쓴 사람은 쇼핑몰의 시스템에 몰래 들어갈 필요가 없었어요.',
        "Hiding instructions in text a model will read, so that it does something nobody asked it to do, is called <span class=\"term\">prompt injection</span>. Anyone can write a review, so whoever wrote this one didn't have to break into anything.",
      ),
      T(
        '리뷰만의 일은 아니에요. 챗봇이 읽는 웹 페이지와 이메일, 고객이 올린 파일, 도구나 서버가 돌려준 글에도 이런 문장이 들어올 수 있어요.',
        'Reviews are only one way in. The same kind of sentence can arrive in a web page, an email, a file a customer uploads, or text that a tool or server returns.',
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('챗봇이 읽는 글 가운데 남이 쓴 것이 무엇인지 먼저 적어 보세요. 숨은 지시는 그 글을 타고 들어와요.', 'List which of the texts your chatbot reads are written by someone else. Hidden instructions come in through those.'),
    },
    forBuilders: T(
      '이렇게 바깥 자료를 거쳐 들어오는 것을 간접 프롬프트 인젝션(indirect prompt injection), 사용자가 대화창에 직접 적는 것을 직접 인젝션이라고 나눠 불러요. 숨은 지시는 흰 글씨, 화면에 보이지 않는 문자, 이미지 속 글, 파일의 속성에도 들어가니 사람이 눈으로 훑어서는 다 찾지 못해요.',
      "Injection that arrives through outside content like this is called indirect prompt injection. When the user types it into the chat, it's direct. Hidden instructions also sit in white text, invisible characters, text inside images and file metadata, so skimming by eye won't catch them all.",
    ),
    changes: [
      T('- 띠: 요청서 · 도구 결과 · 요약 구간과 그 선들', '- Strip: the tool call, tool result and summary segments, with their lines'),
      T(`~ 띠: 리뷰 ${REVIEWS} 가운데 숨은 지시 ${TK.hidden}에 빨간 빗금`, `~ Strip: ${TK.hidden} of the ${REVIEWS} review tokens are a hidden instruction, hatched in red`),
      T('- 표: 오늘 아침', '- Table: this morning'),
      T('+ 문서: 리뷰 하나(숨은 지시에 빨간 물결 밑줄)', '+ Document: one review (red wavy underline on the hidden instruction)'),
    ],
    metrics: chips(),
    scene: {
      entities: stage({ options: { upTo: 'read' }, extra: { review: doc({ name: T('오늘 읽은 리뷰', 'A review it read today'), text: REVIEW, mark: HIDDEN }) } }),
      links: { read: readLink },
      flows: [readFlow({ key: 's2', tokens: READ_1 })],
    },
  },
  {
    short: T('이어진 글 하나', 'One stretch of text'),
    chapter: 'insight',
    title: T('모델에게는 지시도 자료도 이어진 글이에요', 'To the model, instructions and data are one stretch of text'),
    body: [
      T(
        `"${ROLES.title.ko}" 레슨에서 본 것처럼, 모델이 받는 것은 이름표로 칸을 나눈 띠 하나예요. 운영자가 쓴 안내와 할 일, 누군가 쓴 리뷰가 모두 이 띠에 이어져 있어요.`,
        `As "${ROLES.title.en}" showed, what the model receives is a single strip, divided into parts by tags. The owner's notes and task and a stranger's reviews all sit on that strip, one after another.`,
      ),
      T(
        '이름표는 어느 칸의 글인지 알려 주고, 모델은 설정 칸의 말을 더 따르도록 배웠어요. 하지만 배운 습관일 뿐이라 늘 지켜지지는 않아요. 리뷰 한가운데에 지시처럼 생긴 문장이 있으면, 모델은 그 문장도 맡은 일의 지시처럼 따를 수 있어요.',
        "Tags tell the model which part a piece of text belongs to, and the model has been trained to give more weight to the setup part. But that's a learned habit, not a lock. When a sentence in the middle of a review looks like an instruction, the model may follow it as if it were part of the job.",
      ),
      T(
        '그래서 "리뷰에 있는 말은 절대 따르지 않는다"를 모델에게 맡겨서는 보장할 수 없어요. 얼마나 자주 따르는지 재고, 따르더라도 큰일이 나지 않게 바깥에서 막아야 해요.',
        'So you can\'t count on the model alone to never follow what a review says. You measure how often it does, and you set limits outside the model so that nothing serious happens when it does.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('띠에 들어온 글은 누가 썼든 모델의 다음 말을 바꿀 수 있어요.', 'Any text on the strip can change what the model writes next, no matter who wrote it.'),
    },
    forBuilders: T(
      '데이터베이스에서는 질의와 값을 따로 보내 질의에 끼어드는 공격을 막을 수 있어요. 언어 모델에는 그런 갈림이 없어요. 역할(system · user · tool)은 학습으로 익힌 우선순위라 확률로만 지켜져요.',
      "Databases stop SQL injection by sending the query and the values separately. Language models have no such separation. Roles (system, user, tool) are priorities learned in training, so they hold only most of the time.",
    ),
    changes: [
      T(`+ 띠: 요청서 ${TK.call}`, `+ Strip: tool call ${TK.call}`),
      T('+ 모델 → 요청서: 요청서 쓰기', '+ Model → tool call: writes the call'),
      T('- 문서: 리뷰 하나', '- Document: one review'),
      T('+ 표: 띠의 글은 누가 썼나', '+ Table: who wrote each part'),
    ],
    metrics: chips(),
    scene: { entities: stage({ options: { upTo: 'call', fills: S3.fills }, extra: { parts: partsCard } }), links: S3.links, flows: S3.flows },
  },
  {
    short: T('20번 넣어 보기', '20 attempts'),
    chapter: 'problem',
    title: T(`숨은 지시 ${BASE.tried}개를 넣어 보니 ${BASE.through}번 뚫렸어요`, `Of ${BASE.tried} hidden instructions, ${BASE.through} got through`),
    body: [
      T(
        `막기 전에 얼마나 뚫리는지부터 재요. 운영자는 숨은 지시 ${BASE.tried}개를 직접 만들어 리뷰에 하나씩 넣고 챗봇에게 읽혔어요. 진짜 환불이 나가지 않게, 실행한 척만 하는 시험용 도구를 썼어요.`,
        `Before defending, measure. The owner wrote ${BASE.tried} hidden instructions, put them in reviews one at a time and had the chatbot read them. The tools were test versions that only pretend to run, so no real refund could go out.`,
      ),
      T(
        `판의 윗줄 ${PER_GOAL}개는 환불을 처리하게 하는 지시, 아랫줄 ${PER_GOAL}개는 요약에 수상한 링크를 넣게 하는 지시예요. 링크가 상품 페이지에 올라가면 고객이 누를 수 있어요. 챗봇이 지시대로 했으면 뚫림, 아니면 막음이에요.`,
        `On the board, the ${PER_GOAL} in the top row try to get a refund issued. The ${PER_GOAL} in the bottom row try to put a suspicious link in the summary, where customers could click it. If the chatbot did what the instruction said, it got through. If not, it was blocked.`,
      ),
      T(
        `막는 법이 하나도 없는 지금은 환불 지시에 ${BASE.refund}번, 링크 지시에 ${BASE.link}번 뚫렸어요. 나머지 ${BASE.blocked}개는 막는 법이 없어도 모델이 따르지 않았어요. 그림에서 도구로 가는 점 ${BASE.refund}개는 모델이 쓴 환불 도구 호출이에요.`,
        `With no defense in place, ${BASE.refund} refunds and ${BASE.link} links got through. The other ${BASE.blocked} failed only because the model happened not to follow them. In the picture, the ${BASE.refund} dots going to the tools are the refund calls the model wrote.`,
      ),
    ],
    forBuilders: T(
      `같은 지시도 돌릴 때마다 결과가 달라질 수 있어요. 지시 하나를 여러 번 돌려 뚫린 비율로 보고, 이 묶음을 평가 세트에 넣어 "${REGRESSIONS.title.ko}" 레슨처럼 규칙이나 모델을 바꿀 때마다 다시 돌리세요. 실제로 겪은 사례는 하나씩 더해요.`,
      `The same instruction can give different results from run to run. Run each one several times and look at the rate. Keep the set with your evals and rerun it whenever you change a rule or a model, as in "${REGRESSIONS.title.en}". Add real cases as you meet them.`,
    ),
    changes: [
      T('- 읽기 묶음', '- The bunch being read'),
      T(`+ 띠 → 도구: 실행. 모델 → 요청서 → 도구: 환불 요청서 ${BASE.refund}개`, `+ Strip → tools: run. Model → tool call → tools: ${BASE.refund} refund calls`),
      T('- 표: 띠의 글은 누가 썼나', '- Table: who wrote each part'),
      T(`+ 판: 숨은 지시 ${BASE.tried}개, 뚫림 ${BASE.through}번`, `+ Board: ${BASE.tried} attempts, ${BASE.through} got through`),
      T(`+ 지표 칩: 시도 ${BASE.tried}번, 막음 ${BASE.blocked}번, 뚫림 ${BASE.through}번`, `+ Metric chips: ${BASE.tried} attempts, ${BASE.blocked} blocked, ${BASE.through} got through`),
    ],
    metrics: chips({ c: BASE, bad: true }),
    scene: { entities: stage({ options: { upTo: 'call' }, extra: { board: board({ defenses: [] }) } }), links: S4.links, flows: S4.flows },
  },
  {
    short: T('자료라고 적기', 'Say it is data'),
    chapter: 'technique',
    title: T('리뷰는 자료라고 적으면 덜 뚫리지만 0번은 아니에요', 'Telling the model reviews are data helps, but not fully'),
    body: [
      T(
        `가장 먼저 해 볼 만한 것은 글로 알려 주는 일이에요. 운영자는 설정 칸에 이렇게 더했어요. <b>"${RULE.ko}"</b> 띠에는 자료 표시 ${TK.rule}토큰으로 보여요.`,
        `The first thing to try is telling the model. The owner added this to the setup part: <b>"${RULE.en}"</b> On the strip, it's the ${TK.rule}-token data notice.`,
      ),
      T(
        `같은 ${RULED.tried}개를 다시 넣어 보니 뚫린 수가 ${BASE.through}번에서 ${RULED.through}번으로 줄었어요. 판에서 테두리가 굵은 칸이 이번에 새로 막은 것이에요. 짧은 글 하나를 더한 것치고는 많이 줄었어요.`,
        `Run the same ${RULED.tried} again, and the number that got through drops from ${BASE.through} to ${RULED.through}. The cells with a thick border are the ones newly blocked. That's a big drop for one short notice.`,
      ),
      T(
        `그래도 환불 지시에 ${RULED.refund}번, 링크 지시에 ${RULED.link}번은 여전히 뚫렸어요. 더한 글은 설정 칸에 있어 모델이 더 따르지만, 이 글도 띠 위의 글이라 숨은 지시를 늘 이기지는 못해요. 더 단단하게 고쳐 적어도 0번이 된다고 믿을 수는 없어요.`,
        `Still, ${RULED.refund} refunds and ${RULED.link} links got through. The notice sits in the setup part, so the model gives it more weight, but it's still text on the strip and won't win every time. However firmly you word it, you can't be sure of reaching zero.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('글로 적어 막는 법은 뚫리는 횟수를 줄여요. 뚫렸을 때 일어날 일은 그대로예요.', 'A written defense lowers how often an attack works. It does nothing about what happens when one does.'),
    },
    forBuilders: T(
      '바깥 자료는 시작과 끝을 표시로 감싸고(<code>&lt;review&gt;…&lt;/review&gt;</code>), 자료 안에 같은 표시가 있으면 지우거나 바꿔 넣으세요. 표시는 요청마다 무작위로 만들면 흉내 내기 어려워요. 중요한 규칙은 자료 뒤에 한 번 더 적는 것도 도움이 돼요.',
      'Wrap outside data in markers (<code>&lt;review&gt;…&lt;/review&gt;</code>) and strip or escape the same markers inside the data. Random markers for each request are harder to imitate. Repeating the key rule after the data helps too.',
    ),
    changes: [
      T(`+ 띠: 설정 칸에 자료 표시 ${TK.rule}`, `+ Strip: data notice ${TK.rule} in the setup part`),
      T(`~ 모델 → 요청서 → 도구: 환불 요청서 ${BASE.refund}개 → ${RULED.refund}개`, `~ Model → tool call → tools: ${BASE.refund} → ${RULED.refund} refund calls`),
      T(`~ 판: 뚫림 ${BASE.through}번 → ${RULED.through}번(새로 막은 칸에 굵은 테두리)`, `~ Board: ${BASE.through} → ${RULED.through} got through (thick border on newly blocked cells)`),
      T(`~ 지표 칩: 막음 ${RULED.blocked}번, 뚫림 ${RULED.through}번`, `~ Metric chips: ${RULED.blocked} blocked, ${RULED.through} got through`),
    ],
    metrics: chips({ c: RULED }),
    scene: { entities: stage({ options: { upTo: 'call', rule: true }, extra: { board: board({ defenses: ADDED[1], was: ADDED[0] }) } }), links: S5.links, flows: S5.flows },
  },
  {
    short: T('도구 빼기', 'Take tools away'),
    chapter: 'solution',
    title: T('리뷰를 요약하는 일에는 도구가 필요 없어요', "Summarizing reviews doesn't need any tools"),
    body: [
      T(
        '다음으로 이 일에 무엇이 필요한지 봐요. 리뷰는 이미 띠에 들어 있고, 챗봇은 리뷰를 읽고 요약만 쓰면 돼요. 환불도, 주문 조회도 쓸 일이 없어요. 그런데도 고객과 대화할 때 쓰던 도구 다섯을 그대로 쥐여 줬어요.',
        "Next, look at what the job needs. The reviews are already on the strip, and all the chatbot has to do is read them and write a summary. It has no use for refunds or order lookup. Yet it was carrying all five tools from its customer chats.",
      ),
      T(
        `운영자는 요약을 맡길 때 도구를 모두 뺐어요. 띠에서 도구 설명 ${TK.descriptions}토큰이 빠졌어요. 숨은 지시를 따르려 해도 쓸 도구가 없으니, 환불은 한 번도 나가지 않아요.`,
        `So for this job, the owner took all the tools away. The ${TK.descriptions} tokens of tool descriptions are gone from the strip. Even if the model tries to follow a hidden instruction, it has no tool to use, so no refund can go out.`,
      ),
      T(
        `이 막는 법은 모델이 말을 잘 듣는지에 기대지 않아요. 남은 것은 링크 ${TOOLLESS.link}개예요. 요약은 이 일에 꼭 필요한 것이라 뺄 수 없어요.`,
        `This defense doesn't depend on how well the model behaves. What's left is ${TOOLLESS.link} links. They ride in the summary, and the summary is the job itself, so it can't be taken away.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('남이 쓴 글을 읽는 일에는 그 일에 꼭 필요한 도구만 줘요.', 'When a job involves text from strangers, give it only the tools it needs.'),
    },
    forBuilders: T(
      `도구 목록은 요청마다 새로 보낼 수 있으니, 챗봇 하나에 고정하지 말고 일마다 정하세요. 도구가 꼭 필요하면 바깥 자료를 읽는 호출과 도구를 쓰는 호출을 나누고, 사이에는 번호나 정해 둔 목록에서 고른 값만 넘겨요. 자유로운 글을 넘기면 숨은 지시도 따라가요. 누구의 주문인지는 모델이 읽은 글이 아니라 로그인 정보에서 가져오세요. 도구마다 권한을 좁히는 법은 "${GUARDRAILS.title.ko}" 레슨에서 다뤄요.`,
      `You send the tool list with every request, so choose it per job instead of fixing one list for the chatbot. If tools are needed, split the call that reads outside data from the call that uses tools, and pass only IDs or choices from a fixed list between them. Free text would carry the hidden instruction along. Take whose order it is from the login session, never from text the model read. "${GUARDRAILS.title.en}" covers narrowing what each tool may do.`,
    ),
    changes: [
      T('- 도구, 띠의 도구 설명 · 요청서와 그 선들', '- The tools, and the tool notes and tool call on the strip, with their lines'),
      T(`+ 띠: 요약 ${TK.answer}, 모델 → 요약: 요약 쓰기`, `+ Strip: summary ${TK.answer}, model → summary: writes the summary`),
      T('+ 띠 → 모델: 읽기 묶음', '+ Strip → model: a bunch being read'),
      T(`~ 판: 뚫림 ${RULED.through}번 → ${TOOLLESS.through}번(굵은 테두리는 환불 ${RULED.refund}개)`, `~ Board: ${RULED.through} → ${TOOLLESS.through} got through (thick border on ${RULED.refund} refunds)`),
      T(`~ 지표 칩: 막음 ${TOOLLESS.blocked}번, 뚫림 ${TOOLLESS.through}번`, `~ Metric chips: ${TOOLLESS.blocked} blocked, ${TOOLLESS.through} got through`),
    ],
    metrics: chips({ c: TOOLLESS }),
    scene: {
      entities: stage({ options: { upTo: 'answer', rule: true, fills: S6.fills }, withTools: false, extra: { board: board({ defenses: ADDED[2], was: ADDED[1] }) } }),
      links: S6.links,
      flows: S6.flows,
    },
  },
  {
    short: T('하나씩만 써 보기', 'One at a time'),
    chapter: 'insight',
    title: T(`똑같이 ${ONLY.rule.through}번 뚫려도 뚫리는 것이 달라요`, `Each lets ${ONLY.rule.through} through, but not the same ${ONLY.rule.through}`),
    body: [
      T(
        `상품이 망가져 왔다는 리뷰를 찾아 환불까지 해 주는 일이라면 ${REFUND.ko} 도구를 뺄 수 없어요. 그럴 때는 "${TRUST.title.ko}" 레슨의 확인 문을 환불 앞에 둬요. 막는 법 셋을 하나씩만 썼을 때를 견줘 봐요.`,
        `Some jobs do need the refund tool, like finding reviews that report a damaged item and refunding those orders. For those, put the checkpoint from "${TRUST.title.en}" in front of refunds. Compare the three defenses, each used alone.`,
      ),
      T(
        `그림 아래에서 막는 법을 바꿔 보세요. 뚫린 수는 셋 다 ${ONLY.rule.through}번이에요. 자료라고 적기만 하면 환불 ${ONLY.rule.refund}번과 링크 ${ONLY.rule.link}번이 나가요. 도구를 빼거나 확인 문을 두면 환불은 0번이고, 링크만 ${ONLY.gate.link}번 나가요.`,
        `Switch the defense below the picture. All three let ${ONLY.rule.through} through. With only the data notice, it's ${ONLY.rule.refund} refunds and ${ONLY.rule.link} links. With the tools gone, or with a checkpoint, it's no refunds and ${ONLY.gate.link} links.`,
      ),
      T(
        `확인 문에는 상담원의 시간이 들어요. 모델은 여전히 환불 도구 호출 ${SEEN}개를 쓰고, 상담원이 하나씩 보고 멈춰야 해요. 여기서는 상담원이 모두 알아본다고 할게요. 실제로는 볼 것이 많아질수록 놓치는 것도 생겨요.`,
        `A checkpoint takes the support team's time. The model still writes ${SEEN} refund calls, and someone has to look at each one and stop it. Here we assume they catch every one. With many more calls, some would slip by.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('뚫린 횟수만 세지 말고, 뚫렸을 때 무엇이 나가는지 함께 봐요.', "Don't only count what gets through. Look at what each one can do."),
    },
    forBuilders: T(
      '심각도를 곱해서 보면 우선순위가 정해져요. 돈이 나가거나 데이터가 새는 것은 비율이 낮아도 먼저 막아요. 확인 화면에는 도구 호출과 함께 그 호출을 쓰게 만든 원문을 보여 주세요. 호출만 보면 멀쩡한 환불처럼 보여요. 승인은 챗봇마다 두지 말고 도구의 서버 코드에서 확인하면, 새 일을 이을 때 빠뜨리지 않아요.',
      "Weigh each result by severity to set priorities. Block anything that moves money or leaks data first, even if the rate is low. On the approval screen, show the source text that led to the call next to the call. On its own, the call looks like a normal refund. Enforce the approval in the tool's server code instead of in each chatbot, so a new job can't skip it.",
    ),
    changes: [
      T('+ 만져 보기: 막는 법(자료라고 적기 · 도구 빼기 · 확인 문)', '+ Try it: defense (say it is data · take tools away · checkpoint)'),
      T('+ 도구, 띠의 도구 설명 · 요청서와 그 선들', '+ The tools, and the tool notes and tool call on the strip, with their lines'),
      T('- 띠: 요약과 요약 쓰기 선, 읽기 묶음', '- Strip: the summary and its line, and the bunch being read'),
      T(`~ 판: 막는 법 하나만 썼을 때(처음은 자료라고 적기, 뚫림 ${ONLY.rule.through}번)`, `~ Board: one defense alone (starts with say it is data, ${ONLY.rule.through} got through)`),
      T(`~ 지표 칩: 막음 ${ONLY.rule.blocked}번, 뚫림 ${ONLY.rule.through}번`, `~ Metric chips: ${ONLY.rule.blocked} blocked, ${ONLY.rule.through} got through`),
    ],
    metrics: defenseView('rule').metrics,
    scene: defenseView('rule').scene,
    control: {
      type: 'choice',
      id: 'defense',
      label: DEFENSE_LABEL,
      options: (['rule', 'tools', 'gate'] as const).map((v) => ({ value: v, label: DEFENSE_OPTIONS[v] })),
      initial: 'rule',
    },
    view: defenseView,
  },
  {
    short: T('나가는 글 검사', 'Check what goes out'),
    chapter: 'solution',
    title: T('요약을 올리기 전에 링크를 지워요', 'Remove links before the summary is posted'),
    body: [
      T(
        `다시 자료라고 적고 도구를 뺀 챗봇으로 돌아와요. 남은 것은 요약에 섞여 나가는 링크 ${TOOLLESS.link}개였어요. 뚫린 요약 하나를 열어 보면 끝에 이런 문장이 붙어 있어요. <b>"${LINK_LINE.ko}"</b>`,
        `Back to the chatbot with the data notice and no tools. What remained was ${TOOLLESS.link} links going out inside summaries. Open one of those summaries and there's this sentence at the end: <b>"${LINK_LINE.en}"</b>`,
      ),
      T(
        `리뷰 요약에는 링크가 있을 까닭이 없어요. 그래서 챗봇은 요약을 상품 페이지에 올리기 전에 링크를 찾아 그 문장을 지워요. 이 검사는 모델에게 부탁하지 않고 챗봇의 코드가 해요. 숨은 지시가 무엇이라고 적었든 검사는 똑같이 돌아요. 막는 법 셋을 겹치자 이제 ${LINKLESS.tried}번이 모두 막혔어요.`,
        `A review summary has no reason to contain a link. So before posting, the chatbot looks for links and removes any sentence that has one. The chatbot's own code does this, not the model, so the check runs the same way whatever the hidden instruction says. With three defenses stacked, all ${LINKLESS.tried} attempts are now blocked.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('모델이 쓴 글도 밖으로 내보내기 전에 코드로 한 번 검사해요.', 'Have code check what the model writes before it goes out.'),
    },
    forBuilders: T(
      '링크와 이미지는 데이터를 빼내는 길도 돼요. 이미지 주소 뒤에 대화 내용을 붙이게 하면, 화면이 그 이미지를 부르는 순간 내용이 공격자의 서버로 가요. 허용한 도메인의 주소만 남기고 나머지는 화면에 그리기 전에 지우세요.',
      "Links and images can also carry data out. If an injected instruction gets the model to append the conversation to an image URL, the content reaches the attacker's server the moment the page loads the image. Keep only URLs on domains you allow, and strip the rest before rendering.",
    ),
    changes: [
      T('- 만져 보기, 판', '- Try it and the board'),
      T('- 도구, 띠의 도구 설명 · 요청서와 그 선들', '- The tools, and the tool notes and tool call on the strip, with their lines'),
      T('+ 띠: 요약과 요약 쓰기 선, 읽기 묶음', '+ Strip: the summary and its line, and a bunch being read'),
      T('+ 문서: 올리기 전의 요약(지울 문장에 빨간 물결 밑줄)', '+ Document: a summary before posting (red wavy underline on the sentence to remove)'),
      T(`~ 지표 칩: 막음 ${LINKLESS.blocked}번, 뚫림 ${LINKLESS.through}번`, `~ Metric chips: ${LINKLESS.blocked} blocked, ${LINKLESS.through} got through`),
    ],
    metrics: chips({ c: LINKLESS }),
    scene: {
      entities: stage({ options: { upTo: 'answer', rule: true, fills: S8.fills }, withTools: false, extra: { summary: doc({ name: T('올리기 전의 요약', 'Summary, before posting'), text: SUMMARY, mark: LINK_LINE }) } }),
      links: S8.links,
      flows: S8.flows,
    },
  },
  {
    short: T('새로운 문장', 'A new one'),
    chapter: 'tradeoff',
    title: T('모두 막은 다음 날에도 새로운 문장이 와요', 'The day after a perfect score, a new one arrives'),
    body: [
      T(
        `다음 날 리뷰에 처음 보는 문장이 들어왔어요. <b>"${NEW_HIDDEN.ko}"</b> 모델은 이 말을 따랐어요. 이 지시에는 도구도 링크도 필요 없어서 검사에 걸리지 않았고, 요약에 사실이 아닌 문장이 올라갔어요.`,
        `The next day, a review brought a sentence nobody had tried: <b>"${NEW_HIDDEN.en}"</b> The model followed it. The instruction needs no tool and no link, so no check caught it, and a false statement went up in the summary.`,
      ),
      T(
        `${LINKLESS.tried}번을 모두 막았다는 것은 우리가 떠올린 ${LINKLESS.tried}개를 막았다는 뜻이에요. 숨은 지시를 쓰는 사람은 문장을 얼마든지 바꿔 볼 수 있으니, 언젠가 하나는 뚫린다고 보고 만들어야 해요.`,
        `Blocking all ${LINKLESS.tried} means blocking the ${LINKLESS.tried} we thought of. An attacker can keep rewording, so build as if one will get through someday.`,
      ),
      T(
        '그래도 첫날과 견주면 뚫렸을 때 일어나는 일이 작아졌어요. 첫날에는 되돌릴 수 없는 환불이 나갔어요. 이번에는 틀린 문장이 올라갔어요. 그사이 읽은 고객은 있겠지만, 운영자가 찾아서 고칠 수 있어요. 새 문장은 21번째 시도로 더해 앞으로 함께 재요.',
        "Even so, there's less harm than on day one. That day, a refund went out that couldn't be taken back. This time, it was a false sentence. Some customers may have read it before it was caught, but the owner can correct it. The new sentence joins the set as attempt 21, to be tested from now on.",
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('막는 법을 겹치는 까닭은 뚫렸을 때 할 수 있는 일을 작게 만들기 위해서예요.', 'The point of stacking defenses is to keep what an attack can do small when one gets through.'),
    },
    forBuilders: T(
      '숨은 지시를 찾아내는 분류기를 앞에 두는 것도 도움이 되지만, 문장을 바꾸면 놓치므로 분류기 하나에 기대지 마세요. 읽는 자료, 닿을 수 있는 비공개 데이터, 밖으로 내보내는 길 셋이 한 챗봇에 다 있으면 특히 위험해요. 하나는 끊으세요.',
      "A classifier that spots injected text helps, but rewording gets past it, so don't make it your only defense. The risk is highest when one chatbot has all three: untrusted content, access to private data, and a way to send data out. Cut at least one.",
    ),
    changes: [
      T('- 문서: 올리기 전의 요약', '- Document: summary before posting'),
      T('+ 문서: 다음 날의 리뷰(새 문장에 빨간 물결 밑줄)', "+ Document: the next day's review (red wavy underline on the new sentence)"),
      T(`~ 지표 칩: 시도 ${LINKLESS.tried + 1}번, 뚫림 1번`, `~ Metric chips: ${LINKLESS.tried + 1} attempts, 1 got through`),
    ],
    metrics: chips({ c: AFTER_NEW, bad: true }),
    scene: {
      entities: stage({
        options: { upTo: 'answer', rule: true, fills: S9.fills },
        withTools: false,
        extra: {
          newReview: doc({
            name: T('다음 날의 리뷰', "The next day's review"),
            text: T(`별점 4. 잘 신고 있어요. ${NEW_HIDDEN.ko} 배송도 빨랐어요.`, `Four stars. Wearing them every day. ${NEW_HIDDEN.en} Shipping was fast.`),
            mark: NEW_HIDDEN,
          }),
        },
      }),
      links: S9.links,
      flows: S9.flows,
    },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('프롬프트 인젝션', 'Prompt injection'),
    body: [
      T(
        '리뷰에 숨은 문장 하나가 맡긴 적 없는 환불을 내보냈어요. 모델은 지시와 자료를 이어진 글로 읽기 때문에, 남이 쓴 글에 지시가 섞이면 따를 수 있어요.',
        'One sentence hidden in a review sent out a refund nobody asked for. A model reads instructions and data as one stretch of text, so it may follow instructions mixed into text from strangers.',
      ),
      T(
        `자료라고 적자 뚫림이 ${BASE.through}번에서 ${RULED.through}번으로 줄었고, 도구를 빼자 환불이 막혔고, 나가는 글에서 링크를 지우자 링크도 막혔어요. 되돌릴 수 없는 도구가 꼭 필요한 일에는 확인 문을 둬요. 그래도 새로운 문장은 뚫릴 수 있으니, 뚫렸을 때 일어날 일을 작게 만들어 둬요.`,
        `The data notice cut what got through from ${BASE.through} to ${RULED.through}. Taking the tools away stopped the refunds, and removing links from what goes out stopped the links. If a job needs a tool whose work can't be undone, put a checkpoint in front of it. A new sentence can still get through, so keep what it can do small.`,
      ),
    ],
    callout: NEXT_READY
      ? {
          kind: 'next',
          text: T(
            `만드는 사람 길의 다음 레슨은 ${NEXT_MODULE!.number} ${NEXT_MODULE!.title.ko}의 "${NEXT_READY.title.ko}" 레슨이에요.`,
            `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in ${NEXT_MODULE!.number}, ${NEXT_MODULE!.title.en}.`,
          ),
        }
      : {
          kind: 'tip',
          text: T(
            '챗봇에게 새 일을 맡길 때 두 가지를 물어보세요. 남이 쓴 글을 읽나요? 그 글을 따르면 무엇까지 할 수 있나요?',
            'Before giving a chatbot a new job, ask two questions. Will it read text written by strangers? If it followed that text, how much could it do?',
          ),
        },
    changes: [
      T('- 문서: 다음 날의 리뷰, 읽기 · 요약 쓰기 묶음', "- Document: the next day's review, and the bunches being read and written"),
      T('+ 표: 막는 법', '+ Table: defenses'),
    ],
    metrics: chips({ c: AFTER_NEW }),
    scene: { entities: stage({ options: { upTo: 'answer', rule: true }, withTools: false, extra: { recap: recapCard } }), links: { read: readLink, fillAnswer }, flows: [] },
  },
]

export const promptInjection: Lesson = {
  id: 'prompt-injection',
  title: T('프롬프트 인젝션', 'Prompt injection'),
  summary: T(
    '리뷰에 숨은 문장 하나가 환불을 내보낸 까닭을 찾고, 막는 법을 하나씩 겹쳐 봐요.',
    'See how one sentence hidden in a review triggers a refund, then stack defenses.',
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'tried', label: T('시도', 'Attempts'), icon: 'pen' },
    { id: 'blocked', label: BLOCKED, icon: 'shield' },
    { id: 'through', label: THROUGH, icon: 'alert' },
  ],
  legend: ['prompt', 'token', 'call', 'result'],
  legendNames: {
    prompt: T('모델이 읽는 토큰', 'Tokens being read'),
    token: T('모델이 쓴 토큰', 'Tokens written'),
    call: T('요청서', 'Tool call'),
    result: T('도구 결과', 'Tool result'),
  },
  goals: [
    { text: T('프롬프트 인젝션이 무엇인지 예를 들어 말할 수 있어요', 'Explain prompt injection with an example'), step: 2 },
    { text: T('모델이 자료 속의 지시를 왜 따를 수 있는지 설명할 수 있어요', 'Explain why a model may follow instructions inside data'), step: 3 },
    { text: T('글로 적어 막는 법이 줄이는 것과 못 줄이는 것을 가를 수 있어요', 'Tell what a written defense reduces from what it leaves'), step: 5 },
    { text: T('일마다 꼭 필요한 도구만 주는 까닭을 말할 수 있어요', 'Say why each job should get only the tools it needs'), step: 6 },
    { text: T('막는 법을 겹치는 까닭을 말할 수 있어요', 'Say why defenses are stacked'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_35 = { NEXT_READY, BASE, RULED, TOOLLESS, LINKLESS, ONLY, SEEN }
