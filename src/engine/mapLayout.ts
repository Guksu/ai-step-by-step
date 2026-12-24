// 단어 지도(5강)의 판 위 배치: 점의 자리(바닥 좌표 → 화면), 거리 선, 이름의 자리.
// 점은 데이터 좌표 그대로 놓고 옮기지 않는다. 빽빽한 곳에서 이름이 겹치면 이름의 자리만 옮긴다.
// 거리는 보는 단어에서 잰 단어의 이름 뒤에 붙인다("환불 0.6"). 따로 라벨을 두면 선이 짧을 때 라벨이 이웃 단어 곁으로 밀려나
// 다른 단어의 거리처럼 읽혔다.
// 이름은 늘 자기 점에 가장 가깝게 둔다. 다른 점이 더 가까우면 그 점의 이름으로 읽히므로 그런 자리는 고르지 않는다. 어느 점도 덮지 않는다.
// 이름은 되도록 판 윗면 안에 두되, 빽빽한 곳에서는 판 밖으로 조금 나가도 된다(무대 안이고 다른 물건·카드·선과 겹치지 않을 때).
// 맞춤(ox·oy·k)은 판의 모양만 보고 정하므로, 이름이 무대 밖으로 나가는 자리는 여기서 고르지 않는다.
import { boxesOverlap, polygonHitsBox, project, segmentHitsBox, type Box, type Fit, type Point } from './iso'
import { FONT, FONT_SMALL, pickLang, pickMode, textWidth } from './measure'
import type { Lang, MapEntity, Mode } from './types'

/**
 * 판의 치수. h: 판의 두께(낮은 판), margin: 데이터 범위 둘레의 여백(판 한 변에 대한 비율). 작을수록 점 사이가 넓어 이름이 들어갈 자리가 많다.
 *   모서리 점의 이름은 판 밖으로 조금 나간다,
 * dot·focus: 점의 화면 반지름(가로. 세로는 아이소메트릭 비율 0.577), labelH: 이름 글자 칸의 높이, gap: 점과 이름 사이,
 * distGap: 이름과 그 뒤 거리 수 사이, inPlate: 판 밖으로 나가도 되는 폭,
 * far: 이름을 점에서 더 떼어 놓아 보는 거리(px). 8을 넘기면 이웃 점의 이름처럼 읽힌다,
 * nearer: 다른 점이 자기 점보다 이만큼 더 멀어야 한다(이름 칸에서 점 가운데까지, px)
 */
export const MAP = { h: 10, margin: 0.05, dot: 5.5, focus: 7.5, query: 8.5, ratio: 0.577, labelH: 16, gap: 3, distGap: 4, inPlate: 2, far: [0, 2, 4, 6, 8], farther: [12, 16, 20], nearer: 2 } as const

/** 당기는 선의 굵기(px). 강도에 따라 정하고, 지도 위 이름을 가리지 않도록 단어 줄의 연결보다 가늘게 한다 */
export const pullWidth = (pct: number) => Math.round((0.8 + pct * 0.06) * 10) / 10

/** 반드시 지켜야 하는 조건을 어긴 자리의 벌점. 서로 겹칠 때의 벌점 100보다 커서 이 자리는 찾기에서 쓰지 않는다 */
const HARD = 150

/** query(N5): 질문 점. 원판 대신 바닥에 누운 마름모를 질문 색으로 그린다 */
export type MapDotState = 'query' | 'focus' | 'near' | 'plain' | 'dim'

/** N5 점 수의 상한. 이름 없는 점은 이름 자리를 찾는 계산을 늘리지 않지만, 그리는 요소는 늘어난다 */
export const MAP_MAX_DOTS = 60
/** N5 칸 수의 상한(한 변) */
export const MAP_MAX_REGIONS = 8

export type MapDotLayout = {
  id: string
  text: string
  state: MapDotState
  /** 점의 화면 가운데(판 윗면 위) */
  c: Point
  rx: number
  ry: number
  /** 이름 글자 칸(화면). 거리 수가 있으면 그것까지 */
  label: Box
  /** 보는 단어에서 이 단어까지의 거리(이름 뒤에 붙인다). 거리 선의 끝 단어만 */
  dist?: string
  /** 나타나는 차례(appear에 든 점만, 0부터). 없으면 바로 보인다 */
  enter?: number
  /** 미끄러져 오는 점(6강): 출발 자리 − 제자리(화면 px) */
  from?: Point
  /** 이름 없이 점만 그린다(faint로 남긴 처음 자리). label은 점 가운데의 빈 칸 */
  bare?: true
}

export type MapLineLayout = { from: string; to: string; a: Point; b: Point; text: string }

/** 당기는 선(6강): 옮겨 간 점에서 섞인 단어로 긋는다. strong은 강도가 가장 큰 것 하나 */
export type MapPullLayout = { to: string; a: Point; b: Point; width: number; pct: number; strong: boolean }

