// 층을 쌓은 기둥(7강)의 배치: 판(층 하나)의 자리, 꺼낸 판, 묶음 괄호와 이름, 올라가기의 경로.
// 밑면 하나 위에 얇은 판을 층 수만큼 쌓는다. 판 하나가 층 하나라 높이가 곧 층 수이고,
// 80층과 12층이 한눈에 구별된다(설계 5절). 판 사이(pitch)는 좁은 무대(294, k 0.54)에서도 판의 경계가 보이는 가장 작은 값이다.
// 괄호는 기둥의 오른쪽 모서리(바닥 (x1, y0)의 세로 모서리. 화면에서 가장 오른쪽 선) 옆에 세운다. 모서리가 곧은 세로선이라
// 괄호의 위·아래 끝이 판의 높이와 그대로 맞는다. 이름은 괄호 오른쪽에 적고, 12층 기둥처럼 묶음이 낮아 이름끼리 겹치면
// 이름만 위아래로 벌린 뒤 짧은 선으로 자기 괄호에 잇는다(원래 두려던 자리에서 가장 덜 움직이도록 벌린다).
import { project, unitProject, type Box, type Box3, type Fit, type FitShape, type Point } from './iso'
import { FONT, pickLang, textWidth } from './measure'
import type { Lang, StackEntity, Text } from './types'

/**
 * 치수(바닥 단위, 글자는 px).
 * w·d: 밑면(기둥이 높아 그림에서 무겁게 보이므로 모델 상자 110보다 조금 작게 한다), pitch: 판 사이,
 * pull: 꺼낸 판이 나오는 거리(바닥 +x), gap: 기둥 모서리와 괄호 사이(px), tick: 괄호 끝의 가로 선(px),
 * nub: 괄호 가운데에서 이름 쪽으로 나간 선(px), lead: 그 선의 끝과 이름 사이(px), labelH: 이름 글자 칸의 높이,
 * spread: 벌린 이름 사이의 가장 작은 간격(가운데에서 가운데)
 */
export const STACK = { w: 96, d: 96, pitch: 4, pull: 44, gap: 9, tick: 5, nub: 5, lead: 9, labelH: 16, spread: 18 } as const

/**
 * 학습 데이터(8강)의 치수: 낮고 넓은 종이 더미. 종이 사이(pitch)는 판(4)보다 얇게 하고, 좁은 무대(k 0.54)에서도 종이의 경계가 1.6px로 보인다.
 * 밑면은 모델 기둥보다 넓다(150 × 116). 종이가 20장이라 높이는 60이고, 80층 기둥(320) 옆에서 "낮고 넓은 더미"로 보인다
 */
export const PAPER = { w: 150, d: 116, pitch: 3 } as const

type Foot = { x0: number; y0: number; x1: number; y1: number }

/** 기둥의 밑면과 판 사이. 학습 데이터(paper)만 다르고, 7강의 층을 쌓은 기둥은 STACK 그대로다 */
export const stackDims = (entity: Pick<StackEntity, 'paper'>): { w: number; d: number; pitch: number } =>
  entity.paper ? PAPER : { w: STACK.w, d: STACK.d, pitch: STACK.pitch }

export const stackTop = ({ layers, pitch = STACK.pitch }: { layers: number; pitch?: number }) => layers * pitch

/** 가림을 계산하는 몸: 기둥(맨 위 판까지) + 꺼낸 판 */
export const stackSolids = ({ entity, foot }: { entity: StackEntity; foot: Foot }) => {
  const { pitch } = stackDims(entity)
  const column = { kind: 'box' as const, ...foot, z0: 0, z1: stackTop({ layers: entity.layers, pitch }) }
  if (!entity.pick) return [column]
  const z0 = (entity.pick - 1) * pitch
  return [column, { kind: 'box' as const, x0: foot.x0 + STACK.pull, y0: foot.y0, x1: foot.x1 + STACK.pull, y1: foot.y1, z0, z1: z0 + pitch }]
}

export type StackSlab = {
  /** 층 번호(1부터) */
  layer: number
  /** 판의 상자(바닥 좌표). 꺼낸 판은 꺼낸 자리 */
  box: Box3
  /** 층 수를 넘는 자리(투명한 채 위로 비켜 있다) */
  off: boolean
  picked: boolean
  /** 강조 색으로 칠한 종이(학습 데이터의 읽은 부분, 아래부터 lit장) */
  lit: boolean
  /** 꺼낸 판: 제자리에서 꺼낸 자리까지의 화면 거리(움직임이 −shift에서 출발한다) */
  shift: { dx: number; dy: number }
}

