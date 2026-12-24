// 34강: 한도·재시도·모니터링(개발자 과정, 운영 모듈의 마지막). 설계는 docs/lessons/34-limits-retries-observability.md, 글은 docs/writing.md 7.36절.
// 할인 첫 1분에 절반이 거절된다 → 모델의 한도 → 바로 다시 보내면 거절만 는다 → 간격을 늘리며 기다렸다 보낸다 → 늦은 답은 1분이 넘는다 →
// 대체 모델 → 그래도 넘치면 → 숫자는 좋은데 답 하나가 이상하다 → 질문 하나의 기록을 펼친다.
// 숫자는 예시이고 lib/limits.ts에서 요청을 하나씩 시뮬레이션해 센다. 그림은 고객 → 챗봇 → 모델 둘이고, 거절은 모델에서 튕겨 돌아오는 빨간 점으로 그린다
import type { BarsEntity, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StackEntity, Text, TimelineEntity } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, s1, T } from '../lib'
import {
  ANSWER_SECONDS, AT_ONCE, BACKUP, LIMIT, LIMIT_PER_MINUTE, NONE, NOW_TRIES, type Outcome, RATE, RATES, REQUESTS, run, SHORT_WAITS, spreadOf, TRACE, WAITING, WAITS,
} from '../lib/limits'
import { burst, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'limits-retries-observability', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const NAPKIN = lessonMeta('napkin-math')!
const CHOOSING = lessonMeta('choosing-models')!
const TRUST = lessonMeta('how-much-to-trust')!
const SHARE = lessonMeta('what-not-to-share')!

// ── 수 ────────────────────────────────────────────────────

const whole = (n: number) => Math.round(n)
/** 짧은 시간은 1.2초, 긴 시간은 78초처럼 적는다 */
const span = (n: number) => (n < 10 ? s1(n) : fmt(whole(n)))
const secs = (n: number) => T(`${span(n)}초`, `${span(n)} s`)
const pct = (n: number) => T(`${n}%`, `${n}%`)
const count = (n: number) => T(`${fmt(n)}개`, fmt(n))
const times = (n: number) => T(`${fmt(n)}번`, fmt(n))
const LATE = spreadOf(WAITING).at(-1)!
/** 두 모델의 한도를 합친 것 */
const BOTH = LIMIT * 2
const OVER = run({ rate: 15, backup: true, waits: SHORT_WAITS })
/** 같은 15개를 4단계처럼 오래 기다려 받으면 */
const PATIENT = run({ rate: 15, backup: true, waits: WAITS })

// ── 이름 ──────────────────────────────────────────────────

const BOT = T('챗봇', 'Chatbot')
const MAIN = T('큰 모델', 'Big model')
const SPARE = T('대체 모델', 'Backup model')
const RATE_LABEL = T('1초에 오는 요청', 'Requests a second')
/** 칩과 5단계 표가 함께 쓰는 이름 */
const MOST = T('답의 95%까지', '95% of answers within')

// ── 지표 ──────────────────────────────────────────────────

/** 거절, 재시도, 답을 받음, 답의 95%까지. 시간은 5단계에서 뜻을 설명한 뒤에 나온다. 나쁨 톤은 그 단계의 문제에만 쓴다 */
const chips = ({ o, late = true, bad = [] }: { o: Outcome; late?: boolean; bad?: string[] }): Metrics =>
  metricsOf({
    values: { rejected: times(o.rejected), resent: times(o.resent), rate: pct(o.rate), late: late ? secs(o.p95) : undefined },
    bad,
  })

// ── 그림 요소 ─────────────────────────────────────────────
// "모델 고르기" 레슨과 같은 배치다. 챗봇이 앞에 서고 두 모델이 뒤쪽 양옆에 선다. 좁은 배치에는 넷이 다 들어가지 않아서 고객은 넓은 배치에만 선다.
// 거절하는 쪽은 모델이고 다시 보내는 쪽은 챗봇이므로, 한도는 따로 요소로 세우지 않고 큰 모델의 배지로 단다

export const POS: Record<'phone' | 'bot' | 'backup' | 'main' | 'card', Placement> = {
  phone: { wide: [-120, 300], tall: [160, 160] },
  bot: { wide: [40, 220], tall: [160, 160] },
  backup: { wide: [20, -60], tall: [-60, 70] },
  main: { wide: [290, 80], tall: [20, -90] },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const limitBadge = [{ text: T(`1초에 ${LIMIT}개까지`, `${LIMIT} a second`), mono: true as const, place: 'under' as const }]
const phone: DeviceEntity = { ...shopPhone, at: POS.phone, only: 'wide' }
const bot: CardEntity = { kind: 'card', icon: 'chat', label: BOT, role: 'system', at: POS.bot }
const main = (limited: boolean): StackEntity => ({ kind: 'stack', label: MAIN, layers: 9, at: POS.main, ...(limited ? { badges: limitBadge } : {}) })
const backup: StackEntity = { kind: 'stack', label: SPARE, layers: 3, at: POS.backup, badges: limitBadge }

/** 한도 배지는 2단계부터, 대체 모델은 6단계부터 */
const stage = ({ limited = true, spare = false, cards }: { limited?: boolean; spare?: boolean; cards: Record<string, Entity> }): Record<string, Entity> => ({
  phone,
  bot,
  main: main(limited),
  ...(spare ? { backup } : {}),
  ...cards,
})

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })

