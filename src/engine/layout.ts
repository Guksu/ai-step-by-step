// 격자 칸 → 픽셀, 부품의 상자, 선의 경로와 끝점(anchor), 선 라벨의 자리.
// 무대의 viewBox는 그려지는 픽셀 크기와 같으므로 여기서 낸 숫자가 곧 화면의 px이다.
import { FONT_SMALL, measureBody, tagRow, textWidth, type BodyLayout } from './measure'
import type { Anchor, Cell, Entity, Lang, Mode, Scene } from './types'

export const GRID: Record<Mode, { cols: number; rows: number }> = {
  wide: { cols: 12, rows: 6 },
  tall: { cols: 6, rows: 10 },
}

/** 이 폭부터 넓은 배치. 그보다 좁으면 말풍선·모델·후보 막대가 한 줄에 들어가지 않는다 */
export const WIDE_MIN = 600
/** 무대 가장자리 여백 */
export const PAD = 8
/** 선이 출발하는 부품 가장자리에서 떨어지는 거리. 도착 쪽은 0 — 화살촉 끝이 부품의 변에 닿는다 */
export const LINK_GAP = 3
/** 마주 보는 두 선이 비켜 서는 거리(한쪽) */
export const PAIR_OFFSET = 7
export const LABEL_H = 18
const LABEL_PAD_X = 6

export type Box = { x: number; y: number; w: number; h: number }
export type Point = { x: number; y: number }

export const modeFor = (width: number): Mode => (width >= WIDE_MIN ? 'wide' : 'tall')

const cellSize = ({ mode, width, height }: { mode: Mode; width: number; height: number }) => ({
  cw: width / GRID[mode].cols,
  ch: height / GRID[mode].rows,
})

export const cellCenter = ({ cell, mode, width, height }: { cell: Cell; mode: Mode; width: number; height: number }): Point => {
  const { cw, ch } = cellSize({ mode, width, height })
  return { x: (cell[0] + 0.5) * cw, y: (cell[1] + 0.5) * ch }
}

export const cellCorner = ({ cell, mode, width, height }: { cell: Cell; mode: Mode; width: number; height: number }): Point => {
  const { cw, ch } = cellSize({ mode, width, height })
  return { x: cell[0] * cw, y: cell[1] * ch }
}

export const boxesOverlap = (a: Box, b: Box, margin = 0) =>
  a.x < b.x + b.w + margin && b.x < a.x + a.w + margin && a.y < b.y + b.h + margin && b.y < a.y + a.h + margin

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** 선분이 사각형(안쪽으로 inset만큼 줄인)을 지나는지 — Liang–Barsky 자르기 */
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

/** 점에서 사각형 테두리까지의 거리 */
export const distanceToEdge = ({ p, box }: { p: Point; box: Box }) => {
  const inside = p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.h
  if (inside) return Math.min(p.x - box.x, box.x + box.w - p.x, p.y - box.y, box.y + box.h - p.y)
  const dx = Math.max(box.x - p.x, 0, p.x - (box.x + box.w))
  const dy = Math.max(box.y - p.y, 0, p.y - (box.y + box.h))
  return Math.hypot(dx, dy)
}

// ── 선 ────────────────────────────────────────────────────

export type LinkGeom = { x1: number; y1: number; x2: number; y2: number; length: number; nx: number; ny: number }

const center = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

/** 상자 중심에서 (dx, dy) 방향으로 나가는 반직선이 가장자리와 만나는 거리 */
const edgeDistance = ({ box, dx, dy }: { box: Box; dx: number; dy: number }) => {
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx)
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy)
  return Math.min(tx, ty)
}

