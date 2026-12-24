// 단어 줄(6강)의 배치: 칸(낮은 네모 받침)의 자리, 이름(강도 글자 포함), 연결 곡선.
// 칸은 바닥의 (1, 1) 방향(화면에서 곧게 아래)으로 한 줄로 놓인다. 칸 하나가 바닥에 누운 작은 정사각 받침이라
// 화면에서는 작은 마름모가 위에서 아래로 늘어선 줄이 된다. 5강 지도처럼 판 하나에 칸을 담으면 판의 폭이 칸 줄 길이의 1.7배가 되어
// 좁은 무대(294)에 이름과 함께 들어가지 않으므로, 판 없이 칸 자체를 받침으로 둔다(설계 8절).
// 이름은 모두 칸 줄의 왼쪽에 오른쪽 끝을 맞춰 적고(글자 줄끼리 세로로만 떨어진다), 연결은 칸 줄의 오른쪽으로 휘어 나온다.
// 이름과 연결이 서로 다른 쪽에 있어 겹치지 않는다. 이름은 자기 칸 바로 왼쪽에 붙고 이웃 칸은 위·아래로 한 칸씩 떨어져 있으므로
// 이름은 늘 자기 칸에 가장 가깝다.
// 연결은 칸 윗면 높이의 바닥 평면에 그은 2차 곡선이다. 보는 단어에서 먼 단어일수록 더 멀리 휘어 나가서
// 한 단어에서 나간 곡선끼리는 안팎으로 포개질 뿐 엇갈리지 않는다.
// 투영은 1차 변환이라 바닥의 2차 곡선은 화면에서도 2차 곡선이다(SVG Q 한 번).
import { project, unitProject, type Box, type Fit, type FitShape, type P3, type Point } from './iso'
import { FONT, FONT_SMALL, pickLang, pickMode, textWidth } from './measure'
import type { Lang, Mode, RowEntity } from './types'

/**
 * 칸과 글자의 치수.
 * h: 칸(받침)의 두께, tile: 칸 한 변(칸 간격의 몇 배인지. 1보다 작아 칸 사이에 틈이 있다), labelH: 이름 글자 칸의 높이,
 * gap: 칸의 왼쪽 꼭짓점과 이름 칸 사이, pctGap: 이름과 강도 글자 사이,
 * lift·rise: 연결이 칸의 오른쪽 꼭짓점에서 휘어 나가는 거리(칸 간격의 몇 배인지) = lift + rise × 떨어진 칸 수.
 *   lift는 바로 옆 칸으로 가는 곡선도 칸 폭(0.76 × 2 × 0.866 = 1.32)을 넘어 칸 밖으로 나가게 한다. 그보다 작으면
 *   이웃 칸으로 가는 가장 센 연결이 칸 사이의 좁은 틈에 묻혀 보이지 않는다(검토에서 "왔어요 → 그건"과 "먹어서 62%"가 그랬다).
 *   rise는 가장 먼 곡선(여섯 칸)이 예전과 같은 자리까지만 가도록 줄였다. 맞춤의 폭이 그대로라 k도 그대로다,
 * loop: 자기 자신을 보는 고리가 칸 오른쪽 밖으로 나가는 거리(칸 간격의 몇 배인지. 고리 안쪽의 가장 먼 점까지 잰다)
 */
export const ROW = {
  h: 8,
  tile: 0.76,
  labelH: 16,
  gap: 5,
  pctGap: 4,
  lift: { wide: 1.1, tall: 1.1 },
  rise: { wide: 0.26, tall: 0.24 },
  loop: 1.4,
} as const

/** 화면 1px 오른쪽 = 바닥 (1, −1) 방향으로 1 / (2 × 0.866). 칸 줄과 직각인 바닥 방향의 화면 길이 비율이다 */
const ACROSS = 2 * 0.866

export type RowCellState = 'focus' | 'strong' | 'seen' | 'plain' | 'later'

export type RowCellLayout = {
  i: number
  text: string
  state: RowCellState
  /** 칸 윗면 가운데(화면) */
  c: Point
  /** 칸의 바닥(받침의 밑면) */
  tile: Foot
  /** 이름 글자 칸(강도 글자 포함). 오른쪽 끝이 칸 줄 왼쪽의 같은 세로줄에 맞는다 */
  label: Box
  /** 강도 글자("46%") */
  pct?: string
}

export type RowArcTone = 'strong' | 'plain' | 'faint'

export type RowArcLayout = {
  /** 보는 단어(곡선이 나가는 칸) */
  from: number
  /** 본 단어(from과 같으면 자기 자신을 보는 고리) */
  to: number
  tone: RowArcTone
  /** 선의 굵기(px) */
  width: number
  /** SVG 경로 */
  d: string
  /** 곡선 위의 점들(검사·피하기에 쓴다) */
  pts: Point[]
  /** 강도(%). 굵기를 정한 값 */
  pct?: number
}

