// 장면을 화면에 배치한다(docs/design.md 5.1~5.2).
// - 물건은 바닥 좌표에 서고, 레슨 전체에 한 번 정한 맞춤(ox·oy·k)으로 화면에 옮긴다
// - 떠 있는 카드와 띠의 범례는 화면 격자 칸에 놓는다
// - 선은 바닥 위의 꺾은선이다. 물건 뒤로 지나는 구간(가려진 구간)에서는 패킷도 숨으므로 그 구간을 미리 잰다
// 무대의 viewBox는 그려지는 픽셀 크기와 같으므로 여기서 낸 숫자가 곧 화면의 px이다.
import {
  boxesOverlap,
  zoneFloor,
  cylinderShape,
  fitDrawing,
  hiddenIntervals,
  polygonHitsBox,
  project,
  route,
  routeVia,
  segmentHitsBox,
  sideNormal,
  unitProject,
  type Box,
  type Fit,
  type FitShape,
  type Point,
  type Solid,
  type P3,
} from './iso'
import { layoutMap, MAP, mapFlats, mapSize, type MapLayout } from './mapLayout'
import { layoutRow, ROW, rowFitShapes, rowFlats, rowSide, rowTiles, type RowLayout } from './rowLayout'
import { layoutStack, STACK, stackDims, stackFitShapes, stackFlats, stackSolids, stackTop, type StackLayout } from './stackLayout'
import { COMPACT_BELOW, FONT, FONT_SMALL, measureCard, measureLegend, pickMode, textWidth, type CardBody } from './measure'
import { anchoredLength, capacityLayout, LEGEND_TEXT, SPANS, spanRanges, spansHeight, spansReadable, taggedLayout, sizeOf, type DroppedPart, type Span, type SpanRange, type StripPart } from './strip'
import {
  isThing,
  type Anchor,
  type Badge,
  type Entity,
  type FloatEntity,
  type Lang,
  type Link,
  type Mode,
  type Role,
  type Scene,
  type Side,
  type StripEntity,
  type ThingEntity,
  type Tone,
} from './types'

export { boxesOverlap, segmentHitsBox, polygonHitsBox, type Box, type Point, type Fit }

export const GRID: Record<Mode, { cols: number; rows: number }> = {
  wide: { cols: 12, rows: 6 },
  tall: { cols: 6, rows: 10 },
}

/** 이 폭부터 넓은 배치다. 무대 높이를 정하는 CSS 컨테이너 쿼리와 같은 값이다 */
export const WIDE_MIN = 600
/** 카드가 무대 가장자리에서 떨어지는 거리 */
export const PAD = 12
/** 이보다 좁은 세로 배치(320 화면)는 맞춤의 여백을 줄인다 */
export const TIGHT_BELOW = 340
/** 라벨(물건 이름과 선 이름)의 높이와 좌우 여백 */
export const PILL = { h: 28, padX: 14, gap: 12 }

export const modeFor = (width: number): Mode => (width >= WIDE_MIN ? 'wide' : 'tall')

export const cellCorner = ({ cell, mode, width, height }: { cell: [number, number]; mode: Mode; width: number; height: number }): Point => ({
  x: (cell[0] * width) / GRID[mode].cols,
  y: (cell[1] * height) / GRID[mode].rows,
})

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// ── 물건의 몸(바닥 단위) ──────────────────────────────────

export const THING = {
  card: { w: 110, d: 110, h: 70 },
  device: { slab: { w: 100, d: 100, h: 10 }, body: { x: 34, y: 32, w: 16, d: 66, h: 112 } },
  store: { r: 50, h: 80 },
  strip: { d: 50, h: 26, wide: 340, tall: 260, minSeg: 48 },
  // 단어 지도(5강): 넓고 낮은 판. 한 변의 길이는 레슨이 배치마다 정한다(size)
  map: { h: MAP.h },
  // 단어 줄(6강): 칸마다 낮은 받침. 칸 줄의 밑면은 단어 수와 칸 사이(step)에서 나온다
  row: { h: ROW.h },
  // 층을 쌓은 기둥(7강). 높이는 층 수에서 나온다
  stack: { w: STACK.w, d: STACK.d },
  // 따로 놓인 종이(8강 9단계): 얇고(x) 넓고(y) 높게 선 종이 한 장
  sheet: { t: 8, w: 72, h: 92 },
} as const

export type Foot = { x0: number; y0: number; x1: number; y1: number }

export type { StripPart }

/** 창이 있는 띠의 나머지 부분(바닥 x, 절대 좌표). 바닥(foot)은 창 길이이고, 넘친 부분과 밀려난 구간은 그 밖에 놓인다 */
export type StripExtras = { room?: Span; over?: Span; dropped: DroppedPart[]; dropCapped: boolean; contentEnd: number }

export type ThingGeom = {
  foot: Foot
  /** 가림을 계산하는 몸들(자리 표시는 몸이 없다) */
  solids: Solid[]
  /** 띠의 구간(바닥 x). 밀려난 구간은 들지 않는다 */
  parts?: StripPart[]
  /** 창이 있는 띠만: 남은 자리·넘친 부분·밀려난 구간 */
  strip?: StripExtras
  /** 청크 괄호의 바닥 범위(N1, 띠 자리만큼 옮긴 x). 괄호가 있는 띠만 */
  spans?: SpanRange[]
  /** 가장 높은 곳 */
  h: number
}

export { sizeOf }

/** 띠의 청크 괄호(N1). 몸(solids)이 아니라서 선의 가림에는 영향이 없고, 맞춤과 라벨 피하기에서만 괄호를 본다 */
const stripSpans = ({ entity, parts, mode }: { entity: StripEntity; parts: StripPart[]; mode: Mode }) =>
  entity.spans?.length && !entity.ghost ? { spans: spanRanges({ spans: entity.spans, parts, mode }) } : {}

/** 띠 구간의 길이. 비율대로 나누되, 질문 9토큰처럼 아주 작은 구간도 보이도록 최소 길이를 더 준다 */
export const stripParts = ({ entity, lang, length }: { entity: StripEntity; lang: Lang; length: number }): StripPart[] => {
  // 창이 있는 띠는 따로 잰다(strip.ts). 아래는 띠 전체가 내용인, 창이 없는 띠(1강)를 재는 부분이다
  if (entity.capacity) return capacityLayout({ entity, lang, length }).parts
  // 9강의 띠(이름표 구간·빈 칸)도 strip.ts가 잰다
  if (entity.tagged) return taggedLayout({ entity, lang, length })
  const segs = entity.segments.map((s) => ({ ...s, size: sizeOf(s.size, lang) }))
  const min = THING.strip.minSeg
  const sum = Math.max(1, segs.reduce((a, s) => a + s.size, 0))
  const room = length
  // 작은 구간(비율대로 나눈 길이가 최소 길이의 1.5배보다 짧은 것)은 최소 길이 + 비율 길이의 1/3을 받는다. 그래서 아주 작아도 보이고, 수가 늘면 함께 자란다
  // (비율 길이가 1.5배인 경계에서 두 식의 값이 1.5배로 같아 끊기지 않는다). 나머지 큰 구간은 남은 길이를 비율대로 나눈다
  const share = segs.map((s) => (s.size / sum) * room)
  const small = share.map((v) => v < min * 1.5)
  const smallW = share.reduce((a, v, i) => a + (small[i] ? min + v / 3 : 0), 0)
  const bigSum = segs.reduce((a, s, i) => a + (small[i] ? 0 : s.size), 0) || 1
  const w = segs.map((s, i) => (small[i] ? min + share[i] / 3 : (s.size / bigSum) * Math.max(0, room - smallW)))
  let x = 0
  return segs.map((s, i) => {
    // 표시(mark)와 옅은 면(tone)은 창이 없는 띠에도 붙을 수 있다(3강 쇼핑몰 안내의 "환불 7일", 4강의 규칙 구간)
    const part = { id: s.id, x0: x, x1: x + w[i], role: s.role, label: s.label[lang], size: s.size, ...(s.mark ? { mark: s.mark[lang] } : {}), ...(s.mark && s.markAccent ? { markAccent: true as const } : {}), ...(s.mark && s.markSide ? { markSide: s.markSide } : {}), ...(s.tone ? { tone: s.tone } : {}) }
    x += w[i]
    return part
  })
}

export const stripLength = ({ entity, mode, lang }: { entity: StripEntity; mode: Mode; lang: Lang }) => {
  const a = entity.tagged && entity.anchor
  if (a) return anchoredLength({ entity, lang, id: a.id, length: pickMode(a.length, mode) ?? 0 })
  return pickMode(entity.width, mode) ?? THING.strip[mode]
}

/** 카드 몸 겹치기(N7): 뒤에 있는 몸을 하나마다 밀어 놓는 바닥 거리 */
export const CARD_STACK = { step: 10, tallMax: 2 } as const
/** 이 배치에서 그릴 몸의 수(좁은 배치는 2개까지) */
export const cardStackOf = (e: { stack?: 2 | 3 }, mode: Mode) => Math.min(e.stack ?? 1, mode === 'tall' ? CARD_STACK.tallMax : 3)

