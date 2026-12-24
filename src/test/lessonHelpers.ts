// 레슨 테스트가 함께 쓰는 도우미. 개발자 레슨이 늘어나면서 테스트 파일을 과정별로 나누는데, 나뉜 파일이 같은 무대 크기,
// 배치 점검, 글 모으기를 써야 기준이 하나로 남는다(동작은 바꾸지 않고 lessons.test.ts에서 그대로 옮겼다)
import { boxesOverlap, polygonHitsBox, polygonsOverlap, segmentHitsBox, type Box, type Point } from '../engine/iso'
import { isHiddenAt, outlineBulge, pointAlong, spanLabelBox, type SceneLayout } from '../engine/layout'
import { boxToPoint, labelInk, mapFlats } from '../engine/mapLayout'
import { rowFlats } from '../engine/rowLayout'
import { stackFlats } from '../engine/stackLayout'
import type { Lang, Scene } from '../engine/types'
import { controlValues } from '../course/lib'
import type { Step } from '../course/types'

export const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힣]/
/** 모든 레슨·무대·언어를 한꺼번에 놓아 보는 테스트의 시간 한도(5강의 단어 지도는 좁은 배치에서 이름 자리 찾기에 수십 ms가 든다) */
export const SLOW = 30000

export type Found = { path: string; ko: string; en: string }

/** 객체를 돌며 { ko, en } 형태의 글을 모두 모은다 */
export const collectTexts = (value: unknown, path = ''): Found[] => {
  if (!value || typeof value !== 'object') return []
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
  if (keys.length === 2 && keys.includes('ko') && keys.includes('en')) {
    return [{ path, ko: String(obj.ko), en: String(obj.en) }]
  }
  return keys.flatMap((k) => collectTexts(obj[k], `${path}.${k}`))
}

/** 조작이 있는 단계는 모든 값의 장면을 펼친다 */
export const stepScenes = (step: Step): { label: string; scene: Scene; extra: unknown }[] => {
  const base = [{ label: 'scene', scene: step.scene, extra: step.metrics }]
  const c = step.control
  if (!c || !step.view) return base
  return [
    ...base,
    ...controlValues(step).map((v) => {
      const view = step.view!(v)
      const extra = c.type === 'slider' ? [view.metrics, c.format(v as number)] : view.metrics
      return { label: `view(${String(v)})`, scene: view.scene, extra }
    }),
  ]
}

// ── 배치: 모든 단계·언어·조작 값·무대 크기에서 ─────────────
// 무대 크기는 실제 화면의 그림 칸이다: 1920·1440(넓음), 1280·1024(좁은 넓음), 1200 언저리(세로 배치의 가장 넓은 것),
// 768·390·360·320(세로 배치)

export const SIZES: [number, number][] = [
  [950, 560],
  [822, 522],
  [662, 520],
  [654, 520],
  [600, 520],
  [584, 600],
  [398, 600],
  [356, 600],
  [326, 640],
  [294, 640],
]
export const LANGS: Lang[] = ['ko', 'en']

export const ARROW = 12