export type RowLayout = {
  cells: RowCellLayout[]
  arcs: RowArcLayout[]
}

type Foot = { x0: number; y0: number; x1: number; y1: number }

export const rowStep = (entity: RowEntity, mode: Mode) => pickMode(entity.step, mode) ?? 40

/** 칸 줄 전체의 밑면 한 변(정사각형): 첫 칸의 뒤 꼭짓점에서 끝 칸의 앞 꼭짓점까지 */
export const rowSide = (entity: RowEntity, mode: Mode) => (entity.words.ko.length - 1 + ROW.tile) * rowStep(entity, mode)

/** i번째 칸의 밑면(바닥) */
export const rowTile = ({ entity, foot, mode, i }: { entity: RowEntity; foot: Foot; mode: Mode; i: number }): Foot => {
  const step = rowStep(entity, mode)
  const s = ROW.tile * step
  return { x0: foot.x0 + i * step, y0: foot.y0 + i * step, x1: foot.x0 + i * step + s, y1: foot.y0 + i * step + s }
}

/** 칸마다의 밑면 */
export const rowTiles = ({ entity, foot, mode }: { entity: RowEntity; foot: Foot; mode: Mode }) =>
  entity.words.ko.map((_, i) => rowTile({ entity, foot, mode, i }))

/** i번째 칸 윗면의 가운데(바닥) */
export const rowCellFloor = ({ entity, foot, mode, i }: { entity: RowEntity; foot: Foot; mode: Mode; i: number }): Required<P3> => {
  const t = rowTile({ entity, foot, mode, i })
  return { x: (t.x0 + t.x1) / 2, y: (t.y0 + t.y1) / 2, z: ROW.h }
}

/** i번째 칸 윗면의 왼쪽 꼭짓점(바닥). 화면에서 칸 가운데와 같은 높이의 가장 왼쪽 점이고, 이름이 여기에 매달린다 */
const rowCellLeft = ({ entity, foot, mode, i }: { entity: RowEntity; foot: Foot; mode: Mode; i: number }): Required<P3> => {
  const t = rowTile({ entity, foot, mode, i })
  return { x: t.x0, y: t.y1, z: ROW.h }
}

const focusOf = (entity: RowEntity, lang: Lang) => pickLang(entity.focus, lang)

/** 가장 센 연결(자기 자신은 뺀다). look이 strength일 때만 있다 */
const strongestIndex = ({ entity, lang }: { entity: RowEntity; lang: Lang }) => {
  const f = focusOf(entity, lang)
  const s = pickLang(entity.strengths, lang)
  if (entity.look !== 'strength' || f === undefined || !s) return undefined
  const linked = linksOf({ entity, lang }).filter((i) => i !== f)
  if (!linked.length) return undefined
  return linked.reduce((best, i) => (s[i] > s[best] ? i : best), linked[0])
}

/** 보는 단어에서 연결을 긋는 단어들(자기 포함). look이 없으면 없다 */
const linksOf = ({ entity, lang }: { entity: RowEntity; lang: Lang }): number[] => {
  const f = focusOf(entity, lang)
  if (!entity.look || f === undefined) return []
  const only = pickLang(entity.links, lang)
  const all = Array.from({ length: f + 1 }, (_, i) => i)
  return only ? all.filter((i) => only.includes(i)) : all
}

/** 강도 → 선 굵기(px). 가장 센 것은 확실히 굵게 하고, 6%처럼 약한 것도 보이도록 최소 굵기를 둔다 */
export const arcWidth = (pct: number) => Math.round((1.6 + pct * 0.17) * 10) / 10
/** 강도 없이 같은 굵기로 긋는 연결(3단계)과 모두 보기의 옅은 연결 */
export const EVEN_WIDTH = 2
export const FAINT_WIDTH = 1.2

/** 이름 글자의 폭(굵은 이름은 조금 넓다)과 강도 글자의 폭(고정폭, 조금 작게) */
export const rowWordWidth = (text: string, bold: boolean) => textWidth({ text, size: FONT, bold })
export const rowPctWidth = (pct: string) => textWidth({ text: pct, size: FONT_SMALL, mono: true, bold: true })
const labelWidth = ({ text, bold, pct }: { text: string; bold: boolean; pct?: string }) => rowWordWidth(text, bold) + (pct ? ROW.pctGap + rowPctWidth(pct) : 0) + 4

/** 칸의 왼쪽 꼭짓점(화면)에서 잰 이름 칸(px). 오른쪽 끝은 gap만큼 왼쪽에 두고, 세로 가운데는 칸과 같은 높이에 맞춘다 */
export const rowLabelBox = ({ left, w }: { left: Point; w: number }): Box => ({ x: left.x - ROW.gap - w, y: left.y - ROW.labelH / 2, w, h: ROW.labelH })