export const thingGeom = ({ entity, mode, lang }: { entity: ThingEntity; mode: Mode; lang: Lang }): ThingGeom => {
  const [x, y] = entity.at[mode]
  const solid = (f: Foot, z0: number, z1: number): Solid => ({ kind: 'box', ...f, z0, z1 })
  const ghost = !!entity.ghost
  switch (entity.kind) {
    case 'card': {
      const { w, d, h } = THING.card
      const foot = { x0: x, y0: y, x1: x + w, y1: y + d }
      // 겹친 몸(N7 stack)은 뒤에서 앞 순서로 넣는다. 실루엣이 맞춤, 겹침, 선 가림에 그대로 들어간다. 이름 라벨과 그림자 자리를 정하는 밑면은 앞 몸의 것이다
      const n = cardStackOf(entity, mode)
      const bodies = Array.from({ length: n }, (_, i) => {
        const back = (n - 1 - i) * CARD_STACK.step
        return solid({ x0: x - back, y0: y - back, x1: x - back + w, y1: y - back + d }, 0, h)
      })
      return { foot, solids: ghost ? [] : bodies, h }
    }
    case 'device': {
      const { slab, body } = THING.device
      const foot = { x0: x, y0: y, x1: x + slab.w, y1: y + slab.d }
      const bodyFoot = { x0: x + body.x, y0: y + body.y, x1: x + body.x + body.w, y1: y + body.y + body.d }
      return { foot, solids: ghost ? [] : [solid(foot, 0, slab.h), solid(bodyFoot, slab.h, slab.h + body.h)], h: slab.h + body.h }
    }
    case 'store': {
      const { r, h } = THING.store
      const foot = { x0: x, y0: y, x1: x + r * 2, y1: y + r * 2 }
      return { foot, solids: ghost ? [] : [{ kind: 'cylinder', cx: x + r, cy: y + r, r, z0: 0, z1: h }], h }
    }
    case 'strip': {
      const length = stripLength({ entity, mode, lang })
      const { d, h } = THING.strip
      if (!entity.capacity) {
        const foot = { x0: x, y0: y, x1: x + length, y1: y + d }
        const parts = stripParts({ entity, lang, length }).map((p) => ({ ...p, x0: p.x0 + x, x1: p.x1 + x }))
        return { foot, solids: ghost ? [] : [solid(foot, 0, h)], parts, ...stripSpans({ entity, parts, mode }), h }
      }
      const c = capacityLayout({ entity, lang, length })
      const shift = <P extends { x0: number; x1: number }>(p: P): P => ({ ...p, x0: p.x0 + x, x1: p.x1 + x })
      const parts = c.parts.map(shift)
      const extras: StripExtras = {
        ...(c.room ? { room: shift(c.room) } : {}),
        ...(c.over ? { over: shift(c.over) } : {}),
        dropped: c.dropped.map((p) => ({ ...shift(p), home: p.home + x })),
        dropCapped: c.dropCapped,
        contentEnd: c.contentEnd + x,
      }
      // 창을 아직 보이지 않는 단계에서는 바닥이 구간 끝까지다(빈 칸을 그리지 않는다)
      const foot = { x0: x, y0: y, x1: x + (entity.hideRoom ? c.contentEnd : length), y1: y + d }
      const band = (span: { x0: number; x1: number }) => solid({ x0: span.x0, y0: y, x1: span.x1, y1: y + d }, 0, h)
      const solids = ghost ? [] : [solid(foot, 0, h), ...(extras.over ? [band(extras.over)] : []), ...extras.dropped.map(band)]
      return { foot, solids, parts, strip: extras, ...stripSpans({ entity, parts, mode }), h }
    }
    case 'map': {
      const size = mapSize(entity, mode)
      const { h } = THING.map
      const foot = { x0: x, y0: y, x1: x + size, y1: y + size }
      return { foot, solids: ghost ? [] : [solid(foot, 0, h)], h }
    }
    case 'row': {
      // 밑면은 칸 줄 전체를 담는 정사각형이고(이름 라벨과 그리는 순서를 정할 때 쓴다), 몸은 칸 하나하나의 받침이다
      const size = rowSide(entity, mode)
      const { h } = THING.row
      const foot = { x0: x, y0: y, x1: x + size, y1: y + size }
      return { foot, solids: rowTiles({ entity, foot, mode }).map((t) => solid(t, 0, h)), h }
    }
    case 'stack': {
      // 학습 데이터(8강)는 밑면과 종이 사이가 다르다(stackDims). 7강의 층을 쌓은 기둥은 THING.stack 그대로다
      const { w, d, pitch } = stackDims(entity)
      const foot = { x0: x, y0: y, x1: x + w, y1: y + d }
      return { foot, solids: ghost ? [] : stackSolids({ entity, foot }), h: stackTop({ layers: entity.layers, pitch }) }
    }
    case 'sheet': {
      const { t, w, h } = THING.sheet
      const foot = { x0: x, y0: y, x1: x + t, y1: y + w }
      return { foot, solids: ghost ? [] : [solid(foot, 0, h)], h }
    }
    case 'zone': {
      // 바닥 영역(N6)은 다른 물건이 그 안에 서므로 몸을 두지 않는다. 그래서 선도 가리지 않는다
      const [w, d] = pickMode(entity.size, mode) ?? [0, 0]
      return { foot: { x0: x, y0: y, x1: x + w, y1: y + d }, solids: [], h: 0 }
    }
  }
}

/** 바닥 영역의 둥근 모서리 반지름(바닥 단위) */
export const ZONE = { r: 12 } as const

/** 영역의 바닥 둥근 네모(화면) */
export const zoneOutline = (g: ThingGeom, fit: Fit): Point[] => zoneFloor({ foot: g.foot, r: ZONE.r }).map((p) => project(p, fit))

/** 몸의 화면 실루엣(단위 좌표). 맞춤과 겹침 검사에 쓴다 */
const solidOutline = (s: Solid, fit: Fit): Point[] => {
  if (s.kind === 'box') {
    const P = (x: number, y: number, z: number) => project({ x, y, z }, fit)
    return [P(s.x0, s.y0, s.z1), P(s.x1, s.y0, s.z1), P(s.x1, s.y0, s.z0), P(s.x1, s.y1, s.z0), P(s.x0, s.y1, s.z0), P(s.x0, s.y1, s.z1)]
  }
  // 원기둥은 위·아래 타원을 감싸는 사각형으로 넉넉하게 잡는다
  const c = cylinderShape(s, fit)
  return [
    { x: c.top.x - c.rx, y: c.top.y - c.ry },
    { x: c.top.x + c.rx, y: c.top.y - c.ry },
    { x: c.bottom.x + c.rx, y: c.bottom.y + c.ry },
    { x: c.bottom.x - c.rx, y: c.bottom.y + c.ry },
  ]
}

/** 물건의 실루엣(몸이 없는 자리 표시도 바닥 상자로 잡는다) */
export const thingOutlines = (g: ThingGeom, fit: Fit): Point[][] => {
  if (g.solids.length) return g.solids.map((s) => solidOutline(s, fit))
  return [solidOutline({ kind: 'box', ...g.foot, z0: 0, z1: g.h }, fit)]
}

/** 이름 라벨이 매달리는 점. 자기 몸과 겹치지 않도록 바닥의 앞 꼭짓점(화면에서 가장 낮은 곳) 아래에 둔다 */
const pillAnchor = (g: ThingGeom): Point => ({ x: g.foot.x1, y: g.foot.y1 })

/**
 * 이름 라벨의 자리(단위 좌표의 매달리는 점 + 그 점에서 라벨 윗변까지의 px). 보통은 바닥 앞 꼭짓점 아래다.
 * 층을 쌓은 기둥(7강)은 높아서 아래쪽에 띠, 선, 휴대폰이 모이고, 이름이 그 사이에 끼면 선을 덮는다. 그래서 맨 위 뒤 꼭짓점(화면에서 가장 높은 곳)
 * 위에 단다. 기둥이 둘이면 높이가 달라서 두 이름도 저절로 다른 높이에 놓인다
 */
const pillPlace = (e: ThingEntity, g: ThingGeom): { at: P3; dy: number } => {
  if (e.kind === 'stack') return { at: { x: g.foot.x0, y: g.foot.y0, z: g.h }, dy: -PILL.gap - PILL.h }
  return { at: pillAnchor(g), dy: PILL.gap }
}

// ── 구간 표시(mark) ───────────────────────────────────────

/**
 * 구간 위에 뜬 작은 라벨(높이 24, 글자 12)과 지붕 가운데를 가리키는 짧은 세로 선.
 * 띠는 화면에서 오른쪽 아래로 내려가 오른쪽 위가 비므로, 라벨은 가리키는 점에서 왼쪽으로 lead만큼 떨어진 곳에서 시작해 오른쪽으로 뻗는다.
 * 왼쪽 위로는 앞 구간의 지붕이 올라오므로 자기 띠와 겹치지 않도록 rise만큼 띄운다.
 * 7강처럼 띠 오른쪽에 카드 열이 있어 구간의 markSide를 left로 둔 배치에서는 거꾸로, 가리키는 점에서 오른쪽으로 lead만큼 떨어진 곳에서 끝나 왼쪽으로 뻗는다
 */
export const MARK = { h: 24, padX: 10, rise: 32, lead: 10, row: 30 } as const

