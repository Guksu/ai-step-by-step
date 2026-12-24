// 28강: 채점 방법. 숫자는 예시이고 설계(docs/lessons/28-grading.md) 3절의 표에서 온다.
// 27강의 문항 20개를 그대로 쓴다. 운영자의 채점이 기준이고, 규칙과 채점 모델은 "운영자와 다르게 매긴 번호"만 적는다.
// 통과 수, 일치율, 찾은 실패, 갈린 문항이 서로 어긋나지 않도록 모두 이 두 목록에서 계산한다.
import { ITEMS } from './evals'

export const GRADERS = ['rule', 'model', 'person'] as const
export type Grader = (typeof GRADERS)[number]
/** 섞기(mix): 규칙과 모델이 모두 매기고, 둘이 갈린 답과 표본만 운영자가 읽는다 */
export const METHODS = [...GRADERS, 'mix'] as const
export type Method = (typeof METHODS)[number]

/** 운영자와 다르게 매긴 문항의 번호(1부터). 10번은 규칙과 모델이 똑같이 틀렸다 */
export const DIFFERS: Record<'rule' | 'model', number[]> = { rule: [3, 8, 10, 12, 17], model: [5, 10, 19] }
/** 섞기에서 규칙과 모델이 같게 매긴 답 가운데 운영자가 읽는 표본. 10번은 들어 있지 않다 */
export const SAMPLE_ITEMS = [2, 11, 14]

const numbers = ITEMS.map((_, i) => i + 1)
const person = ITEMS.map((x) => x.pass)
const gradeBy = (g: 'rule' | 'model') => person.map((p, i) => (DIFFERS[g].includes(i + 1) ? !p : p))
const rule = gradeBy('rule')
const model = gradeBy('model')

/** 규칙과 모델의 결과가 서로 갈린 문항. 섞기에서 운영자가 읽는 답이다 */
export const SPLIT_ITEMS = numbers.filter((n) => rule[n - 1] !== model[n - 1])
/** 셋 가운데 하나라도 다르게 매긴 문항(6단계의 판) */
export const UNEVEN_ITEMS = numbers.filter((n) => new Set([rule[n - 1], model[n - 1], person[n - 1]]).size > 1)
/** 섞기에서 운영자가 읽는 답의 수 */
export const READ_COUNT = SPLIT_ITEMS.length + SAMPLE_ITEMS.length

/** 채점자(방법)마다 문항 20개의 통과 여부 */
export const GRADES: Record<Method, boolean[]> = {
  rule,
  model,
  person,
  mix: rule.map((r, i) => (SPLIT_ITEMS.includes(i + 1) || SAMPLE_ITEMS.includes(i + 1) ? person[i] : r)),
}

const pct = ({ part, of }: { part: number; of: number }) => Math.round((part / of) * 100)
/** 일치율(%): 운영자와 같게 매긴 비율 */
export const agreementOf = (grades: boolean[]) => pct({ part: grades.filter((g, i) => g === person[i]).length, of: person.length })
/** 운영자가 실패로 매긴 문항 가운데 이 채점자도 실패로 매긴 수 */
export const foundOf = (grades: boolean[]) => grades.filter((g, i) => !g && !person[i]).length
export const passCount = (grades: boolean[]) => grades.filter(Boolean).length
/** 운영자와 다르게 매긴 번호 */
export const differsOf = (grades: boolean[]) => numbers.filter((n) => grades[n - 1] !== person[n - 1])
/** 읽지 않고 모두 통과로 매긴 채점(7단계의 비교 대상) */
export const ALL_PASS = person.map(() => true)

// ── 시간과 비용(예시) ─────────────────────────────────────

const SECONDS_EACH = { model: 3, person: 60 }
const RULE_SECONDS = 1
/** 운영자가 한 시간에 받는 돈, 채점 모델이 답 1,000개를 매기는 요금(예시 달러) */
const HOURLY = 18
const MODEL_COST = 5
export const COST_BASE = 1000

const personSeconds = (n: number) => n * SECONDS_EACH.person
const personCost = (n: number) => (personSeconds(n) / 3600) * HOURLY
/** 문항 20개를 매기는 데 걸린 초. 섞기에서는 모델이 다 매긴 뒤 운영자가 읽는다(규칙의 1초는 모델이 도는 동안 지나간다) */
export const SECONDS: Record<Method, number> = {
  rule: RULE_SECONDS,
  model: ITEMS.length * SECONDS_EACH.model,
  person: personSeconds(ITEMS.length),
  mix: ITEMS.length * SECONDS_EACH.model + personSeconds(READ_COUNT),
}
/** 답 1,000개를 매기는 비용(예시 달러) */
export const COST: Record<Method, number> = {
  rule: 0,
  model: MODEL_COST,
  person: personCost(COST_BASE),
  mix: MODEL_COST + personCost((COST_BASE * READ_COUNT) / ITEMS.length),
}
/** 운영자가 답 1,000개를 읽는 시간(반올림) */
export const PERSON_HOURS = Math.round(personSeconds(COST_BASE) / 3600)
