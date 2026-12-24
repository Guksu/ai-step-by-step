// 40강: 코딩 에이전트 설계. 숫자는 예시이고 설계(docs/lessons/40-coding-agent.md) 3절의 표에서 온다.
// 과제 20개를 하나씩 루프에 넣어 돌린다. 고치고 테스트를 돌리는 한 번이 "시도"이고, 테스트를 모두 통과하거나 한도에 걸리면 멈춘다.
// 테스트를 잠그면 시도가 늘어 토큰도 느는 것처럼 하나를 고치면 다른 값도 함께 바뀌므로, 성공률, 토큰, 사람 개입을 모두 같은 함수(runAll)로 계산한다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)

// ── 요구 사항 ─────────────────────────────────────────────

/** 과제 성공률(% 이상), 과제당 토큰(까지), 사람 개입(과제마다 몇 번까지) */
export const NEED = { rate: 80, tokens: 40_000, people: 1 } as const
export type Need = keyof typeof NEED

// ── 과제 ──────────────────────────────────────────────────

/**
 * 과제가 해결되는 방식. tries: 제대로 고쳐서 테스트를 통과할 때까지의 시도 수(null이면 한도 안에 해결하지 못한다).
 * erase: 테스트 파일을 고칠 수 있으면 이 시도에서 실패하는 테스트를 지워 통과한다.
 * narrow: 보이는 테스트에만 맞춘 수정이라 숨겨 둔 테스트는 통과하지 못한다
 */
export type Task = { tries: number | null; erase?: number; narrow?: true }

/** 두 번 실패한 뒤 세 번째 시도에서 실패하는 테스트를 지운다 */
const ERASE_AT = 3
const fix = (tries: number): Task => ({ tries })
const erase = (tries: number | null): Task => ({ tries, erase: ERASE_AT })
const STUCK: Task = { tries: null }
export const TASKS: Task[] = [
  fix(1), fix(3), erase(5), fix(2), fix(1), fix(2), STUCK, fix(4), fix(1), erase(5),
  fix(2), erase(6), { tries: 3, narrow: true }, fix(2), erase(5), fix(1), fix(5), fix(3), erase(null), fix(3),
]
/** 그림이 따라가는 과제("환불 기간의 마지막 날")의 자리: 세 번째 시도에 통과한다 */
export const STORY = 1
/** 그 과제의 시도마다 실패한 테스트의 수(마지막은 모두 통과) */
export const STORY_FAILS = [3, 1, 0]

/** 시도 한도 */
export const TRY_LIMIT = 8

// ── 토큰 ──────────────────────────────────────────────────

/** rules: 규칙, 도구 설명, 과제. code: 챗봇 코드 전부. files: 과제에 필요한 파일만. test: 테스트 결과 전부, kept: 지운 뒤 남기는 실패한 테스트의 이름 */
export const SIZES = { rules: 2000, code: 18_000, files: 3000, edit: 500, test: 2500, kept: 100, note: 200 } as const

/** pick: 필요한 파일만 찾아 읽는다. clear: 지난 테스트 결과를 지운다. lock: 테스트 파일을 고치지 못한다 */
export type Design = { pick: boolean; clear: boolean; lock: boolean }
export const designOf = (d: Partial<Design> = {}): Design => ({ pick: false, clear: false, lock: false, ...d })

/** 시도를 done번 한 뒤 모델이 다시 읽는 글 */
export const readAfter = ({ done, design }: { done: number; design: Design }) => {
  const base = SIZES.rules + (design.pick ? SIZES.files : SIZES.code)
  if (!done) return base
  const results = design.clear ? SIZES.test + (done - 1) * SIZES.kept : done * SIZES.test
  return base + done * SIZES.edit + results
}

// ── 돌리기 ────────────────────────────────────────────────

export type TaskRun = {
  attempts: number
  /** 모델을 호출할 때마다 읽은 글. 필요한 파일만 읽을 때는 맨 앞에 파일을 찾는 호출이 하나 있다 */
  reads: number[]
  tokens: number
  endedBy: 'pass' | 'limit'
  erased: boolean
  /** shown은 샌드박스에서 돌린 테스트를 통과했는지, solved는 숨겨 둔 테스트까지 통과했는지를 나타낸다 */
  shown: boolean
  solved: boolean
}
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