/**
 * 거리 고리(N5): 판 위에 누운 원. c는 가운데(from 점), r은 바닥 반지름, rx와 ry는 화면 타원의 반지름이다.
 * 맞춤은 판의 모양만 보고 정하므로 판 밖으로 나간 부분은 clip(판 윗면)으로 자른다
 */
export type MapRingLayout = { from: string; to: string; c: Point; r: number; rx: number; ry: number; clip: Point[] }

/** 칸(N5): 판 안쪽의 나눔 선(화면 선분)과 켠 칸의 모양(판 윗면 높이) */
export type MapRegionsLayout = { lines: [Point, Point][]; lit: Point[][] }

export type MapLayout = {
  dots: MapDotLayout[]
  lines: MapLineLayout[]
  pulls: MapPullLayout[]
  /** 판 윗면의 화면 모양(이름이 이 안에 들어간다) */
  top: Point[]
  ring?: MapRingLayout
  regions?: MapRegionsLayout
}

type Foot = { x0: number; y0: number; x1: number; y1: number }

/** 데이터 좌표 → 바닥 좌표. 가로·세로 같은 비율이라 거리가 그대로다. 화면에서도 위가 위로 보이도록 데이터의 y는 판의 뒤쪽(−y 바닥)으로 보낸다 */
export const mapFloor = ({ entity, foot, x, y }: { entity: MapEntity; foot: Foot; x: number; y: number }) => {
  const size = foot.x1 - foot.x0
  const m = size * MAP.margin
  const [dx0, dx1] = entity.domain.x
  const [dy0, dy1] = entity.domain.y
  const s = (size - m * 2) / Math.max(dx1 - dx0, dy1 - dy0)
  const cx = (dx0 + dx1) / 2
  const cy = (dy0 + dy1) / 2
  return { x: foot.x0 + size / 2 + (x - cx) * s, y: foot.y0 + size / 2 - (y - cy) * s }
}

export const mapSize = (entity: MapEntity, mode: Mode) => pickMode(entity.size, mode) ?? 300

/** 데이터 거리 → 바닥 거리(고리의 반지름). mapFloor와 같은 비율이다 */
export const mapRingRadius = ({ entity, size, dist }: { entity: MapEntity; size: number; dist: number }) => {
  const m = size * MAP.margin
  const [dx0, dx1] = entity.domain.x
  const [dy0, dy1] = entity.domain.y
  return (dist * (size - m * 2)) / Math.max(dx1 - dx0, dy1 - dy0)
}

/** N5 속성이 잘못되면(없는 점, 상한 초과) 그리기 전에 오류를 낸다. 레슨 데이터의 실수를 모르고 지나치지 않게 한다 */
const checkMap = (entity: MapEntity) => {
  const ids = new Set(entity.dots.map((d) => d.id))
  if (entity.dots.length > MAP_MAX_DOTS) throw new Error(`지도 점은 많아야 ${MAP_MAX_DOTS}개다(${entity.dots.length})`)
  if (entity.query !== undefined && !ids.has(entity.query)) throw new Error(`지도 query: 없는 점 ${entity.query}`)
  if (entity.reach && (!ids.has(entity.reach.from) || !ids.has(entity.reach.to))) throw new Error(`지도 reach: 없는 점 ${entity.reach.from} · ${entity.reach.to}`)
  const g = entity.regions
  if (g) {
    const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAP_MAX_REGIONS
    if (!ok(g.cols) || !ok(g.rows)) throw new Error(`지도 regions: 칸은 1~${MAP_MAX_REGIONS}(${g.cols} × ${g.rows})`)
    for (const [c, r] of g.lit ?? []) if (!(c >= 0 && c < g.cols && r >= 0 && r < g.rows)) throw new Error(`지도 regions: 판 밖의 켠 칸 [${c}, ${r}]`)
  }
}

const stateOf = (entity: MapEntity, id: string): MapDotState => {
  if (entity.query === id) return 'query'
  if (entity.faint?.includes(id)) return 'dim'
  if (entity.focus === id) return 'focus'
  if (entity.near?.includes(id)) return 'near'
  return entity.dim ? 'dim' : 'plain'
}

const RANK: Record<MapDotState, number> = { query: 0, focus: 0, near: 1, plain: 2, dim: 3 }

/** 이름 글자의 폭(이름 칸은 양옆 2px씩 더 넓다). 거리 수는 고정폭 숫자로 조금 작게 */
export const mapWordWidth = (text: string, state: MapDotState) => textWidth({ text, size: FONT, bold: state === 'focus' || state === 'near' || state === 'query' })
export const mapDistWidth = (dist: string) => textWidth({ text: dist, size: FONT_SMALL, mono: true, bold: true })
const labelWidth = ({ text, state, dist }: { text: string; state: MapDotState; dist?: string }) =>
  mapWordWidth(text, state) + (dist ? MAP.distGap + mapDistWidth(dist) : 0) + 4

/**
 * 볼록 다각형 안에 점이 있는지 본다(tol만큼 바깥도 안으로 친다).
 * 도는 방향은 다각형의 넓이 부호로 한 번 정한다. 점이 첫 변의 어느 쪽에 있는지로 정했을 때는 첫 변 바깥의 점을 안으로 잘못 판정했다
 */
