// N12: 동작 줄이기의 멈춘 그림. 정해진 실패가 있는 흐름은 경로 끝(실패 자리)에 빨간 마름모(bad) 하나를 둔다
import { describe, expect, it } from 'vitest'
import type { LinkLayout } from './layout'
import { staticPackets } from './Stage'
import type { Flow } from './types'

const line = (id: string, x0: number, x1: number): LinkLayout => ({
  id,
  floor: [],
  pts: [
    { x: x0, y: 0 },
    { x: x1, y: 0 },
  ],
  cum: [0, x1 - x0],
  length: x1 - x0,
  hidden: [],
  visible: 1,
  over: false,
  fromSide: 'right',
  toSide: 'left',
})
const links = { a: line('a', 0, 100), b: line('b', 100, 200) }
const flow = (over: Partial<Flow> = {}): Flow => ({ id: 'f', route: ['a', 'b'], kind: 'call', mode: 'burst', count: 3, ...over })

describe('staticPackets: N12 실패 자리', () => {
  it('failAt이 있으면 경로의 마지막 선 끝 가까이에 bad 하나를 둔다', () => {
    const bad = staticPackets({ flows: [flow({ failAt: [1] })], links }).filter((d) => d.kind === 'bad')
    expect(bad).toHaveLength(1)
    expect(bad[0].link).toBe('b')
    expect(bad[0].x).toBeGreaterThan(190)
  })
  it('failAt이 없거나 비면 bad를 두지 않는다(1~22강 그대로)', () => {
    expect(staticPackets({ flows: [flow()], links }).some((d) => d.kind === 'bad')).toBe(false)
    expect(staticPackets({ flows: [flow({ failAt: [] })], links }).some((d) => d.kind === 'bad')).toBe(false)
  })
  it('한 선 경로면 묶음의 머리를 마름모와 겹치지 않도록 뒤로 물리고, 실패가 없으면 머리는 92% 그대로다', () => {
    const one = { a: line('a', 0, 200) }
    const drawn = staticPackets({ flows: [flow({ route: ['a'], failAt: [0] })], links: one })
    const bad = drawn.find((d) => d.kind === 'bad')!
    const head = Math.max(...drawn.filter((d) => d.kind === 'call').map((d) => d.x))
    expect(bad.x - head).toBeGreaterThanOrEqual(18)
    const plain = staticPackets({ flows: [flow({ route: ['a'] })], links: one })
    expect(Math.max(...plain.map((d) => d.x))).toBeCloseTo(184)
  })
})
