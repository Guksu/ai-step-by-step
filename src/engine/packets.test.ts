import { describe, expect, it } from 'vitest'
import {
  BASE_SPEED,
  CROSS_WAIT,
  DT_MAX,
  KIND_SPEED,
  emptyPacketState,
  prefillFlows,
  stepPackets,
  syncFlows,
} from './packets'
import type { Flow, PacketEvent, PacketState } from './types'

const never = () => 1 // random() >= 1이면 실패 판정에 걸리는 일이 없다
const always = () => 0

const run = ({
  flows,
  lengths,
  steps,
  dt = DT_MAX,
  random = never,
  state = emptyPacketState(),
}: {
  flows: Flow[]
  lengths: Record<string, number>
  steps: number
  dt?: number
  random?: () => number
  state?: PacketState
}) => {
  const events: PacketEvent[] = []
  let s = state
  for (let i = 0; i < steps; i += 1) {
    const r = stepPackets({ state: s, dt, flows, lengths, random })
    s = r.state
    events.push(...r.events)
  }
  return { state: s, events }
}

const stream = (over: Partial<Flow> = {}): Flow => ({ id: 's', route: ['a'], kind: 'token', mode: 'stream', rate: 2, ...over })
const burst = (over: Partial<Flow> = {}): Flow => ({ id: 'b', route: ['a'], kind: 'prompt', mode: 'burst', count: 5, gap: 10, ...over })

/** 패킷 하나만 띄운 상태: 첫 프레임에 하나 만들고 흐름을 멈춘 것과 같다 */
const one = (flow: Flow, lengths: Record<string, number>) => {
  const fast = { ...flow, mode: 'stream' as const, rate: 20 }
  const first = run({ flows: [fast], lengths, steps: 1 })
  return { state: first.state, still: [{ ...fast, rate: 0 }] }
}

describe('stream', () => {
  it('rate만큼 쌓여 1이 넘을 때마다 패킷 하나가 생긴다', () => {
    const flows = [stream({ rate: 2 })]
    const { state } = run({ flows, lengths: { a: 10000 }, steps: 10 })
    expect(state.packets).toHaveLength(1)
    const more = run({ flows, lengths: { a: 10000 }, steps: 10, state })
    expect(more.state.packets).toHaveLength(2)
  })

  it('발생량은 흐름마다 따로 쌓인다', () => {
    const flows = [stream({ id: 'x', rate: 1 }), stream({ id: 'y', route: ['b'], rate: 4 })]
    const { state } = run({ flows, lengths: { a: 10000, b: 10000 }, steps: 20 })
    expect(state.packets.filter((p) => p.flow === 'x')).toHaveLength(1)
    expect(state.packets.filter((p) => p.flow === 'y')).toHaveLength(4)
  })

  it('탭을 떠났다 와도 패킷이 튀지 않도록 dt를 0.05초로 자른다', () => {
    const flows = [stream({ rate: 20, kind: 'prompt' })]
    const { state } = run({ flows, lengths: { a: 10000 }, steps: 1, dt: 5 })
    expect(state.packets).toHaveLength(1)
    const p = state.packets[0]
    expect(p.dist).toBe(0)
    const next = run({ flows, lengths: { a: 10000 }, steps: 1, dt: 5, state })
    expect(next.state.packets.find((q) => q.id === p.id)!.dist).toBeCloseTo(BASE_SPEED * DT_MAX)
  })

  it('dt가 0 이하이면 아무것도 바뀌지 않는다', () => {
    const state = emptyPacketState()
    const r = stepPackets({ state, dt: 0, flows: [stream()], lengths: { a: 100 }, random: never })
    expect(r.state).toBe(state)
  })

  it('초당 2개 이하인 흐름만 도착 고리를 그린다', () => {
    const slow = run({ flows: [stream({ rate: 2 })], lengths: { a: 5 }, steps: 30 })
    expect(slow.events.length).toBeGreaterThan(0)
    expect(slow.events.every((e) => e.ring)).toBe(true)
    const fast = run({ flows: [stream({ rate: 6 })], lengths: { a: 5 }, steps: 30 })
    expect(fast.events.length).toBeGreaterThan(0)
    expect(fast.events.every((e) => !e.ring)).toBe(true)
  })

  it('길이를 모르는 선에서는 패킷을 만들지 않는다', () => {
    expect(run({ flows: [stream({ route: ['missing'], rate: 20 })], lengths: {}, steps: 2 }).state.packets).toHaveLength(0)
  })
})