export type MarkLayout = {
  /** 구간 id */
  seg: string
  text: string
  role: Role
  box: Box
  /** 세로 선이 닿는 점(구간 지붕 가운데) */
  tip: Point
  dropped: boolean
  /** 강조 색 테두리(markAccent) */
  accent?: true
  /** 밀려난 구간: 띠 안의 원래 자리에서 지금 자리까지의 화면 거리. 빠져나오는 움직임이 원래 자리에서 출발한다 */
  from?: { dx: number; dy: number }
}

export const markWidth = (text: string) => textWidth({ text, size: FONT_SMALL, bold: true }) + MARK.padX * 2

/** lift: 줄 위로 띄운 라벨(markRow 1~3)이 더 올라간 거리(px, 줄마다 MARK.row). 세로 선도 그만큼 길다 */
type MarkSource = { seg: string; text: string; role: Role; roof: Required<P3>; dropped: boolean; home?: number; x0: number; accent?: true; left?: true; lift?: number }

const markSources = (g: ThingGeom, mode: Mode): MarkSource[] => {
  const cy = (g.foot.y0 + g.foot.y1) / 2
  const roof = (p: StripPart) => ({ x: (p.x0 + p.x1) / 2, y: cy, z: g.h })
  // 청크 괄호(N1)가 있으면 표시의 0줄이 괄호 묶음 위에서 시작한다. 괄호가 접혀도(12px 기준) 높이가 같아서 맞춤 k가 달라져도 표시의 높이는 바뀌지 않는다
  const over = spansHeight(g.spans ?? [])
  const liftOf = (p: StripPart) => (pickMode(p.markRow, mode) ?? 0) * MARK.row + over
  const kept = (g.parts ?? [])
    .filter((p) => p.mark)
    .map((p) => ({
      seg: p.id ?? '',
      text: p.mark!,
      role: p.role,
      roof: roof(p),
      dropped: false,
      x0: p.x0,
      ...(p.markAccent ? { accent: true as const } : {}),
      ...(pickMode(p.markSide, mode) === 'left' ? { left: true as const } : {}),
      ...(liftOf(p) > 0 ? { lift: liftOf(p) } : {}),
    }))
  const gone = (g.strip?.dropped ?? []).filter((p) => p.mark).map((p) => ({ seg: p.id ?? '', text: p.mark!, role: p.role, roof: roof(p), dropped: true, home: p.home, x0: p.x0 }))
  return [...kept, ...gone]
}

/**
 * 밀려난 더미의 토큰 수 라벨("밀려남 2,040"). 더미가 상한에 걸려 실제 비율보다 짧으면 길이로는 양을 알 수 없으므로 그때만
 * 글로 붙인다. 표시 라벨과 같은 줄, 그 오른쪽에 둔다(표시가 없으면 더미 가운데 위). 더미의 왼쪽이나 아래에 두면 좁은 배치에서
 * 그림이 넓어지거나 띠 시작과 겹친다
 */
export const DROP_TAG = { gap: 6 } as const

const dropTagSource = ({ g, lang }: { g: ThingGeom; lang: Lang }) => {
  const d = g.strip?.dropped ?? []
  if (!g.strip?.dropCapped || !d.length) return undefined
  const total = d.reduce((a, p) => a + p.size, 0)
  const text = `${LEGEND_TEXT.dropped[lang]} ${total.toLocaleString('en-US')}`
  const cy = (g.foot.y0 + g.foot.y1) / 2
  const marked = d.find((p) => p.mark)
  const at = marked
    ? { x: (marked.x0 + marked.x1) / 2, y: cy, z: g.h }
    : { x: (d[0].x0 + d[d.length - 1].x1) / 2, y: cy, z: g.h }
  const dx = marked ? -MARK.lead + markWidth(marked.mark!) + DROP_TAG.gap : -MARK.lead
  return { text, at, dx, dy: -(MARK.rise + MARK.h), w: markWidth(text) }
}

/**
 * 이름 라벨의 글자. 좁은 배치에서는 짧은 이름이 있으면 그것을 쓴다(3강: 휴대폰 둘의 "A"와 "B". 긴 라벨은 이웃 휴대폰을 덮는다).
 * 층을 쌓은 기둥에 shortBelow가 있으면 넓은 배치라도 무대가 그보다 좁을 때 짧은 이름을 쓴다(8강 학습 데이터)
 */
const thingLabel = ({ e, lang, mode, width }: { e: ThingEntity; lang: Lang; mode: Mode; width: number }): string | undefined => {
  if (e.kind === 'strip') return undefined
  const short = (e.kind === 'device' || e.kind === 'stack' || e.kind === 'zone') && e.shortLabel
  const narrow = mode === 'tall' || (e.kind === 'stack' && e.shortBelow !== undefined && width < e.shortBelow)
  return (short && narrow ? short : e.label)[lang]
}

export const pillWidth = (text: string) => textWidth({ text, size: FONT, bold: true }) + PILL.padX * 2

// ── 배지(N7) ──────────────────────────────────────────────

/**
 * 몸에 붙는 작은 라벨. 이름과 구별되도록 이름 라벨(28)보다 낮게 그리고, 높이(h)와 글자도 구간 표시(MARK)보다 조금 작다.
 * roof: 지붕의 뒤 꼭짓점(x0, y0, h. 화면에서 가장 높은 곳) 위로 gap만큼 띄우고 가운데를 맞춘다. 처음에는 오른쪽 모서리 위에 두었으나, 화면 가로 한 줄로
 * 선 카드들(영역 안의 도구, 서버 둘)에서 오른쪽 이웃 카드를 덮었다. 뒤 꼭짓점 위는 어느 이웃에게도 가리지 않는다.
 * under: 이름 라벨 아래로 gap만큼 띄우고 가운데를 맞춘다. 여럿이면 row씩 내려간다(층을 쌓은 기둥은 이름 라벨이 지붕 위에 있으므로 라벨 위로 올라간다)
 */
export const BADGE = { h: 22, padX: 9, gap: 6, row: 26 } as const

export type BadgeLayout = { box: Box; text: string; place: 'roof' | 'under'; tone?: Tone; mono?: true }

/** 물건의 배지. 몸에 붙는 작은 글자를 한 가지 방식으로 다루려고 카드의 부제(sub)와 태그(tags)도 under 배지로 읽는다(N7) */
export const badgesOf = (e: Entity): (Badge & { place: 'roof' | 'under' })[] => [
  ...(e.badges ?? []).map((b) => ({ ...b, place: b.place ?? ('roof' as const) })),
  ...(e.kind === 'card' && e.sub ? [{ text: e.sub, place: 'under' as const }] : []),
  ...(e.tags ?? []).map((t) => ({ text: t.text, place: 'under' as const, tone: t.tone })),
]

export const badgeWidth = ({ text, mono }: { text: string; mono?: boolean }) => textWidth({ text, size: FONT_SMALL, bold: true, mono: !!mono }) + BADGE.padX * 2

/** 배지 하나가 매달리는 점(바닥 + 높이)과 그 점에서의 dx(왼쪽 끝), dy(윗변). under는 가운데를 맞추므로 dx에서 w/2를 뺀다 */
const badgePlace = ({ e, g, place, nth }: { e: ThingEntity; g: ThingGeom; place: 'roof' | 'under'; nth: number }) => {
  if (place === 'roof') return { at: { x: g.foot.x0, y: g.foot.y0, z: g.h }, dx: 0, dy: -(BADGE.gap + BADGE.h), center: true }
  const p = pillPlace(e, g)
  // 층을 쌓은 기둥(stack)은 이름 라벨이 지붕 위에 떠 있고 그 아래가 몸이므로 under 배지는 라벨 위로 쌓는다
  if (e.kind === 'stack') return { at: p.at, dx: 0, dy: p.dy - BADGE.gap - BADGE.h - nth * BADGE.row, center: true }
  return { at: p.at, dx: 0, dy: p.dy + PILL.h + BADGE.gap + nth * BADGE.row, center: true }
}

const badgeSources = ({ e, g }: { e: ThingEntity; g: ThingGeom }) => {
  let under = 0
  return badgesOf(e).map((b) => ({ b, ...badgePlace({ e, g, place: b.place, nth: b.place === 'under' ? under++ : 0 }) }))
}

const layoutBadges = ({ e, g, fit, lang }: { e: ThingEntity; g: ThingGeom; fit: Fit; lang: Lang }): BadgeLayout[] =>
  badgeSources({ e, g }).map(({ b, at, dx, dy, center }) => {
    const text = b.text[lang]
    const w = badgeWidth({ text, mono: b.mono })
    const p = project(at, fit)
    return { box: { x: p.x + (center ? -w / 2 : dx), y: p.y + dy, w, h: BADGE.h }, text, place: b.place, ...(b.tone ? { tone: b.tone } : {}), ...(b.mono ? { mono: true as const } : {}) }
  })

// ── 끝점 ──────────────────────────────────────────────────

type Resolved = { side: Side; p: Point | null; fixed: boolean }

const isPerMode = (a: unknown): a is { wide: Anchor; tall: Anchor } => !!a && typeof a === 'object' && 'wide' in (a as object)

const sidePoint = (f: Foot, side: Side, at: number): Point => {
  switch (side) {
    case 'top':
      return { x: f.x0 + (f.x1 - f.x0) * at, y: f.y0 }
    case 'bottom':
      return { x: f.x0 + (f.x1 - f.x0) * at, y: f.y1 }
    case 'left':
      return { x: f.x0, y: f.y0 + (f.y1 - f.y0) * at }
    case 'right':
      return { x: f.x1, y: f.y0 + (f.y1 - f.y0) * at }
  }
}

