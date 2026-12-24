// 아이소메트릭 기하(docs/design.md 5.1). 화면을 모르는 순수 함수다.
// - project: 바닥 좌표 (x, y, z) → 화면 px
// - 가림: 물건은 자기 뒤(−x·−y 쪽)의 바닥을 높이만큼 가린다. 선과 패킷이 어디서 숨는지 여기서 계산한다
// - route: 두 끝점을 축에 나란한 꺾은선으로 잇는다
// - fitDrawing: 레슨의 모든 단계를 합친 그림이 카드 칸을 피해 무대에 들어가는 ox·oy·k를 찾는다
import type { Side } from './types'

export type Point = { x: number; y: number }
export type Box = { x: number; y: number; w: number; h: number }
export type Fit = { ox: number; oy: number; k: number }
export type P3 = { x: number; y: number; z?: number }

/** 아이소메트릭의 두 기울기. 바닥 x축 1은 화면에서 (0.866, 0.5)×k이므로 길이도 k다 */
export const ISO_X = 0.866
export const ISO_Y = 0.5

export const project = ({ x, y, z = 0 }: P3, { ox, oy, k }: Fit): Point => ({
  x: ox + (x - y) * ISO_X * k,
  y: oy + (x + y) * ISO_Y * k - z * k,
})

/** ox = oy = 0, k = 1 일 때의 화면 점. 맞춤은 이 점에 k를 곱하고 (ox, oy)를 더한다 */
export const unitProject = (p: P3): Point => project(p, { ox: 0, oy: 0, k: 1 })

// ── 물건의 몸 ─────────────────────────────────────────────

/** 가림을 계산하는 몸. 상자는 바닥 사각형 × 높이, 원기둥은 바닥 원 × 높이 */
export type Solid =
  | { kind: 'box'; x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }
  | { kind: 'cylinder'; cx: number; cy: number; r: number; z0: number; z1: number }

export type Box3 = { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }

/** 상자의 화면 다각형: 실루엣(6점), 윗면, +y 면(화면 왼쪽 앞), +x 면(화면 오른쪽 앞) */
export const boxPolygons = (b: Box3, fit: Fit) => {
  const P = (x: number, y: number, z: number) => project({ x, y, z }, fit)
  const { x0, y0, x1, y1, z0, z1 } = b
  return {
    top: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)],
    front: [P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)],
    side: [P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), P(x1, y0, z0)],
    silhouette: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1)],
    /** 윗면 앞 모서리(흰 선) */
    edge: [P(x0, y1, z1), P(x1, y1, z1), P(x1, y0, z1)],
  }
}

/** 원기둥의 화면 모양: 위 타원 중심·반지름, 아래 타원 중심. 바닥 원은 화면에서 축에 나란한 타원이 된다 */
export const cylinderShape = ({ cx, cy, r, z0, z1 }: { cx: number; cy: number; r: number; z0: number; z1: number }, fit: Fit) => {
  const top = project({ x: cx, y: cy, z: z1 }, fit)
  const bottom = project({ x: cx, y: cy, z: z0 }, fit)
  // (r cos t, r sin t) → ((cos t − sin t)·0.866, (cos t + sin t)·0.5)·r·k = √2 배 타원
  return { top, bottom, rx: Math.SQRT2 * ISO_X * r * fit.k, ry: Math.SQRT2 * ISO_Y * r * fit.k }
}

/**
 * 바닥의 점 q가 몸 s에 가려지는지 본다. 화면에서 q와 겹치는 몸의 점은 (q.x + t, q.y + t, t)이다.
 * 그 t가 몸의 높이 안에 있고 그 점이 몸 안이면 가려진다
 */
export const coveredAt = (q: Point, solids: Solid[]) =>
  solids.some((s) => {
    if (s.kind === 'box') {
      const lo = Math.max(s.x0 - q.x, s.y0 - q.y, s.z0)
      const hi = Math.min(s.x1 - q.x, s.y1 - q.y, s.z1)
      // 경계에 닿는 정도는 가린 것으로 보지 않는다(선의 끝이 물건의 변에 닿는다)
      return hi - lo > 1e-6 && hi > 1e-6
    }
    const t = Math.max(s.z0, Math.min(s.z1, (s.cx - q.x + (s.cy - q.y)) / 2))
    return t > 1e-6 && Math.hypot(q.x + t - s.cx, q.y + t - s.cy) < s.r - 1e-6
  })