describe('burst', () => {
  it('단계에 들어오면 count개가 gap 간격의 한 줄로 한 번만 생긴다', () => {
    const { state } = run({ flows: [burst({ count: 5, gap: 10 })], lengths: { a: 1000 }, steps: 1 })
    expect(state.packets).toHaveLength(5)
    const dists = state.packets.map((p) => p.dist).sort((a, b) => b - a)
    for (let i = 1; i < dists.length; i += 1) expect(dists[i - 1] - dists[i]).toBeCloseTo(10)
    const later = run({ flows: [burst({ count: 5, gap: 10 })], lengths: { a: 1000 }, steps: 40, state })
    expect(later.state.packets.length).toBeLessThanOrEqual(5)
    expect(later.state.nextId).toBe(state.nextId)
  })

  it('묶음은 지나가고 끝난다. 고리는 마지막 패킷이 도착할 때만 그린다', () => {
    const { state, events } = run({ flows: [burst({ count: 5 })], lengths: { a: 50 }, steps: 40 })
    expect(state.packets).toHaveLength(0)
    expect(events).toHaveLength(5)
    expect(events.filter((e) => e.ring)).toHaveLength(1)
    expect(events[events.length - 1].ring).toBe(true)
  })

  it('양이 많으면 묶음이 길어지고 속도는 같다', () => {
    const lengths = { a: 100 }
    const finish = (count: number) => {
      let s = emptyPacketState()
      for (let i = 1; i < 400; i += 1) {
        s = stepPackets({ state: s, dt: DT_MAX, flows: [burst({ count })], lengths, random: never }).state
        if (s.packets.length === 0) return i
      }
      return Infinity
    }
    expect(finish(40)).toBeGreaterThan(finish(10))
    const head = (count: number) => {
      const s = run({ flows: [burst({ count })], lengths: { a: 1000 }, steps: 5 }).state
      return Math.max(...s.packets.map((p) => p.dist))
    }
    expect(head(40)).toBeCloseTo(head(10))
    expect(head(10)).toBeCloseTo(BASE_SPEED * KIND_SPEED.prompt * DT_MAX * 4)
  })
})

describe('선 건너기, 왕복, 끝에서 머물기, 실패', () => {
  it('선 건너기: 끝에 닿으면 숨었다가 다음 선의 처음에서 나온다', () => {
    const { state: s0, still } = one(stream({ route: ['a', 'b'], kind: 'prompt' }), { a: 7, b: 1000 })
    const { state, events } = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 1, state: s0 })
    const p = state.packets[0]
    expect(p.leg).toBe(1)
    expect(p.dist).toBe(0)
    expect(p.wait).toBeCloseTo(CROSS_WAIT)
    expect(events).toEqual([])
    const waiting = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 3, state })
    expect(waiting.state.packets[0].dist).toBe(0)
    const going = run({ flows: still, lengths: { a: 7, b: 1000 }, steps: 3, state: waiting.state })
    expect(going.state.packets[0].dist).toBeGreaterThan(0)
  })

  it('왕복: bounce면 종류를 바꿔 되돌아오고, 출발점에 닿으면 도착한다', () => {
    const flow = stream({ route: ['a', 'b'], kind: 'call', bounce: true, returnKind: 'result' })
    const lengths = { a: 3, b: 3 }
    const { state: s0, still } = one(flow, lengths)
    let s = s0
    const seen: string[] = []
    const events: PacketEvent[] = []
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
    expect(events.map((e) => [e.link, e.back])).toEqual([
      ['b', false],
      ['a', true],
    ])
  })

  it('머물기: hold만큼 끝에서 머문 뒤에 돌아온다', () => {
    const { state: s0, still } = one(stream({ kind: 'call', bounce: true, hold: 0.2 }), { a: 3 })
    const turned = run({ flows: still, lengths: { a: 3 }, steps: 1, state: s0 })
    const p = turned.state.packets[0]
    expect(p.back).toBe(true)
    expect(p.hold).toBeCloseTo(0.2)
    const holding = run({ flows: still, lengths: { a: 3 }, steps: 3, state: turned.state })
    expect(holding.state.packets[0].dist).toBe(0)
    const moving = run({ flows: still, lengths: { a: 300 }, steps: 3, state: holding.state })
    expect(moving.state.packets[0].dist).toBeGreaterThan(0)
  })

  it('실패: 끝에서 fail 확률에 걸리면 실패 이벤트를 내고 사라진다', () => {
    const { state: s0, still } = one(stream({ kind: 'prompt', fail: 0.5, bounce: true }), { a: 3 })
    const failed = run({ flows: still, lengths: { a: 3 }, steps: 1, state: s0, random: always })
    expect(failed.state.packets).toHaveLength(0)
    expect(failed.events.map((e) => e.type)).toEqual(['fail'])
    const ok = run({ flows: still, lengths: { a: 3 }, steps: 1, state: s0, random: never })
    expect(ok.state.packets[0].back).toBe(true)
  })
})

