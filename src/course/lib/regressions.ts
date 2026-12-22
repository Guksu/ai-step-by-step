// 29강 — 회귀와 실패 읽기. 숫자는 견본이고 설계(docs/lessons/29-regressions.md) 3절의 표에서 온다.
// 처음 결과는 27강의 문항에서, 나머지는 바뀐 번호에서 나온다 — 판 · 칩 · 표 · 본문이 서로 어긋날 수 없게.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import type { Text } from '../../engine/types'
import { WHY_NAME } from './checking'
import { ITEMS, passRate } from './evals'
import { T } from './text'

/** 세 번 돌린 때: 처음 · 규칙 두 줄을 더한 뒤 · 둘째 줄을 고친 뒤 */
export const RUNS = ['first', 'added', 'fixed'] as const
export type Run = (typeof RUNS)[number]

/** 처음과 결과가 다른 문항의 번호(1부터) */
export const CHANGED: Record<Run, number[]> = { first: [], added: [5, 10, 12, 13, 19, 20], fixed: [10, 19, 20] }
const FIRST = ITEMS.map((x) => x.pass)
const runOf = (changed: number[]) => FIRST.map((p, i) => (changed.includes(i + 1) ? !p : p))
export const RESULTS: Record<Run, boolean[]> = { first: runOf(CHANGED.first), added: runOf(CHANGED.added), fixed: runOf(CHANGED.fixed) }

export const rateOf = (results: boolean[]) => passRate(results.map((pass) => ({ pass })))
export const failedOf = (results: boolean[]) => results.flatMap((p, i) => (p ? [] : [i + 1]))
/** 같은 번호끼리 견준다: 새로 통과한 번호 · 새로 실패한 번호 */
export const compare = ({ before, after }: { before: boolean[]; after: boolean[] }) => ({
  gained: after.flatMap((p, i) => (p && !before[i] ? [i + 1] : [])),
  broke: after.flatMap((p, i) => (!p && before[i] ? [i + 1] : [])),
})

/** 처음의 실패 여섯을 까닭별로. "지어냄 · 셈"은 14강의 이름 그대로 */
export const CAUSES: { label: Text; items: number[] }[] = [
  { label: T('규칙에 없음', 'No rule for it'), items: [10, 19, 20] },
  { label: WHY_NAME.madeUp, items: [14] },
  { label: WHY_NAME.math, items: [5] },
  { label: T('빠뜨린 부탁', 'Missed request'), items: [9] },
]

/** 바뀐 문항마다 규칙을 더하기 전과 뒤로 다시 물은 횟수 */
export const ASK_AGAIN = 5
const all = (p: boolean) => Array.from({ length: ASK_AGAIN }, () => p)
const o = true
const x = false
export const RERUNS: Record<number, { before: boolean[]; after: boolean[] }> = {
  5: { before: [x, o, x, o, x], after: [o, x, x, x, o] },
  10: { before: all(x), after: all(o) },
  12: { before: all(o), after: all(x) },
  13: { before: all(o), after: all(x) },
  19: { before: all(x), after: all(o) },
  20: { before: all(x), after: all(o) },
}
const passes = (r: boolean[]) => r.filter(Boolean).length
/** 전과 뒤에 통과한 수가 같은 문항 — 규칙과 상관없이 흔들린 것이다 */
export const WOBBLY = Object.entries(RERUNS).flatMap(([n, r]) => (passes(r.before) === passes(r.after) ? [Number(n)] : []))
/** 흔들린 문항을 뺀, 처음과 견준 결과(7단계부터 칩이 쓴다) */
const settled = (ns: number[]) => ns.filter((n) => !WOBBLY.includes(n))
const netOf = (run: Run) => {
  const c = compare({ before: RESULTS.first, after: RESULTS[run] })
  return { gained: settled(c.gained), broke: settled(c.broke) }
}
export const NET: Record<Run, { gained: number[]; broke: number[] }> = { first: netOf('first'), added: netOf('added'), fixed: netOf('fixed') }

/** 대화 기록 1,000개에서 센, 결과가 바뀌는 종류의 대화 수(견본). 나아지는지는 이어진 문항의 결과가 정한다 */
export const MONTH = [
  { label: T('내 주문 위치', 'My order status'), items: [12], chats: 150 },
  { label: T('받는 곳 바꾸기', 'Address change'), items: [13], chats: 50 },
  { label: T('모호한 말', 'Vague request'), items: [10], chats: 20 },
  { label: T('다른 사람의 주문', "Others' orders"), items: [19, 20], chats: 10 },
].map((m) => ({ ...m, better: m.items.every((n) => NET.added.gained.includes(n)) }))
export const monthSum = (better: boolean) => MONTH.filter((m) => m.better === better).reduce((n, m) => n + m.chats, 0)

/** 통과할 가능성이 p인 문항을 두 번 돌릴 때 결과가 달라질 가능성(%): 2p(1 − p) */
export const flipChance = (p: number) => Math.round(2 * p * (1 - p) * 100)
