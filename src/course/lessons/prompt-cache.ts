// 32강: 프롬프트 캐시(개발자 과정, 운영 모듈의 셋째). 설계는 docs/lessons/32-prompt-cache.md, 글은 docs/writing.md 7.34절.
// 안내를 늘리자 비용과 기다리는 시간이 늘었다 → 앞부분은 요청마다 똑같다 → 저장해 둔다 → 두 번째 요청부터 뒷부분만 새로 읽는다 → 비용이 4,050달러에서 810달러로 준다 →
// 맨 앞이 바뀌면 캐시를 못 쓴다 → 바뀌는 것을 뒤로 옮긴다 → 무엇이 바뀌면 어디까지 쓸 수 있는지 골라 본다 → 캐시는 잠깐만 남는다.
// 숫자는 예시이고 lib/promptCache.ts에서 계산한다. 그림의 중심은 띠이고 그 앞에 캐시와 모델이 선다. 고객은 따로 세우지 않고 띠의 질문 구간으로 나타낸다
import type { BarsEntity, CardEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StoreEntity, StripEntity, StripSegment, Text } from '../../engine/types'
import { fmt, metricsOf, model as shopModel, s1, seconds, T, WINDOW_NAME } from '../lib'
import { big } from '../lib/napkin'
import { BEFORE_COST, cachedBefore, type Changed, costOf, DAY_REQUESTS, firstAfter, FRONT, KEPT_MINUTES, MONTH_REQUESTS, NOW_TOKENS, REST, SIZES, TIMES, TOTAL } from '../lib/promptCache'
import { FIRST_WAIT, READ } from '../lib/shop'
import { burst, panel, SEG_LABEL, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'prompt-cache', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const NAPKIN = lessonMeta('napkin-math')!
const MEMORY = lessonMeta('memory-compaction')!

// ── 수 ────────────────────────────────────────────────────

const PLAIN = costOf({ front: FRONT, rest: REST, how: 'none' })
const HIT = costOf({ front: FRONT, rest: REST, how: 'hit' })
/** 6단계: 맨 앞의 시각이 요청마다 바뀌어서 앞부분도 요청마다 새로 저장한다 */
const BROKEN = costOf({ front: FRONT + NOW_TOKENS, rest: REST, how: 'store' })
const BROKEN_PLAIN = costOf({ front: FRONT + NOW_TOKENS, rest: REST, how: 'none' })
/** 7단계: 시각을 뒤로 옮겼다 */
const MOVED = costOf({ front: FRONT, rest: REST + NOW_TOKENS, how: 'hit' })
const TOTAL_NOW = TOTAL + NOW_TOKENS
const SLOW = firstAfter(TOTAL)
const FAST = firstAfter(REST)

const usd = (n: number) => T(`${fmt(n)}달러`, `$${fmt(n)}`)
const num = (n: number) => T(fmt(n), fmt(n))

// ── 이름 ──────────────────────────────────────────────────

const CACHE = T('캐시', 'Cache')
const FROM_CACHE = T('캐시에서 읽음', 'Read from cache')
const FRESH = T('새로 읽음', 'Read fresh')
const NOW_LABEL = T('지금 시각', 'Current time')
const PAST = T('지난 대화', 'Past chat')
const EVERY = T('요청마다 바뀜', 'New every request')
const CHANGED_LABEL = T('바뀐 부분', 'What changed')
const CHANGED_NAME: Record<Changed, Text> = {
  question: T('고객의 질문', 'The question'),
  notes: T('쇼핑몰 안내 한 줄', 'A line in the shop notes'),
  tools: T('도구 설명 한 줄', 'A line in the tool notes'),
}
const CHANGED: Changed[] = ['question', 'notes', 'tools']

// ── 지표 ──────────────────────────────────────────────────

/** 캐시에서 읽음, 월 읽기 비용, 첫 글자까지. 나쁨 톤은 캐시를 켰는데 오히려 비싸진 6단계의 비용에만 쓴다 */
const chips = (o: { cached?: number; cost?: number; first?: number; bad?: true } = {}): Metrics =>
  metricsOf({
    values: {
      cached: o.cached === undefined ? undefined : num(o.cached),
      cost: o.cost === undefined ? undefined : usd(o.cost),
      first: o.first === undefined ? undefined : seconds(o.first),
    },
    bad: o.bad ? ['cost'] : [],
  })

// ── 요소 ──────────────────────────────────────────────────
// 뒤에 띠, 앞에 캐시와 모델이 화면의 가로줄(바닥 +x −y)로 선다. 두 배치 모두 이 셋을 쓴다

export const POS: Record<'window' | 'cache' | 'model' | 'legend' | 'card', Placement> = {
  window: { wide: [-190, -150], tall: [-150, -110] },
  cache: { wide: [-190, 50], tall: [-180, 40] },
  model: { wide: [80, 50], tall: [30, 40] },
  legend: { wide: [0.2, 0.15], tall: [0.12, 0.12] },
  card: { wide: [7.4, 0.3], tall: [0.12, 9.9] },
}
const model: CardEntity = { ...shopModel, at: POS.model }
const cache: StoreEntity = { kind: 'store', label: CACHE, role: 'model', at: POS.cache }

type SegId = 'now' | 'tools' | 'notes' | 'past' | 'question'
const SEG: Record<SegId, StripSegment> = {
  now: { id: 'now', label: NOW_LABEL, size: NOW_TOKENS, role: 'data' },
  tools: { id: 'tools', label: SEG_LABEL.descriptions, size: SIZES.tools, role: 'tool' },
  notes: { id: 'notes', label: SEG_LABEL.notes, size: SIZES.notes, role: 'system' },
  past: { id: 'past', label: PAST, size: SIZES.past, role: 'data', tone: 'light' },
  question: { id: 'question', label: SEG_LABEL.question, size: SIZES.question, role: 'user' },
}
const BASE: SegId[] = ['tools', 'notes', 'past', 'question']
const NOW_FIRST: SegId[] = ['now', ...BASE]
const NOW_LATE: SegId[] = ['tools', 'notes', 'past', 'now', 'question']

/** cached: 캐시에 든 구간(점무늬로 덮는다). after: 이 흐름이 닿은 뒤에 점무늬가 나타난다. more: 구간마다 더하는 값(표시, 옮겨 온 자리) */
const strip = ({ order = BASE, cached = [], after, more = {} }: { order?: SegId[]; cached?: SegId[]; after?: string; more?: Partial<Record<SegId, Partial<StripSegment>>> }): StripEntity => {
  const total = order.includes('now') ? TOTAL_NOW : TOTAL
  return {
    kind: 'strip',
    title: T(`${WINDOW_NAME.ko} · ${fmt(total)}토큰`, `${WINDOW_NAME.en} · ${fmt(total)} tokens`),
    segments: order.map((id) => ({ ...SEG[id], ...(cached.includes(id) ? { overlay: 'cache' as const, ...(after ? { overlayAfter: after } : {}) } : {}), ...more[id] })),
    tagged: true,
    width: { wide: 300, tall: 180 },
    at: POS.window,
    legendAt: POS.legend,
  }
}
const FRONT_SEGS: SegId[] = ['tools', 'notes']

/** 캐시는 3단계에서 처음 선다 */
const stage = ({ window, withCache = true, cards }: { window: StripEntity; withCache?: boolean; cards: Record<string, Entity> }): Record<string, Entity> => ({
  window,
  model,
  ...(withCache ? { cache } : {}),
  ...cards,
})

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })
const FRONT_LABEL = T('앞부분', 'Front')
const REST_LABEL = T('뒷부분', 'Rest')