/** 그 언어에서 칸마다의 상태, 이름, 강도 글자(화면 자리는 없다) */
export const rowCellsOf = ({ entity, lang }: { entity: RowEntity; lang: Lang }) => {
  const words = entity.words[lang]
  const f = focusOf(entity, lang)
  const links = linksOf({ entity, lang })
  const strong = strongestIndex({ entity, lang })
  const s = pickLang(entity.strengths, lang)
  const numbers = entity.look === 'strength' && entity.numbers !== false && !!s
  return words.map((text, i) => {
    const state: RowCellState =
      f === i ? 'focus' : strong === i ? 'strong' : links.includes(i) ? 'seen' : f !== undefined && i > f && entity.look && !entity.all ? 'later' : 'plain'
    const pct = numbers && links.includes(i) && s![i] !== undefined ? `${s![i]}%` : undefined
    const bold = state === 'focus' || state === 'strong'
    return { i, text, state, bold, ...(pct ? { pct } : {}), w: labelWidth({ text, bold, ...(pct ? { pct } : {}) }) }
  })
}

/** 바닥의 2차 곡선을 점 n개로 나눈다 */
const sampleQuad = ({ a, c, b, n = 16 }: { a: Required<P3>; c: Required<P3>; b: Required<P3>; n?: number }): Required<P3>[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n
    const u = 1 - t
    return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y, z: a.z }
  })

const sampleCubic = ({ a, c1, c2, b, n = 16 }: { a: Required<P3>; c1: Required<P3>; c2: Required<P3>; b: Required<P3>; n?: number }): Required<P3>[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n
    const u = 1 - t
    const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
    return { x: w[0] * a.x + w[1] * c1.x + w[2] * c2.x + w[3] * b.x, y: w[0] * a.y + w[1] * c1.y + w[2] * c2.y + w[3] * b.y, z: a.z }
  })

/** 바닥 방향: 칸 줄을 따라 아래로(along), 칸 줄의 오른쪽으로(across). 바닥 한 단위가 화면 1단위가 되게 한다 */
const along = (v: number) => ({ x: v, y: v })
const across = (v: number) => ({ x: v / ACROSS, y: -v / ACROSS })
const add = (p: Required<P3>, ...ds: { x: number; y: number }[]): Required<P3> => ds.reduce<Required<P3>>((q, d) => ({ x: q.x + d.x, y: q.y + d.y, z: q.z }), p)

/** i번째 칸 윗면의 오른쪽 꼭짓점(바닥). 화면에서 칸 가운데와 같은 높이의 가장 오른쪽 점이고, 연결이 여기서 나가고 들어온다 */
const rowCellRight = ({ entity, foot, mode, i }: { entity: RowEntity; foot: Foot; mode: Mode; i: number }): Required<P3> => {
  const t = rowTile({ entity, foot, mode, i })
  return { x: t.x1, y: t.y0, z: ROW.h }
}

/**
 * 한 연결의 바닥 모양(보는 단어 from → 본 단어 to). 곡선은 두 칸의 오른쪽 꼭짓점을 잇고 오른쪽으로만 휜다. 칸들이 한 세로줄에 서 있으므로
 * 어느 칸의 윗면도 지나지 않는다. 자기 자신을 볼 때는 꼭짓점에서 오른쪽 아래로 나갔다가 돌아오는 고리를 그린다.
 * 바닥 좌표로 구하므로 맞춤(단위 좌표)과 그리기(화면 좌표)가 같은 점을 쓴다
 */
export const rowArcFloor = ({ entity, foot, mode, from, to }: { entity: RowEntity; foot: Foot; mode: Mode; from: number; to: number }) => {
  const step = rowStep(entity, mode)
  const a = rowCellRight({ entity, foot, mode, i: from })
  if (from === to) {
    // 3차 곡선의 두 조절점이 같은 거리(R)에 있으면 가장 먼 점은 R의 3/4이다. 고리가 loop × step까지 나가도록 R을 정한다
    // 앞 칸으로 가는 연결은 꼭짓점에서 위로 나가므로, 고리는 오른쪽 아래로 나가야 굵은 연결에 덮이지 않는다(좁은 화면에서 확인했다)
    const R = (ROW.loop * step) / 0.75
    const c1 = add(a, across(R), along(R * 0.3))
    const c2 = add(a, across(R), along(R * 0.75))
    return { kind: 'cubic' as const, a, c1, c2, b: a, pts: sampleCubic({ a, c1, c2, b: a, n: 24 }) }
  }
  const b = rowCellRight({ entity, foot, mode, i: to })
  const span = Math.abs(from - to)
  // 2차 곡선의 꼭대기는 조절점 거리의 절반이므로 휘어 나갈 거리(화면 px / k)의 두 배를 준다
  const peak = (pickMode(ROW.lift, mode)! + pickMode(ROW.rise, mode)! * span) * step
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: a.z }
  const c = add(mid, across(peak * 2))
  return { kind: 'quad' as const, a, c, b, pts: sampleQuad({ a, c, b }) }
}

