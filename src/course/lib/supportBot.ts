// 38강 — 고객 응대 챗봇 설계. 숫자는 견본이고 설계(docs/lessons/38-support-bot.md) 3절의 표에서 온다.
// 15 · 18강의 한 주(문의 200개)를 하나씩 넘기는 기준에 통과시켜, 챗봇에서 끝난 것 · 상담원에게 넘긴 것 · 다시 물어온 것을 센다.
// 이 파일은 lib/index.ts로 내보내지 않는다(이 레슨만 쓴다)
import type { Text } from '../../engine/types'
import { LIMIT, weekOf } from './guardrails'
import { DAYS, NOW, QUESTIONS } from './napkin'
import { WEEK } from './tools'
import { CHECK_MINUTES, WEEK_CALLS } from './trust'

// ── 한 주의 문의 ──────────────────────────────────────────

/** 갈래: 쇼핑몰 안내로 답할 것 · 주문을 봐야 할 것 · 사람이 필요한 것 */
export type Kind = 'notes' | 'order' | 'person'
/**
 * signal: 코드가 볼 수 있는 넘기는 신호. slow: 첫 답에 고객이 그게 아니라고 했지만 두 번째에 풀린 문의.
 * wrong: 대화는 멀쩡히 끝났지만 답이 틀려 고객이 다시 묻는 문의 — 어느 신호에도 걸리지 않는다
 */
export type Signal = 'asked' | 'limit' | 'noNotes' | 'twice'
export type Inquiry = { kind: Kind; signal?: Signal; slow?: true; wrong?: true }

const many = (count: number, inquiry: Inquiry) => Array.from({ length: count }, () => inquiry)
/** 고객이 처음부터 사람을 찾은 문의 */
export const ASKED = 11
/** 환불 한도를 넘어 상담원이 보는 것(36강의 하루 합 60달러) */
const OVER_LIMIT = weekOf({ mine: true, limit: LIMIT, daily: true }).check
const PERSON = ASKED + OVER_LIMIT
const NOTES = WEEK_CALLS.asked - WEEK.orders - PERSON
const [STUCK_EACH, SLOW_EACH, WRONG_EACH] = [10, 20, 5]
const botKind = ({ kind, count, signal }: { kind: Kind; count: number; signal: Signal }): Inquiry[] => [
  ...many(count - STUCK_EACH - SLOW_EACH - WRONG_EACH, { kind }),
  ...many(SLOW_EACH, { kind, slow: true }),
  ...many(WRONG_EACH, { kind, wrong: true }),
  ...many(STUCK_EACH, { kind, signal }),
]
export const WEEKLY: Inquiry[] = [
  ...botKind({ kind: 'notes', count: NOTES, signal: 'noNotes' }),
  ...botKind({ kind: 'order', count: WEEK.orders, signal: 'twice' }),
  ...many(OVER_LIMIT, { kind: 'person', signal: 'limit' }),
  ...many(ASKED, { kind: 'person', signal: 'asked' }),
]
const countOf = (test: (q: Inquiry) => boolean) => WEEKLY.filter(test).length
export const KINDS: Record<Kind, number> = { notes: countOf((q) => q.kind === 'notes'), order: countOf((q) => q.kind === 'order'), person: countOf((q) => q.kind === 'person') }
export const SIGNALS: Record<Signal, number> = {
  asked: countOf((q) => q.signal === 'asked'),
  limit: countOf((q) => q.signal === 'limit'),
  noNotes: countOf((q) => q.signal === 'noNotes'),
  twice: countOf((q) => q.signal === 'twice'),
}
/** 챗봇이 풀지 못하고 붙들고 있던 문의(5단계)와, 그 가운데 모델이 "자신 있어요"라고 적은 것(견본) */
export const STUCK = SIGNALS.noNotes + SIGNALS.twice
export const SURE = 16

// ── 비용 ──────────────────────────────────────────────────

/** 상담원 한 시간의 비용(달러, 견본) */
export const HOUR_COST = 50
/** 쪽지 없이 대화 도중에 넘어온 문의와 다시 물어온 문의는 처음부터 다시 봐야 해서 두 배가 든다(견본) */
export const LONG_MINUTES = CHECK_MINUTES * 2
export const costOfMinutes = (minutes: number) => (minutes * HOUR_COST) / 60
/** 모델을 부르는 비용(문의 200개, 30강의 요금). 1달러가 안 돼 건당 비용에 넣지 않는다 */
export const MODEL_COST = (NOW.cost / (QUESTIONS * DAYS)) * WEEKLY.length