/** 상자 안의 점 origin에서 (dx, dy) 방향으로 나가 가장자리에 닿는 점 */
const rayToEdge = ({ box, origin, dx, dy }: { box: Box; origin: Point; dx: number; dy: number }): Point => {
  const tx = dx > 0 ? (box.x + box.w - origin.x) / dx : dx < 0 ? (box.x - origin.x) / dx : Infinity
  const ty = dy > 0 ? (box.y + box.h - origin.y) / dy : dy < 0 ? (box.y - origin.y) / dy : Infinity
  const t = Math.max(0, Math.min(tx, ty))
  return { x: origin.x + dx * t, y: origin.y + dy * t }
}

/** 정해진 끝점. auto면 null(상대 쪽을 보고 정한다) */
const fixedPoint = ({ box, anchor, toward, contentEnd }: { box: Box; anchor: Anchor; toward: Point; contentEnd?: number }): Point | null => {
  const c = center(box)
  switch (anchor) {
    case 'top':
      return { x: c.x, y: box.y }
    case 'bottom':
      return { x: c.x, y: box.y + box.h }
    case 'left':
      return { x: box.x, y: c.y }
    case 'right':
      return { x: box.x + box.w, y: c.y }
    case 'content-end': {
      // 채워진 부분의 끝. 상대가 아래에 있으면 아래 변, 위에 있으면 위 변
      const x = box.x + clamp(contentEnd ?? box.w, 4, box.w - 4)
      return { x, y: toward.y > c.y ? box.y + box.h : box.y }
    }
    default:
      return null
  }
}

/** auto 끝점: 상자 중심에서 target 쪽으로 나가 가장자리에 닿는 점 */
const autoPoint = ({ box, target }: { box: Box; target: Point }): Point => {
  const c = center(box)
  const len = Math.hypot(target.x - c.x, target.y - c.y) || 1
  const dx = (target.x - c.x) / len
  const dy = (target.y - c.y) / len
  const d = edgeDistance({ box, dx, dy })
  return { x: c.x + dx * d, y: c.y + dy * d }
}

export const linkGeometry = ({
  from,
  to,
  fromAnchor = 'auto',
  toAnchor = 'auto',
  fromContentEnd,
  toContentEnd,
  offset = 0,
  gap = LINK_GAP,
}: {
  from: Box
  to: Box
  fromAnchor?: Anchor
  toAnchor?: Anchor
  fromContentEnd?: number
  toContentEnd?: number
  offset?: number
  gap?: number
}): LinkGeom => {
  let a = fixedPoint({ box: from, anchor: fromAnchor, toward: center(to), contentEnd: fromContentEnd })
  let b = fixedPoint({ box: to, anchor: toAnchor, toward: center(from), contentEnd: toContentEnd })
  const bothAuto = !a && !b
  if (!a) a = autoPoint({ box: from, target: b ?? center(to) })
  if (!b) b = autoPoint({ box: to, target: a && !bothAuto ? a : center(from) })
  if (bothAuto) {
    // 두 끝이 모두 auto면 중심끼리 이은 선을 쓰고, 마주 보는 짝은 수직으로 비켜 세운다
    const ca = center(from)
    const cb = center(to)
    const len = Math.hypot(cb.x - ca.x, cb.y - ca.y) || 1
    const dx = (cb.x - ca.x) / len
    const dy = (cb.y - ca.y) / len
    const nx = -dy
    const ny = dx
    const sa = { x: ca.x + nx * offset, y: ca.y + ny * offset }
    const sb = { x: cb.x + nx * offset, y: cb.y + ny * offset }
    // 비켜 선 선도 끝점이 정확히 변 위에 오게, 옮긴 점에서 가장자리까지 잰다
    a = rayToEdge({ box: from, origin: sa, dx, dy })
    b = rayToEdge({ box: to, origin: sb, dx: -dx, dy: -dy })
  }
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const dx = (b.x - a.x) / len
  const dy = (b.y - a.y) / len
  const x1 = a.x + dx * gap
  const y1 = a.y + dy * gap
  return { x1, y1, x2: b.x, y2: b.y, length: Math.max(0, len - gap), nx: -dy, ny: dx }
}

