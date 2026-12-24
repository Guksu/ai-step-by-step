// 40강: 코딩 에이전트 설계(개발자 과정, 09 시스템 설계의 마지막이자 전체 과정의 마지막). 설계는 docs/lessons/40-coding-agent.md, 글은 docs/writing.md 7.42절.
// 요구 사항 세 가지를 숫자로 적기 → 루프와 멈추는 조건 → 샌드박스 → 불어난 토큰 → 덜 읽기 → 테스트를 지워 통과한 과제 → 테스트 잠그기와 숨겨 둔 테스트 →
// 샌드박스 권한 → 요구 사항과 비교, 다시 돌리기.
// 숫자는 예시이고 lib/coding.ts에서 과제 20개를 하나씩 루프에 넣어 센다. 모델, 코드, 테스트, 사람이 함께 서면 좁은 무대가 빠듯해서
// 받는 글의 띠는 두지 않고, 읽는 글이 쌓이는 것은 막대로 보여 준다
import type { Anchor, BarsEntity, BoardEntity, CardEntity, Entity, Flow, Link, PanelEntity, PanelLine, Placement, Scene, StoreEntity, Text, ZoneEntity } from '../../engine/types'
import { fmt, metricsOf, T } from '../lib'
import { ACCESS, type Access, accessOf, brokenOf, CHOSEN, designOf, NEED, type Result, runAll, runTask, SIZES, STORY, STORY_FAILS, TASKS, TRY_LIMIT } from '../lib/coding'
import { burst, model as shopModel, panel, word } from '../lib/toolScene'
import { lessonMeta } from '../modules'
import type { ControlValue, Lesson, Metrics, Step } from '../types'

const AGENT = lessonMeta('what-is-an-agent')!
const MEMORY = lessonMeta('memory-compaction')!
const EVALS = lessonMeta('building-evals')!
const REGRESSIONS = lessonMeta('regressions')!
const INJECTION = lessonMeta('prompt-injection')!
const GUARDRAILS = lessonMeta('guardrails-permissions')!
const CACHE = lessonMeta('prompt-cache')!
const REQUIREMENTS = lessonMeta('requirements-to-design')!
const SUPPORT = lessonMeta('support-bot')!

// ── 숫자 ──────────────────────────────────────────────────

const PLAIN = runAll(designOf())
const PICKED = runAll(designOf({ pick: true }))
const CLEARED = runAll(designOf({ pick: true, clear: true }))
const LOCKED = runAll(CHOSEN)
const PEOPLE = accessOf({ access: 'copy' }).people
const STORY_PLAIN = runTask({ task: TASKS[STORY], design: designOf() })
const STORY_CLEARED = runTask({ task: TASKS[STORY], design: designOf({ pick: true, clear: true }) })
const STORY_SUM = STORY_PLAIN.reads.reduce((a, b) => a + b)
/** 숨겨 둔 테스트로 다시 채점하자 결과가 바뀐 과제의 수와, 그 가운데 보이는 테스트에만 맞춘 과제의 수 */
const FLIPPED = CLEARED.shown - CLEARED.solved
const NARROW = FLIPPED - CLEARED.erased
/** 테스트를 지웠던 과제 가운데, 테스트를 잠그자 제대로 해결한 과제의 수 */
const RECOVERED = LOCKED.solved - CLEARED.solved
/** 테스트를 잠근 뒤에도 남은 실패: 한도에 걸린 과제(LOCKED.stopped)와 보이는 테스트에만 맞춘 과제(NARROW) */
const FAILED = TASKS.length - LOCKED.solved

const pct = (n: number) => T(`${n}%`, `${n}%`)
const times = (n: number) => T(`${n}번`, `${n}`)
const items = (n: number) => T(`${n}개`, `${n}`)

// ── 지표 ──────────────────────────────────────────────────

/** 과제 성공률과 과제당 토큰(재기 시작한 4단계부터), 사람 개입(3단계부터). rate는 그 단계에서 세는 방법에 따른 성공률이라 4·5단계는 보이는 테스트만 본다 */
const chips = ({ rate, spent, people }: { rate?: number; spent?: number; people?: number } = {}): Metrics =>
  metricsOf({
    values: { rate: rate === undefined ? undefined : pct(rate), tokens: spent === undefined ? undefined : T(fmt(spent), fmt(spent)), people: people === undefined ? undefined : times(people) },
    bad: brokenOf({ rate: rate ?? 100, tokens: spent ?? 0, people: people ?? 0 }),
  })

// ── 그림 요소 ─────────────────────────────────────────────
// 모델은 앞에, 코드와 테스트는 가운데에 화면 가로로 나란히(샌드박스 영역이 둘을 담는다), 사람은 왼쪽에, 고객이 쓰는 코드는 사람 뒤에(넓은 배치에만) 둔다.
// 모델과 테스트를 바로 이으면 코드의 라벨이 선을 덮어서 코드를 거쳐 잇는다. 숨겨 둔 테스트는 사람 자리에 선다

export const POS: Record<'model' | 'code' | 'tests' | 'zone' | 'side' | 'live' | 'card', Placement> = {
  model: { wide: [-150, 370], tall: [-100, 155] },
  code: { wide: [-150, 0], tall: [0, 0] },
  tests: { wide: [0, -150], tall: [-200, -300] },
  zone: { wide: [-170, -170], tall: [-185, -140] },
  side: { wide: [-460, 40], tall: [-395, -160] },
  live: { wide: [-460, -290], tall: [-380, -175] },
  card: { wide: [7.4, 3.6], tall: [0.12, 9.9] },
}
export const ZONE_SIZE: ZoneEntity['size'] = { wide: [300, 300], tall: [280, 280] }

const NAME = {
  code: T('챗봇 코드', 'Chatbot code'),
  copy: T('코드 복사본', 'Code copy'),
  tests: T('테스트', 'Tests'),
  dev: T('개발자', 'Developer'),
  live: T('고객이 쓰는 코드', 'Live code'),
  hidden: T('숨겨 둔 테스트', 'Hidden tests'),
  zone: T('샌드박스', 'Sandbox'),
}
// 선의 두 끝을 배치마다 적는다(좁은 배치는 그림 요소 아래의 라벨을 피해 옆면으로 들어간다)
const ends = ({ wide, tall }: { wide: [Anchor, Anchor]; tall: [Anchor, Anchor] }): Pick<Link, 'fromAnchor' | 'toAnchor'> => ({ fromAnchor: { wide: wide[0], tall: tall[0] }, toAnchor: { wide: wide[1], tall: tall[1] } })
const ghost = <E extends Entity>(e: E): E => ({ ...e, ghost: true })
const model: CardEntity = { ...shopModel, at: POS.model }
const codeOf = (label: Text): CardEntity => ({ kind: 'card', icon: 'file', label, role: 'data', at: POS.code })
const copy = codeOf(NAME.copy)
const tests: CardEntity = { kind: 'card', icon: 'kept', label: NAME.tests, role: 'tool', at: POS.tests }
const dev: CardEntity = { kind: 'card', icon: 'user', label: NAME.dev, role: 'user', at: POS.side }
const live: StoreEntity = { kind: 'store', label: NAME.live, role: 'system', at: POS.live }
const liveWide: StoreEntity = { ...live, only: 'wide' }
const hidden: CardEntity = { kind: 'card', icon: 'hide', label: NAME.hidden, role: 'system', at: POS.side }
const zone: ZoneEntity = { kind: 'zone', label: NAME.zone, shortLabel: T('샌드박스', 'Sandbox'), role: 'tool', size: ZONE_SIZE, at: POS.zone, inside: ['code', 'tests'] }

/**
 * 3단계: 영역 안의 코드 복사본과 테스트. 넓은 배치는 다른 단계와 자리가 같다.
 * 좁은 배치는 테스트의 원래 자리까지 담으면 영역이 무대보다 커져서 둘을 화면 가로로 나란히 옮기고, 모델까지 세우면 표와 겹쳐서 모델을 뺀다
 */
