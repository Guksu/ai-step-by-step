// 패킷 시뮬레이션. 화면을 모르는 순수 함수라 시간을 마음대로 돌려 볼 수 있다.
// Stage가 requestAnimationFrame마다 부르고, 위치는 선의 기하로 바꿔 그린다.
import type { Flow, Packet, PacketEvent, PacketKind, PacketState } from './types'

/** 기본 속도(초당 px) */
export const BASE_SPEED = 140
/** 프레임 간격의 상한. 탭을 떠났다 돌아와도 패킷이 한 번에 멀리 튀지 않게 자른다 */
export const DT_MAX = 0.05
/** 선 끝에서 다음 선으로 넘어갈 때 숨는 시간 — 부품을 "통과"하는 느낌 */
export const CROSS_WAIT = 0.16
/** 한 장면에 패킷이 끝없이 쌓이지 않게 하는 상한 */
export const MAX_PACKETS = 240

// 부동소수 누적 오차(0.1 × 10 = 0.9999…) 때문에 "1이 넘었다"를 조금 너그럽게 본다
const EPS = 1e-9

export const KIND_SPEED: Record<PacketKind, number> = {
  prompt: 1,
  token: 1.2,
  call: 1,
  result: 1,
  chunk: 0.9,
  bad: 1,
}

export const emptyPacketState = (flowCount: number): PacketState => ({
  packets: [],
  acc: Array.from({ length: flowCount }, () => 0),
  nextId: 1,
})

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

  for (const original of state.packets) {
    const flow = flows[original.flow]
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

    p.dist += BASE_SPEED * KIND_SPEED[p.kind] * (flow.speed ?? 1) * step
    if (p.dist < length) {
      packets.push(p)
      continue
    }

    // 선의 끝에 닿았다
    const nextLeg = p.back ? p.leg - 1 : p.leg + 1
    const routeEnd = !p.back && nextLeg >= flow.route.length

    if (routeEnd && flow.fail !== undefined && random() < flow.fail) {
      events.push({ type: 'fail', link: linkId, back: false })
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
      events.push({ type: 'arrive', link: linkId, back: false })
      p.back = true
      p.kind = flow.returnKind ?? p.kind
      p.dist = 0
      p.hold = flow.hold ?? 0
      packets.push(p)
      continue
    }
    events.push({ type: 'arrive', link: linkId, back: p.back })
  }

  // 새 패킷은 이동이 끝난 뒤에 만든다 — 만들어진 프레임에는 출발점에 있다
  const acc = state.acc.slice()
  let nextId = state.nextId
  flows.forEach((flow, i) => {
    // 그려지지 않은 선(길이를 모르는 선)에서 시작하는 흐름은 패킷을 만들지 않는다
    if (lengths[flow.route[0]] === undefined) return
    acc[i] = (acc[i] ?? 0) + step * flow.rate
    while (acc[i] >= 1 - EPS) {
      acc[i] -= 1
      if (packets.length >= MAX_PACKETS) continue
      packets.push({ id: nextId, flow: i, leg: 0, dist: 0, back: false, kind: flow.kind, wait: 0, hold: 0 })
      nextId += 1
    }
  })

  return { state: { packets, acc, nextId }, events }
}