export const pointOnLink = ({ geom, dist, back }: { geom: LinkGeom; dist: number; back: boolean }): Point => {
  const d = clamp(dist, 0, geom.length)
  const t = geom.length === 0 ? 0 : (back ? geom.length - d : d) / geom.length
  return { x: geom.x1 + (geom.x2 - geom.x1) * t, y: geom.y1 + (geom.y2 - geom.y1) * t }
}

const T_CANDIDATES = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78]

/** 선 옆에 라벨 상자를 둔다. 부품·다른 라벨·다른 선·무대 밖을 피해 첫 번째로 맞는 자리를 고른다 */
export const placeLabel = ({
  geom,
  size,
  obstacles,
  lines = [],
  bounds,
}: {
  geom: LinkGeom
  size: { w: number; h: number }
  obstacles: Box[]
  lines?: LinkGeom[]
  bounds: { w: number; h: number }
}): Box => {
  // 수직 방향으로 라벨 상자가 선에 닿지 않을 거리
  const away = (Math.abs(geom.nx) * size.w + Math.abs(geom.ny) * size.h) / 2 + 4
  const candidates: Box[] = []
  for (const side of [1, -1]) {
    for (const t of T_CANDIDATES) {
      const cx = geom.x1 + (geom.x2 - geom.x1) * t + geom.nx * away * side
      const cy = geom.y1 + (geom.y2 - geom.y1) * t + geom.ny * away * side
      candidates.push({ x: cx - size.w / 2, y: cy - size.h / 2, w: size.w, h: size.h })
    }
  }
  const inside = (b: Box) => b.x >= PAD / 2 && b.y >= PAD / 2 && b.x + b.w <= bounds.w - PAD / 2 && b.y + b.h <= bounds.h - PAD / 2
  const clearOfLines = (b: Box) =>
    lines.every((l) => !segmentHitsBox({ a: { x: l.x1, y: l.y1 }, b: { x: l.x2, y: l.y2 }, box: b, inset: -2 }))
  const free = candidates.find((b) => inside(b) && obstacles.every((o) => !boxesOverlap(b, o, 2)) && clearOfLines(b))
  return free ?? candidates.find((b) => inside(b) && obstacles.every((o) => !boxesOverlap(b, o, 2))) ?? candidates.find(inside) ?? candidates[0]
}

// ── 장면 ──────────────────────────────────────────────────

export type EntityLayout = Box & {
  body: BodyLayout
  /** 상자 안에서 몸의 왼쪽 위 */
  bodyX: number
  bodyY: number
  tags: ReturnType<typeof tagRow>
  /** 선이 닿는 사각형(무대 좌표) — 띠는 막대, 휴대폰은 몸 */
  anchor: Box
}

export type LinkLayout = LinkGeom & { label?: { box: Box; text: string } }

export type SceneLayout = {
  mode: Mode
  width: number
  height: number
  boxes: Record<string, EntityLayout>
  links: Record<string, LinkLayout>
}

const CENTERED = new Set<Entity['kind']>(['card', 'device', 'store'])