describe('단계 사이: syncFlows', () => {
  it('id와 내용이 같은 흐름의 패킷은 이어 가고, 바뀌거나 없어진 흐름의 패킷만 지운다', () => {
    const a = stream({ id: 'keep', route: ['a'], rate: 4 })
    const b = stream({ id: 'change', route: ['b'], rate: 4 })
    const c = stream({ id: 'gone', route: ['c'], rate: 4 })
    const lengths = { a: 10000, b: 10000, c: 10000 }
    const { state } = run({ flows: [a, b, c], lengths, steps: 10 })
    const kept = state.packets.filter((p) => p.flow === 'keep').map((p) => p.id)
    expect(kept.length).toBeGreaterThan(0)
    const next = syncFlows({ state, prev: [a, b, c], next: [a, { ...b, rate: 1 }] })
    expect(next.packets.map((p) => p.id)).toEqual(kept)
    expect(next.flows.keep).toEqual(state.flows.keep)
    expect(next.flows.change).toBeUndefined()
    expect(next.flows.gone).toBeUndefined()
  })
})

describe('prefillFlows', () => {
  it('새 stream은 선을 따라 미리 채워져 빈 선으로 시작하지 않는다', () => {
    const flow = stream({ rate: 4, kind: 'token' })
    const s = prefillFlows({ state: emptyPacketState(), flows: [flow], lengths: { a: 300 }, paused: false })
    const spacing = (BASE_SPEED * KIND_SPEED.token) / 4
    expect(s.packets.length).toBe(Math.floor(300 / spacing))
    expect(s.packets.every((p) => p.dist >= 0 && p.dist < 300)).toBe(true)
    expect(s.flows.s.started).toBe(true)
  })

  it('이미 이어 가는 흐름은 건드리지 않는다', () => {
    const flow = stream({ rate: 4 })
    const s1 = prefillFlows({ state: emptyPacketState(), flows: [flow], lengths: { a: 300 }, paused: false })
    const s2 = prefillFlows({ state: s1, flows: [flow], lengths: { a: 300 }, paused: false })
    expect(s2).toEqual(s1)
  })

  it('멈춘 채 단계에 들어오면 burst를 선 위에 놓아 보이게 한다', () => {
    const s = prefillFlows({ state: emptyPacketState(), flows: [burst({ count: 5 })], lengths: { a: 200 }, paused: true })
    expect(s.packets).toHaveLength(5)
    expect(s.packets.some((p) => p.dist > 0 && p.dist < 200)).toBe(true)
  })

  it('움직이는 중에는 burst가 출발점 뒤에서 기다리다 나온다', () => {
    const s = prefillFlows({ state: emptyPacketState(), flows: [burst({ count: 5 })], lengths: { a: 200 }, paused: false })
    expect(Math.max(...s.packets.map((p) => p.dist))).toBe(0)
  })
})