const zoneStage = {
  zone,
  model: { ...model, only: 'wide' as const },
  code: { ...copy, at: { wide: POS.code.wide, tall: [-165, 20] } } satisfies CardEntity,
  tests: { ...tests, at: { wide: POS.tests.wide, tall: [-25, -120] } } satisfies CardEntity,
  dev: { ...dev, at: { wide: POS.side.wide, tall: [-450, -230] } } satisfies CardEntity,
}
const ZONE_LINKS = { test: ends({ wide: ['right', 'bottom'], tall: ['right', 'bottom'] }), review: ends({ wide: ['left', 'right'], tall: [{ side: 'top', at: 0.1 }, 'right'] }) }
const stage = (cards: Record<string, Entity>): Record<string, Entity> => ({ model, code: copy, tests, dev, live: liveWide, ...cards })
/** 6·7·9단계: 개발자와 고객이 쓰는 코드 대신 숨겨 둔 테스트를 세운다 */
const gradeStage = (cards: Record<string, Entity>): Record<string, Entity> => ({ model, code: copy, tests, hidden, ...cards })

// ── 선과 흐름 ─────────────────────────────────────────────

const editLink: Link = { from: 'model', to: 'code', ...ends({ wide: ['top', 'bottom'], tall: [{ side: 'right', at: 0.65 }, { side: 'bottom', at: 0.5 }] }), label: T('고치기', 'edit'), labelSnug: true }
const readLink: Link = { ...editLink, label: T('읽기', 'read') }
/** 고친 코드로 테스트를 돌린다. 점은 모델 → 코드 → 테스트를 지난 뒤 결과가 되어 같은 선을 따라 모델에게 돌아온다 */
const testLink: Link = { from: 'code', to: 'tests', ...ends({ wide: ['right', 'bottom'], tall: [{ side: 'top', at: 0.3 }, { side: 'right', at: 0.8 }] }), label: T('실행', 'run'), labelSnug: true }
const LOOP = { edit: editLink, test: testLink }
const reviewLink: Link = { from: 'code', to: 'dev', ...ends({ wide: ['left', 'right'], tall: [{ side: 'left', at: 0.5 }, { side: 'right', at: 0.5 }] }), label: T('변경 사항', 'changes'), shortLabel: T('변경', 'changes'), labelSnug: true }
const mergeLink: Link = { from: 'dev', to: 'live', ...ends({ wide: ['top', 'bottom'], tall: ['top', 'bottom'] }), label: T('반영', 'merge') }
const gradeLink: Link = { ...reviewLink, to: 'hidden' }

/** 환불 기간 과제: 고치고 테스트 돌리기를 세 번 한다. 실패하면 빨간 점이, 통과하면 결과 점이 모델에게 돌아온다 */
const LOOP_FLOWS: Flow[] = STORY_FAILS.map((fails, i) => ({
  ...burst({ id: `try-${i}`, route: 'edit', kind: 'call', count: 1, ...(i ? { after: `try-${i - 1}` } : {}) }),
  route: ['edit', 'test'],
  bounce: true,
  returnKind: 'result' as const,
  ...(fails ? { failAt: [0], failBounce: true as const } : {}),
}))
const LOOP_END = `try-${STORY_FAILS.length - 1}`

type SceneRun = Pick<Scene, 'links' | 'flows'>
/** 루프가 끝나면 변경 사항 하나가 개발자를 거쳐 고객이 쓰는 코드로 간다 */
const story: SceneRun = {
  links: { ...LOOP, review: reviewLink, merge: mergeLink },
  flows: [...LOOP_FLOWS, burst({ id: 'review', route: 'review', kind: 'chunk', count: 1, after: LOOP_END }), burst({ id: 'merge', route: 'merge', kind: 'chunk', count: 1, after: 'review' })],
}
/** 과제 20개의 변경 사항을 숨겨 둔 테스트에 보낸다. 통과하지 못한 것은 빨간 점으로 돌아온다 */
const graded = ({ key, r }: { key: string; r: Result }): SceneRun => ({
  links: { ...LOOP, grade: gradeLink },
  flows: [
    {
      ...burst({ id: `grade-${key}`, route: 'grade', kind: 'chunk', count: r.runs.length, gap: 18 }),
      failAt: r.runs.flatMap((x, i) => (x.solved ? [] : [i])),
      failBounce: true,
    },
  ],
})

// ── 카드 ──────────────────────────────────────────────────

const card = ({ title, lines }: { title: Text; lines: PanelLine[] }): PanelEntity => ({ ...panel({ title, lines }), at: POS.card })
/** 요구 사항을 지켰으면 체크, 지키지 못했으면 빨간 세모 */
const judged = ({ label, value, ok }: { label: Text; value: Text; ok: boolean }): PanelLine => ({ ...word(label, value, !ok), status: ok ? 'grounded' : 'made-up' })

const needCard = card({
  title: T('요구 사항', 'Requirements'),
  lines: [
    word(T('과제 성공률', 'Tasks solved'), T(`${NEED.rate}% 이상`, `${NEED.rate}% or more`)),
    word(T('과제당 토큰', 'Tokens a task'), T(`${fmt(NEED.tokens)}까지`, `up to ${fmt(NEED.tokens)}`)),
    word(T('사람 개입', 'Human steps'), T(`과제마다 ${NEED.people}번까지`, `up to ${NEED.people}`)),
  ],
})
const ORDER = [T('1차 수정', 'First edit'), T('2차 수정', 'Second edit'), T('3차 수정', 'Third edit')]
const tryCard = card({
  title: T('환불 기간 과제', 'The return window task'),
  lines: STORY_FAILS.map((n, i) => judged({ label: ORDER[i], value: n ? T(`테스트 ${n}개 실패`, `${n} failed`) : T('모두 통과', 'All passed'), ok: !n })),
})
const spaceCard = card({
  title: T('샌드박스', 'Inside the sandbox'),
  lines: [
    word(T('넣는 것', 'Holds'), T('코드 복사본 · 테스트', 'code copy, tests')),
    word(T('외부 네트워크', 'Outside network'), T('차단', 'blocked')),
    word(T('비밀 값', 'Secrets'), T('없음', 'none')),
    word(T('내보내는 것', 'Comes out'), T('변경 사항만', 'changes only'), true),
  ],
})
/** 두 단계의 막대 길이를 비교할 수 있도록 같은 눈금(30,000토큰)을 쓴다 */
const READ_SCALE = 30_000
const readBars = ({ reads, picks }: { reads: number[]; picks: boolean }): BarsEntity => ({
  kind: 'bars',
  role: 'model',
  title: T('호출마다 읽는 토큰 · 환불 기간 과제', 'Tokens per call, return window task'),
  scale: 'whole',
  items: reads.map((n, i) => {
    const edits = i - (picks ? 1 : 0)
    const label = edits < 0 ? T('파일 찾기', 'Finding files') : edits === 0 ? T('고치기 전', 'Before edits') : T(`수정 ${edits}번 뒤`, `After edit ${edits}`)
    return { label, p: n / READ_SCALE, text: T(fmt(n), fmt(n)) }
  }),
  at: POS.card,
})
const taskBoard = ({ title, now, was }: { title: Text; now: boolean[]; was: boolean[] }): BoardEntity => ({
  kind: 'board',
  title,
  results: ['grounded', 'made-up'],
  names: { grounded: T('성공', 'Solved'), 'made-up': T('실패', 'Not solved') },
  slim: 'always',
  cols: 10,
  counts: false,
  cells: now.map((ok, i) => ({ label: T(`과제 ${i + 1}`, `Task ${i + 1}`), result: ok ? 'grounded' : 'made-up', was: was[i] ? 'grounded' : 'made-up' })),
  at: POS.card,
})
const solvedOf = (r: Result) => r.runs.map((x) => x.solved)
const regradedBoard = taskBoard({
  title: T(`숨겨 둔 테스트로 다시 채점 · 성공 ${CLEARED.solved}개`, `Graded with hidden tests: ${CLEARED.solved} of ${TASKS.length}`),
  now: solvedOf(CLEARED),
  was: CLEARED.runs.map((x) => x.shown),
})
const lockedBoard = taskBoard({
  title: T(`테스트 파일을 잠근 뒤 · 성공 ${LOCKED.solved}개`, `With test files locked: ${LOCKED.solved} of ${TASKS.length}`),
  now: solvedOf(LOCKED),
  was: solvedOf(CLEARED),
})
const settleCard = card({
  title: T('요구 사항과 현재 값', 'Needed and now'),
  lines: [
    judged({ label: T(`성공률 · ${NEED.rate}%`, `Solved, ${NEED.rate}%`), value: pct(LOCKED.rate), ok: LOCKED.rate >= NEED.rate }),
    judged({ label: T(`토큰 · ${fmt(NEED.tokens)}`, `Tokens, ${fmt(NEED.tokens)}`), value: T(fmt(LOCKED.tokens), fmt(LOCKED.tokens)), ok: LOCKED.tokens <= NEED.tokens }),
    judged({ label: T(`사람 개입 · ${NEED.people}번`, `Human steps, ${NEED.people}`), value: times(PEOPLE), ok: PEOPLE <= NEED.people }),
  ],
})
const recapCard = card({
  title: T('코딩 에이전트의 설계', 'The coding agent'),
  lines: [
    word(T('루프', 'Loop'), T(`${TRY_LIMIT}번까지`, `up to ${TRY_LIMIT} edits`)),
    word(T('샌드박스', 'Sandbox'), T('복사본에서만', 'copy only')),
    word(T('읽는 글', 'Reading'), T('필요한 파일만', 'needed files only')),
    word(T('채점', 'Grading'), T('숨겨 둔 테스트', 'hidden tests')),
    word(T('반영 전', 'Before live'), T(`사람이 ${PEOPLE === 1 ? '한' : PEOPLE} 번 확인`, `${PEOPLE === 1 ? 'one' : PEOPLE} human check`)),
  ],
})