/** 꺾은선의 한 점에서 가장 가까운 거리 */
export const distToPolyline = (p: Point, pts: Point[]) => {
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

export const problemsOf = ({ l, scene, where, lessonId }: { l: SceneLayout; scene: Scene; where: string; lessonId: string }) => {
  const problems: string[] = []
  const { width, height } = l
  const things = Object.values(l.things)
  const flats: [string, Box][] = [
    ...Object.values(l.cards).map((c) => [c.id, c.box] as [string, Box]),
    ...things.filter((t) => t.pill).map((t) => [`pill:${t.id}`, t.pill!.box] as [string, Box]),
    // 배지(N7)
    ...things.flatMap((t) => (t.badges ?? []).map((b, i) => [`badge:${t.id}:${i}`, b.box] as [string, Box])),
    // 띠 구간의 표시 라벨(2강)
    ...things.flatMap((t) => (t.marks ?? []).map((m) => [`mark:${t.id}:${m.seg}`, m.box] as [string, Box])),
    // 밀려난 더미의 양 라벨(2강 9단계)
    ...things.filter((t) => t.dropTag).map((t) => [`droptag:${t.id}`, t.dropTag!.box] as [string, Box]),
    // 청크 괄호의 이름(N1, 넓은 배치만). 괄호의 판과 양 끝 선은 아래에서 무대 안에 있는지만 본다
    ...things.flatMap((t) => (t.spans?.bars ?? []).flatMap((b) => (b.label ? [[`span:${t.id}:${b.id}`, spanLabelBox(b)!] as [string, Box]] : []))),
    // 단어 지도(5강)의 이름(거리를 단 이름 포함). 다른 카드·라벨과 겹치지 않아야 한다
    ...things.filter((t) => t.map).flatMap((t) => mapFlats(t.map!).map((f) => [f.id, f.box] as [string, Box])),
    // 단어 줄(6강)의 이름(강도 글자 포함)
    ...things.filter((t) => t.row).flatMap((t) => rowFlats(t.row!).map((f) => [`${t.id}:${f.id}`, f.box] as [string, Box])),
    // 층을 쌓은 기둥(7강)의 판 번호·괄호 이름
    ...things.filter((t) => t.stack).flatMap((t) => stackFlats(t.stack!).map((f) => [`${t.id}:${f.id}`, f.box] as [string, Box])),
    ...Object.values(l.links)
      .filter((g) => g.label)
      .map((g) => [`label:${g.id}`, g.label!.box] as [string, Box]),
  ]
  for (const [id, b] of flats) {
    if (b.x < 0 || b.y < 0 || b.x + b.w > width + 0.5 || b.y + b.h > height + 0.5) problems.push(`${where}: ${id} 무대 밖`)
  }
  // 바닥 영역(N6)은 몸이 아니므로 다른 물건이 그 안에 서고, 선과 라벨이 그 위를 지나도 된다. 대신 안에 선다고 적은 물건은 바닥 범위
  // 안에 있어야 하고, 적지 않은 물건은 안에 선 것처럼 보이지 않도록 화면에서 영역과 닿지 않아야 한다
  const isZone = (t: (typeof things)[number]) => t.entity.kind === 'zone'
  for (const z of things.filter(isZone)) {
    const inside = new Set(z.entity.kind === 'zone' ? (z.entity.inside ?? []) : [])
    const f = z.geom.foot
    for (const t of things) {
      if (t === z || isZone(t)) continue
      const g = t.geom.foot
      if (inside.has(t.id)) {
        if (g.x0 < f.x0 || g.y0 < f.y0 || g.x1 > f.x1 || g.y1 > f.y1) problems.push(`${where}: ${t.id}가 영역 ${z.id} 밖에 선다`)
      } else if (t.outlines.some((pa) => z.outlines.some((pb) => polygonsOverlap(pa, pb, 4)))) problems.push(`${where}: 물건 ${t.id}가 영역 ${z.id}에 닿는다`)
    }
    // 이 배치에서 빠진 것(only)은 없어도 된다
    for (const id of inside) if (!l.things[id] && !scene.entities[id]?.only) problems.push(`${where}: 영역 ${z.id}의 ${id}가 없다`)
  }
  for (const t of things) {
    for (const o of t.outlines) for (const p of o) if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) problems.push(`${where}: ${t.id} 무대 밖`)
    if (isZone(t)) continue
    for (const b of t.spans?.bars ?? []) for (const p of [b.a, b.b]) if (p.x < 0 || p.y - 2 < 0 || p.x > width || p.y > height) problems.push(`${where}: ${t.id} 괄호 ${b.id} 무대 밖`)
    // 지도의 이름은 지도 판 윗면 위에 놓이는 것이라 그 판과의 겹침은 세지 않는다(다른 물건과는 센다)
    // 단어 줄의 이름은 제 칸 바로 왼쪽에 붙는다(제 줄의 칸 윤곽과 닿는 것은 세지 않는다)
    const own = (id: string) => (t.entity.kind === 'map' && /^maplabel:/.test(id)) || (t.entity.kind === 'row' && id.startsWith(`${t.id}:rowlabel:`))
    for (const [id, b] of flats) if (!own(id) && t.outlines.some((o) => polygonHitsBox(o, b))) problems.push(`${where}: ${id} × 물건 ${t.id}`)
    if (t.row) {
      // 연결 곡선을 카드·라벨·이름이 덮지 않는다(제 줄의 이름은 곡선과 반대쪽이라 함께 보아도 닿지 않는다)
      for (const a of t.row.arcs)
        for (const [id, box] of flats)
          for (let i = 1; i < a.pts.length; i += 1)
            if (segmentHitsBox({ a: a.pts[i - 1], b: a.pts[i], box, inset: 1 })) {
              problems.push(`${where}: ${id}가 ${t.id} 연결 ${a.from}-${a.to}를 덮는다`)
              break
            }
      // 다른 물건이 연결 곡선에 닿지 않는다
      for (const o of things)
        if (o !== t)
          for (const a of t.row.arcs)
            if (a.pts.some((p) => o.outlines.some((poly) => polygonHitsBox(poly, { x: p.x - 1, y: p.y - 1, w: 2, h: 2 })))) {
              problems.push(`${where}: 물건 ${o.id}가 ${t.id} 연결 ${a.from}-${a.to}에 닿는다`)
              break
            }
      // 이름은 늘 제 칸에 가장 가깝다(다른 칸은 2px 넘게 더 멀다)
      for (const c of t.row.cells) {
        const ink = labelInk(c.label)
        const near = boxToPoint(ink, c.c)
        for (const o of t.row.cells) if (o !== c && boxToPoint(ink, o.c) <= near + 2) problems.push(`${where}: ${t.id} 이름 ${c.i}가 칸 ${o.i}에 가깝다`)
      }
    }
  }
  // 물건끼리 화면에서 겹치지 않는다(둥근 모서리로 양쪽이 6px씩 부푸므로 12px 띄운다)
  for (let i = 0; i < things.length; i += 1)
    for (let j = i + 1; j < things.length; j += 1) {
      const a = things[i]
      const b = things[j]
      if (isZone(a) || isZone(b)) continue
      if (a.outlines.some((pa) => b.outlines.some((pb) => polygonsOverlap(pa, pb, 12)))) problems.push(`${where}: 물건 ${a.id} × ${b.id}`)
    }
  for (let i = 0; i < flats.length; i += 1)
    for (let j = i + 1; j < flats.length; j += 1) if (boxesOverlap(flats[i][1], flats[j][1])) problems.push(`${where}: ${flats[i][0]} × ${flats[j][0]}`)

  const links = Object.values(l.links)
  for (const g of links) {
    const link = scene.links[g.id]
    // 선은 자기 양 끝이 아닌 물건의 바닥을 지나지 않는다(바닥 좌표에서)
    for (const t of things) {
      if (t.id === link.from || t.id === link.to || t.entity.ghost || isZone(t)) continue
      const f = t.geom.foot
      const box = { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 }
      for (let i = 1; i < g.floor.length; i += 1) if (segmentHitsBox({ a: g.floor[i - 1], b: g.floor[i], box, inset: 0.5 })) problems.push(`${where}: 선 ${g.id}가 ${t.id}의 바닥을 지난다`)
    }
    if (g.visible < 0.6) problems.push(`${where}: 선 ${g.id}가 ${Math.round(g.visible * 100)}%만 보인다`)
    if (!g.over && !['bottom', 'right'].includes(g.toSide)) problems.push(`${where}: 선 ${g.id}의 화살촉이 보이지 않는 변(${g.toSide})에 닿는다`)
    // 화살촉(끝 12px)은 물건에도, 카드·라벨에도 가리지 않는다
    for (let d = g.length - ARROW; d <= g.length; d += 2) {
      if (isHiddenAt(g, d)) {
        problems.push(`${where}: 선 ${g.id}의 화살촉이 물건에 가린다`)
        break
      }
    }
    const a = pointAlong({ link: g, dist: g.length - ARROW })
    const b = g.pts[g.pts.length - 1]
    for (const [id, box] of flats) if (segmentHitsBox({ a, b, box, inset: -2 })) problems.push(`${where}: 선 ${g.id}의 화살촉을 ${id}가 가린다`)
    // 선은 양 끝이 아닌 물건 위로 그어지거나 그 물건을 스치지 않아야 한다. 물건은 둥근 모서리로 외곽선을 부풀려 그리므로(outlineBulge), 숨지 않은
    // 선의 점이 윤곽에서 (부푼 너비 + 2)px 안에 들면 화면에서 선이 그 물건의 지붕·앞면 위나 모서리에 붙어 보인다. 14강 좁은 배치 8단계에서
    // 자료 → 출처 대조 바닥 선이 모델 윤곽에서 6.8px 밖을 지나, 화면에서는 모델 지붕 모서리를 가로질렀다. 바닥 검사는 바닥 좌표만 보고,
    // 옆면 검사는 양 끝 물건만 보므로 셋째 물건은 여기서 본다
    for (const t of things) {
      if (t.id === link.from || t.id === link.to || t.entity.ghost || isZone(t) || NEAR_OK.has(`${lessonId}:${g.id}:${t.id}`)) continue
      for (let d = 0; d <= g.length; d += 2) {
        // 선이 물건 뒤로 들어가는 자리에서는 윤곽에 닿는 것이 맞으므로, 숨는 구간의 앞뒤 BEHIND_EDGE px는 보지 않는다
        if (g.hidden.some(([a, b]) => d > a - BEHIND_EDGE && d < b + BEHIND_EDGE)) continue
        const p = pointAlong({ link: g, dist: d })
        if (t.outlines.some((o) => gapToOutline(o, p) < outlineBulge({ entity: t.entity, k: l.fit.k }) + 2)) {
          problems.push(`${where}: 선 ${g.id}가 물건 ${t.id} 위를 지나거나 스친다`)
          break
        }
      }
    }
    // 선은 제 양 끝 물건의 옆면을 가로지르지 않아야 한다. 지붕에서 나온 선이 앞쪽 아래의 물건으로 내려가면 제 물건의 지붕 그림과 앞면 위로
    // 그어진다(14강 6·8단계 자료 → 출처 대조). 바닥 검사는 양 끝 물건을 빼므로 화면에서 따로 본다. 끝에서 8px 안, 변에서 2px 안,
    // 물건 뒤로 숨는 구간은 세지 않는다. 띠는 지붕이 길게 이어져 제 구간에서 오르는 선이 다른 구간 위를 지나는 것이 정상이라 뺀다
    for (const end of ['from', 'to'] as const) {
      const t = l.things[link[end]]
      if (!t || t.entity.kind === 'strip' || SIDE_CROSS_OK.has(`${lessonId}:${g.id}:${end}`)) continue
      for (let d = 8; d <= g.length - 8; d += 2) {
        const p = pointAlong({ link: g, dist: end === 'from' ? d : g.length - d })
        if (isHiddenAt(g, end === 'from' ? d : g.length - d)) continue
        if (t.outlines.some((o) => o.length === 6 && deepInside(o, p, 2) && !deepInside(roofOf(o), p, -2))) {
          problems.push(`${where}: 선 ${g.id}가 제 ${end === 'from' ? '시작' : '끝'} 물건 ${t.id}의 옆면을 가로지른다`)
          break
        }
      }
    }
    // 카드·라벨이 선을 덮지 않는다(선의 이름은 자기 선 옆에 붙으므로 뺀다)
    for (const [id, box] of flats) {
      if (id === `label:${g.id}`) continue
      for (let i = 1; i < g.pts.length; i += 1) if (segmentHitsBox({ a: g.pts[i - 1], b: g.pts[i], box, inset: 1 })) problems.push(`${where}: ${id}가 선 ${g.id}를 덮는다`)
    }
    // 어느 선의 이름인지 헷갈리지 않도록 라벨은 자기 선에 가장 가까워야 한다
    if (g.label) {
      const c = { x: g.label.box.x + g.label.box.w / 2, y: g.label.box.y + g.label.box.h / 2 }
      const own = distToPolyline(c, g.pts)
      for (const o of links) if (o.id !== g.id && distToPolyline(c, o.pts) < own - 0.5) problems.push(`${where}: 라벨 ${g.id}가 선 ${o.id}에 더 가깝다`)
    }
  }
  // 두 선이 끝점을 함께 쓰지 않는다(화면에서 14px 이상 떨어진다)
  const ends = links.flatMap((g) => [
    { id: `${g.id}:from`, p: g.pts[0] },
    { id: `${g.id}:to`, p: g.pts[g.pts.length - 1] },
  ])
  for (let i = 0; i < ends.length; i += 1)
    for (let j = i + 1; j < ends.length; j += 1) {
      if (ends[i].id.split(':')[0] === ends[j].id.split(':')[0]) continue
      if (Math.hypot(ends[i].p.x - ends[j].p.x, ends[i].p.y - ends[j].p.y) < 14) problems.push(`${where}: ${ends[i].id}와 ${ends[j].id}가 붙어 있다`)
    }
  return problems
}