/** 그릴 판. 아래부터 그려서 위 판이 아래 판의 윗면을 덮게 한다 */
export const stackSlabs = ({ entity, foot, fit }: { entity: StackEntity; foot: Foot; fit: Fit }): StackSlab[] => {
  const n = Math.max(entity.layers, entity.slots ?? 0)
  const { pitch } = stackDims(entity)
  return Array.from({ length: n }, (_, i) => {
    const layer = i + 1
    const picked = entity.pick === layer
    const dx = picked ? STACK.pull : 0
    return {
      layer,
      box: { x0: foot.x0 + dx, y0: foot.y0, x1: foot.x1 + dx, y1: foot.y1, z0: i * pitch, z1: layer * pitch },
      off: layer > entity.layers,
      picked,
      lit: layer <= (entity.lit ?? 0),
      shift: { dx: dx * 0.866 * fit.k, dy: dx * 0.5 * fit.k },
    }
  })
}

// ── 이름 벌리기 ───────────────────────────────────────────

/**
 * 아래 묶음부터 원래 두려던 세로 자리(화면 y, 아래가 크다)를 받아, 위아래 이웃이 gap 이상 떨어진 자리를 낸다.
 * u_i = y_i + i·gap가 커지지 않아야 한다는 조건이 되므로, 이 조건을 어기는 이웃끼리 평균으로 묶는다(PAV). 그러면 원래 자리에서 가장 덜 움직인다
 */
export const spreadLabels = ({ want, gap }: { want: number[]; gap: number }): number[] => {
  const blocks: { sum: number; n: number }[] = []
  want.forEach((y, i) => {
    blocks.push({ sum: y + i * gap, n: 1 })
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]
      const a = blocks[blocks.length - 2]
      if (a.sum / a.n >= b.sum / b.n) break
      blocks.splice(blocks.length - 2, 2, { sum: a.sum + b.sum, n: a.n + b.n })
    }
  })
  const u = blocks.flatMap((b) => Array.from({ length: b.n }, () => b.sum / b.n))
  return u.map((v, i) => v - i * gap)
}

// ── 괄호 ──────────────────────────────────────────────────

export type StackBracket = {
  text: string
  active: boolean
  /** 괄호 세로선의 x와 위·아래 끝 y */
  x: number
  y0: number
  y1: number
  /** 이름 글자 칸 */
  label: Box
  /** 괄호 가운데 선의 끝(a)에서 이름 앞(b)까지 */
  lead: { a: Point; b: Point }
}

/** 이름 글자 칸의 폭(굵은 글자 + 여유) */
const labelWidth = (text: string) => textWidth({ text, size: FONT, bold: true }) + 4

/** 그 묶음의 괄호를 세우는 모서리(바닥). 꺼낸 판 하나만 묶으면 꺼낸 판의 모서리다 */
const bracketCorner = ({ entity, foot, from, to }: { entity: StackEntity; foot: Foot; from: number; to: number }) => ({
  x: foot.x1 + (entity.pick !== undefined && from === entity.pick && to === entity.pick ? STACK.pull : 0),
  y: foot.y0,
})

const bracketsOf = ({ entity, foot, fit, lang }: { entity: StackEntity; foot: Foot; fit: Fit; lang: Lang }): StackBracket[] => {
  const groups = entity.groups ?? []
  const { pitch } = stackDims(entity)
  const raw = groups.map((g) => {
    const c = bracketCorner({ entity, foot, from: g.from, to: g.to })
    const top = project({ ...c, z: g.to * pitch }, fit)
    const bottom = project({ ...c, z: (g.from - 1) * pitch }, fit)
    return { g, x: top.x + STACK.gap, y0: top.y, y1: bottom.y, text: pickLang(g.label as Text, lang)! }
  })
  const centers = spreadLabels({ want: raw.map((r) => (r.y0 + r.y1) / 2), gap: STACK.spread })
  return raw.map((r, i) => {
    const lx = r.x + STACK.nub + STACK.lead
    const cy = centers[i]
    const w = labelWidth(r.text)
    return {
      text: r.text,
      active: !!r.g.active,
      x: r.x,
      y0: r.y0,
      y1: r.y1,
      label: { x: lx, y: cy - STACK.labelH / 2, w, h: STACK.labelH },
      lead: { a: { x: r.x + STACK.nub, y: (r.y0 + r.y1) / 2 }, b: { x: lx - 2, y: cy } },
    }
  })
}

// ── 배치 ──────────────────────────────────────────────────