const centerOf = (f: Foot): Point => ({ x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 })

/** 상대 쪽을 향한 변. 도착 쪽은 보이는 변(bottom·right) 가운데서 고른다 */
const facingSide = ({ f, toward, arriving }: { f: Foot; toward: Point; arriving: boolean }): Side => {
  const c = centerOf(f)
  const dx = toward.x - c.x
  const dy = toward.y - c.y
  const sides: Side[] = arriving ? ['bottom', 'right'] : ['top', 'bottom', 'left', 'right']
  let best = sides[0]
  let score = -Infinity
  for (const s of sides) {
    const n = sideNormal(s)
    const v = n.x * dx + n.y * dy
    if (v > score) {
      score = v
      best = s
    }
  }
  return best
}

const resolve = ({ g, anchor, toward, arriving }: { g: ThingGeom; anchor: Anchor; toward: Point; arriving: boolean }): Resolved => {
  if (anchor === 'content-end') return { side: 'right', p: sidePoint(g.foot, 'right', 0.76), fixed: true }
  if (typeof anchor === 'object' && 'segment' in anchor) {
    const part = g.parts?.find((p) => p.id === anchor.segment)
    if (part) return { side: 'bottom', p: { x: part.x0 + (part.x1 - part.x0) * (anchor.at ?? 0.5), y: g.foot.y1 }, fixed: true }
    return { side: 'bottom', p: null, fixed: false }
  }
  // 지붕 자리는 다리 선에서만 의미가 있다. 바닥 선에서는 상대 쪽 변으로 본다
  if (typeof anchor === 'object' && 'roof' in anchor) return { side: facingSide({ f: g.foot, toward, arriving }), p: null, fixed: false }
  if (typeof anchor === 'object') return { side: anchor.side, p: sidePoint(g.foot, anchor.side, anchor.at), fixed: true }
  const side = anchor === 'auto' ? facingSide({ f: g.foot, toward, arriving }) : anchor
  return { side, p: null, fixed: false }
}

/** 변 위의 자리. 곧은 선이 될 수 있으면 상대 끝의 옆 좌표에 맞추고, 아니면 가운데에 둔다 */
const settle = ({ g, r, other, straight }: { g: ThingGeom; r: Resolved; other: Point | null; straight: boolean }): Point => {
  if (r.p) return r.p
  const mid = sidePoint(g.foot, r.side, 0.5)
  if (!other || !straight) return mid
  const m = 14
  if (r.side === 'top' || r.side === 'bottom') {
    return other.x >= g.foot.x0 + m && other.x <= g.foot.x1 - m ? { x: other.x, y: mid.y } : mid
  }
  return other.y >= g.foot.y0 + m && other.y <= g.foot.y1 - m ? { x: mid.x, y: other.y } : mid
}

/** 다리 선의 끝점(지붕 위, 바닥 단위 + 높이) */
const roofPoint = ({ g, anchor }: { g: ThingGeom; anchor: Anchor | undefined }): Required<P3> => {
  const f = g.foot
  const cy = (f.y0 + f.y1) / 2
  // 창이 있는 띠의 지붕 자리는 내용(구간) 위에서 잰다. 남은 자리는 빈 칸이라 거기서 읽기가 나가면 안 된다
  const end = g.strip ? g.strip.contentEnd : f.x1
  // across: 지붕의 깊이(y) 자리(0은 뒤, 1은 앞). 없으면 가운데다. 단어 지도처럼 넓은 판에서 점이 없는 곳에 내려앉게 할 때 쓴다
  if (anchor && typeof anchor === 'object' && 'roof' in anchor)
    return { x: f.x0 + (end - f.x0) * anchor.roof, y: anchor.across === undefined ? cy : f.y0 + (f.y1 - f.y0) * anchor.across, z: g.h }
  const parts = g.parts ?? []
  const seg = anchor && typeof anchor === 'object' && 'segment' in anchor ? anchor : null
  const part = anchor === 'content-end' ? parts[parts.length - 1] : seg ? parts.find((p) => p.id === seg.segment) : undefined
  if (part) {
    const at = seg?.at ?? 0.5
    return { x: part.x0 + (part.x1 - part.x0) * at, y: seg?.across === undefined ? cy : f.y0 + (f.y1 - f.y0) * seg.across, z: g.h }
  }
  return { x: (f.x0 + f.x1) / 2, y: cy, z: g.h }
}

/**
 * 다리 선의 네 점. 출발 지붕에서 곧게 올라가 건너간 뒤 도착 지붕으로 곧게 내려온다.
 * 끝은 도착 물건의 둥근 테두리(stop, 바닥 단위)만큼 위에서 멈춘다
 */
/** 그 배치에서 다리 선이면 올라가는 높이, 바닥 선이면 undefined */
export const bridgeOver = (link: Link, mode: Mode): number | undefined => {
  if (link.over === undefined) return undefined
  const v = pickMode(link.over, mode)
  return v === false ? undefined : (v ?? 40)
}

export const bridgePoints = ({ link, from, to, mode, stop = 0 }: { link: Link; from: ThingGeom; to: ThingGeom; mode: Mode; stop?: number }): Required<P3>[] => {
  const pick = (a: Link['fromAnchor']) => (isPerMode(a) ? a[mode] : a)
  const a = roofPoint({ g: from, anchor: pick(link.fromAnchor) })
  const b = roofPoint({ g: to, anchor: pick(link.toAnchor) })
  const top = Math.max(a.z, b.z) + (bridgeOver(link, mode) ?? 40)
  return [a, { ...a, z: top }, { ...b, z: top }, { ...b, z: b.z + stop }]
}

/** 선 하나의 바닥 꺾은선 */
export const linkFloor = ({ link, from, to, mode }: { link: Link; from: ThingGeom; to: ThingGeom; mode: Mode }) => {
  const fa = (isPerMode(link.fromAnchor) ? link.fromAnchor[mode] : link.fromAnchor) ?? 'auto'
  const ta = (isPerMode(link.toAnchor) ? link.toAnchor[mode] : link.toAnchor) ?? 'auto'
  const a = resolve({ g: from, anchor: fa, toward: centerOf(to.foot), arriving: false })
  const b = resolve({ g: to, anchor: ta, toward: a.p ?? centerOf(from.foot), arriving: true })
  const out = sideNormal(a.side)
  const inward = sideNormal(b.side)
  // 나가는 방향과 들어오는 방향이 같은 축·같은 쪽이면(Z자) 옆 좌표를 맞춰 곧게 할 수 있다
  const straight = out.x === -inward.x && out.y === -inward.y
  const pb = settle({ g: to, r: b, other: a.p, straight })
  const pa = settle({ g: from, r: a, other: pb, straight })
  const pb2 = b.p ? pb : settle({ g: to, r: b, other: pa, straight })
  const via = link.via?.[mode]
  return {
    pts: via?.length
      ? routeVia({ start: { p: pa, side: a.side }, end: { p: pb2, side: b.side }, via: via.map(([x, y]) => ({ x, y })) })
      : route({ start: { p: pa, side: a.side }, end: { p: pb2, side: b.side }, bend: pickMode(link.bend, mode) }),
    fromSide: a.side,
    toSide: b.side,
  }
}

/** 물건의 외곽선이 바닥 변보다 바깥으로 부푼 너비(px). Thing.tsx의 부풀리는 선과 같은 방식으로 계산한다 */
export const outlineBulge = ({ entity, k }: { entity: ThingEntity; k: number }) => {
  const r = entity.kind === 'card' ? 9 : entity.kind === 'device' || entity.kind === 'map' || entity.kind === 'row' ? 8 : entity.kind === 'strip' ? 5 : 0
  if (r === 0) return 3
  return (Math.max(3, (r * k) / 0.74) + 3.2) / 2 + 1
}

/** 꺾은선의 끝을 by만큼 앞당긴다(마지막 선분 위에서) */
const pullBack = ({ pts, by }: { pts: Point[]; by: number }) => {
  const n = pts.length
  if (n < 2 || by <= 0) return pts
  const a = pts[n - 2]
  const b = pts[n - 1]
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  if (len <= by + 4) return pts
  const t = (len - by) / len
  return [...pts.slice(0, -1), { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }]
}

// ── 배치 결과 ─────────────────────────────────────────────

export type ThingLayout = {
  id: string
  entity: ThingEntity
  geom: ThingGeom
  /** 화면 실루엣들 */
  outlines: Point[][]
  /** 그리는 순서를 정하는 값: 앞 모서리의 x + y */
  depth: number
  /** 이름 라벨(화면). 띠는 범례 카드가 이름을 맡는다 */
  pill?: { box: Box; text: string }
  /** 띠 구간의 표시 라벨 */
  marks?: MarkLayout[]
  /** 밀려난 더미의 토큰 수 라벨(더미가 상한에 걸렸을 때) */
  dropTag?: { box: Box; text: string }
  /** 띠의 청크 괄호(N1) */
  spans?: SpanLayout
  /** 단어 지도의 점·거리 선·이름(5강) */
  map?: MapLayout
  /** 단어 줄의 칸·이름·연결(6강) */
  row?: RowLayout
  /** 층을 쌓은 기둥의 판·괄호·올라가기(7강) */
  stack?: StackLayout
  /** 배지(N7) */
  badges?: BadgeLayout[]
}