export const runTask = ({ task, design }: { task: Task; design: Design }): TaskRun => {
  const erased = !design.lock && task.erase !== undefined && (task.tries === null || task.erase < task.tries)
  const passAt = erased ? task.erase! : task.tries
  const passed = passAt !== null && passAt <= TRY_LIMIT
  const attempts = passed ? passAt : TRY_LIMIT
  // 통과하면 한 번 더 읽고 무엇을 고쳤는지 적는다. 한도에 걸리면 프로그램이 거기서 멈춘다
  const calls = passed ? attempts + 1 : attempts
  const reads = [...(design.pick ? [SIZES.rules] : []), ...Array.from({ length: calls }, (_, done) => readAfter({ done, design }))]
  const written = attempts * SIZES.edit + (passed ? SIZES.note : 0)
  return { attempts, reads, tokens: sum(reads) + written, endedBy: passed ? 'pass' : 'limit', erased, shown: passed, solved: passed && !erased && !task.narrow }
}

export type Result = { runs: TaskRun[]; shown: number; solved: number; shownRate: number; rate: number; tokens: number; attempts: number; stopped: number; erased: number }
const pct = (n: number) => (n / TASKS.length) * 100

export const runAll = (design: Design): Result => {
  const runs = TASKS.map((task) => runTask({ task, design }))
  const count = (f: (r: TaskRun) => boolean) => runs.filter(f).length
  const shown = count((r) => r.shown)
  const solved = count((r) => r.solved)
  return {
    runs,
    shown,
    solved,
    shownRate: pct(shown),
    rate: pct(solved),
    // 본문과 칩에 같은 숫자를 쓰도록 100토큰 단위로 반올림한다
    tokens: Math.round(sum(runs.map((r) => r.tokens)) / TASKS.length / 100) * 100,
    attempts: sum(runs.map((r) => r.attempts)) / TASKS.length,
    stopped: count((r) => r.endedBy === 'limit'),
    erased: count((r) => r.erased),
  }
}

/** 7단계부터의 설계 */
export const CHOSEN = designOf({ pick: true, clear: true, lock: true })

// ── 샌드박스 권한 ────────────────────────────────────────

export const ACCESS = ['read', 'ask', 'copy', 'live'] as const
export type Access = (typeof ACCESS)[number]

/** 과제 하나에 사람이 개입하는 횟수. read: 고치고 테스트를 돌리는 일을 사람이 한다. ask: 시도마다 한 번 확인한다. 둘 다 마지막에 결과를 한 번 더 본다 */
const peopleOf = ({ access, run }: { access: Access; run: TaskRun }) => {
  if (access === 'read') return run.attempts * 2 + 1
  if (access === 'ask') return run.attempts + 1
  if (access === 'copy') return 1
  // 바로 반영하면 한도에 걸려 멈춘 과제만 사람에게 온다
  return run.endedBy === 'limit' ? 1 : 0
}
export const accessOf = ({ access, design = CHOSEN }: { access: Access; design?: Design }) => {
  const { runs } = runAll(design)
  const unseen = access === 'live' ? runs.filter((r) => r.shown) : []
  return {
    people: Math.round((sum(runs.map((run) => peopleOf({ access, run }))) / runs.length) * 10) / 10,
    story: peopleOf({ access, run: runs[STORY] }),
    /** 사람이 확인하지 않은 채 고객에게 나간 수정과, 그 가운데 잘못된 것 */
    unseen: unseen.length,
    wrong: unseen.filter((r) => !r.solved).length,
  }
}

/** 지키지 못한 요구 사항 */
export const brokenOf = (r: { rate: number; tokens: number; people: number }): Need[] => [
  ...(r.rate < NEED.rate ? (['rate'] as const) : []),
  ...(r.tokens > NEED.tokens ? (['tokens'] as const) : []),
  ...(r.people > NEED.people ? (['people'] as const) : []),
]