export const insideConvex = (poly: Point[], p: Point, tol: number) => {
  let area = 0
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    area += a.x * b.y - b.x * a.y
  }
  const sign = Math.sign(area) || 1
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const cross = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len
    if (cross * sign < -tol) return false
  }
  return true
}

/** 칸에서 점까지의 거리(칸 안이면 0) */
export const boxToPoint = (b: Box, p: Point) => Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)))

/** 이름 칸 가운데 글자가 실제로 차지하는 칸(양옆 2px 여백과 위아래 1px을 뺀다). 가까운 점은 이것으로 잰다 */
export const labelInk = (b: Box): Box => ({ x: b.x + 2, y: b.y + 1, w: b.w - 4, h: b.h - 2 })

/**
 * 이름 글자를 칸의 어디에 붙일지 정한다. 자기 점에 가까운 쪽 끝에 붙인다(점이 칸 가운데 위·아래면 가운데).
 * 글자 폭은 어림이라 실제 글자가 칸보다 조금 좁다. 늘 왼쪽 끝부터 쓰면 점 왼쪽에 놓인 이름은 실제 글자가 점에서 몇 px 멀어져
 * 이웃 점이 더 가까워졌다(브라우저에서 "교환 1.1"이 "환불" 점에 더 가까웠다). 가까운 끝에 붙이면 실제 글자는 늘 칸 안에 있고
 * 점 쪽 끝이 칸과 같아서, 칸으로 확인한 "자기 점이 가장 가깝다"가 실제 글자에서도 맞는다
 */
export const labelTextAnchor = ({ box, own }: { box: Box; own: Point }): { x: number; anchor: 'start' | 'middle' | 'end' } => {
  const left = own.x - box.x
  const right = box.x + box.w - own.x
  if (Math.abs(left - right) < 2) return { x: box.x + box.w / 2, anchor: 'middle' }
  return left < right ? { x: box.x + 2, anchor: 'start' } : { x: box.x + box.w - 2, anchor: 'end' }
}

/** 이 이름 칸에서 자기 점보다 가깝거나 거의 같은 거리에 있는 다른 점(없으면 null) */
export const nearerDot = ({ box, own, others }: { box: Box; own: Point; others: { id: string; c: Point }[] }) => {
  const ink = labelInk(box)
  const mine = boxToPoint(ink, own)
  for (const o of others) if (boxToPoint(ink, o.c) < mine + MAP.nearer) return o.id
  return null
}

const boxInside = (poly: Point[], b: Box, tol: number) =>
  [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ].every((p) => insideConvex(poly, p, tol))

const dotBox = (d: { c: Point; rx: number; ry: number }, pad = 1): Box => ({ x: d.c.x - d.rx - pad, y: d.c.y - d.ry - pad, w: (d.rx + pad) * 2, h: (d.ry + pad) * 2 })

/**
 * 이름 후보(점 가운데에서 이름 칸 가운데까지). 옆, 위·아래, 비스듬히, 옆에서 조금 위·아래, 조금 더 멀리(MAP.far까지) 순서다.
 * 멀리 떼면 이웃 점의 이름처럼 읽히므로 더 멀리 떼지 않는다
 */
const labelOffsets = ({ w, h, rx, ry, fars = MAP.far }: { w: number; h: number; rx: number; ry: number; fars?: readonly number[] }): Point[] => {
  const g = MAP.gap
  const side = rx + g + w / 2
  const vert = ry + g + h / 2
  const out: Point[] = []
  for (const far of fars) {
    out.push(
      { x: side + far, y: 0 },
      { x: -side - far, y: 0 },
      { x: 0, y: -vert - far * 0.6 },
      { x: 0, y: vert + far * 0.6 },
      { x: rx * 0.4 + w / 2 + far, y: -(ry + h / 2) - far * 0.4 },
      { x: -(rx * 0.4 + w / 2) - far, y: -(ry + h / 2) - far * 0.4 },
      { x: rx * 0.4 + w / 2 + far, y: ry + h / 2 + far * 0.4 },
      { x: -(rx * 0.4 + w / 2) - far, y: ry + h / 2 + far * 0.4 },
      // 옆에 두되 글자 줄이 점보다 조금 위나 아래로 간 자리(이웃 이름이 바로 옆을 막을 때)
      { x: side + far, y: -h / 3 },
      { x: side + far, y: h / 3 },
      { x: -side - far, y: -h / 3 },
      { x: -side - far, y: h / 3 },
      // 위·아래에 두되 글자가 점의 한쪽으로 치우친 자리
      { x: w / 4, y: -vert - far * 0.6 },
      { x: -w / 4, y: -vert - far * 0.6 },
      { x: w / 4, y: vert + far * 0.6 },
      { x: -w / 4, y: vert + far * 0.6 },
      // 위·아래에 두되 글자 끝이 점 위에 오는 자리(판의 가장자리 점에서 옆과 가운데 위가 무대 밖이거나 이웃 점에 막힐 때)
      { x: w / 2 - rx, y: -vert - far * 0.6 },
      { x: -w / 2 + rx, y: -vert - far * 0.6 },
      { x: w / 2 - rx, y: vert + far * 0.6 },
      { x: -w / 2 + rx, y: vert + far * 0.6 },
    )
  }
  return out
}

