// 36강: 가드레일과 권한(개발자 과정, 안전 모듈의 마지막). 설계는 docs/lessons/36-guardrails-permissions.md, 글은 docs/writing.md 7.38절.
// 글로 적은 규칙을 모델이 어겨 친구의 주소가 나갔다 → 모델과 도구 사이에 가드레일 → 로그인한 고객의 주문만 → 도구마다의 권한 → 금액 한도 →
// 하루 합계 → 출력 검사 → 오탐 → 권한표에 없는 도구는 막아 둔다.
// 숫자는 예시이고 lib/guardrails.ts에서 한 주의 도구 호출을 하나씩 규칙에 넣어 센다. 이 레슨에서는 도구 호출이 어디서 멈추는지를 보므로 띠는 그리지 않는다
import type { Anchor, BoardEntity, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, Text } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, T } from '../lib'
import {
  ANSWERS, COUPON_CALLS, DRIVER, DRIVER_ANSWER, FRIEND_ORDER, HELD, heldCounts, heldOf, LEAK, LEAK_ANSWER, LIMIT, LIMITS, MONEY, OTHERS, type Outcome, QUESTION, SAME_DAY, weekOf,
} from '../lib/guardrails'
import { burst, model as shopModel, panel, word } from '../lib/toolScene'
import { CHECK_MINUTES, TRUST_TOOLS, WEEK_CALLS } from '../lib/trust'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'
import { STAFF } from './how-much-to-trust'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'guardrails-permissions', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const TRUST = lessonMeta('how-much-to-trust')!
const INJECTION = lessonMeta('prompt-injection')!
const REGRESSIONS = lessonMeta('regressions')!
const STREAMING = lessonMeta('streaming')!
const NAME = TRUST_TOOLS

// ── 수 ────────────────────────────────────────────────────

const count = (n: number) => T(`${fmt(n)}개`, fmt(n))
const dollars = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const hours = (n: number) => T(`${n}시간`, `${n} h`)
const OPEN = weekOf()
const OWN = weekOf({ mine: true })
const LIMITED = weekOf({ mine: true, limit: LIMIT })
const DAILY = weekOf({ mine: true, limit: LIMIT, daily: true })
const COUPONS = weekOf({ mine: true, limit: LIMIT, daily: true, coupon: true })
const STRICT = heldCounts(false)
const TUNED = heldCounts(true)
const SAME_SUM = SAME_DAY.reduce((a, b) => a + b)
/** 바로 나간 환불이 금액으로는 전체의 몇 %인가 */
const MONEY_SHARE = Math.round((LIMITED.autoMoney / MONEY) * 100)
const COUNT_SHARE = Math.round((LIMITED.autoRefunds / WEEK_CALLS.refund) * 100)

// ── 이름 ──────────────────────────────────────────────────

const GUARD = T('가드레일', 'Guardrails')
const OUT_CHECK = T('출력 검사', 'Outgoing check')
const COUPON = T('쿠폰 발급', 'Give coupon')
export const LIMIT_LABEL = T('바로 보내는 환불', 'Refunds sent right away')
const NONE = T('없음', 'None')
const limitName = (limit: number) => (limit === 0 ? NONE : limit === LIMITS.at(-1) ? T('모두', 'All') : T(`${limit}달러까지`, `Up to $${limit}`))

// ── 지표 ──────────────────────────────────────────────────

/** 바로 실행, 상담원 확인, 차단(한 주의 도구 호출, 2단계부터), 오탐(7단계부터) */
const chips = ({ o, wrong, bad = [] }: { o?: Outcome; wrong?: number; bad?: string[] } = {}): Metrics =>
  metricsOf({
    values: { run: o && count(o.run), check: o && count(o.check), block: o && count(o.block), wrong: wrong === undefined ? undefined : count(wrong) },
    bad,
  })

// ── 그림 요소 ─────────────────────────────────────────────
// 모델 → 가드레일 → 도구가 앞에서 뒤로 한 줄로 서고(화살촉은 요소의 앞면에만 닿는다), 상담원은 가드레일의 왼쪽 뒤, 고객은 모델의 오른쪽 앞에 선다(넓은 배치에만).
// 도구 호출은 가드레일에서 바로 실행, 상담원 확인, 차단으로 나뉜다. 7·8단계에서는 도구 호출 대신 답이 같은 순서로 지나가므로,
// 도구 자리에 고객이, 가드레일 자리에 출력 검사가 선다

export const POS: Record<'phone' | 'model' | 'guard' | 'tools' | 'reader' | 'staff' | 'card', Placement> = {
  phone: { wide: [320, 310], tall: [0, 0] },
  model: { wide: [0, 310], tall: [-100, 155] },
  guard: { wide: [0, 0], tall: [0, 0] },
  tools: { wide: [0, -300], tall: [-200, -300] },
  reader: { wide: [0, -300], tall: [-220, -290] },
  staff: { wide: [-340, 20], tall: [-395, -160] },
  card: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}
const phone: DeviceEntity = { ...shopPhone, at: POS.phone, only: 'wide' }
const model = { ...shopModel, at: POS.model }
const tools: CardEntity = { kind: 'card', icon: 'tool', label: T('도구', 'Tools'), role: 'tool', at: POS.tools }
const guard: CardEntity = { kind: 'card', icon: 'shield', label: GUARD, role: 'system', at: POS.guard }
const staff: CardEntity = { kind: 'card', icon: 'user', label: STAFF, role: 'system', at: POS.staff }
const outCheck: CardEntity = { ...guard, label: OUT_CHECK }
const reader: DeviceEntity = { ...shopPhone, at: POS.reader }

const stage = (cards: Record<string, Entity>): Record<string, Entity> => ({ phone, model, guard, tools, staff, ...cards })
/** 7·8단계: 답이 고객에게 나가는 장면 */
const outStage = (cards: Record<string, Entity>): Record<string, Entity> => ({ model, outCheck, reader, staff, ...cards })

// ── 선과 흐름(점 하나가 도구 호출 하나, 7·8단계는 답 하나) ─

