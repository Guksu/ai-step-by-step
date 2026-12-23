// 38강 — 고객 응대 챗봇 설계(만드는 사람 길, 09의 둘째). 설계는 docs/lessons/38-support-bot.md, 글은 docs/writing.md 7.40절.
// 상담원이 모두 받던 한 주의 문의 200개 → 갈래 셋으로 나누기 → 찾기 → 도구 → 넘기는 신호 넷 → 넘김 쪽지 → 다시 온 문의까지 세기 →
// 넘기는 기준 바꿔 보기 → 요구와 견주기.
// 숫자는 견본이고 lib/supportBot.ts가 문의를 하나씩 기준에 통과시켜 센다. 점 하나가 문의 10개다.
// 부품은 처음에 점선 자리(ghost)로 서 있다가 단계마다 하나씩 실제가 된다. 상담원은 처음부터 일하고 있어 점선이 아니다
import type { Anchor, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, Side, Text } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, T } from '../lib'
import { LIMIT } from '../lib/guardrails'
import {
  ALL_STAFF, DOT, dotsOf, HOUR_COST, KINDS, LONG_MINUTES, NOTE_TEXT, type Rule, RULES, runWeek, SIGNALS, STUCK, SURE, TARGET, type Week, WEEKLY,
} from '../lib/supportBot'
import { burst, CHATBOT, panel, word } from '../lib/toolScene'
import { TOOLS } from '../lib/tools'
import { CHECK_MINUTES, TRUST_TOOLS } from '../lib/trust'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'
import { STAFF } from './how-much-to-trust'