/**
 * 옆면 가로지르기 검사에서 빼는 선(레슨:선:끝). 5강 좁은 배치의 번호로 꺼내기 선은 모델 지붕 끝(0.95)에서 앞쪽 판으로 건너가며 모델의 앞 모서리를
 * 30px 남짓 지난다. 이 검사가 생기기 전에 확정한 그림이라 그대로 둔다
 */
export const SIDE_CROSS_OK = new Set(['words-as-numbers:lookup:from'])

/** 셋째 물건 가까이 지나도 되는 선(레슨:선:물건). 1강 좁은 배치 6단계의 질문 선은 모델의 왼쪽 아래 변을 따라 나란히 지난다
 * (선이 변과 나란해 가로지르지 않고, 승인된 그림이라 그대로 둔다) */
export const NEAR_OK = new Set(['question-journey:ask:model'])

/** 선이 물건 뒤로 숨는 구간의 앞뒤에서 윤곽 검사를 건너뛰는 길이(px). 선은 윤곽에 닿으며 숨기 때문이다 */
export const BEHIND_EDGE = 16

/** 점에서 볼록 다각형까지의 화면 거리(안이면 0). 변을 밀어낸 다각형은 꼭짓점에서 거리를 부풀리므로 모서리 가까이는 실제 거리로 잰다 */
export const gapToOutline = (poly: Point[], p: Point) => {
  if (deepInside(poly, p, 0)) return 0
  return Math.min(
    ...poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const len2 = dx * dx + dy * dy
      const u = len2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
      return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy)
    }),
  )
}

/** 볼록 다각형의 변들에서 안쪽으로 d 넘게 들어간 점인가(d가 음수면 바깥 |d|까지 넉넉하게 본다) */
export const deepInside = (poly: Point[], p: Point, d: number) => {
  const area = poly.reduce((a, q, i) => {
    const r = poly[(i + 1) % poly.length]
    return a + q.x * r.y - r.x * q.y
  }, 0)
  const turn = Math.sign(area)
  if (!turn) return false
  return poly.every((a, i) => {
    const b = poly[(i + 1) % poly.length]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (len < 1e-6) return true
    return (turn * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))) / len > d
  })
}

/** 상자 실루엣(뒤 위, 오른쪽 위, 오른쪽 아래, 앞 아래, 왼쪽 아래, 왼쪽 위)에서 지붕 네 꼭짓점. 앞 위 꼭짓점은 앞 아래를 기둥 높이만큼 올린 곳 */
export const roofOf = (o: Point[]): Point[] => [o[0], o[1], { x: o[3].x + o[1].x - o[2].x, y: o[3].y + o[1].y - o[2].y }, o[5]]