export type StackLayout = {
  slabs: StackSlab[]
  brackets: StackBracket[]
  /** 앞 모서리의 안내 선(바닥에서 맨 위까지) */
  guide?: { a: Point; b: Point }
  /** 올라가기: 맨 아래 판 가운데에서 맨 위 판 가운데까지 판마다 멈추며 올라간다 */
  climb?: { from: Point; to: Point; stops: number; seconds: number; delay: number; kind: 'prompt' | 'token' }
  /** 수정(8강)의 안내 선: 왼쪽 모서리(바닥 (x0, y1)의 세로 모서리)의 맨 위(a)에서 바닥(b)까지. 올라가기와 다른 모서리라 둘이 함께 보인다 */
  fixGuide?: { a: Point; b: Point }
  /** 수정: 맨 위 판 가운데에서 맨 아래 판 가운데까지 판마다 멈추며 내려간다 */
  fall?: { from: Point; to: Point; stops: number; seconds: number; delay: number }
  /** 윗면 가운데(칩 그림이 놓인다) */
  topCenter: Point
}

export const layoutStack = ({ entity, foot, fit, lang }: { entity: StackEntity; foot: Foot; fit: Fit; lang: Lang }): StackLayout => {
  const { pitch } = stackDims(entity)
  const top = stackTop({ layers: entity.layers, pitch })
  const edge = (z: number) => project({ x: foot.x1, y: foot.y1, z }, fit)
  const leftEdge = (z: number) => project({ x: foot.x0, y: foot.y1, z }, fit)
  const c = entity.climb
  const f = entity.fix
  return {
    slabs: stackSlabs({ entity, foot, fit }),
    brackets: bracketsOf({ entity, foot, fit, lang }),
    ...(c ? { guide: { a: edge(0), b: edge(top) } } : {}),
    ...(c ? { climb: { from: edge(pitch / 2), to: edge(top - pitch / 2), stops: entity.layers, seconds: c.seconds, delay: c.delay ?? 0, kind: c.kind } } : {}),
    ...(f ? { fixGuide: { a: leftEdge(top), b: leftEdge(0) } } : {}),
    ...(f ? { fall: { from: leftEdge(top - pitch / 2), to: leftEdge(pitch / 2), stops: entity.layers, seconds: f.seconds, delay: f.delay ?? 0 } } : {}),
    topCenter: project({ x: (foot.x0 + foot.x1) / 2, y: (foot.y0 + foot.y1) / 2, z: top }, fit),
  }
}

/** 괄호 이름 칸(배치 점검에 쓰고, 다른 라벨이 피한다) */
export const stackFlats = (l: StackLayout): { id: string; box: Box }[] => l.brackets.map((b, i) => ({ id: `stacklabel:${i}`, box: b.label }))

/** 맞춤을 정할 때 살펴보는 k들. 벌린 양은 k의 구간마다 직선으로 바뀌므로, 이 사이의 어느 k에서도 이름이 맞춤 조각 안에 든다 */
const FIT_KS = Array.from({ length: 16 }, (_, i) => 0.5 + i * 0.02)

/**
 * 맞춤에 넣는 조각(단위 좌표 + px): 두 언어의 괄호 이름 칸. 이름은 괄호 가운데(단위 좌표)에 매달고,
 * 벌린 양이 k마다 다르므로 k 0.5~0.8에서 움직이는 범위 전체를 칸 하나로 덮는다
 */
export const stackFitShapes = ({ entity, foot }: { entity: StackEntity; foot: Foot }): { name: string; shape: FitShape }[] => {
  const groups = entity.groups ?? []
  if (!groups.length) return []
  const out: { name: string; shape: FitShape }[] = []
  for (const lang of ['ko', 'en'] as Lang[]) {
    // 맞춤 조각은 원점 맞춤(ox = oy = 0)에서 잰다. 괄호 가운데의 단위 좌표에 k를 곱한 자리가 원래 두려던 자리다
    const moves = groups.map(() => ({ lo: Infinity, hi: -Infinity }))
    for (const k of FIT_KS) {
      const l = bracketsOf({ entity, foot, fit: { ox: 0, oy: 0, k }, lang })
      l.forEach((b, i) => {
        const d = b.label.y + b.label.h / 2 - (b.y0 + b.y1) / 2
        moves[i].lo = Math.min(moves[i].lo, d)
        moves[i].hi = Math.max(moves[i].hi, d)
      })
    }
    groups.forEach((g, i) => {
      const c = bracketCorner({ entity, foot, from: g.from, to: g.to })
      const at = unitProject({ ...c, z: ((g.from - 1 + g.to) / 2) * stackDims(entity).pitch })
      const w = labelWidth(pickLang(g.label as Text, lang)!)
      const m = moves[i]
      out.push({
        name: `stacklabel:${i}:${lang}`,
        shape: { kind: 'rect', at, dx: STACK.gap + STACK.nub + STACK.lead, dy: m.lo - STACK.labelH / 2, w, h: STACK.labelH + (m.hi - m.lo) },
      })
    })
  }
  return out
}
