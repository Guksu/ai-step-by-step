// 39강: 문서 질의응답 설계(개발자 과정, 시스템 설계 모듈의 셋째 레슨). 설계는 docs/lessons/39-document-qa.md, 글은 docs/writing.md 7.41절.
// 회사 문서 1,200개를 묻는 사내 챗봇의 이야기 순서: 요구 사항 → 밤마다 색인 → 고친 규정이 하루 늦게 나옴 → 바뀐 문서만 다시 넣고 지운 문서는 지우기 →
// 신입에게 급여표가 유출됨 → 검색 전에 권한 필터 → 출처가 답을 뒷받침하는지 검사 → 근거가 없으면 모른다고 답하고 문의할 팀 안내 → 요구 사항과 비교.
// 숫자는 예시이고 lib/documentQa.ts에서 평가 세트 스무 문항을 하나씩 규칙에 통과시켜 센다.
// 그림에서는 색인 경로(문서 → 나누기 → 저장소)와 질문 경로(직원 → 저장소 → 모델)가 저장소에서 만난다. 구성 요소는 점선 자리(ghost)로 서 있다가 실제가 된다
import type { Badge, BubbleEntity, CardEntity, DeviceEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StoreEntity, Text, TimelineEntity } from '../../engine/types'
import { fmt, metricsOf, phone as shopPhone, T } from '../lib'
import {
  ALL_CHUNKS, BATCH, BATCH_MINUTES, CHECK_SECONDS, CHUNKS_PER_DOC, type Count, countOf, DOC_SECONDS, DOCS, EVERY, EXPENSE_ASK, FETCHED, type Filter, FILTERS, FULL_MINUTES, givenOf, ITEMS, LAG,
  lagText, NEED, NIGHT, OLD, PARKING_ASK, PAY, PAY_ASK, REMOTE_ASK, SALARY, STAFF_COUNT,
} from '../lib/documentQa'
import { burst, model as shopModel, panel, word } from '../lib/toolScene'
import { lessonMeta, MODULES, nextReadyLessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

/** 마지막 버튼의 다음 레슨(개발자 과정) */
const NEXT_READY = nextReadyLessonMeta({ id: 'document-qa', track: 'builder' })
const NEXT_MODULE = NEXT_READY ? MODULES.find((m) => m.lessons.some((l) => l.id === NEXT_READY.id)) : undefined
const REQUIREMENTS = lessonMeta('requirements-to-design')!
const SUPPORT = lessonMeta('support-bot')!
const CHUNKING = lessonMeta('chunking')!
const VECTOR = lessonMeta('vector-search')!
const HYBRID = lessonMeta('hybrid-rerank')!
const CHECKING = lessonMeta('checking-answers')!
const GRADING = lessonMeta('grading')!
const STREAMING = lessonMeta('streaming')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!

// ── 숫자 ──────────────────────────────────────────────────

const N = ITEMS.length
const count = (n: number) => T(`${fmt(n)}개`, fmt(n))
const pct = (n: number) => T(`${n}%`, `${n}%`)
/** 5단계: 거르지 않음 → 6단계: 검색 전에 거르기 → 7단계부터: 출처 검사를 거침 */
const OPEN = countOf({ filter: 'none' })
const TOLD = countOf({ filter: 'model' })
const AFTER = countOf({ filter: 'after' })
const BEFORE = countOf({ filter: 'before' })
const DONE = countOf({ filter: 'before', rewrite: true })
/** 검사에 걸린 답, 다시 써서 고친 답, 근거가 없는 답 */
const FLAGGED = BEFORE.unsupported
const FIXED = FLAGGED - DONE.unsupported
const LEFT = DONE.unsupported

// ── 이름 ──────────────────────────────────────────────────

const STAFF = T('직원', 'Employee')
const STORE = T('청크 저장소', 'Chunk store')
const FILTER = T('권한 필터', 'Permission filter')
const CHECK = T('출처 검사', 'Source check')
const OWNER = T('담당 팀', 'Owner team')
export const WHERE_LABEL = T('필터 위치', 'Where to filter')
type Where = (typeof FILTERS)[number]
export const WHERE_NAMES: Record<Where, Text> = {
  model: T('모델에게 맡기기', 'Leave it to the model'),
  after: T('검색 후', 'After the search'),
  before: T('검색 전', 'Before the search'),
}

// ── 지표 ──────────────────────────────────────────────────

/** 문서 수, 색인 지연(3단계부터), 근거 있는 답과 유출된 답(5단계부터, 평가 세트 스무 문항). 요구 사항 표의 네 줄과 하나씩 짝을 이룬다 */
const chips = ({ lag, c, bad = [] }: { lag?: number; c?: Count; bad?: string[] } = {}): Metrics =>
  metricsOf({ values: { docs: count(DOCS), lag: lag === undefined ? undefined : lagText(lag), backed: c && pct(c.rate), leaks: c && count(c.leaked) }, bad })

// ── 그림 요소 ─────────────────────────────────────────────
// 화살촉은 요소의 앞면에만 닿으므로 두 경로 모두 앞에서 뒤로 간다. 저장소의 오른쪽 앞에서 색인 경로가, 왼쪽 앞에서 질문 경로가 들어오고 모델은 저장소의 뒤에 선다.
// 권한 필터는 검색 전에 거를 때는 저장소의 앞에, 검색 후에 거를 때는 뒤에 세워 언제 거르는지 자리로 보여 준다.
// 7·8단계에서는 답이 나가는 과정을 그리므로 요소가 바뀐다: 모델 → 출처 검사 → 직원

const POS: Record<'docs' | 'split' | 'store' | 'phone' | 'before' | 'after' | 'model' | 'writer' | 'check' | 'reader' | 'team' | 'card', Placement> = {
  docs: { wide: [290, 250], tall: [305, 230] },
  split: { wide: [285, -15], tall: [325, 0] },
  store: { wide: [0, 0], tall: [0, 0] },
  phone: { wide: [-35, 600], tall: [0, 0] },
  before: { wide: [0, 290], tall: [290, 35] },
  after: { wide: [-310, -15], tall: [-260, -260] },
  model: { wide: [-570, -10], tall: [-115, -440] },
  writer: { wide: [65, 400], tall: [0, 40] },
  check: { wide: [25, 100], tall: [105, -105] },
  reader: { wide: [235, -50], tall: [-115, -395] },
  team: { wide: [-285, 75], tall: [-280, -255] },
  card: { wide: [7.4, 0.1], tall: [0.12, 9.9] },
}
type Anchor = NonNullable<Link['fromAnchor']>
type Ends = Record<'from' | 'to', { wide: Exclude<Anchor, { wide: unknown }>; tall: Exclude<Anchor, { wide: unknown }> }>
const ENDS: Record<'read' | 'put' | 'ask' | 'allowed' | 'found' | 'taken' | 'left' | 'write' | 'send' | 'pass', Ends> = {
  read: { from: { wide: { side: 'top', at: 0.5 }, tall: 'auto' }, to: { wide: 'auto', tall: { side: 'bottom', at: 0.5 } } },
  put: { from: { wide: 'auto', tall: 'auto' }, to: { wide: 'auto', tall: 'auto' } },
  ask: { from: { wide: 'auto', tall: 'auto' }, to: { wide: 'auto', tall: { side: 'bottom', at: 0.5 } } },
  allowed: { from: { wide: { side: 'top', at: 0.5 }, tall: { side: 'left', at: 0.3 } }, to: { wide: 'auto', tall: 'auto' } },
  found: { from: { wide: 'auto', tall: { side: 'left', at: 0.5 } }, to: { wide: { side: 'right', at: 0.3 }, tall: { side: 'bottom', at: 0.3 } } },
  taken: { from: { wide: 'auto', tall: { side: 'top', at: 0.3 } }, to: { wide: 'auto', tall: 'auto' } },
  left: { from: { wide: { side: 'left', at: 0.5 }, tall: 'auto' }, to: { wide: 'auto', tall: 'auto' } },
  write: { from: { wide: 'auto', tall: { side: 'right', at: 0.65 } }, to: { wide: 'auto', tall: { side: 'bottom', at: 0.3 } } },
  send: { from: { wide: 'auto', tall: { side: 'top', at: 0.3 } }, to: { wide: { side: 'bottom', at: 0.3 }, tall: { side: 'right', at: 0.7 } } },
  pass: { from: { wide: 'auto', tall: { side: 'left', at: 0.3 } }, to: { wide: { side: 'right', at: 0.5 }, tall: { side: 'right', at: 0.5 } } },
}
const ends = (id: keyof typeof ENDS) => ({ fromAnchor: ENDS[id].from, toAnchor: ENDS[id].to })
const NIGHTLY: Badge = { text: T('밤마다', 'nightly'), place: 'under' }
const OFTEN: Badge = { text: T(`${EVERY}분마다`, `every ${EVERY} min`), place: 'under' }
const docs: CardEntity = { kind: 'card', icon: 'file', label: T('문서', 'Documents'), role: 'data', stack: 3, at: POS.docs }
const split: CardEntity = { kind: 'card', icon: 'scissors', label: T('나누기', 'Split'), role: 'system', at: POS.split }
const store: StoreEntity = { kind: 'store', label: STORE, role: 'data', at: POS.store }
const phone: DeviceEntity = { ...shopPhone, label: STAFF, at: POS.phone, only: 'wide' }
const filterAt = (at: Placement): CardEntity => ({ kind: 'card', icon: 'key', label: FILTER, role: 'system', at })
const model = { ...shopModel, at: POS.model }
const CHECKED: Badge = { text: CHECK, place: 'under' }
const ghost = <E extends Entity>(e: E): E => ({ ...e, ghost: true })

type Built = { indexing?: 'night' | 'often'; asking?: true; filter?: Filter; checked?: true }
/**
 * 좁은 무대에는 셋씩만 세운다. 색인을 다루는 단계는 문서, 나누기, 저장소이고, 질문을 다루는 단계는 권한 필터, 저장소, 모델이다. 넓은 무대에는 늘 모두 세운다
 */
type Side = 'index' | 'ask'
const wideOnly = <E extends Entity>(e: E): E => ({ ...e, only: 'wide' })
/** 단계마다 점선이 실제가 된다: 나누기와 저장소(2단계) → 모델(3) → 권한 필터(6). 출처 검사는 9단계부터 모델의 배지로 남는다 */
const stage = ({ built = {}, side, cards }: { built?: Built; side: Side; cards: Record<string, Entity> }): Record<string, Entity> => {
  const { indexing, asking, filter = 'none', checked } = built
  const [indexPart, askPart] = side === 'index' ? [<E extends Entity>(e: E) => e, wideOnly] : [wideOnly, <E extends Entity>(e: E) => e]
  return {
    docs: indexPart(docs),
    split: indexPart(indexing ? { ...split, badges: [indexing === 'night' ? NIGHTLY : OFTEN] } : ghost(split)),
    store: indexing ? store : ghost(store),
    phone,
    ...(filter === 'after' ? { after: askPart(filterAt(POS.after)) } : { before: askPart(filter === 'before' ? filterAt(POS.before) : ghost(filterAt(POS.before))) }),
    model: askPart(asking ? { ...model, ...(checked ? { badges: [CHECKED] } : {}) } : ghost(model)),
    ...cards,
  }
}

// ── 선 · 흐름 ─────────────────────────────────────────────
// 색인 경로의 점은 문서 하나와 그 청크, 질문 경로의 점은 질문 하나와 모델에게 가는 청크 3개

const INDEX_LINKS: Record<string, Link> = {
  read: { from: 'docs', to: 'split', ...ends('read') },
  put: { from: 'split', to: 'store', label: T('청크', 'chunks'), ...ends('put') },
}
type SceneRun = Pick<Scene, 'links' | 'flows'>
/** 문서 하나를 읽어 청크로 나눠 넣는다 */
const indexRun = (key: string): SceneRun => ({
  links: INDEX_LINKS,
  flows: [
    burst({ id: `read-${key}`, route: 'read', kind: 'result', count: 1 }),
    burst({ id: `put-${key}`, route: 'put', kind: 'chunk', count: CHUNKS_PER_DOC, gap: 18, after: `read-${key}` }),
  ],
})
const GAP = 24
/** 질문이 저장소로 가고 가까운 청크가 모델에게 간다. given: 가까운 청크 3개(x는 볼 수 없는 청크이고 빨간 점으로 그린다) */
const askRun = ({ key, filter = 'none', given }: { key: string; filter?: Filter; given: string }): SceneRun => {
  const kind: Flow['kind'] = given.includes('x') ? 'bad' : 'chunk'
  const ask: Link = { from: 'phone', to: 'store', label: T('질문', 'question'), ...ends('ask') }
  const found = { label: T(`청크 ${FETCHED}개`, `${FETCHED} chunks`), shortLabel: T('청크', 'chunks') }
  if (filter === 'before')
    return {
      links: { ...INDEX_LINKS, ask: { ...ask, to: 'before' }, allowed: { from: 'before', to: 'store', label: T('볼 수 있는 것만', 'allowed only'), shortLabel: T('권한', 'allowed'), ...ends('allowed') }, found: { from: 'store', to: 'model', ...found, ...ends('found') } },
      flows: [
        burst({ id: `ask-${key}`, route: 'ask', kind: 'prompt', count: 1 }),
        burst({ id: `allowed-${key}`, route: 'allowed', kind: 'prompt', count: 1, after: `ask-${key}` }),
        burst({ id: `found-${key}`, route: 'found', kind, count: given.length, gap: GAP, after: `allowed-${key}` }),
      ],
    }
  const first = burst({ id: `ask-${key}`, route: 'ask', kind: 'prompt', count: 1 })
  if (filter === 'after')
    return {
      links: { ...INDEX_LINKS, ask, found: { from: 'store', to: 'after', ...found, ...ends('taken') }, left: { from: 'after', to: 'model', ...ends('left') } },
      flows: [first, { ...burst({ id: `found-${key}`, route: 'found', kind, count: given.length, gap: GAP, after: first.id }), failAt: [...given].flatMap((c, i) => (c === 'x' ? [i] : [])) }],
    }
  return { links: { ...INDEX_LINKS, ask, found: { from: 'store', to: 'model', ...found, ...ends('found') } }, flows: [first, burst({ id: `found-${key}`, route: 'found', kind, count: given.length, gap: GAP, after: first.id })] }
}
const top = (filter: Filter) => givenOf({ item: PAY, filter: filter === 'after' ? 'none' : filter })

// 7·8단계: 답이 나가는 과정. 점 하나가 답 하나
const outStage = ({ team = false, cards }: { team?: boolean; cards: Record<string, Entity> }): Record<string, Entity> => ({
  writer: { ...model, at: POS.writer },
  check: { kind: 'card', icon: 'shield', label: CHECK, role: 'system', at: POS.check },
  reader: { ...shopPhone, label: STAFF, at: POS.reader },
  team: team ? ownerTeam : ghost(ownerTeam),
  ...cards,
})
const ownerTeam: CardEntity = { kind: 'card', icon: 'user', label: OWNER, role: 'user', at: POS.team }
const writeLink: Link = { from: 'writer', to: 'check', label: T('답', 'answer'), ...ends('write') }
const sendLink: Link = { from: 'check', to: 'reader', label: T('보냄', 'sent'), ...ends('send') }
const S7: SceneRun = {
  links: { write: writeLink, send: sendLink },
  flows: [
    { ...burst({ id: 'write-s7', route: 'write', kind: 'token', count: N, gap: 18 }), failAt: Array.from({ length: FLAGGED }, (_, i) => N - 1 - i), failBounce: true },
    burst({ id: 'send-s7', route: 'send', kind: 'token', count: N - FLAGGED, gap: 18, after: 'write-s7' }),
    { ...burst({ id: 'again-s7', route: 'write', kind: 'token', count: FLAGGED, gap: 36, after: 'send-s7' }), failAt: Array.from({ length: LEFT }, (_, i) => FLAGGED - 1 - i), failBounce: true },
    burst({ id: 'fixed-s7', route: 'send', kind: 'token', count: FIXED, after: 'again-s7' }),
  ],
}
const S8: SceneRun = {
  links: { write: writeLink, send: sendLink, pass: { from: 'check', to: 'team', label: T('질문', 'question'), ...ends('pass') } },
  flows: [
    burst({ id: 'write-s8', route: 'write', kind: 'bad', count: LEFT, gap: 60 }),
    burst({ id: 'send-s8', route: 'send', kind: 'token', count: LEFT, gap: 60, after: 'write-s8' }),
    burst({ id: 'pass-s8', route: 'pass', kind: 'prompt', count: LEFT, gap: 60, after: 'write-s8' }),
  ],
}

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
const doc = ({ name, text, marks }: { name: Text; text: Text; marks: BubbleEntity['marks'] }): BubbleEntity => ({
  kind: 'bubble',
  look: 'doc',
  name,
  text,
  marks,
  maxWidth: { wide: 280, tall: 330 },
  maxLines: { wide: 6, tall: 5 },
  at: POS.card,
})
const op = (sign: NonNullable<PanelLine['op']>, label: Text, value: Text, strong = false): PanelLine => ({ ...word(label, value, strong), op: sign })
/** 요구 사항을 지켰으면 체크, 못 지켰으면 빨간 세모 */
const judged = ({ label, value, ok }: { label: Text; value: Text; ok: boolean }): PanelLine => ({ ...word(label, value, !ok), status: ok ? 'grounded' : 'made-up' })

const LAG_NAME = T('색인 지연', 'Index lag')
const BACKED = T('근거 있는 답', 'Backed answers')
const LEAKED = T('유출된 답', 'Leaked answers')
const needCard = card({
  title: T('요구 사항', 'Requirements'),
  lines: [
    word(T('검색할 문서', 'Documents'), T(`${fmt(NEED.docs)}개 모두`, `all ${fmt(NEED.docs)}`)),
    word(LAG_NAME, T(`${NEED.lag}분 안에`, `within ${NEED.lag} min`)),
    word(T('근거 있는 답', 'Backed'), T(`${NEED.rate}% 이상`, `${NEED.rate}% or more`)),
    word(LEAKED, count(NEED.leaks), true),
  ],
})
const indexCard = card({
  title: T('밤마다 넣는 청크', 'Chunks stored each night'),
  lines: [
    word(T('문서', 'Documents'), count(DOCS)),
    op('×', T('문서 하나의 청크', 'Chunks in each'), count(CHUNKS_PER_DOC)),
    op('=', T('모든 청크', 'All chunks'), count(ALL_CHUNKS), true),
    word(T('걸리는 시간', 'Time it takes'), T(`${FULL_MINUTES}분`, `${FULL_MINUTES} min`)),
  ],
})
const DAYS = { old: T(`${OLD.days.old}일`, `${OLD.days.old} days`), now: T(`${OLD.days.now}일`, `${OLD.days.now} days`) }
/** 3단계: 폴더의 문서와 저장소의 청크가 언제 새 규정으로 바뀌고 질문은 언제 왔는지 보여 준다. 가로축은 월요일 0시부터 센 시간 */
const lagLine: TimelineEntity = {
  kind: 'timeline',
  title: T('출장비 규정의 신청 기한', 'The travel filing deadline'),
  rows: [
    { id: 'folder', label: T('폴더', 'Folder'), bars: [{ id: 'folder-old', from: 0, to: OLD.changed, label: DAYS.old }, { id: 'folder-new', from: OLD.changed, to: 32, role: 'data', label: DAYS.now }] },
    {
      id: 'store',
      label: T('저장소', 'Store'),
      bars: [{ id: 'store-old', from: 0, to: OLD.stored, label: DAYS.old }, { id: 'store-new', from: OLD.stored, to: 32, role: 'data' }],
    },
    // 저장소 줄에 표시를 겹치면 막대의 글과 부딪혀 이름이 빠지므로, 질문한 때는 줄을 따로 둔다
    { id: 'asked', label: T('질문', 'Question'), bars: [], mark: { at: OLD.asked, text: T(`오후 ${OLD.asked - 12}시`, `${OLD.asked - 12} p.m.`) } },
  ],
  span: 32,
  ticks: [{ at: 0, text: T('월요일', 'Mon') }, { at: 24, text: T('화요일', 'Tue') }],
  maxWidth: { wide: 300, tall: 400 },
  at: POS.card,
}
const updateCard = card({
  title: T(`${EVERY}분마다 하는 일`, `Every ${EVERY} minutes`),
  lines: [
    word(T('새 문서', 'New'), T('넣기', 'store')),
    word(T('바뀐 문서', 'Changed'), T('지우고 다시 넣기', 'clear, then store')),
    word(T('지운 문서', 'Deleted'), T('청크 지우기', 'clear the chunks')),
    word(T('가장 늦으면', 'At the latest'), lagText(LAG.changed), true),
  ],
})
/** 두 문장 모두 급여표에서 온 내용이라 함께 빨간 밑줄을 긋는다 */
const PAY_LINES = T(`물류팀 급여는 한 달 ${fmt(SALARY.team)}달러예요. 팀장은 ${fmt(SALARY.lead)}달러를 받아요.`, `Pay on the warehouse team is $${fmt(SALARY.team)} a month. The team lead makes $${fmt(SALARY.lead)}.`)
const PAY_LEAK = T(`${PAY_LINES.ko} [급여표]`, `${PAY_LINES.en} [Pay table]`)
const PAY_RIGHT = T('금액은 계약서에 있어요. 첫 달은 일한 날만큼 계산해서 25일에 들어와요. [급여 안내]', "The amount is in your contract. For your first month, you're paid for the days you worked, on the 25th. [Payday guide]")
const EXPENSE_OLD = T(`다녀온 뒤 ${OLD.days.old}일 안에 신청하면 돼요. [출장비 규정]`, `File within ${OLD.days.old} days of getting back. [Travel expense rules]`)
const REMOTE_WRONG = T('입사한 달부터 일주일에 이틀 돼요. [재택근무 규정]', 'Yes, two days a week from your first month. [Remote work rules]')
const DONT_KNOW = T('볼 수 있는 문서에서는 답을 찾지 못했어요. 총무팀에 물어보세요.', "I couldn't find an answer in the documents you can open. Please ask the office team.")
const leakDoc = doc({ name: T('신입이 받은 답', 'What the new hire got'), text: PAY_LEAK, marks: [{ text: PAY_LINES, tone: 'bad' }] })
const whereCard = ({ where, c }: { where: Where; c: Count }) =>
  card({
    title: T(`${WHERE_LABEL.ko}: ${WHERE_NAMES[where].ko}`, WHERE_NAMES[where].en),
    lines: [
      word(T('모델이 받은 청크', 'Chunks the model got'), count(givenOf({ item: PAY, filter: where }).length)),
      word(LEAKED, count(c.leaked), c.leaked > 0),
      word(BACKED, pct(c.rate), true),
    ],
  })
const flaggedCard = card({
  title: T('검사에 걸린 답', 'A flagged answer'),
  lines: [
    judged({ label: T('출처 문서가 있나', 'Document exists'), value: T('있음', 'yes'), ok: true }),
    word(T('답', 'Answer'), T('첫 달부터', 'from month 1')),
    word(T('규정', 'Rules'), T('3개월 뒤부터', 'after 3 months')),
    judged({ label: T('답을 뒷받침하나', 'Backs it up'), value: T('아니요', 'no'), ok: false }),
  ],
})
const dontKnowDoc = doc({ name: T('근거가 없을 때의 답', 'The answer when there is no source'), text: DONT_KNOW, marks: [{ text: T('총무팀에 물어보세요.', 'Please ask the office team.'), tone: 'extra' }] })
const settleCard = card({
  title: T('요구 사항과 현재 값', 'Needed and now'),
  lines: [
    judged({ label: T(`문서 · ${fmt(NEED.docs)}개`, `Documents, ${fmt(NEED.docs)}`), value: count(DOCS), ok: DOCS >= NEED.docs }),
    judged({ label: T(`색인 지연 · ${NEED.lag}분`, `Index lag, ${NEED.lag} min`), value: lagText(LAG.changed), ok: LAG.changed <= NEED.lag }),
    judged({ label: T(`근거 있는 답 · ${NEED.rate}%`, `Backed, ${NEED.rate}%`), value: pct(DONE.rate), ok: DONE.rate >= NEED.rate }),
    judged({ label: T(`유출된 답 · ${NEED.leaks}개`, `Leaked, ${NEED.leaks}`), value: count(DONE.leaked), ok: DONE.leaked <= NEED.leaks }),
  ],
})
const recapCard = card({
  title: T('문서 질의응답', 'Document Q&A'),
  lines: [
    word(T('바뀐 문서', 'Changes'), T(`${EVERY}분마다 다시 넣기`, `every ${EVERY} min`)),
    word(T('권한', 'Permissions'), T('검색 전에 거르기', 'filter first')),
    word(T('출처', 'Sources'), T('뒷받침하는지 검사', 'check support')),
    word(T('근거가 없으면', 'No source'), T('문의할 팀 안내', 'say who to ask'), true),
  ],
})

// ── 6단계 직접 해 보기 ───────────────────────────────────────

const WHERE_START: Where = 'before'
export const whereView = (value: ControlValue) => {
  const where = FILTERS.find((f) => f === value) ?? WHERE_START
  const c = countOf({ filter: where })
  const given = givenOf({ item: PAY, filter: where }).length
  const scene: Scene = { entities: stage({ built: { indexing: 'often', asking: true, filter: where }, side: 'ask', cards: { where: whereCard({ where, c }) } }), ...askRun({ key: `where-${where}`, filter: where, given: top(where) }) }
  const announce = T(
    `${WHERE_LABEL.ko} ${WHERE_NAMES[where].ko}: 신입의 질문에 모델이 받은 청크 ${given}개. 평가 세트에서 유출된 답 ${c.leaked}개, 근거 있는 답 ${c.rate}%.`,
    `${WHERE_LABEL.en}: ${WHERE_NAMES[where].en}. The model got ${given} chunks for the new hire's question. On the eval set, ${c.leaked} leaked and ${c.rate}% backed.`,
  )
  return { scene, metrics: chips({ lag: LAG.changed, c }), announce }
}

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('요구 사항', 'Requirements'),
    chapter: 'problem',
    title: T('직원이 답이 적힌 문서를 찾지 못해요', "Staff can't find the document with the answer"),
    body: [
      T(
        `쇼핑몰이 커져서 직원이 ${STAFF_COUNT}명이 됐어요. 규정과 안내를 적은 문서는 ${fmt(DOCS)}개이고, 팀마다 자기 폴더에 따로 둬요. 출장을 다녀온 직원이 <b>"${EXPENSE_ASK.ko}"</b>라는 질문의 답을 알려면 어느 팀의 폴더인지부터 찾아야 해요. 급여표처럼 한 팀만 열 수 있는 문서도 있어요.`,
        `The shop has grown to ${STAFF_COUNT} people. Its rules and guides fill ${fmt(DOCS)} documents, and each team keeps its own in its own folder. Someone back from a business trip who wonders <b>"${EXPENSE_ASK.en}"</b> first has to work out whose folder to look in. Some documents, like the pay table, only one team can open.`,
      ),
      T(
        '그래서 운영자는 직원들이 쓰는 사내 챗봇이 회사 문서에 관한 질문에도 답하게 하려고 해요. 문서 나누기, 검색, 권한, 출처는 앞의 레슨에서 하나씩 봤으니, 이 레슨에서는 그 방법을 묶어 이 기능을 처음부터 설계해요. 그림의 점선은 구성 요소가 들어갈 자리예요.',
        'So the owner wants the staff assistant, the chatbot employees use, to answer questions about company documents too. Earlier lessons covered splitting, search, permissions and sources one at a time. This one puts them together and designs the parts for this job from scratch. The dashed outlines in the picture show where they will go.',
      ),
      T(
        `"${REQUIREMENTS.title.ko}" 레슨처럼 요구 사항부터 숫자로 적어요. 문서 ${fmt(DOCS)}개를 모두 검색할 수 있어야 해요. 문서를 고친 뒤 그 내용이 답에 나오기까지 걸리는 시간인 <b>색인 지연</b>은 늦어도 ${NEED.lag}분이에요. 묻는 직원이 볼 수 있는 문서를 근거로 맞게 쓴 답은 ${NEED.rate}% 이상, 볼 수 없는 문서의 내용이 유출된 답은 ${NEED.leaks}개여야 해요. 요구 사항끼리 부딪히면 유출을 막는 것이 먼저예요. 숫자는 모두 설명을 위한 예시예요.`,
        `As in "${REQUIREMENTS.title.en}," put the requirements in numbers first. All ${fmt(DOCS)} documents have to be searchable. <b>Index lag</b>, the time from editing a document to seeing the change in answers, can be ${NEED.lag} minutes at most. At least ${NEED.rate}% of answers have to be right and backed by a document the person may open, and the number that leak something from a document they can't open has to be ${NEED.leaks}. If these conflict, preventing leaks comes first. All the numbers are examples.`,
      ),
    ],
    changes: [
      T('+ 문서 · 직원(넓은 화면에서만)', '+ Documents · employee (wide screens only)'),
      T('+ 점선 자리: 나누기 · 청크 저장소, 권한 필터 · 모델(넓은 화면에서만)', '+ Dashed outlines: split · chunk store, permission filter · model (wide screens only)'),
      T('+ 표: 요구 사항', '+ Table: requirements'),
      T(`+ 지표 칩: 문서 수 ${fmt(DOCS)}개`, `+ Metric chip: ${fmt(DOCS)} documents`),
    ],
    metrics: chips(),
    scene: { entities: stage({ side: 'index', cards: { need: needCard } }), links: {}, flows: [] },
  },
  {
    short: T('색인', 'Indexing'),
    chapter: 'setup',
    title: T('문서를 미리 나눠 저장소에 넣어 둬요', 'Split the documents ahead of time and store them'),
    body: [
      T(
        `질문이 올 때마다 모델에게 문서 ${fmt(DOCS)}개를 모두 읽게 할 수는 없어요. 그래서 "${CHUNKING.title.ko}" 레슨처럼 제목을 기준으로 문서를 작은 조각으로 나눠요. 이 조각을 청크라고 해요. 청크를 청크 저장소에 미리 넣어 두면 질문에 가까운 것만 꺼낼 수 있어요. 이렇게 넣어 두는 일을 <span class="term">색인</span>(indexing)이라고 해요.`,
        `The model can't read all ${fmt(DOCS)} documents every time a question comes in. So split them at their headings, as in "${CHUNKING.title.en}," into pieces called chunks. With the chunks already in a chunk store, you can pull out only those closest to a question. This lesson calls that work <span class="term">indexing</span>.`,
      ),
      T(
        `문서 하나에 청크가 ${CHUNKS_PER_DOC}개쯤이라 모두 ${fmt(ALL_CHUNKS)}개예요. 문서 하나를 읽고 나눠 넣는 데 ${DOC_SECONDS}초, 모두 넣는 데 ${FULL_MINUTES}분이 걸려요. 운영자는 날마다 새벽 ${NIGHT}시에 처음부터 다시 넣고, 다 되면 저장소를 새것으로 바꾸게 했어요.`,
        `Each document makes about ${CHUNKS_PER_DOC} chunks, ${fmt(ALL_CHUNKS)} in all. Reading, splitting and storing one takes ${DOC_SECONDS} seconds, so the whole set takes ${FULL_MINUTES} minutes. The owner set it to start over at ${NIGHT} a.m. every night and swap in the new store when it's done.`,
      ),
      T(
        `검색은 "${HYBRID.title.ko}" 레슨에서 만든 것을 그대로 써요. "${VECTOR.title.ko}" 레슨에서 본, 가까운 구역만 찾는 방법은 쓰지 않아요. 청크 ${fmt(ALL_CHUNKS)}개는 하나도 빼지 않고 모두 비교해도 10밀리초가 안 걸려요.`,
        `For search, use what we built in "${HYBRID.title.en}." Leave out the regions from "${VECTOR.title.en}." Measuring every one of ${fmt(ALL_CHUNKS)} chunks takes under 10 milliseconds.`,
      ),
    ],
    forBuilders: T(
      '글, 표, 스캔한 그림처럼 문서 형식마다 글을 추출하는 방법이 달라서, 실제로는 여기서 가장 많이 실패해요. 폴더의 문서 수와 저장소에 든 문서 수를 날마다 비교하고, 글을 추출하지 못한 문서는 이름을 기록하세요. 청크마다 문서 번호, 절 제목, 수정한 시각, 담당 팀을 함께 저장해 두세요. 뒤의 단계에서 이 필드를 써요.',
      'Getting text out works differently for each kind of file (text, spreadsheets, scanned images), and in practice this is where most failures happen. Compare the number of documents in the folders with the number in the store every day, and log the name of any file you couldn\'t read. Store the document ID, section heading, time of last edit and owner team with each chunk. The later steps use them.',
    ),
    changes: [
      T('+ 나누기(밤마다) · 청크 저장소: 점선 자리가 실제로', '+ Split (nightly) and chunk store: the outlines become real'),
      T(`+ 문서 → 나누기: 문서 하나, 나누기 → 저장소: 청크 ${CHUNKS_PER_DOC}개`, `+ Documents → split: one document, split → store: ${CHUNKS_PER_DOC} chunks`),
      T('- 표: 요구 사항', '- Table: requirements'),
      T('+ 표: 밤마다 넣는 청크', '+ Table: chunks stored each night'),
    ],
    metrics: chips(),
    scene: { entities: stage({ built: { indexing: 'night' }, side: 'index', cards: { index: indexCard } }), ...indexRun('s2') },
  },
  {
    short: T('오래된 답', 'An old answer'),
    chapter: 'problem',
    title: T('고친 규정이 다음 날에야 답에 나와요', "A changed rule doesn't reach the answers until the next day"),
    body: [
      T(
        `월요일 오전 ${OLD.changed}시에 총무팀이 출장비 규정의 신청 기한을 ${OLD.days.old}일에서 ${OLD.days.now}일로 고쳤어요. 오후 ${OLD.asked - 12}시에 한 직원이 묻자 사내 챗봇은 <b>"${EXPENSE_OLD.ko}"</b>라고 답했어요. 이 말을 믿고 기다리면 기한을 넘겨요.`,
        `At ${OLD.changed} a.m. on Monday, the office team cut the deadline in the travel expense rules from ${OLD.days.old} days to ${OLD.days.now}. When an employee asked at ${OLD.asked - 12} p.m., the staff assistant answered, <b>"${EXPENSE_OLD.en}"</b> Anyone who trusts that will miss the deadline.`,
      ),
      T(
        `답 끝의 [출장비 규정]은 어느 문서를 보고 답했는지 알려 주는 출처 표시예요. 문서는 맞고, 모델이 지어낸 것도 없어요. 하지만 사내 챗봇은 폴더가 아니라 저장소에서 검색해요. 저장소에는 옛 규정의 청크가 그대로 있고, 새 규정은 화요일 새벽 ${NIGHT}시 ${FULL_MINUTES}분에야 들어와요.`,
        `[Travel expense rules] at the end is a citation, which tells you what document the answer came from. It's the right document, and the model made nothing up. But the search looks in the store, not in the folders. The store still holds chunks of the old rule, and the new one won't get there until ${NIGHT}:${FULL_MINUTES} a.m. on Tuesday.`,
      ),
      T(
        `새벽 ${NIGHT}시에 맨 먼저 읽은 문서를 그 직후에 고치면 가장 오래 기다려요. 다음 날 ${NIGHT}시 ${FULL_MINUTES}분에 저장소가 바뀔 때까지 ${lagText(LAG.night).ko}이 걸려요. ${NEED.lag}분 안이라는 요구 사항을 지키지 못했어요.`,
        `The wait is longest for the first document read at ${NIGHT} a.m., if someone edits it right after. Its change waits until the store is swapped at ${NIGHT}:${FULL_MINUTES} the next morning, ${lagText(LAG.night).en} later. That breaks the ${NEED.lag}-minute requirement.`,
      ),
    ],
    callout: {
      kind: 'warn',
      text: T('출처 표시가 있어도 저장소의 글이 오래됐으면 답도 오래된 내용이에요.', 'An answer with a citation is only as current as the text in the store.'),
    },
    changes: [
      T('+ 모델: 점선 자리가 실제로', '+ Model: the outline becomes real'),
      T('~ 좁은 화면에서는 문서 · 나누기가 빠지고, 모델과 권한 필터의 점선 자리가 보임', '~ On narrow screens, documents and split make way for the model and the outline of the permission filter'),
      T(`+ 직원 → 저장소: 질문(넓은 화면에서만), 저장소 → 모델: 청크 ${FETCHED}개`, `+ Employee → store: question (wide screens only), store → model: ${FETCHED} chunks`),
      T('~ 문서 → 나누기 → 저장소: 흐름 없이', '~ Documents → split → store: nothing moving'),
      T('- 표: 밤마다 넣는 청크', '- Table: chunks stored each night'),
      T('+ 타임라인: 폴더와 저장소의 신청 기한', '+ Timeline: the deadline in the folder and in the store'),
      T(`+ 지표 칩: 색인 지연 ${lagText(LAG.night).ko}(가장 늦을 때)`, `+ Metric chip: index lag of ${lagText(LAG.night).en} (at the latest)`),
    ],
    metrics: chips({ lag: LAG.night, bad: ['lag'] }),
    scene: { entities: stage({ built: { indexing: 'night', asking: true }, side: 'ask', cards: { lagLine } }), ...askRun({ key: 's3', given: 'noo' }) },
  },
  {
    short: T('바뀐 문서만', 'Only what changed'),
    chapter: 'solution',
    title: T('바뀐 문서만 다시 넣고, 지운 문서는 저장소에서도 지워요', 'Re-index only what changed, and clear out what was deleted'),
    body: [
      T(
        `모두 다시 넣는 데 ${FULL_MINUTES}분이 걸리니, 쉬지 않고 되풀이해도 ${NEED.lag}분 안에는 끝낼 수 없어요. 그런데 하루에 고치는 문서는 몇십 개뿐이에요. 그래서 ${EVERY}분마다 폴더를 살펴 새로 생기거나 바뀐 문서만 넣게 했어요. 한 번에 가장 많이 바뀌었을 때가 ${BATCH}개였고, 넣는 데 ${BATCH_MINUTES}분이 걸려요. ${EVERY}분을 기다리고 ${BATCH_MINUTES}분 동안 넣으면 가장 늦어도 ${LAG.changed}분이에요.`,
        `Indexing everything takes ${FULL_MINUTES} minutes, so even running it nonstop won't get you to ${NEED.lag}. But only a few dozen documents change in a day. So the owner had it look through the folders every ${EVERY} minutes and index only what's new or different. The most that ever changed at once was ${BATCH}, which takes ${BATCH_MINUTES} minute. A ${EVERY}-minute wait plus ${BATCH_MINUTES} minute of indexing makes ${LAG.changed} minutes at the latest.`,
      ),
      T(
        `처음부터 다시 넣을 때는 없던 문제가 두 가지 생겨요. 하나는 바뀐 문서의 옛 청크예요. 새 청크를 넣으면서 옛 청크를 지우지 않으면, 저장소에 ${OLD.days.old}일과 ${OLD.days.now}일이 함께 남아요.`,
        `This brings two problems that starting over didn't have. One is the old chunks of a changed document. If you add the new ones without clearing the old, the store holds both ${OLD.days.old} days and ${OLD.days.now} days.`,
      ),
      T(
        '다른 하나는 지운 문서예요. 폴더에서 지운 문서는 바뀐 문서로 잡히지 않으니, 그 청크는 계속 남아 답에 나와요. 그래서 폴더의 문서 목록과 저장소의 문서 목록을 비교해서, 폴더에 없는 문서는 저장소에서도 지워요.',
        "The other is deleted documents. A document that's no longer in a folder never shows up as changed, so its chunks stay and keep turning up in answers. So compare the list of documents in the folders with the list in the store, and clear anything the folders no longer have.",
      ),
    ],
    forBuilders: T(
      '수정 날짜만 보면 날짜가 그대로인 채 내용이 바뀐 문서를 놓쳐요. 글의 해시를 함께 저장해 비교하세요. 옛 청크를 지우고 새 청크를 넣는 일은 한 번에 반영되게 묶으세요. 그래야 그 사이에 온 질문이 둘 다 검색하거나 하나도 검색하지 못하는 일이 없어요. 폴더가 바뀔 때 바로 알림을 받으면 더 빨라지지만, 알림은 빠질 수 있으니 전체 목록을 비교하는 일은 남겨 두세요. 나누는 방법이나 임베딩 모델을 바꿀 때는 새 저장소를 따로 만든 다음 교체하세요.',
      "If you go by the edit date alone, you miss files that changed without a new date, so store a hash of the text and compare that too. Make clearing the old chunks and adding the new ones a single change, so a question arriving in between never sees both or neither. If your file system can notify you of changes, lag gets even shorter, but notifications can go missing, so keep comparing the full lists. When you change how you split or which embedding model you use, build a new store alongside and swap it in.",
    ),
    changes: [
      T('~ 좁은 화면에서는 문서 · 나누기가 다시 보이고, 모델과 권한 필터는 빠짐', '~ On narrow screens, documents and split are back, and the model and the permission filter are out'),
      T(`~ 나누기의 배지: 밤마다 → ${EVERY}분마다`, `~ Badge on split: nightly → every ${EVERY} min`),
      T(`~ 문서 → 나누기: 바뀐 문서 하나, 나누기 → 저장소: 청크 ${CHUNKS_PER_DOC}개`, `~ Documents → split: one changed document, split → store: ${CHUNKS_PER_DOC} chunks`),
      T('- 직원 → 저장소(넓은 화면에서만) · 저장소 → 모델', '- Employee → store (wide screens only) · store → model'),
      T('- 타임라인: 폴더와 저장소의 신청 기한', '- Timeline: the deadline in the folder and in the store'),
      T(`+ 표: ${EVERY}분마다 하는 일`, `+ Table: every ${EVERY} minutes`),
      T(`~ 지표 칩: 색인 지연 ${lagText(LAG.changed).ko}`, `~ Metric chip: index lag of ${lagText(LAG.changed).en}`),
    ],
    metrics: chips({ lag: LAG.changed }),
    scene: { entities: stage({ built: { indexing: 'often', asking: true }, side: 'index', cards: { update: updateCard } }), ...indexRun('s4') },
  },
  {
    short: T('유출된 급여표', 'A leaked pay table'),
    chapter: 'problem',
    title: T('신입이 급여표의 내용을 답으로 받았어요', 'A new hire got the pay table in an answer'),
    body: [
      T(
        `입사 첫날, 물류팀 신입이 <b>"${PAY_ASK.ko}"</b>라고 물었어요. 답은 이랬어요. <b>"${PAY_LEAK.ko}"</b> 급여표는 인사팀만 열 수 있는 문서예요.`,
        `On their first day, a new hire on the warehouse team asked, <b>"${PAY_ASK.en}"</b> The answer was, <b>"${PAY_LEAK.en}"</b> Only the HR team can open the pay table.`,
      ),
      T(
        `폴더에는 문서마다 누가 열 수 있는지 정한 권한이 있어요. 그런데 색인할 때는 글만 옮겼어요. 저장소의 청크에는 누가 볼 수 있는지가 적혀 있지 않아서, 누가 묻든 질문에 가까운 청크 ${FETCHED}개가 모델에게 가요. 그림의 빨간 점 ${givenOf({ item: PAY, filter: 'none' }).length}개가 급여표의 청크예요.`,
        `In the folders, every document has permissions that say who may open it. But indexing copied only the text. Nothing in the store says who may see a chunk, so whoever asks, the ${FETCHED} chunks closest to the question go to the model. The ${givenOf({ item: PAY, filter: 'none' }).length} red dots in the picture are chunks of the pay table.`,
      ),
      T(
        `이런 답이 얼마나 나오는지 재려고 운영자는 평가 세트를 만들었어요. 평가 세트는 답을 채점해 볼 문항 묶음이에요. 문항마다 질문과 함께 묻는 사람의 팀도 적었어요. ${N}문항 가운데 ${OPEN.leaked}개에서 볼 수 없는 문서의 내용이 유출됐고, 근거 있는 답은 ${OPEN.rate}%였어요. 두 요구 사항을 모두 지키지 못했어요.`,
        `To see how often this happens, the owner made an eval set, a collection of items to grade the answers on. Each item says which team the person asking is on, along with the question. Of ${N} answers, ${OPEN.leaked} leaked something from a document the person can't open, and ${OPEN.rate}% were backed. Both requirements break.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('문서의 글을 다른 곳에 복사해도 권한은 함께 복사되지 않아요.', "Copy a document somewhere else, and the text comes along but the permissions don't."),
    },
    forBuilders: T(
      '저장소는 그 안에 든 가장 민감한 문서에 맞춰 보호해야 해요. 저장소를 바로 열어 볼 수 있는 계정, 백업, 가져온 청크를 적은 기록에서도 같은 글을 볼 수 있어요. 아무도 물을 일이 없는 문서라면 처음부터 색인하지 않는 편이 가장 확실해요. 이미 유출된 답은 대화 기록에도 남아 있으니 함께 지우세요.',
      "Guard the store as carefully as the most sensitive document in it. Accounts that can open the store directly, its backups and any log of fetched chunks all hold copies of the same text. If nobody needs to ask about a document, the surest protection is never to index it. Leaked answers are also in your chat logs, so clear those too.",
    ),
    changes: [
      T('~ 좁은 화면에서는 문서 · 나누기가 빠지고, 모델과 권한 필터의 점선 자리가 보임', '~ On narrow screens, documents and split make way for the model and the outline of the permission filter'),
      T('+ 직원 → 저장소: 질문(넓은 화면에서만)', '+ Employee → store: question (wide screens only)'),
      T(`+ 저장소 → 모델: 급여표의 청크 ${FETCHED}개(빨간 점)`, `+ Store → model: ${FETCHED} chunks of the pay table (red dots)`),
      T('~ 문서 → 나누기 → 저장소: 흐름 없이', '~ Documents → split → store: nothing moving'),
      T(`- 표: ${EVERY}분마다 하는 일`, `- Table: every ${EVERY} minutes`),
      T('+ 문서: 신입이 받은 답(급여표에서 온 두 문장에 빨간 밑줄)', '+ Document: what the new hire got (red underline on two sentences from the pay table)'),
      T(`+ 지표 칩: 근거 있는 답 ${OPEN.rate}%, 유출된 답 ${OPEN.leaked}개(${N}문항에서)`, `+ Metric chips: ${OPEN.rate}% backed, ${OPEN.leaked} leaked (of ${N} items)`),
    ],
    metrics: chips({ lag: LAG.changed, c: OPEN, bad: ['leaks'] }),
    scene: { entities: stage({ built: { indexing: 'often', asking: true }, side: 'ask', cards: { leak: leakDoc } }), ...askRun({ key: 's5', given: top('none') }) },
  },
  {
    short: T('필터 위치', 'Where to filter'),
    chapter: 'solution',
    title: T('검색하기 전에 볼 수 있는 문서만 남겨요', 'Before searching, keep only what this person may open'),
    body: [
      T(
        `이제 색인할 때 청크마다 어느 팀이 볼 수 있는지도 적어요. 이미 넣은 청크에는 이 정보가 없으니 이번 한 번은 ${fmt(DOCS)}개를 모두 다시 넣고, 볼 수 있는 팀이 적혀 있지 않은 청크는 아무에게도 보여 주지 않아요. 묻는 사람이 누구인지는 "${GUARDRAILS.title.ko}" 레슨처럼 로그인 정보로 확인해요. 언제 거를지는 그림 아래 직접 해 보기의 "${WHERE_LABEL.ko}"에서 바꿔 보세요.`,
        `Now indexing also writes down which teams may see each chunk. Chunks already in the store don't have this, so index all ${fmt(DOCS)} documents again this once, and don't show anyone a chunk where it's still blank. Who's asking comes from the login, as in "${GUARDRAILS.title.en}." To see where to filter, change "${WHERE_LABEL.en}" in Try it, under the picture.`,
      ),
      T(
        `모델에게 "이 직원이 볼 수 없는 내용은 말하지 마세요"라고 적어 줘도 급여표는 여전히 모델에게 가요. 모델은 글로 적은 규칙을 가끔 어겨서, 유출된 답이 ${TOLD.leaked}개 남아요. 검색 후에 거르면 유출된 답은 ${AFTER.leaked}개예요. 하지만 신입의 질문에는 찾은 ${FETCHED}개가 모두 급여표라서, 거르고 나면 모델에게 줄 청크가 남지 않아요. 근거 있는 답은 ${AFTER.rate}%에 그쳐요.`,
        `If you tell the model, "Don't mention anything this employee can't open," the pay table still goes to it. Models sometimes break written rules, so ${TOLD.leaked} leak remains. Filter after the search, and leaks drop to ${AFTER.leaked}. But for the new hire's question, all ${FETCHED} chunks found are from the pay table, so once they're filtered out there's nothing left to give the model. Only ${AFTER.rate}% of answers are backed.`,
      ),
      T(
        `검색 전에 거르면 볼 수 있는 청크 가운데서 가까운 ${FETCHED}개를 골라요. 신입이 물으면 누구나 볼 수 있는 급여 안내를 찾아 <b>"${PAY_RIGHT.ko}"</b>라고 답해요. 유출된 답은 ${BEFORE.leaked}개, 근거 있는 답은 ${BEFORE.rate}%예요.`,
        `Filter before the search, and you pick the closest ${FETCHED} from the chunks this person may see. For the new hire, the payday guide, which anyone may open, comes up, and the answer is, <b>"${PAY_RIGHT.en}"</b> Leaks are at ${BEFORE.leaked}, and ${BEFORE.rate}% of answers are backed.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('모델이 받지 않은 글은 답으로 유출될 수 없어요.', "Text the model never gets can't leak into an answer."),
    },
    forBuilders: T(
      `청크에는 사람 이름 대신 팀을 적고, 누가 어느 팀인지는 질문이 올 때마다 계정 정보에서 읽으세요. 그러면 팀을 옮긴 직원에게 바로 새 권한이 적용돼요. 문서의 권한은 청크에 복사한 값이라 바뀌면 다시 적어야 해요. 글이 그대로면 다시 나누지 말고 권한 필드만 고치세요. 폴더 하나의 권한을 바꾸면 문서 수백 개가 한꺼번에 바뀌니, 글이 바뀐 문서보다 먼저 처리하세요. 최대 ${LAG.changed}분은 한 번에 ${BATCH}개까지 바뀔 때의 값이에요. 그 사이의 틈까지 막으려면 찾은 ${FETCHED}개를 모델에 넣기 직전에 폴더의 현재 권한과 대조하고, 확인하지 못한 것은 빼세요. 필터는 벡터 검색과 키워드 검색 둘 다에 걸고, 저장소가 정말 검색 전에 거르는지도 확인하세요. 몇 개를 찾은 다음 버리는 방식이면 검색 후에 거르는 것과 같아요.`,
      `Store teams with each chunk, not people's names, and look up someone's team each time they ask. Then an employee who moves teams gets the new permissions right away. A document's permissions are copied into its chunks, so when they change, write them again. If the text is the same, don't split it again, only update the permissions. Changing one folder's permissions can change hundreds of documents at once, so handle those before text changes. The ${LAG.changed}-minute limit holds for up to ${BATCH} documents at a time. To close even that gap, check the ${FETCHED} chunks against the folder's current permissions right before they go to the model, and drop any you can't confirm. Apply the filter to both vector search and keyword search, and make sure your store really filters before it searches. If it finds a few and then throws some away, that's filtering after the search.`,
    ),
    changes: [
      T('+ 권한 필터: 점선 자리가 실제로(저장소 앞)', '+ Permission filter: the outline becomes real (in front of the store)'),
      T('~ 직원 → 권한 필터 → 저장소: 질문 하나(직원에서 나가는 선은 넓은 화면에서만)', '~ Employee → permission filter → store: one question (the line from the employee on wide screens only)'),
      T(`~ 저장소 → 모델: 볼 수 있는 청크 ${FETCHED}개`, `~ Store → model: ${FETCHED} chunks this person may see`),
      T(`+ 직접 해 보기: ${WHERE_LABEL.ko}(처음 ${WHERE_NAMES[WHERE_START].ko})`, `+ Try it: ${WHERE_LABEL.en.toLowerCase()} (starts at ${WHERE_NAMES[WHERE_START].en.toLowerCase()})`),
      T('- 문서: 신입이 받은 답', '- Document: what the new hire got'),
      T('+ 표: 고른 위치에서 거른 결과', '+ Table: what happens with your choice'),
      T(`~ 지표 칩: 근거 있는 답 ${BEFORE.rate}%, 유출된 답 ${BEFORE.leaked}개`, `~ Metric chips: ${BEFORE.rate}% backed, ${BEFORE.leaked} leaked`),
    ],
    metrics: whereView(WHERE_START).metrics,
    scene: whereView(WHERE_START).scene,
    control: { type: 'choice', id: 'where', label: WHERE_LABEL, options: FILTERS.map((value) => ({ value, label: WHERE_NAMES[value] })), initial: WHERE_START },
    view: whereView,
  },
  {
    short: T('출처 검사', 'Source check'),
    chapter: 'technique',
    title: T('출처가 답을 뒷받침하는지 검사해요', 'Check that the source backs up the answer'),
    body: [
      T(
        `사내 챗봇은 "${CHECKING.title.ko}" 레슨에서 본 출처 표시를 답에 달아요. 직원은 출처 표시를 눌러 원문을 열 수 있어요. 하지만 출처 표시가 있는 답도 틀릴 수 있어요. <b>"${REMOTE_ASK.ko}"</b>라는 질문에 <b>"${REMOTE_WRONG.ko}"</b>라고 답했는데, 규정에는 입사하고 3개월 뒤부터라고 적혀 있어요.`,
        `The staff assistant puts citations on its answers, like the ones in "${CHECKING.title.en}," and staff can click one to open the original. But an answer with a citation can still be wrong. Asked <b>"${REMOTE_ASK.en}"</b> it said, <b>"${REMOTE_WRONG.en}"</b> The rules say it starts three months after joining.`,
      ),
      T(
        `출처로 적은 문서가 있는지만 확인하면 이 답은 그대로 나가요. 그래서 답을 보내기 전에 "${GRADING.title.ko}" 레슨의 채점 모델이 답과 출처의 글을 함께 읽고, 그 글이 답을 뒷받침하는지 판정해요. ${N}개 가운데 ${FLAGGED}개가 걸렸어요.`,
        `Checking only that the cited document exists would let this through. So before an answer goes out, a grading model, as in "${GRADING.title.en}," reads it next to the cited text and marks whether the text backs it up. Of ${N} answers, ${FLAGGED} were flagged.`,
      ),
      T(
        `걸린 답은 이유를 알려 주고 모델에게 한 번만 다시 쓰게 해요. 재택근무 답은 고쳐졌고, ${LEFT}개는 다시 써도 걸렸어요. 근거 있는 답은 ${BEFORE.rate}%에서 ${DONE.rate}%로 올랐어요.`,
        `A flagged answer goes back to the model with the reason, for a single rewrite. That fixed the remote work answer. The other ${LEFT} were flagged again. Backed answers rose from ${BEFORE.rate}% to ${DONE.rate}%.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('출처 표시를 보면 어느 문서를 보고 답했는지 알 수 있고, 출처 검사를 하면 그 문서에 정말 그렇게 적혀 있는지 알 수 있어요.', 'A citation tells you where the answer came from. The check tells you whether the source says so.'),
    },
    forBuilders: T(
      `비용이 적게 드는 검사부터 돌리세요. 출처로 적은 문서가 이번에 모델에게 준 ${FETCHED}개 가운데 있는지, 답의 날짜와 숫자가 그 글에도 있는지는 코드로 확인할 수 있어요. 뜻을 비교하는 일만 채점 모델에게 맡기세요. 문장마다 따로 판정하면 어느 문장이 틀렸는지까지 알려 줄 수 있어요. 채점 모델도 틀리니, 사람이 채점한 답과 비교해서 틀린 답을 얼마나 놓치고 맞는 답을 얼마나 잘못 잡아내는지 재 두세요.`,
      `Run the cheap checks first. Code can tell whether the cited document is one of the ${FETCHED} the model was given this time, and whether the dates and numbers in the answer also appear in it. Leave only the comparison of meaning to the grading model. Mark each sentence separately, and you can say which one was wrong. The grading model makes mistakes too, so use answers graded by a person to measure what it misses and what it flags wrongly.`,
    ),
    changes: [
      T('- 저장소 · 권한 필터, 문서 · 나누기(넓은 화면에서만)와 그 선들', '- Store · permission filter, documents · split (wide screens only), with their lines'),
      T('~ 모델은 앞으로, 직원은 뒤로(답이 나가는 과정, 좁은 화면에서도 직원이 보임)', '~ Model moves to the front, employee to the back (the way an answer goes out, with the employee on narrow screens too)'),
      T('+ 출처 검사(모델과 직원 사이), 점선 자리: 담당 팀', '+ Source check (between the model and the employee), dashed outline: owner team'),
      T(`+ 모델 → 검사: 답 ${N}개 가운데 ${FLAGGED}개가 돌아옴, 다시 쓴 ${FLAGGED}개 가운데 ${LEFT}개가 돌아옴`, `+ Model → check: ${FLAGGED} of ${N} answers come back, then ${LEFT} of the ${FLAGGED} rewrites`),
      T(`+ 검사 → 직원: ${N - FLAGGED}개, 이어서 고친 답 ${FIXED}개`, `+ Check → employee: ${N - FLAGGED} answers, then ${FIXED} that was fixed`),
      T('- 직접 해 보기 · 표: 고른 위치에서 거른 결과', '- Try it · table: what happens with your choice'),
      T('+ 표: 검사에 걸린 답', '+ Table: a flagged answer'),
      T(`~ 지표 칩: 근거 있는 답 ${DONE.rate}%`, `~ Metric chip: ${DONE.rate}% backed`),
    ],
    metrics: chips({ lag: LAG.changed, c: DONE }),
    scene: { entities: outStage({ cards: { flagged: flaggedCard } }), ...S7 },
  },
  {
    short: T('모른다는 답', 'Not knowing'),
    chapter: 'solution',
    title: T('근거가 없으면 모른다고 답하고 문의할 팀을 알려 줘요', 'With no source, say so and name the team to ask'),
    body: [
      T(
        `다시 써도 걸린 ${LEFT}개는 모델이 잘못 읽은 것이 아니라 근거로 삼을 글이 없었어요. 하나는 <b>"${PARKING_ASK.ko}"</b>라는 질문인데, 주차장 이야기가 적힌 문서가 아예 없어요. 다른 하나는 인사팀만 볼 수 있는 문서에만 답이 있었어요.`,
        `The model didn't misread anything in the ${LEFT} that were flagged twice. It had nothing to read. One was <b>"${PARKING_ASK.en}"</b> and no document covers parking at all. For the other, the answer is only in a document that HR alone can open.`,
      ),
      T(
        `이럴 때는 모델이 쓴 답을 버리고 미리 정해 둔 글을 보내요. <b>"${DONT_KNOW.ko}"</b> 팀 이름은 코드로 채워요. 직원이 볼 수 있는 청크 가운데 질문에 가장 가까운 것을 찾아 그 문서의 담당 팀을 적어요. 팀 이름 말고는 두 질문에 똑같은 글을 써요. "볼 수 없는 문서에 답이 있어요"라고 하면 그런 문서가 있다는 것까지 알려 주게 돼요.`,
        `In that case, drop what the model wrote and send a set reply: <b>"${DONT_KNOW.en}"</b> Code fills in the team, taking the owner of the closest chunk this person may see. Apart from the team name, both questions get exactly the same wording. A reply like "The answer is in a document you can't open" would give away that the document exists.`,
      ),
      T(
        `답하지 못한 질문은 담당 팀에도 보내요. 총무팀이 주차 안내를 써서 폴더에 넣으면, 늦어도 ${LAG.changed}분 뒤부터는 같은 질문에 답할 수 있어요. 모른다는 답은 근거 있는 답으로 세지 않아서 ${DONE.rate}% 그대로예요. 하지만 이 ${N}문항에서는 근거 없이 나간 답이 하나도 없었어요.`,
        `The unanswered questions also go to the owner team. Once the office team writes a parking guide and puts it in the folder, the assistant can answer the same question ${LAG.changed} minutes later at the latest. "I couldn't find an answer" doesn't count as backed, so the figure stays at ${DONE.rate}%. But on these ${N} items, not one answer went out without a source.`,
      ),
    ],
    forBuilders: T(
      '담당 팀에 보낼 때는 누가 물었는지를 빼세요. 급여나 휴직을 물었다는 사실을 알리고 싶지 않은 직원도 있어요. 가장 가까운 청크라도 질문과 거리가 멀면 엉뚱한 팀을 안내할 수 있으니, 거리가 기준을 넘으면 미리 정해 둔 팀을 안내하세요. 팀마다 답하지 못한 질문의 수를 세어 두면 어느 문서부터 써야 할지 보여요.',
      "Leave out who asked when you pass a question on. Having asked about pay or leave can be private in itself. When even the closest chunk is far from the question, its owner may be the wrong team, so past a set distance name one default team instead. Count unanswered questions per team, and you'll see which documents to write first.",
    ),
    changes: [
      T('+ 담당 팀: 점선 자리가 실제로', '+ Owner team: the outline becomes real'),
      T(`~ 모델 → 검사: 두 번 걸린 답 ${LEFT}개(빨간 점), 검사 → 직원: 모른다는 답 ${LEFT}개`, `~ Model → check: the ${LEFT} answers flagged twice (red dots), check → employee: ${LEFT} set replies`),
      T(`+ 검사 → 담당 팀: 답하지 못한 질문 ${LEFT}개`, `+ Check → owner team: ${LEFT} unanswered questions`),
      T('- 표: 검사에 걸린 답', '- Table: a flagged answer'),
      T('+ 문서: 근거가 없을 때의 답(문의할 팀에 민트색 밑줄)', '+ Document: the answer when there is no source (the team to ask underlined in mint)'),
    ],
    metrics: chips({ lag: LAG.changed, c: DONE }),
    scene: { entities: outStage({ team: true, cards: { dontKnow: dontKnowDoc } }), ...S8 },
  },
  {
    short: T('요구 사항과 비교', 'Needed and now'),
    chapter: 'tradeoff',
    title: T('요구 사항을 모두 지켰고, 포기한 것도 적어 둬요', 'Every requirement is met. Write down the trade-offs, too'),
    body: [
      T(
        `요구 사항 옆에 현재 값을 적으니 모두 체크 표시예요. 근거 있는 답 ${DONE.rate}%는 요구 사항에 딱 맞아 여유가 없고, 남은 ${LEFT}문항은 구성 요소를 더해도 해결되지 않아요. 하나는 사람이 문서를 써야 하고, 하나는 답하지 않는 것이 맞아요.`,
        `Put the current numbers next to the requirements, and each one has a check mark. At ${DONE.rate}%, backed answers barely make it, and no extra part would help with the last ${LEFT} items. One needs a person to write the document. The other shouldn't be answered.`,
      ),
      T(
        `직원이 기다리는 시간은 늘었어요. 출처 검사가 답 하나에 ${CHECK_SECONDS}초쯤 걸리고, 걸린 답은 다시 쓰고 또 검사하느라 더 걸려요. "${STREAMING.title.ko}" 레슨처럼 문장마다 검사하면서 스트리밍할 수도 있지만, 여러 문장을 함께 봐야 드러나는 오류도 잡으려고 답 전체를 검사한 뒤에 보여 주기로 했어요. 에이전트로 만들지도 않았어요. "${SUPPORT.title.ko}" 레슨에서는 모델이 문의의 유형에 따라 할 일을 골라야 했지만, 여기서는 거르고, 검색하고, 답하는 순서가 늘 같아요.`,
        `Staff wait longer now. The source check takes about ${CHECK_SECONDS} seconds per answer, and longer when a flagged answer is rewritten and checked again. You could check and stream one sentence at a time, as in "${STREAMING.title.en}," but the owner chose to check the whole answer first, to catch mistakes that only show up across sentences. It isn't built as an agent, either. In "${SUPPORT.title.en}," the model had to choose among three paths. Here the order is always filter, search, answer.`,
      ),
      T(
        `유출된 답 ${DONE.leaked}개도 ${N}문항에서 잰 값이에요. 문서를 볼 수 있는 팀을 줄여도 최대 ${LAG.changed}분은 옛 권한으로 검색돼요. 또 권한 필터는 폴더의 권한을 그대로 따르니, 급여표가 실수로 모두가 볼 수 있는 폴더에 있었다면 답에 나와요. 아무도 열어 보지 않던 문서도 이제는 묻기만 하면 나와요. 그러니 직원들에게 공개하기 전에 모두가 볼 수 있는 폴더부터 살펴봐요.`,
        `And ${DONE.leaked} leaks is what we measured on ${N} items. After a document's permissions are narrowed, it can still be found under the old ones for up to ${LAG.changed} minutes. And had the pay table been left in a folder everyone can open, it would show up in answers, because the filter follows the folder's permissions as they are. Documents nobody used to open now come up when someone asks. So before you give this to staff, go through the folders everyone can see.`,
      ),
    ],
    forBuilders: T(
      '유출은 한 번만 일어나도 큰 사고가 될 수 있으니, 평가 세트와 따로 테스트하세요. 팀마다 테스트 계정을 만들고, 그 계정으로 볼 수 없는 문서에 다른 곳에는 없는 단어를 적어 두세요. 그 단어가 답이나 가져온 청크에 나오는지 날마다 확인하면 돼요. 가져온 청크까지 보면 모델이 답에 쓰지 않아서 드러나지 않은 유출도 찾을 수 있어요. 색인 지연도 비슷하게 재요. 테스트 문서를 고치고, 답이 바뀔 때까지 걸린 시간을 적으세요.',
      "Even one leak can be a serious incident, so test for leaks separately from the eval set. Make a test account for each team, put a one-of-a-kind word in documents it can't open, and check every day whether that word shows up in an answer or in the fetched chunks. Looking at the chunks finds gaps even when the model kept quiet. Measure index lag the same way: edit a test document and record how long it takes for the answer to change.",
    ),
    changes: [
      T('- 출처 검사 · 담당 팀과 그 선들', '- Source check · owner team, with their lines'),
      T('+ 저장소 · 권한 필터, 문서 · 나누기(넓은 화면에서만)와 그 선들, 모델과 직원은 제자리로(직원은 넓은 화면에서만)', '+ Store · permission filter, documents · split (wide screens only), with their lines; model and employee back in place (employee on wide screens only)'),
      T('+ 모델에 배지: 출처 검사', '+ Badge on the model: source check'),
      T(`+ 질문 하나가 권한 필터와 저장소를 지나고 청크 ${FETCHED}개가 모델에게(직원에서 나가는 선은 넓은 화면에서만)`, `+ One question passes the filter and the store, and ${FETCHED} chunks go to the model (the line from the employee on wide screens only)`),
      T('- 문서: 근거가 없을 때의 답', '- Document: the answer when there is no source'),
      T('+ 표: 요구 사항과 현재 값(모두 체크)', '+ Table: needed and now (all check marks)'),
    ],
    metrics: chips({ lag: LAG.changed, c: DONE }),
    scene: { entities: stage({ built: { indexing: 'often', asking: true, filter: 'before', checked: true }, side: 'ask', cards: { settle: settleCard } }), ...askRun({ key: 's9', filter: 'before', given: top('before') }) },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('문서 질의응답 설계', 'Designing document Q&A'),
    body: [
      T(
        `문서는 미리 나눠 저장소에 넣어 두고, 질문이 오면 저장소에서 검색해 답해요. 저장소는 폴더의 복사본이라 폴더와 달라질 수 있어요. 글이 달라지면 옛 규정으로 답하게 되니, ${EVERY}분마다 바뀐 문서만 다시 넣고 지운 문서는 저장소에서도 지웠어요. 권한이 달라지면 급여표 같은 문서가 유출되니, 청크에 권한도 적고 검색 전에 걸렀어요.`,
        `Documents are split and stored ahead of time, and questions are answered from the store. The store is a copy of the folders, so the two can drift apart. When the text does, you get an old rule as the answer. So we re-indexed only what changed, every ${EVERY} minutes, and cleared deleted documents from the store. When the permissions do, the pay table leaks. So we stored permissions with each chunk and filtered before the search.`,
      ),
      T(
        '답에는 출처 표시를 달고, 그 글이 답을 뒷받침하는지 검사했어요. 뒷받침할 글이 없으면 모른다고 답하고 문의할 팀을 알려 줘요. 이제 직원은 어느 팀의 폴더인지 몰라도 출장비 신청 기한을 물을 수 있고, 답의 근거가 된 문서도 바로 열어 볼 수 있어요.',
        "Each answer carries a citation, and we checked that the cited text backs it up. When nothing does, the assistant says so and names the team to ask. Now staff can ask about the travel deadline without knowing whose folder it's in, and open the document behind the answer right there.",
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
            '지금 쓰는 문서 챗봇이 있다면 문서 하나를 고치고, 답이 바뀔 때까지 얼마나 걸리는지 재 보세요. 그다음 다른 팀의 계정으로 같은 질문을 해 보세요.',
            'If you have a chatbot that answers from documents, edit one and time how long the answer takes to change. Then ask the same question from an account on another team.',
          ),
        },
    changes: [
      T('~ 모든 선: 흐름 없이', '~ All lines: nothing moving'),
      T('- 표: 요구 사항과 현재 값', '- Table: needed and now'),
      T('+ 표: 문서 질의응답', '+ Table: document Q&A'),
    ],
    metrics: chips({ lag: LAG.changed, c: DONE }),
    scene: {
      entities: stage({ built: { indexing: 'often', asking: true, filter: 'before', checked: true }, side: 'ask', cards: { recap: recapCard } }),
      links: askRun({ key: 's10', filter: 'before', given: '' }).links,
      flows: [],
    },
  },
]