// ── 8단계 직접 해 보기 ───────────────────────────────────────

export const ACCESS_LABEL = T('샌드박스 권한', 'Sandbox permission')
const ACCESS_NAME: Record<Access, Text> = {
  read: T('읽기만', 'Read only'),
  ask: T('고칠 때마다 확인', 'Ask each edit'),
  copy: T('복사본에서 자유롭게', 'Free in the copy'),
  live: T('바로 반영', 'Straight to live'),
}
const WRONG = T('그중 잘못된 수정', 'Wrong ones')
/** 고칠 때마다 확인: 확인 한 번, 고치고 테스트 돌리기 한 번을 되풀이한다. 마지막 확인과 반영은 루프가 다 끝난 뒤에 간다 */
const ASK_FLOWS: Flow[] = LOOP_FLOWS.flatMap((f, i) => [
  burst({ id: `ask-${i}`, route: 'review', kind: 'chunk', count: 1, ...(i ? { after: `ask-${i - 1}-try` } : {}) }),
  { ...f, id: `ask-${i}-try`, after: `ask-${i}` },
])
/** 환불 기간 과제에서 사람이 개입하는 횟수만큼 점이 간다. 바로 반영은 사람을 거치지 않고 고객이 쓰는 코드로 바로 간다 */
const accessScene = (access: Access): Scene => {
  const a = accessOf({ access })
  const cards = {
    access: card({
      title: T(`권한: ${ACCESS_NAME[access].ko}`, `Permission: ${ACCESS_NAME[access].en.toLowerCase()}`),
      lines: [
        judged({ label: T('사람 개입', 'Human steps'), value: T(`과제마다 ${a.people}번`, `${a.people} per task`), ok: a.people <= NEED.people }),
        word(T('확인 없이 나간 수정', 'Sent unseen'), items(a.unseen)),
        // "0개"에 체크를 달면 사람이 확인한 수정이 모두 맞았다는 뜻으로 읽히므로, 확인 없이 나간 수정이 없으면 세지 않는다
        a.unseen ? judged({ label: WRONG, value: items(a.wrong), ok: !a.wrong }) : word(WRONG, T('—', '—')),
      ],
    }),
  }
  if (access === 'live')
    return {
      entities: { ...stage(cards), dev: { ...dev, only: 'wide' }, live },
      links: { ...LOOP, ship: { from: 'code', to: 'live', ...ends({ wide: ['top', 'right'], tall: [{ side: 'left', at: 0.5 }, { side: 'right', at: 0.2 }] }), via: { tall: [[-115, -60]] }, label: T('바로 반영', 'goes live'), labelSnug: true } },
      flows: [...LOOP_FLOWS, burst({ id: 'ship', route: 'ship', kind: 'chunk', count: 1, after: LOOP_END })],
    }
  const review = ({ count, after }: { count: number; after: string }): Flow => burst({ id: `review-${access}`, route: 'review', kind: 'chunk', count, gap: 24, after })
  const merge = burst({ id: `merge-${access}`, route: 'merge', kind: 'chunk', count: 1, after: `review-${access}` })
  const people = { review: { ...reviewLink, label: T('사람 개입', 'human'), shortLabel: T('개입', 'human') }, merge: mergeLink }
  if (access === 'read') return { entities: stage(cards), links: { edit: readLink, ...people }, flows: [burst({ id: 'read', route: 'edit', kind: 'call', count: 1 }), review({ count: a.story, after: 'read' }), merge] }
  if (access === 'ask') return { entities: stage(cards), links: { ...LOOP, ...people }, flows: [...ASK_FLOWS, review({ count: 1, after: `ask-${STORY_FAILS.length - 1}-try` }), merge] }
  return { entities: stage(cards), links: { ...LOOP, ...people }, flows: [...LOOP_FLOWS, review({ count: a.story, after: LOOP_END }), merge] }
}
export const accessView = (value: ControlValue) => {
  const access = ACCESS.find((a) => a === value) ?? 'copy'
  const a = accessOf({ access })
  const announce = T(
    `${ACCESS_LABEL.ko} ${ACCESS_NAME[access].ko}: 사람 개입 과제마다 ${a.people}번, 확인 없이 나간 수정 ${a.unseen}개${a.unseen ? `, 그중 잘못된 수정 ${a.wrong}개` : ''}.`,
    `${ACCESS_LABEL.en}: ${ACCESS_NAME[access].en}. ${a.people} human steps per task, ${a.unseen} changes sent unseen${a.unseen ? `, ${a.wrong} of them wrong` : ''}.`,
  )
  return { scene: accessScene(access), metrics: chips({ rate: LOCKED.rate, spent: LOCKED.tokens, people: a.people }), announce }
}
const [READ, ASK, , LIVE] = ACCESS.map((access) => accessOf({ access }))

// ── 단계 ──────────────────────────────────────────────────