describe('after와 delay: 먼저 읽고 그다음 쓴다', () => {
  const read = burst({ id: 'read', count: 4, gap: 10 })
  const write = stream({ id: 'write', route: ['w'], rate: 20, after: 'read' })
  const lengths = { a: 40, w: 10000 }

  it('after 흐름은 그 burst가 다 도착하기 전까지 하나도 내지 않는다', () => {
    let s = emptyPacketState()
    let firstWrite = -1
    let burstGoneAt = -1
    for (let i = 0; i < 80; i += 1) {
      s = stepPackets({ state: s, dt: DT_MAX, flows: [read, write], lengths, random: never }).state
      const reads = s.packets.filter((p) => p.flow === 'read').length
      const writes = s.packets.filter((p) => p.flow === 'write').length
      if (reads === 0 && burstGoneAt < 0 && i > 0) burstGoneAt = i
      if (writes > 0 && firstWrite < 0) firstWrite = i
      if (reads > 0) expect(writes).toBe(0)
    }
    expect(burstGoneAt).toBeGreaterThan(0)
    expect(firstWrite).toBeGreaterThanOrEqual(burstGoneAt)
    expect(s.flows.read.done).toBe(true)
  })

  it('after 흐름은 미리 채우지 않는다', () => {
    const s = prefillFlows({ state: emptyPacketState(), flows: [read, write], lengths, paused: false })
    expect(s.packets.filter((p) => p.flow === 'write')).toHaveLength(0)
  })

  it('delay는 시작을 그만큼 늦춘다(after가 있으면 그 뒤부터 잰다)', () => {
    const late = stream({ id: 'late', route: ['w'], rate: 20, delay: 0.5 })
    const early = run({ flows: [late], lengths, steps: 9 }) // 0.45초
    expect(early.state.packets).toHaveLength(0)
    const after = run({ flows: [late], lengths, steps: 3, state: early.state })
    expect(after.state.packets.length).toBeGreaterThan(0)
  })

  it('after와 delay가 있는 burst는 지연 시간 뒤에 count개를 낸다. 늦추는 동안 "다 지나갔다"로 끝나지 않는다(15강: 실행 뒤 도구 결과)', () => {
    const run1 = burst({ id: 'run', route: ['r'], count: 1, gap: 10 })
    const result = burst({ id: 'result', route: ['q'], count: 4, gap: 10, after: 'run', delay: 0.5 })
    const next = stream({ id: 'next', route: ['w'], rate: 20, after: 'result' })
    const lens = { r: 20, q: 200, w: 10000 }
    let s = emptyPacketState()
    let most = 0
    let firstNext = -1
    let resultGone = -1
    for (let i = 0; i < 200; i += 1) {
      s = stepPackets({ state: s, dt: DT_MAX, flows: [run1, result, next], lengths: lens, random: never }).state
      const n = s.packets.filter((p) => p.flow === 'result').length
      most = Math.max(most, n)
      if (most > 0 && n === 0 && resultGone < 0) resultGone = i
      if (s.packets.some((p) => p.flow === 'next') && firstNext < 0) firstNext = i
    }
    expect(most).toBe(4)
    expect(resultGone).toBeGreaterThan(0)
    expect(firstNext).toBeGreaterThanOrEqual(resultGone)
  })

  it('after 없이 delay만 있는 burst도 지연 시간 뒤에 count개를 낸다(5강의 번호로 꺼내기)', () => {
    const late = burst({ id: 'late', count: 3, gap: 10, delay: 0.3 })
    const early = run({ flows: [late], lengths: { a: 400 }, steps: 5 })
    expect(early.state.packets).toHaveLength(0)
    const after = run({ flows: [late], lengths: { a: 400 }, steps: 4, state: early.state })
    expect(after.state.packets).toHaveLength(3)
  })

  it('after에 묶음 여럿을 주면 모두 다 도착한 뒤에 시작한다(15강: 도구 결과 둘이 다 닿은 뒤 다시 읽기)', () => {
    const quick = burst({ id: 'quick', route: ['q'], count: 2, gap: 10 })
    const slow = burst({ id: 'slow', route: ['s'], count: 2, gap: 10 })
    const both = stream({ id: 'both', route: ['w'], rate: 20, after: ['quick', 'slow'] })
    const lens = { q: 20, s: 400, w: 10000 }
    let s = emptyPacketState()
    let quickDone = -1
    let firstBoth = -1
    for (let i = 0; i < 400; i += 1) {
      s = stepPackets({ state: s, dt: DT_MAX, flows: [quick, slow, both], lengths: lens, random: never }).state
      if (s.flows.quick?.done && quickDone < 0) quickDone = i
      if (!s.flows.slow?.done) expect(s.packets.some((p) => p.flow === 'both'), `step ${i}`).toBe(false)
      if (s.packets.some((p) => p.flow === 'both') && firstBoth < 0) firstBoth = i
    }
    expect(quickDone).toBeGreaterThan(0)
    expect(firstBoth).toBeGreaterThan(quickDone)
    expect(prefillFlows({ state: emptyPacketState(), flows: [both], lengths: lens, paused: false }).packets).toHaveLength(0)
  })

  it('그려지지 않은 선(이 배치에 없는 물건의 선)의 묶음은 그 뒤 흐름이 멈추지 않도록 다 지나간 것으로 본다(15강: 좁은 배치에 휴대폰이 없다)', () => {
    const ask = burst({ id: 'ask', route: ['gone'], count: 3, gap: 10 })
    const read = burst({ id: 'read', route: ['a'], count: 2, gap: 10, after: 'ask' })
    const { state } = run({ flows: [ask, read], lengths: { a: 40 }, steps: 2 })
    expect(state.flows.ask?.done).toBe(true)
    expect(state.packets.some((p) => p.flow === 'read')).toBe(true)
    expect(state.packets.some((p) => p.flow === 'ask')).toBe(false)
  })

  it('다시 재생(빈 상태에서 다시 시작)하면 after 흐름도 다시 기다린다', () => {
    const { state } = run({ flows: [read, write], lengths, steps: 80 })
    expect(state.packets.some((p) => p.flow === 'write')).toBe(true)
    const again = run({ flows: [read, write], lengths, steps: 2 })
    expect(again.state.packets.some((p) => p.flow === 'write')).toBe(false)
  })
})