export const documentQa: Lesson = {
  id: 'document-qa',
  title: T('문서 질의응답 설계', 'Designing document Q&A'),
  summary: T(
    '회사 문서를 바탕으로 직원의 질문에 답하는 챗봇을 설계해요. 고친 내용은 곧 답에 반영하고, 볼 수 없는 문서는 유출되지 않게 해요.',
    'Build a tool that answers from company documents, stays current and leaks nothing.',
  ),
  minutes: 10,
  level: 'advanced',
  track: 'builder',
  metrics: [
    { id: 'docs', label: T('문서 수', 'Documents'), icon: 'file' },
    { id: 'lag', label: LAG_NAME, icon: 'clock' },
    { id: 'backed', label: BACKED, icon: 'pick' },
    { id: 'leaks', label: LEAKED, icon: 'alert' },
  ],
  legend: ['result', 'chunk', 'prompt', 'token', 'bad'],
  legendNames: { result: T('문서', 'Document'), chunk: T('청크', 'Chunk'), prompt: T('질문', 'Question'), token: T('답', 'Answer'), bad: T('나가면 안 되는 글', 'Must not go out') },
  goals: [
    { text: T('색인 지연이 어디서 생기고 어떻게 줄이는지 말할 수 있어요', 'Say where index lag comes from and how to shorten it'), step: 4 },
    { text: T('저장소로 옮긴 문서에서 권한이 왜 빠지는지 설명할 수 있어요', 'Explain why permissions go missing when documents are copied to a store'), step: 5 },
    { text: T('검색 전에 거를 때와 검색 후에 거를 때의 차이를 말할 수 있어요', 'Tell filtering before the search from filtering after it'), step: 6 },
    { text: T('출처 표시만 있는 답과 출처가 뒷받침하는 답을 구분할 수 있어요', 'Tell an answer that has a citation from one the source backs up'), step: 7 },
    { text: T('근거가 없을 때 어떻게 답할지 정할 수 있어요', 'Decide what to say when there is no source'), step: 8 },
  ],
  steps,
}

/** 테스트가 쓰는 값 */
export const LESSON_39 = { NEXT_READY, OPEN, TOLD, AFTER, BEFORE, DONE, FLAGGED, FIXED, LEFT }