const grown = card({
  title: T('안내를 늘리기 전과 후', 'Before and after'),
  lines: [
    word(T('요청 하나', 'Tokens'), T(`${fmt(READ)} → ${fmt(TOTAL)}토큰`, `${fmt(READ)} → ${fmt(TOTAL)}`)),
    word(T('첫 글자까지', 'First token'), T(`${s1(FIRST_WAIT)} → ${s1(SLOW)}초`, `${s1(FIRST_WAIT)} → ${s1(SLOW)} s`)),
    word(T('월 읽기', 'Monthly cost'), T(`${fmt(BEFORE_COST)}달러 → ${fmt(PLAIN.total)}달러`, `$${fmt(BEFORE_COST)} → $${fmt(PLAIN.total)}`), true),
  ],
})
const same = card({
  title: T('요청끼리 비교하면', 'From one request to the next'),
  lines: [word(FRONT_LABEL, T(`${fmt(FRONT)} · 똑같음`, `${fmt(FRONT)}, identical`), true), word(REST_LABEL, T(`${fmt(REST)} · 다름`, `${fmt(REST)}, different`))],
})
const reads = ({ title, cached, fresh }: { title: Text; cached: number; fresh: number }) => card({ title, lines: [word(FROM_CACHE, num(cached), true), word(FRESH, num(fresh))] })
const stored = card({ title: T('첫 요청', 'First request'), lines: [word(FRESH, num(TOTAL)), word(T('캐시에 저장', 'Stored in the cache'), num(FRONT), true)] })
const sum = ({ title, front, rest, total, frontLabel }: { title: Text; front: number; rest: number; total: number; frontLabel: Text }) =>
  card({ title, lines: [word(frontLabel, usd(front)), op('+', REST_LABEL, usd(rest)), op('=', T('한 달 읽기', 'Monthly cost'), usd(total), true)] })
const order = card({
  title: T('앞에서 뒤로 놓는 순서', 'Order, front to back'),
  lines: [
    word(SEG_LABEL.descriptions, T('거의 안 바뀜', 'almost never')),
    word(SEG_LABEL.notes, T('가끔 바뀜', 'sometimes')),
    word(PAST, T('고객마다 다름', 'per customer')),
    word(T('시각 · 질문', 'Time, question'), T('요청마다 바뀜', 'every time'), true),
  ],
})
/** 9단계: 앞부분을 두 번 읽는 비용. 막대의 길이는 보통 요금으로 한 번 읽는 비용의 몇 배인지에 비례한다 */
const times = (n: number) => T(`${n}배`, `${n}×`)
const twice: BarsEntity = {
  kind: 'bars',
  title: T('앞부분을 두 번 읽는 비용', 'Cost of reading the front twice'),
  items: [
    { label: T('캐시 없이', 'No cache'), p: TIMES.none / TIMES.expired, text: times(TIMES.none) },
    { label: T('사라지기 전에', 'Before it expires'), p: TIMES.reused / TIMES.expired, text: times(TIMES.reused) },
    { label: T('사라진 뒤에', 'After it expires'), p: 1, text: times(TIMES.expired) },
  ],
  at: POS.card,
}
const recapCard = card({
  title: T('프롬프트 캐시', 'Prompt caching'),
  lines: [
    word(T('저장하는 것', 'Stores'), T('똑같은 앞부분', 'the shared front')),
    word(T('줄어드는 것', 'Cuts'), T('비용 · 첫 글자까지', 'cost and wait')),
    word(T('놓는 순서', 'Order'), T('바뀌는 것은 뒤로', 'changes go last'), true),
    word(T('남는 시간', 'Lasts'), T('잠깐', 'a few minutes')),
  ],
})

// ── 선과 흐름 ─────────────────────────────────────────────

/** 받는 글을 읽는 선. 안내부터 새로 읽을 때는 안내에서, 뒷부분만 읽을 때는 지난 대화에서 나간다. 안내 구간에서는 한 줄 위의 표시 라벨과 겹치지 않도록 뒤쪽에서 나간다 */
const readFrom = (segment: SegId, label: Text = T('읽기', 'read')): Link => ({
  from: 'window',
  to: 'model',
  fromAnchor: segment === 'notes' ? { segment, at: 0.8 } : { segment },
  toAnchor: { roof: 0.3, across: 0.3 },
  over: { wide: 14, tall: 14 },
  label,
})
const storeLink: Link = { from: 'model', to: 'cache', fromAnchor: { roof: 0.7, across: 0.9 }, toAnchor: { roof: 0.7, across: 0.8 }, over: { wide: 40, tall: 30 }, label: T('저장', 'store') }
const reuseLink: Link = { from: 'cache', to: 'model', fromAnchor: { roof: 0.7, across: 0.25 }, toAnchor: { roof: 0.1, across: 0.55 }, over: { wide: 40, tall: 30 }, label: T('꺼내 쓰기', 'reuse') }