const segLen = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/** 바닥 꺾은선 pts에서 가려진 구간들(화면 px, 시작에서 잰 거리). 1 바닥 단위마다 본다 */
export const hiddenIntervals = ({ pts, solids, k }: { pts: Point[]; solids: Solid[]; k: number }): [number, number][] => {
  const out: [number, number][] = []
  let start: number | null = null
  let walked = 0
  let last = 0
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const len = segLen(a, b)
    const n = Math.max(1, Math.ceil(len))
    for (let j = 0; j <= n; j += 1) {
      if (i > 1 && j === 0) continue
      const t = j / n
      const d = walked + len * t
      const hidden = coveredAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, solids)
      if (hidden && start === null) start = d
      if (!hidden && start !== null) {
        out.push([start * k, last * k])
        start = null
      }
      last = d
    }
    walked += len
  }
  if (start !== null) out.push([start * k, last * k])
  return out
}

// ── 선의 경로 ─────────────────────────────────────────────

const NORMALS: Record<Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }

/** 변의 바깥 방향 */
export const sideNormal = (side: Side): Point => NORMALS[side]

/** 화면에서 보이는 변: 앞쪽 두 변뿐이다. 화살촉은 여기에 닿는다 */
export const VISIBLE_SIDES: ReadonlySet<Side> = new Set(['bottom', 'right'])

export type RouteEnd = { p: Point; side: Side }

const same = (a: Point, b: Point) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9

/** 같은 점과 한 줄에 놓인 가운데 점을 뺀다 */
const tidy = (pts: Point[]) => {
  const out: Point[] = []
  for (const p of pts) {
    if (out.length && same(out[out.length - 1], p)) continue
    out.push(p)
  }
  for (let i = out.length - 2; i >= 1; i -= 1) {
    const a = out[i - 1]
    const b = out[i]
    const c = out[i + 1]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-9) out.splice(i, 1)
  }
  return out
}

/**
 * 출발 변에서 바깥으로 나가 도착 변에 바깥에서 들어오는 꺾은선. 선분은 늘 x축이나 y축에 나란하다.
 * - 나가는 방향과 들어오는 방향이 같으면 Z자(가운데 선분은 bend, 기본은 한가운데)
 * - 수직이면 ㄱ자
 * - 마주 보면 ㄷ자(bend는 돌아 나가는 곳, 기본은 둘 중 바깥쪽에서 40 더)
 */
export const route = ({ start, end, bend }: { start: RouteEnd; end: RouteEnd; bend?: number }): Point[] => {
  const s = start.p
  const e = end.p
  const out = sideNormal(start.side)
  const inward = { x: -sideNormal(end.side).x, y: -sideNormal(end.side).y }
  const alongX = out.x !== 0
  if (out.x === inward.x && out.y === inward.y) {
    if (alongX) {
      const mid = bend ?? (s.x + e.x) / 2
      return tidy([s, { x: mid, y: s.y }, { x: mid, y: e.y }, e])
    }
    const mid = bend ?? (s.y + e.y) / 2
    return tidy([s, { x: s.x, y: mid }, { x: e.x, y: mid }, e])
  }
  if (out.x === -inward.x && out.y === -inward.y) {
    if (alongX) {
      const far = bend ?? (out.x > 0 ? Math.max(s.x, e.x) + 40 : Math.min(s.x, e.x) - 40)
      return tidy([s, { x: far, y: s.y }, { x: far, y: e.y }, e])
    }
    const far = bend ?? (out.y > 0 ? Math.max(s.y, e.y) + 40 : Math.min(s.y, e.y) - 40)
    return tidy([s, { x: s.x, y: far }, { x: e.x, y: far }, e])
  }
  // 수직: 출발 방향으로 도착점의 줄까지 간 뒤 꺾는다
  const corner = alongX ? { x: e.x, y: s.y } : { x: s.x, y: e.y }
  return tidy([s, corner, e])
}

