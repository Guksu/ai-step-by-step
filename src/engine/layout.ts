// 격자 칸 → 픽셀, 부품의 상자, 선의 경로, 선 라벨의 자리.
// 무대의 viewBox는 그려지는 픽셀 크기와 같으므로 여기서 낸 숫자가 곧 화면의 px이다.
import { FONT_SMALL, measureBody, tagRow, textWidth, type BodyLayout } from './measure'
import type { Cell, Entity, Lang, Mode, Scene } from './types'

export const GRID: Record<Mode, { cols: number; rows: number }> = {
  wide: { cols: 12, rows: 6 },
  tall: { cols: 6, rows: 10 },
}

/** 이 폭부터 넓은 배치 */
export const WIDE_MIN = 560
/** 무대 가장자리 여백 */
export const PAD = 8
/** 선이 부품 가장자리에서 떨어지는 거리(화살촉 자리) */
export const LINK_GAP = 6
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

// ── 선 ────────────────────────────────────────────────────

export type LinkGeom = { x1: number; y1: number; x2: number; y2: number; length: number; nx: number; ny: number }

/** 상자 중심에서 dir 방향으로 나가는 반직선이 상자 가장자리와 만나는 거리 */
const edgeDistance = ({ box, dx, dy }: { box: Box; dx: number; dy: number }) => {
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx)
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy)
  return Math.min(tx, ty)
}

export const linkGeometry = ({ from, to, offset, gap = LINK_GAP }: { from: Box; to: Box; offset: number; gap?: number }): LinkGeom => {
  const ax = from.x + from.w / 2
  const ay = from.y + from.h / 2
  const bx = to.x + to.w / 2
  const by = to.y + to.h / 2
  const len = Math.hypot(bx - ax, by - ay) || 1
  const dx = (bx - ax) / len
  const dy = (by - ay) / len
  // 진행 방향의 오른손 쪽 수직. 마주 보는 두 선은 수직이 반대라 같은 offset으로도 서로 비켜 선다
  const nx = -dy
  const ny = dx
  const sx = ax + nx * offset
  const sy = ay + ny * offset
  const ex = bx + nx * offset
  const ey = by + ny * offset
  const start = edgeDistance({ box: from, dx, dy }) + gap
  const end = edgeDistance({ box: to, dx, dy }) + gap
  const x1 = sx + dx * start
  const y1 = sy + dy * start
  const x2 = ex - dx * end
  const y2 = ey - dy * end
  return { x1, y1, x2, y2, length: Math.max(0, Math.hypot(x2 - x1, y2 - y1)), nx, ny }
}

export const pointOnLink = ({ geom, dist, back }: { geom: LinkGeom; dist: number; back: boolean }): Point => {
  const d = clamp(dist, 0, geom.length)
  const t = geom.length === 0 ? 0 : (back ? geom.length - d : d) / geom.length
  return { x: geom.x1 + (geom.x2 - geom.x1) * t, y: geom.y1 + (geom.y2 - geom.y1) * t }
}

const T_CANDIDATES = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78]

/** 선 옆에 라벨 상자를 둔다. 부품·다른 라벨·무대 밖을 피해 첫 번째로 맞는 자리를 고른다 */
export const placeLabel = ({
  geom,
  size,
  obstacles,
  bounds,
}: {
  geom: LinkGeom
  size: { w: number; h: number }
  obstacles: Box[]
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
  const free = candidates.find((b) => inside(b) && obstacles.every((o) => !boxesOverlap(b, o, 2)))
  return free ?? candidates.find(inside) ?? candidates[0]
}

// ── 장면 ──────────────────────────────────────────────────

export type EntityLayout = Box & {
  body: BodyLayout
  /** 상자 안에서 몸의 왼쪽 위 */
  bodyX: number
  bodyY: number
  tags: ReturnType<typeof tagRow>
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
  return { x, y, w, h, body, bodyX: centered ? (w - body.w) / 2 : 0, bodyY: 0, tags }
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
  for (const link of Object.values(scene.links)) {
    const k = pairKey(link.from, link.to)
    pairCount.set(k, (pairCount.get(k) ?? 0) + 1)
  }

  const links: Record<string, LinkLayout> = {}
  const obstacles: Box[] = Object.values(boxes).map(({ x, y, w, h }) => ({ x, y, w, h }))
  for (const [id, link] of Object.entries(scene.links)) {
    const from = boxes[link.from]
    const to = boxes[link.to]
    if (!from || !to) continue
    const paired = (pairCount.get(pairKey(link.from, link.to)) ?? 0) > 1
    const geom = linkGeometry({ from, to, offset: paired ? PAIR_OFFSET : 0 })
    let label: LinkLayout['label']
    if (link.label) {
      const text = link.label[lang]
      const size = { w: textWidth({ text, size: FONT_SMALL, bold: true }) + LABEL_PAD_X * 2, h: LABEL_H }
      const box = placeLabel({ geom, size, obstacles, bounds: { w: width, h: height } })
      obstacles.push(box)
      label = { box, text }
    }
    links[id] = { ...geom, label }
  }
  return { mode, width, height, boxes, links }
}