/** 그 언어에서 그을 연결. 모두 보기의 옅은 것을 먼저, 그다음 보는 단어의 것을 가는 것부터 긋는다(가장 센 것이 맨 위에 온다) */
export const rowArcsOf = ({ entity, lang }: { entity: RowEntity; lang: Lang }) => {
  const n = entity.words[lang].length
  const out: { from: number; to: number; tone: RowArcTone; width: number; pct?: number }[] = []
  if (entity.all) for (let j = 0; j < n; j += 1) for (let i = 0; i <= j; i += 1) out.push({ from: j, to: i, tone: 'faint', width: FAINT_WIDTH })
  const f = focusOf(entity, lang)
  const s = pickLang(entity.strengths, lang)
  const strong = strongestIndex({ entity, lang })
  const mine = linksOf({ entity, lang }).map((i) => {
    if (entity.look === 'strength' && s) return { from: f!, to: i, tone: (i === strong ? 'strong' : 'plain') as RowArcTone, width: arcWidth(s[i]), pct: s[i] }
    return { from: f!, to: i, tone: 'plain' as RowArcTone, width: EVEN_WIDTH }
  })
  mine.sort((p, q) => (p.tone === 'strong' ? 1 : 0) - (q.tone === 'strong' ? 1 : 0) || p.width - q.width)
  return [...out, ...mine]
}

const fmt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`

/** 판 위의 칸·이름·연결을 화면에 놓는다 */
export const layoutRow = ({ entity, foot, fit, lang, mode }: { entity: RowEntity; foot: Foot; fit: Fit; lang: Lang; mode: Mode }): RowLayout => {
  const P = (p: P3) => project(p, fit)
  const cells: RowCellLayout[] = rowCellsOf({ entity, lang }).map((cell) => {
    const c = P(rowCellFloor({ entity, foot, mode, i: cell.i }))
    return {
      i: cell.i,
      text: cell.text,
      state: cell.state,
      c,
      tile: rowTile({ entity, foot, mode, i: cell.i }),
      label: rowLabelBox({ left: P(rowCellLeft({ entity, foot, mode, i: cell.i })), w: cell.w }),
      ...(cell.pct ? { pct: cell.pct } : {}),
    }
  })
  const arcs: RowArcLayout[] = rowArcsOf({ entity, lang }).map((arc) => {
    const g = rowArcFloor({ entity, foot, mode, from: arc.from, to: arc.to })
    const d = g.kind === 'quad' ? `M${fmt(P(g.a))}Q${fmt(P(g.c))} ${fmt(P(g.b))}` : `M${fmt(P(g.a))}C${fmt(P(g.c1))} ${fmt(P(g.c2))} ${fmt(P(g.b))}`
    return { ...arc, d, pts: g.pts.map(P) }
  })
  return { cells, arcs }
}

/** 판 위의 이름 칸(배치 점검에 쓰고, 다른 라벨이 피한다) */
export const rowFlats = (r: RowLayout): { id: string; box: Box }[] => r.cells.map((c) => ({ id: `rowlabel:${c.i}`, box: c.label }))

/**
 * 맞춤에 넣는 조각(단위 좌표): 두 언어의 이름 칸(px 크기, 칸 가운데에 매단다)과 연결 곡선.
 * 그림이 k배로 줄어도 이름 글자의 크기는 그대로라, 이름 칸을 rect로 넣어야 이름이 무대 밖으로 나가지 않는다
 */
export const rowFitShapes = ({ entity, foot, mode }: { entity: RowEntity; foot: Foot; mode: Mode }): { name: string; shape: FitShape }[] => {
  const out: { name: string; shape: FitShape }[] = []
  for (const lang of ['ko', 'en'] as Lang[]) {
    for (const cell of rowCellsOf({ entity, lang })) {
      const at = unitProject(rowCellLeft({ entity, foot, mode, i: cell.i }))
      out.push({ name: `rowlabel:${cell.i}:${lang}`, shape: { kind: 'rect', at, dx: -ROW.gap - cell.w, dy: -ROW.labelH / 2, w: cell.w, h: ROW.labelH } })
    }
    for (const arc of rowArcsOf({ entity, lang })) {
      const g = rowArcFloor({ entity, foot, mode, from: arc.from, to: arc.to })
      out.push({ name: `rowarc:${arc.from}-${arc.to}`, shape: { kind: 'line', pts: g.pts.map((p) => unitProject(p)) } })
    }
  }
  return out
}