export type CardLayout = {
  id: string
  /** 떠 있는 카드 또는 띠(범례 카드) */
  entity: FloatEntity | StripEntity
  box: Box
  body: CardBody
}

export type LinkLayout = {
  id: string
  floor: Point[]
  /** 화면 꺾은선 */
  pts: Point[]
  /** 꼭짓점까지의 누적 길이(px) */
  cum: number[]
  length: number
  /** 물건에 가려진 구간(px) */
  hidden: [number, number][]
  /** 보이는 비율 */
  visible: number
  /** 다리 선(물건 위에 그린다). 바닥 꺾은선(floor)은 비어 있고 가려진 구간도 없다 */
  over: boolean
  fromSide: Side
  toSide: Side
  label?: { box: Box; text: string }
}

export type SceneLayout = {
  mode: Mode
  width: number
  height: number
  fit: Fit
  things: Record<string, ThingLayout>
  cards: Record<string, CardLayout>
  links: Record<string, LinkLayout>
  /** 물건을 그리는 순서(뒤 → 앞) */
  order: string[]
}

export const pointAlong = ({ link, dist }: { link: Pick<LinkLayout, 'pts' | 'cum' | 'length'>; dist: number }): Point & { angle: number } => {
  const d = clamp(dist, 0, link.length)
  for (let i = 1; i < link.pts.length; i += 1) {
    if (d <= link.cum[i] || i === link.pts.length - 1) {
      const a = link.pts[i - 1]
      const b = link.pts[i]
      const seg = link.cum[i] - link.cum[i - 1] || 1
      const t = clamp((d - link.cum[i - 1]) / seg, 0, 1)
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) }
    }
  }
  const p = link.pts[0]
  return { ...p, angle: 0 }
}

export const isHiddenAt = (link: Pick<LinkLayout, 'hidden'>, dist: number) => link.hidden.some(([a, b]) => dist >= a - 0.5 && dist <= b + 0.5)

const cumulative = (pts: Point[]) => {
  const cum = [0]
  for (let i = 1; i < pts.length; i += 1) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
  return cum
}

// ── 카드 ──────────────────────────────────────────────────

type CardInput = { id: string; entity: FloatEntity | StripEntity; at: [number, number] }

const cardInputs = (scene: Scene, mode: Mode): CardInput[] => {
  const out: CardInput[] = []
  for (const [id, e] of Object.entries(scene.entities)) {
    if (e.kind === 'strip') out.push({ id: `${id}:legend`, entity: e, at: e.legendAt[mode] })
    else if (!isThing(e)) out.push({ id, entity: e as FloatEntity, at: e.at[mode] })
  }
  return out
}

const layoutCard = ({
  input,
  lang,
  mode,
  width,
  height,
  shown,
}: {
  input: CardInput
  lang: Lang
  mode: Mode
  width: number
  height: number
  shown?: number
}): CardLayout => {
  const corner = cellCorner({ cell: input.at, mode, width, height })
  const maxWidth = Math.max(120, width - Math.max(PAD, corner.x) - PAD)
  const body =
    input.entity.kind === 'strip'
      ? measureLegend({ entity: input.entity, lang, maxWidth: width - PAD * 2 })
      : measureCard({ entity: input.entity, lang, mode, maxWidth, shown, compact: mode === 'tall' || width < COMPACT_BELOW, stageWidth: width })
  const x = clamp(corner.x, PAD, Math.max(PAD, width - PAD - body.w))
  const y = clamp(corner.y, PAD, Math.max(PAD, height - PAD - body.h))
  return { id: input.id, entity: input.entity, box: { x, y, w: body.w, h: body.h }, body }
}

/** 카드 사이의 틈 */
export const CARD_GAP = 8

/**
 * 한 장면의 카드들. 글 길이가 언어와 폭마다 달라도 카드끼리 겹치지 않도록, 격자 칸에 놓은 뒤 같은 세로 줄에서 겹치는 카드는
 * 아래 것을 밀어 내리고(위에서부터), 무대 아래로 넘친 것은 위로 당긴다(아래에서부터)
 */
export const layoutCards = ({
  scene,
  lang,
  mode,
  width,
  height,
  shown = {},
}: {
  scene: Scene
  lang: Lang
  mode: Mode
  width: number
  height: number
  shown?: Record<string, number | undefined>
}): CardLayout[] => {
  const cards = cardInputs(scene, mode).map((input) => layoutCard({ input, lang, mode, width, height, shown: shown[input.id] }))
  const sameColumn = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w
  const byY = [...cards].sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
  byY.forEach((c, i) => {
    for (const above of byY.slice(0, i)) {
      if (sameColumn(c.box, above.box) && c.box.y < above.box.y + above.box.h + CARD_GAP) c.box.y = above.box.y + above.box.h + CARD_GAP
    }
  })
  const fromBottom = [...byY].reverse()
  fromBottom.forEach((c, i) => {
    let limit = height - PAD - c.box.h
    for (const below of fromBottom.slice(0, i)) if (sameColumn(c.box, below.box)) limit = Math.min(limit, below.box.y - CARD_GAP - c.box.h)
    c.box.y = Math.max(PAD, Math.min(c.box.y, limit))
  })
  return cards
}

// ── 레슨 단위 맞춤 ────────────────────────────────────────

const LANGS: Lang[] = ['ko', 'en']

/**
 * 레슨의 모든 장면(단계·조작 값)을 합쳐 무대에 맞춘다. 두 언어의 카드를 함께 피하므로
 * 단계를 넘기거나 언어를 바꿔도 그림이 움직이지 않는다.
 */
/**
 * 맞춤에 넣는 그림 조각과 피할 카드. 테스트와 진단에서 쓰려고 이름을 붙여 둔다.
 * 카드는 같은 장면의 그림만 피하면 된다(groups). 10단계의 요약표가 6단계의 선을 피할 이유는 없다
 */
export const fitInputs = ({ scenes, width, height }: { scenes: Scene[]; width: number; height: number }) => {
  const mode = modeFor(width)
  const shapes: { name: string; shape: FitShape }[] = []
  const index = new Map<string, number>()
  const add = (name: string, s: FitShape) => {
    const key = JSON.stringify(s)
    let i = index.get(key)
    if (i === undefined) {
      i = shapes.length
      shapes.push({ name, shape: s })
      index.set(key, i)
    }
    return i
  }
  const unit = { ox: 0, oy: 0, k: 1 }
  const groups = new Map<string, { shapes: number[]; cards: { name: string; box: Box }[] }>()
  for (const whole of scenes) {
    const scene = sceneFor(whole, mode)
    const mine = new Set<number>()
    const geoms: Record<string, ThingGeom> = {}
    for (const [id, e] of Object.entries(scene.entities)) {
      if (!isThing(e)) continue
      const g = thingGeom({ entity: e, mode, lang: 'ko' })
      geoms[id] = g
      for (const o of thingOutlines(g, unit)) mine.add(add(id, { kind: 'poly', pts: o }))
      const widest = Math.max(...LANGS.map((l) => thingLabel({ e, lang: l, mode, width }) ?? '').map((t) => (t ? pillWidth(t) : 0)))
      const place = pillPlace(e, g)
      if (widest > 0) mine.add(add(`pill:${id}`, { kind: 'rect', at: unitProject(place.at), dx: -widest / 2, dy: place.dy, w: widest, h: PILL.h }))
      // 배지(N7)는 두 언어 가운데 넓은 쪽으로 잰다
      if (!e.ghost)
        badgeSources({ e, g }).forEach(({ b, at, dx, dy, center }, i) => {
          const w = Math.max(...LANGS.map((l) => badgeWidth({ text: b.text[l], mono: b.mono })))
          mine.add(add(`badge:${id}:${i}`, { kind: 'rect', at: unitProject(at), dx: center ? -w / 2 : dx, dy, w, h: BADGE.h }))
        })
      // 단어 줄의 이름(px 크기)과 연결 곡선은 판보다 밖으로 나가므로 맞춤에 넣는다
      if (e.kind === 'row' && !e.ghost) for (const r of rowFitShapes({ entity: e, foot: g.foot, mode })) mine.add(add(`${id}:${r.name}`, r.shape))
      // 층을 쌓은 기둥의 괄호 이름(px 크기)은 기둥 오른쪽 밖으로 나가므로 맞춤에 넣는다
      if (e.kind === 'stack' && !e.ghost) for (const r of stackFitShapes({ entity: e, foot: g.foot })) mine.add(add(`${id}:${r.name}`, r.shape))
      // 언어마다 구간 길이가 조금 달라도 무대 안에 들어가도록 표시 라벨(두 언어 가운데 넓은 쪽)과 세로 선도 맞춤에 넣는다
      if (e.kind === 'strip' && !e.ghost) {
        for (const lang of LANGS) {
          const gl = thingGeom({ entity: e, mode, lang })
          for (const m of markSources(gl, mode)) {
            const w = Math.max(...LANGS.map((l) => markWidth(markSources(thingGeom({ entity: e, mode, lang: l }), mode).find((x) => x.seg === m.seg)?.text ?? m.text)))
            const lift = m.lift ?? 0
            mine.add(add(`mark:${id}:${m.seg}`, { kind: 'rect', at: unitProject(m.roof), dx: m.left ? MARK.lead - w : -MARK.lead, dy: -(MARK.rise + lift + MARK.h), w, h: MARK.rise + lift + MARK.h }))
          }
          const tag = dropTagSource({ g: gl, lang })
          if (tag) mine.add(add(`droptag:${id}:${lang}`, { kind: 'rect', at: unitProject(tag.at), dx: tag.dx, dy: tag.dy, w: tag.w, h: MARK.h }))
          for (const sp of spanFitShapes({ id, e, g: gl, mode })) mine.add(add(sp.name, sp.shape))
        }
      }
    }
    for (const [id, link] of Object.entries(scene.links)) {
      const from = geoms[link.from]
      const to = geoms[link.to]
      if (!from || !to) continue
      const pts = bridgeOver(link, mode) !== undefined ? bridgePoints({ link, from, to, mode }).map((p) => unitProject(p)) : linkFloor({ link, from, to, mode }).pts.map((p) => unitProject(p))
      mine.add(add(`link:${id}`, { kind: 'line', pts }))
    }
    const cards: { name: string; box: Box }[] = []
    for (const lang of LANGS) for (const c of layoutCards({ scene, lang, mode, width, height })) cards.push({ name: c.id, box: c.box })
    const group = { shapes: [...mine].sort((a, b) => a - b), cards }
    groups.set(JSON.stringify(group), group)
  }
  return { shapes, groups: [...groups.values()] }
}

