// 23강의 수(설계 docs/lessons/23-structured-output.md 3 · 4절). 토큰 수 · 띠의 합 · 읽는 양 · 기다림 · 판의 칸과 칩의 셈을 표와 견준다
import { describe, expect, it } from 'vitest'
import { FIRST_WAIT, WRITE_SPEED } from './shop'
import {
  boardOf,
  CHECK_S,
  CHECK_TEXT,
  FORM,
  filedOf,
  MAX_RETRIES,
  readsOf,
  REQUESTS,
  REQUESTS_TABLE,
  retriesOf,
  STAGES,
  stripTotalOf,
  TOKENS,
  waitOf,
  wrongOf,
} from './structured'

describe('23강 — 구조화 출력의 수', () => {
  it('토큰 수 · 상수(두 언어 같다)', () => {
    expect(TOKENS).toEqual({ tag: 3, notes: 200, ask: 20, format: 20, schema: 60, message: 40, prose: 40, form: 30, check: 20 })
    expect(REQUESTS).toBe(20)
    expect(MAX_RETRIES).toBe(2)
    expect(CHECK_S).toBe(0)
    expect([FIRST_WAIT, WRITE_SPEED]).toEqual([0.4, 50])
  })

  it('띠의 합(이름표 포함): 309 · 319 · 359 · 415', () => {
    expect(stripTotalOf({ stage: 'prose' })).toBe(309)
    expect(stripTotalOf({ stage: 'words' })).toBe(319)
    expect(stripTotalOf({ stage: 'schema' })).toBe(359)
    expect(stripTotalOf({ stage: 'shown' })).toBe(359)
    expect(stripTotalOf({ stage: 'checked' })).toBe(415)
    expect(stripTotalOf({ stage: 'unknown' })).toBe(359)
  })

  it('모델이 읽는 양: 처음 329 → 다시 묻기 1번째 385 → 2번째 441, 하루 다시 묻기 3번이 더한 양 1,211', () => {
    expect(readsOf({ retries: 0 })).toEqual([329])
    expect(readsOf({ retries: 1 })).toEqual([329, 385])
    expect(readsOf({ retries: 2 })).toEqual([329, 385, 441])
    const extra = [...readsOf({ retries: 1 }).slice(1), ...readsOf({ retries: 2 }).slice(1)].reduce((a, b) => a + b, 0)
    expect(extra).toBe(1211)
  })

  it('기다림: 정리한 글 1.2초 · 신청서 1.0초 · 다시 묻기 1번 2.0초 · 2번 3.0초', () => {
    expect(waitOf({ retries: 0, prose: true })).toBe(1.2)
    expect(waitOf({ retries: 0 })).toBe(1)
    expect(waitOf({ retries: 1 })).toBe(2)
    expect(waitOf({ retries: 2 })).toBe(3)
  })

  it('문의 20개: 결과가 다른 칸은 4 · 9 · 17(꼴) · 12 · 14(값)', () => {
    expect(REQUESTS_TABLE).toHaveLength(20)
    expect(REQUESTS_TABLE.map((r) => r.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(REQUESTS_TABLE.filter((r) => r.broken).map((r) => r.id)).toEqual([4, 9, 17])
    expect(REQUESTS_TABLE.filter((r) => r.wrong).map((r) => [r.id, r.wrong])).toEqual([
      [12, 'madeUp'],
      [14, 'swapped'],
    ])
  })

  it('판: 단계마다 칸의 결과', () => {
    const where = ({ stage, result }: { stage: (typeof STAGES)[number]; result: string }) =>
      boardOf({ stage })
        .map((r, i) => (r === result ? i + 1 : 0))
        .filter(Boolean)
    expect(where({ stage: 'prose', result: 'off' })).toHaveLength(20)
    expect(where({ stage: 'words', result: 'off' })).toEqual([4, 9, 17])
    expect(where({ stage: 'schema', result: 'grounded' })).toHaveLength(20)
    expect(where({ stage: 'shown', result: 'made-up' })).toEqual([12, 14])
    expect(where({ stage: 'checked', result: 'unknown' })).toEqual([12])
    expect(where({ stage: 'checked', result: 'grounded' })).toHaveLength(19)
    expect(where({ stage: 'unknown', result: 'grounded' })).toHaveLength(20)
  })

  it('칩의 셈: 넣은 신청서 · 틀린 값 · 다시 묻기', () => {
    expect(STAGES.map((stage) => filedOf({ stage }))).toEqual([0, 17, 20, 20, 19, 20])
    expect(STAGES.map((stage) => wrongOf({ stage }))).toEqual([0, 0, 0, 2, 0, 0])
    expect(STAGES.map((stage) => retriesOf({ stage }))).toEqual([0, 0, 0, 0, 3, 1])
  })

  it('신청서의 칸 이름은 두 언어 같은 식별자, 검사 결과 글은 14번의 두 사이즈를 말한다', () => {
    expect(FORM.fields.map((f) => f.name)).toEqual(['order_id', 'item', 'size_now', 'size_new'])
    expect(FORM.r14.wrong.size_now).toBe('280')
    expect(FORM.r14.right.size_now).toBe('275')
    expect(CHECK_TEXT.ko).toContain('280')
    expect(CHECK_TEXT.ko).toContain('275')
    expect(CHECK_TEXT.en).toContain('275')
    expect(FORM.r12.madeUp).toBe('51280')
  })
})
