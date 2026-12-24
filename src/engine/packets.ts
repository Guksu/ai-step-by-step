// 패킷 시뮬레이션. 화면을 모르는 순수 함수라 시간을 마음대로 돌려 볼 수 있다.
// Stage가 requestAnimationFrame마다 부르고, 위치는 선의 기하로 바꿔 그린다.
//
// 움직임의 모양이 뜻과 맞아야 한다. 한꺼번에 일어나는 일(읽기)은 burst라서 촘촘한 한 묶음이 한 번 지나가고,
// 하나씩 이어지는 일(쓰기)은 stream이다. 양이 많으면 묶음이 길어지고, 속도는 늘 같다.
import type { Flow, FlowState, Packet, PacketEvent, PacketKind, PacketState } from './types'

/** 기본 속도(초당 px) */
export const BASE_SPEED = 140
/** 프레임 간격의 상한. 탭을 떠났다 돌아왔을 때 패킷이 한 번에 멀리 튀지 않도록 자른다 */
export const DT_MAX = 0.05
/** 선 끝에서 다음 선으로 넘어갈 때 숨는 시간. 요소를 "통과"하는 것처럼 보인다 */
export const CROSS_WAIT = 0.16
/** burst의 기본 간격(px) */
export const BURST_GAP = 10
/** 도착 고리를 그리는 stream의 최대 빈도(초당). 그보다 잦으면 고리가 깜빡이는 것처럼 보인다 */
export const RING_MAX_RATE = 2
/** 한 장면에 패킷이 끝없이 쌓이지 않도록 두는 상한 */
export const MAX_PACKETS = 400

// 부동소수점 누적 오차(0.1 × 10 = 0.9999…)가 있으므로 "1이 넘었다"를 조금 너그럽게 본다
const EPS = 1e-9

/** 종류별 속도 배수. 토큰은 한 바퀴(끝에 붙이기 → 다시 읽기)를 도는 동안 오래 기다리지 않도록 조금 빠르다 */
export const KIND_SPEED: Record<PacketKind, number> = {
  prompt: 1,
  token: 1.6,
  call: 1,
  result: 1,
  chunk: 0.9,
  bad: 1,
  fix: 1,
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
      burst: true,
      seq: i,
    }),
  )
}

/** after의 묶음 id들(하나면 하나짜리 목록) */
export const afterIds = (flow: Flow): string[] => (flow.after === undefined ? [] : Array.isArray(flow.after) ? flow.after : [flow.after])

/** 시작을 기다리는 흐름(after·delay·follow)은 "나중에" 나타나야 하므로 미리 채우지 않는다 */
const gated = (flow: Flow) => flow.after !== undefined || (flow.delay ?? 0) > 0 || flow.follow !== undefined