type Run = Pick<Scene, 'links' | 'flows'>
/** 읽기 묶음의 길이는 새로 읽는 양에 비례한다(9,000토큰이면 점 36개) */
const dots = (tokens: number) => Math.max(2, Math.round(tokens / 250))
/** 요청 하나. cached가 0보다 크면 캐시에서 함께 꺼내고, save면 다 읽은 뒤 앞부분을 저장한다 */
const request = ({ key, cached, fresh, from, save = false }: { key: string; cached: number; fresh: number; from: SegId; save?: boolean }): Run => {
  const flows: Flow[] = [burst({ id: `read-${key}`, route: 'read', kind: 'prompt', count: dots(fresh), gap: 6 })]
  if (cached > 0) flows.push(burst({ id: `reuse-${key}`, route: 'reuse', kind: 'result', count: 3, gap: 12 }))
  if (save) flows.push(burst({ id: `store-${key}`, route: 'store', kind: 'result', count: 3, gap: 12, after: `read-${key}` }))
  return { links: { read: readFrom(from), ...(cached > 0 ? { reuse: reuseLink } : {}), ...(save ? { store: storeLink } : {}) }, flows }
}
const hitRun = request({ key: 'hit', cached: FRONT, fresh: REST, from: 'past' })

// ── 8단계 직접 해 보기 ───────────────────────────────────────