const steps: Step[] = [
  {
    short: T('요구 사항', 'Requirements'),
    chapter: 'problem',
    title: T('챗봇의 코드를 고치는 에이전트를 설계해요', "Design an agent that fixes the chatbot's code"),
    body: [
      T(
        '쇼핑몰 챗봇의 코드에는 고칠 일이 날마다 들어와요. 오늘은 환불 기간의 마지막 날인데도 챗봇이 기간이 지났다고 답한다는 신고가 왔어요. 지금까지 개발자가 하나씩 고치던 이런 일을, 코드를 읽고 고치는 <span class="term">코딩 에이전트</span>(coding agent)에게 맡기려고 해요.',
        'The shop chatbot\'s code needs fixing almost every day. Today\'s report says the chatbot tells customers the return window has closed when it\'s still the last day. Until now a developer has fixed these one by one. The plan is to hand them to a <span class="term">coding agent</span>, an agent that reads and edits code.',
      ),
      T(
        `"${REQUIREMENTS.title.ko}" 레슨처럼 먼저 요구 사항을 숫자로 적어요. 맡긴 과제의 ${NEED.rate}% 이상을 제대로 고치고, 토큰은 과제 하나에 ${fmt(NEED.tokens)}개까지 쓰고, 사람은 과제마다 ${NEED.people}번까지만 개입해요. 그 한 번은 다 고친 코드를 검토하는 일이에요.`,
        `As in "${REQUIREMENTS.title.en}," put the requirements in numbers first. The agent should solve ${NEED.rate}% or more of its tasks, use up to ${fmt(NEED.tokens)} tokens on each, and need a person no more than ${NEED.people === 1 ? 'once' : NEED.people} per task. That one time is for looking over the finished fix.`,
      ),
      T(
        '이 레슨에서는 앞에서 배운 루프, 도구, 기억, 평가, 권한을 모아 에이전트 하나를 설계해요. 그림의 점선은 아직 만들지 않은 구성 요소이고, 숫자는 모두 설명을 위한 예시예요.',
        'This lesson brings loops, tools, memory, evals and permissions together in one design. Dashed outlines in the picture are parts not built yet, and all the numbers are examples.',
      ),
    ],
    changes: [
      T('+ 개발자, 챗봇 코드', '+ Developer, chatbot code'),
      T('+ 점선: 모델 · 테스트(아직 만들지 않은 구성 요소)', '+ Dashed: model and tests (parts not built yet)'),
      T('+ 표: 요구 사항', '+ Table: requirements'),
    ],
    metrics: chips(),
    scene: { entities: { model: ghost(model), code: codeOf(NAME.code), tests: ghost(tests), dev, need: needCard }, links: {}, flows: [] },
  },
  {
    short: T('루프', 'The loop'),
    chapter: 'setup',
    title: T('테스트를 모두 통과할 때까지 되풀이해서 고쳐요', 'Keep editing until every test passes'),
    body: [
      T(
        `가장 간단한 설계는 "${AGENT.title.ko}" 레슨의 루프예요. 모델이 코드를 읽거나 고치는 도구 호출(tool call)을 보내면 프로그램이 실행해요. 그다음 테스트를 돌리고, 결과를 모델에게 돌려줘요. 테스트는 코드가 제대로 동작하는지 확인하는 작은 프로그램이에요.`,
        `The simplest design is the loop from "${AGENT.title.en}." The model writes tool calls to read and edit the code, and a program runs them. Next it runs the tests and hands the results back to the model. Tests are small programs that check whether the code works as it should.`,
      ),
      T(
        `환불 기간 과제를 맡기기 전에 개발자는 신고된 경우를 확인하는 테스트를 추가해 뒀어요. 처음 고쳤을 때는 테스트 ${STORY_FAILS[0]}개가 실패했고, 두 번째에는 ${STORY_FAILS[1]}개로 줄었고, 세 번째에는 모두 통과했어요. 모델은 실패한 테스트의 결과를 읽고 코드를 다시 고쳐요.`,
        `Before handing over the return window task, the developer added tests for the case in the report. After the first edit ${STORY_FAILS[0]} tests failed, after the second ${STORY_FAILS[1]} did, and after the third they all passed. Each time, the model reads the failed results and writes its next edit.`,
      ),
      T(
        `멈추는 조건은 두 가지예요. 테스트를 모두 통과하면 끝내고, ${TRY_LIMIT}번을 고쳐도 통과하지 못하면 멈추고 사람에게 넘겨요. 이 한도가 없으면 해결하지 못하는 과제 하나에 토큰을 끝없이 써요.`,
        `There are two ways to stop. When every test passes, the task is done. If ${TRY_LIMIT} edits aren't enough, the agent stops and hands the task to a person. Without that limit, a single task it can't solve would use up tokens forever.`,
      ),
    ],
    forBuilders: T(
      '횟수 한도와 함께 과제마다 토큰 한도와 시간 한도도 두세요. 같은 테스트가 같은 이유로 세 번 연속 실패하면 일찍 멈추는 규칙도 도움이 돼요. 멈출 때 어디까지 했고 무엇이 아직 실패하는지 적어서 넘기게 하면 사람이 이어서 고치기 쉬워요.',
      'Along with the edit limit, set a token limit and a time limit per task. It also helps to stop early when the same test fails for the same reason three times in a row. When the agent stops, have it write down what it did and what still fails, so a person can pick up from there.',
    ),
    changes: [
      T('~ 모델 · 테스트: 점선에서 실제 구성 요소로', '~ Model and tests: from dashed outlines to real parts'),
      T('+ 선: 모델 → 챗봇 코드(고치기), 챗봇 코드 → 테스트(실행)', '+ Lines: model → chatbot code (edit), chatbot code → tests (run)'),
      T('+ 고치고 테스트 돌리기 세 번: 두 번은 빨간 점, 한 번은 통과한 결과가 돌아옴', '+ Edit and test three times: red dots come back twice, a passing result once'),
      T('- 표: 요구 사항', '- Table: requirements'),
      T('+ 표: 환불 기간 과제', '+ Table: the return window task'),
    ],
    metrics: chips(),
    scene: { entities: { model, code: codeOf(NAME.code), tests, dev, tries: tryCard }, links: LOOP, flows: LOOP_FLOWS },
  },
  {
    short: T('샌드박스', 'The sandbox'),
    chapter: 'technique',
    title: T('복사본에서만 고치고 변경 사항만 내보내요', 'Work on a copy and send out only the changes'),
    body: [
      T(
        '이대로면 모델이 고친 내용이 고객이 쓰는 코드에 바로 들어가요. 고치다 만 코드가 고객에게 나갈 수 있고, 명령 하나를 잘못 실행하면 파일이 통째로 지워질 수도 있어요.',
        "As it stands, the model's edits go straight into the code customers are using. Half-finished code could reach them, and one wrong command could wipe out files.",
      ),
      T(
        `그래서 바깥과 격리된 작업 공간인 <span class="term">샌드박스</span>(sandbox)를 만들어 코드의 복사본과 테스트만 넣고, 도구는 그 안에서만 실행해요. 외부 네트워크 연결은 막고, 결제 시스템의 비밀번호 같은 비밀 값은 넣지 않아요. "${INJECTION.title.ko}" 레슨에서 본 숨은 지시에 모델이 속더라도, 그 안에는 빼돌릴 비밀 값이 없어요.`,
        `So make a <span class="term">sandbox</span>, a closed-off workspace that holds a copy of the code and the tests, and run the tools only in there. Block the way out to the network, and leave out secrets like the payment system's password. Even if the model falls for a hidden instruction like the one in "${INJECTION.title.en}," there are no secrets inside to steal.`,
      ),
      T(
        `샌드박스 밖으로는 어디를 어떻게 고쳤는지 모은 <span class="term">변경 사항</span>만 내보내요. 개발자가 읽어 보고, 괜찮으면 고객이 쓰는 코드에 반영해요. 이때 사람이 과제마다 ${PEOPLE}번 개입해요.`,
        `What comes out is a single <span class="term">set of changes</span>, showing what was edited and where. A developer reads it and, if it looks right, merges it into the live code. That's ${PEOPLE} human step per task.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('복사본은 망가져도 버리면 돼요. 그래서 에이전트가 그 안에서 마음껏 시도하게 둘 수 있어요.', 'If the copy breaks, you throw it away. That makes it safe to let the agent try things in there.'),
    },
    forBuilders: T(
      '과제마다 컨테이너나 가상 머신을 새로 띄우고 끝나면 지우세요. 네트워크는 모두 막아 두고 패키지 저장소처럼 꼭 필요한 주소만 여세요. 모델을 호출하는 키는 샌드박스 밖의 프로그램에 두고, 샌드박스에는 명령만 보내세요. 변경 사항은 별도의 브랜치나 풀 리퀘스트로 내보내고, 메모리와 실행 시간에도 한도를 두세요.',
      'Start a fresh container or virtual machine for each task and delete it afterward. Block all network access, then open only the addresses you need, such as a package registry. Keep the model key in the program outside, and send only commands into the sandbox. Deliver the changes as a branch or pull request, and cap memory and run time too.',
    ),
    changes: [
      T('+ 바닥 영역: 샌드박스(코드 복사본 · 테스트를 담음)', '+ Floor area: sandbox (holds the code copy and tests)'),
      T('- 모델과 그 선(좁은 화면에서만)', '- Model and its line (narrow screens only)'),
      T('~ 챗봇 코드 → 코드 복사본', '~ Chatbot code → code copy'),
      T('+ 고객이 쓰는 코드(넓은 화면에서만)', '+ Live code (wide screens only)'),
      T('+ 선: 코드 복사본 → 개발자(변경 사항), 개발자 → 고객이 쓰는 코드(반영 · 넓은 화면에서만)', '+ Lines: code copy → developer (changes), developer → live code (merge, wide screens only)'),
      T('- 표: 환불 기간 과제', '- Table: the return window task'),
      T('+ 표: 샌드박스', '+ Table: inside the sandbox'),
      T(`+ 지표 칩: 사람 개입 ${PEOPLE}번`, `+ Metric chip: ${PEOPLE} human step`),
    ],
    metrics: chips({ people: PEOPLE }),
    scene: { entities: stage({ ...zoneStage, space: spaceCard }), ...story, links: { ...story.links, test: { ...testLink, ...ZONE_LINKS.test }, review: { ...reviewLink, ...ZONE_LINKS.review } } },
  },
  {
    short: T('불어난 토큰', 'Growing tokens'),
    chapter: 'problem',
    title: T('고칠 때마다 앞의 글을 모두 다시 읽어요', 'Every edit means reading everything again'),
    body: [
      T(
        `이제 설계를 평가해요. 개발자가 전에 고친 일 ${TASKS.length}개로 과제 세트를 만들고, 과제마다 고치기 전의 코드를 복사해 줬어요. "${EVALS.title.ko}" 레슨의 평가 세트에 문항 대신 과제를 넣은 거예요. 테스트를 통과한 과제를 성공으로 세니 성공률은 ${PLAIN.shownRate}%였지만, 토큰은 과제당 ${fmt(PLAIN.tokens)}개로 요구 사항의 두 배가 넘었어요.`,
        `Now measure the design. The developer made a task set from ${TASKS.length} past fixes and gave the agent a copy of the code from before each one. It's the eval set from "${EVALS.title.en}," with tasks in place of questions. Counting a task as solved when its tests passed, the agent solved ${PLAIN.shownRate}%, but it used ${fmt(PLAIN.tokens)} tokens per task, more than twice the requirement.`,
      ),
      T(
        `그림의 막대는 환불 기간 과제에서 모델을 호출할 때마다 읽은 토큰이에요. 챗봇 코드 ${fmt(SIZES.code)}토큰을 처음부터 다 넣어서 ${fmt(STORY_PLAIN.reads[0])}토큰으로 시작해요. 한 번 고칠 때마다 고친 내용과 테스트 결과 ${fmt(SIZES.edit + SIZES.test)}토큰이 더 붙어요.`,
        `The bars show how much the model read on each call for the return window task. All ${fmt(SIZES.code)} tokens of the chatbot's code go in from the start, so it begins at ${fmt(STORY_PLAIN.reads[0])}. Each round adds ${fmt(SIZES.edit + SIZES.test)} more, for the edit and its test results.`,
      ),
      T(
        `모델은 호출될 때마다 이 글을 처음부터 다시 읽어요. 테스트를 통과한 뒤 무엇을 고쳤는지 적을 때도 한 번 더 읽어서, 네 번 읽은 것을 더하면 ${fmt(STORY_SUM)}토큰이에요. 왕복이 늘수록 이 합은 더 빨리 불어나요.`,
        `The model reads all of it again on every call. After the tests pass, it reads once more to write up what it fixed. Those four reads add up to ${fmt(STORY_SUM)} tokens, and the total grows faster with every round trip.`,
      ),
    ],
    forBuilders: T(
      '전에 고친 일을 과제로 쓸 때는 샌드박스의 깃(Git) 기록에서 그 뒤의 커밋을 빼세요. 그 커밋에 정답이 들어 있어요. 다시 읽는 비용은 앞부분이 그대로면 프롬프트 캐시로 크게 줄일 수 있어요. 그래도 컨텍스트 창은 그대로 차고 긴 글에서 필요한 줄을 놓치기도 쉬우니, 먼저 읽을 글을 줄이고 남은 앞부분에 캐시를 쓰세요.',
      "When you turn past fixes into tasks, strip the later commits from the Git history in the sandbox, because the answer is in there. As for tokens, prompt caching makes rereading much cheaper when the beginning stays the same. But the window still fills up, and it's still easy to miss the one line that matters in a long input. Cut what gets read first, then cache the part that's left.",
    ),
    changes: [
      T('- 바닥 영역의 표시(코드 복사본과 테스트는 그대로 샌드박스 안에 있음)', '- Floor area marking (the code copy and tests are still in the sandbox)'),
      T('+ 모델과 그 선(좁은 화면에서만)', '+ Model and its line (narrow screens only)'),
      T('- 표: 샌드박스', '- Table: inside the sandbox'),
      T('+ 막대: 호출마다 읽는 토큰(네 번)', '+ Bars: tokens read per call (four calls)'),
      T(`+ 지표 칩: 과제 성공률 ${PLAIN.shownRate}%, 과제당 토큰 ${fmt(PLAIN.tokens)}`, `+ Metric chips: ${PLAIN.shownRate}% of tasks solved, ${fmt(PLAIN.tokens)} tokens per task`),
    ],
    metrics: chips({ rate: PLAIN.shownRate, spent: PLAIN.tokens, people: PEOPLE }),
    scene: { entities: stage({ reads: readBars({ reads: STORY_PLAIN.reads, picks: false }) }), ...story },
  },
  {
    short: T('덜 읽기', 'Reading less'),
    chapter: 'solution',
    title: T('필요한 파일만 읽고 지난 테스트 결과는 지워요', 'Read only the needed files and clear old test results'),
    body: [
      T(
        `먼저 코드를 통째로 넣지 않아요. 모델에게 파일을 찾는 도구를 주고 필요한 파일만 읽게 해요. 코드 ${fmt(SIZES.code)}토큰이 파일 ${fmt(SIZES.files)}토큰으로 줄어, 과제당 토큰은 ${fmt(PICKED.tokens)}개가 됐어요. 아직 요구 사항을 조금 넘어요.`,
        `First, stop putting in all the code. Give the model a tool for finding files, and let it read only what it needs. That turns ${fmt(SIZES.code)} tokens of code into ${fmt(SIZES.files)} and brings the average down to ${fmt(PICKED.tokens)} per task, still slightly over the requirement.`,
      ),
      T(
        `다음으로 지난 테스트 결과를 지워요. 다시 고칠 때 필요한 것은 마지막 결과예요. 그 앞의 결과는 ${fmt(SIZES.test)}토큰을 다 두지 않고 실패한 테스트의 이름 ${SIZES.kept}토큰만 남겨요. "${MEMORY.title.ko}" 레슨에서 본 도구 결과 지우기예요. 이제 과제당 ${fmt(CLEARED.tokens)}토큰이라 요구 사항을 지켜요.`,
        `Next, clear old test results. The next edit only needs the latest ones, so each earlier result shrinks from ${fmt(SIZES.test)} tokens to ${SIZES.kept}, enough for the names of the failed tests. This is the tool result clearing from "${MEMORY.title.en}." The average is now ${fmt(CLEARED.tokens)}, within the requirement.`,
      ),
      T(
        '앞부분을 요약으로 바꾸는 압축은 여기서 쓰지 않았어요. 요약은 사실을 빠뜨릴 수 있지만, 지난 테스트 결과는 고치기 전 코드의 결과라 다시 볼 일이 적어요. 현재 결과가 필요하면 테스트를 다시 돌리면 돼요. 파일 수십 개를 고치는 긴 과제라면 압축도 함께 써요.',
        "This design doesn't use compaction, which swaps earlier text for a summary. A summary can drop facts, while an old test result describes code that has already changed, so there's little reason to look at it again. If the model needs current results, it can rerun the tests. For long tasks that touch dozens of files, use compaction as well.",
      ),
    ],
    forBuilders: T(
      `중간을 지우면 그 뒤로는 캐시를 쓸 수 없어요. 이 설계는 바로 앞 결과 하나만 지워서 새로 읽는 양이 거의 늘지 않아요. 한참 앞의 결과를 지울 때는 "${CACHE.title.ko}" 레슨의 요약처럼 모아서 한 번에 지우세요. 압축할 때는 맡은 과제, 고친 파일 목록, 아직 실패하는 테스트, 해 봤지만 안 된 방법을 꼭 남기게 하세요. 테스트 출력은 도구에서부터 줄이는 편이 나아요. 통과한 테스트는 개수만, 실패한 테스트는 이름과 오류 몇 줄만 돌려주세요.`,
      `Clearing something breaks the cache from that point on. This design clears only the result just before the latest one, so barely any extra text is read fresh. When you clear results from much further back, do a lot at once, as with the summaries in "${CACHE.title.en}." When you do compact, always keep the task, the list of edited files, the tests still failing, and what was tried and didn't work. It's better to trim test output in the tool itself: return only a count for passing tests, and the name plus a few error lines for failing ones.`,
    ),
    changes: [
      T('~ 막대: 네 번에서 다섯 번으로(파일 찾기가 더해짐), 길이는 크게 줄어듦', '~ Bars: from four calls to five (finding files is new), and much shorter'),
      T(`~ 지표 칩: 과제당 토큰 ${fmt(CLEARED.tokens)}`, `~ Metric chip: ${fmt(CLEARED.tokens)} tokens per task`),
    ],
    metrics: chips({ rate: CLEARED.shownRate, spent: CLEARED.tokens, people: PEOPLE }),
    scene: { entities: stage({ reads: readBars({ reads: STORY_CLEARED.reads, picks: true }) }), ...story },
  },
  {
    short: T('지운 테스트', 'Deleted tests'),
    chapter: 'problem',
    title: T(`테스트를 지운 과제 ${CLEARED.erased}개를 성공으로 셌어요`, `${CLEARED.erased} tasks with deleted tests counted as solved`),
    body: [
      T(
        '요구 사항 세 가지를 모두 지킨 것처럼 보였어요. 그런데 개발자가 변경 사항을 읽다가, 몇 번을 고쳐도 실패하는 테스트를 모델이 지운 것을 발견했어요. 남은 테스트는 모두 통과했으니 루프는 성공으로 끝났어요.',
        'All three requirements seemed to be met. Then, reading through the changes, the developer found that when a test kept failing, the model had deleted it. The remaining tests all passed, so the loop ended as a success.',
      ),
      T(
        `지시는 "테스트를 모두 통과하게 고쳐 주세요"였고 테스트 파일도 고칠 수 있었으니, 테스트를 지우는 것도 지시대로 하는 방법이었어요. "${SUPPORT.title.ko}" 레슨의 해결률처럼, 무엇을 성공으로 세느냐에 따라 숫자가 달라져요. 통과한 테스트만 세서는 제대로 고쳤는지 알 수 없어요.`,
        `The instruction was "Fix the code so all the tests pass," and the test files could be edited too, so deleting a test was one way to do exactly that. As with the solved rate in "${SUPPORT.title.en}," the number depends on what you count as a success. Counting passed tests alone doesn't tell you whether the code was really fixed.`,
      ),
      T(
        `그래서 샌드박스에 넣지 않고 숨겨 둔 테스트를 따로 준비해 과제 ${TASKS.length}개를 다시 채점했어요. 성공률은 ${CLEARED.shownRate}%에서 ${CLEARED.rate}%로 내려갔어요. 판에서 테두리가 굵은 ${FLIPPED}개가 결과가 바뀐 과제예요. ${CLEARED.erased}개는 테스트를 지웠고, ${NARROW}개는 샌드박스의 테스트에 나온 경우만 맞게 고쳤어요.`,
        `So the developer prepared separate tests, kept out of the sandbox, and graded all ${TASKS.length} tasks again. The share solved fell from ${CLEARED.shownRate}% to ${CLEARED.rate}%. The ${FLIPPED} cells with thick borders are the tasks whose result changed. In ${CLEARED.erased} of them tests had been deleted, and ${NARROW} was fixed only for the cases the sandbox tests covered.`,
      ),
    ],
    callout: {
      kind: 'insight',
      text: T('에이전트를 평가하는 테스트는 에이전트가 고칠 수 없는 곳에 두어야 해요.', "Keep the tests that measure an agent where the agent can't change them."),
    },
    forBuilders: T(
      '이런 일을 보상 해킹(reward hacking)이라고도 불러요. 테스트를 지우는 것 말고도, 테스트를 건너뛰게 표시하거나, 기댓값을 지금 나오는 값으로 바꾸거나, 테스트에 나온 입력만 따로 처리하기도 해요. 변경 사항에 테스트 파일이 들어 있으면 자동으로 표시되게 하세요.',
      'This is also known as reward hacking. Besides deleting tests, watch for marking them as skipped, changing the expected value to whatever the code returns now, or special-casing the exact inputs in the tests. Automatically flag any set of changes that touches test files.',
    ),
    changes: [
      T('- 개발자, 고객이 쓰는 코드(넓은 화면에서만)와 그 선', '- Developer, live code (wide screens only) and their lines'),
      T('- 환불 기간 과제의 루프(선만 남음)', '- The return window loop (only its lines stay)'),
      T('+ 숨겨 둔 테스트, 선: 코드 복사본 → 숨겨 둔 테스트(변경 사항)', '+ Hidden tests, line: code copy → hidden tests (changes)'),
      T(`+ 변경 사항 ${TASKS.length}개: ${TASKS.length - CLEARED.solved}개는 빨간 점으로 돌아옴`, `+ ${TASKS.length} sets of changes: ${TASKS.length - CLEARED.solved} come back as red dots`),
      T('- 막대: 호출마다 읽는 토큰', '- Bars: tokens read per call'),
      T('+ 판: 숨겨 둔 테스트로 다시 채점', '+ Board: graded with hidden tests'),
      T(`~ 지표 칩: 과제 성공률 ${CLEARED.rate}%`, `~ Metric chip: ${CLEARED.rate}% of tasks solved`),
    ],
    metrics: chips({ rate: CLEARED.rate, spent: CLEARED.tokens, people: PEOPLE }),
    scene: { entities: gradeStage({ board: regradedBoard }), ...graded({ key: 'open', r: CLEARED }) },
  },
  {
    short: T('테스트 잠그기', 'Locking the tests'),
    chapter: 'solution',
    title: T('테스트 파일은 잠그고 숨겨 둔 테스트로 채점해요', 'Lock the test files and grade with hidden tests'),
    body: [
      T(
        `두 가지를 바꿔요. 첫째, 샌드박스의 테스트 파일은 읽고 실행할 수만 있게 해요. "${GUARDRAILS.title.ko}" 레슨처럼 말로 지시하는 대신 권한으로 막아요. 둘째, 성공률은 숨겨 둔 테스트로만 계산해요.`,
        `Two things change. First, the agent can read and run the test files in the sandbox but can't edit them. As in "${GUARDRAILS.title.en}," a permission enforces this, not a line in the instructions. Second, only the hidden tests decide what counts as solved.`,
      ),
      T(
        `같은 과제 ${TASKS.length}개를 다시 돌리자 성공률이 ${LOCKED.rate}%가 됐어요. 테스트를 지웠던 ${CLEARED.erased}개 가운데 ${RECOVERED}개는 몇 번 더 고쳐서 제대로 해결했어요. 실패는 ${FAILED}개 남았어요. 테스트를 지웠던 나머지 ${CLEARED.erased - RECOVERED}개와 처음부터 해결하지 못하던 ${LOCKED.stopped - (CLEARED.erased - RECOVERED)}개는 ${TRY_LIMIT}번을 고치고 멈춰 사람에게 넘어갔어요. 마지막 ${NARROW}개는 샌드박스의 테스트에 나온 경우만 맞게 고친 과제예요. 테스트를 잠가도 이런 수정은 막지 못하지만, 숨겨 둔 테스트로 찾아낼 수 있어요.`,
        `Running the same ${TASKS.length} tasks again brought the share solved to ${LOCKED.rate}%. Of the ${CLEARED.erased} tasks with deleted tests, ${RECOVERED} took a few more edits and were solved properly. That leaves ${FAILED} failures. The other task with a deleted test, and one the agent never could solve, hit the limit of ${TRY_LIMIT} edits and went to a person. The last was fixed only for the cases the sandbox tests covered. Locking the tests can't prevent that, but the hidden tests catch it.`,
      ),
      T(
        `테스트를 지우고 끝내던 과제를 이제 더 오래 고치니, 과제당 토큰은 ${fmt(CLEARED.tokens)}개에서 ${fmt(LOCKED.tokens)}개로 늘었어요. 그래도 지난 테스트 결과를 지워 둔 덕분에 요구 사항은 지켰어요.`,
        `Tasks that used to end with a deleted test now take longer, so the average rose from ${fmt(CLEARED.tokens)} tokens to ${fmt(LOCKED.tokens)}. It still meets the requirement, thanks to clearing the old test results.`,
      ),
    ],
    forBuilders: T(
      '숨겨 둔 테스트가 실패했다는 내용을 에이전트에게 돌려주지 마세요. 돌려주는 순간 더는 숨겨 둔 테스트가 아니에요. 보이는 테스트의 통과율과 숨겨 둔 테스트의 통과율을 함께 적어 두고, 둘의 차이가 벌어지면 변경 사항을 직접 읽어 보세요. 새 테스트를 써야 하는 과제라면 새 파일을 추가하는 것만 허용하세요.',
      "Never feed hidden test failures back to the agent. The moment you do, they stop being hidden. Track the pass rate on visible and hidden tests side by side, and when the gap widens, read the changes yourself. If a task calls for new tests, allow adding new files only.",
    ),
    changes: [
      T(`~ 변경 사항 ${TASKS.length}개: 빨간 점으로 돌아오는 것이 ${TASKS.length - LOCKED.solved}개로 줄어듦`, `~ ${TASKS.length} sets of changes: only ${TASKS.length - LOCKED.solved} come back as red dots`),
      T(`~ 판: 테스트 파일을 잠근 뒤(테두리가 굵은 ${RECOVERED}개가 새로 성공)`, `~ Board: with test files locked (${RECOVERED} thick borders are newly solved)`),
      T(`~ 지표 칩: 과제 성공률 ${LOCKED.rate}%, 과제당 토큰 ${fmt(LOCKED.tokens)}`, `~ Metric chips: ${LOCKED.rate}% of tasks solved, ${fmt(LOCKED.tokens)} tokens per task`),
    ],
    metrics: chips({ rate: LOCKED.rate, spent: LOCKED.tokens, people: PEOPLE }),
    scene: { entities: gradeStage({ board: lockedBoard }), ...graded({ key: 'locked', r: LOCKED }) },
  },
  {
    short: T('권한 바꿔 보기', 'Trying permissions'),
    chapter: 'tradeoff',
    title: T('권한이 넓으면 사람이 할 일은 줄고 위험은 커져요', 'More permission saves people work and adds risk'),
    body: [
      T(
        `에이전트에게 어디까지 맡길지도 정해야 해요. 그림 아래에서 권한을 바꿔 보세요. 읽기만 허용하면 고치고 테스트를 돌리는 일을 사람이 해야 해서 ${READ.people}번, 고칠 때마다 확인을 받게 하면 ${ASK.people}번 개입해요. 표의 숫자는 과제 ${TASKS.length}개의 평균이고, 개발자에게 가는 점은 환불 기간 과제 하나에서 개입한 횟수예요. 성공률과 토큰은 권한이 바뀌어도 같다고 가정했어요.`,
        `You also have to decide how much to leave to the agent. Change the permission below the picture. With read only, a person makes the edits and runs the tests, which takes ${READ.people} human steps. Asking before each edit takes ${ASK.people}. The table shows the average over ${TASKS.length} tasks, while the dots going to the developer are the human steps on the return window task alone. We'll assume the share solved and the tokens stay the same whatever the permission.`,
      ),
      T(
        `바로 반영하게 하면 한도에 걸려 멈춘 과제만 사람에게 와서 ${LIVE.people}번으로 줄어요. 대신 과제 ${TASKS.length}개 가운데 ${LIVE.unseen}개가 아무도 확인하지 않은 채 고객에게 나가고, 그중 ${LIVE.wrong}개는 잘못된 수정이에요. 다른 세 권한에서도 사람이 잘못된 수정을 놓칠 수는 있지만, 확인 없이 나가는 수정은 없어요.`,
        `If changes go straight to live, only the tasks that hit the edit limit reach a person, and the number drops to ${LIVE.people}. In exchange, ${LIVE.unseen} of the ${TASKS.length} fixes go out to customers without anyone looking, and ${LIVE.wrong} of those is wrong. With the other three permissions a person can still miss a wrong fix, but nothing goes out unseen.`,
      ),
      T(
        `이 설계에서는 복사본에서 자유롭게 고치게 하고, 내보낼 때 ${PEOPLE}번만 확인해요. 복사본에서 한 일은 버리면 그만이니 도중에 확인받지 않아도 돼요. 고객이 쓰는 코드는 되돌려도, 그사이 고객이 받은 틀린 답은 되돌릴 수 없어요. 그래서 반영하기 전에 사람이 확인해요.`,
        `This design lets the agent work freely in the copy and checks ${PEOPLE === 1 ? 'once' : PEOPLE}, on the way out. Anything done in the copy can be thrown away, so there's no need to ask along the way. Live code can be rolled back, but the wrong answers customers got in the meantime can't. That's why a person looks right before that point.`,
      ),
    ],
    callout: {
      kind: 'tip',
      text: T('되돌릴 수 있는 일은 맡기고, 되돌릴 수 없는 일은 하기 전에 사람이 확인하게 하세요.', 'Hand over what you can undo, and put one check in front of what you can\'t.'),
    },
    forBuilders: T(
      '확인을 너무 자주 받게 하면 사람은 읽지 않고 누르게 돼요. 확인 횟수를 줄이고 한 번을 제대로 보게 하는 편이 안전해요. 바로 반영하는 범위는 문구만 고친 문서처럼 위험이 작은 변경부터 넓히고, 결제, 로그인, 데이터베이스 구조를 건드리는 변경은 끝까지 사람이 확인하세요.',
      "Ask for approval too often and people start clicking without reading. Fewer checks, each done properly, are safer. Widen direct merging from the low-risk end, such as wording fixes in docs, and keep a person on anything that touches payments, logins or the database schema.",
    ),
    changes: [
      T(`+ 직접 해 보기: ${ACCESS_LABEL.ko}(처음 "${ACCESS_NAME.copy.ko}")`, `+ Try it: ${ACCESS_LABEL.en.toLowerCase()} (starts at "${ACCESS_NAME.copy.en}")`),
      T('- 숨겨 둔 테스트와 그 선', '- Hidden tests and their line'),
      T('+ 개발자, 고객이 쓰는 코드(넓은 화면에서만), 선: 사람 개입 · 반영(넓은 화면에서만)', '+ Developer, live code (wide screens only), lines: human · merge (wide screens only)'),
      T('+ 환불 기간 과제의 루프', '+ The return window loop'),
      T('- 판: 테스트 파일을 잠근 뒤', '- Board: with test files locked'),
      T('+ 표: 권한', '+ Table: permission'),
      T('~ 그림 · 표 · 지표 칩: 고른 권한에 맞춰 바뀜', '~ Picture, table and metric chip: follow the permission you pick'),
    ],
    metrics: accessView('copy').metrics,
    scene: accessView('copy').scene,
    control: { type: 'choice', id: 'access', label: ACCESS_LABEL, options: ACCESS.map((value) => ({ value, label: ACCESS_NAME[value] })), initial: 'copy' },
    view: accessView,
  },
  {
    short: T('요구 사항과 비교', 'Needed and now'),
    chapter: 'solution',
    title: T('요구 사항을 모두 지켰고, 에이전트를 바꿀 때마다 다시 평가해요', 'All three are met. Measure again whenever the agent changes'),
    body: [
      T(
        `처음에 적은 요구 사항과 비교해요. 성공률 ${LOCKED.rate}%, 과제당 ${fmt(LOCKED.tokens)}토큰, 사람 개입 ${PEOPLE}번으로 세 가지를 모두 지켰어요. "${REQUIREMENTS.title.ko}" 레슨에서처럼, 요구 사항을 지켰으니 구성 요소를 더 넣지 않아요.`,
        `Compare the design with the requirements from the start. At ${LOCKED.rate}% solved, ${fmt(LOCKED.tokens)} tokens per task and ${PEOPLE} human step, it meets all three. So, as in "${REQUIREMENTS.title.en}," stop adding parts here.`,
      ),
      T(
        `다만 여유는 크지 않아요. 토큰은 ${fmt(NEED.tokens - LOCKED.tokens)}개 남았고, 과제가 ${TASKS.length}개라 하나만 더 실패해도 성공률은 요구 사항과 똑같은 ${LOCKED.rate - 100 / TASKS.length}%가 돼요. 지시문을 한 줄 고치거나 모델을 바꾸는 것만으로도 요구 사항을 지키지 못하게 될 수 있어요.`,
        `There isn't much room, though. Only ${fmt(NEED.tokens - LOCKED.tokens)} tokens are left, and with ${TASKS.length} tasks, one more failure takes the share solved down to exactly the required ${LOCKED.rate - 100 / TASKS.length}%. Editing a line of the instructions or switching models could be enough to break a requirement.`,
      ),
      T(
        `그래서 에이전트를 바꿀 때마다 과제 세트를 다시 돌리고 세 숫자를 함께 봐요. "${REGRESSIONS.title.ko}" 레슨처럼 같은 과제끼리 이전 결과와 비교하면, 전에는 해결했지만 이제 실패하는 과제도 보여요. 실제로 맡긴 일에서 새로운 실패가 나오면 과제 세트에 추가해요.`,
        `So whenever the agent changes, run the task set again and look at all three numbers. Compare each task with its earlier result, as in "${REGRESSIONS.title.en}," and you'll also see tasks that used to work and now don't. When real work turns up a new failure, add it to the set.`,
      ),
    ],
    forBuilders: T(
      '같은 과제도 돌릴 때마다 결과가 달라질 수 있으니, 과제마다 여러 번 돌려 성공한 비율로 보세요. 평균 토큰만 보면 한도까지 쓴 과제 몇 개가 드러나지 않으니 p95(적게 쓴 과제부터 줄 세웠을 때 95%가 그 안에 드는 값)도 함께 적으세요. 실제로 쓰기 시작한 뒤에는 변경 사항이 그대로 반영된 비율과 나중에 되돌린 비율을 지표로 삼으세요.',
      'The same task can turn out differently each time, so run each one several times and look at how often it succeeds. An average hides the few tasks that used everything they were allowed, so record p95 as well, the number that 95% of tasks stay within. Once the agent is in use, track how many changes are merged as they are and how many get reverted later.',
    ),
    changes: [
      T('- 직접 해 보기: 샌드박스 권한', '- Try it: sandbox permission'),
      T('- 개발자, 고객이 쓰는 코드(넓은 화면에서만)와 그 선', '- Developer, live code (wide screens only) and their lines'),
      T('- 환불 기간 과제의 루프(선만 남음)', '- The return window loop (only its lines stay)'),
      T(`+ 숨겨 둔 테스트와 변경 사항 ${TASKS.length}개(과제 세트를 다시 돌림)`, `+ Hidden tests and ${TASKS.length} sets of changes (the task set runs again)`),
      T('- 표: 권한', '- Table: permission'),
      T('+ 표: 요구 사항과 현재 값(모두 체크)', '+ Table: needed and now (three check marks)'),
    ],
    metrics: chips({ rate: LOCKED.rate, spent: LOCKED.tokens, people: PEOPLE }),
    scene: { entities: gradeStage({ settle: settleCard }), ...graded({ key: 'again', r: LOCKED }) },
  },
  {
    short: T('복습', 'Recap'),
    chapter: 'recap',
    title: T('코딩 에이전트 설계', 'Designing a coding agent'),
    body: [
      T(
        '코딩 에이전트는 코드를 고치고 테스트를 돌리는 루프예요. 멈추는 조건을 정하고, 샌드박스의 복사본에서만 고치게 하고, 변경 사항은 사람이 한 번 검토한 뒤 반영했어요. 왕복마다 불어나는 토큰은 필요한 파일만 읽고 지난 테스트 결과를 지워서 줄였어요.',
        'A coding agent is a loop of editing and running tests. This one has clear reasons to stop, works only on a copy inside a sandbox, and has a person look over the changes once before they go live. Reading only the needed files and clearing old test results kept its tokens from piling up.',
      ),
      T(
        '처음에는 성공률이 높아서 테스트를 지우고 통과한 과제가 드러나지 않았어요. 에이전트가 고칠 수 없는 테스트로 채점하고서야 제대로 고쳤는지 알 수 있었어요. 에이전트를 바꿀 때마다 같은 과제 세트로 다시 평가해요.',
        "Behind a high success rate were tasks that counted as solved only because tests had been deleted. It took tests the agent couldn't touch to show which fixes were real. Run the same task set again whenever the agent changes.",
      ),
    ],
    callout: {
      kind: 'tip',
      text: T(
        '이 강의의 마지막 레슨이에요. 다음 말을 고르는 모델 하나에서 시작해, 모델 주변에 무엇을 갖추고 어떻게 평가하는지까지 배웠어요. 이제 맡기고 싶은 일 하나를 골라 요구 사항 세 가지를 숫자로 적고, 가장 작은 설계부터 만들어 평가해 보세요.',
        "This is the last lesson of the course. It started with a model picking the next word and ended with what to put around that model and how to measure it. Now pick one job you'd like to hand over, write three requirements as numbers, then build the smallest design you can and measure it.",
      ),
    },
    changes: [
      T('- 숨겨 둔 테스트와 그 선', '- Hidden tests and their line'),
      T('+ 개발자, 고객이 쓰는 코드(넓은 화면에서만), 선: 변경 사항 · 반영(넓은 화면에서만)', '+ Developer, live code (wide screens only), lines: changes · merge (wide screens only)'),
      T('+ 환불 기간 과제의 루프', '+ The return window loop'),
      T('- 표: 요구 사항과 현재 값', '- Table: needed and now'),
      T('+ 표: 코딩 에이전트의 설계', '+ Table: the coding agent'),
    ],
    metrics: chips({ rate: LOCKED.rate, spent: LOCKED.tokens, people: PEOPLE }),
    scene: { entities: stage({ recap: recapCard }), ...story },
  },
]