export const layoutEntity = ({
  entity,
  lang,
  mode,
  width,
  height,
}: {
  entity: Entity
  lang: Lang
  mode: Mode
  width: number
  height: number
}): EntityLayout => {
  const cell = entity.at[mode]
  const centered = CENTERED.has(entity.kind)
  const anchor = centered ? cellCenter({ cell, mode, width, height }) : cellCorner({ cell, mode, width, height })
  // 글이 흐르는 부품(말풍선·조각 줄)은 놓인 자리에서 오른쪽 끝까지만 쓴다.
  // 폭이 정해진 부품(띠·막대·정산표)은 무대 폭 안이면 되고, 넘치면 아래에서 왼쪽으로 당긴다
  const flowing = entity.kind === 'bubble' || entity.kind === 'tokens'
  const maxWidth = Math.max(80, flowing ? width - Math.max(PAD, anchor.x) - PAD : width - PAD * 2)
  const body = measureBody({ entity, lang, mode, maxWidth })
  const tags = tagRow({ tags: entity.tags, lang })
  const w = Math.max(body.w, tags.w)
  const h = body.h + tags.h
  const rawX = centered ? anchor.x - w / 2 : anchor.x
  // 가운데 놓는 부품은 몸의 중심이 칸 중심에 온다(꼬리표는 아래로 붙는다)
  const rawY = centered ? anchor.y - body.h / 2 : anchor.y
  const x = clamp(rawX, PAD, Math.max(PAD, width - PAD - w))
  const y = clamp(rawY, PAD, Math.max(PAD, height - PAD - h))
  const bodyX = centered ? (w - body.w) / 2 : 0
  return {
    x,
    y,
    w,
    h,
    body,
    bodyX,
    bodyY: 0,
    tags,
    anchor: { x: x + bodyX + body.anchor.x, y: y + body.anchor.y, w: body.anchor.w, h: body.anchor.h },
  }
}

export const layoutScene = ({ scene, lang, width, height }: { scene: Scene; lang: Lang; width: number; height: number }): SceneLayout => {
  const mode = modeFor(width)
  const boxes: Record<string, EntityLayout> = {}
  for (const [id, entity] of Object.entries(scene.entities)) {
    boxes[id] = layoutEntity({ entity, lang, mode, width, height })
  }

  // 같은 두 부품 사이의 선이 둘 이상이면 비켜 세운다
  const pairCount = new Map<string, number>()
  const pairKey = (a: string, b: string) => [a, b].sort().join('|')
  const bothAuto = (l: { fromAnchor?: string; toAnchor?: string }) => (l.fromAnchor ?? 'auto') === 'auto' && (l.toAnchor ?? 'auto') === 'auto'
  for (const link of Object.values(scene.links)) {
    // 끝점을 정한 선은 이미 자리가 다르므로, 둘 다 auto인 선끼리만 짝으로 센다
    if (!bothAuto(link)) continue
    const k = pairKey(link.from, link.to)
    pairCount.set(k, (pairCount.get(k) ?? 0) + 1)
  }

  const contentEndOf = (id: string) => {
    const b = boxes[id]
    return b && b.body.kind === 'strip' ? b.body.contentEnd : undefined
  }

  const geoms: Record<string, LinkGeom> = {}
  for (const [id, link] of Object.entries(scene.links)) {
    const from = boxes[link.from]
    const to = boxes[link.to]
    if (!from || !to) continue
    const paired = bothAuto(link) && (pairCount.get(pairKey(link.from, link.to)) ?? 0) > 1
    geoms[id] = linkGeometry({
      from: from.anchor,
      to: to.anchor,
      fromAnchor: link.fromAnchor,
      toAnchor: link.toAnchor,
      fromContentEnd: contentEndOf(link.from),
      toContentEnd: contentEndOf(link.to),
      offset: paired ? PAIR_OFFSET : 0,
    })
  }

  const links: Record<string, LinkLayout> = {}
  const obstacles: Box[] = Object.values(boxes).map(({ x, y, w, h }) => ({ x, y, w, h }))
  for (const [id, link] of Object.entries(scene.links)) {
    const geom = geoms[id]
    if (!geom) continue
    let label: LinkLayout['label']
    if (link.label) {
      const text = link.label[lang]
      const size = { w: textWidth({ text, size: FONT_SMALL, bold: true }) + LABEL_PAD_X * 2, h: LABEL_H }
      const others = Object.entries(geoms)
        .filter(([other]) => other !== id)
        .map(([, g]) => g)
      const box = placeLabel({ geom, size, obstacles, lines: others, bounds: { w: width, h: height } })
      obstacles.push(box)
      label = { box, text }
    }
    links[id] = { ...geom, label }
  }
  return { mode, width, height, boxes, links }
}
