// 패킷 시뮬레이션. 화면을 모르는 순수 함수라 시간을 마음대로 돌려 볼 수 있다.
// Stage가 requestAnimationFrame마다 부르고, 위치는 선의 기하로 바꿔 그린다.
//
// 모양이 뜻과 맞아야 한다: 한꺼번에 일어나는 일(읽기)은 burst — 촘촘한 한 묶음이 한 번 지나간다.
// 하나씩 이어지는 일(쓰기)은 stream. 양이 많다는 것은 묶음의 길이로 보이고, 속도는 늘 같다.
import type { Flow, FlowState, Packet, PacketEvent, PacketKind, PacketState } from './types'

/** 기본 속도(초당 px) */
export const BASE_SPEED = 140
/** 프레임 간격의 상한. 탭을 떠났다 돌아와도 패킷이 한 번에 멀리 튀지 않게 자른다 */
export const DT_MAX = 0.05
/** 선 끝에서 다음 선으로 넘어갈 때 숨는 시간 — 부품을 "통과"하는 느낌 */
export const CROSS_WAIT = 0.16
/** burst의 기본 간격(px) */
export const BURST_GAP = 10
/** 도착 고리를 그리는 stream의 최대 빈도(초당) — 그보다 잦으면 고리가 깜빡임이 된다 */
export const RING_MAX_RATE = 2
/** 한 장면에 패킷이 끝없이 쌓이지 않게 하는 상한 */
export const MAX_PACKETS = 400

// 부동소수 누적 오차(0.1 × 10 = 0.9999…) 때문에 "1이 넘었다"를 조금 너그럽게 본다
const EPS = 1e-9

export const KIND_SPEED: Record<PacketKind, number> = {
  prompt: 1,
  token: 1,
  call: 1,
  result: 1,
  chunk: 0.9,
  bad: 1,
}

export const speedOf = (kind: PacketKind) => BASE_SPEED * KIND_SPEED[kind]

export const emptyPacketState = (): PacketState => ({ packets: [], flows: {}, nextId: 1 })

/** 흐름의 내용이 같은지. id가 같아도 내용이 바뀌면 다른 흐름으로 본다 */
export const sameFlow = (a: Flow, b: Flow) => JSON.stringify(a) === JSON.stringify(b)

/** 단계가 바뀔 때: 같은 id·같은 내용의 흐름은 패킷과 발생량을 이어 가고, 나머지는 지운다 */
export const syncFlows = ({ state, prev, next }: { state: PacketState; prev: Flow[]; next: Flow[] }): PacketState => {
  const keep = new Set(next.filter((f) => prev.some((p) => p.id === f.id && sameFlow(p, f))).map((f) => f.id))
  const flows: Record<string, FlowState> = {}
  for (const id of keep) if (state.flows[id]) flows[id] = state.flows[id]
  return { packets: state.packets.filter((p) => keep.has(p.flow)), flows, nextId: state.nextId }
}

const burstPackets = ({ flow, nextId, head }: { flow: Flow; nextId: number; head: number }) => {
  const count = flow.count ?? 1
  const gap = flow.gap ?? BURST_GAP
  return Array.from(
    { length: count },
    (_, i): Packet => ({
      id: nextId + i,
      flow: flow.id,
      leg: 0,
      // 머리 뒤로 gap마다 줄을 선다. 0보다 작은 거리는 아직 출발 전이라 그리지 않는다
      dist: head - i * gap,
      back: false,
      kind: flow.kind,
      wait: 0,
      hold: 0,
      last: i === count - 1,
    }),
  )
}

/**
 * 아직 시작하지 않은 흐름을 시작한다.
 * stream은 선을 따라 미리 채워 둔다 — 빈 선에서 1초 넘게 기다리지 않게.
 * burst는 출발점 뒤에 줄을 세운다. 멈춘 상태라면 선 위(머리가 선의 70%)에 보이게 둔다.
 */