/** 마지막 버튼의 다음 레슨(만드는 사람 길) */
const NEXT_READY = nextReadyLessonMeta({ id: 'support-bot', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const REQUIREMENTS = lessonMeta('requirements-to-design')!
const RAG = lessonMeta('rag-end-to-end')!
const TOOL_USE = lessonMeta('tool-use')!
const TRUST = lessonMeta('how-much-to-trust')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!
const CHECKING = lessonMeta('checking-answers')!
const DELEGATION = lessonMeta('delegation-and-pausing')!
const NAPKIN = lessonMeta('napkin-math')!
const EVALS = lessonMeta('building-evals')!
const GRADING = lessonMeta('grading')!

// ── 수 ────────────────────────────────────────────────────

const N = WEEKLY.length
const count = (n: number) => T(`${fmt(n)}개`, fmt(n))
const pct = (n: number) => T(`${n}%`, `${n}%`)
const dollars = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const hours = (n: number) => T(`${n}시간`, `${n} h`)
/** 부품을 붙여 가는 차례. 4단계까지는 챗봇이 받은 문의를 다 푼다고 두고, 7단계부터 다시 온 문의를 센다 */
const FOUND = runWeek({ rule: 'asked', back: false, parts: ['notes'] })
const TOOLED = runWeek({ rule: 'asked', back: false })
const SIGNALED = runWeek({ rule: 'signals', note: false, back: false })
const NOTED = runWeek({ rule: 'signals', back: false })
const NOW = runWeek({ rule: 'signals' })
const FEW = runWeek({ rule: 'asked' })
const MANY = runWeek({ rule: 'first' })
const ended = (w: Week) => w.ended.notes + w.ended.order
/** 끝난 대화를 모두 푼 것으로 셌을 때의 해결률 */
const endedShare = (w: Week) => (ended(w) * 100) / N
const LATER = MANY.handed - NOW.handed

// ── 이름 ──────────────────────────────────────────────────

const FIND = T('안내 찾기', 'Find notes')
const TOOLS_NAME = T('도구', 'Tools')
export const RULE_LABEL = T('넘기는 기준', 'When to hand off')
export const RULE_NAMES: Record<Rule, Text> = {
  asked: T('고객이 찾을 때만', 'Only if asked'),
  signals: T('신호 넷', 'Four signals'),
  first: T('한 번만 막혀도', 'At the first miss'),
}

// ── 지표 ──────────────────────────────────────────────────

/** 해결률(5단계부터) · 넘김 비율(3단계부터) · 건당 비용 */
const chips = ({ w, solved = true, handed = true, bad = [] }: { w: Week; solved?: boolean; handed?: boolean; bad?: string[] }): Metrics =>
  metricsOf({ values: { solved: solved ? pct(w.solvedShare) : undefined, handed: handed ? pct(w.handedShare) : undefined, cost: dollars(w.cost) }, bad })

// ── 물건 ──────────────────────────────────────────────────
// 고객 → 챗봇 → 갈래 셋(안내 찾기 · 도구 · 상담원). 화살촉은 물건의 앞면에만 닿으므로 갈래는 모두 챗봇보다 뒤에 선다

export const POS: Record<'phone' | 'bot' | 'find' | 'tools' | 'staff' | 'card', Placement> = {
  phone: { wide: [15, 405], tall: [0, 0] },
  bot: { wide: [0, 0], tall: [0, 0] },
  find: { wide: [-235, -320], tall: [-480, -375] },
  tools: { wide: [35, -270], tall: [-295, -440] },
  staff: { wide: [-270, 70], tall: [-235, 5] },
  card: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}
const phone: DeviceEntity = { ...shopPhone, at: POS.phone, only: 'wide' }
const bot: CardEntity = { kind: 'card', icon: 'chat', label: CHATBOT, role: 'model', at: POS.bot }
const find: CardEntity = { kind: 'card', icon: 'search', label: FIND, role: 'data', at: POS.find }
const tools: CardEntity = { kind: 'card', icon: 'tool', label: TOOLS_NAME, role: 'tool', at: POS.tools }
const staff: CardEntity = { kind: 'card', icon: 'user', label: STAFF, role: 'system', at: POS.staff }
const ghost = (e: CardEntity): CardEntity => ({ ...e, ghost: true })

/** 단계마다 하나씩 점선이 실제가 된다: 챗봇(2단계) → 안내 찾기(3) → 도구(4) */
const stage = ({ built, cards }: { built: 0 | 1 | 2 | 3; cards: Record<string, Entity> }): Record<string, Entity> => ({
  phone,
  staff,
  bot: built >= 1 ? bot : ghost(bot),
  find: built >= 2 ? find : ghost(find),
  tools: built >= 3 ? tools : ghost(tools),
  ...cards,
})

// ── 선 · 흐름(점 하나가 문의 10개) ────────────────────────

const at = (side: Side, a: number): Anchor => ({ side, at: a })
/** 갈래 선 셋이 챗봇에서 나가는 자리와 닿는 자리. 배치 시험을 통과하는 값을 찾아 적었다 — 물건 자리와 함께 옮겨야 한다 */
const ENDS: Record<'find' | 'tools' | 'staff', { from: { wide: Anchor; tall: Anchor }; to: { wide: Anchor; tall: Anchor } }> = {
  find: { from: { wide: at('top', 0.15), tall: at('top', 0.15) }, to: { wide: at('bottom', 0.8), tall: at('bottom', 0.6) } },
  tools: { from: { wide: at('top', 0.8), tall: at('top', 0.75) }, to: { wide: at('bottom', 0.5), tall: at('bottom', 0.7) } },
  staff: { from: { wide: at('left', 0.8), tall: at('left', 0.6) }, to: { wide: at('right', 0.15), tall: at('right', 0.6) } },
}
const branch = (id: 'find' | 'tools' | 'staff') => ({ from: 'bot', to: id, fromAnchor: ENDS[id].from, toAnchor: ENDS[id].to })
const LINKS: Record<string, Link> = {
  ask: { from: 'phone', to: 'bot', label: T('문의', 'inquiry') },
  find: { ...branch('find'), label: T('안내', 'notes') },
  tools: { ...branch('tools'), label: T('주문', 'orders') },
  staff: { ...branch('staff'), label: T('넘김', 'handoff'), labelSnug: true },
}
/** 1단계: 챗봇이 서기 전 — 문의가 모두 상담원에게 */
const straightLink: Link = { from: 'phone', to: 'staff', label: T('문의', 'inquiry') }

type SceneRun = Pick<Scene, 'links' | 'flows'>
const GAP = 22
/** 스무 묶음이 챗봇에서 세 갈래로 갈린다. 다시 온 문의(빨간 점)는 고객에게서 챗봇을 거쳐 상담원에게 간다 */
const sorted = ({ key, dots }: { key: string; dots: { notes: number; order: number; staff: number; back: number } }): SceneRun => {
  const ask = burst({ id: `ask-${key}`, route: 'ask', kind: 'prompt', count: N / DOT, gap: GAP })
  const next = (route: 'find' | 'tools' | 'staff', n: number) => (n ? [burst({ id: `${route}-${key}`, route, kind: 'prompt', count: n, gap: GAP, after: ask.id })] : [])
  const out: Flow[] = [...next('find', dots.notes), ...next('tools', dots.order), ...next('staff', dots.staff)]
  const again = `again-${key}`
  const back: Flow[] = dots.back
    ? [
        burst({ id: again, route: 'ask', kind: 'bad', count: dots.back, gap: GAP, after: out.map((f) => f.id) }),
        burst({ id: `back-${key}`, route: 'staff', kind: 'bad', count: dots.back, gap: GAP, after: [again, ...out.map((f) => f.id)] }),
      ]
    : []
  return { links: LINKS, flows: [ask, ...out, ...back] }
}

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const need = {
  solved: T(`${TARGET.solved}% 이상`, `${TARGET.solved}% or more`),
  handed: T(`${TARGET.handed}% 이하`, `${TARGET.handed}% or less`),
  cost: T(`${TARGET.cost}달러 이하`, `$${TARGET.cost} or less`),
}
const SOLVED = T('해결률', 'Solved')
const HANDED = T('넘김 비율', 'Handed off')
const COST = T('건당 비용', 'Cost each')
const needsCard = card({ title: T('요구', 'Requirements'), lines: [word(SOLVED, need.solved), word(HANDED, need.handed), word(COST, need.cost)] })
const kindsCard = card({
  title: T(`지난 한 주의 문의 ${N}개`, `Last week's ${N} inquiries`),
  lines: [
    { label: T('안내로 답할 것', 'In the shop notes'), value: count(KINDS.notes) },
    { label: T('주문을 봐야 할 것', 'Needs the order'), value: count(KINDS.order) },
    { label: T('사람이 필요한 것', 'Needs a person'), value: count(KINDS.person) },
  ],
})
const findCard = card({
  title: T('찾을 곳', 'Where to look'),
  lines: [
    word(T('규정 · 배송 안내', 'Shop policies'), T('찾음', 'Searched')),
    word(T('상품 설명', 'Product pages'), T('찾음', 'Searched')),
    word(T('고객의 주문', 'Orders'), T('넣지 않음', 'Left out'), true),
  ],
})
const pickCard = card({
  title: T('모델이 고르는 도구', 'Tools the model picks from'),
  lines: [
    word(FIND, T('안내로 답할 때', 'for the notes')),
    word(TOOLS.order.name, T('주문을 볼 때', 'for orders')),
    word(TRUST_TOOLS.refund.name, T(`고객당 하루 ${LIMIT}달러`, `$${LIMIT} a day each`)),
    word(T('넘기기', 'Hand off'), T('사람이 필요할 때', 'for a person'), true),
  ],
})
const signalCard = card({
  title: T('넘기는 신호 넷', 'Four handoff signals'),
  lines: [
    { label: T('사람을 찾음', 'Asks for a person'), value: count(SIGNALS.asked) },
    { label: T('환불 한도를 넘음', 'Over refund limit'), value: count(SIGNALS.limit) },
    { label: T('안내를 못 찾음', 'No note found'), value: count(SIGNALS.noNotes) },
    { label: T('두 번 못 풂', 'Two failed tries'), value: count(SIGNALS.twice) },
  ],
})
const noteDoc: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('넘김 쪽지', 'Handoff note'),
  text: NOTE_TEXT,
  maxWidth: { wide: 300, tall: 330 },
  maxLines: { wide: 7, tall: 6 },
  at: POS.card,
}
/** 다시 온 문의를 어느 칸에 세는지: 셋을 더하면 한 주의 문의 전부(100%) */
const share = (n: number) => T(`${fmt(n)}개 · ${(n * 100) / N}%`, `${fmt(n)} · ${(n * 100) / N}%`)
const backCard = card({
  title: T(`문의 ${N}개의 끝`, `How the ${N} ended`),
  lines: [
    { label: T('푼 문의', 'Solved'), value: share(ended(NOW) - NOW.back) },
    { label: T('넘긴 문의', 'Handed off'), value: share(NOW.handed) },
    { label: T('다시 온 문의', 'Came back'), value: share(NOW.back), strong: true },
  ],
})
const ruleCard = ({ rule, w }: { rule: Rule; w: Week }) =>
  card({
    title: T(`${RULE_LABEL.ko}: ${RULE_NAMES[rule].ko}`, `Hand off: ${RULE_NAMES[rule].en.toLowerCase()}`),
    lines: [
      { label: T('넘긴 문의', 'Handed off'), value: count(w.handed) },
      { label: T('다시 온 문의', 'Came back'), value: count(w.back) },
      { label: T('상담원 시간', 'Staff time'), value: hours(w.hours), strong: true },
    ],
  })
const settleCard = card({
  title: T('요구와 지금', 'Needed and now'),
  lines: [
    { ...word(T(`${SOLVED.ko} ${need.solved.ko}`, `${SOLVED.en} ≥ ${TARGET.solved}%`), pct(NOW.solvedShare), true), status: 'made-up' },
    { ...word(T(`${HANDED.ko} ${need.handed.ko}`, `${HANDED.en} ≤ ${TARGET.handed}%`), pct(NOW.handedShare)), status: 'grounded' },
    { ...word(T(`${COST.ko} ${need.cost.ko}`, `${COST.en} ≤ $${TARGET.cost}`), dollars(NOW.cost)), status: 'grounded' },
  ],
})
const recapCard = card({
  title: T('고객 응대 챗봇', 'The support chatbot'),
  lines: [
    word(T('안내에 답이 있으면', 'In the notes'), T('찾아서 답', 'find, answer')),
    word(T('주문을 봐야 하면', 'Needs the order'), T('도구', 'tools')),
    word(T('신호에 걸리면', 'A signal fires'), T('쪽지와 함께 넘김', 'hand off, note')),
    word(SOLVED, T('다시 온 것은 빼고', 'minus repeats'), true),
  ],
})

// ── 8단계 만져 보기 ───────────────────────────────────────

const RULE_START: Rule = 'signals'
export const ruleView = (value: ControlValue) => {
  const rule = RULES.find((r) => r === value) ?? RULE_START
  const w = runWeek({ rule })
  const scene: Scene = { entities: stage({ built: 3, cards: { rule: ruleCard({ rule, w }) } }), ...sorted({ key: `rule-${rule}`, dots: dotsOf(w) }) }
  const announce = T(
    `${RULE_LABEL.ko} ${RULE_NAMES[rule].ko}: 해결률 ${w.solvedShare}%, 넘김 비율 ${w.handedShare}%, 건당 비용 ${w.cost}달러. 다시 온 문의 ${w.back}개, 상담원 시간 ${w.hours}시간.`,
    `${RULE_LABEL.en}: ${RULE_NAMES[rule].en}. ${w.solvedShare}% solved, ${w.handedShare}% handed off, $${w.cost} per inquiry. ${w.back} came back, ${w.hours} hours of staff time.`,
  )
  return { scene, metrics: chips({ w }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const PLAN = { notes: KINDS.notes / DOT, order: KINDS.order / DOT, staff: KINDS.person / DOT, back: 0 }

const steps: Step[] = [
  {
    short: T('요구', 'Requirements'),
    chapter: 'problem',
    title: T('문의에 답하는 데 상담원의 한 주가 다 들어요', "Answering inquiries takes up a person's whole week"),
    body: [
      T(
        `신발 쇼핑몰에 한 주에 문의가 ${N}개 와요. 아직 챗봇이 없다고 하고, 상담원이 모두 받는 데서 시작할게요. 하나에 ${CHECK_MINUTES}분이면 ${ALL_STAFF.hours}시간이라 한 사람의 한 주가 다 들어요. 상담원의 한 시간을 ${HOUR_COST}달러로 두면 문의 하나에 ${ALL_STAFF.cost}달러예요.`,
        `A shoe shop gets ${N} inquiries a week. Suppose there's no chatbot yet and our support team answers them all. At ${CHECK_MINUTES} minutes each, that's ${ALL_STAFF.hours} hours, one person's whole week. If an hour of their time costs $${HOUR_COST}, each inquiry costs $${ALL_STAFF.cost}.`,
      ),
      T(
        '운영자는 이 일을 나눠 맡을 챗봇을 만들고 싶어요. 앞의 레슨들에서 찾기와 도구, 확인 문을 하나씩 봤으니, 이 레슨에서는 그 부품들을 묶어 챗봇 하나를 처음부터 설계해요. 그림의 점선은 부품이 설 자리예요.',
        'The owner wants a chatbot to share the work. Earlier lessons covered search, tools and checkpoints one at a time. This one puts them together and designs a chatbot from scratch. In the picture, dashed outlines show where the parts will go.',
      ),
      T(
        `"${REQUIREMENTS.title.ko}" 레슨처럼 먼저 요구를 수로 적어요. 챗봇이 혼자 끝까지 푼 몫인 <b>해결률</b>은 ${TARGET.solved}% 이상, 상담원에게 넘긴 몫인 <b>넘김 비율</b>은 ${TARGET.handed}% 이하, 상담원의 시간으로 센 <b>건당 비용</b>은 ${TARGET.cost}달러 이하예요. 숫자는 모두 설명을 위한 견본이고, 문의는 주마다 같은 수가 온다고 둘게요.`,
        `As in "${REQUIREMENTS.title.en}," put the requirements in numbers first. The share the chatbot solves on its own, <b>solved</b>, should be ${TARGET.solved}% or more. The share it passes to the team, <b>handed off</b>, should be ${TARGET.handed}% or less. And <b>cost per inquiry</b>, counted in staff time, should be $${TARGET.cost} or less. All the numbers are examples, and we'll assume every week brings the same mix.`,
      ),
    ],
    changes: [
      T('+ 상담원 · 고객(넓은 화면에서만)', '+ Support team · customer (wide screens only)'),
      T('+ 점선 자리: 챗봇 · 안내 찾기 · 도구', '+ Dashed outlines: chatbot · find notes · tools'),
      T(`+ 고객 → 상담원: 문의, 점 ${N / DOT}개(넓은 화면에서만)`, `+ Customer → support team: inquiry, ${N / DOT} dots (wide screens only)`),
      T('+ 표: 요구', '+ Table: requirements'),
      T(`+ 지표 칩: 건당 비용 ${ALL_STAFF.cost}달러`, `+ Metric chip: $${ALL_STAFF.cost} per inquiry`),
    ],
    metrics: chips({ w: ALL_STAFF, solved: false, handed: false }),
    scene: {
      entities: stage({ built: 0, cards: { needs: needsCard } }),
      links: { straight: straightLink },
      flows: [burst({ id: 'ask-s1', route: 'straight', kind: 'prompt', count: N / DOT, gap: GAP })],
    },
  },
  {
    short: T('세 갈래', 'Three kinds'),
    chapter: 'setup',
    title: T('지난 한 주의 문의를 세 갈래로 나눠요', "Sort last week's inquiries into three kinds"),
    body: [
      T(
        `어떤 부품이 필요한지는 들어온 문의가 알려 줘요. 운영자는 지난 한 주의 ${N}개를 읽고, 답하는 데 무엇이 필요했는지에 따라 나눴어요.`,
        `The inquiries themselves tell you which parts you need. The owner read all ${N} from last week and sorted them by what it took to answer.`,
      ),
      T(
        `${KINDS.notes}개는 환불 기간이나 배송비처럼 쇼핑몰 안내에 답이 있었어요. ${KINDS.order}개는 "지금 어디쯤 왔나요?"처럼 그 고객의 주문을 봐야 했어요. 남은 ${KINDS.person}개에는 사람이 필요했어요. ${SIGNALS.asked}개는 고객이 처음부터 사람을 찾았고, ${SIGNALS.limit}개는 "${GUARDRAILS.title.ko}" 레슨에서 정한 환불 한도를 넘었어요.`,
        `For ${KINDS.notes} of them, like refund windows and shipping fees, the answer was in the shop notes. Another ${KINDS.order}, like "Where is it now?", meant looking at that customer's order. The last ${KINDS.person} needed a person: ${SIGNALS.asked} customers asked for one from the start, and ${SIGNALS.limit} refunds were over the limit set in "${GUARDRAILS.title.en}."`,
      ),
      T(
        `그래서 길도 셋이에요. 그림은 부품이 다 섰을 때 문의가 갈 길이고, 점 하나는 문의 ${DOT}개예요. 점 ${N / DOT}개가 안내 찾기 ${PLAN.notes}개, 도구 ${PLAN.order}개, 상담원 ${PLAN.staff}개로 갈려요. 안내 찾기와 도구는 아직 점선이라, 그때까지는 상담원이 모두 받아요.`,
        `So there are three paths. The picture shows where inquiries will go once every part is in place, and each dot is ${DOT} inquiries. The ${N / DOT} dots split into ${PLAN.notes} to find notes, ${PLAN.order} to tools and ${PLAN.staff} to our support team. The first two are still dashed outlines, so until they're built the team takes everything.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('주제가 아니라 답하는 데 필요한 것으로 나눠요. 환불 문의만 해도 세 갈래에 다 들어 있어요.', 'Sort by what an answer needs, not by topic. Refund inquiries alone show up in all three kinds.'),
    },
    forBuilders: T(
      '처음 200개쯤은 사람이 읽고 갈래를 붙이세요. 그 뒤에는 모델에게 갈래를 붙이게 하고 표본을 뽑아 맞는지 봐요. 갈래의 몫은 할인이나 새 상품이 나올 때 바뀌니, 한 번 세고 끝내지 말고 달마다 다시 세요.',
      'Have a person read and label the first 200 or so. After that, let a model do the labeling and check a sample. The mix shifts with sales and new products, so count it again every month instead of once.',
    ),
    changes: [
      T('- 고객 → 상담원: 문의(넓은 화면에서만)', '- Customer → support team: inquiry (wide screens only)'),
      T('~ 챗봇: 점선에서 실제로', '~ Chatbot: from dashed to real'),
      T(`+ 고객 → 챗봇: 문의, 점 ${N / DOT}개(넓은 화면에서만)`, `+ Customer → chatbot: inquiry, ${N / DOT} dots (wide screens only)`),
      T(`+ 챗봇 → 안내 찾기 ${PLAN.notes}개, 챗봇 → 도구 ${PLAN.order}개, 챗봇 → 상담원 ${PLAN.staff}개`, `+ Chatbot → find notes: ${PLAN.notes} dots, chatbot → tools: ${PLAN.order}, chatbot → support team: ${PLAN.staff}`),
      T('- 표: 요구', '- Table: requirements'),
      T(`+ 표: 지난 한 주의 문의 ${N}개`, `+ Table: last week's ${N} inquiries`),
    ],
    metrics: chips({ w: ALL_STAFF, solved: false, handed: false }),
    scene: { entities: stage({ built: 1, cards: { kinds: kindsCard } }), ...sorted({ key: 's2', dots: PLAN }) },
  },
  {
    short: T('찾기', 'Search'),
    chapter: 'technique',
    title: T('안내에 답이 있는 문의에는 찾기를 붙여요', 'When the answer is in the notes, add search'),
    body: [
      T(
        `가장 큰 갈래부터 만들어요. 문의에 맞는 안내를 찾아 모델이 받는 글에 넣고, 모델이 그 글을 보고 답하게 해요. 검색 증강 생성(RAG)이라고 부르는 이 방법을 "${RAG.title.ko}" 레슨에서 처음부터 끝까지 봤어요. 그 레슨의 검색을 여기서는 안내 찾기라고 부를게요.`,
        `Start with the biggest kind. Find the notes that match the inquiry, put them in the model input, and have the model answer from them. This is retrieval-augmented generation (RAG), which "${RAG.title.en}" followed from start to finish. Here we'll call that lesson's search "find notes."`,
      ),
      T(
        '고객의 주문은 찾을 글에 넣지 않았어요. 배송은 하루에도 몇 번씩 바뀌어서, 미리 저장해 둔 글로 답하면 어제의 위치를 알려 주게 돼요. 주문은 다음 단계의 도구가 물을 때마다 새로 찾아요.',
        "We left customers' orders out of what it searches. A delivery moves several times a day, so an answer from stored text could give yesterday's location. The tools in the next step look orders up fresh each time.",
      ),
      T(
        `이제 ${ended(FOUND)}개는 챗봇이 받고, 나머지 ${FOUND.handed}개는 첫마디만 보고 상담원에게 보내요. 건당 비용은 ${ALL_STAFF.cost}달러에서 ${FOUND.cost}달러로 줄어요. 모델을 부르는 비용은 "${NAPKIN.title.ko}" 레슨의 요금으로 어림하면 문의 ${N}개에 1달러가 안 돼서, 건당 비용에는 상담원의 시간만 넣었어요.`,
        `Now the chatbot takes ${ended(FOUND)} inquiries and sends the other ${FOUND.handed} to our support team after the first message. Cost per inquiry falls from $${ALL_STAFF.cost} to $${FOUND.cost}. At the prices from "${NAPKIN.title.en}," calling the model costs less than $1 for all ${N}, so cost per inquiry counts staff time only.`,
      ),
    ],
    forBuilders: T(
      '찾기와 도구 때문에 문의 하나에 모델 요청이 다섯 번씩 가도 한 주에 5달러를 넘지 않아요. 상담원의 한 시간보다 적으니, 이 크기의 쇼핑몰에서는 싼 모델로 바꾸는 일보다 한 문의라도 더 푸는 일이 먼저예요. 안내마다 고친 날을 두고, 규정이 바뀐 날에는 저장소부터 다시 채우세요.',
      "Even if search and tools push it to five model requests per inquiry, that stays under $5 a week, far less than one hour of staff time. For a shop this size, solving one more inquiry matters more than switching to a cheaper model. Keep an updated date on every note, and refill the store the day a policy changes.",
    ),
    changes: [
      T('~ 안내 찾기: 점선에서 실제로', '~ Find notes: from dashed to real'),
      T(`~ 챗봇 → 안내 찾기 ${ended(FOUND) / DOT}개, 챗봇 → 상담원 ${FOUND.handed / DOT}개, 도구는 흐름 없이`, `~ Chatbot → find notes: ${ended(FOUND) / DOT} dots, chatbot → support team: ${FOUND.handed / DOT}, tools with nothing moving`),
      T(`- 표: 지난 한 주의 문의 ${N}개`, `- Table: last week's ${N} inquiries`),
      T('+ 표: 찾을 곳', '+ Table: where to look'),
      T(`+ 지표 칩: 넘김 비율 ${FOUND.handedShare}%`, `+ Metric chip: ${FOUND.handedShare}% handed off`),
      T(`~ 지표 칩: 건당 비용 ${FOUND.cost}달러`, `~ Metric chip: $${FOUND.cost} per inquiry`),
    ],
    metrics: chips({ w: FOUND, solved: false }),
    scene: { entities: stage({ built: 2, cards: { where: findCard } }), ...sorted({ key: 's3', dots: dotsOf(FOUND) }) },
  },
  {
    short: T('도구', 'Tools'),
    chapter: 'technique',
    title: T('주문을 봐야 하는 문의에는 도구를 붙여요', 'When the answer is in the order, add tools'),
    body: [
      T(
        `둘째 갈래에는 "${TOOL_USE.title.ko}" 레슨의 ${TOOLS.order.name.ko}와 "${TRUST.title.ko}" 레슨의 ${TRUST_TOOLS.refund.name.ko} 같은 도구를 붙여요. 누구의 주문을 얼마까지 다룰지는 "${GUARDRAILS.title.ko}" 레슨의 권한표가 정해요. 한 고객의 하루 환불 ${LIMIT}달러를 넘으면 상담원에게 가요.`,
        `For the second kind, add tools such as ${TOOLS.order.name.en} from "${TOOL_USE.title.en}" and ${TRUST_TOOLS.refund.name.en} from "${TRUST.title.en}." The permission table from "${GUARDRAILS.title.en}" says whose orders they can touch and up to how much. Past $${LIMIT} a day in refunds for one customer, it goes to our support team.`,
      ),
      T(
        '갈래를 고르는 부품은 따로 두지 않았어요. 안내 찾기와 넘기기도 도구로 만들어 두면, 모델이 도구 호출(tool call)을 쓰면서 고르게 돼요. "이 주문 교환되나요?"처럼 주문과 안내를 다 봐야 하는 문의에는 둘을 차례로 부를 수 있어요. 대화가 짧으니 압축도, 보조 에이전트도 넣지 않았어요.',
        `There's no separate part for picking the kind. Make finding notes and handing off into tools as well, and the model picks by writing a tool call. For "Can I exchange this order?", which needs both the order and the notes, it can call one and then the other. The chats are short, so we also left out compaction and helper agents.`,
      ),
      T(
        `이제 넘기는 문의는 ${TOOLED.handed}개이고, 건당 비용은 ${TOOLED.cost}달러예요. 벌써 다 된 것 같지만, 이 셈은 챗봇이 받은 ${ended(TOOLED)}개를 모두 푼다고 두었어요.`,
        `Now only ${TOOLED.handed} are handed off, and each inquiry costs $${TOOLED.cost}. It looks finished already, but this count supposes the chatbot solves all ${ended(TOOLED)} it takes.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('부품은 갈래가 부를 때만 넣어요. 넣지 않은 부품은 고장 나지도 않아요.', "Add a part only when a kind of inquiry calls for it. A part you leave out can't break."),
    },
    forBuilders: T(
      '도구가 스무 개를 넘거나 갈래마다 지시가 아주 다르면, 그때 앞에 나누는 곳(라우터)을 두세요. 처음부터 두면 잘못 나눈 문의가 엉뚱한 길에 갇혀요. 넘기기 도구는 상담원의 화면에 표를 만드는 API 호출 하나면 되고, 실패했을 때 고객에게 보일 글도 미리 정해 둬요.',
      "Add a router in front only once you pass twenty tools or so, or when the kinds need very different instructions. Start with one and a misrouted inquiry gets stuck on the wrong path. The handoff tool can be a single API call that opens a ticket on the support team's screen. Decide in advance what the customer sees if that call fails.",
    ),
    changes: [
      T('~ 도구: 점선에서 실제로', '~ Tools: from dashed to real'),
      T(`~ 챗봇 → 도구 ${TOOLED.ended.order / DOT}개, 챗봇 → 상담원 ${TOOLED.handed / DOT}개`, `~ Chatbot → tools: ${TOOLED.ended.order / DOT} dots, chatbot → support team: ${TOOLED.handed / DOT}`),
      T('- 표: 찾을 곳', '- Table: where to look'),
      T('+ 표: 모델이 고르는 도구', '+ Table: tools the model picks from'),
      T(`~ 지표 칩: 넘김 비율 ${TOOLED.handedShare}%, 건당 비용 ${TOOLED.cost}달러`, `~ Metric chips: ${TOOLED.handedShare}% handed off, $${TOOLED.cost} per inquiry`),
    ],
    metrics: chips({ w: TOOLED, solved: false }),
    scene: { entities: stage({ built: 3, cards: { pick: pickCard } }), ...sorted({ key: 's4', dots: dotsOf(TOOLED) }) },
  },
  {
    short: T('넘기는 신호', 'Handoff signals'),
    chapter: 'solution',
    title: T('언제 넘길지는 코드가 볼 수 있는 신호로 정해요', 'Decide when to hand off by signals code can see'),
    body: [
      T(
        `이대로 한 주를 켜 봤더니, 챗봇이 받은 ${ended(TOOLED)}개 가운데 ${STUCK}개는 끝까지 풀리지 않았어요. ${SIGNALS.noNotes}개는 맞는 안내가 없었고, ${SIGNALS.twice}개는 도구를 두 번 불러도 답이 나오지 않았어요. 넘길지를 모델에게만 맡겼더니, 챗봇은 비슷한 말만 다시 했고 고객은 상담원을 만나지 못했어요.`,
        `The owner ran it like this for a week. Of the ${ended(TOOLED)} inquiries the chatbot took, ${STUCK} never got solved. For ${SIGNALS.noNotes}, no note matched. For the other ${SIGNALS.twice}, two tries with the tools got nowhere. Handing off was left to the model alone, so the chatbot kept saying much the same thing and those customers never reached a person.`,
      ),
      T(
        `처음에는 모델에게 답마다 자신이 있는지 적게 하고, 없다고 하면 넘기려고 했어요. 그런데 이 ${STUCK}개를 다시 넣어 보니 ${SURE}개에 "자신 있어요"라고 적었어요. "${CHECKING.title.ko}" 레슨에서 본 말투처럼, 모델이 적은 자신감으로는 맞는 답과 틀린 답을 가를 수 없어요.`,
        `The first idea was to have the model say how sure it was with each answer, and hand off when it wasn't. But when the owner ran those ${STUCK} again, it marked ${SURE} of them "I'm sure." Like the confident tone in "${CHECKING.title.en}," what a model says about its own certainty can't tell right answers from wrong ones.`,
      ),
      T(
        `그래서 모델의 선택에 코드가 볼 수 있는 신호 넷을 더했어요. 고객이 사람을 찾거나, 환불 한도를 넘거나, 맞는 안내를 못 찾거나, 두 번 해도 못 풀면 넘겨요. 상담원 버튼을 누르거나 모델이 넘기기 도구를 부르면 고객이 사람을 찾은 것으로 봐요. 다음 한 주에는 ${SIGNALED.handed}개를 넘기고 ${ended(SIGNALED)}개가 챗봇에서 끝나, 해결률은 ${SIGNALED.solvedShare}%예요. 앞 단계의 건당 ${TOOLED.cost}달러는 모두 푼다고 둔 수였고, 실제로 드는 돈은 ${SIGNALED.cost}달러예요. 까닭은 다음 단계에서 봐요.`,
        `So the owner added four signals that code can see on top of the model's choice. Hand off when the customer asks for a person, when a refund is over the limit, when no note matches, or when two tries don't solve it. Pressing the support button counts as asking for a person, and so does the model calling the hand-off tool. The next week, ${SIGNALED.handed} were handed off and ${ended(SIGNALED)} chats ended with the chatbot, so ${SIGNALED.solvedShare}% count as solved. The $${TOOLED.cost} per inquiry in the last step supposed everything got solved. The real cost is $${SIGNALED.cost}, and the next step shows why.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델이 자신을 두고 하는 말보다, 대화에서 일어난 일을 보고 넘겨요.', 'Hand off on what happened in the chat, whatever the model says about itself.'),
    },
    forBuilders: T(
      '두 번 못 푼 것은 대화 기록에 횟수를 두고 코드가 세세요. 모델에게 세게 하면 잊어요. 맞는 안내가 없다는 것은 재순위 점수가 정한 값보다 낮거나 답에 꼬리표가 하나도 없는 것으로 봐요. 사람을 찾는 버튼은 늘 보이게 두세요. 고객이 "사람 바꿔 주세요"를 세 번 써야 넘어가는 챗봇은 신호를 놓친 거예요.',
      "Count failed tries in code, in the conversation's state. A model asked to keep count will lose it. Treat a reranker score below a set value, or an answer with no citation, as no matching note. Keep a button for reaching a person in view at all times. If a customer has to type \"let me talk to someone\" three times, the chatbot is missing the signal.",
    ),
    changes: [
      T(`~ 챗봇 → 안내 찾기 ${SIGNALED.ended.notes / DOT}개, 챗봇 → 도구 ${SIGNALED.ended.order / DOT}개, 챗봇 → 상담원 ${SIGNALED.handed / DOT}개`, `~ Chatbot → find notes: ${SIGNALED.ended.notes / DOT} dots, chatbot → tools: ${SIGNALED.ended.order / DOT}, chatbot → support team: ${SIGNALED.handed / DOT}`),
      T('- 표: 모델이 고르는 도구', '- Table: tools the model picks from'),
      T('+ 표: 넘기는 신호 넷', '+ Table: four handoff signals'),
      T(`+ 지표 칩: 해결률 ${SIGNALED.solvedShare}%`, `+ Metric chip: ${SIGNALED.solvedShare}% solved`),
      T(`~ 지표 칩: 넘김 비율 ${SIGNALED.handedShare}%, 건당 비용 ${SIGNALED.cost}달러`, `~ Metric chips: ${SIGNALED.handedShare}% handed off, $${SIGNALED.cost} per inquiry`),
    ],
    metrics: chips({ w: SIGNALED }),
    scene: { entities: stage({ built: 3, cards: { signals: signalCard } }), ...sorted({ key: 's5', dots: dotsOf(SIGNALED) }) },
  },
  {
    short: T('넘김 쪽지', 'Handoff note'),
    chapter: 'technique',
    title: T('넘길 때는 쪽지를 함께 보내요', 'Send a note along with the handoff'),
    body: [
      T(
        `챗봇이 풀어 보다가 넘긴 ${STUCK}개에는 상담원이 하나에 ${LONG_MINUTES}분을 썼어요. 처음부터 받았을 때의 두 배예요. 무슨 일인지 고객에게 다시 묻고, 챗봇이 이미 찾아본 안내나 주문을 또 찾았거든요. 고객은 같은 말을 두 번 했어요.`,
        `The ${STUCK} inquiries the chatbot tried first and then passed on took our support team ${LONG_MINUTES} minutes each, twice as long as taking them from the start. They had to ask the customer what was wrong all over again and look up notes or orders the chatbot had already looked up. The customer told the same story twice.`,
      ),
      T(
        '그래서 넘길 때 <span class="term">넘김 쪽지</span>(handoff note)를 함께 보내요. 고객이 원하는 것, 챗봇이 한 일, 넘긴 까닭을 한 줄씩 적어요. 원하는 것은 모델이 대화를 요약해서 쓰고, 한 일과 넘긴 까닭은 코드가 기록에서 옮겨요. 모델에게 맡기면 하지 않은 일을 했다고 적을 수도 있어서예요.',
        'So the chatbot now sends a <span class="term">handoff note</span>, with one line each for what the customer wants, what the chatbot did and why it handed off. The model writes the first by summarizing the chat. Code copies the other two from the log, because a model might write down things it never did.',
      ),
      T(
        `쪽지가 있으면 이 ${STUCK}개도 ${CHECK_MINUTES}분에 끝나요. 건당 비용은 ${SIGNALED.cost}달러에서 ${NOTED.cost}달러로 내려가요. 칩만 보면 요구 셋을 모두 지킨 것 같아요.`,
        `With the note, these ${STUCK} take ${CHECK_MINUTES} minutes too, and cost per inquiry drops from $${SIGNALED.cost} to $${NOTED.cost}. Going by the chips, all three requirements look met.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('고객에게도 쪽지를 보여 주면, 틀린 줄을 고치고 안심하고 기다릴 수 있어요.', 'Show the customer the note too. They can fix a wrong line, and they know they won\'t have to repeat themselves.'),
    },
    forBuilders: T(
      `쪽지는 구조화 출력으로 받고 칸마다 길이를 정하세요. 주문 번호처럼 셀 수 있는 값은 도구 결과에서 코드로 채워요. 쪽지 옆에는 대화 원문을 접어서 붙여 둬요. "${DELEGATION.title.ko}" 레슨의 맡긴 글처럼, 받는 쪽은 여기 적히지 않은 것을 몰라요.`,
      `Get the note as structured output and cap the length of each field. Fill in values like the order number from the tool results, in code. Attach the full chat next to the note, folded. As with the handoff in "${DELEGATION.title.en}," whoever receives it doesn't know what isn't written there.`,
    ),
    changes: [
      T('- 표: 넘기는 신호 넷', '- Table: four handoff signals'),
      T('+ 문서: 넘김 쪽지', '+ Document: handoff note'),
      T(`~ 지표 칩: 건당 비용 ${NOTED.cost}달러`, `~ Metric chip: $${NOTED.cost} per inquiry`),
    ],
    metrics: chips({ w: NOTED }),
    scene: { entities: stage({ built: 3, cards: { note: noteDoc } }), ...sorted({ key: 's6', dots: dotsOf(NOTED) }) },
  },
  {
    short: T('다시 온 문의', 'Inquiries that come back'),
    chapter: 'problem',
    title: T('챗봇에서 끝난 대화가 모두 풀린 것은 아니에요', "A chat that ended with the chatbot isn't always solved"),
    body: [
      T(
        `쪽지까지 켜고 한 주를 더 지켜봤어요. 챗봇에서 끝난 대화 ${ended(NOW)}개 가운데 ${NOW.back}개는 같은 고객이 같은 일로 며칠 안에 다시 물어왔어요. 읽어 보니 챗봇의 답이 틀렸거나 반만 맞았어요. 고객이 답을 믿고 대화를 닫아서, 신호 넷에는 하나도 걸리지 않았어요.`,
        `With the notes on, the owner watched one more week. Of the ${ended(NOW)} chats that ended with the chatbot, ${NOW.back} came back within days, the same customer with the same problem. The chatbot's answers had been wrong or only half right. The customer trusted the answer and closed the chat, so none of the four signals fired.`,
      ),
      T(
        `지금까지의 해결률은 끝난 대화를 모두 푼 것으로 셌던 수예요. 이 ${NOW.back}개를 빼면 푼 문의는 ${ended(NOW) - NOW.back}개, 해결률은 ${NOW.solvedShare}%예요. 다시 온 문의는 새 문의로 세지 않고, 넘김 비율은 처음 왔을 때 넘긴 것만 세서 ${NOW.handedShare}% 그대로예요. 표의 셋을 더하면 ${N}개, 곧 100%가 돼요.`,
        `Until now, every chat that ended had been counted as solved. Take away those ${NOW.back} and ${ended(NOW) - NOW.back} were solved, which is ${NOW.solvedShare}%. An inquiry that comes back isn't counted as a new one, and handed off counts only those passed on the first time, so it stays at ${NOW.handedShare}%. The three rows in the table add up to ${N}, or 100%.`,
      ),
      T(
        `다시 온 고객은 챗봇이 바로 상담원에게 이어 줘요. 그림의 빨간 점이 이 길을 가요. 상담원은 앞의 답부터 바로잡느라 하나에 ${LONG_MINUTES}분을 써요. 이 시간까지 넣으면 건당 비용은 ${NOW.cost}달러예요.`,
        `When a customer comes back, the chatbot connects them to our support team right away. The red dot in the picture takes that path. The team has to undo the earlier answer first, so each takes ${LONG_MINUTES} minutes. With that time included, cost per inquiry is $${NOW.cost}.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('넘기지 않은 몫을 해결률이라고 부르면, 틀린 답도 푼 것으로 세게 돼요.', 'If you call everything that wasn\'t handed off "solved," wrong answers count as solved too.'),
    },
    forBuilders: T(
      `다시 온 문의는 기간을 정해 세요. 같은 고객이 7일 안에 같은 주문이나 같은 갈래로 물으면 앞의 대화를 풀지 못한 것으로 되돌려요. 다시 묻지 않고 떠난 고객은 이 수에 잡히지 않으니, 끝난 대화에서 표본을 뽑아 "${GRADING.title.ko}" 레슨처럼 채점해 함께 보세요.`,
      `Give repeat contacts a time window. If the same customer asks about the same order or the same kind of thing within 7 days, mark the earlier chat as unsolved. Customers who leave without asking again never show up in this number, so also take a sample of finished chats and grade them, as in "${GRADING.title.en}."`,
    ),
    changes: [
      T(`+ 다시 온 문의(빨간 점 ${NOW.back / DOT}개): 고객 → 챗봇(넓은 화면에서만) → 상담원`, `+ Came back (${NOW.back / DOT} red dot): customer → chatbot (wide screens only) → support team`),
      T('- 문서: 넘김 쪽지', '- Document: handoff note'),
      T(`+ 표: 문의 ${N}개의 끝`, `+ Table: how the ${N} ended`),
      T(`~ 지표 칩: 해결률 ${NOW.solvedShare}%(나빠짐), 건당 비용 ${NOW.cost}달러`, `~ Metric chips: ${NOW.solvedShare}% solved (worse), $${NOW.cost} per inquiry`),
    ],
    metrics: chips({ w: NOW, bad: ['solved'] }),
    scene: { entities: stage({ built: 3, cards: { back: backCard } }), ...sorted({ key: 's7', dots: dotsOf(NOW) }) },
  },
  {
    short: T('넘기는 기준', 'When to hand off'),
    chapter: 'tradeoff',
    title: T('덜 넘겨도, 더 넘겨도 비용이 올라요', 'Hand off less or more, and the cost goes up'),
    body: [
      T(
        '그림 아래에서 넘기는 기준을 바꿔 보세요. 환불 한도는 가드레일이라 어느 기준에서나 넘어가고, 챗봇이 풀지 못한 문의는 모두 다시 온다고 두었어요.',
        "Change when to hand off below the picture. The refund limit is a guardrail, so those are handed off whichever you pick. We also suppose that every inquiry the chatbot fails to solve comes back.",
      ),
      T(
        `고객이 찾을 때만 넘기면 넘김 비율은 ${FEW.handedShare}%로 줄어요. 끝난 대화로 세면 해결률이 ${endedShare(FEW)}%라 가장 좋아 보이지만, 풀지 못한 ${STUCK}개에 답이 틀렸던 ${NOW.back}개까지 모두 ${FEW.back}개가 돌아와서 실제로는 ${FEW.solvedShare}%이고 비용은 ${FEW.cost}달러예요. 한 번만 막혀도, 곧 첫 답에 고객이 그게 아니라고만 해도 넘기면 두 번째에 풀렸을 ${LATER}개까지 상담원에게 가요. 해결률은 ${MANY.solvedShare}%로 떨어지고 비용은 ${MANY.cost}달러예요.`,
        `Hand off only when the customer asks, and the share handed off drops to ${FEW.handedShare}%. Count finished chats and it looks best, at ${endedShare(FEW)}% solved. But the ${STUCK} it couldn't solve come back along with the ${NOW.back} it got wrong, ${FEW.back} in all, so the real figure is ${FEW.solvedShare}%, at $${FEW.cost} each. Hand off at the first miss, as soon as the customer says the first answer isn't it, and ${LATER} that a second try would have solved go to our support team too. Solved falls to ${MANY.solvedShare}%, and the cost is $${MANY.cost}.`,
      ),
      T(
        `신호 넷은 그 사이에서 ${NOW.cost}달러로 가장 적게 들어요. 그래도 답이 틀렸던 ${NOW.back}개는 어느 기준에서나 다시 와요. 챗봇도 고객도 틀린 줄 모르고 끝낸 대화라, 넘기는 기준으로는 잡을 수 없어요.`,
        `The four signals sit in between and cost the least, $${NOW.cost}. Still, the ${NOW.back} it got wrong come back whichever you pick. Neither the chatbot nor the customer knew the answer was wrong, so no handoff rule can catch them.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('넘기지 않은 문의는 사라지지 않아요. 풀지 못했다면 더 긴 일이 되어 돌아오거나, 고객이 떠나요.', "An inquiry you don't hand off doesn't disappear. If it wasn't solved, it comes back as a longer job, or the customer leaves."),
    },
    forBuilders: T(
      '기준은 설정 값으로 빼 두고, 신호마다 넘긴 수와 상담원이 "넘길 만했어요"라고 표시한 몫을 함께 기록하세요. 어느 신호가 헛넘김을 만드는지 보이면 그 신호만 고칠 수 있어요. 상담원이 없는 밤에는 같은 기준으로 접수만 하고, 언제 답이 오는지 알려 줘요.',
      'Keep the rules in settings, and for each signal log how many it handed off and how many of those the support team marked as worth handing off. Once you see which signal hands off too much, you can fix that one alone. At night, when nobody is on duty, use the same rules to take a message and tell the customer when to expect an answer.',
    ),
    changes: [
      T(`+ 만져 보기: ${RULE_LABEL.ko}(처음 ${RULE_NAMES.signals.ko})`, `+ Try it: ${RULE_LABEL.en.toLowerCase()} (starts at ${RULE_NAMES.signals.en.toLowerCase()})`),
      T(`- 표: 문의 ${N}개의 끝`, `- Table: how the ${N} ended`),
      T('+ 표: 넘기는 기준', '+ Table: hand off'),
      T('~ 그림 · 표 · 지표 칩: 고른 기준을 따라요(나빠짐 표시 없음)', '~ Picture, table and metric chips: follow the rule you pick (no worse mark)'),
    ],
    metrics: ruleView(RULE_START).metrics,
    scene: ruleView(RULE_START).scene,
    control: { type: 'choice', id: 'rule', label: RULE_LABEL, options: RULES.map((value) => ({ value, label: RULE_NAMES[value] })), initial: RULE_START },
    view: ruleView,
  },
  {
    short: T('요구와 견주기', 'Against the requirements'),
    chapter: 'solution',
    title: T('요구 셋 가운데 둘을 지켰어요', 'Two of the three requirements are met'),
    body: [
      T(
        `1단계의 요구와 나란히 놓아 봐요. 넘김 비율 ${NOW.handedShare}%와 건당 비용 ${NOW.cost}달러는 지켰고, 해결률은 ${NOW.solvedShare}%라 ${TARGET.solved}% 요구가 깨졌어요. 다시 온 ${(NOW.back * 100) / N}%는 넘김 비율에 넣지 않은 대신 해결률에서 뺐어요. 상담원이 문의에 쓰는 시간은 한 주 ${ALL_STAFF.hours}시간에서 ${NOW.hours}시간으로, 비용은 ${fmt(ALL_STAFF.money)}달러에서 ${fmt(NOW.money)}달러로 줄었어요.`,
        `Put it next to the requirements from step 1. ${NOW.handedShare}% handed off and $${NOW.cost} per inquiry are both met. Solved is ${NOW.solvedShare}%, so the ${TARGET.solved}% requirement is broken. The ${(NOW.back * 100) / N}% that came back aren't in the handed-off share, but they do come out of solved. Time spent on inquiries went from ${ALL_STAFF.hours} hours a week to ${NOW.hours}, and the cost from $${fmt(ALL_STAFF.money)} to $${fmt(NOW.money)}.`,
      ),
      T(
        `모자란 만큼은 기준을 더 만져서가 아니라 답을 고쳐서 채워요. 먼저 다시 온 대화 ${NOW.back}개를 읽고 "${EVALS.title.ko}" 레슨처럼 평가 세트에 문항으로 더해요. 챗봇을 고칠 때마다 이 문항으로 다시 재면 무엇이 나아졌는지 보여요.`,
        `Better answers will close the gap, and more tuning of the handoff rule won't. First, read the ${NOW.back} chats that came back and add them to the eval set as items, as in "${EVALS.title.en}." Run those items after every change to see what got better.`,
      ),
      T(
        `그다음은 넘긴 문의예요. 안내를 못 찾은 ${SIGNALS.noNotes}개는 새로 써야 할 안내의 목록이에요. 써 넣으면 다음 주부터는 찾기로 풀릴 수 있으니, 해결률은 오르고 넘김 비율은 내려가요.`,
        `Next, look at the handoffs. The ${SIGNALS.noNotes} with no matching note are a list of notes to write. Once they're written, search can solve them from the next week on, so more get solved and fewer get handed off.`,
      ),
    ],
    forBuilders: T(
      '이 정산에는 챗봇을 만들고 안내를 고치는 사람의 시간이 없어요. 줄어든 한 주의 비용과 견주면 언제 본전이 되는지 나와요. 켤 때는 고객의 10%부터 시작하고, 해결률 · 다시 온 문의 · 상담원의 대기 줄을 보며 늘리세요. 넘김이 한꺼번에 몰리면 상담원이 병목이 되니, 줄이 길 때 고객에게 보일 글도 정해 둬요.',
      "This tally leaves out the time spent building the chatbot and keeping the notes current. Set that against the weekly savings to see when it pays off. Start with 10% of customers and grow while watching the solved rate, repeat contacts and the support team's queue. If handoffs arrive all at once, the team becomes the bottleneck, so decide what customers see when the queue is long.",
    ),
    changes: [
      T('- 만져 보기', '- Try it'),
      T('~ 모든 선: 흐름 없이', '~ All lines: nothing moving'),
      T('- 표: 넘기는 기준', '- Table: hand off'),
      T('+ 표: 요구와 지금(해결률만 깨짐)', '+ Table: needed and now (only solved is broken)'),
    ],
    metrics: chips({ w: NOW }),
    scene: { entities: stage({ built: 3, cards: { settle: settleCard } }), links: LINKS, flows: [] },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('고객 응대 챗봇 설계', 'Designing a support chatbot'),
    body: [
      T(
        '요구를 수로 적고, 들어온 문의를 답하는 데 필요한 것에 따라 나눴어요. 안내에 답이 있으면 찾기, 주문을 봐야 하면 도구, 나머지는 상담원이에요. 갈래가 부르지 않는 부품은 넣지 않았어요.',
        "We put the requirements in numbers and sorted the inquiries by what an answer needs. If it's in the notes, search. If it's in the order, tools. The rest go to our support team. Parts that no inquiry called for stayed out.",
      ),
      T(
        `언제 넘길지는 고객이 사람을 찾음, 환불 한도를 넘음, 안내를 못 찾음, 두 번 못 풂이라는 신호 넷으로 정했어요. 넘길 때는 쪽지를 보내 고객이 처음부터 다시 말하지 않게 해요. 다시 온 문의까지 세니 해결률은 ${NOW.solvedShare}%였고, 한 주를 꼬박 쓰던 상담원의 일은 ${NOW.hours}시간으로 줄었어요.`,
        `Four signals decide when to hand off: the customer asks for a person, a refund is over the limit, no note is found, or two tries fail. A note goes along, so the customer doesn't have to start over. Counting the inquiries that came back, ${NOW.solvedShare}% were solved, and what took a person's whole week now takes ${NOW.hours} hours.`,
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
            '지금 받는 문의 스무 개를 읽고 세 갈래로 나눠 보세요. 가장 큰 갈래가 먼저 만들 부품이에요.',
            'Read twenty inquiries you get today and sort them into the three kinds. The biggest one tells you which part to build first.',
          ),
        },
    changes: [T('- 표: 요구와 지금', '- Table: needed and now'), T('+ 표: 고객 응대 챗봇', '+ Table: the support chatbot')],
    metrics: chips({ w: NOW }),
    scene: { entities: stage({ built: 3, cards: { recap: recapCard } }), links: LINKS, flows: [] },
  },
]

export const supportBot: Lesson = {
  id: 'support-bot',
  title: T('고객 응대 챗봇 설계', 'Designing a support chatbot'),
  summary: T(
    '찾아 답하기와 도구, 상담원에게 넘기기를 한 제품으로 묶고, 언제 넘길지 신호로 정해 수로 견줘요.',
    'Combine search, tools and a support team, pick handoff signals, and compare results.',
  ),
  minutes: 11,
  level: 'advanced',
  track: 'builder',
  metrics: [
    { id: 'solved', label: SOLVED, icon: 'kept' },
    { id: 'handed', label: HANDED, icon: 'user' },
    { id: 'cost', label: T('건당 비용(견본)', 'Cost per inquiry'), icon: 'coins' },
  ],
  legend: ['prompt', 'bad'],
  legendNames: { prompt: T('문의 10개', '10 inquiries'), bad: T('다시 온 문의 10개', '10 that came back') },
  goals: [
    { text: T('문의를 답하는 데 필요한 것에 따라 갈래로 나눌 수 있어요', 'Sort inquiries by what an answer needs'), step: 2 },
    { text: T('어떤 부품을 넣고 어떤 부품을 뺄지 까닭을 말할 수 있어요', 'Say why each part is in or out'), step: 4 },
    { text: T('넘기는 때를 코드가 볼 수 있는 신호로 정할 수 있어요', 'Decide when to hand off by signals code can see'), step: 5 },
    { text: T('해결률에서 다시 온 문의를 빼는 까닭을 설명할 수 있어요', 'Explain why repeat inquiries come out of the solved rate'), step: 7 },
    { text: T('덜 넘기는 것과 더 넘기는 것의 비용을 견줄 수 있어요', 'Compare the cost of handing off less and more'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_38 = { NEXT_READY, FOUND, TOOLED, SIGNALED, NOTED, NOW, FEW, MANY, PLAN, STAFF_NAME: STAFF }