export const changedView = (value: ControlValue) => {
  const changed = CHANGED.find((c) => c === value) ?? 'notes'
  const cached = cachedBefore(changed)
  const fresh = TOTAL_NOW - cached
  const segs = NOW_LATE.slice(0, NOW_LATE.indexOf(changed)).filter((id) => FRONT_SEGS.includes(id))
  const scene: Scene = {
    entities: stage({
      window: strip({ order: NOW_LATE, cached: segs, more: { [changed]: { mark: T('바뀜', 'changed'), ...(changed === 'question' ? {} : { markRow: 1 as const }) } } }),
      cards: { reads: reads({ title: T('이 요청이 읽는 글', 'What this request reads'), cached, fresh }) },
    }),
    ...request({ key: `changed-${changed}`, cached, fresh, from: changed === 'question' ? 'past' : 'notes', save: changed !== 'question' }),
  }
  const announce = T(
    `${CHANGED_LABEL.ko}: ${CHANGED_NAME[changed].ko}. 캐시에서 ${fmt(cached)}토큰, 새로 ${fmt(fresh)}토큰을 읽어요. 첫 글자까지 ${s1(firstAfter(fresh))}초.`,
    `What changed: ${CHANGED_NAME[changed].en}. ${fmt(cached)} tokens from the cache, ${fmt(fresh)} read fresh. First token at ${s1(firstAfter(fresh))} seconds.`,
  )
  return { scene, metrics: chips({ cached, first: firstAfter(fresh) }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('늘어난 안내', 'Longer notes'),
    chapter: 'problem',
    title: T('안내를 늘리자 비용과 기다리는 시간이 늘었어요', 'Longer notes, higher cost, longer wait'),
    body: [
      T(
        `쇼핑몰 운영자가 챗봇의 답을 더 정확하게 만들려고 배송·환불 규정과 상품 안내를 통째로 넣고, 쓸 수 있는 도구도 늘렸어요. 답은 좋아졌지만, 요청 하나에서 모델이 받는 글이 ${fmt(READ)}토큰에서 ${fmt(TOTAL)}토큰으로 늘었어요. 토큰은 모델이 글을 읽고 쓰는 단위이고, 요청은 챗봇 앱이 모델에게 글을 보내고 답을 한 번 받는 일이에요.`,
        `To get more accurate answers, the shop owner gave the chatbot the full shipping and return rules and all the product notes, plus more tools. The answers improved, but the text the model receives in one request grew from ${fmt(READ)} tokens to ${fmt(TOTAL)}. (A token is the small piece of text a model reads and writes in. A request is one round trip: the chatbot app sends text to the model and gets one reply.)`,
      ),
      T(
        `읽을 글이 늘자 첫 글자가 뜨기까지 걸리는 시간이 ${s1(FIRST_WAIT)}초에서 ${s1(SLOW)}초로 길어졌어요. 한 달 동안 읽는 비용도 ${fmt(BEFORE_COST)}달러에서 ${fmt(PLAIN.total)}달러로 뛰었어요. "${NAPKIN.title.ko}" 레슨에서 구한 한 달 요청 수 ${fmt(MONTH_REQUESTS)}개로 계산한 값이에요. 숫자와 요금은 모두 예시예요.`,
        `With more to read, the first token now takes ${s1(SLOW)} seconds instead of ${s1(FIRST_WAIT)}. The monthly cost of reading jumped from $${fmt(BEFORE_COST)} to $${fmt(PLAIN.total)}. That's for the ${fmt(MONTH_REQUESTS)} requests a month estimated in "${NAPKIN.title.en}." All the numbers and prices are examples.`,
      ),
    ],
    changes: [
      T(`+ 띠: 모델이 받는 글 ${fmt(TOTAL)}토큰`, `+ Strip: model input, ${fmt(TOTAL)} tokens`),
      T('+ 모델', '+ Model'),
      T('+ 띠 → 모델: 읽기', '+ Strip → model: read'),
      T('+ 표: 안내를 늘리기 전과 후', '+ Table: before and after'),
    ],
    metrics: chips({ cost: PLAIN.total, first: SLOW }),
    scene: { entities: stage({ window: strip({}), withCache: false, cards: { grown } }), ...request({ key: 'all', cached: 0, fresh: TOTAL, from: 'notes' }) },
  },
  {
    short: T('같은 앞부분', 'Same front'),
    chapter: 'setup',
    title: T('앞부분은 요청마다 똑같아요', 'The front is the same in every request'),
    body: [
      T(
        `늘어난 글을 들여다봐요. 앞쪽에 있는 도구 설명과 쇼핑몰 안내 ${fmt(FRONT)}토큰은 어느 고객이 물어도 글자 하나까지 똑같아요. 요청마다 달라지는 것은 뒤쪽의 지난 대화와 질문 ${fmt(REST)}토큰뿐이에요.`,
        `Look at what the longer text is made of. The tool notes and shop notes at the front, ${fmt(FRONT)} tokens in all, are identical to the letter no matter which customer is asking. Only the past chat and the question at the end, ${fmt(REST)} tokens, differ from one request to the next.`,
      ),
      T(
        `모델은 앞 요청을 기억하지 않아서 하루 ${fmt(DAY_REQUESTS)}개의 요청마다 이 ${fmt(FRONT)}토큰을 처음부터 다시 읽어요. 합치면 하루 ${big(FRONT * DAY_REQUESTS).ko} 토큰이에요. 같은 글을 읽는데도 비용과 시간이 요청마다 새로 들었어요.`,
        `The model doesn't remember earlier requests, so each of the ${fmt(DAY_REQUESTS)} requests a day reads those ${fmt(FRONT)} tokens from scratch. That adds up to ${big(FRONT * DAY_REQUESTS).en} tokens a day. The shop has been paying, in money and in waiting, to read the same text over and over.`,
      ),
    ],
    changes: [
      T('- 표: 안내를 늘리기 전과 후', '- Table: before and after'),
      T('+ 띠의 표시: 늘 같음, 다름', '+ Marks on the strip: always the same, differs'),
      T(`+ 표: 앞부분 ${fmt(FRONT)}, 뒷부분 ${fmt(REST)}`, `+ Table: front ${fmt(FRONT)}, rest ${fmt(REST)}`),
    ],
    metrics: chips({ cost: PLAIN.total, first: SLOW }),
    scene: {
      entities: stage({ window: strip({ more: { notes: { mark: T('늘 같음', 'always the same'), markRow: 1 }, past: { mark: T('다름', 'differs') } } }), withCache: false, cards: { same } }),
      ...request({ key: 'all', cached: 0, fresh: TOTAL, from: 'notes' }),
    },
  },
  {
    short: T('저장하기', 'Storing it'),
    chapter: 'technique',
    title: T('첫 요청에서 앞부분을 저장해 둬요', 'Store the front on the first request'),
    body: [
      T(
        '모델은 글을 읽으면서 답을 쓰는 데 필요한 계산을 해 둬요. 글을 읽는 비용과 시간은 이 계산 때문에 들어요. 그러니 앞부분이 늘 똑같다면 그 계산 결과를 저장해 두었다가 다음 요청에서 꺼내 쓰면 돼요. 모델이 받는 글을 프롬프트(prompt)라고도 해서, 이 방법을 <span class="term">프롬프트 캐시</span>(prompt caching)라고 불러요.',
        'As it reads, the model does the calculations it needs for writing an answer. That\'s where the cost and time of reading go. So when the opening part never changes, you can store the result of those calculations and use it again on the next request. The text a model receives is also called a prompt, so this is known as <span class="term">prompt caching</span>.',
      ),
      T(
        `첫 요청 때는 아직 저장된 것이 없어서 모델이 ${fmt(TOTAL)}토큰을 다 읽어요. 첫 글자가 뜨기까지 걸리는 시간도 ${s1(SLOW)}초 그대로예요. 다 읽은 다음에는 앞부분 ${fmt(FRONT)}토큰의 계산 결과를 캐시라는 저장 공간에 넣어요. 띠에서 점무늬로 덮인 곳이 저장된 앞부분이에요.`,
        `On the first request nothing is stored yet, so the model reads all ${fmt(TOTAL)} tokens and the first token still takes ${s1(SLOW)} seconds. After that, the result for the ${fmt(FRONT)}-token front goes into the cache, the place where results are kept. The dotted part of the strip is what's been stored.`,
      ),
    ],
    forBuilders: T(
      '실제로 저장하는 것은 토큰마다 계산한 키와 값(KV)이에요. 자동으로 저장해 주는 API도 있고, 어디까지 저장할지 요청에 표시해야 하는 API도 있어요. 앞부분이 너무 짧으면 저장하지 않아요. 그 기준은 모델에 따라 500~4,000토큰쯤으로 다르니 문서에서 확인해요.',
      "What's stored is the key and value (KV) for each token. Some APIs cache automatically. Others need you to mark in the request how far to cache. A front that's too short isn't cached at all. The minimum runs from roughly 500 to 4,000 tokens depending on the model, so check the docs.",
    ),
    changes: [
      T('- 띠의 표시 둘 · 표', '- Both marks on the strip, and the table'),
      T('+ 캐시', '+ Cache'),
      T('+ 모델 → 캐시: 저장', '+ Model → cache: store'),
      T('+ 띠의 앞부분에 점무늬(저장한 뒤)', '+ Dots over the front of the strip (once stored)'),
      T('+ 표: 첫 요청', '+ Table: first request'),
      T('~ 지표 칩: 캐시에서 읽음 0, 월 읽기 비용 —', '~ Metric chips: 0 read from cache, monthly cost —'),
    ],
    metrics: chips({ cached: 0, first: SLOW }),
    scene: { entities: stage({ window: strip({ cached: FRONT_SEGS, after: 'store-first' }), cards: { stored } }), ...request({ key: 'first', cached: 0, fresh: TOTAL, from: 'notes', save: true }) },
  },
  {
    short: T('꺼내 쓰기', 'Reusing it'),
    chapter: 'insight',
    title: T('두 번째 요청부터는 뒷부분만 새로 읽어요', 'From the second request on, only the rest is read'),
    body: [
      T(
        `다른 고객이 물어도 앞부분은 똑같아요. 그래서 앞부분 ${fmt(FRONT)}토큰은 캐시에 있는 계산 결과를 꺼내 쓰고, 지난 대화와 질문 ${fmt(REST)}토큰만 새로 읽어요. 첫 글자가 뜨는 때는 ${s1(SLOW)}초에서 ${s1(FAST)}초로 앞당겨져요. 이제부터 띠의 점무늬는 이 요청이 캐시에서 읽는 부분이에요.`,
        `Another customer asks, and the front is still the same. So those ${fmt(FRONT)} tokens come from the results in the cache, and the model reads only the ${fmt(REST)} tokens of past chat and question. The first token appears at ${s1(FAST)} seconds instead of ${s1(SLOW)}. From here on, the dots show what this request reads from the cache.`,
      ),
      T(
        '답을 저장해 두었다가 꺼내는 것은 아니에요. 모델은 이번에도 받은 글 전체를 바탕으로 답을 새로 써요. 앞부분을 읽는 계산만 건너뛰기 때문에 캐시를 써도 답은 나빠지지 않아요.',
        "The cache doesn't hold answers. The model still writes a new answer based on all the text it received. It only skipped the calculations for the front, so using the cache doesn't make answers worse.",
      ),
    ],
    forBuilders: T(
      'API 응답에는 캐시에서 읽은 토큰 수가 따로 와요. 이 수를 기록해 두고, 읽은 토큰 전체에서 차지하는 비율(캐시 적중률)을 지켜봐요. 새 버전을 배포한 뒤 계속 0이라면, 앞부분에 요청마다 바뀌는 것이 섞이지 않았는지, 캐시 설정이 빠지지 않았는지 확인해요.',
      'API responses report how many tokens came from the cache. Log that number and watch its share of the total, the cache hit rate. If it stays at zero after a deploy, check whether something in the front now changes on every request, or whether the cache setting got dropped.',
    ),
    changes: [
      T('- 모델 → 캐시: 저장', '- Model → cache: store'),
      T('+ 캐시 → 모델: 꺼내 쓰기', '+ Cache → model: reuse'),
      T('~ 읽기: 뒷부분에서 나가는 짧은 묶음', '~ Read: a short bunch, from the rest of the strip'),
      T('~ 표: 캐시에서 읽음, 새로 읽음', '~ Table: read from cache, read fresh'),
      T(`~ 지표 칩: 캐시에서 읽음 ${fmt(FRONT)}, 첫 글자까지 ${s1(FAST)}초`, `~ Metric chips: ${fmt(FRONT)} read from cache, ${s1(FAST)} s to first token`),
    ],
    metrics: chips({ cached: FRONT, first: FAST }),
    scene: { entities: stage({ window: strip({ cached: FRONT_SEGS }), cards: { reads: reads({ title: T('두 번째 요청', 'Second request'), cached: FRONT, fresh: REST }) } }), ...hitRun },
  },
  {
    short: T('줄어든 비용', 'Lower cost'),
    chapter: 'insight',
    title: T(`한 달 동안 읽는 비용이 ${fmt(HIT.total)}달러로 줄어요`, `A month of reading drops to $${fmt(HIT.total)}`),
    body: [
      T(
        `캐시에서 읽는 토큰은 요금이 싸요. 여기서는 보통 읽기 요금의 10분의 1이라고 할게요. 그러면 앞부분을 읽는 비용은 한 달 ${fmt(PLAIN.front)}달러에서 ${fmt(HIT.front)}달러로 줄고, 새로 읽는 뒷부분은 ${fmt(PLAIN.rest)}달러 그대로예요. 둘을 합치면 ${fmt(PLAIN.total)}달러이던 비용이 ${fmt(HIT.total)}달러가 돼요.`,
        `Tokens read from the cache are cheaper. Say they cost a tenth of the normal reading price. Reading the front goes from $${fmt(PLAIN.front)} a month to $${fmt(HIT.front)}. The rest is still read fresh, so it stays at $${fmt(PLAIN.rest)}. Together that's $${fmt(HIT.total)}, down from $${fmt(PLAIN.total)}.`,
      ),
      T(
        '대신 저장할 때는 요금이 조금 더 붙어요. 보통 읽기 요금보다 4분의 1을 더 낸다고 해 볼게요. 요청이 끊이지 않는 쇼핑몰에서는 저장할 일이 가끔만 생기므로 이 계산에서는 뺐어요. 답을 쓰는 비용은 캐시와 상관없이 그대로예요.',
        "The catch is that storing costs a little extra. Say it's a quarter more than the normal reading price. In a shop where requests keep coming, storing happens only now and then, so it's left out of this math. The cost of writing answers doesn't change with caching.",
      ),
    ],
    forBuilders: T(
      '할인율과 저장 요금은 회사마다 달라요. 저장할 때 따로 받지 않는 곳도 있고, 저장해 둔 시간만큼 받는 곳도 있어요. 계산하기 전에 요금표에서 저장, 캐시 읽기, 보통 읽기의 요금을 각각 찾아봐요.',
      'The discount and the storing price vary by company. Some charge nothing extra to store, and some charge for how long you keep it. Before doing the math, find three lines on the price list: cache write, cache read and regular input.',
    ),
    changes: [
      T('- 표: 두 번째 요청', '- Table: second request'),
      T(`+ 표: 앞부분 ${fmt(HIT.front)}달러 + 뒷부분 ${fmt(HIT.rest)}달러 = ${fmt(HIT.total)}달러`, `+ Table: front $${fmt(HIT.front)} + rest $${fmt(HIT.rest)} = $${fmt(HIT.total)}`),
      T(`~ 지표 칩: 월 읽기 비용 ${fmt(HIT.total)}달러`, `~ Metric chips: $${fmt(HIT.total)} a month for reading`),
    ],
    metrics: chips({ cached: FRONT, cost: HIT.total, first: FAST }),
    scene: { entities: stage({ window: strip({ cached: FRONT_SEGS }), cards: { sum: sum({ title: T('캐시를 쓸 때', 'With the cache'), ...HIT, frontLabel: T('앞부분(캐시)', 'Front (cached)') }) } }), ...hitRun },
  },
  {
    short: T('맨 앞의 한 줄', 'One line up front'),
    chapter: 'problem',
    title: T('맨 앞의 한 줄이 바뀌면 캐시를 못 써요', 'One changed line at the front breaks the cache'),
    body: [
      T(
        `"오늘 안에 보내 주나요?"에 답하려면 챗봇이 지금 시각을 알아야 해요. 운영자는 맨 앞에 "지금: 12월 11일 오후 3시 12분 7초"라는 ${NOW_TOKENS}토큰짜리 한 줄을 더했어요. 그러자 캐시에서 읽는 토큰이 0이 됐어요.`,
        `To answer "Will it ship today?" the chatbot has to know what time it is. So the owner added one ${NOW_TOKENS}-token line at the very front: "Now: December 11, 3:12:07 p.m." After that, not a single token came from the cache.`,
      ),
      T(
        `캐시는 맨 앞부터 글이 똑같은 부분까지만 쓸 수 있어요. 모델은 앞에 나온 글을 모두 반영해 계산하기 때문에, 앞에서 한 글자만 달라져도 그 뒤의 계산 결과는 쓸 수 없어요. 시각은 요청마다 바뀌니 매번 처음부터 읽고 매번 새로 저장해요. 저장 요금까지 붙어서 한 달에 ${fmt(BROKEN.total)}달러가 들어요. 캐시를 쓰지 않을 때의 ${fmt(BROKEN_PLAIN.total)}달러보다도 많아요.`,
        `A cache only works from the very beginning up to the first difference. Each calculation the model makes while reading builds on everything before it, so if one character near the front changes, nothing calculated after it fits anymore. The time is new on every request, so every request reads from the start and stores the front again. With the extra price for storing, that's $${fmt(BROKEN.total)} a month, more than the $${fmt(BROKEN_PLAIN.total)} it would cost with no cache at all.`,
      ),
    ],
    forBuilders: T(
      '시각, 요청 번호, 고객 이름, 매번 순서가 바뀌는 도구 목록이나 JSON 키는 자기도 모르게 앞부분에 섞이기 쉬워요. 두 요청의 앞부분이 글자 하나까지 같은지 비교하는 테스트를 만들어 두면 금방 찾을 수 있어요. 도구 설명을 늘 맨 앞에 두는 API도 많아요. 그런 API에서는 안내의 첫 줄에 시각을 적어도 도구 설명까지는 꺼내 쓸 수 있지만, 안내부터는 새로 읽어요.',
      'Things that sneak into the front: timestamps, request IDs, customer names, and tool lists or JSON keys that come out in a different order each time. A test that compares the front of two requests byte for byte will catch them. Many APIs always place the tool notes first. There, a time on the first line of the shop notes can leave the tool notes reusable, but everything from the shop notes on is still read again.',
    ),
    changes: [
      T(`+ 띠의 맨 앞: 지금 시각 ${NOW_TOKENS}토큰, 표시 "요청마다 바뀜"`, `+ Very front of the strip: current time, ${NOW_TOKENS} tokens, marked "New every request"`),
      T('- 띠의 점무늬, 캐시 → 모델: 꺼내 쓰기', '- The dots on the strip, and cache → model: reuse'),
      T('~ 읽기: 다시 전부', '~ Read: everything again'),
      T('+ 모델 → 캐시: 요청마다 저장', '+ Model → cache: store, on every request'),
      T(`~ 표: 앞부분 ${fmt(BROKEN.front)}달러 + 뒷부분 ${fmt(BROKEN.rest)}달러 = ${fmt(BROKEN.total)}달러`, `~ Table: front $${fmt(BROKEN.front)} + rest $${fmt(BROKEN.rest)} = $${fmt(BROKEN.total)}`),
      T(`~ 지표 칩: 캐시에서 읽음 0, 월 읽기 비용 ${fmt(BROKEN.total)}달러, 첫 글자까지 ${s1(SLOW)}초`, `~ Metric chips: 0 read from cache, $${fmt(BROKEN.total)} a month, ${s1(SLOW)} s to first token`),
    ],
    metrics: chips({ cached: 0, cost: BROKEN.total, first: firstAfter(TOTAL_NOW), bad: true }),
    scene: {
      entities: stage({
        window: strip({ order: NOW_FIRST, more: { now: { mark: EVERY } } }),
        cards: { sum: sum({ title: T('맨 앞에 시각이 있을 때', 'With the time at the front'), ...BROKEN, frontLabel: T('앞부분(매번 저장)', 'Front (stored anew)') }) },
      }),
      ...request({ key: 'broken', cached: 0, fresh: TOTAL_NOW, from: 'notes', save: true }),
    },
  },
  {
    short: T('놓는 순서', 'The order'),
    chapter: 'solution',
    title: T('바뀌는 것은 뒤에 놓아요', 'Put what changes at the end'),
    body: [
      T(
        `시각을 빼지 않아도 돼요. 질문 바로 앞으로 옮기기만 하면 앞부분 ${fmt(FRONT)}토큰이 다시 똑같아져서 캐시에서 읽을 수 있어요. 모델이 받는 글은 한 글자도 줄지 않았는데 한 달 동안 읽는 비용은 ${fmt(BROKEN.total)}달러에서 ${fmt(MOVED.total)}달러로 줄어요.`,
        `You don't have to drop the time. Move it to right before the question, and the ${fmt(FRONT)}-token front is identical again and comes from the cache. The model gets exactly as much text as before, but the monthly cost goes from $${fmt(BROKEN.total)} to $${fmt(MOVED.total)}.`,
      ),
      T(
        '그래서 모델이 받는 글은 덜 바뀌는 것부터 순서대로 놓아요. 거의 바뀌지 않는 도구 설명이 맨 앞이고, 가끔 고치는 쇼핑몰 안내와 고객마다 다른 지난 대화가 그다음이에요. 요청마다 바뀌는 시각과 질문은 맨 뒤에 놓아요.',
        'So arrange the model input from what changes least to what changes most: tool notes, which hardly ever change, then the shop notes, which are edited now and then, then the past chat, which differs by customer, and last the time and the question, which are new on every request.',
      ),
    ],
    forBuilders: T(
      `한 대화 안에서는 지난 대화도 앞에서부터 똑같아요. 새 메시지를 끝에 덧붙이기만 하면 다음 요청은 지난 대화까지 캐시에서 읽을 수 있어요. 앞의 대화를 요약해 바꾸면("${MEMORY.title.ko}" 레슨) 그 자리부터는 캐시를 쓰지 못하니, 자주 조금씩 줄이기보다 가끔 한 번에 많이 줄이는 편이 나아요.`,
      `Within one conversation, the past chat stays identical from the start too. If you only ever add new messages at the end, the next request reads the past chat from the cache as well. Replacing earlier turns with a summary ("${MEMORY.title.en}") breaks the cache from that point on, so it's better to compact a lot once in a while than a little all the time.`,
    ),
    changes: [
      T('~ 띠: 지금 시각이 맨 앞에서 질문 앞으로', '~ Strip: the current time moves from the front to just before the question'),
      T('- 띠의 표시: 요청마다 바뀜', '- Mark on the strip: New every request'),
      T('+ 띠의 앞부분에 점무늬', '+ Dots over the front of the strip'),
      T('- 모델 → 캐시: 저장', '- Model → cache: store'),
      T('+ 캐시 → 모델: 꺼내 쓰기', '+ Cache → model: reuse'),
      T('~ 읽기: 다시 짧은 묶음', '~ Read: a short bunch again'),
      T('~ 표: 앞에서 뒤로 놓는 순서', '~ Table: order, front to back'),
      T(`~ 지표 칩: 캐시에서 읽음 ${fmt(FRONT)}, 월 읽기 비용 ${fmt(MOVED.total)}달러, 첫 글자까지 ${s1(FAST)}초`, `~ Metric chips: ${fmt(FRONT)} read from cache, $${fmt(MOVED.total)} a month, ${s1(FAST)} s to first token`),
    ],
    metrics: chips({ cached: FRONT, cost: MOVED.total, first: firstAfter(REST + NOW_TOKENS) }),
    scene: {
      entities: stage({ window: strip({ order: NOW_LATE, cached: FRONT_SEGS, more: { now: { movedFrom: ['now'] } } }), cards: { order } }),
      ...request({ key: 'moved', cached: FRONT, fresh: REST + NOW_TOKENS, from: 'past' }),
    },
  },
  {
    short: T('바뀐 자리', 'Where it changed'),
    chapter: 'insight',
    title: T('바뀐 자리부터 뒤는 모두 새로 읽어요', 'Everything from the change onward is read again'),
    body: [
      T(
        `운영자도 언젠가는 안내를 고치게 돼요. 그림 아래 직접 해 보기의 "${CHANGED_LABEL.ko}"에서 하나씩 골라 보세요. 고객의 질문만 바뀌면 저장해 둔 앞부분 ${fmt(FRONT)}토큰을 모두 캐시에서 읽어요. 지난 대화와 시각은 저장해 두지 않아서 늘 새로 읽어요. 쇼핑몰 안내 한 줄을 고치면 그 앞의 도구 설명 ${fmt(cachedBefore('notes'))}토큰만 캐시에서 읽고, 도구 설명을 고치면 캐시에서 읽는 것이 없어요.`,
        `Sooner or later the owner will edit the notes. In Try it, under the picture, go through the choices in "${CHANGED_LABEL.en}." If only the question changes, the whole stored front, ${fmt(FRONT)} tokens, comes from the cache. (The past chat and the time were never stored, so they're always read fresh.) Edit one line of the shop notes, and only the ${fmt(cachedBefore('notes'))} tokens of tool notes before it come from the cache. Edit the tool notes, and nothing does.`,
      ),
      T(
        '다행히 이런 일은 고친 뒤 첫 요청에서 한 번만 일어나요. 그 요청이 새 앞부분을 저장하면 다음 요청부터는 다시 캐시에서 읽어요. 가끔 고치는 것은 괜찮아요. 요청마다 바뀌는 글이 앞에 있을 때 문제가 돼요.',
        'Luckily this happens only once, on the first request after the edit. That request stores the new front, and the next ones read from the cache again. An edit now and then is fine. The trouble comes when something at the front changes on every request.',
      ),
    ],
    forBuilders: T(
      '어디까지 저장할지 직접 표시하는 API라면 도구 설명 끝과 안내 끝에 따로 표시해야 이 그림처럼 앞쪽만이라도 꺼내 쓸 수 있어요. 표시가 안내 끝에 하나뿐이면 안내를 고쳤을 때 도구 설명도 함께 새로 읽을 수 있어요. 다른 모델로 바꾸면 캐시도 처음부터 다시 저장해야 해요.',
      "If your API has you mark what to cache, mark the end of the tool notes and the end of the shop notes separately. That's what lets the first part be reused, as in the picture. With a single mark at the end of the shop notes, an edit there can mean reading the tool notes again too. Switching to another model starts the cache from zero.",
    ),
    changes: [
      T(`+ 직접 해 보기: ${CHANGED_LABEL.ko}(처음은 쇼핑몰 안내 한 줄)`, `+ Try it: ${CHANGED_LABEL.en} (starts at a line in the shop notes)`),
      T('- 표: 앞에서 뒤로 놓는 순서', '- Table: order, front to back'),
      T('+ 띠의 표시: 바뀜', '+ Mark on the strip: changed'),
      T('~ 띠의 점무늬 · 읽기 묶음 · 지표 칩: 고른 것을 따라요(월 읽기 비용은 —)', '~ Dots on the strip, read bunch and metric chips: follow your choice (monthly cost —)'),
      T('+ 모델 → 캐시: 저장(안내나 도구 설명을 고쳤을 때)', '+ Model → cache: store (when the shop notes or tool notes change)'),
      T('+ 표: 이 요청이 읽는 글', '+ Table: what this request reads'),
    ],
    control: { type: 'choice', id: 'changed', label: CHANGED_LABEL, options: CHANGED.map((v) => ({ value: v, label: CHANGED_NAME[v] })), initial: 'notes' },
    view: changedView,
    ...(() => {
      const v = changedView('notes')
      return { metrics: v.metrics, scene: v.scene }
    })(),
  },
  {
    short: T('잠깐만 남아요', 'It expires'),
    chapter: 'tradeoff',
    title: T('저장한 앞부분은 잠깐만 남아요', "The stored front doesn't last long"),
    body: [
      T(
        `캐시는 계속 남아 있지 않아요. 여기서는 마지막으로 쓴 뒤 ${KEPT_MINUTES}분이 지나면 사라진다고 할게요. 낮에는 질문이 몇 초마다 오니 캐시가 늘 남아 있어요. 하지만 한밤중에 앞 요청보다 10분 늦게 온 요청은 앞부분을 다시 읽고 다시 저장해야 해요.`,
        `A cache doesn't stay around forever. Here, say it disappears ${KEPT_MINUTES} minutes after it was last used. During the day questions come in every few seconds, so it's always there. But late at night, a request that arrives 10 minutes after the last one has to read the front and store it all over again.`,
      ),
      T(
        `그래서 앞부분을 두 번 읽는 비용은 다음 요청이 언제 오느냐에 따라 달라져요. 보통 요금으로 한 번 읽는 비용을 기준으로 하면, 캐시를 쓰지 않을 때는 ${TIMES.none}배예요. 사라지기 전에 오면 저장 1.25배에 캐시 읽기 0.1배를 더해 ${TIMES.reused}배로 줄고, 사라진 뒤에 오면 두 번 다 저장하느라 ${TIMES.expired}배로 늘어요. 하루에 몇 번만 쓰는 챗봇이라면 캐시가 오히려 손해일 수 있어요.`,
        `So the cost of reading the front twice depends on when the second request arrives. Call the normal price of reading it once 1. Without a cache, two readings cost ${TIMES.none}. If the request comes before the cache expires, it's 1.25 to store plus 0.1 to read back, ${TIMES.reused} in all. If it comes after, both requests pay to store, and that makes ${TIMES.expired}. For a chatbot that's used only a few times a day, caching can end up costing more.`,
      ),
    ],
    forBuilders: T(
      '캐시가 남아 있는 시간은 회사마다 달라요. 저장 요금을 더 내면 시간을 늘려 주는 곳도 있어요. 요청이 한꺼번에 몰리면, 첫 요청이 저장을 마치기 전에 온 요청은 캐시를 쓰지 못해요. 앞부분이 같은 요청을 여러 개 보낼 때는 하나를 먼저 보낸 다음 나머지를 보내요.',
      "How long a cache lasts varies by company, and some offer a longer life for a higher storing price. When requests arrive in a burst, those that come in before the first one has finished storing can't use the cache. If you're sending many requests with the same front, send one first, then the rest.",
    ),
    changes: [
      T('- 직접 해 보기', '- Try it'),
      T('- 띠의 점무늬 · 표시, 캐시 → 모델: 꺼내 쓰기', '- The dots and mark on the strip, and cache → model: reuse'),
      T('~ 읽기: 다시 전부, 그 뒤 저장', '~ Read: everything again, then store'),
      T('- 표: 이 요청이 읽는 글', '- Table: what this request reads'),
      T(`+ 막대: 앞부분을 두 번 읽는 비용 ${TIMES.none} · ${TIMES.reused} · ${TIMES.expired}배`, `+ Bars: cost of reading the front twice, ${TIMES.none}×, ${TIMES.reused}×, ${TIMES.expired}×`),
      T(`~ 지표 칩: 캐시에서 읽음 0, 첫 글자까지 ${s1(SLOW)}초`, `~ Metric chips: 0 read from cache, ${s1(SLOW)} s to first token`),
    ],
    metrics: chips({ cached: 0, first: firstAfter(TOTAL_NOW) }),
    scene: { entities: stage({ window: strip({ order: NOW_LATE }), cards: { twice } }), ...request({ key: 'expired', cached: 0, fresh: TOTAL_NOW, from: 'notes', save: true }) },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('프롬프트 캐시', 'Prompt caching'),
    body: [
      T(
        `안내를 늘리자 요청마다 ${fmt(TOTAL)}토큰을 읽게 됐지만, 그 가운데 ${fmt(FRONT)}토큰은 늘 똑같은 앞부분이었어요. 그 계산 결과를 저장해 두고 꺼내 쓰자 한 달 동안 읽는 비용은 ${fmt(PLAIN.total)}달러에서 ${fmt(HIT.total)}달러로 줄고, 첫 글자가 뜨기까지 걸리는 시간은 ${s1(SLOW)}초에서 ${s1(FAST)}초로 짧아졌어요.`,
        `With longer notes, every request read ${fmt(TOTAL)} tokens, but ${fmt(FRONT)} of them, at the front, never changed. Storing the results for that part and reusing them cut a month of reading from $${fmt(PLAIN.total)} to $${fmt(HIT.total)}, and the wait for the first token from ${s1(SLOW)} seconds to ${s1(FAST)}.`,
      ),
      T(
        '캐시는 맨 앞부터 글이 똑같은 부분까지만 쓸 수 있어요. 그래서 요청마다 바뀌는 것은 뒤에 놓고, 캐시가 사라지기 전에 다음 요청이 올 만큼 자주 쓰는지도 살펴봐요.',
        'A cache works only from the beginning up to the first difference. So put whatever changes on every request at the end, and check that requests come often enough to arrive before the cache expires.',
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
      T('- 읽기 · 저장 선, 막대', '- The read and store lines, and the bars'),
      T('+ 띠의 앞부분에 점무늬', '+ Dots over the front of the strip'),
      T('- 띠의 지금 시각', '- Current time on the strip'),
      T('+ 표: 프롬프트 캐시', '+ Table: prompt caching'),
      T('~ 지표 칩: 모두 —', '~ Metric chips: all —'),
    ],
    metrics: chips(),
    scene: { entities: stage({ window: strip({ cached: FRONT_SEGS }), cards: { recap: recapCard } }), links: {}, flows: [] },
  },
]

export const promptCache: Lesson = {
  id: 'prompt-cache',
  title: T('프롬프트 캐시', 'Prompt caching'),
  summary: T(
    '요청마다 똑같은 앞부분을 저장해 두고 꺼내 써서 비용과 기다리는 시간을 줄이고, 무엇이 캐시를 깨는지 알아봐요.',
    'Store the front that every request shares, reuse it to cut cost and waiting, and see what breaks the cache.',
  ),
  minutes: 10,
  level: 'intermediate',
  track: 'builder',
  metrics: [
    { id: 'cached', label: FROM_CACHE, icon: 'file' },
    { id: 'cost', label: T('월 읽기 비용(예시)', 'Monthly reading cost'), icon: 'coins' },
    { id: 'first', label: T('첫 글자까지', 'Time to first token'), icon: 'clock' },
  ],
  legend: ['prompt', 'result'],
  legendNames: {
    prompt: T('새로 읽는 글', 'Text read fresh'),
    result: T('저장한 계산 결과', 'Stored results'),
  },
  goals: [
    { text: T('프롬프트 캐시가 무엇을 저장하고 꺼내 쓰는지 설명할 수 있어요', 'Explain what a prompt cache stores and reuses'), step: 4 },
    { text: T('캐시로 비용이 얼마나 줄지 어림할 수 있어요', 'Estimate how much a cache will save'), step: 5 },
    { text: T('캐시를 깨는 것을 찾아 뒤로 옮길 수 있어요', 'Find what breaks the cache and move it to the end'), step: 7 },
    { text: T('안내를 고치면 어디부터 새로 읽는지 알아요', 'Know how much is read again after an edit'), step: 8 },
    { text: T('캐시가 오히려 손해인 때를 알아볼 수 있어요', 'Recognize when a cache costs more than it saves'), step: 9 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_32 = { NEXT_READY }