/**
 * 지나는 점(via)을 거치는 꺾은선. 이웃한 두 점이 축에 나란하지 않으면 ㄱ자 모서리를 넣는다.
 * 첫 선분은 출발 변의 바깥 방향, 끝 선분은 도착 방향을 따르고, 가운데는 x 방향을 먼저 간다
 */
export const routeVia = ({ start, end, via }: { start: RouteEnd; end: RouteEnd; via: Point[] }): Point[] => {
  const out: Point[] = [start.p]
  const firstAlongX = sideNormal(start.side).x !== 0
  const lastAlongX = sideNormal(end.side).x !== 0
  const all = [...via, end.p]
  all.forEach((p, i) => {
    const a = out[out.length - 1]
    if (a.x !== p.x && a.y !== p.y) {
      const isFirst = i === 0
      const isLast = i === all.length - 1
      const alongX = isLast ? !lastAlongX : isFirst ? firstAlongX : true
      // 끝 선분이 도착 방향을 따르려면 모서리는 (도착점의 그 축 좌표)에 놓인다
      out.push(isLast ? (lastAlongX ? { x: a.x, y: p.y } : { x: p.x, y: a.y }) : alongX ? { x: p.x, y: a.y } : { x: a.x, y: p.y })
    }
    out.push(p)
  })
  return tidy(out)
}

// ── 겹침 ──────────────────────────────────────────────────

export const boxesOverlap = (a: Box, b: Box, margin = 0) =>
  a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

/** 볼록 다각형과 사각형이 겹치는지 본다(분리축) */
export const polygonHitsBox = (pts: Point[], box: Box, margin = 0) => {
  const bx0 = box.x - margin
  const bx1 = box.x + box.w + margin
  const by0 = box.y - margin
  const by1 = box.y + box.h + margin
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  if (Math.max(...xs) <= bx0 || Math.min(...xs) >= bx1 || Math.max(...ys) <= by0 || Math.min(...ys) >= by1) return false
  const corners = [
    { x: bx0, y: by0 },
    { x: bx1, y: by0 },
    { x: bx1, y: by1 },
    { x: bx0, y: by1 },
  ]
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const nx = -(b.y - a.y)
    const ny = b.x - a.x
    const proj = (p: Point) => p.x * nx + p.y * ny
    const pp = pts.map(proj)
    const bp = corners.map(proj)
    if (Math.max(...pp) <= Math.min(...bp) || Math.max(...bp) <= Math.min(...pp)) return false
  }
  return true
}

/** 볼록 다각형 둘이 margin 안으로 가까워지는지 본다(분리축) */
export const polygonsOverlap = (a: Point[], b: Point[], margin = 0) => {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1
      const nx = -(q.y - p.y) / len
      const ny = (q.x - p.x) / len
      const pa = a.map((v) => v.x * nx + v.y * ny)
      const pb = b.map((v) => v.x * nx + v.y * ny)
      if (Math.max(...pa) + margin <= Math.min(...pb) || Math.max(...pb) + margin <= Math.min(...pa)) return false
    }
  }
  return true
}

/** 선분이 사각형(안쪽으로 inset만큼 줄인)을 지나는지 본다(Liang–Barsky 알고리즘) */
export const segmentHitsBox = ({ a, b, box, inset = 0 }: { a: Point; b: Point; box: Box; inset?: number }) => {
  const x0 = box.x + inset
  const x1 = box.x + box.w - inset
  const y0 = box.y + inset
  const y1 = box.y + box.h - inset
  if (x1 <= x0 || y1 <= y0) return false
  const dx = b.x - a.x
  const dy = b.y - a.y
  let t0 = 0
  let t1 = 1
  const clip = (p: number, q: number) => {
    if (p === 0) return q >= 0
    const r = q / p
    if (p < 0) {
      if (r > t1) return false
      if (r > t0) t0 = r
    } else {
      if (r < t0) return false
      if (r < t1) t1 = r
    }
    return true
  }
  return clip(-dx, a.x - x0) && clip(dx, x1 - a.x) && clip(-dy, a.y - y0) && clip(dy, y1 - a.y) && t0 < t1
}