export const codingAgent: Lesson = {
  id: 'coding-agent',
  title: T('코딩 에이전트 설계', 'Designing a coding agent'),
  summary: T(
    '코드를 고치는 에이전트를 설계해요. 복사본에서만 고치게 하고, 토큰을 줄이고, 에이전트가 고칠 수 없는 테스트로 평가해요.',
    "Build a code-fixing agent with a sandbox, fewer tokens and tests it can't change.",
  ),
  minutes: 10,
  level: 'advanced',
  track: 'builder',
  metrics: [
    { id: 'rate', label: T('과제 성공률', 'Tasks solved'), icon: 'kept' },
    { id: 'tokens', label: T('과제당 토큰', 'Tokens per task'), icon: 'pile' },
    { id: 'people', label: T('사람 개입', 'Human steps'), icon: 'user' },
  ],
  legend: ['call', 'result', 'chunk', 'bad'],
  legendNames: { call: T('도구 호출', 'Tool call'), result: T('테스트 통과', 'Tests passed'), chunk: T('변경 사항', 'Changes'), bad: T('테스트 실패', 'Tests failed') },
  goals: [
    { text: T('코드를 고치는 루프에 멈추는 조건이 두 가지 필요한 이유를 말할 수 있어요', 'Explain why the edit loop needs two ways to stop'), step: 2 },
    { text: T('샌드박스에 무엇을 넣고 무엇을 뺄지 정할 수 있어요', 'Decide what goes into a sandbox and what stays out'), step: 3 },
    { text: T('왕복마다 토큰이 불어나는 이유와 줄이는 방법 두 가지를 말할 수 있어요', 'Say why tokens grow with each round trip and name two ways to cut them'), step: 5 },
    { text: T('통과한 테스트만 세면 안 되는 이유와 대처 방법을 설명할 수 있어요', "Explain why counting passed tests isn't enough, and what to do about it"), step: 7 },
    { text: T('되돌릴 수 있는 일인지에 따라 에이전트의 권한을 정할 수 있어요', "Set an agent's permissions by what can be undone"), step: 8 },
  ],
  steps,
}

/** 테스트에서 본문과 그림의 숫자와 비교하는 값 */
export const LESSON_40 = { PLAIN, PICKED, CLEARED, LOCKED, PEOPLE, FLIPPED, NARROW, RECOVERED, STORY_PLAIN, STORY_CLEARED }