/**
 * 레슨의 모든 장면(단계·조작 값)을 합쳐 무대에 맞춘다. 두 언어의 카드를 함께 피하므로
 * 단계를 넘기거나 언어를 바꿔도 그림이 움직이지 않는다.
 */
export const fitScenes = ({ scenes, width, height }: { scenes: Scene[]; width: number; height: number }): Fit & { ok: boolean } => {
  const { shapes, groups } = fitInputs({ scenes, width, height })
  return fitDrawing({
    width,
    height,
    // 320 화면(무대 폭 340 미만)에서 여백이 24면 그림을 0.5배보다 작게 줄여야 하므로 여백을 12로 줄인다
    margin: width < TIGHT_BELOW ? 12 : 24,
    shapes: shapes.map((s) => s.shape),
    cards: [],
    groups: groups.map((g) => ({ shapes: g.shapes, cards: g.cards.map((c) => c.box) })),
  })
}

// ── 선 라벨 ───────────────────────────────────────────────

/** tall에서 이보다 짧은 선은 라벨을 생략한다(설명 칸의 "달라진 점"에 같은 말이 있다) */
export const LABEL_MIN_TALL = 60

const T_CANDIDATES = [0.5, 0.38, 0.62, 0.26, 0.74, 0.15, 0.85]

/** 꺾은선의 한 점에서 가장 가까운 거리 */
const distToPolyline = (p: Point, pts: Point[]) => {
  let best = Infinity
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1]
    const b = pts[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t))
  }
  return best
}

/**
 * 선 옆에 이름 라벨을 둔다. 어느 선의 이름인지 헷갈리지 않도록 물건, 카드, 다른 라벨, 다른 선을 피하고 자기 선에 가장 가까운 자리를 고른다.
 * 겹친 라벨보다는 라벨이 없는 편이 나으므로 맞는 자리가 없으면 null이다(설명 칸의 "달라진 점"에 같은 말이 있다)
 */
/** 바짝 붙인 선 이름(Link.labelSnug)과 선 사이의 보이는 틈 */
const SNUG_GAP = 6

/** 두 선분 사이의 가장 짧은 거리. 서로 건너면 0이고, 아니면 끝점과 상대 선분의 거리 가운데 가장 짧은 것이다 */
const segmentDistance = ({ a, b, c, d }: { a: Point; b: Point; c: Point; d: Point }) => {
  const toSeg = ({ p, s, e }: { p: Point; s: Point; e: Point }) => {
    const L = (e.x - s.x) ** 2 + (e.y - s.y) ** 2
    const u = L > 0 ? Math.max(0, Math.min(1, ((p.x - s.x) * (e.x - s.x) + (p.y - s.y) * (e.y - s.y)) / L)) : 0
    return Math.hypot(p.x - s.x - u * (e.x - s.x), p.y - s.y - u * (e.y - s.y))
  }
  const cross = (o: Point, p: Point, q: Point) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
  const crosses = cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
  if (crosses) return 0
  return Math.min(toSeg({ p: a, s: c, e: d }), toSeg({ p: b, s: c, e: d }), toSeg({ p: c, s: a, e: b }), toSeg({ p: d, s: a, e: b }))
}

const placeLabel = ({
  link,
  text,
  polys,
  boxes,
  others,
  width,
  height,
  snug = false,
}: {
  link: LinkLayout
  text: string
  polys: Point[][]
  boxes: Box[]
  others: Point[][]
  width: number
  height: number
  /** 라벨의 실제 모양(양끝 반원)으로 틈을 잰다(Link.labelSnug) */
  snug?: boolean
}): Box | null => {
  const w = pillWidth(text)
  const h = PILL.h
  const segs = link.pts
    .slice(1)
    .map((b, i) => ({ a: link.pts[i], b, len: Math.hypot(b.x - link.pts[i].x, b.y - link.pts[i].y) }))
    .sort((p, q) => q.len - p.len)
  const inside = (b: Box) => b.x >= 6 && b.y >= 6 && b.x + b.w <= width - 6 && b.y + b.h <= height - 6
  const all = [link.pts, ...others]
  // 상자로 보면 상자 모서리가 선에 걸려 바짝 붙은 자리를 모두 버리게 되므로, 바짝 붙일 때 자기 선과의 틈은 라벨의 실제 모양으로 잰다
  const pillGap = (b: Box) => {
    const r = b.h / 2
    const a = { x: b.x + r, y: b.y + r }
    const e = { x: b.x + b.w - r, y: b.y + r }
    return link.pts.slice(1).reduce((m, q, i) => Math.min(m, segmentDistance({ a, b: e, c: link.pts[i], d: q })), Infinity) - r
  }
  const clearOfLines = (b: Box) =>
    (snug ? pillGap(b) >= SNUG_GAP - 0.5 : true) &&
    (snug ? others : all).every((pts) => pts.slice(1).every((q, i) => !segmentHitsBox({ a: pts[i], b: q, box: b, inset: -3 })))
  const nearestIsOwn = (b: Box) => {
    const c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
    const own = distToPolyline(c, link.pts)
    return others.every((o) => distToPolyline(c, o) > own + 4)
  }
  for (const s of segs) {
    if (s.len < 1) continue
    const nx = -(s.b.y - s.a.y) / s.len
    const ny = (s.b.x - s.a.x) / s.len
    // 기본은 라벨을 감싼 상자가 선에서 6 떨어진다. 바짝 붙일 때는 라벨의 실제 모양(가운데 선분 ± 반지름)이 선에서 SNUG_GAP 떨어진다
    const away = snug ? (Math.abs(nx) * (w - h)) / 2 + h / 2 + SNUG_GAP : (Math.abs(nx) * w + Math.abs(ny) * h) / 2 + 6
    for (const extra of [0, 10]) for (const t of T_CANDIDATES) for (const side of [1, -1]) {
      const cx = s.a.x + (s.b.x - s.a.x) * t + nx * (away + extra) * side
      const cy = s.a.y + (s.b.y - s.a.y) * t + ny * (away + extra) * side
      const box = { x: cx - w / 2, y: cy - h / 2, w, h }
      if (inside(box) && polys.every((p) => !polygonHitsBox(p, box, 4)) && boxes.every((o) => !boxesOverlap(box, o, 4)) && clearOfLines(box) && nearestIsOwn(box)) return box
    }
  }
  return null
}

// ── 장면 배치 ─────────────────────────────────────────────

const layoutMarks = ({ geom, fit, width, mode }: { geom: ThingGeom; fit: Fit; width: number; mode: Mode }): MarkLayout[] =>
  markSources(geom, mode).map((m) => {
    const tip = project(m.roof, fit)
    const w = markWidth(m.text)
    const x = clamp(m.left ? tip.x + MARK.lead - w : tip.x - MARK.lead, 4, Math.max(4, width - 4 - w))
    const dist = m.home !== undefined ? m.home - m.x0 : 0
    return {
      seg: m.seg,
      text: m.text,
      role: m.role,
      box: { x, y: tip.y - MARK.rise - (m.lift ?? 0) - MARK.h, w, h: MARK.h },
      tip,
      dropped: m.dropped,
      ...(m.accent ? { accent: true as const } : {}),
      ...(m.dropped ? { from: { dx: dist * 0.866 * fit.k, dy: dist * 0.5 * fit.k } } : {}),
    }
  })

// ── 청크 괄호(N1) ─────────────────────────────────────────

/**
 * 괄호 하나의 화면 모양. roofA·roofB는 두 끝의 띠 지붕(가운데 줄), a·b는 그 위로 띄운 판의 두 끝이다(판은 바닥 x축과 나란하다).
 * label은 판 위 가운데의 이름이다(넓은 배치이고 괄호가 읽힐 때만)
 */