// ── 맞춤 ──────────────────────────────────────────────────

/**
 * 맞춤에 넣는 그림의 조각. 모두 단위 화면 좌표(unitProject)로 적는다.
 * - poly: 볼록 다각형(물건의 실루엣). k배가 된다
 * - line: 꺾은선(선의 경로). k배가 된다
 * - rect: 크기가 px로 정해진 것(이름 라벨). 자리는 단위 점 at의 k배 + (dx, dy)
 */
export type FitShape =
  | { kind: 'poly'; pts: Point[] }
  | { kind: 'line'; pts: Point[] }
  | { kind: 'rect'; at: Point; dx: number; dy: number; w: number; h: number }

export const FIT = { margin: 24, kMin: 0.5, kMax: 0.8, kStep: 0.02, step: 6, maxSteps: 61 }
/** 카드와 그림 사이에 두고 싶은 틈(px). 큰 것부터 맞는지 보고, 가장 작은 값을 겹침의 기준으로 쓴다 */
const CLEARANCE = [36, 24, 16, 8]

type Placed = { kind: 'rect'; box: Box } | { kind: 'poly' | 'line'; pts: Point[]; bb: Box }

const bboxOf = (pts: Point[]): Box => {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const p of pts) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

const placeShape = (s: FitShape, f: Fit): Placed => {
  if (s.kind === 'rect') {
    return { kind: 'rect', box: { x: f.ox + s.at.x * f.k + s.dx, y: f.oy + s.at.y * f.k + s.dy, w: s.w, h: s.h } }
  }
  const pts = s.pts.map((p) => ({ x: f.ox + p.x * f.k, y: f.oy + p.y * f.k }))
  return { kind: s.kind, pts, bb: bboxOf(pts) }
}

const shapeHitsCard = (s: Placed, card: Box, margin: number) => {
  if (s.kind === 'rect') return boxesOverlap(s.box, card, margin)
  // 바운딩 상자가 떨어져 있으면 더 볼 것이 없다
  if (!boxesOverlap(s.bb, card, margin)) return false
  if (s.kind === 'poly') return polygonHitsBox(s.pts, card, margin)
  const grown = { x: card.x - margin, y: card.y - margin, w: card.w + margin * 2, h: card.h + margin * 2 }
  for (let i = 1; i < s.pts.length; i += 1) if (segmentHitsBox({ a: s.pts[i - 1], b: s.pts[i], box: grown })) return true
  return false
}

const axisValues = (lo: number, hi: number) => {
  const n = Math.min(FIT.maxSteps, Math.max(1, Math.ceil((hi - lo) / FIT.step) + 1))
  return n === 1 ? [(lo + hi) / 2] : Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1))
}

/**
 * 그림 전체가 무대 안(여백 24)에 들어가고 카드와 겹치지 않는 가장 큰 k(0.5~0.8)와 그때의 (ox, oy).
 * 같은 k 안에서는 카드와의 틈이 넓은 자리, 그다음 가운데에 가까운 자리를 고른다.
 * 맞는 자리가 없으면 k = 0.5에서 가운데에 두고 ok = false.
 */