/**
 * 아직 시작하지 않은 흐름을 시작한다.
 * stream은 빈 선을 1초 넘게 보고 있지 않도록 선을 따라 미리 채워 둔다. max가 있으면 그 수까지만 채운다.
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
    if (next.flows[flow.id] || gated(flow)) continue
    const length = lengths[flow.route[0]]
    if (length === undefined) continue
    let added: Packet[] = []
    if (flow.mode === 'burst') {
      added = burstPackets({ flow, nextId: next.nextId, head: paused ? length * 0.7 : 0 })
    } else if ((flow.rate ?? 0) > 0) {
      const spacing = speedOf(flow.kind) / (flow.rate ?? 1)
      const n = flow.max !== undefined ? Math.min(flow.max, 1) : Math.floor(length / spacing)
      added = Array.from({ length: n }, (_, k) => ({
        id: next.nextId + k,
        flow: flow.id,
        leg: 0,
        // 한 바퀴에 하나인 흐름은 첫 선의 40%에 하나만 둔다
        dist: flow.max !== undefined ? length * 0.4 : (k + 0.5) * spacing,
        back: false,
        kind: flow.kind,
        wait: 0,
        hold: 0,
        seq: k,
      }))
    }
    next = {
      packets: [...next.packets, ...added].slice(0, MAX_PACKETS),
      flows: { ...next.flows, [flow.id]: { acc: 0, started: true, sent: true, ...(flow.mode === 'stream' ? { count: added.length } : {}) } },
      nextId: next.nextId + added.length,
    }
  }
  return next
}

/** 경로 끝에서 실패하는지 본다. failAt(정해진 차례)이 있으면 그것만 보고 random을 부르지 않는다 */
const failsHere = ({ flow, p, random }: { flow: Flow; p: Packet; random: () => number }) =>
  flow.failAt !== undefined ? p.seq !== undefined && flow.failAt.includes(p.seq) : flow.fail !== undefined && random() < flow.fail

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

    if (routeEnd && failsHere({ flow, p, random })) {
      events.push({ type: 'fail', link: linkId, back: false, ring, flow: flow.id, end: true })
      // N12: 끝에서 bad로 바뀌어 경로를 거꾸로 돌아온다(돌아와 닿으면 사라진다)
      if (flow.failBounce) {
        p.back = true
        p.kind = 'bad'
        p.dist = 0
        packets.push(p)
      }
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
      events.push({ type: 'arrive', link: linkId, back: false, ring, flow: flow.id, end: false })
      p.back = true
      p.kind = flow.returnKind ?? p.kind
      p.dist = 0
      p.hold = flow.hold ?? 0
      packets.push(p)
      continue
    }
    // N12: 실패 고리 뒤에 도착 고리가 또 뜨면 성공처럼 보이므로, 돌아온 실패 패킷은 출발점에 도착 고리를 그리지 않는다
    const bounced = flow.failBounce && p.back && p.kind === 'bad'
    events.push({ type: 'arrive', link: linkId, back: p.back, ring: bounced ? false : ring, flow: flow.id, end: true })
  }

  // 새 패킷은 이동이 끝난 뒤에 만들므로, 만들어진 프레임에는 출발점에 있다.
  // follow 흐름은 따르는 흐름이 이번 프레임에 낸 수를 읽으므로 뒤에 돈다
  const flowStates: Record<string, FlowState> = {}
  for (const [id, fs] of Object.entries(state.flows)) flowStates[id] = { ...fs, emitted: 0 }
  let nextId = state.nextId
  const inFlight = (id: string) => packets.reduce((n, p) => n + (p.flow === id ? 1 : 0), 0)

  // 묶음이 다 지나갔는지 본다(after가 읽는다). 그려지지 않은 선(이 배치에 없는 물건의 선)의 묶음은, 그 묶음을 기다리는 흐름이
  // 멈추지 않도록 지나간 것으로 본다(15강: 좁은 배치에는 휴대폰이 없어 질문 묶음이 없다)
  for (const flow of flows) {
    const fs = flowStates[flow.id]
    if (flow.mode === 'burst' && lengths[flow.route[0]] === undefined && !fs?.done) flowStates[flow.id] = { acc: 0, started: true, sent: true, emitted: 0, done: true }
    // 묶음을 내보낸(sent) 뒤 날아가는 패킷이 없을 때만 끝난 것으로 본다. 지연 시간 동안(started이지만 아직 내보내지 않음) 끝난 것으로 보면
    // 묶음이 한 번도 나가지 않았다(15강 도구 결과, 5강 번호로 꺼내기)
    else if (flow.mode === 'burst' && fs?.sent && !fs.done && inFlight(flow.id) === 0) flowStates[flow.id] = { ...fs, done: true }
  }

  const ordered = [...flows.filter((f) => f.follow === undefined), ...flows.filter((f) => f.follow !== undefined)]
  for (const flow of ordered) {
    // 그려지지 않은 선(길이를 모르는 선)에서 시작하는 흐름은 패킷을 만들지 않는다
    if (lengths[flow.route[0]] === undefined) continue
    const fs: FlowState = flowStates[flow.id] ?? { acc: 0, started: false, emitted: 0 }
    // 먼저 끝나야 하는 묶음이 아직이면 기다린다
    if (flow.after !== undefined && !afterIds(flow).every((id) => flowStates[id]?.done)) {
      flowStates[flow.id] = { acc: 0, started: false, emitted: 0 }
      continue
    }
    // 지연: 시작 조건이 풀린 순간부터 delay초
    const wait = fs.started ? (fs.wait ?? 0) : (flow.delay ?? 0)
    if (wait > EPS) {
      flowStates[flow.id] = { ...fs, acc: 0, started: true, wait: wait - step, emitted: 0 }
      continue
    }
    let count = fs.count ?? 0
    const emit = () => {
      packets.push({ id: nextId, flow: flow.id, leg: 0, dist: 0, back: false, kind: flow.kind, wait: 0, hold: 0, seq: count })
      nextId += 1
      count += 1
    }
    if (flow.mode === 'burst') {
      let emitted = 0
      if (!fs.sent) {
        const added = burstPackets({ flow, nextId, head: 0 })
        packets.push(...added.slice(0, Math.max(0, MAX_PACKETS - packets.length)))
        nextId += added.length
        emitted = added.length
      }
      flowStates[flow.id] = { ...fs, acc: 0, started: true, sent: true, wait: 0, emitted }
      continue
    }
    if (flow.follow !== undefined) {
      const n = flowStates[flow.follow]?.emitted ?? 0
      for (let i = 0; i < n && packets.length < MAX_PACKETS; i += 1) emit()
      flowStates[flow.id] = { acc: 0, started: true, wait: 0, emitted: n, count }
      continue
    }
    let acc = fs.acc + step * (flow.rate ?? 0)
    let emitted = 0
    while (acc >= 1 - EPS) {
      // 동시에 있을 수 있는 수가 찼으면 쌓인 발생량을 하나로 묶어 둔다(자리가 나면 바로 나간다)
      if (flow.max !== undefined && inFlight(flow.id) >= flow.max) {
        acc = 1
        break
      }
      acc -= 1
      if (packets.length >= MAX_PACKETS) continue
      emit()
      emitted += 1
    }
    flowStates[flow.id] = { acc, started: true, wait: 0, emitted, count }
  }

  return { state: { packets, flows: flowStates, nextId }, events }
}