const saleCard = card({
  title: T('할인 첫 1분', 'First minute of the sale'),
  lines: [word(T('온 요청', 'Requests'), count(REQUESTS)), word(T('답을 받음', 'Answered'), count(NONE.answered)), word(T('답을 못 받음', 'Not answered'), count(NONE.missed), true)],
})
const limitCard = card({
  title: T('1초마다', 'Every second'),
  lines: [word(T('오는 요청', 'Requests'), count(RATE)), op('−', T('모델이 받는 것', 'Model accepts'), count(LIMIT)), op('=', T('거절', 'Rejected'), count(RATE - LIMIT), true)],
})
const onceCard = card({
  title: T('거절된 횟수', 'Rejections'),
  lines: [
    word(T('거절된 요청', 'Rejected requests'), count(NONE.missed)),
    op('×', T('처음 + 재시도', 'First try + retries'), T(`1 + ${NOW_TRIES}번`, `1 + ${NOW_TRIES}`)),
    op('=', T('거절', 'Rejections'), times(AT_ONCE.rejected), true),
  ],
})
const waitBars: BarsEntity = {
  kind: 'bars',
  title: T('다시 보내기 전에 기다리는 시간', 'Wait before each retry'),
  items: WAITS.map((w, i) => ({ label: T(`${i + 1}번째`, `Retry ${i + 1}`), p: w / WAITS.at(-1)!, text: T(`${w}초쯤`, `~${w} s`) })),
  at: POS.card,
}
const lateCard = card({
  title: T('답을 받기까지', 'Time to an answer'),
  lines: [
    word(T('답의 절반까지', 'Half of answers within'), secs(WAITING.half)),
    word(T('평균', 'Average'), secs(WAITING.average)),
    word(MOST, secs(WAITING.p95), true),
  ],
})
const splitCard = card({
  title: T('답한 모델', 'Which model answered'),
  lines: [
    word(MAIN, count(BACKUP.answered - BACKUP.byBackup)),
    op('+', SPARE, count(BACKUP.byBackup)),
    op('=', T('답을 받음', 'Answered'), count(BACKUP.answered), true),
  ],
})
const rateCard = ({ rate, o }: { rate: number; o: Outcome }) =>
  card({
    title: T(`1초에 ${rate}개가 오면`, `At ${rate} requests a second`),
    lines: [
      word(T('온 요청', 'Requests'), count(o.requests)),
      word(T('답을 받음', 'Answered'), count(o.answered)),
      word(T('답을 못 받음', 'Not answered'), count(o.missed), true),
    ],
  })