export const fitDrawing = ({
  width,
  height,
  shapes,
  cards,
  groups,
  margin = FIT.margin,
}: {
  width: number
  height: number
  shapes: FitShape[]
  cards: Box[]
  /** 무대 가장자리 여백(기본 24) */
  margin?: number
  /** 장면마다 따로 피할 때 쓴다. 그 장면의 그림 조각(shapes의 번호)과 그 장면의 카드. 없으면 모두가 모두를 피한다 */
  groups?: { shapes: number[]; cards: Box[] }[]
}): Fit & { ok: boolean } => {
  const pairs = groups ?? [{ shapes: shapes.map((_, i) => i), cards }]
  const { kMin, kMax, kStep } = FIT
  const bounds = (k: number) => {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const s of shapes) {
      const placed = placeShape(s, { ox: 0, oy: 0, k })
      const pts =
        placed.kind === 'rect'
          ? [
              { x: placed.box.x, y: placed.box.y },
              { x: placed.box.x + placed.box.w, y: placed.box.y + placed.box.h },
            ]
          : placed.pts
      for (const p of pts) {
        x0 = Math.min(x0, p.x)
        y0 = Math.min(y0, p.y)
        x1 = Math.max(x1, p.x)
        y1 = Math.max(y1, p.y)
      }
    }
    return { x0, y0, x1, y1 }
  }
  const clear = (placed: Placed[], m: number) => pairs.every((g) => g.shapes.every((i) => g.cards.every((c) => !shapeHitsCard(placed[i], c, m))))
  const steps = Math.round((kMax - kMin) / kStep)
  const tightest = CLEARANCE[CLEARANCE.length - 1]
  for (let i = 0; i <= steps; i += 1) {
    const k = Math.round((kMax - i * kStep) * 1000) / 1000
    const b = bounds(k)
    const oxLo = margin - b.x0
    const oxHi = width - margin - b.x1
    const oyLo = margin - b.y0
    const oyHi = height - margin - b.y1
    if (oxHi < oxLo - 1e-9 || oyHi < oyLo - 1e-9) continue
    const cx = (oxLo + oxHi) / 2
    const cy = (oyLo + oyHi) / 2
    // 겹치지 않는 자리(틈 8)를 모두 찾고, 그중 가운데에 가까운 것부터 틈이 넓은 자리를 고른다
    const feasible: { ox: number; oy: number; placed: Placed[]; dist: number }[] = []
    for (const ox of axisValues(oxLo, oxHi)) {
      for (const oy of axisValues(oyLo, oyHi)) {
        const placed = shapes.map((s) => placeShape(s, { ox, oy, k }))
        if (clear(placed, tightest)) {
          feasible.push({ ox, oy, placed, dist: Math.hypot(ox - cx, oy - cy) })
        }
      }
    }
    if (!feasible.length) continue
    feasible.sort((p, q) => p.dist - q.dist)
    let best = feasible[0]
    let bestTier = 0
    for (const cand of feasible.slice(0, 400)) {
      let tier = 0
      for (let t = 0; t < CLEARANCE.length - 1; t += 1) {
        const m = CLEARANCE[t]
        if (clear(cand.placed, m)) {
          tier = CLEARANCE.length - 1 - t
          break
        }
      }
      if (tier > bestTier) {
        best = cand
        bestTier = tier
      }
      if (bestTier === CLEARANCE.length - 1) break
    }
    return { ox: Math.round(best.ox * 100) / 100, oy: Math.round(best.oy * 100) / 100, k, ok: true }
  }
  const b = bounds(kMin)
  return { ox: (width - (b.x1 - b.x0)) / 2 - b.x0, oy: (height - (b.y1 - b.y0)) / 2 - b.y0, k: kMin, ok: false }
}

// ── 바닥 영역(N6) ─────────────────────────────────────────

/**
 * 바닥에 눕힌 둥근 네모의 바닥 점들(높이 0). 모서리마다 반지름 r의 사분원을 6조각으로 나눈다.
 * 화면에서는 기울어진 타원 호가 되어 다른 물건의 둥근 모서리와 어울린다
 */
export const zoneFloor = ({ foot, r }: { foot: { x0: number; y0: number; x1: number; y1: number }; r: number }): Point[] => {
  const rr = Math.max(0, Math.min(r, (foot.x1 - foot.x0) / 2, (foot.y1 - foot.y0) / 2))
  const corners = [
    { cx: foot.x1 - rr, cy: foot.y0 + rr, a0: -Math.PI / 2 },
    { cx: foot.x1 - rr, cy: foot.y1 - rr, a0: 0 },
    { cx: foot.x0 + rr, cy: foot.y1 - rr, a0: Math.PI / 2 },
    { cx: foot.x0 + rr, cy: foot.y0 + rr, a0: Math.PI },
  ]
  const n = 6
  return corners.flatMap(({ cx, cy, a0 }) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + (i / n) * (Math.PI / 2)
      return { x: cx + rr * Math.cos(a), y: cy + rr * Math.sin(a) }
    }),
  )
}