/**
 * 서로 겹치지 않는 조합 가운데 벌점(base)의 합이 가장 작은 것을 깊이 우선으로 찾는다.
 * 매번 남은 후보가 가장 적은 것을 먼저 고르고(같으면 앞 번호), 하나를 고를 때마다 나머지의 후보에서 그것과 겹치는 것을 지운다.
 * 후보가 하나도 남지 않은 것이 생기면 그 가지는 그만 찾는다. 남은 것의 가장 작은 벌점을 더해도 지금 답보다 크면 역시 그만 찾는다.
 * 벌점이 limit 이상인 후보(무대 밖, 판 밖 물건과 겹침)는 쓰지 않는다. 살펴본 노드가 budget을 넘으면 그때까지 찾은 가장 좋은 답을 낸다(없으면 null).
 * 첫 답을 찾은 뒤에는 노드를 polish개만 더 살펴본다. 첫 답도 벌점이 작은 후보부터 고른 것이라 대개 충분하고, 끝까지 찾으면 느리다
 */
const exactPick = ({
  options,
  hits,
  limit,
  budget,
  polish = 3000,
}: {
  options: { box: Box; base: number }[][]
  hits: (i: number, c: number, j: number, o: number) => boolean
  limit: number
  budget: number
  polish?: number
}): number[] | null => {
  const n = options.length
  const start = options.map((o) => o.map((_, c) => c).filter((c) => o[c].base < limit).sort((a, b) => o[a].base - o[b].base || a - b))
  if (start.some((d) => d.length === 0)) return null
  const pick: number[] = options.map(() => -1)
  let best: number[] | null = null
  let bestCost = Infinity
  let nodes = 0
  let limitNodes = budget
  const walk = ({ doms, cost, left }: { doms: number[][]; cost: number; left: number }) => {
    if (left === 0) {
      if (cost < bestCost) {
        if (!best) limitNodes = Math.min(budget, nodes + polish)
        bestCost = cost
        best = [...pick]
      }
      return
    }
    let i = -1
    let bound = cost
    for (let j = 0; j < n; j += 1) {
      if (pick[j] >= 0) continue
      bound += options[j][doms[j][0]].base
      if (i < 0 || doms[j].length < doms[i].length) i = j
    }
    if (bound >= bestCost) return
    for (const c of doms[i]) {
      nodes += 1
      if (nodes > limitNodes) return
      if (cost + options[i][c].base + (bound - cost - options[i][doms[i][0]].base) >= bestCost) break
      const next: number[][] = []
      let dead = false
      for (let j = 0; j < n && !dead; j += 1) {
        if (j === i || pick[j] >= 0) {
          next.push(doms[j])
          continue
        }
        const kept = doms[j].filter((o) => !hits(i, c, j, o))
        if (!kept.length) dead = true
        next.push(kept)
      }
      if (dead) continue
      pick[i] = c
      walk({ doms: next, cost: cost + options[i][c].base, left: left - 1 })
      pick[i] = -1
    }
  }
  walk({ doms: start, cost: 0, left: n })
  // best는 walk 안에서 바뀌는데 타입 좁히기는 그것을 모른다
  return best as number[] | null
}

/**
 * 후보 묶음마다 하나씩 고른다. 먼저 차례로(앞서 고른 것만 피해) 고르고, 그다음 몇 번 돌며 각자 다른 것을 모두 피하는 더 나은 자리로 옮긴다.
 * 차례로만 고르면 앞선 것이 뒤의 유일한 자리를 차지해 빽빽한 곳에서 겹친다. base: 자리 자체의 벌점, clash: 서로 겹칠 때의 벌점
 */