export type SpanBar = {
  id: string
  x0: number
  x1: number
  row: 0 | 1
  tone?: 'bad'
  /** 시작 선과 끝 선이 끊긴 자리(cuts)에 있는지. 빨간 선은 이 끝에만 그린다(괄호의 tone이 아니라 선의 자리로 정한다) */
  cutA?: true
  cutB?: true
  roofA: Point
  roofB: Point
  a: Point
  b: Point
  label?: { text: string; x: number; y: number }
}
/**
 * collapsed: 12px보다 짧은 괄호가 있어 모두를 옅은 판 하나(괄호 전체 범위)로 접었다.
 * cuts: 끊긴 자리(tone 'bad' 괄호의 끝). 접혀도 빨간 톱니로 남는다.
 * overlaps: 좁은 배치(한 줄)에서 두 괄호가 겹친 바닥 범위와 그 판 위의 두 점. 판이 포개지면 한 선으로 보이므로 겹친 부분을 따로 칠한다.
 *   화면에서 OVERLAP_MIN_PX보다 짧으면 겹친 범위의 가운데를 중심으로 늘린다(50토큰 겹침이 좁은 무대에서 2~4px이라 보이지 않았다). key는 괄호 짝의 차례
 */
export type SpanLayout = { collapsed: boolean; bars: SpanBar[]; cuts: { x: number; at: Point }[]; overlaps: { key: string; x0: number; x1: number; a: Point; b: Point }[] }

/** 괄호 판이 지붕에서 뜬 높이(px): 0줄 rise, 1줄 rise + row */
const spanRise = (row: 0 | 1) => SPANS.rise + row * SPANS.row
/** 좁은 배치에서 겹친 부분을 칠하는 가장 짧은 화면 길이(px) */
const OVERLAP_MIN_PX = 8
/** 괄호 이름의 글자 높이를 포함한 칸(px) */
const SPAN_LABEL_H = 16

/**
 * 괄호를 세우는 지붕 점. 가운데 줄에서 띄우면 지붕 뒤쪽(화면에서 위)이 괄호 판에 닿으므로 띠 지붕의 뒤 모서리(y0)에서 띄운다.
 * 표시 라벨의 세로 선은 지붕 가운데에서 올라가므로 괄호 판 앞을 지나간다
 */
const spanRoof = (g: ThingGeom, x: number) => ({ x, y: g.foot.y0, z: g.h })

const layoutSpans = ({ geom, fit, mode, lang, entity }: { geom: ThingGeom; fit: Fit; mode: Mode; lang: Lang; entity: StripEntity }): SpanLayout | undefined => {
  const ranges = geom.spans
  if (!ranges?.length) return undefined
  const collapsed = !spansReadable({ ranges, k: fit.k })
  // 괄호 묶음의 맨 위(지붕에서 px). 이름의 밑줄 자리로 쓴다
  const top = spansHeight(ranges)
  // 이웃한 괄호의 둥근 끝이 맞붙어 한 줄로 보이지 않도록 양 끝을 화면에서 SPANS.inset px씩 안으로 들인다(바닥 x 1은 화면 k px).
  // 다른 괄호 안에 떨어진 끝(겹친 청크)은 들이지 않는다. 들이면 겹친 부분(50토큰이면 몇 px)이 지워져 맞붙은 괄호처럼 보인다
  const inside = (x: number, self: string) => ranges.some((o) => o.id !== self && o.x0 < x - 1e-9 && x + 1e-9 < o.x1)
  const inset = (r: Pick<SpanRange, 'x0' | 'x1'>) => Math.min(SPANS.inset / fit.k, (r.x1 - r.x0) / 4)
  // 끊긴 자리: tone 'bad' 괄호의 끝. 끝 선은 자기 x가 이 자리일 때만 빨갛다. 그래서 끊긴 괄호의 시작(문서 처음이거나 앞 괄호와 겹친 자리)은 보통 선이고,
  // 끊긴 자리에서 시작하는 다음 괄호의 시작 선은 빨갛다
  const cutXs = ranges.filter((r) => r.tone === 'bad').map((r) => r.x1)
  const isCut = (x: number) => cutXs.some((c) => Math.abs(c - x) < 1e-6)
  const bar = (r: Pick<SpanRange, 'x0' | 'x1' | 'row' | 'tone'> & { id: string }, withLabel: boolean): SpanBar => {
    const roofA = project(spanRoof(geom, r.x0 + (inside(r.x0, r.id) ? 0 : inset(r))), fit)
    const roofB = project(spanRoof(geom, r.x1 - (inside(r.x1, r.id) ? 0 : inset(r))), fit)
    const up = spanRise(r.row)
    const a = { x: roofA.x, y: roofA.y - up }
    const b = { x: roofB.x, y: roofB.y - up }
    const src = withLabel ? entity.spans?.find((s) => s.id === r.id)?.label : undefined
    // 0줄 괄호의 이름이 1줄 괄호 판에 걸리지 않도록 이름은 괄호 묶음의 맨 위 줄보다 위에 둔다
    const mid = project(spanRoof(geom, (r.x0 + r.x1) / 2), fit)
    return {
      id: r.id,
      x0: r.x0,
      x1: r.x1,
      row: r.row,
      ...(r.tone ? { tone: r.tone } : {}),
      ...(isCut(r.x0) ? { cutA: true as const } : {}),
      ...(isCut(r.x1) ? { cutB: true as const } : {}),
      roofA,
      roofB,
      a,
      b,
      ...(src ? { label: { text: src[lang], x: mid.x, y: mid.y - top - SPANS.labelGap } } : {}),
    }
  }
  const cuts = cutXs.map((x) => ({ x, at: project(spanRoof(geom, x), fit) }))
  if (collapsed) {
    const x0 = Math.min(...ranges.map((r) => r.x0))
    const x1 = Math.max(...ranges.map((r) => r.x1))
    return { collapsed, bars: [bar({ id: 'all', x0, x1, row: 0 }, false)], cuts, overlaps: [] }
  }
  // 좁은 배치는 괄호가 한 줄이라 겹친 판이 포개져 한 선으로 보이므로 겹친 바닥 범위를 따로 칠한다(넓은 배치는 두 줄로 번갈아 놓여 구별된다)
  const overlaps =
    mode === 'tall'
      ? ranges.flatMap((r, i) =>
          ranges.slice(i + 1).flatMap((o, j) => {
            const lo = Math.max(r.x0, o.x0)
            const hi = Math.min(r.x1, o.x1)
            if (hi - lo <= 1e-9) return []
            // 바닥 x 1은 화면 k px이다. 짧으면 가운데를 중심으로 OVERLAP_MIN_PX까지 늘린다
            const half = Math.max(hi - lo, OVERLAP_MIN_PX / fit.k) / 2
            const mid = (lo + hi) / 2
            const [x0, x1] = hi - lo >= OVERLAP_MIN_PX / fit.k ? [lo, hi] : [mid - half, mid + half]
            const up = spanRise(0)
            const a = project(spanRoof(geom, x0), fit)
            const b = project(spanRoof(geom, x1), fit)
            return [{ key: `${i}-${i + 1 + j}`, x0, x1, a: { x: a.x, y: a.y - up }, b: { x: b.x, y: b.y - up } }]
          }),
        )
      : []
  return { collapsed, bars: ranges.map((r) => bar(r, mode === 'wide')), cuts, overlaps }
}

/** 맞춤에 넣는 괄호 조각: 괄호 두 끝의 판에서 지붕까지의 칸, 넓은 배치의 이름 칸(두 언어 가운데 넓은 쪽) */
const spanFitShapes = ({ id, e, g, mode }: { id: string; e: StripEntity; g: ThingGeom; mode: Mode }) => {
  const out: { name: string; shape: FitShape }[] = []
  for (const r of g.spans ?? []) {
    const up = spanRise(r.row) + SPANS.stroke / 2
    for (const [end, x] of [['a', r.x0], ['b', r.x1]] as const)
      out.push({ name: `span:${id}:${r.id}:${end}`, shape: { kind: 'rect', at: unitProject(spanRoof(g, x)), dx: -SPANS.stroke / 2, dy: -up, w: SPANS.stroke, h: up } })
    const label = e.spans?.find((s) => s.id === r.id)?.label
    if (mode === 'wide' && label) {
      const w = Math.max(...LANGS.map((l) => textWidth({ text: label[l], size: SPANS.label })))
      const top = spansHeight(g.spans ?? [])
      out.push({ name: `spanlabel:${id}:${r.id}`, shape: { kind: 'rect', at: unitProject(spanRoof(g, (r.x0 + r.x1) / 2)), dx: -w / 2, dy: -(top + SPANS.labelGap + SPAN_LABEL_H), w, h: SPAN_LABEL_H } })
    }
  }
  return out
}

/** 괄호 이름의 화면 칸(다른 라벨이 피한다) */
export const spanLabelBox = (b: SpanBar): Box | null => {
  if (!b.label) return null
  const w = textWidth({ text: b.label.text, size: SPANS.label })
  return { x: b.label.x - w / 2, y: b.label.y - SPAN_LABEL_H + 4, w, h: SPAN_LABEL_H }
}

const dropTagLayout = ({ g, lang, fit }: { g: ThingGeom; lang: Lang; fit: Fit }) => {
  const tag = dropTagSource({ g, lang })
  if (!tag) return {}
  const p = project(tag.at, fit)
  return { dropTag: { box: { x: p.x + tag.dx, y: p.y + tag.dy, w: tag.w, h: MARK.h }, text: tag.text } }
}

