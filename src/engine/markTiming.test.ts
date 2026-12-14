// 표시가 기다리는 흐름(18강 markAfter): 표시는 채우기 흐름(markAfterFill)과 markAfter 흐름이 모두 다 닿은 뒤에 나타난다.
// markAfter 흐름의 선이 이 배치에 없으면 그 흐름은 기다리지 않는다(다 지나간 것으로 본다 — 17강 maskAfter와 같은 규칙). 동작 줄이기면 처음부터 보인다
import { describe, expect, it } from 'vitest'
import { markWaits } from './markTiming'

describe('markWaits — 표시가 아직 기다리는가', () => {
  const fill = { flow: 'call', pieces: 4 }
  const after = { flow: 'check', count: 1, drawn: true }

  it('채우기가 끝났어도 markAfter 흐름이 다 닿기 전에는 기다린다', () => {
    expect(markWaits({ counts: { call: 4 }, fill, after, reducedMotion: false })).toBe(true)
    expect(markWaits({ counts: { call: 4, check: 1 }, fill, after, reducedMotion: false })).toBe(false)
  })

  it('markAfter 흐름이 닿았어도 채우기가 덜 됐으면 기다린다', () => {
    expect(markWaits({ counts: { call: 2, check: 1 }, fill, after, reducedMotion: false })).toBe(true)
  })

  it('markAfter 흐름의 선이 그려지지 않으면 채우기만 기다린다', () => {
    const hidden = { ...after, drawn: false }
    expect(markWaits({ counts: {}, fill, after: hidden, reducedMotion: false })).toBe(true)
    expect(markWaits({ counts: { call: 4 }, fill, after: hidden, reducedMotion: false })).toBe(false)
    expect(markWaits({ counts: {}, after: hidden, reducedMotion: false })).toBe(false)
  })

  it('묶음의 수만큼 닿아야 끝난다', () => {
    expect(markWaits({ counts: { check: 2 }, after: { ...after, count: 3 }, reducedMotion: false })).toBe(true)
    expect(markWaits({ counts: { check: 3 }, after: { ...after, count: 3 }, reducedMotion: false })).toBe(false)
  })

  it('동작 줄이기면 기다리지 않는다', () => {
    expect(markWaits({ counts: {}, fill, after, reducedMotion: true })).toBe(false)
  })
})