const repair = ({ options, clash, gap }: { options: { box: Box; base: number }[][]; clash: number; gap: number }) => {
  const n = options.length
  // 찾는 동안 같은 두 칸을 수만 번 비교하므로 후보끼리 겹치는지를 미리 한 번에 재 둔다(두 틈 모두)
  const off: number[] = []
  let total = 0
  for (const o of options) {
    off.push(total)
    total += o.length
  }
  const flat = options.flat()
  // 1: gap만큼 띄우면 겹친다, 2: 1px만 띄워도 겹친다
  const clashOf = new Uint8Array(total * total)
  // 왼쪽 끝 차례로 늘어놓고, 오른쪽으로 gap보다 멀어지면 그만 본다(멀리 떨어진 두 칸은 비교하지 않는다)
  const byX = flat.map((_, a) => a).sort((a, b) => flat[a].box.x - flat[b].box.x)
  for (let p = 0; p < total; p += 1) {
    const a = byX[p]
    const A = flat[a].box
    for (let q = p + 1; q < total; q += 1) {
      const b = byX[q]
      if (flat[b].box.x > A.x + A.w + gap) break
      if (!boxesOverlap(A, flat[b].box, gap)) continue
      const v = boxesOverlap(A, flat[b].box, 1) ? 2 : 1
      clashOf[a * total + b] = v
      clashOf[b * total + a] = v
    }
  }
  const hits = (i: number, c: number, j: number, o: number) => clashOf[(off[i] + c) * total + off[j] + o] > 0
  const hitsTight = (i: number, c: number, j: number, o: number) => clashOf[(off[i] + c) * total + off[j] + o] === 2
  const solve = (order: number[]) => {
    const pick: number[] = options.map(() => -1)
    /** i가 c를 고를 때의 벌점. 둘을 함께 옮길 때는 skip을 계산에서 뺀다 */
    const scoreOf = (i: number, c: number, skip = -1) => {
      let f = options[i][c].base
      for (const [j, o] of pick.entries()) if (j !== i && j !== skip && o >= 0 && hits(i, c, j, o)) f += clash
      return f
    }
    const settle = () => {
      for (let pass = 0; pass < 8; pass += 1) {
        let changed = false
        for (const i of order) {
          let best = pick[i]
          let score = best >= 0 ? scoreOf(i, best) : Infinity
          for (let c = 0; c < options[i].length; c += 1) {
            const f = scoreOf(i, c)
            if (f < score - 1e-9) {
              score = f
              best = c
            }
          }
          if (best !== pick[i]) {
            pick[i] = best
            changed = true
          }
        }
        if (!changed) break
      }
    }
    settle()
    // 둘이 서로의 자리를 막아 하나씩 옮겨서는 풀리지 않는 겹침은 둘을 함께 옮겨 본다
    for (let round = 0; round < 3; round += 1) {
      let improved = false
      for (let i = 0; i < n; i += 1)
        for (let j = i + 1; j < n; j += 1) {
          if (!hits(i, pick[i], j, pick[j])) continue
          let score = scoreOf(i, pick[i]) + scoreOf(j, pick[j], i)
          let best: [number, number] | null = null
          const si = options[i].map((_, c) => scoreOf(i, c, j))
          const sj = options[j].map((_, c) => scoreOf(j, c, i))
          for (let c = 0; c < options[i].length; c += 1) {
            if (si[c] >= score) continue
            for (let d = 0; d < options[j].length; d += 1) {
              const f = si[c] + sj[d] + (hits(i, c, j, d) ? clash : 0)
              if (f < score - 1e-9) {
                score = f
                best = [c, d]
              }
            }
          }
          if (best) {
            pick[i] = best[0]
            pick[j] = best[1]
            improved = true
          }
        }
      if (!improved) break
      settle()
    }
    let total = 0
    for (let i = 0; i < n; i += 1) {
      total += options[i][pick[i]].base
      for (let j = i + 1; j < n; j += 1) if (hits(i, pick[i], j, pick[j])) total += clash
    }
    return { pick, total }
  }
  const ident = options.map((_, i) => i)
  const first = solve(ident)
  if (first.total < clash) return first.pick
  // 겹침이 남으면 서로 겹치지 않는 조합을 깊이 우선으로 찾는다. 좁은 배치의 빽빽한 무리는 하나씩 옮기는 것만으로는 풀리지 않는다.
  // 후보는 벌점이 작은 차례로 보고, 고를 후보가 적은 것부터 정한다. 노드 수에 한도를 두어 늘 정해진 시간 안에 끝난다
  const found = exactPick({ options, hits, limit: clash, budget: 60000 })
  if (found) return found
  // 3px 틈으로 답이 없으면 1px 틈으로 찾는다(이름 칸에는 양옆 2px 여백이 들어 있어 글자끼리는 닿지 않는다)
  const near = exactPick({ options, hits: hitsTight, limit: clash, budget: 60000 })
  if (near) return near
  // 그래도 없으면 고르는 차례를 바꿔 몇 번 풀고 벌점이 가장 작은 것을 쓴다(차례는 정해진 수열이라 같은 장면은 늘 같은 그림이 된다)
  let seed = 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const shuffled = () => {
    const out = [...ident]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  let best = first
  for (let t = 0; t < 10; t += 1) {
    const r = solve(t === 0 ? [...ident].reverse() : shuffled())
    if (r.total < best.total - 1e-9) best = r
  }
  return best.pick
}

/**
 * 판 위의 점·거리 선·이름(거리를 단 이름 포함)을 화면에 놓는다.
 * avoid: 이름이 판 밖의 것과 겹치지 않도록 피할 것(다른 물건의 실루엣, 카드와 라벨 칸, 선의 꺾은선)
 */
type MapInput = {
  entity: MapEntity
  foot: Foot
  fit: Fit
  lang: Lang
  width: number
  height: number
  avoid: { polys: Point[][]; boxes: Box[]; lines: Point[][] }
  /** 배치(N5: 좁은 배치에 질문 점이 있으면 질문·focus·near 점에만 이름을 단다). 없으면 넓은 배치로 본다 */
  mode?: Mode
}

/**
 * 같은 입력이면 같은 그림이므로 결과를 기억해 둔다. 빽빽한 좁은 배치에서는 자리 찾기에 수십 ms가 드는데,
 * 단계를 오가거나 언어를 바꿀 때 같은 장면을 다시 놓기 때문이다. 결과는 읽기만 하고 고치지 않는다
 */
const MEMO = new Map<string, MapLayout>()
const MEMO_MAX = 400

/** 피할 것의 좌표를 수 하나로 줄인다. 그림마다 다시 놓을 때 큰 JSON을 만들지 않도록 캐시 키를 짧게 한다 */
const hashAvoid = (avoid: MapInput['avoid']) => {
  let h = 17
  const add = (v: number) => {
    h = (Math.imul(h, 31) + Math.round(v * 64)) | 0
  }
  const addPoints = (pts: Point[]) => {
    for (const p of pts) {
      add(p.x)
      add(p.y)
    }
    add(-1)
  }
  avoid.polys.forEach(addPoints)
  for (const b of avoid.boxes) [b.x, b.y, b.w, b.h].forEach(add)
  add(-2)
  avoid.lines.forEach(addPoints)
  return `${h}:${avoid.polys.length}:${avoid.boxes.length}:${avoid.lines.length}`
}

export const layoutMap = (input: MapInput): MapLayout => {
  const { entity, foot, fit, lang, width, height, avoid } = input
  checkMap(entity)
  // 배치(mode)는 질문 점이 있는 지도에서만 그림을 바꾸므로 5·6강의 캐시 키는 그대로 둔다
  const key = [JSON.stringify(entity), foot.x0, foot.y0, foot.x1, foot.y1, fit.ox, fit.oy, fit.k, lang, width, height, hashAvoid(avoid), entity.query ? (input.mode ?? 'wide') : ''].join('|')
  const hit = MEMO.get(key)
  if (hit) return hit
  const out = placeMap(input)
  if (MEMO.size >= MEMO_MAX) MEMO.delete(MEMO.keys().next().value!)
  MEMO.set(key, out)
  return out
}

/** 미끄러져 오는 점의 출발 자리(제자리에서 잰 화면 px) */
const fromOffset = ({ entity, foot, fit, d, lang }: { entity: MapEntity; foot: Foot; fit: Fit; d: MapEntity['dots'][number]; lang: Lang }): Point => {
  const a = mapFloor({ entity, foot, x: d.from!.x, y: d.from!.y })
  const b = mapFloor({ entity, foot, x: pickLang(d.x, lang)!, y: pickLang(d.y, lang)! })
  const pa = project({ x: a.x, y: a.y, z: MAP.h }, fit)
  const pb = project({ x: b.x, y: b.y, z: MAP.h }, fit)
  return { x: pa.x - pb.x, y: pa.y - pb.y }
}

/** 칸(N5): 바닥 범위를 cols × rows로 나눈 안쪽 선과 켠 칸의 모양(판 윗면 높이) */
const regionsOf = ({ entity, foot, P }: { entity: MapEntity; foot: Foot; P: (x: number, y: number) => Point }): MapRegionsLayout | undefined => {
  const g = entity.regions
  if (!g) return undefined
  const cw = (foot.x1 - foot.x0) / g.cols
  const ch = (foot.y1 - foot.y0) / g.rows
  const lines: [Point, Point][] = []
  for (let c = 1; c < g.cols; c += 1) lines.push([P(foot.x0 + c * cw, foot.y0), P(foot.x0 + c * cw, foot.y1)])
  for (let r = 1; r < g.rows; r += 1) lines.push([P(foot.x0, foot.y0 + r * ch), P(foot.x1, foot.y0 + r * ch)])
  const lit = (g.lit ?? []).map(([c, r]) => {
    const x0 = foot.x0 + c * cw
    const y0 = foot.y0 + r * ch
    return [P(x0, y0), P(x0 + cw, y0), P(x0 + cw, y0 + ch), P(x0, y0 + ch)]
  })
  return { lines, lit }
}

/** 고리를 이름 피하기에 쓰는 꺾은선(타원 둘레 48점) */
const ringPolyline = (r: MapRingLayout): Point[] =>
  Array.from({ length: 49 }, (_, i) => {
    const t = (i / 48) * Math.PI * 2
    return { x: r.c.x + Math.cos(t) * r.rx, y: r.c.y + Math.sin(t) * r.ry }
  })

const placeMap = ({ entity, foot, fit, lang, width, height, avoid, mode }: MapInput): MapLayout => {
  const z = MAP.h
  const P = (x: number, y: number) => project({ x, y, z }, fit)
  const top = [P(foot.x0, foot.y0), P(foot.x1, foot.y0), P(foot.x1, foot.y1), P(foot.x0, foot.y1)]
  const shown = entity.shown ? entity.dots.filter((d) => entity.shown!.includes(d.id)) : entity.dots
  const appear = entity.appear ?? []
  // 좁은 배치의 질문 지도(N5)에서는 질문·focus·near 점에만 이름을 단다
  const unnamed = (state: MapDotState) => !!entity.query && mode === 'tall' && (state === 'plain' || state === 'dim')
  const dots: MapDotLayout[] = shown.map((d) => {
    const state = stateOf(entity, d.id)
    const f = mapFloor({ entity, foot, x: pickLang(d.x, lang)!, y: pickLang(d.y, lang)! })
    const rx = state === 'query' ? MAP.query : state === 'focus' ? MAP.focus : MAP.dot
    const enter = appear.indexOf(d.id)
    return {
      id: d.id,
      text: d.label ? d.label[lang] : '',
      state,
      c: P(f.x, f.y),
      rx,
      ry: rx * MAP.ratio,
      label: { x: 0, y: 0, w: 0, h: 0 },
      ...(enter >= 0 ? { enter: appear.filter((id) => shown.some((s) => s.id === id)).indexOf(d.id) } : {}),
      ...(d.from ? { from: fromOffset({ entity, foot, fit, d, lang }) } : {}),
      ...(entity.faint?.includes(d.id) || !d.label || unnamed(state) ? { bare: true as const } : {}),
    }
  })
  const byId = new Map(dots.map((d) => [d.id, d]))
  // 거리 선의 끝 단어는 이름 뒤에 거리를 붙인다
  for (const l of entity.lines ?? []) {
    const d = byId.get(l.to)
    if (d) d.dist = typeof l.text === 'string' ? l.text : l.text[lang]
  }
  const dotBoxes = dots.map((d) => dotBox(d))

  // 점 위에 선이 겹쳐 보이지 않도록 점의 가장자리에서 가장자리까지 긋는다
  const between = (p: MapDotLayout, q: MapDotLayout) => {
    const len = Math.hypot(q.c.x - p.c.x, q.c.y - p.c.y) || 1
    const ux = (q.c.x - p.c.x) / len
    const uy = (q.c.y - p.c.y) / len
    const cut = (d: MapDotLayout) => d.rx * 0.8 + 1
    return { a: { x: p.c.x + ux * cut(p), y: p.c.y + uy * cut(p) }, b: { x: q.c.x - ux * cut(q), y: q.c.y - uy * cut(q) } }
  }
  // 당기는 선(6강)은 섞인 단어마다 긋는다. 같은 두 점 사이의 거리 선은 굵은 당기는 선과 포개지므로 글자만 남긴다
  const pullFrom = entity.pulls ? byId.get(entity.pulls.from) : undefined
  const pullTo = pullFrom
    ? entity.pulls!.to.map((t) => ({ id: t.id, pct: pickLang(t.pct, lang)! })).filter((t) => t.pct > 0 && byId.has(t.id))
    : []
  const top1 = Math.max(...pullTo.map((t) => t.pct))
  const pulls: MapPullLayout[] = pullTo.map((t) => ({ to: t.id, ...between(pullFrom!, byId.get(t.id)!), width: pullWidth(t.pct), pct: t.pct, strong: t.pct === top1 }))
  const pulled = (l: { from: string; to: string }) => !!pullFrom && l.from === pullFrom.id && pullTo.some((t) => t.id === l.to)
  // 거리 선
  const segs = (entity.lines ?? []).flatMap((l) => {
    const p = byId.get(l.from)
    const q = byId.get(l.to)
    if (!p || !q || pulled(l)) return []
    return [{ line: l, ...between(p, q) }]
  })
  const segLines = segs.map((s) => [s.a, s.b])
  const pullLines = pulls.map((s) => [s.a, s.b])
  // 거리 고리(N5): 가운데는 from 점, 바닥 반지름은 두 점의 바닥 거리
  let ring: MapRingLayout | undefined
  if (entity.reach) {
    const pt = (id: string) => {
      const d = entity.dots.find((x) => x.id === id)!
      return mapFloor({ entity, foot, x: pickLang(d.x, lang)!, y: pickLang(d.y, lang)! })
    }
    const a = pt(entity.reach.from)
    const b = pt(entity.reach.to)
    const r = Math.hypot(b.x - a.x, b.y - a.y)
    ring = { from: entity.reach.from, to: entity.reach.to, c: P(a.x, a.y), r, rx: r * fit.k * Math.SQRT2 * 0.866, ry: r * fit.k * Math.SQRT2 * 0.5, clip: top }
  }
  const ringPts = ring ? ringPolyline(ring) : []

  const inStage = (b: Box) => b.x >= 2 && b.y >= 2 && b.x + b.w <= width - 2 && b.y + b.h <= height - 2
  const clearOutside = (b: Box) =>
    avoid.polys.every((p) => !polygonHitsBox(p, b, 2)) &&
    avoid.boxes.every((o) => !boxesOverlap(b, o, 3)) &&
    avoid.lines.every((pts) => pts.slice(1).every((q, i) => !segmentHitsBox({ a: pts[i], b: q, box: b, inset: -2 })))

  // 이름은 보는 단어, 가까운 단어, 나머지, 옅은 것 차례로 후보를 늘어놓고, 서로 겹치지 않는 조합을 한꺼번에 고른다.
  // 차례로만 놓으면 앞선 것이 뒤의 유일한 자리를 차지해 무리가 빽빽한 곳(반품·환불·교환)에서 겹친다.
  // 반드시 지킬 조건(어기면 쓰지 않는 자리): 무대 안, 어느 점도 덮지 않기, 자기 점이 가장 가깝기, 판 밖 물건·카드·선과 겹치지 않기.
  // 벌점이 작은 조건: 판 밖으로 조금 나가기, 거리 선 덮기
  // 옅게 남긴 처음 자리(faint)에는 이름을 달지 않는다. 옮겨 간 점의 이름("그건 · 섞은 뒤")이 같은 단어를 가리키고,
  // 좁은 배치에서는 이름 하나가 빽빽한 무리의 마지막 자리를 차지할 수 있기 때문이다
  const order = dots.filter((d) => !d.bare).sort((p, q) => RANK[p.state] - RANK[q.state])
  for (const d of dots) if (d.bare) d.label = { x: d.c.x, y: d.c.y, w: 0, h: 0 }
  const fixedFaults = (d: MapDotLayout, b: Box) => {
    let n = 0
    if (!inStage(b)) n += HARD
    if (dotBoxes.some((o) => boxesOverlap(b, o, 1))) n += HARD
    if (nearerDot({ box: b, own: d.c, others: dots.filter((o) => o !== d) })) n += HARD
    if (!clearOutside(b)) n += HARD
    if (!boxInside(top, b, MAP.inPlate)) n += 20
    for (const [a, c] of segLines) if (segmentHitsBox({ a, b: c, box: b, inset: -1 })) n += 25
    // 이름의 바탕 테두리가 가는 선 위에 그려져 글자가 읽히므로, 당기는 선을 덮는 벌점은 판 밖으로 나가는 것(20)보다 작게 둔다.
    // 그래야 판 가장자리의 이름("운동화")이 판 밖에 매달리지 않는다
    for (const [a, c] of pullLines) if (segmentHitsBox({ a, b: c, box: b, inset: -1 })) n += 8
    // 고리 선(N5)도 이름의 바탕 테두리가 선 위에 그려져 글자가 읽히므로 벌점을 작게 둔다
    if (ringPts.slice(1).some((q, i) => segmentHitsBox({ a: ringPts[i], b: q, box: b, inset: -1 }))) n += 6
    return n
  }
  const optionsAt = (fars: readonly number[]) =>
    order.map((d) => {
      const w = labelWidth({ text: d.text, state: d.state, ...(d.dist ? { dist: d.dist } : {}) })
      const h = MAP.labelH
      // 같은 점수면 점에 붙은 자리를 고르도록 가까운 후보를 조금 더 좋게 친다
      return labelOffsets({ w, h, rx: d.rx, ry: d.ry, fars }).map((o, i) => {
        const box = { x: d.c.x + o.x - w / 2, y: d.c.y + o.y - h / 2, w, h }
        return { box, base: fixedFaults(d, box) + i * 0.01 }
      })
    })
  /** 고른 자리의 벌점: 겹치는 두 이름마다 100 + 어긴 자리(HARD) */
  const faultsOf = (opts: { box: Box; base: number }[][], pick: number[]) => {
    let n = 0
    for (let i = 0; i < opts.length; i += 1) {
      if (opts[i][pick[i]].base >= HARD) n += HARD
      for (let j = i + 1; j < opts.length; j += 1) if (boxesOverlap(opts[i][pick[i]].box, opts[j][pick[j]].box, 3)) n += 100
    }
    return n
  }
  let options = optionsAt(MAP.far)
  let pick = repair({ options, clash: 100, gap: 3 })
  // 가까운 자리로는 겹침이 남을 때만 조금 더 먼 자리(12~20px)까지 본다(6강 좁은 배치 294의 섞은 점 무리).
  // 겹침 없이 풀리는 지도(5강 전부)는 이 분기에 오지 않아 그림이 그대로다
  if (faultsOf(options, pick) >= 100) {
    const wider = optionsAt([...MAP.far, ...MAP.farther])
    const again = repair({ options: wider, clash: 100, gap: 3 })
    if (faultsOf(wider, again) < faultsOf(options, pick)) {
      options = wider
      pick = again
    }
  }
  const lines: MapLineLayout[] = segs.map((s) => ({ from: s.line.from, to: s.line.to, a: s.a, b: s.b, text: typeof s.line.text === 'string' ? s.line.text : s.line.text[lang] }))
  order.forEach((d, i) => {
    d.label = options[i][pick[i]].box
  })
  const regions = regionsOf({ entity, foot, P })
  return { dots, lines, pulls, top, ...(ring ? { ring } : {}), ...(regions ? { regions } : {}) }
}

/** 판 위의 이름 칸(배치 점검에 쓰고, 다른 라벨이 피한다) */
export const mapFlats = (m: MapLayout): { id: string; box: Box }[] => m.dots.filter((d) => !d.bare).map((d) => ({ id: `maplabel:${d.id}`, box: d.label }))