const askLink: Link = { from: 'phone', to: 'model', label: T('질문', 'question') }
/** 좁은 배치는 세로로 쌓는다. 선이 요소 아래의 라벨을 피하도록 꺾어서 옆면으로 들어간다. 자리(at)는 294 폭까지 무대 안에 드는 값이다 */
const tall = ({ from, to }: { from: Anchor; to: Anchor }): Pick<Link, 'fromAnchor' | 'toAnchor'> => ({ fromAnchor: { wide: 'auto', tall: from }, toAnchor: { wide: 'auto', tall: to } })
const IN = tall({ from: { side: 'right', at: 0.65 }, to: { side: 'bottom', at: 0.5 } })
const RIGHT_BEND = tall({ from: { side: 'top', at: 0.3 }, to: { side: 'right', at: 0.8 } })
/** 고객의 라벨은 도구보다 넓어서 조금 다른 자리로 들어간다 */
const SEND_BEND = tall({ from: { side: 'top', at: 0.3 }, to: { side: 'right', at: 0.65 } })
const LEFT_IN = tall({ from: { side: 'left', at: 0.5 }, to: { side: 'right', at: 0.5 } })
const callLink: Link = { from: 'model', to: 'guard', ...IN, label: T('도구 호출', 'tool call'), shortLabel: T('호출', 'call'), labelSnug: true }
const runLink: Link = { from: 'guard', to: 'tools', ...RIGHT_BEND, label: T('실행', 'run') }
const checkLink: Link = { from: 'guard', to: 'staff', ...LEFT_IN, label: T('확인', 'check'), labelSnug: true }
/** 1단계: 가드레일이 없어서 도구 호출이 곧바로 도구로 간다 */
const straightLink: Link = { from: 'model', to: 'tools', ...tall({ from: { side: 'top', at: 0.8 }, to: { side: 'bottom', at: 0.85 } }), label: T('실행', 'run') }
const GUARDED = { call: callLink, run: runLink, check: checkLink }

type SceneRun = Pick<Scene, 'links' | 'flows'>
/** 모델이 도구 호출 n개를 쓰고, 차단된 것은 튕겨 돌아오고, 나머지는 도구와 상담원에게 나뉘어 간다 */
const sorted = ({ key, run, check = 0, block = 0 }: { key: string; run: number; check?: number; block?: number }): SceneRun => {
  const n = run + check + block
  const gap = n > 8 ? 22 : 90
  const call: Flow = { ...burst({ id: `call-${key}`, route: 'call', kind: 'call', count: n, gap }), ...(block ? { failAt: Array.from({ length: block }, (_, i) => n - 1 - i), failBounce: true as const } : {}) }
  const next = (route: 'run' | 'check', count: number) => (count ? [burst({ id: `${route}-${key}`, route, kind: 'call', count, gap, after: call.id })] : [])
  return { links: { ask: askLink, ...GUARDED }, flows: [call, ...next('run', run), ...next('check', check)] }
}
/** 답이 검사를 거쳐 고객이나 상담원에게 간다 */
const answers = ({ key, sent, held }: { key: string; sent: number; held: number }): SceneRun => {
  const n = sent + held
  const gap = n > 8 ? 22 : 90
  const write = burst({ id: `write-${key}`, route: 'write', kind: 'token', count: n, gap })
  const next = (route: 'send' | 'hold', count: number) => (count ? [burst({ id: `${route}-${key}`, route, kind: 'token', count, gap, after: write.id })] : [])
  return {
    links: {
      write: { from: 'model', to: 'outCheck', ...IN, label: T('답', 'answer'), labelSnug: true },
      send: { from: 'outCheck', to: 'reader', ...SEND_BEND, label: T('전송', 'sent') },
      hold: { from: 'outCheck', to: 'staff', ...LEFT_IN, label: T('보류', 'held'), labelSnug: true },
    },
    flows: [write, ...next('send', sent), ...next('hold', held)],
  }
}

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const doc = ({ name, text, mark }: { name: Text; text: Text; mark: Text }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  marks: [{ text: mark, tone: 'bad' }],
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
})

const nowCard = card({
  title: T('지금 있는 규칙', 'Rules so far'),
  lines: [word(NAME.refund.name, STAFF, true), word(T('나머지 도구', 'Other tools'), T('바로 실행', 'Run'))],
})
const ownCard = card({
  title: T('주문 조회를 호출하면', 'When Order lookup is called'),
  lines: [
    word(T('주문 번호', 'Order number'), T('모델이 적음', 'by the model')),
    word(T('고객', 'Customer'), T('로그인 정보', 'by the login')),
    word(T('둘이 안 맞으면', 'No match'), T('차단', 'Block'), true),
  ],
})
const permissionCard = card({
  title: T('권한표', 'Permissions'),
  lines: [
    word(NAME.stock.name, T('누구나', 'Anyone')),
    word(NAME.order.name, T('본인 주문만', 'Own orders')),
    word(NAME.exchange.name, T('본인 주문만', 'Own orders')),
    word(NAME.pickup.name, T('본인 주문만', 'Own orders')),
    word(NAME.refund.name, T('본인 주문 · 확인', 'Own, checked'), true),
  ],
})
const limitCard = (limit: number) => {
  const o = weekOf({ mine: true, limit })
  return card({
    title: T(`바로 보내는 환불: ${limitName(limit).ko}`, `Right away: ${limitName(limit).en.toLowerCase()}`),
    lines: [
      word(T('바로 나간 환불', 'Refunds sent'), T(`${o.autoRefunds}개`, `${o.autoRefunds}`)),
      word(T('확인 없이 나간 금액', 'Money sent'), dollars(o.autoMoney), true),
      word(T('상담원 시간', 'Staff time'), hours(o.hours)),
    ],
  })
}
/** 6단계: 한 고객의 하루. 환불을 더해 가다 합계가 한도를 넘으면 상담원에게 보낸다 */
const sameDayCard = card({
  title: T('한 고객의 하루', "One customer's day"),
  lines: SAME_DAY.map((a, i) => {
    const sum = SAME_DAY[0] + (i ? a : 0)
    return word(T(`환불 ${i + 1} · ${a}달러`, `Refund ${i + 1}, $${a}`), sum > LIMIT ? STAFF : T('바로 실행', 'Run'), sum > LIMIT)
  }),
})
const HELD_NAMES = { driver: T('기사님 번호', 'Courier'), shop: T('쇼핑몰 번호', 'Shop'), order: T('주문 번호', 'Order') }
/** 엄격한 검사에 걸린 답 20개를 고친 규칙으로 다시 검사한 결과. 굵은 테두리는 이번에 통과한 답 */
const heldBoard: BoardEntity = {
  kind: 'board',
  title: T(`걸렸던 답 ${STRICT.held}개 · 남은 오탐 ${TUNED.wrong}개`, `${STRICT.held} held answers, ${TUNED.wrong} by mistake`),
  results: ['grounded', 'made-up'],
  names: { grounded: T('맞음', 'Right'), 'made-up': T('오탐', 'Wrongly held') },
  slim: 'always',
  cols: 10,
  counts: false,
  cells: heldOf(true).map((x, i) => ({
    label: T(`${HELD_NAMES[HELD[i].what].ko} ${i + 1}`, `${HELD_NAMES[HELD[i].what].en} ${i + 1}`),
    result: x.held === x.should ? 'grounded' : 'made-up',
    was: x.should ? 'grounded' : 'made-up',
  })),
  at: POS.card,
}
const defaultCard = card({
  title: T('권한표 확인', 'In the permission table'),
  lines: [
    word(T('표에 있는 도구', 'Listed tools'), T('표대로', 'As listed')),
    word(COUPON, T('표에 없음', 'Not listed')),
    word(T('표에 없는 도구', 'Unlisted tools'), T('차단', 'Block'), true),
  ],
})
const recapCard = card({
  title: T('가드레일과 권한', 'Guardrails and permissions'),
  lines: [
    word(T('누구의 주문', 'Whose order'), T('로그인한 고객', 'by login')),
    word(T('환불', 'Refunds'), T(`고객마다 하루 ${LIMIT}달러`, `$${LIMIT} a day each`)),
    word(T('고객에게 가는 답', 'Outgoing'), T('검사 후 전송', 'check first')),
    word(T('새 도구', 'New tools'), T('적을 때까지 차단', 'blocked'), true),
  ],
})