export const prefillFlows = ({
  state,
  flows,
  lengths,
  paused,
}: {
  state: PacketState
  flows: Flow[]
  lengths: Record<string, number>
  paused: boolean
}): PacketState => {
  let next = state
  for (const flow of flows) {
    if (next.flows[flow.id]) continue
    const length = lengths[flow.route[0]]
    if (length === undefined) continue
    let added: Packet[] = []
    if (flow.mode === 'burst') {
      added = burstPackets({ flow, nextId: next.nextId, head: paused ? length * 0.7 : 0 })
    } else if ((flow.rate ?? 0) > 0) {
      const spacing = speedOf(flow.kind) / (flow.rate ?? 1)
      const n = Math.floor(length / spacing)
      added = Array.from({ length: n }, (_, k) => ({
        id: next.nextId + k,
        flow: flow.id,
        leg: 0,
        dist: (k + 0.5) * spacing,
        back: false,
        kind: flow.kind,
        wait: 0,
        hold: 0,
      }))
    }
    next = {
      packets: [...next.packets, ...added].slice(0, MAX_PACKETS),
      flows: { ...next.flows, [flow.id]: { acc: 0, started: true } },
      nextId: next.nextId + added.length,
    }
  }
  return next
}

export const stepPackets = ({
  state,
  dt,
  flows,
  lengths,
  random,
}: {
  state: PacketState
  dt: number
  flows: Flow[]
  lengths: Record<string, number>
  random: () => number
}): { state: PacketState; events: PacketEvent[] } => {
  if (!(dt > 0)) return { state, events: [] }
  const step = Math.min(dt, DT_MAX)
  const events: PacketEvent[] = []
  const packets: Packet[] = []
  const byId = new Map(flows.map((f) => [f.id, f]))

  for (const original of state.packets) {
    const flow = byId.get(original.flow)
    if (!flow) continue
    const p = { ...original }

    if (p.wait > EPS) {
      p.wait -= step
      packets.push(p)
      continue
    }
    if (p.hold > EPS) {
      p.hold -= step
      packets.push(p)
      continue
    }

    const linkId = flow.route[p.leg]
    const length = lengths[linkId]
    if (linkId === undefined || length === undefined) continue

    p.dist += speedOf(p.kind) * step
    if (p.dist < length) {
      packets.push(p)
      continue
    }

    // 선의 끝에 닿았다
    const ring = flow.mode === 'burst' ? !!p.last : (flow.rate ?? 0) <= RING_MAX_RATE
    const nextLeg = p.back ? p.leg - 1 : p.leg + 1
    const routeEnd = !p.back && nextLeg >= flow.route.length

    if (routeEnd && flow.fail !== undefined && random() < flow.fail) {
      events.push({ type: 'fail', link: linkId, back: false, ring })
      continue
    }
    if (nextLeg >= 0 && nextLeg < flow.route.length) {
      p.leg = nextLeg
      p.dist = 0
      p.wait = CROSS_WAIT
      packets.push(p)
      continue
    }
    if (routeEnd && flow.bounce) {
      events.push({ type: 'arrive', link: linkId, back: false, ring })
      p.back = true
      p.kind = flow.returnKind ?? p.kind
      p.dist = 0
      p.hold = flow.hold ?? 0
      packets.push(p)
      continue
    }
    events.push({ type: 'arrive', link: linkId, back: p.back, ring })
  }

  // 새 패킷은 이동이 끝난 뒤에 만든다 — 만들어진 프레임에는 출발점에 있다
  const flowStates: Record<string, FlowState> = { ...state.flows }
  let nextId = state.nextId
  for (const flow of flows) {
    // 그려지지 않은 선(길이를 모르는 선)에서 시작하는 흐름은 패킷을 만들지 않는다
    if (lengths[flow.route[0]] === undefined) continue
    const fs = flowStates[flow.id] ?? { acc: 0, started: false }
    if (flow.mode === 'burst') {
      if (!fs.started) {
        const added = burstPackets({ flow, nextId, head: 0 })
        packets.push(...added.slice(0, Math.max(0, MAX_PACKETS - packets.length)))
        nextId += added.length
      }
      flowStates[flow.id] = { acc: 0, started: true }
      continue
    }
    let acc = fs.acc + step * (flow.rate ?? 0)
    while (acc >= 1 - EPS) {
      acc -= 1
      if (packets.length >= MAX_PACKETS) continue
      packets.push({ id: nextId, flow: flow.id, leg: 0, dist: 0, back: false, kind: flow.kind, wait: 0, hold: 0 })
      nextId += 1
    }
    flowStates[flow.id] = { acc, started: true }
  }

  return { state: { packets, flows: flowStates, nextId }, events }
}