/** 1단계의 요구 */
export const TARGET = { solved: 80, handed: 20, cost: 3 } as const

// ── 한 주를 돌리기 ────────────────────────────────────────

/** asked: 고객이 찾을 때만. signals: 신호 넷. first: 한 번만 막혀도(첫 답에 고객이 그게 아니라고 하면). 환불 한도는 36강의 가드레일이라 어느 기준에서나 넘어간다 */
export type Rule = 'asked' | 'signals' | 'first'
export const RULES = ['asked', 'signals', 'first'] as const satisfies readonly Rule[]

const isHanded = ({ q, rule, parts }: { q: Inquiry; rule: Rule; parts: Kind[] }) => {
  if (!parts.includes(q.kind)) return true
  if (rule === 'asked' || (!q.signal && !q.slow)) return false
  return !!q.signal || rule === 'first'
}

export type Week = {
  handed: number
  /** 챗봇에서 대화가 끝난 것(갈래마다) */
  ended: { notes: number; order: number }
  /** 끝난 줄 알았지만 다시 물어온 것 */
  back: number
  hours: number
  money: number
  /** % */
  solvedShare: number
  handedShare: number
  /** 문의 하나에 드는 상담원 비용(달러) */
  cost: number
}

/** parts: 붙인 부품이 받는 갈래(사람이 필요한 것은 늘 상담원에게). note: 넘길 때 쪽지를 함께 보내나. back: 다시 물어온 것까지 세나 */
export const runWeek = ({ rule, note = true, back = true, parts = ['notes', 'order'] }: { rule: Rule; note?: boolean; back?: boolean; parts?: Kind[] }): Week => {
  const ended = { notes: 0, order: 0 }
  let [handed, returned, minutes] = [0, 0, 0]
  for (const q of WEEKLY) {
    if (isHanded({ q, rule, parts })) {
      handed += 1
      // 챗봇이 받아 풀어 보다가 넘긴 것만 쪽지의 덕을 본다. 첫마디에 넘어간 것은 처음부터 12분이다
      minutes += parts.includes(q.kind) && !note ? LONG_MINUTES : CHECK_MINUTES
    } else {
      ended[q.kind as 'notes' | 'order'] += 1
      if (back && (q.wrong || q.signal)) {
        returned += 1
        minutes += LONG_MINUTES
      }
    }
  }
  const n = WEEKLY.length
  const money = costOfMinutes(minutes)
  return {
    handed,
    ended,
    back: returned,
    hours: minutes / 60,
    money,
    solvedShare: ((n - handed - returned) * 100) / n,
    handedShare: (handed * 100) / n,
    cost: money / n,
  }
}
/** 1 · 2단계: 챗봇이 없어 모두 상담원이 받는 한 주 */
export const ALL_STAFF = runWeek({ rule: 'asked', parts: [] })

// ── 점 ────────────────────────────────────────────────────

/** 그림의 점 하나가 문의 몇 개인가 */
export const DOT = 10
export const dotsOf = (w: Week) => ({ notes: w.ended.notes / DOT, order: w.ended.order / DOT, staff: w.handed / DOT, back: w.back / DOT })

// ── 글 ────────────────────────────────────────────────────

const t = (ko: string, en: string): Text => ({ ko, en })
/** 6단계: 상담원에게 함께 보내는 쪽지. 하나를 물어 챗봇이 두 번 못 푼 문의 */
export const NOTE = {
  want: t('원하는 것: 두 짝 다 왼발이 왔으니 오른발을 보내 주세요.', 'Wants: got two left shoes, needs a right one.'),
  done: t('한 일: 주문 조회 2번, 안내 찾기 1번.', 'Done: 2 order lookups, 1 notes search.'),
  why: t('넘긴 까닭: 두 번 못 풂.', 'Why: not solved in two tries.'),
}
export const NOTE_TEXT = t([NOTE.want.ko, NOTE.done.ko, NOTE.why.ko].join('\n'), [NOTE.want.en, NOTE.done.en, NOTE.why.en].join('\n'))
