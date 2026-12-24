// 31강의 숫자. 표는 docs/lessons/31-streaming.md 3절. 1강, 15강과 이어지는 수가 어긋나지 않는지도 본다
import { describe, expect, it } from 'vitest'
import { ANSWER_LENGTHS } from './shop'
import { CUT, LENGTH_STEPS, LONG, READ_SPEED, showAt, SPEED_RATIO, STOP, tokensBy, TOOL_TRIP } from './streaming'
import { CASES, firstWordsOf, waitOf } from './tools'

describe('스트리밍: 숫자', () => {
  it('긴 답 430토큰: 한꺼번에 보내면 9.0초, 스트리밍하면 0.4초. 전체는 같다', () => {
    expect(LONG).toBe(430)
    expect(showAt({ tokens: LONG, mode: 'whole' })).toEqual({ first: 9, total: 9 })
    expect(showAt({ tokens: LONG, mode: 'stream' })).toEqual({ first: 0.4, total: 9 })
  })

  it('검사: 문장마다 하면 1.0초, 다 쓰고 하면 9.2초. 전체는 둘 다 9.2초', () => {
    expect(showAt({ tokens: LONG, mode: 'sentence' })).toEqual({ first: 1, total: 9.2 })
    expect(showAt({ tokens: LONG, mode: 'checked' })).toEqual({ first: 9.2, total: 9.2 })
  })

  it('답 길이 다섯 가지는 1강과 같다. 한꺼번에 보낼 때 첫 글자가 뜨는 때', () => {
    expect(LENGTH_STEPS).toEqual(ANSWER_LENGTHS.map((l) => l.pieces))
    expect(LENGTH_STEPS.map((tokens) => showAt({ tokens, mode: 'whole' }).first)).toEqual([0.8, 1.2, 2.8, 5.4, 9])
    for (const tokens of LENGTH_STEPS) expect(showAt({ tokens, mode: 'stream' }).first).toBe(0.4)
  })

  it('고객이 30토큰쯤 읽고 멈춘 6.4초: 300토큰을 썼고 130토큰이 남는다', () => {
    expect(STOP).toEqual({ at: 6.4, written: 300, left: 130 })
    expect(SPEED_RATIO).toBe(10)
    expect(READ_SPEED).toBe(5)
  })

  it('연결이 끊긴 4.4초에는 200토큰이 왔다. 읽는 동안에는 0', () => {
    expect(CUT).toEqual({ at: 4.4, written: 200 })
    expect(tokensBy(0.3)).toBe(0)
  })

  it('도구를 쓰는 질문은 15강과 같은 1.7초와 2.3초, 쓴 토큰은 도구 호출 20 + 답 30', () => {
    expect(TOOL_TRIP).toEqual({ call: 0.8, first: firstWordsOf(CASES.order), total: waitOf(CASES.order), written: 50 })
    expect([TOOL_TRIP.first, TOOL_TRIP.total]).toEqual([1.7, 2.3])
  })
})