describe('max와 follow: 한 바퀴에 토큰 하나', () => {
  it('max: 1이면 앞 패킷이 경로를 다 돈 뒤에야 다음이 나간다', () => {
    const loop = stream({ id: 'loop', route: ['a', 'b'], rate: 50, max: 1 })
    const lengths = { a: 30, b: 30 }
    let s = emptyPacketState()
    let most = 0
    let made = 0
    let lastId = 0
    for (let i = 0; i < 200; i += 1) {
      s = stepPackets({ state: s, dt: DT_MAX, flows: [loop], lengths, random: never }).state
      most = Math.max(most, s.packets.length)
      for (const p of s.packets) if (p.id > lastId) {
        lastId = p.id
        made += 1
      }
    }
    expect(most).toBe(1)
    expect(made).toBeGreaterThan(3)
  })

  it('follow 흐름은 rate와 상관없이, 따르는 흐름이 하나 낼 때마다 하나를 낸다', () => {
    const loop = stream({ id: 'loop', route: ['a'], rate: 50, max: 1 })
    const write = stream({ id: 'write', route: ['w'], follow: 'loop', rate: undefined })
    const lengths = { a: 35, w: 10000 }
    let s = emptyPacketState()
    for (let i = 0; i < 100; i += 1) s = stepPackets({ state: s, dt: DT_MAX, flows: [loop, write], lengths, random: never }).state
    const loops = s.nextId - 1 - s.packets.filter((p) => p.flow === 'write').length
    expect(s.packets.filter((p) => p.flow === 'write').length).toBe(loops)
  })

  it('경로 끝 도착 이벤트는 흐름 id와 end를 알린다(말풍선이 도착 수로 글을 늘린다)', () => {
    const { events } = run({ flows: [stream({ id: 'w', route: ['a', 'b'], rate: 20 })], lengths: { a: 3, b: 3 }, steps: 20 })
    const ends = events.filter((e) => e.end)
    expect(ends.length).toBeGreaterThan(0)
    expect(ends.every((e) => e.flow === 'w' && e.link === 'b')).toBe(true)
  })
})