export const layoutScene = ({
  scene,
  lang,
  width,
  height,
  fit,
  shown = {},
}: {
  scene: Scene
  lang: Lang
  width: number
  height: number
  fit: Fit
  /** 말풍선 id → 보일 토큰 수(흐름의 도착으로 늘어나는 말풍선) */
  shown?: Record<string, number | undefined>
}): SceneLayout => {
  const mode = modeFor(width)
  scene = sceneFor(scene, mode)
  const things: Record<string, ThingLayout> = {}
  for (const [id, e] of Object.entries(scene.entities)) {
    if (!isThing(e)) continue
    const geom = thingGeom({ entity: e, mode, lang })
    const text = thingLabel({ e, lang, mode, width })
    const place = pillPlace(e, geom)
    const anchor = project(place.at, fit)
    const pw = text ? pillWidth(text) : 0
    things[id] = {
      id,
      entity: e,
      geom,
      outlines: thingOutlines(geom, fit),
      // 바닥 영역(N6)은 다른 물건이 그 안에 서므로 깊이와 상관없이 맨 먼저(가장 아래에) 그린다
      depth: e.kind === 'zone' ? -1e6 + geom.foot.x1 + geom.foot.y1 : geom.foot.x1 + geom.foot.y1,
      ...(!e.ghost && badgesOf(e).length ? { badges: layoutBadges({ e, g: geom, fit, lang }) } : {}),
      pill: text ? { box: { x: anchor.x - pw / 2, y: anchor.y + place.dy, w: pw, h: PILL.h }, text } : undefined,
      ...(e.kind === 'strip' && !e.ghost && (geom.strip || geom.parts?.some((p) => p.mark)) ? { marks: layoutMarks({ geom, fit, width, mode }) } : {}),
      ...(e.kind === 'strip' && !e.ghost ? dropTagLayout({ g: geom, lang, fit }) : {}),
      ...(e.kind === 'strip' && geom.spans ? { spans: layoutSpans({ geom, fit, mode, lang, entity: e }) } : {}),
    }
  }
  const order = Object.keys(things).sort((a, b) => things[a].depth - things[b].depth)

  const cards: Record<string, CardLayout> = {}
  for (const c of layoutCards({ scene, lang, mode, width, height, shown })) cards[c.id] = c

  // 단어 줄의 자리 표시(점선)는 칸 모양의 윤곽을 그리려고 몸을 지닐 뿐이라 선을 가리지 않는다.
  // 다른 요소의 자리 표시는 1~5강처럼 그대로 둔다(2강의 띠 자리 표시가 선의 가림을 바꾸면 그림이 1px씩 달라진다)
  const solids = Object.values(things)
    .filter((t) => !(t.entity.ghost && t.entity.kind === 'row'))
    .flatMap((t) => t.geom.solids)
  const links: Record<string, LinkLayout> = {}
  for (const [id, link] of Object.entries(scene.links)) {
    const from = things[link.from]
    const to = things[link.to]
    if (!from || !to) continue
    if (bridgeOver(link, mode) !== undefined) {
      const stop = outlineBulge({ entity: to.entity, k: fit.k }) / fit.k
      const pts = bridgePoints({ link, from: from.geom, to: to.geom, mode, stop }).map((p) => project(p, fit))
      const cum = cumulative(pts)
      links[id] = { id, floor: [], pts, cum, length: cum[cum.length - 1], hidden: [], visible: 1, fromSide: 'top', toSide: 'top', over: true }
      continue
    }
    const routed = linkFloor({ link, from: from.geom, to: to.geom, mode })
    const { fromSide, toSide } = routed
    // 물건은 둥근 모서리를 내려고 외곽선을 굵게 부풀려 그린다. 화살촉 끝이 그 부푼 테두리에 닿도록 그만큼 앞에서 멈춘다
    const floor = pullBack({ pts: routed.pts, by: outlineBulge({ entity: to.entity, k: fit.k }) / fit.k })
    const pts = floor.map((p) => project(p, fit))
    const cum = cumulative(pts)
    const length = cum[cum.length - 1]
    const hidden = hiddenIntervals({ pts: floor, solids, k: fit.k })
    const covered = hidden.reduce((a, [p, q]) => a + (q - p), 0)
    links[id] = { id, floor, pts, cum, length, hidden, visible: length > 0 ? 1 - covered / length : 0, fromSide, toSide, over: false }
  }

  // 라벨은 물건, 카드, 이름 라벨, 다른 라벨, 선을 피한다.
  // 단어 지도의 판은 바닥처럼 넓고 낮은 면이라 선 이름이 판 위의 빈 곳에 놓여도 된다. 그래서 판 위의 점과 (거리를 단) 이름만 피한다
  const polys = Object.values(things)
    .filter((t) => t.entity.kind !== 'map' && t.entity.kind !== 'zone')
    .flatMap((t) => t.outlines)
  const boxes: Box[] = [
    ...Object.values(cards).map((c) => c.box),
    ...Object.values(things).flatMap((t) => (t.pill ? [t.pill.box] : [])),
    ...Object.values(things).flatMap((t) => (t.badges ?? []).map((b) => b.box)),
    ...Object.values(things).flatMap((t) => (t.marks ?? []).map((m) => m.box)),
    ...Object.values(things).flatMap((t) => (t.dropTag ? [t.dropTag.box] : [])),
    ...Object.values(things).flatMap((t) => (t.spans?.bars ?? []).flatMap((b) => spanLabelBox(b) ?? [])),
  ]
  // 단어 줄(6강)의 칸, 이름, 연결은 자리가 정해져 있어 옮기지 않는다. 다른 라벨과 지도의 이름이 단어 줄의 이름을 피한다
  const rowLines: Point[][] = []
  for (const t of Object.values(things)) {
    if (t.entity.kind !== 'row' || t.entity.ghost) continue
    t.row = layoutRow({ entity: t.entity, foot: t.geom.foot, fit, lang, mode })
    boxes.push(...rowFlats(t.row).map((f) => f.box))
    rowLines.push(...t.row.arcs.map((a) => a.pts))
  }
  // 층을 쌓은 기둥(7강)의 판과 괄호 이름은 자리가 정해져 있다. 다른 라벨이 괄호 이름을 피한다
  for (const t of Object.values(things)) {
    if (t.entity.kind !== 'stack' || t.entity.ghost) continue
    t.stack = layoutStack({ entity: t.entity, foot: t.geom.foot, fit, lang })
    boxes.push(...stackFlats(t.stack).map((f) => f.box))
  }
  // 단어 지도의 이름은 판 밖의 물건, 카드, 라벨, 선을 피한다. 앞에 선 물건은 이름을 가리고, 뒤에 선 물건(좁은 배치의 모델) 몸 위에
  // 얹힌 이름은 어느 물건의 것인지 헷갈리므로 물건은 앞뒤 모두 피한다
  for (const t of Object.values(things)) {
    if (t.entity.kind !== 'map' || t.entity.ghost) continue
    const front = Object.values(things).filter((o) => o.id !== t.id)
    t.map = layoutMap({
      entity: t.entity,
      foot: t.geom.foot,
      fit,
      lang,
      width,
      height,
      avoid: { polys: front.flatMap((o) => o.outlines), boxes: [...boxes], lines: [...Object.values(links).map((l) => l.pts), ...rowLines] },
      mode,
    })
    boxes.push(...mapFlats(t.map).map((f) => f.box))
    boxes.push(...t.map.dots.map((d) => ({ x: d.c.x - d.rx, y: d.c.y - d.ry, w: d.rx * 2, h: d.ry * 2 })))
  }
  for (const [id, link] of Object.entries(scene.links)) {
    const l = links[id]
    if (!l || !link.label || (link.labelOnly && link.labelOnly !== mode)) continue
    const longest = Math.max(...l.pts.slice(1).map((p, i) => Math.hypot(p.x - l.pts[i].x, p.y - l.pts[i].y)))
    if (mode === 'tall' && longest < LABEL_MIN_TALL) continue
    const others = [...Object.values(links).filter((o) => o.id !== l.id).map((o) => o.pts), ...rowLines]
    // 긴 이름이 들어갈 자리가 없으면 짧은 이름으로 한 번 더 찾는다. 짧은 이름이 없는 선은 예전처럼 이름 없이 그린다
    const tries = [link.label[lang], ...(link.shortLabel ? [link.shortLabel[lang]] : [])]
    for (const text of tries) {
      const box = placeLabel({ link: l, text, polys, boxes, others, width, height, snug: !!link.labelSnug })
      if (!box) continue
      boxes.push(box)
      l.label = { box, text }
      break
    }
  }
  return { mode, width, height, fit, things, cards, links, order }
}

/** 그 배치에서 그리는 장면: only가 다른 배치인 요소와 그 요소에 닿는 선·흐름을 뺀다 */
export const sceneFor = (scene: Scene, mode: Mode): Scene => {
  const hidden = Object.entries(scene.entities).filter(([, e]) => e.only && e.only !== mode).map(([id]) => id)
  if (!hidden.length) return scene
  const entities = Object.fromEntries(Object.entries(scene.entities).filter(([id]) => !hidden.includes(id)))
  const links = Object.fromEntries(Object.entries(scene.links).filter(([, l]) => !hidden.includes(l.from) && !hidden.includes(l.to)))
  return { ...scene, entities, links, flows: scene.flows.filter((f) => f.route.every((r) => r in links)) }
}

/** 장면의 모든 요소 id(물건·카드) */
export const entityIds = (scene: Scene) => Object.keys(scene.entities)

export type { Entity }
