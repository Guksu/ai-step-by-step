import { describe, expect, it } from 'vitest'
import { BASE_SPEED, CROSS_WAIT, DT_MAX, emptyPacketState, stepPackets } from './packets'
import type { Flow, PacketState } from './types'

const never = () => 1 // random() >= 1 이면 실패 판정이 늘 빗나간다
const always = () => 0

const run = ({
  flows,
  lengths,
  steps,
  dt = DT_MAX,
  random = never,
  state = emptyPacketState(flows.length),
}: {
  flows: Flow[]
  lengths: Record<string, number>
  steps: number
  dt?: number
  random?: () => number
  state?: PacketState
}) => {
  const events = []
  let s = state
  for (let i = 0; i < steps; i += 1) {
    const r = stepPackets({ state: s, dt, flows, lengths, random })
    s = r.state
    events.push(...r.events)
  }
  return { state: s, events }
}

describe('stepPackets', () => {
  it('발생량: rate만큼 쌓여 1이 넘을 때마다 패킷 하나가 생긴다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'prompt', rate: 2 }]
    // 0.05초 × 10 = 0.5초 → 2 × 0.5 = 1개
    const { state } = run({ flows, lengths: { a: 10000 }, steps: 10 })
    expect(state.packets).toHaveLength(1)
    // 0.5초 더 → 2개
    const more = run({ flows, lengths: { a: 10000 }, steps: 10, state })
    expect(more.state.packets).toHaveLength(2)
  })

  it('발생량은 흐름마다 따로 쌓인다', () => {
    const flows: Flow[] = [
      { route: ['a'], kind: 'prompt', rate: 1 },
      { route: ['b'], kind: 'token', rate: 4 },
    ]
    const { state } = run({ flows, lengths: { a: 10000, b: 10000 }, steps: 20 })
    expect(state.packets.filter((p) => p.flow === 0)).toHaveLength(1)
    expect(state.packets.filter((p) => p.flow === 1)).toHaveLength(4)
  })

  it('dt는 0.05초로 자른다 — 탭을 떠났다 와도 패킷이 튀지 않는다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'prompt', rate: 20 }]
    const { state } = run({ flows, lengths: { a: 10000 }, steps: 1, dt: 5 })
    // 5초가 아니라 0.05초만 흐른다 → 20 × 0.05 = 1개
    expect(state.packets).toHaveLength(1)
    const p = state.packets[0]
    expect(p.dist).toBe(0)
    const next = run({ flows, lengths: { a: 10000 }, steps: 1, dt: 5, state })
    const moved = next.state.packets.find((q) => q.id === p.id)!
    expect(moved.dist).toBeCloseTo(BASE_SPEED * DT_MAX)
  })

  it('dt가 0 이하이면 아무것도 바뀌지 않는다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'prompt', rate: 100 }]
    const state = emptyPacketState(1)
    const r = stepPackets({ state, dt: 0, flows, lengths: { a: 100 }, random: never })
    expect(r.state).toBe(state)
    expect(r.events).toEqual([])
  })

  it('선 건너기: 끝에 닿으면 숨었다가 다음 선의 처음에서 나온다', () => {
    const flows: Flow[] = [{ route: ['a', 'b'], kind: 'prompt', rate: 20 }]
    // 첫 프레임에 하나 생기고, 이후 발생을 막으려고 rate를 0으로 바꾼다
    const first = run({ flows, lengths: { a: 7, b: 1000 }, steps: 1 })
    const still: Flow[] = [{ ...flows[0], rate: 0 }]
    const { state, events } = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 1, state: first.state })
    const p = state.packets[0]
    expect(p.leg).toBe(1)
    expect(p.dist).toBe(0)
    expect(p.wait).toBeCloseTo(CROSS_WAIT)
    expect(events).toEqual([])
    // 0.16초 동안은 숨어 있고 움직이지 않는다
    const waiting = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 3, state })
    expect(waiting.state.packets[0].dist).toBe(0)
    const going = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 3, state: waiting.state })
    expect(going.state.packets[0].dist).toBeGreaterThan(0)
  })

  it('도착: 마지막 선의 끝에 닿으면 도착 이벤트를 내고 사라진다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'token', rate: 20 }]
    const first = run({ flows, lengths: { a: 5 }, steps: 1 })
    const { state, events } = run({
      flows: [{ ...flows[0], rate: 0 }],
      lengths: { a: 5 },
      steps: 1,
      state: first.state,
    })
    expect(state.packets).toHaveLength(0)
    expect(events).toEqual([{ type: 'arrive', link: 'a', back: false }])
  })

  it('왕복: bounce면 종류를 바꿔 되돌아오고, 출발점에 닿으면 도착한다', () => {
    const flows: Flow[] = [
      { route: ['a', 'b'], kind: 'call', rate: 20, bounce: true, returnKind: 'result' },
    ]
    const lengths = { a: 3, b: 3 }
    const first = run({ flows, lengths, steps: 1 })
    const still = [{ ...flows[0], rate: 0 }]
    // a 끝 → 숨기(0.16초) → b 끝 → 되돌아옴
    let s = first.state
    const seen: string[] = []
    const events = []
    for (let i = 0; i < 40 && s.packets.length > 0; i += 1) {
      const r = stepPackets({ state: s, dt: DT_MAX, flows: still, lengths, random: never })
      s = r.state
      events.push(...r.events)
      const p = s.packets[0]
      if (p) seen.push(`${p.leg}:${p.back ? 'back' : 'go'}:${p.kind}`)
    }
    expect(seen).toContain('1:back:result')
    expect(seen).toContain('0:back:result')
    expect(s.packets).toHaveLength(0)
    // 끝에서 한 번(되돌아섬), 출발점에서 한 번(도착)
    expect(events).toEqual([
      { type: 'arrive', link: 'b', back: false },
      { type: 'arrive', link: 'a', back: true },
    ])
  })

  it('머묾: hold만큼 끝에서 머문 뒤에 돌아온다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'call', rate: 20, bounce: true, hold: 0.2 }]
    const first = run({ flows, lengths: { a: 3 }, steps: 1 })
    const still = [{ ...flows[0], rate: 0 }]
    const turned = run({ flows: still, lengths: { a: 3 }, steps: 1, state: first.state })
    const p = turned.state.packets[0]
    expect(p.back).toBe(true)
    expect(p.hold).toBeCloseTo(0.2)
    expect(p.dist).toBe(0)
    // 0.15초 뒤에도 그 자리
    const holding = run({ flows: still, lengths: { a: 3 }, steps: 3, state: turned.state })
    expect(holding.state.packets[0].dist).toBe(0)
    // 0.2초를 넘기면 움직인다
    const moving = run({ flows: still, lengths: { a: 300 }, steps: 3, state: holding.state })
    expect(moving.state.packets[0].dist).toBeGreaterThan(0)
  })

  it('실패: 끝에서 fail 확률에 걸리면 실패 이벤트를 내고 사라진다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'prompt', rate: 20, fail: 0.5, bounce: true }]
    const first = run({ flows, lengths: { a: 3 }, steps: 1 })
    const still = [{ ...flows[0], rate: 0 }]
    const failed = run({ flows: still, lengths: { a: 3 }, steps: 1, state: first.state, random: always })
    expect(failed.state.packets).toHaveLength(0)
    expect(failed.events).toEqual([{ type: 'fail', link: 'a', back: false }])
    // 확률에 걸리지 않으면 그대로 되돌아온다
    const ok = run({ flows: still, lengths: { a: 3 }, steps: 1, state: first.state, random: never })
    expect(ok.state.packets[0].back).toBe(true)
  })

  it('흐름의 speed 배수가 속도를 바꾼다', () => {
    const flows: Flow[] = [{ route: ['a'], kind: 'prompt', rate: 20, speed: 0.5 }]
    const first = run({ flows, lengths: { a: 1000 }, steps: 1 })
    const r = run({ flows: [{ ...flows[0], rate: 0 }], lengths: { a: 1000 }, steps: 1, state: first.state })
    expect(r.state.packets[0].dist).toBeCloseTo(BASE_SPEED * DT_MAX * 0.5)
  })

  it('길이를 모르는 선의 패킷은 버린다', () => {
    const flows: Flow[] = [{ route: ['missing'], kind: 'prompt', rate: 20 }]
    const first = run({ flows, lengths: {}, steps: 2 })
    expect(first.state.packets).toHaveLength(0)
  })
})