describe('N12 정해진 실패: failAt과 failBounce', () => {
  const lengths = { a: 30 }
  const drain = (flows: Flow[], random: () => number = never) => run({ flows, lengths, steps: 400, random })

  it('failAt의 차례(0부터)인 패킷만 실패하고 나머지는 도착한다', () => {
    const { events } = drain([burst({ count: 5, failAt: [1, 3] })])
    expect(events.filter((e) => e.type === 'fail')).toHaveLength(2)
    expect(events.filter((e) => e.type === 'arrive' && e.end)).toHaveLength(3)
  })

  it('failAt이 있으면 random을 부르지 않는다(fail 확률을 함께 적어도 쓰지 않는다)', () => {
    let calls = 0
    const counting = () => {
      calls += 1
      return 0
    }
    const { events } = drain([burst({ count: 4, failAt: [0], fail: 1 })], counting)
    expect(calls).toBe(0)
    expect(events.filter((e) => e.type === 'fail')).toHaveLength(1)
  })

  it('같은 흐름을 다시 재생하면 같은 차례가 실패한다', () => {
    const flows = [burst({ count: 6, failAt: [2, 5] })]
    const fails = () => drain(flows).events.filter((e) => e.type === 'fail').length
    expect(fails()).toBe(2)
    expect(fails()).toBe(2)
  })

  it('stream도 낸 차례를 이어 센다', () => {
    const { events } = run({ flows: [stream({ rate: 10, failAt: [0, 2] })], lengths: { a: 5 }, steps: 120 })
    const ends = events.filter((e) => e.end)
    expect(ends.slice(0, 4).map((e) => e.type)).toEqual(['fail', 'arrive', 'fail', 'arrive'])
  })

  it('follow 흐름도 낸 차례를 세어, 따르는 흐름의 둘째 패킷만 실패한다', () => {
    const loop = stream({ id: 'loop', route: ['a'], rate: 50, max: 1 })
    const write = stream({ id: 'write', route: ['w'], follow: 'loop', rate: undefined, failAt: [1] })
    const { events } = run({ flows: [loop, write], lengths: { a: 35, w: 5 }, steps: 200 })
    const ends = events.filter((e) => e.end && e.flow === 'write')
    expect(ends.slice(0, 3).map((e) => e.type)).toEqual(['arrive', 'fail', 'arrive'])
  })

  it('failBounce: 실패한 패킷은 사라지지 않고 bad로 바뀌어 거꾸로 돌아온다', () => {
    const flows = [burst({ count: 3, kind: 'call', failAt: [1], failBounce: true })]
    let s = emptyPacketState()
    let sawBack = false
    for (let i = 0; i < 400; i += 1) {
      s = stepPackets({ state: s, dt: DT_MAX, flows, lengths, random: never }).state
      if (s.packets.some((p) => p.back && p.kind === 'bad')) sawBack = true
    }
    expect(sawBack).toBe(true)
    expect(s.packets).toHaveLength(0)
  })

  it('failBounce로 돌아와 닿은 실패 패킷은 출발점에 도착 고리를 그리지 않는다(실패 고리 하나만)', () => {
    const { events } = drain([burst({ count: 1, kind: 'call', failAt: [0], failBounce: true })])
    expect(events.filter((e) => e.type === 'fail').map((e) => e.ring)).toEqual([true])
    const back = events.filter((e) => e.type === 'arrive' && e.back)
    expect(back).toHaveLength(1)
    expect(back[0].ring).toBe(false)
  })

  it('failBounce로 돌아오는 동안은 묶음이 다 지나간 것이 아니므로 after 흐름은 돌아온 뒤에 시작한다', () => {
    const put = burst({ id: 'put', count: 1, kind: 'call', failAt: [0], failBounce: true })
    const back = burst({ id: 'back', route: ['c'], count: 1, after: 'put' })
    const flows = [put, back]
    const ls = { a: 30, c: 1000 }
    let s = emptyPacketState()
    let failedAt = -1
    let openedAt = -1
    for (let i = 0; i < 400; i += 1) {
      const r = stepPackets({ state: s, dt: DT_MAX, flows, lengths: ls, random: never })
      s = r.state
      if (failedAt < 0 && r.events.some((e) => e.type === 'fail')) failedAt = i
      if (openedAt < 0 && s.packets.some((p) => p.flow === 'back')) openedAt = i
    }
    // 30px를 가고(약 0.21초) 다시 30px를 돌아온 뒤에야 시작한다
    expect(failedAt).toBeGreaterThan(0)
    expect(openedAt).toBeGreaterThan(failedAt + 3)
  })
})