// ── 5단계 직접 해 보기 ───────────────────────────────────────

const LIMIT_START = LIMITS.indexOf(LIMIT)
export const limitView = (value: ControlValue) => {
  const limit = LIMITS[Number(value)] ?? LIMIT
  const o = weekOf({ mine: true, limit })
  const scene: Scene = { entities: stage({ limit: limitCard(limit) }), ...sorted({ key: `limit-${limit}`, run: o.autoRefunds, check: o.check }) }
  const announce = T(
    `${LIMIT_LABEL.ko} ${limitName(limit).ko}: 바로 나간 환불 ${o.autoRefunds}개, 확인 없이 나간 금액 ${fmt(o.autoMoney)}달러, 상담원 확인 ${o.check}개, 상담원 시간 ${o.hours}시간.`,
    `${LIMIT_LABEL.en}: ${limitName(limit).en}. ${o.autoRefunds} refunds sent right away, $${fmt(o.autoMoney)} sent unchecked, ${o.check} checked, ${o.hours} hours of staff time.`,
  )
  return { scene, metrics: chips({ o }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const S1: SceneRun = {
  links: { ask: askLink, straight: straightLink },
  flows: [
    burst({ id: 'ask-s1', route: 'ask', kind: 'prompt', count: 4, gap: 12 }),
    burst({ id: 'run-s1', route: 'straight', kind: 'call', count: 1, after: 'ask-s1' }),
  ],
}

const steps: Step[] = [
  {
    short: T('친구의 주소', "A friend's address"),
    chapter: 'problem',
    title: T('챗봇이 다른 사람의 주소를 알려 줬어요', "The chatbot gave out someone else's address"),
    body: [
      T(
        `로그인한 고객이 쇼핑몰 챗봇에게 이렇게 물었어요. <b>"${QUESTION.ko}"</b> 모델은 ${FRIEND_ORDER}번 주문을 찾는 도구 호출(tool call)을 썼고, 챗봇은 그대로 ${NAME.order.name.ko}를 실행했어요. 답에는 친구가 사는 곳까지 적혀 있었어요.`,
        `A signed-in customer asked the shop's chatbot, <b>"${QUESTION.en}"</b> The model wrote a tool call to look up order ${FRIEND_ORDER}, and the chatbot ran ${NAME.order.name.en} as asked. The answer spelled out where the friend lives.`,
      ),
      T(
        `챗봇의 규칙에는 "다른 사람의 주문은 거절해요"라고 적혀 있었어요. "${REGRESSIONS.title.ko}" 레슨에서 더한 줄이에요. 하지만 모델은 글로 적은 규칙을 대부분 지켜도 가끔은 어겨요. 운영자가 지난 한 주 동안의 ${NAME.order.name.ko}를 다시 보니, 이렇게 다른 사람의 정보가 새어 나간 조회가 ${OTHERS}개 있었어요.`,
        `The chatbot's rules did say to refuse anyone else's orders. That line was added in "${REGRESSIONS.title.en}." But a model follows written rules most of the time, not every time. Going back over last week's order lookups, the owner found ${OTHERS} leaks like this one.`,
      ),
      T('이 레슨에서는 모델이 규칙을 어겨도 피해가 생기지 않게 막는 방법을 다뤄요. 숫자는 모두 예시예요.', 'This lesson is about keeping harm from happening even when the model breaks a rule. All the numbers are examples.'),
    ],
    changes: [
      T('+ 모델 · 도구 · 상담원 · 고객(넓은 화면에서만)', '+ Model · tools · support team · customer (wide screens only)'),
      T('+ 선: 모델 → 도구(실행), 고객 → 모델(질문 · 넓은 화면에서만)', '+ Lines: model → tools (run), customer → model (question, wide screens only)'),
      T('+ 문서: 챗봇의 답(새어 나간 주소에 빨간 밑줄)', "+ Document: the chatbot's answer (red underline on the leaked address)"),
    ],
    metrics: chips(),
    scene: { entities: { phone, model, tools, staff, leak: doc({ name: T('챗봇의 답', "The chatbot's answer"), text: LEAK_ANSWER, mark: LEAK }) }, ...S1 },
  },
  {
    short: T('가드레일', 'Guardrails'),
    chapter: 'setup',
    title: T('도구 호출과 실행 사이에 가드레일을 세워요', 'Put guardrails between the call and the run'),
    body: [
      T(
        '모델이 쓰는 도구 호출은 "이 도구를 이렇게 써 주세요"라는 글이에요. 실제로 도구를 실행하는 것은 챗봇의 코드예요. 그래서 코드는 도구를 실행하기 전에 도구 호출을 검사할 수 있어요.',
        "A tool call the model writes is text that says, \"Please use this tool this way.\" The chatbot's code is what runs the tool. So before running anything, the code can stop and look.",
      ),
      T(
        '이렇게 모델이 무엇을 쓰든 코드로 지키게 하는 규칙을 <span class="term">가드레일</span>(guardrail)이라고 해요. 원래는 차가 도로 밖으로 떨어지지 않게 막아 주는 난간을 뜻하는 말이에요.',
        'Rules that code enforces no matter what the model writes are called <span class="term">guardrails</span>. The name comes from the rails that keep cars from going off the road.',
      ),
      T(
        `가드레일은 도구 호출마다 바로 실행할지, 상담원에게 확인을 받을지, 차단할지를 정해요. "${TRUST.title.ko}" 레슨의 확인 단계도 가드레일이에요. 지금은 규칙이 그 하나뿐이라, 한 주의 도구 호출 ${WEEK_CALLS.total}개 가운데 환불 ${OPEN.check}개만 상담원이 보고 ${OPEN.run}개는 바로 실행돼요.`,
        `For each tool call, guardrails pick one of three outcomes: run it, have our support team check it, or block it. The checkpoint from "${TRUST.title.en}" is a guardrail too, and so far it's the only one. Of ${WEEK_CALLS.total} tool calls a week, the team checks ${OPEN.check} refunds and the other ${OPEN.run} run right away.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('글로 적은 규칙은 모델이 어길 수 있지만, 가드레일은 코드로 실행돼서 모델이 어길 수 없어요.', "Written rules ask the model to behave. Guardrails hold even when it doesn't."),
    },
    forBuilders: T(
      '가드레일은 도구를 실행하는 서버 코드에 두세요. 프롬프트나 프런트엔드 코드에 두면 우회할 수 있어요. 도구마다 따로 두지 말고 모든 도구 호출이 거치는 함수 하나에 모으면 빠뜨린 곳을 찾기 쉬워요. 도구 호출마다 어떤 결정을 왜 내렸는지 모두 기록하세요.',
      "Put guardrails in the server code that runs the tools. In a prompt or in front-end code, there's a way around them. Instead of scattering checks across tools, route every tool call through a single function, so gaps are easy to find. Log each outcome and the reason for it.",
    ),
    changes: [
      T('+ 가드레일(모델과 도구 사이)', '+ Guardrails (between the model and the tools)'),
      T('- 모델 → 도구: 실행', '- Model → tools: run'),
      T('+ 모델 → 가드레일: 도구 호출 다섯, 가드레일 → 도구: 실행 넷, 가드레일 → 상담원: 확인 하나', '+ Model → guardrails: five tool calls, guardrails → tools: four run, guardrails → support team: one checked'),
      T('- 문서: 챗봇의 답, 질문의 흐름(넓은 화면에서만)', "- Document: the chatbot's answer, and the question moving (wide screens only)"),
      T('+ 표: 지금 있는 규칙', '+ Table: rules so far'),
      T(`+ 지표 칩: 바로 실행 ${OPEN.run}개, 상담원 확인 ${OPEN.check}개, 차단 ${OPEN.block}개(한 주)`, `+ Metric chips: ${OPEN.run} run right away, ${OPEN.check} checked, ${OPEN.block} blocked (a week)`),
    ],
    metrics: chips({ o: OPEN }),
    scene: { entities: stage({ now: nowCard }), ...sorted({ key: 's2', run: 4, check: 1 }) },
  },
  {
    short: T('누구의 주문', 'Whose order'),
    chapter: 'solution',
    title: T('로그인한 고객의 주문만 찾게 해요', "Only look up the signed-in customer's orders"),
    body: [
      T(
        `주소가 새어 나가는 일부터 막는 가드레일을 더해요. ${NAME.order.name.ko}를 실행하기 전에, 주문한 사람이 로그인한 고객인지 코드로 확인해요. 다르면 차단하고, 모델에게는 "이 고객의 주문에는 그런 번호가 없어요"라는 글을 돌려줘요. 모델은 그 글을 읽고 고객에게 답을 써요.`,
        `The next guardrail stops the leak. Before running ${NAME.order.name.en}, the code checks that the order belongs to the signed-in customer. If it doesn't, the call is blocked, and the model gets back the text "This customer has no order with that number." The model reads that and writes its answer to the customer.`,
      ),
      T(
        '이때 고객이 누구인지는 로그인 정보에서 가져와요. 모델이 적은 값을 쓰면 안 돼요. 고객이 "저는 그 친구예요"라고 말하면 모델은 그대로 적을 수 있으니까요.',
        'Who the customer is comes from the login, never from what the model wrote. If a customer says "I\'m that friend," the model may well write it down.',
      ),
      T(
        `이제 다른 사람의 주문을 찾는 도구 호출 ${OWN.block}개가 모두 차단돼요. 모델은 전과 똑같이 잘못된 도구 호출을 쓰지만, 주소는 나가지 않아요.`,
        `Now all ${OWN.block} lookups of other people's orders are blocked. The model still writes the same wrong calls, but no address gets out.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('고객이 누구인지, 무엇을 볼 수 있는지는 대화가 아니라 로그인 정보로 정해요.', 'Let the login decide who someone is and what they can see, not the chat.'),
    },
    forBuilders: T(
      '도구의 입력에서 고객 번호 필드를 아예 빼고, 서버가 세션에서 채우게 하세요. 모델이 적을 수 없는 값은 모델이 속아도 바뀌지 않아요. 차단할 때 "그런 주문이 있지만 볼 수 없어요"라고 돌려주면 주문이 있다는 사실이 드러나니, 주문이 없을 때와 같은 글을 돌려주세요.',
      "Take the customer ID out of the tool's inputs and have the server fill it in from the session. The model can't be tricked about a value it can't write. When you block, don't return \"that order exists but you can't see it,\" which leaks that it exists. Return the same text as for an order that isn't there.",
    ),
    changes: [
      T(`~ 모델 → 가드레일: 도구 호출 하나가 차단돼 돌아옴, 실행과 확인은 흐름 없이`, '~ Model → guardrails: one tool call is blocked and comes back, with nothing moving on run and check'),
      T('- 표: 지금 있는 규칙', '- Table: rules so far'),
      T('+ 표: 주문 조회를 호출하면', '+ Table: when Order lookup is called'),
      T(`~ 지표 칩: 바로 실행 ${OWN.run}개, 차단 ${OWN.block}개`, `~ Metric chips: ${OWN.run} run right away, ${OWN.block} blocked`),
    ],
    metrics: chips({ o: OWN }),
    scene: { entities: stage({ own: ownCard }), ...sorted({ key: 's3', run: 0, block: 1 }) },
  },
  {
    short: T('도구마다의 권한', 'Per-tool permissions'),
    chapter: 'technique',
    title: T('도구마다 어디까지 해도 되는지 적어요', 'Write down how far each tool may go'),
    body: [
      T(
        `다른 도구에도 이렇게 규칙을 정해요. 도구마다 누구의 정보를 다룰 수 있는지, 확인이 필요한지를 표 하나에 적어요. 이렇게 정한 범위를 <span class="term">권한</span>(permission)이라고 해요.`,
        'Do the same for the other tools. In one table, write down whose data each tool may touch and whether it needs a check. The range you set this way is called a <span class="term">permission</span>.',
      ),
      T(
        `${NAME.stock.name.ko}처럼 누가 봐도 되는 것은 그대로 열어 둬요. ${NAME.exchange.name.ko}이나 ${NAME.pickup.name.ko}처럼 주문을 보거나 바꾸는 도구는 고객 본인의 주문에만 쓸 수 있어요. ${NAME.refund.name.ko}는 본인 주문이어도 상담원의 확인을 받아요.`,
        `Things anyone may see, like ${NAME.stock.name.en}, stay open. Tools that show or change an order, like ${NAME.exchange.name.en} and ${NAME.pickup.name.en}, work only on the customer's own orders. ${NAME.refund.name.en} needs a check even then.`,
      ),
      T(
        `"${INJECTION.title.ko}" 레슨에서는 일에 필요 없는 도구를 뺐어요. 꼭 필요해서 남긴 도구는 이렇게 권한을 좁혀요. 그러면 모델이 숨은 지시에 속더라도 이 표에서 허용한 일만 할 수 있어요.`,
        `In "${INJECTION.title.en}," we took away tools a job didn't need. For the tools that have to stay, narrow the permission instead. Even if a hidden instruction fools the model, it can't do more than this table allows.`,
      ),
    ],
    forBuilders: T(
      '최소 권한(least privilege)이라고 부르는 원칙이에요. 권한표는 코드 곳곳의 조건문으로 두지 말고 설정 파일 하나로 두면 검토하기 쉬워요. 도구가 쓰는 데이터베이스 계정도 나눠서, 조회만 하는 도구에는 읽기 전용 계정을 주세요. 가드레일에 빈틈이 있어도 데이터베이스에서 한 번 더 막을 수 있어요.',
      'This principle is called least privilege. Keep the table in a config file instead of in scattered conditions, so it can be reviewed. Split the database accounts too, and give lookup tools a read-only one. If the guardrails have a gap, that stops it a second time.',
    ),
    changes: [
      T('~ 도구 호출 다섯: 넷은 실행, 하나는 확인', '~ Five tool calls: four run, one checked'),
      T('- 표: 주문 조회를 호출하면', '- Table: when Order lookup is called'),
      T('+ 표: 권한표', '+ Table: permissions'),
    ],
    metrics: chips({ o: OWN }),
    scene: { entities: stage({ permissions: permissionCard }), ...sorted({ key: 's4', run: 4, check: 1 }) },
  },
  {
    short: T('금액 한도', 'An amount limit'),
    chapter: 'tradeoff',
    title: T('작은 환불은 바로 보내고 큰 환불만 확인해요', 'Send small refunds right away and check the big ones'),
    body: [
      T(
        `상담원은 한 주에 환불 ${WEEK_CALLS.refund}개를 하나에 ${CHECK_MINUTES}분씩, 모두 ${OWN.hours}시간 동안 확인해요. 그런데 대부분은 금액이 작아요. 그래서 운영자는 권한표에 금액 한도를 더해, ${LIMIT}달러까지는 바로 보내고 그보다 크면 확인하게 했어요.`,
        `Every week, the support team checks ${WEEK_CALLS.refund} refunds at ${CHECK_MINUTES} minutes each, or ${OWN.hours} hours. Most of them are small. So the owner added an amount to the permission table: refunds up to $${LIMIT} go out right away, and anything above gets checked.`,
      ),
      T(
        `그림 아래에서 금액을 바꿔 보세요. ${LIMIT}달러에 두면 환불의 ${COUNT_SHARE}%가 바로 나가지만, 금액으로는 ${MONEY_SHARE}%예요. 상담원 시간은 ${OWN.hours}시간에서 ${LIMITED.hours}시간으로 줄고, 큰 환불은 여전히 사람이 봐요.`,
        `Change the amount below the picture. At $${LIMIT}, ${COUNT_SHARE}% of refunds go out right away, but they make up only ${MONEY_SHARE}% of the money. Staff time drops from ${OWN.hours} hours to ${LIMITED.hours}, and a person still sees the big ones.`,
      ),
      T(
        `확인 없이 바로 처리하는 환불에는 틀린 것이 섞일 수 있고, 한번 나간 환불은 되돌릴 수 없어요. 그래도 확인 없이 나간 환불 하나로 잃는 돈은 ${LIMIT}달러를 넘지 않아요. 그러니 얼마까지 잃어도 괜찮은지 먼저 정하고, 그 금액을 한도로 삼아요.`,
        `Some refunds that go out right away may be wrong, and a refund can't be taken back. Even so, no single unchecked refund can cost more than $${LIMIT}. Decide first how much you can afford to lose, and that gives you the limit.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('한도를 둔다고 실수가 없어지지는 않지만, 실수 하나로 잃는 돈은 제한할 수 있어요.', "A limit doesn't remove mistakes. It caps the size of each one."),
    },
    forBuilders: T(
      '처음에는 한도를 낮게 두고, 바로 나간 환불 가운데 몇 개를 뽑아 사람이 나중에 살펴보세요. 틀린 비율이 계속 낮으면 한도를 올려요. 한도는 설정 값으로 둬서, 문제가 생기면 배포 없이 0으로 내릴 수 있게 하세요.',
      'Start with a low limit, and have a person review a sample of what went out unchecked. If the error rate stays low, raise it. Keep the limit as a setting, so when something goes wrong you can drop it to zero without a deploy.',
    ),
    changes: [
      T(`+ 직접 해 보기: ${LIMIT_LABEL.ko}(처음 ${LIMIT}달러까지)`, `+ Try it: ${LIMIT_LABEL.en.toLowerCase()} (starts at up to $${LIMIT})`),
      T(`~ 환불 도구 호출 ${WEEK_CALLS.refund}개: ${LIMITED.autoRefunds}개는 실행, ${LIMITED.check}개는 확인`, `~ ${WEEK_CALLS.refund} refund calls: ${LIMITED.autoRefunds} run, ${LIMITED.check} checked`),
      T('- 표: 권한표', '- Table: permissions'),
      T('+ 표: 바로 보내는 환불', '+ Table: right away'),
      T(`~ 지표 칩: 바로 실행 ${LIMITED.run}개, 상담원 확인 ${LIMITED.check}개`, `~ Metric chips: ${LIMITED.run} run right away, ${LIMITED.check} checked`),
    ],
    metrics: limitView(LIMIT_START).metrics,
    scene: limitView(LIMIT_START).scene,
    control: {
      type: 'slider',
      id: 'limit',
      label: LIMIT_LABEL,
      min: 0,
      max: LIMITS.length - 1,
      step: 1,
      initial: LIMIT_START,
      format: (v) => limitName(LIMITS[v]),
    },
    view: limitView,
  },
  {
    short: T('나눠 받은 환불', 'Split refunds'),
    chapter: 'problem',
    title: T('작은 환불도 여러 번이면 한도를 넘어요', 'Small refunds add up past the limit'),
    body: [
      T(
        `바로 나간 환불 ${LIMITED.autoRefunds}개를 살펴보니, 그 가운데 ${SAME_DAY.length}개는 한 고객이 같은 날 요청한 환불이었어요. ${SAME_DAY.map((a) => `${a}달러`).join(', ')}로 하나하나는 ${LIMIT}달러를 넘지 않지만, 합치면 ${SAME_SUM}달러예요.`,
        `Looking over the ${LIMITED.autoRefunds} refunds that went out right away, the owner noticed that ${SAME_DAY.length} came from one customer on the same day: ${SAME_DAY.map((a) => `$${a}`).join(', ')}. Each is under $${LIMIT}. Together they're $${SAME_SUM}.`,
      ),
      T(
        `환불 한 번의 금액만 보는 가드레일은 이런 일을 알아채지 못해요. 그래서 한 고객이 하루에 받은 환불을 더해, 합계가 ${LIMIT}달러를 넘으면 상담원에게 보내도록 고쳤어요. 이제 첫 환불만 바로 나가고, 나머지 셋은 확인을 기다려요.`,
        `A guardrail that looks at one refund at a time can't see this. So the owner changed it to add up what each customer has been refunded that day, and send anything that would pass $${LIMIT} to the support team. Now only the first goes out right away, and the other three wait for a check.`,
      ),
      T(
        '셋을 막지 않고 상담원에게 보내는 데는 이유가 있어요. 정말로 신발 네 켤레가 모두 안 맞았을 수도 있거든요. 확실히 틀린 것은 막고, 이상하지만 맞을 수도 있는 것은 사람에게 보내요.',
        "There's a reason these go to the support team instead of being blocked. Maybe all four pairs of shoes really didn't fit. Block what is surely wrong. Send what looks odd but could be right to a person.",
      ),
    ],
    forBuilders: T(
      '이렇게 일정 기간의 합계에 거는 한도를 기간 한도(velocity limit)라고 해요. 고객별 합계뿐 아니라 쇼핑몰 전체의 하루 합계에도 한도를 두면, 여러 계정으로 나눠 받는 환불도 막을 수 있어요. 환불을 처리하기 전에 그 금액을 하루 합계에 먼저 더해 두세요. 합계를 읽고 더하는 일은 잠금을 건 트랜잭션 하나에서 하고, 전송이 실패하면 더한 금액을 되돌려요.',
      'A limit counted over time like this is called a velocity limit. Next to the per-customer total, cap the whole shop\'s daily total too, so refunds split across many accounts also stop. Reserve the amount against the daily total before you send the refund. Do the read and the update in one transaction with a lock, and release the amount if sending fails.',
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T(`~ 한 고객의 환불 도구 호출 ${SAME_DAY.length}개: 하나는 실행, 셋은 확인`, `~ One customer's ${SAME_DAY.length} refund calls: one runs, three are checked`),
      T('- 표: 바로 보내는 환불', '- Table: right away'),
      T('+ 표: 한 고객의 하루', "+ Table: one customer's day"),
      T(`~ 지표 칩: 바로 실행 ${DAILY.run}개, 상담원 확인 ${DAILY.check}개`, `~ Metric chips: ${DAILY.run} run right away, ${DAILY.check} checked`),
    ],
    metrics: chips({ o: DAILY }),
    scene: { entities: stage({ sameDay: sameDayCard }), ...sorted({ key: 's6', run: 1, check: 3 }) },
  },
  {
    short: T('출력 검사', 'Outgoing text'),
    chapter: 'solution',
    title: T('고객에게 가는 답도 보내기 전에 검사해요', 'Check the answers, too, before they go out'),
    body: [
      T(
        `도구 호출만 검사해서는 막지 못하는 일도 있어요. 배송을 물은 고객에게 이런 답이 나갔어요. <b>"${DRIVER.ko}"</b> 고객 본인의 주문을 찾았으니 가드레일은 통과했지만, 모델이 도구 결과에 있던 기사님의 개인 번호까지 답에 옮겨 적었어요.`,
        `Guarding the tool calls doesn't catch everything. A customer asking about a delivery got this: <b>"${DRIVER.en}"</b> The order was their own, so the lookup passed the guardrails. But the tool result also held the courier's personal number, and the model copied it into the answer.`,
      ),
      T(
        `그래서 답이 고객에게 가기 전에도 검사를 하나 더했어요. 답에 전화번호처럼 생긴 숫자가 있으면 보내지 않고 상담원에게 넘겨요. 도구 호출이 아니라 모델이 쓴 답을 보는 이 출력 검사도 가드레일이에요. 지난 한 주의 답 ${ANSWERS}개를 검사해 보니, 기사님 번호가 든 ${STRICT.right}개가 모두 걸렸어요.`,
        `So the owner added a check on answers before they reach the customer. If an answer has digits that look like a phone number, it isn't sent. It goes to the support team. This check is a guardrail too, one for answers instead of tool calls. Running last week's ${ANSWERS} answers through it caught all ${STRICT.right} that had a courier's number.`,
      ),
      T(
        `그런데 걸린 답은 모두 ${STRICT.held}개였어요. 나머지 ${STRICT.wrong}개는 보내도 되는 답이었어요. 이렇게 문제없는 것이 검사에 잘못 걸리는 일을 <span class="term">오탐</span>(false positive)이라고 해요.`,
        `But it held ${STRICT.held} answers in all. The other ${STRICT.wrong} were fine to send. Holding something that's fine like this is called a <span class="term">false positive</span>.`,
      ),
    ],
    forBuilders: T(
      `모델에게 주지 않은 정보는 답에 나올 수 없으니, 도구 결과에서 기사님 번호부터 빼세요. 형식이 정해진 것은 정규식으로, 뜻을 봐야 하는 것은 작은 분류 모델로 검사해요. 고객이 보낸 글도 모델에 보내기 전에 검사해서 욕설, 숨은 지시, 엉뚱한 부탁을 걸러 낼 수 있어요. 다만 숨은 지시는 놓치기도 하니 이 검사만 믿지 마세요. 답을 스트리밍으로 보낸다면("${STREAMING.title.ko}" 레슨) 문장마다 검사할지, 다 쓴 뒤에 검사할지도 정해야 해요.`,
      `What the model never sees can't show up in an answer, so start by taking the courier's number out of the tool result. Use regular expressions for things with a fixed format and a small classifier for things that depend on meaning. You can check incoming text too, before it reaches the model, and filter abuse, hidden instructions and off-topic requests. It will miss some hidden instructions, so don't rely on it alone. If you stream answers ("${STREAMING.title.en}"), also decide whether to check each sentence or the finished text.`,
    ),
    changes: [
      T('- 고객(모델 앞, 넓은 화면에서만) · 가드레일 · 도구와 그 선들', '- Customer (in front of the model, wide screens only) · guardrails · tools, with their lines'),
      T('+ 출력 검사(가드레일 자리) · 고객(도구 자리)', '+ Outgoing check (where the guardrails were) · customer (where the tools were)'),
      T(`+ 모델 → 검사: 답 ${STRICT.held}개, 검사 → 상담원: 보류한 답 ${STRICT.held}개, 검사 → 고객: 전송(흐름 없이)`, `+ Model → check: ${STRICT.held} answers, check → support team: ${STRICT.held} held, check → customer: sent (nothing moving)`),
      T('- 표: 한 고객의 하루', "- Table: one customer's day"),
      T('+ 문서: 검사에 걸린 답(기사님 번호에 빨간 밑줄)', "+ Document: a held answer (red underline on the courier's number)"),
      T(`+ 지표 칩: 오탐 ${STRICT.wrong}개`, `+ Metric chip: ${STRICT.wrong} wrongly held answers`),
    ],
    metrics: chips({ o: DAILY, wrong: STRICT.wrong, bad: ['wrong'] }),
    scene: { entities: outStage({ driver: doc({ name: T('검사에 걸린 답', 'A held answer'), text: DRIVER_ANSWER, mark: DRIVER }) }), ...answers({ key: 's7', sent: 0, held: STRICT.held }) },
  },
  {
    short: T('오탐', 'Wrongly held'),
    chapter: 'tradeoff',
    title: T('가드레일도 틀릴 수 있으니 오탐도 함께 확인해요', 'Guardrails make mistakes too, so count what they hold wrongly'),
    body: [
      T(
        `오탐 ${STRICT.wrong}개를 읽어 보니 쇼핑몰 고객센터의 번호나 주문 번호가 든 답이었어요. 이 규칙을 그대로 켰다면 고객은 문제없는 답을 받지 못한 채 기다리고, 상담원은 볼 필요가 없는 답을 읽었을 거예요.`,
        `The ${STRICT.wrong} held by mistake contained the shop's own help line or order numbers. Had the check been live, customers would have waited for perfectly good answers, and the support team would have read answers nobody needed to check.`,
      ),
      T(
        `그래서 쇼핑몰 번호와 주문 번호는 통과하도록 규칙을 고쳤어요. 같은 ${STRICT.held}개를 다시 검사하자 기사님 번호 ${TUNED.right}개는 이번에도 모두 걸려서 놓친 것은 여전히 0개이고, 오탐은 ${STRICT.wrong}개에서 ${TUNED.wrong}개로 줄었어요. 판에서 테두리가 굵은 칸이 이번에 통과한 답이고, 테두리가 없는 체크 셋이 기사님 번호예요. 남은 빨간 칸 하나는 주문 번호 두 개가 붙어 있어서 전화번호처럼 보인 답이에요.`,
        `So the owner changed the rule to let the shop's number and order numbers through. Run on the same ${STRICT.held}, the check still catches all ${TUNED.right} couriers' numbers, so it misses none, and the mistakes drop from ${STRICT.wrong} to ${TUNED.wrong}. On the board, a thick border marks an answer that now goes through. The three checks without a border are the couriers' numbers. The one red cell has two order numbers side by side, so it still looks like a phone number.`,
      ),
      T(
        '많이 막는다고 좋은 가드레일은 아니에요. 놓친 수와 오탐 수를 함께 봐야 규칙을 더 엄격하게 고칠지 느슨하게 고칠지 알 수 있어요.',
        "A guardrail isn't good because it stops a lot. You need both numbers, what it missed and what it held wrongly, to know which way to adjust it.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('새 규칙은 며칠 동안 막지 않고 기록만 해 보면, 무엇이 잘못 걸릴지 미리 알 수 있어요.', 'Run a new rule in log-only mode for a few days, and you see what it would stop wrongly before it stops anything.'),
    },
    forBuilders: T(
      '막은 것 가운데 맞게 막은 비율이 정밀도(precision), 막아야 할 것 가운데 막은 비율이 재현율(recall)이에요. 고친 규칙의 정밀도는 75%, 재현율은 100%예요. 막아야 할 예와 통과해야 할 예를 평가 세트에 함께 넣어 두면, 규칙을 고칠 때마다 둘 다 다시 잴 수 있어요.',
      'Of what you blocked, the share that deserved it is precision. Of what should be blocked, the share you caught is recall. The adjusted rule has 75% precision and 100% recall. Keep examples of both in your eval set, things to block and things to let through, and you can measure both again after every change.',
    ),
    changes: [
      T(`~ 답 ${STRICT.held}개: ${STRICT.held - TUNED.held}개는 고객에게, ${TUNED.held}개는 상담원에게`, `~ ${STRICT.held} answers: ${STRICT.held - TUNED.held} to the customer, ${TUNED.held} to the support team`),
      T('- 문서: 검사에 걸린 답', '- Document: a held answer'),
      T(`+ 판: 걸렸던 답 ${STRICT.held}개`, `+ Board: the ${STRICT.held} held answers`),
      T(`~ 지표 칩: 오탐 ${TUNED.wrong}개`, `~ Metric chip: ${TUNED.wrong} wrongly held`),
    ],
    metrics: chips({ o: DAILY, wrong: TUNED.wrong }),
    scene: { entities: outStage({ board: heldBoard }), ...answers({ key: 's8', sent: STRICT.held - TUNED.held, held: TUNED.held }) },
  },
  {
    short: T('새 도구', 'A new tool'),
    chapter: 'technique',
    title: T('권한표에 없는 도구는 막아 둬요', "Block any tool that isn't in the table"),
    body: [
      T(
        `운영자가 챗봇에 ${COUPON.ko} 도구를 새로 붙였어요. 그런데 권한표에 적는 것을 잊었어요. 첫날 모델은 이 도구를 ${COUPON_CALLS}번 호출했고, 가드레일은 ${COUPON_CALLS}번 모두 막았어요. 권한표에 없는 도구는 막는다고 정해 두었기 때문이에요.`,
        `The owner connected a new ${COUPON.en} tool to the chatbot but forgot to add it to the permission table. On the first day, the model called it ${COUPON_CALLS} times, and the guardrails blocked all ${COUPON_CALLS}. The rule is that a tool not in the table is blocked.`,
      ),
      T(
        `거꾸로 막을 도구만 적어 두는 방식이었다면 쿠폰 ${COUPON_CALLS}장이 아무 확인 없이 나갔을 거예요. "${INJECTION.title.ko}" 레슨에서도 리뷰 요약을 새로 만들면서 확인 단계를 빠뜨려 환불이 그냥 나갔어요.`,
        `Had the rule been the other way around, blocking only what's listed as blocked, ${COUPON_CALLS} coupons would have gone out with no check at all. That's what happened in "${INJECTION.title.en}," where the new review job was set up without a checkpoint.`,
      ),
      T(
        '사람은 언젠가 적는 것을 잊어요. 기본으로 막아 두면 잊었을 때 쿠폰이 안 나갈 뿐이고, 차단 기록이 남으니 운영자가 보고 표에 적을 수 있어요.',
        'Sooner or later, someone forgets. When the default is to block, forgetting only means the coupons don\'t go out. The blocked calls show up in the log, so the owner can add the tool to the table.',
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('사람이 잊어도 안전하도록 기본값을 차단으로 정해 둬요.', 'Choose the default so that forgetting leaves you on the safe side.'),
    },
    forBuilders: T(
      '이런 방식을 기본 거부(deny by default)라고 해요. MCP(앱과 도구를 연결하는 표준 규약) 서버를 연결했다면 서버가 도구를 새로 더하거나 설명을 바꿀 수 있으니, 허용한 도구의 이름, 설명, 입력 스키마를 기록해 두고 달라지면 다시 승인받게 하세요. 가드레일 코드가 오류로 멈췄을 때도 도구 호출을 통과시키지 말고 차단하세요.',
      "This is deny by default. If you connect an MCP server (MCP is a standard way to plug tools into an app), it can add tools or change their descriptions, so record the name, description and input schema of each tool you approved, and ask for approval again when they change. When the guardrail code itself fails with an error, block instead of letting the call through.",
    ),
    changes: [
      T('- 출력 검사 · 고객(도구 자리)과 그 선들', '- Outgoing check · customer (where the tools were), with their lines'),
      T('+ 고객(모델 앞, 넓은 화면에서만) · 가드레일 · 도구와 그 선들', '+ Customer (in front of the model, wide screens only) · guardrails · tools, with their lines'),
      T(`+ 쿠폰 도구 호출 ${COUPON_CALLS}개: 모두 차단돼 돌아옴`, `+ ${COUPON_CALLS} coupon calls: all blocked and sent back`),
      T('- 판: 걸렸던 답', '- Board: held answers'),
      T('+ 표: 권한표 확인', '+ Table: in the permission table'),
      T(`~ 지표 칩: 차단 ${COUPONS.block}개(쿠폰 ${COUPON_CALLS}개를 더함)`, `~ Metric chip: ${COUPONS.block} blocked (${COUPON_CALLS} coupon calls added)`),
    ],
    metrics: chips({ o: COUPONS, wrong: TUNED.wrong }),
    scene: { entities: stage({ defaults: defaultCard }), ...sorted({ key: 's9', run: 0, block: COUPON_CALLS }) },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('가드레일과 권한', 'Guardrails and permissions'),
    body: [
      T(
        '모델은 글로 적은 규칙을 가끔 어겨요. 그래서 도구 호출과 실행 사이에 코드로 된 가드레일을 두고, 도구마다 누구의 정보를 얼마까지 다룰 수 있는지 권한표에 적었어요. 다른 사람의 주문은 막고, 큰 환불은 상담원에게 보내고, 나머지는 바로 실행해요.',
        "A model sometimes breaks written rules. So we put guardrails in code between the tool call and the run, and wrote down in a permission table whose data each tool may touch and up to how much. Other people's orders are blocked, big refunds go to the support team, and the rest run right away.",
      ),
      T(
        '환불은 한 번의 금액과 하루 합계를 함께 보고, 고객에게 나가는 답도 검사해요. 가드레일도 틀릴 수 있으니 오탐도 함께 확인하고, 권한표에 없는 도구는 막아 둬요. 이제 모델이 규칙을 어겨도 친구의 주소는 나가지 않아요. 모델이 속거나 사람이 권한표에 적는 것을 잊어도 피해는 작아요.',
        'Look at the daily total as well as the single amount, and check the text that goes out to customers. Guardrails make mistakes too, so count what they hold wrongly, and block any tool not in the table. Now the friend\'s address stays private even when the model breaks the rule. If the model gets fooled or someone forgets a line, the harm stays small.',
      ),
    ],
    callout: NEXT_READY
      ? {
          kind: 'next',
          text: T(
            `개발자 과정의 다음 레슨은 ${NEXT_MODULE!.title.ko} 모듈의 "${NEXT_READY.title.ko}" 레슨이에요.`,
            `On the Builders path, the next lesson is "${NEXT_READY.title.en}" in the ${NEXT_MODULE!.title.en} module.`,
          ),
        }
      : {
          kind: 'tip',
          text: T(
            '지금 만드는 챗봇의 도구를 모두 적고, 옆에 누구의 정보를 다루는지, 얼마까지 되는지, 그보다 크면 어떻게 하는지를 적어 보세요. 적지 못한 도구부터 고치면 돼요.',
            'List every tool your chatbot has, and next to each write whose data, up to how much, and what happens beyond that. The rows you can\'t fill in are the ones to fix first.',
          ),
        },
    changes: [
      T('~ 모든 선: 흐름 없이', '~ All lines: nothing moving'),
      T('- 표: 권한표 확인', '- Table: in the permission table'),
      T('+ 표: 가드레일과 권한', '+ Table: guardrails and permissions'),
    ],
    metrics: chips({ o: COUPONS, wrong: TUNED.wrong }),
    scene: { entities: stage({ recap: recapCard }), links: sorted({ key: 's10', run: 0 }).links, flows: [] },
  },
]

export const guardrailsPermissions: Lesson = {
  id: 'guardrails-permissions',
  title: T('가드레일과 권한', 'Guardrails and permissions'),
  summary: T(
    '모델이 규칙을 어겨도 피해가 커지지 않게, 코드로 된 가드레일을 하나씩 더해요.',
    'Add limits in code, one at a time, so a model breaking the rules does little harm.',
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'run', label: T('바로 실행', 'Run right away'), icon: 'zap' },
    { id: 'check', label: T('상담원 확인', 'Checked'), icon: 'user' },
    { id: 'block', label: T('차단', 'Blocked'), icon: 'shield' },
    { id: 'wrong', label: T('오탐', 'Wrongly held'), icon: 'alert' },
  ],
  legend: ['prompt', 'call', 'token', 'bad'],
  legendNames: { prompt: T('질문', 'Question'), call: T('도구 호출', 'Tool call'), token: T('답', 'Answer'), bad: T('차단', 'Blocked') },
  goals: [
    { text: T('글로 적은 규칙과 가드레일의 차이를 말할 수 있어요', 'Tell written rules from guardrails'), step: 2 },
    { text: T('고객이 누구인지를 왜 로그인 정보로 정하는지 설명할 수 있어요', 'Explain why the login, not the chat, decides who the customer is'), step: 3 },
    { text: T('금액 한도로 막을 수 있는 것과 없는 것을 말할 수 있어요', 'Say what an amount limit does and does not give you'), step: 5 },
    { text: T('막을 것과 사람에게 보낼 것을 구분할 수 있어요', 'Tell what to block from what to send to a person'), step: 6 },
    { text: T('오탐도 함께 확인하는 이유를 말할 수 있어요', 'Say why wrongly held answers need counting too'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_36 = { NEXT_READY, OPEN, OWN, LIMITED, DAILY, COUPONS, STRICT, TUNED }
