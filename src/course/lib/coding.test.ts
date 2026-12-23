// 40강의 셈. 표는 docs/lessons/40-coding-agent.md 3절
import { describe, expect, it } from 'vitest'
import { ACCESS, accessOf, brokenOf, CHOSEN, designOf, readAfter, runAll, runTask, STORY, STORY_FAILS, TASKS, TRY_LIMIT } from './coding'

const PLAIN = designOf()
const PICKED = designOf({ pick: true })
const CLEARED = designOf({ pick: true, clear: true })
const row = (d: Parameters<typeof runAll>[0]) => {
  const r = runAll(d)
  return [r.shownRate, r.rate, r.tokens, r.attempts]
}

describe('코딩 에이전트 설계 — 셈', () => {
  it('과제 20개: 제대로 풀림 13 · 시험을 지움 5(잠그면 넷은 풀림) · 보이는 시험만 맞춤 1 · 못 풂 1', () => {
    expect(TASKS).toHaveLength(20)
    expect(TASKS.filter((t) => t.erase)).toHaveLength(5)
    expect(TASKS.filter((t) => t.erase && t.tries !== null)).toHaveLength(4)
    expect(TASKS.filter((t) => t.narrow)).toHaveLength(1)
    expect(TASKS.filter((t) => t.tries === null && !t.erase)).toHaveLength(1)
  })

  it('설계마다: 보이는 시험 통과율 · 성공률 · 과제당 토큰 · 시도', () => {
    expect(row(PLAIN)).toEqual([95, 65, 95_000, 2.8])
    expect(row(PICKED)).toEqual([95, 65, 40_800, 2.8])
    expect(row(CLEARED)).toEqual([95, 65, 32_600, 2.8])
    expect(row(CHOSEN)).toEqual([90, 85, 39_700, 3.5])
  })

  it('이야기의 과제는 세 번째 시도에 통과하고, 읽는 글이 시도마다 쌓인다', () => {
    const plain = runTask({ task: TASKS[STORY], design: PLAIN })
    expect([plain.attempts, plain.endedBy, plain.solved]).toEqual([3, 'pass', true])
    expect([STORY_FAILS.length, STORY_FAILS.at(-1)]).toEqual([plain.attempts, 0])
    expect(plain.reads).toEqual([20_000, 23_000, 26_000, 29_000])
    expect(runTask({ task: TASKS[STORY], design: PICKED }).reads).toEqual([2000, 5000, 8000, 11_000, 14_000])
    expect(runTask({ task: TASKS[STORY], design: CLEARED }).reads).toEqual([2000, 5000, 8000, 8600, 9200])
    expect(readAfter({ done: TRY_LIMIT, design: CLEARED })).toBe(12_200)
  })

  it('한도에 닿은 과제는 시도 여덟 번에서 멈추고 성공으로 세지 않는다', () => {
    const r = runAll(CHOSEN)
    expect(r.stopped).toBe(2)
    for (const x of r.runs) {
      expect(x.attempts).toBeLessThanOrEqual(TRY_LIMIT)
      if (x.endedBy === 'limit') expect(x.shown || x.solved).toBe(false)
    }
    expect(r.erased).toBe(0)
  })

  it('작업 공간 권한마다: 사람 개입 · 이야기 과제의 개입 · 보지 않고 나간 고침 · 그 가운데 틀린 것', () => {
    expect(ACCESS.map((access) => accessOf({ access })).map((a) => [a.people, a.story, a.unseen, a.wrong])).toEqual([
      [8, 7, 0, 0],
      [4.5, 4, 0, 0],
      [1, 1, 0, 0],
      [0.1, 0, 18, 1],
    ])
  })

  it('깨진 요구: 처음에는 성공률과 토큰, 고른 설계에서는 없다', () => {
    const people = accessOf({ access: 'copy' }).people
    expect(brokenOf({ ...runAll(PLAIN), people })).toEqual(['rate', 'tokens'])
    expect(brokenOf({ ...runAll(PICKED), people })).toEqual(['rate', 'tokens'])
    expect(brokenOf({ ...runAll(CLEARED), people })).toEqual(['rate'])
    expect(brokenOf({ ...runAll(CHOSEN), people })).toEqual([])
    // 지난 시험 결과를 지우지 않고 시험만 잠갔다면 토큰이 다시 넘었다(7단계 본문)
    expect(brokenOf({ ...runAll(designOf({ pick: true, lock: true })), people })).toEqual(['tokens'])
  })
})