const WITHOUT_ASKING = T('묻지도 않고 하나를 바꿨어요.', 'It changed one without asking.')
const complaint: BubbleEntity = {
  kind: 'bubble',
  look: 'doc',
  name: T('다음 날 온 문의', 'A message the next day'),
  text: T(`어제 받는 곳을 바꿔 달라고 했어요. 주문이 둘이었는데 ${WITHOUT_ASKING.ko}`, `I asked to change my delivery address yesterday. I had two orders. ${WITHOUT_ASKING.en}`),
  marks: [{ text: WITHOUT_ASKING, tone: 'bad' }],
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
}
const trace: TimelineEntity = {
  kind: 'timeline',
  title: T(`질문 하나의 기록 · ${s1(TRACE.total)}초`, `One question, ${s1(TRACE.total)} s`),
  rows: [
    { id: 'main', label: T('큰 모델 · 거절', 'Big, rejected'), bars: TRACE.refused.map((b, i) => ({ id: `no-${i}`, ...b })) },
    { id: 'backup', label: T(SPARE.ko, 'Backup'), bars: TRACE.backup.map((b, i) => ({ id: `ok-${i}`, ...b, role: 'model' as const })) },
    { id: 'tool', label: T('받는 곳 바꾸기', 'Tool'), bars: [{ id: 'tool', ...TRACE.tool, role: 'tool' }] },
  ],
  span: 2,
  ticks: [0, 1, 2].map((n) => ({ at: n, text: T(`${n}초`, `${n} s`) })),
  maxWidth: { wide: 300, tall: 400 },
  at: POS.card,
}
const recapCard = card({
  title: T('한도·재시도·모니터링', 'Limits, retries, observability'),
  lines: [
    word(T('거절되면', 'Rejected'), SPARE),
    word(T('둘 다 거절하면', 'Both reject'), T('기다렸다 다시', 'wait, retry')),
    word(T('시간을 볼 때', 'Speed'), T('느린 쪽', 'the slow end')),
    word(T('답이 이상하면', 'Odd answer'), T('질문 하나의 기록', 'its record'), true),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────

type SceneRun = Pick<Scene, 'links' | 'flows'>
const askLink: Link = { from: 'phone', to: 'bot', label: T('질문', 'questions') }
/** 좁은 배치에서 두 선이 챗봇 뒤에서 엇갈리지 않게 나가는 면을 정해 둔다("모델 고르기" 레슨과 같다) */
const mainLink: Link = { from: 'bot', to: 'main', fromAnchor: { wide: 'auto', tall: { side: 'top', at: 0.5 } }, toAnchor: { wide: 'auto', tall: { side: 'right', at: 0.5 } } }
const backupLink: Link = { from: 'bot', to: 'backup', fromAnchor: { wide: 'top', tall: { side: 'left', at: 0.5 } }, toAnchor: { wide: 'bottom', tall: { side: 'bottom', at: 0.5 } } }

/** 점 하나가 요청 30개 */
export const DOT = 30
/** 몇 개 가운데 하나만 받는다(1초에 10개가 오면 둘에 하나) */
const refusedOf = ({ dots, keep }: { dots: number; keep: number }) => Array.from({ length: dots }, (_, i) => i).filter((i) => keep === 0 || i % Math.round(dots / keep) !== 0)
const send = ({ id, route, dots, refused = [], after, gap = 10, delay }: { id: string; route: 'main' | 'backup'; dots: number; refused?: number[]; after?: string; gap?: number; delay?: number }): Flow => ({
  ...burst({ id, route, kind: 'prompt', count: dots, gap, ...(after ? { after } : {}) }),
  ...(refused.length ? { failAt: refused, failBounce: true as const } : {}),
  ...(delay ? { delay } : {}),
})
const DOTS = REQUESTS / DOT
const KEPT = LIMIT_PER_MINUTE / DOT
const LEFT = DOTS - KEPT
/** 1·2단계: 둘에 하나가 튕겨 돌아온다 */
const rushFlow = send({ id: 'rush', route: 'main', dots: DOTS, refused: refusedOf({ dots: DOTS, keep: KEPT }) })
const plain: SceneRun = { links: { ask: askLink, main: mainLink }, flows: [rushFlow] }
/** 3단계: 튕긴 것이 곧바로 세 번 더 가서 모두 튕긴다 */
const atOnce: SceneRun = {
  ...plain,
  flows: [
    rushFlow,
    ...Array.from({ length: NOW_TRIES }, (_, i) => send({ id: `again-${i + 1}`, route: 'main', dots: LEFT, refused: refusedOf({ dots: LEFT, keep: 0 }), after: i ? `again-${i}` : 'rush' })),
  ],
}
/** 4·5단계: 간격을 벌려 다시 간다. 끝까지 못 받는 것은 점 셋(95개) */
const waiting: SceneRun = {
  ...plain,
  flows: [
    rushFlow,
    send({ id: 'wait-1', route: 'main', dots: LEFT, refused: [0, 1, 3, 4, 6, 8], after: 'rush', gap: 18, delay: 0.6 }),
    send({ id: 'wait-2', route: 'main', dots: 6, refused: [0, 2, 4], after: 'wait-1', gap: 30, delay: 1.2 }),
  ],
}
/** 6~8·10단계: 튕긴 것이 대체 모델로 간다 */
const shared = (rate: number): SceneRun => {
  const dots = (rate * 60) / DOT
  const left = dots - KEPT
  return {
    links: { ask: askLink, main: mainLink, backup: backupLink },
    flows: [
      send({ id: `rush-${rate}`, route: 'main', dots, refused: left ? refusedOf({ dots, keep: KEPT }) : [] }),
      ...(left ? [send({ id: `spare-${rate}`, route: 'backup', dots: left, refused: left > KEPT ? refusedOf({ dots: left, keep: KEPT }) : [], after: `rush-${rate}` })] : []),
    ],
  }
}
/** 9단계: 요청 하나. 큰 모델에서 튕기고 대체 모델이 받는 일이 두 번 일어난다 */
const single: SceneRun = {
  links: { ask: askLink, main: mainLink, backup: backupLink },
  flows: [
    send({ id: 'one-1', route: 'main', dots: 1, refused: [0] }),
    send({ id: 'one-2', route: 'backup', dots: 1, after: 'one-1' }),
    send({ id: 'one-3', route: 'main', dots: 1, refused: [0], after: 'one-2', delay: 0.6 }),
    send({ id: 'one-4', route: 'backup', dots: 1, after: 'one-3' }),
  ],
}

// ── 7단계 직접 해 보기 ───────────────────────────────────────

const RATE_START = RATES.indexOf(15)
export const rateView = (value: ControlValue) => {
  const rate = RATES[Number(value)] ?? RATES[RATE_START]
  const o = run({ rate, backup: true, waits: SHORT_WAITS })
  const scene: Scene = { entities: stage({ spare: true, cards: { rate: rateCard({ rate, o }) } }), ...shared(rate) }
  const announce = T(
    `1초에 ${rate}개: 요청 ${fmt(o.requests)}개 중 ${fmt(o.answered)}개가 답을 받음(${o.rate}%), 거절 ${fmt(o.rejected)}번.`,
    `${rate} a second: ${fmt(o.answered)} of ${fmt(o.requests)} requests answered (${o.rate}%), ${fmt(o.rejected)} rejections.`,
  )
  return { scene, metrics: chips({ o, bad: o.missed ? ['rate'] : [] }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('할인 첫 1분', 'Sale starts'),
    chapter: 'problem',
    title: T('할인이 시작되자 절반이 답을 못 받았어요', 'The sale starts, and half the requests go unanswered'),
    body: [
      T(
        `"${NAPKIN.title.ko}" 레슨에서 미리 계산해 본 할인 날이 왔어요. 첫 1분에 챗봇이 모델에게 보낸 요청은 ${fmt(REQUESTS)}개, 1초에 ${RATE}개예요. 그런데 답을 받은 것은 ${fmt(NONE.answered)}개뿐이었어요. 나머지 ${fmt(NONE.missed)}개에는 "지금은 답할 수 없어요"라는 말만 나갔어요.`,
        `The sale day estimated in "${NAPKIN.title.en}" has arrived. In the first minute, the chatbot sends the model ${fmt(REQUESTS)} requests, or ${RATE} a second. Only ${fmt(NONE.answered)} get an answer. For the other ${fmt(NONE.missed)}, the customer sees "I can't answer right now."`,
      ),
      T(
        `그림의 점 하나는 요청 ${DOT}개예요. 빨간 점은 모델이 받지 않고 돌려보낸 요청이에요. 이 레슨에서는 계산하기 쉽게 모든 질문을 큰 모델로 보내고, 요청이 1초에 ${RATE}개씩 고르게 온다고 볼게요. 숫자는 모두 예시예요.`,
        `Each dot in the picture is ${DOT} requests. A red dot is a request the model sent back without answering. To keep the math easy, assume that every question goes to the big model and that requests arrive evenly, ${RATE} every second. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 고객(넓은 화면에서만) · 챗봇 · 큰 모델', '+ Customer (wide screens only), chatbot and big model'),
      T('+ 고객 → 챗봇: 질문(넓은 화면에서만)', '+ Customer → chatbot: questions (wide screens only)'),
      T('+ 챗봇 → 큰 모델: 요청, 절반은 빨간 점으로 돌아옴', '+ Chatbot → big model: requests, half of them come back as red dots'),
      T('+ 표: 할인 첫 1분', '+ Table: first minute of the sale'),
    ],
    metrics: chips({ o: NONE, late: false, bad: ['rate'] }),
    scene: { entities: stage({ limited: false, cards: { sale: saleCard } }), ...plain },
  },
  {
    short: T('한도', 'The limit'),
    chapter: 'setup',
    title: T('모델이 1분에 받는 요청에는 한도가 있어요', 'There is a limit on requests per minute'),
    body: [
      T(
        `모델이 고장 난 것은 아니에요. 모델을 제공하는 회사는 고객사마다 1분에 받을 양을 정해 둬요. 이것을 <span class="term">한도</span>(rate limit)라고 해요. 한도가 있어서 한 고객사에 요청이 몰려도 다른 고객사까지 느려지지 않아요.`,
        `The model isn't broken. The company that runs it sets how much each business can send per minute. This is called a <span class="term">rate limit</span>. It keeps one business's rush from slowing down everyone else.`,
      ),
      T(
        `이 챗봇의 한도는 1분에 ${LIMIT_PER_MINUTE}개, 고르게 나누면 1초에 ${LIMIT}개예요. 1초에 ${RATE}개를 보내면 ${LIMIT}개는 받고 ${RATE - LIMIT}개는 거절해요. 거절은 읽지도 않고 돌려보내는 것이라 곧바로 와요.`,
        `This chatbot's limit is ${LIMIT_PER_MINUTE} requests a minute, which spreads out to ${LIMIT} a second. Send ${RATE} a second, and ${LIMIT} are accepted and ${RATE - LIMIT} are rejected. A rejection comes back right away, because the model never reads the request.`,
      ),
    ],
    forBuilders: T(
      '한도는 요청 수뿐 아니라 1분의 토큰 수로도 정해지고, 어느 쪽이든 먼저 넘으면 거절돼요. 여기처럼 한도를 1초 단위로 고르게 채워 주는 곳도 있고, 1분 단위로 세는 곳도 있어요. HTTP 응답 코드로는 429가 한도 초과이고, 500번대는 모델 쪽 서버가 붐비거나 고장 났을 때 나와요. 남은 한도를 응답 헤더로 알려 주는 곳이 많으니 기록해 두고, 한도를 다 쓰기 전에 알림이 오게 해요. 큰 행사가 잡혀 있으면 미리 한도를 올려 달라고 요청해요.',
      'Limits usually cover tokens per minute as well as requests, and you are rejected as soon as you hit either one. Some providers refill the limit evenly every second, as in this example, and others count per whole minute. In HTTP terms, 429 means you went over the limit, while codes in the 500s mean the provider is overloaded or failing. Many providers report what is left of your limit in response headers. Log it, and set an alert that fires before you run out. If you have a big event coming, ask for a higher limit ahead of time.',
    ),
    changes: [
      T(`+ 큰 모델의 배지: 1초에 ${LIMIT}개까지`, `+ Big model badge: ${LIMIT} a second`),
      T('- 표: 할인 첫 1분', '- Table: first minute of the sale'),
      T(`+ 표: ${RATE} − ${LIMIT} = ${RATE - LIMIT}`, `+ Table: ${RATE} − ${LIMIT} = ${RATE - LIMIT}`),
    ],
    metrics: chips({ o: NONE, late: false, bad: ['rate'] }),
    scene: { entities: stage({ cards: { limit: limitCard } }), ...plain },
  },
  {
    short: T('바로 다시', 'Retry at once'),
    chapter: 'problem',
    title: T('바로 다시 보내면 거절만 늘어요', 'Retrying right away only adds rejections'),
    body: [
      T(
        `운영자는 거절된 요청을 챗봇이 다시 보내게 했어요. 이렇게 실패한 요청을 다시 보내는 일을 <span class="term">재시도</span>(retry)라고 해요. 처음에는 거절되면 곧바로, 최대 ${NOW_TRIES}번까지 다시 보냈어요.`,
        `The owner has the chatbot send rejected requests again. This is called a <span class="term">retry</span>. At first, the chatbot retries right away, up to ${NOW_TRIES} times.`,
      ),
      T(
        `결과는 그대로였어요. 답을 받은 요청은 여전히 ${AT_ONCE.rate}%이고, 거절만 ${fmt(NONE.rejected)}번에서 ${fmt(AT_ONCE.rejected)}번으로 늘었어요. 그 1초의 자리는 이미 다 찼으니, 곧바로 몇 번을 다시 보내도 받아 줄 자리가 없어요.`,
        `Nothing improves. Still only ${AT_ONCE.rate}% of requests are answered, and rejections go from ${fmt(NONE.rejected)} to ${fmt(AT_ONCE.rejected)}. That second's ${LIMIT} places are already taken, so however many times the chatbot retries at once, there's no room.`,
      ),
    ],
    forBuilders: T(
      '거절된 요청도 한도에 포함해 세는 곳이 있어서, 곧바로 다시 보내면 오히려 한도를 더 쓰기도 해요. 쓰고 있는 라이브러리가 이미 재시도를 하는지도 확인해요. 라이브러리가 두 번, 앱이 세 번 다시 보내면 요청 하나가 최대 열두 번 나가요. 재시도는 한 곳에서만 하게 해요.',
      "Some providers count rejected requests against your limit too, so retrying at once can cost you even more room. Also check whether your library already retries. If the library retries twice and your app retries three times, one request can go out as many as twelve times. Retry in one layer only.",
    ),
    changes: [
      T('~ 챗봇 → 큰 모델: 거절된 요청이 곧바로 세 번 더 가고 모두 돌아옴', '~ Chatbot → big model: rejected requests go three more times at once, and all come back'),
      T('- 표: 1초마다', '- Table: every second'),
      T(`+ 표: 거절 ${fmt(AT_ONCE.rejected)}번`, `+ Table: ${fmt(AT_ONCE.rejected)} rejections`),
      T(`~ 지표 칩: 거절 ${fmt(AT_ONCE.rejected)}번, 재시도 ${fmt(AT_ONCE.resent)}번`, `~ Metric chips: ${fmt(AT_ONCE.rejected)} rejections, ${fmt(AT_ONCE.resent)} retries`),
    ],
    metrics: chips({ o: AT_ONCE, late: false, bad: ['rejected', 'rate'] }),
    scene: { entities: stage({ cards: { once: onceCard } }), ...atOnce },
  },
  {
    short: T('기다렸다 다시', 'Wait, then retry'),
    chapter: 'technique',
    title: T('기다리는 시간을 늘려 가며 다시 보내요', 'Wait longer before each retry'),
    body: [
      T(
        `이번에는 기다렸다가 다시 보내요. 처음에는 ${WAITS[0]}초쯤, 또 거절되면 ${WAITS[1]}초쯤, 그다음은 ${WAITS[2]}초쯤으로 거절될 때마다 두 배씩 늘려 ${WAITS.length}번까지 보내요. 요청이 언제까지 몰릴지 모르니, 거절이 이어질수록 더 오래 기다려요.`,
        `This time the chatbot waits before retrying: about ${WAITS[0]} seconds at first, then about ${WAITS[1]}, then about ${WAITS[2]}. The wait doubles after every rejection, for up to ${WAITS.length} retries. Nobody knows how long the rush will last, so the more a request is rejected, the longer it waits.`,
      ),
      T(
        `기다리는 시간은 요청마다 조금씩 다르게 해요. 함께 거절된 요청이 똑같이 ${WAITS[0]}초를 기다리면 ${WAITS[0]}초 뒤에 또 함께 몰리니, ${WAITS[0]}초쯤이면 1초에서 3초 사이의 아무 값이나 골라요. 거절은 ${fmt(WAITING.rejected)}번으로 더 늘었지만, 이번에는 다시 보낸 요청 가운데 ${WAITING.answered - NONE.answered}개가 답을 받아서, 답을 받은 요청이 ${WAITING.rate}%로 늘었어요. 첫 1분이 지나면 새 요청이 1초에 1개로 줄어든다고 봤어요. 넘친 요청은 이 한가한 때에 답을 받아요.`,
        `Each request waits a different time. If requests rejected together all waited exactly ${WAITS[0]} seconds, they'd all come back together, so "about ${WAITS[0]} seconds" means anywhere from 1 to 3. Rejections rise further, to ${fmt(WAITING.rejected)}, but this time ${WAITING.answered - NONE.answered} of the retried requests get an answer, which brings the share answered to ${WAITING.rate}%. We're assuming that after the first minute, new requests drop to 1 a second. The overflow gets answered in that quieter time.`,
      ),
    ],
    forBuilders: T(
      `기다리는 시간을 두 배씩 늘리는 것을 지수 백오프(exponential backoff), 요청마다 조금씩 다르게 하는 것을 지터(jitter)라고 해요. 응답에 언제 다시 보내라고 알려 주는 헤더(<code>retry-after</code>)가 있으면 그 시간을 먼저 지켜요. 한도 초과나 서버 오류는 다시 보낼 만하지만, 요청 형식이 틀렸다는 오류는 다시 보내도 똑같아요. 환불처럼 한 번만 일어나야 하는 도구는 재시도로 두 번 실행되지 않게 막아요("${TRUST.title.ko}" 레슨).`,
      `Doubling the wait is called exponential backoff, and spreading the waits out is called jitter. If the response has a <code>retry-after</code> header, follow that first. Rate limits and server errors are worth retrying. An error that says the request itself is malformed will fail the same way every time. For tools that must run only once, such as refunds, make sure a retry can't run them twice ("${TRUST.title.en}").`,
    ),
    changes: [
      T('~ 챗봇 → 큰 모델: 거절된 요청이 간격을 두고 다시 가고, 일부만 돌아옴', '~ Chatbot → big model: rejected requests go again, spaced out, and only some come back'),
      T('- 표: 거절된 횟수', '- Table: rejections'),
      T('+ 막대: 다시 보내기 전에 기다리는 시간', '+ Bars: wait before each retry'),
      T(
        `~ 지표 칩: 거절 ${fmt(WAITING.rejected)}번, 재시도 ${fmt(WAITING.resent)}번, 답을 받음 ${WAITING.rate}%`,
        `~ Metric chips: ${fmt(WAITING.rejected)} rejections, ${fmt(WAITING.resent)} retries, ${WAITING.rate}% answered`,
      ),
    ],
    metrics: chips({ o: WAITING, late: false }),
    scene: { entities: stage({ cards: { waits: waitBars } }), ...waiting },
  },
  {
    short: T('느린 쪽', 'The slow end'),
    chapter: 'insight',
    title: T('늦게 받은 사람은 1분 넘게 기다렸어요', 'The slowest answers took more than a minute'),
    body: [
      T(
        `답을 받은 ${fmt(WAITING.answered)}개 가운데 ${fmt(NONE.answered)}개는 한 번에 받아서 ${s1(WAITING.half)}초가 걸렸어요. 그런데 ${LATE}개는 1분을 넘겼어요. 평균은 ${whole(WAITING.average)}초지만, 이 수는 바로 받은 사람도 오래 기다린 사람도 설명하지 못해요. 실제로는 요청이 들쭉날쭉하게 와서 바로 받는 수가 더 적어요.`,
        `Of the ${fmt(WAITING.answered)} requests that were answered, ${fmt(NONE.answered)} got through on the first try, in ${s1(WAITING.half)} seconds. But ${LATE} took more than a minute. The average is ${whole(WAITING.average)} seconds, a number that describes neither the people who got an answer right away nor the ones who waited. In real life requests arrive unevenly, and fewer get through on the first try.`,
      ),
      T(
        `그래서 기다린 시간은 느린 쪽을 봐요. 답을 받은 ${fmt(WAITING.answered)}개를 빠른 것부터 줄 세우면, 95%가 ${whole(WAITING.p95)}초 안에 받았어요. 채팅 창 앞에서 이만큼 기다려 줄 고객은 드물어요. 재시도는 잠깐 막혔을 때 쓰고, 오래 막히면 다른 방법이 있어야 해요.`,
        `So look at the slow end. Of the ${fmt(WAITING.answered)} that were answered, 95% got their answer within ${whole(WAITING.p95)} seconds. Few customers will wait that long in a chat window. Retries are for short blockages. For a long one, you need another way through.`,
      ),
    ],
    forBuilders: T(
      `이 수를 p95라고 불러요. 절반이 받은 시간은 p50이에요. p95는 답을 받은 요청만으로 계산하니 답을 받은 비율과 함께 봐요. 2단계의 챗봇은 절반을 버리고도 p95가 ${s1(NONE.p95)}초예요. 재시도는 횟수뿐 아니라 모두 합쳐 몇 초까지 할지도 정해 두고, 고객이 창을 닫으면 멈춰요.`,
      `This number is called p95. The time half are answered within is p50. Since p95 counts only answered requests, read it next to the share that were answered. The chatbot in step 2 drops half its requests and still has a p95 of ${s1(NONE.p95)} seconds. Give retries a limit on total time as well as on count, and stop when the customer closes the window.`,
    ),
    changes: [
      T('- 막대: 다시 보내기 전에 기다리는 시간', '- Bars: wait before each retry'),
      T('+ 표: 답을 받기까지', '+ Table: time to an answer'),
      T(`+ 지표 칩: ${MOST.ko} ${whole(WAITING.p95)}초`, `+ Metric chip: ${MOST.en} ${whole(WAITING.p95)} s`),
    ],
    metrics: chips({ o: WAITING, bad: ['late'] }),
    scene: { entities: stage({ cards: { late: lateCard } }), ...waiting },
  },
  {
    short: T('대체 모델', 'A backup'),
    chapter: 'solution',
    title: T('거절되면 대체 모델에게 보내요', 'When one model rejects, ask a backup'),
    body: [
      T(
        `한도는 모델마다 따로 있어요. 그래서 큰 모델이 거절하면 곧바로 다른 모델에게 보내기로 했어요. 여기서 <b>대체 모델</b>은 "${CHOOSING.title.ko}" 레슨의 작은 모델이고, 한도는 똑같이 1초에 ${LIMIT}개예요.`,
        `Each model has its own limit. So when the big model rejects a request, the chatbot now sends it straight to another model. The <b>backup model</b> here is the small model from "${CHOOSING.title.en}," and its limit is also ${LIMIT} a second.`,
      ),
      T(
        `넘친 ${fmt(BACKUP.byBackup)}개를 대체 모델이 모두 받아서, 이제 모든 요청이 답을 받아요. 답의 95%까지 걸린 시간도 ${whole(WAITING.p95)}초에서 ${s1(BACKUP.p95)}초로 줄었어요. 기다리지 않고 곧바로 넘기니, 이것은 재시도로 세지 않아요. 다만 요청이 몰리는 동안에는 절반이 작은 모델의 답이라, 어려운 질문에서는 더 틀릴 수 있어요.`,
        `The backup takes all ${fmt(BACKUP.byBackup)} that didn't fit, so every request is answered. 95% of answers now arrive within ${s1(BACKUP.p95)} seconds instead of ${whole(WAITING.p95)}. Passing a request on right away doesn't count as a retry. The catch is that during the rush, half the answers come from the small model, which makes more mistakes on hard questions.`,
      ),
    ],
    forBuilders: T(
      '같은 회사의 두 모델이 한도를 나눠 쓰는 경우도 있으니 문서를 확인해요. 회사 전체가 멈추는 경우까지 대비하려면 다른 회사의 모델이나 다른 지역의 서버를 대체 모델로 둬요. 같은 프롬프트라도 모델이 바뀌면 답이 달라지니, 대체 모델로도 평가 세트를 미리 돌려요. 계속 실패하는 모델에는 잠시 요청을 보내지 않게 하는 서킷 브레이커(circuit breaker)를 두면 응답 없는 모델을 기다리는 시간도 줄어요.',
      "Two models from the same company sometimes share a limit, so check the documentation. To be ready for a whole provider going down, use another provider's model or another region as the backup. The same prompt gives different answers on a different model, so run your eval set on the backup ahead of time. A circuit breaker, which pauses requests to a model that keeps failing, also saves the time spent waiting on it.",
    ),
    changes: [
      T(`+ 대체 모델(배지: 1초에 ${LIMIT}개까지)`, `+ Backup model (badge: ${LIMIT} a second)`),
      T('+ 챗봇 → 대체 모델: 거절된 요청', '+ Chatbot → backup model: rejected requests'),
      T('~ 챗봇 → 큰 모델: 다시 보내지 않음', '~ Chatbot → big model: no more retries'),
      T('- 표: 답을 받기까지', '- Table: time to an answer'),
      T('+ 표: 답한 모델', '+ Table: which model answered'),
      T(
        `~ 지표 칩: 거절 ${fmt(BACKUP.rejected)}번, 재시도 ${BACKUP.resent}번, 답을 받음 ${BACKUP.rate}%, ${MOST.ko} ${s1(BACKUP.p95)}초`,
        `~ Metric chips: ${fmt(BACKUP.rejected)} rejections, ${BACKUP.resent} retries, ${BACKUP.rate}% answered, ${MOST.en} ${s1(BACKUP.p95)} s`,
      ),
    ],
    metrics: chips({ o: BACKUP }),
    scene: { entities: stage({ spare: true, cards: { split: splitCard } }), ...shared(RATE) },
  },
  {
    short: T('더 몰리면', 'A bigger rush'),
    chapter: 'tradeoff',
    title: T('두 모델의 한도를 합친 것보다 많이 오면 다시 넘쳐요', 'Beyond both limits, requests overflow again'),
    body: [
      T(
        `두 모델이 받는 요청은 합쳐서 1초에 ${BOTH}개예요. 고객이 더 몰려 1초에 15개가 온다고 해 봐요. 채팅에서 1분씩 기다리게 할 수는 없으니, 둘 다 거절한 요청은 ${SHORT_WAITS[0]}초쯤, 또 거절되면 ${SHORT_WAITS[1]}초쯤 기다려 두 번까지만 다시 보내요. 그러면 답을 받는 요청이 ${OVER.rate}%로 떨어져요. 앞에서처럼 오래 기다리면 ${PATIENT.rate}%가 받지만, 그 답의 95%까지는 ${whole(PATIENT.p95)}초가 걸려요. 그림 아래 직접 해 보기에서 "${RATE_LABEL.ko}"을 바꿔 보세요.`,
        `Together, the two models accept ${BOTH} requests a second. Suppose more customers come and it reaches 15. Nobody should wait a minute in a chat, so when both models reject a request, the chatbot retries only twice, after about ${SHORT_WAITS[0]} and then ${SHORT_WAITS[1]} seconds. The share answered falls to ${OVER.rate}%. With the longer waits from before, ${PATIENT.rate}% would be answered, but it would take ${whole(PATIENT.p95)} seconds to get 95% of those answers out. In Try it, under the picture, change "${RATE_LABEL.en}."`,
      ),
      T(
        '재시도는 넘친 요청을 뒤로 미루고, 대체 모델은 넘친 요청을 다른 모델로 돌려요. 대체 모델을 두면 받을 수 있는 요청이 늘지만, 그보다 많이 오면 다시 넘쳐요. 더 몰릴 것 같으면 한도를 미리 올려 두거나, 대기 순서를 알려 주며 기다리게 하거나, 자주 묻는 질문에는 정해 둔 답을 보여 줘요.',
        "Retries push the overflow later, and a backup sends it to another model. A backup lets you accept more, but anything beyond that overflows again. If you expect a bigger rush, raise the limit ahead of time, put customers in a line and tell them their place, or show prepared answers to the most common questions.",
      ),
    ],
    forBuilders: T(
      '두 모델이 모두 거절하면 지표에는 거절 두 번으로 잡혀요. 그래서 요청보다 거절이 많을 수 있어요. 급하지 않은 일은 실시간 요청과 한도를 나눠 쓰지 않게 해요. 밤에 돌리는 채점이나 요약은 배치 처리(batch)로 보내면 한도를 따로 세고 요금도 싼 곳이 많아요. 앱 안에 대기열(queue)을 두고 한도보다 조금 느리게 꺼내 보내면 거절 자체가 줄어요.',
      "When both models reject a request, the metrics count two rejections, so there can be more rejections than requests. Keep work that isn't urgent from using up the limit your live requests need. Many providers count batch jobs, such as nightly grading or summaries, separately and charge less for them. Putting a queue inside your app and sending slightly below the limit also cuts down the rejections themselves.",
    ),
    changes: [
      T(`+ 직접 해 보기: ${RATE_LABEL.ko}(처음은 15개)`, `+ Try it: ${RATE_LABEL.en} (starts at 15)`),
      T('- 표: 답한 모델', '- Table: which model answered'),
      T('+ 표: 고른 수만큼 올 때의 결과', '+ Table: results at the rate you pick'),
      T('~ 두 모델로 가는 묶음 · 돌아오는 점 · 지표 칩: 고른 수를 따라요', '~ Bunches to the two models, the dots coming back and metric chips: follow the rate you pick'),
    ],
    control: {
      type: 'slider',
      id: 'rate',
      label: RATE_LABEL,
      min: 0,
      max: RATES.length - 1,
      step: 1,
      initial: RATE_START,
      format: (v) => count(RATES[v]),
    },
    view: rateView,
    ...(() => {
      const v = rateView(RATE_START)
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('이상한 답 하나', 'One odd answer'),
    chapter: 'problem',
    title: T('숫자가 다 좋아도 답 하나의 이유는 몰라요', "Good numbers don't explain one bad answer"),
    body: [
      T(
        `다시 1초에 ${RATE}개가 오던 할인 날이에요. 모든 요청이 답을 받았고 기다린 시간도 짧았어요. 그런데 다음 날 문의가 왔어요. 주문이 둘인데 챗봇이 어느 것인지 묻지도 않고 하나의 받는 곳을 바꿨대요.`,
        `Back to the sale day at ${RATE} requests a second. Every request was answered, and quickly. Then a message comes in the next day. A customer had two orders, and the chatbot changed the address on one of them without asking which.`,
      ),
      T(
        '운영자가 같은 부탁을 챗봇에게 다시 해 보니 이번에는 어느 주문인지 물었어요. 지표는 요청을 모두 모아 센 수라서, 그 가운데 요청 하나에 무슨 일이 있었는지는 알려 주지 않아요.',
        "The owner asks for the same change, and this time the chatbot does ask which order. The metrics are totals over all requests. They can't tell you what happened in one of them.",
      ),
    ],
    changes: [
      T('- 직접 해 보기, 표', '- Try it and the table'),
      T('+ 문서: 다음 날 온 문의', '+ Document: a message the next day'),
      T(`~ 두 모델로 가는 묶음 · 지표 칩: 1초에 ${RATE}개일 때로`, `~ Bunches to the two models and metric chips: back to ${RATE} a second`),
    ],
    metrics: chips({ o: BACKUP }),
    scene: { entities: stage({ spare: true, cards: { complaint } }), ...shared(RATE) },
  },
  {
    short: T('질문 하나의 기록', "One question's record"),
    chapter: 'solution',
    title: T('질문 하나의 기록을 펼치면 이유가 보여요', "Open one question's record to see why"),
    body: [
      T(
        '다행히 챗봇은 질문마다 한 일을 순서대로 기록해 뒀어요. 받는 곳을 바꿔 달라는 부탁을 처리할 때 챗봇은 모델을 두 번 호출해요. 한 번은 도구를 고르고, 한 번은 답을 써요. 그 고객의 기록을 펼쳐 보니, 큰 모델이 두 번 다 거절해서 대체 모델이 받는 곳을 바꾸는 도구를 쓰고 답도 썼어요. 이렇게 시스템 안에서 일어난 일을 나중에 확인할 수 있도록 기록으로 남기고 살펴보는 일을 <span class="term">모니터링</span>(monitoring)이라고 해요. 이번 그림의 점은 요청 하나예요.',
        "Luckily, the chatbot keeps a record of what it did for each question, in order. A question like this calls the model twice: once to choose the tool, and once to write the answer. The customer's record shows that the big model rejected both requests, so the backup model called the tool that changes the address and also wrote the answer. Recording what happens inside a system so you can look into it later is called <span class=\"term\">observability</span>. In this picture, each dot is a single request.",
      ),
      T(
        `"${CHOOSING.title.ko}" 레슨에서 작은 모델은 바로 이 부탁을 묻지 않고 처리했고, 그래서 주문을 바꿔 달라는 부탁은 늘 큰 모델로 보내기로 했어요. 그런데 거절되면 무조건 대체 모델로 넘기게 하면서 그 규칙을 빠뜨렸어요. 이제 이런 부탁은 대체 모델로 넘기지 않아요. 큰 모델에 자리가 날 때까지 잠깐 기다리고, 그래도 안 되면 "지금은 문의가 많이 몰려 있으니 조금 뒤에 다시 말씀해 주세요"라고 답해요.`,
        `In "${CHOOSING.title.en}," this is exactly the kind of request the small model handled without asking, which is why anything that changes an order always goes to the big model. Sending every rejected request to the backup skipped that rule. Now these requests never go to the backup. The chatbot waits a little for room on the big model, and if there still isn't any, it says, "We're very busy right now. Please try again in a few minutes."`,
      ),
    ],
    forBuilders: T(
      `질문 하나의 기록을 트레이스(trace), 그 안의 막대 하나를 스팬(span)이라고 해요. 스팬마다 모델 이름과 버전, 프롬프트 버전, 읽고 쓴 토큰 수, 거절과 재시도, 호출한 도구와 인자, 걸린 시간을 남기고, 모두 같은 ID로 묶어요. 그 ID를 고객 문의에도 붙이면 바로 찾을 수 있어요. 기록에는 고객이 쓴 글이 담기니, 가릴 정보와 보관 기간을 먼저 정해요("${SHARE.title.ko}" 레슨). 지표와 트레이스를 함께 갖춰 문제의 원인을 찾을 수 있게 하는 것을 옵저버빌리티(observability)라고 해요.`,
      `One record is called a trace, and each bar in it is a span. For each span, keep the model name and version, the prompt version, tokens read and written, rejections and retries, the tool called and its inputs, and the time taken. Tie them all together with one ID. Attach that ID to customer messages, and you can find the trace right away. Records contain what customers wrote, so first decide what to mask and how long to keep it ("${SHARE.title.en}").`,
    ),
    changes: [
      T('- 문서: 다음 날 온 문의', '- Document: a message the next day'),
      T(`+ 타임라인: 질문 하나의 기록, ${s1(TRACE.total)}초`, `+ Timeline: one question's record, ${s1(TRACE.total)} s`),
      T('~ 두 모델로 가는 묶음: 점 하나가 큰 모델에서 돌아와 대체 모델로, 두 번', '~ Bunches to the two models: one dot comes back from the big model and goes to the backup, twice'),
      T('- 지표 칩: 질문 하나를 보는 단계라 비워 둠', '- Metric chips: blank, since this step looks at one question'),
    ],
    metrics: metricsOf({ values: {} }),
    scene: { entities: stage({ spare: true, cards: { trace } }), ...single },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('한도·재시도·모니터링', 'Limits, retries and observability'),
    body: [
      T(
        `할인 첫 1분에는 요청의 절반이 거절됐어요. 기다렸다 다시 보내자 ${WAITING.rate}%가 답을 받았지만 늦은 답은 1분을 넘겼고, 대체 모델을 두자 모든 요청이 ${s1(BACKUP.p95)}초 안에 답을 받았어요.`,
        `In the first minute of the sale, half the requests were rejected. Waiting and retrying got ${WAITING.rate}% of them answered, but the slowest took more than a minute. With a backup model, every request was answered within ${s1(BACKUP.p95)} seconds.`,
      ),
      T(
        '요청이 몰리는 날에는 답하는 모델도, 지켜지는 규칙도 평소와 달라질 수 있어요. 그래서 전체 지표와 질문 하나하나의 기록을 함께 남겨요. 지표를 보면 챗봇 전체가 잘 버티는지 알 수 있고, 기록을 보면 답 하나가 왜 그렇게 나왔는지 알 수 있어요. 지표가 다 좋은 날에도 이상한 답은 나올 수 있어요.',
        "On a busy day, a different model may be answering, and a rule you rely on may not hold. So keep both the overall numbers and a record of each question. The numbers show how the chatbot is holding up overall. A record shows why one answer came out the way it did. Even on a day when every number looks good, an odd answer can slip through.",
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
      : undefined,
    changes: [
      T('- 타임라인: 질문 하나의 기록', "- Timeline: one question's record"),
      T('+ 표: 한도·재시도·모니터링', '+ Table: limits, retries, observability'),
      T(`~ 두 모델로 가는 묶음 · 지표 칩: 다시 1초에 ${RATE}개일 때로`, `~ Bunches to the two models and metric chips: back to ${RATE} a second`),
    ],
    metrics: chips({ o: BACKUP }),
    scene: { entities: stage({ spare: true, cards: { recap: recapCard } }), ...shared(RATE) },
  },
]

export const limitsRetriesObservability: Lesson = {
  id: 'limits-retries-observability',
  title: T('한도·재시도·모니터링', 'Limits, retries and observability'),
  summary: T(
    '요청이 한꺼번에 몰려 거절될 때 챗봇이 할 일을 정하고, 이상한 답 하나의 이유를 기록에서 찾아요.',
    'Plan for rejected requests in a rush, and trace one odd answer back to its cause.',
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'rejected', label: T('거절', 'Rejections'), icon: 'gate' },
    { id: 'resent', label: T('재시도', 'Retries'), icon: 'retry' },
    { id: 'rate', label: T('답을 받음', 'Answered'), icon: 'pick' },
    { id: 'late', label: MOST, icon: 'clock' },
  ],
  legend: ['prompt', 'bad'],
  legendNames: { prompt: T('요청', 'Request'), bad: T('거절', 'Rejected') },
  goals: [
    { text: T('요청이 왜 거절되는지 한도로 설명할 수 있어요', 'Explain why requests are rejected, using rate limits'), step: 2 },
    { text: T('기다리는 시간을 늘려 가며 다시 보내는 이유를 말할 수 있어요', 'Say why each retry should wait longer than the last'), step: 4 },
    { text: T('기다린 시간을 평균이 아니라 느린 쪽 값으로 판단할 수 있어요', 'Judge waiting time by the slow end, not the average'), step: 5 },
    { text: T('대체 모델로 해결되는 문제와 해결되지 않는 문제를 구분할 수 있어요', "Tell what a backup model fixes from what it doesn't"), step: 7 },
    { text: T('질문 하나의 기록에서 이상한 답의 이유를 찾을 수 있어요', "Find the cause of an odd answer in one question's record"), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_34 = { NEXT_READY, ANSWER_SECONDS }
