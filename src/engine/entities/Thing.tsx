// 바닥에 선 물건: 둥근 입체 상자(모델·도구 카드), 받침 위의 휴대폰, 원기둥, 바닥에 누운 띠.
// 둥근 모서리는 면마다 같은 색의 굵은 선(둥근 이음)으로 부풀려 그리고, 그 뒤에 실루엣을 외곽선 색으로 한 단계 더 굵게 깐다.
import type React from 'react'
import { boxPolygons, cylinderShape, project, type Box3, type Fit, type Point } from '../iso'
import { THING, zoneOutline, type StripPart, type ThingLayout } from '../layout'
import { labelTextAnchor, MAP, type MapDotLayout } from '../mapLayout'
import { ROW } from '../rowLayout'
import { FONT, FONT_SMALL } from '../measure'
import { STACK, stackDims } from '../stackLayout'
import type { CardEntity, IconName, Role, SheetEntity, StackEntity, ZoneEntity } from '../types'
import type { Ramp } from './Defs'
import { PacketShape } from './Packet'
import { STAGE_ICON_PATHS } from './StageIcon'

const pts = (a: Point[]) => a.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

/** 부풀리는 선의 굵기. 그림이 작아지면(k) 함께 줄인다 */
const inflate = (r: number, k: number) => Math.max(3, (r * k) / 0.74)

/**
 * 둥근 입체 상자. show는 그릴 부분이다: 'all'(보통), 'faces'(외곽선 없이 면만), 'outline'(외곽선만, 조금 더 굵게).
 * 밀려난 구간은 구간끼리 맞닿아도 면이 겹쳐 짙어지지 않도록, 외곽선을 또렷하게 따로 깔고 그 위에 면을 반투명 한 겹으로 얹는다
 */
export const IsoBox = ({
  box,
  ramp,
  r,
  fit,
  className,
  show = 'all',
}: {
  box: Box3
  ramp: Ramp
  r: number
  fit: Fit
  className?: string
  show?: 'all' | 'faces' | 'outline'
}) => {
  const p = boxPolygons(box, fit)
  const w = inflate(r, fit.k)
  return (
    <g className={`iso-box ramp-${ramp}${className ? ` ${className}` : ''}`}>
      {show !== 'faces' && <polygon className="iso-sil" points={pts(p.silhouette)} strokeWidth={w + (show === 'outline' ? 4.4 : 3.2)} />}
      {show !== 'outline' && (
        <>
          <polygon className="iso-front" points={pts(p.front)} fill={`url(#iso-l-${ramp})`} strokeWidth={w} />
          <polygon className="iso-side" points={pts(p.side)} strokeWidth={w} />
          <polygon className="iso-top" points={pts(p.top)} fill={`url(#iso-t-${ramp})`} strokeWidth={w} />
          <path className="iso-edge" d={`M${pts([p.edge[0]])}L${pts([p.edge[1]])}L${pts([p.edge[2]])}`} />
        </>
      )}
    </g>
  )
}

/** 윗면에 눕힌 무늬의 변환: 무늬의 가로 → 바닥 x, 세로 → 바닥 y. s는 무늬 한 단위의 바닥 길이 */
const flatOnTop = ({ at, k, s }: { at: Point; k: number; s: number }) =>
  `matrix(${0.866 * k * s} ${0.5 * k * s} ${-0.866 * k * s} ${0.5 * k * s} ${at.x} ${at.y})`

/** 모델 칩: 흰 둥근 네모 + 보라 심 + 다리. 윗면에 눕혀 그린다 */
const Chip = ({ at, k }: { at: Point; k: number }) => (
  <g transform={flatOnTop({ at, k, s: 1.15 })} className="iso-chip">
    <path className="iso-chip-legs" d="M-12 -22v-9M0 -22v-9M12 -22v-9M-12 22v9M0 22v9M12 22v9M-22 -12h-9M-22 0h-9M-22 12h-9M22 -12h9M22 0h9M22 12h9" />
    <rect className="iso-chip-face" x={-22} y={-22} width={44} height={44} rx={11} />
    <rect className="iso-chip-core" x={-9} y={-9} width={18} height={18} rx={5} />
  </g>
)

const FlatIcon = ({ name, at, k }: { name: IconName; at: Point; k: number }) => (
  <g transform={`${flatOnTop({ at, k, s: 2.6 })} translate(-12 -12)`} className="iso-flat-icon">
    {STAGE_ICON_PATHS[name].map((d, i) => (
      <path key={i} d={d} />
    ))}
  </g>
)

const rampOf = (role: Role, dead: boolean): Ramp => (dead ? 'dead' : role)

const CardThing = ({ entity, t, fit }: { entity: CardEntity; t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const { h } = THING.card
  const top = project({ x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2, z: h }, fit)
  const dead = entity.state === 'dead'
  // 겹친 뒤 몸(N7 stack)은 앞 몸과 같은 상자를 옅게 그린다. 아이콘은 앞 몸에만 그린다
  const backs = t.geom.solids.slice(0, -1)
  return (
    <g>
      {/* 뒤 몸들을 한 묶음으로 옅게 한다. 몸마다 옅게 하면 가운데 몸 너머로 맨 뒤 몸의 모서리가 비친다 */}
      {backs.length ? (
        <g className="iso-stack-back">
          {backs.map((s, i) => (s.kind === 'box' ? <IsoBox key={i} box={s} ramp={rampOf(entity.role, dead)} r={9} fit={fit} /> : null))}
        </g>
      ) : null}
      <IsoBox box={{ ...f, z0: 0, z1: h }} ramp={rampOf(entity.role, dead)} r={9} fit={fit} />
      {entity.icon === 'model' ? (
        <Chip at={top} k={fit.k} />
      ) : (
        // 아이콘 선 색(--c5)은 역할 색 묶음에서 온다. 아이콘은 상자 묶음 밖에 있으므로 따로 감싼다(모델이 아닌 카드 물건은 14강에서 처음 나왔다)
        <g className={`ramp-${rampOf(entity.role, dead)}`}>
          <FlatIcon name={entity.icon} at={top} k={fit.k} />
        </g>
      )}
    </g>
  )
}

const DeviceThing = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const { slab, body } = THING.device
  const bx = f.x0 + body.x
  const by = f.y0 + body.y
  // 화면은 몸의 +x 면(화면 오른쪽 앞)에 있다. 면 위의 점: u는 y 방향, v는 높이
  const face = (u: number, v: number) => project({ x: bx + body.w, y: by + u, z: slab.h + v }, fit)
  const lines: [number, number, Ramp][] = [
    [88, 40, 'user'],
    [74, 28, 'user'],
    [52, 36, 'model'],
    [38, 22, 'model'],
  ]
  const sw = Math.max(3, (5.5 * fit.k) / 0.74)
  return (
    <g>
      <IsoBox box={{ ...f, z0: 0, z1: slab.h }} ramp="slab" r={8} fit={fit} />
      <IsoBox box={{ x0: bx, y0: by, x1: bx + body.w, y1: by + body.d, z0: slab.h, z1: slab.h + body.h }} ramp="user" r={6} fit={fit} />
      <polygon className="iso-screen" points={pts([face(8, 102), face(58, 102), face(58, 12), face(8, 12)])} strokeWidth={Math.max(3, (5 * fit.k) / 0.74)} />
      {lines.map(([v, w, ramp], i) => {
        const a = face(14, v)
        const b = face(14 + w, v)
        return <path key={i} className={`iso-chat ramp-${ramp}`} d={`M${a.x} ${a.y}L${b.x} ${b.y}`} strokeWidth={sw} />
      })}
    </g>
  )
}

const StoreThing = ({ role, t, fit }: { role: Role; t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const { r, h } = THING.store
  const c = cylinderShape({ cx: f.x0 + r, cy: f.y0 + r, r, z0: 0, z1: h }, fit)
  return (
    <g className={`iso-store ramp-${role}`}>
      <path
        className="iso-sil"
        d={`M${c.top.x - c.rx} ${c.top.y}V${c.bottom.y}A${c.rx} ${c.ry} 0 0 0 ${c.bottom.x + c.rx} ${c.bottom.y}V${c.top.y}Z`}
        strokeWidth={4}
      />
      <path
        className="iso-front"
        d={`M${c.top.x - c.rx} ${c.top.y}V${c.bottom.y}A${c.rx} ${c.ry} 0 0 0 ${c.bottom.x + c.rx} ${c.bottom.y}V${c.top.y}Z`}
        fill={`url(#iso-l-${role})`}
      />
      <ellipse className="iso-top iso-top-line" cx={c.top.x} cy={c.top.y} rx={c.rx} ry={c.ry} fill={`url(#iso-t-${role})`} />
    </g>
  )
}

/** 바닥 x 구간의 화면 모양(띠와 같은 깊이·높이) */
const bandPolygons = ({ x0, x1, t, fit }: { x0: number; x1: number; t: ThingLayout; fit: Fit }) =>
  boxPolygons({ x0, y0: t.geom.foot.y0, x1, y1: t.geom.foot.y1, z0: 0, z1: THING.strip.h }, fit)

/** 밀려난 구간·돌아온 구간의 움직임: lift(띠에서 들려 나와 내려놓임), slide(바닥 위로 옮겨짐), settle(제자리에 내려놓임) */
export type ChunkMotion = { kind: 'lift' | 'slide' | 'settle'; dx: number; dy: number } | null

/** 바닥 x로 dist만큼 떨어진 곳의 화면 거리 */
const floorShift = (dist: number, k: number) => ({ dx: dist * 0.866 * k, dy: dist * 0.5 * k })

/**
 * 구간의 움직임을 앞 모양(prev)과 비교해 정한다. 같은 모양이 이어지면 움직이지 않는다.
 * - 밀려난 구간: 앞에서도 밀려나 있었으면 그 자리에서 미끄러진다(들지 않는다). 띠 안에 있었거나 앞 모양이 없으면(처음 그림·다시 재생)
 *   원래 자리에서 들려 나온다. 더미의 상한 때문에 짧아진 구간은 길이가 달라 옮기면 엉뚱한 구간 위를 지나므로 제자리에 내려놓는다
 * - 띠 안 구간: 앞에서 밀려나 있었으면 더미에서 들려 제자리로 돌아온다
 */
export const chunkMotions = ({ t, prev, fit }: { t: ThingLayout; prev: ThingLayout | null; fit: Fit }) => {
  const now = t.geom.strip?.dropped ?? []
  const before = prev?.geom.strip?.dropped ?? []
  const dropped: Record<string, ChunkMotion> = {}
  for (const p of now) {
    const was = before.find((q) => q.id === p.id)
    if (was) dropped[p.id ?? ''] = Math.abs(was.x0 - p.x0) < 0.5 ? null : { kind: 'slide', ...floorShift(was.x0 - p.x0, fit.k) }
    else if (p.shrunk) dropped[p.id ?? ''] = { kind: 'settle', dx: 0, dy: 0 }
    else dropped[p.id ?? ''] = { kind: 'lift', ...floorShift(p.home - p.x0, fit.k) }
  }
  const parts: Record<string, ChunkMotion> = {}
  // 옮겨 온 구간(9강 7단계)의 사본: 두 번째 출발 id부터 만든다. 키는 "구간 id<출발 id"다
  const copies: Record<string, ChunkMotion> = {}
  // 들고 나는 구간이 있는 띠(11강)에서는 앞 모양의 띠 안에도 있던 구간이 그 자리에서 미끄러져 온다. 1~10강의 띠는 그대로 겹쳐 바뀐다
  const shifting = !!prev && [...(t.geom.parts ?? []), ...(prev.geom.parts ?? [])].some((p) => p.fadeIn)
  for (const p of t.geom.parts ?? []) {
    const was = before.find((q) => q.id === p.id)
    if (was) parts[p.id ?? ''] = { kind: 'lift', ...floorShift(was.x0 - p.x0, fit.k) }
    const inside = shifting && !was ? prev!.geom.parts?.find((q) => q.id === p.id && !q.empty) : undefined
    if (inside && Math.abs(inside.x0 - p.x0) >= 0.5) parts[p.id ?? ''] = { kind: 'slide', ...floorShift(inside.x0 - p.x0, fit.k) }
    // 옮겨 온 구간은 앞 단계의 띠 안 자리에서 들려 나온다. 앞 모양이 없으면(처음 그림·다시 재생) 제자리에 그대로 둔다
    if (!p.movedFrom || !prev) continue
    p.movedFrom.forEach((from, i) => {
      const src = prev.geom.parts?.find((q) => q.id === from)
      if (!src) return
      const m: ChunkMotion = { kind: 'lift', ...floorShift(src.x0 - p.x0, fit.k) }
      if (i === 0) parts[p.id ?? ''] = m
      else copies[`${p.id}<${from}`] = m
    })
  }
  // 앞 모양에서 빈 칸이던 구간이 실제 구간이 됐다(10강 부탁에서 빠진 정보가 채워진다). 9강의 채움처럼 나타난다. 앞 모양이 없으면 그대로 둔다
  const filled: Record<string, true> = {}
  for (const p of t.geom.parts ?? []) {
    if (p.empty || p.tag || !prev) continue
    if (prev.geom.parts?.some((q) => q.id === p.id && q.empty)) filled[p.id ?? ''] = true
  }
  // 앞 모양에 없던 구간이 들어왔다(11강 예시 구간). fadeIn을 단 구간만 불투명도로 나타난다(1~10강의 띠는 그대로다)
  const entered: Record<string, true> = {}
  for (const p of t.geom.parts ?? []) {
    if (!p.fadeIn || !prev) continue
    if (!prev.geom.parts?.some((q) => q.id === p.id)) entered[p.id ?? ''] = true
  }
  return { dropped, parts, copies, filled, entered }
}

const motionStyle = (m: ChunkMotion) =>
  m ? ({ '--dx': `${m.dx.toFixed(1)}px`, '--dy': `${m.dy.toFixed(1)}px` } as React.CSSProperties) : undefined
const motionClass = (m: ChunkMotion) => (m ? ` move-${m.kind}` : '')

/**
 * 띠. 창이 있으면(2강) 구간 뒤의 남은 자리는 면 없이 점선 윤곽만, 답 자리는 빗금, 넘친 부분은 띠 끝 너머의 빨간 윤곽으로 그리고,
 * 밀려난 구간은 띠 시작점 바깥 바닥에 놓는다(또렷한 외곽선 + 반투명 면). motions는 앞 모양에서 이어지는 움직임이다(chunkMotions)
 */
/** 빈 칸의 모양(옅은 윗면·앞면 + 점선 윤곽). 9강의 빈 칸과 10강의 빠진 정보 칸, 그 칸이 채워질 때의 바탕이 함께 쓴다 */
const EmptyOutline = ({ p, t, fit }: { p: StripPart; t: ThingLayout; fit: Fit }) => {
  const outline = bandPolygons({ x0: p.x0, x1: p.x1, t, fit })
  return (
    <>
      <g className={`strip-empty-face ramp-${p.role}`}>
        <polygon className="strip-empty-front" points={pts(outline.front)} />
        <polygon className="strip-empty-top" points={pts(outline.top)} />
      </g>
      <g className="strip-empty">
        <polygon points={pts(outline.silhouette)} />
        <path d={`M${pts([outline.edge[0]])}L${pts([outline.edge[1]])}L${pts([outline.edge[2]])}`} />
      </g>
    </>
  )
}

/**
 * 9강 빈 칸: 점선 윤곽(남은 자리와 같은 모양)에 옅은 윗면·앞면을 깐다. 면이 없으면 바로 앞 이름표의 옆면이 다 보여
 * 마지막 이름표만 다른 이름표보다 커 보인다. 옅은 면이 그 옆면을 덮어 다섯 이름표가 같은 크기로 보인다.
 * 채움은 조각마다 상자를 따로 그리지 않는다(조각마다 테두리·흰 모서리·그러데이션이 생겨 줄무늬가 된다).
 * 늘 상자 하나(칸 시작부터 찬 조각 끝까지)로 그리고, 새 조각이 닿을 때마다 한 조각 더 긴 상자가 바로 앞 길이의 상자 위로
 * 불투명도로만 나타난다. 다 차면 그 상자가 칸 전체를 덮어 챗봇 구간 하나가 된다
 */
const EmptyPart = ({ p, t, fit, filled }: { p: StripPart; t: ThingLayout; fit: Fit; filled: number }) => {
  const n = p.fill?.pieces ?? 1
  const k = Math.min(n, filled)
  const step = (p.x1 - p.x0) / n
  const f = t.geom.foot
  const box = (pieces: number) => ({ x0: p.x0, y0: f.y0, x1: p.x0 + pieces * step, y1: f.y1, z0: 0, z1: THING.strip.h })
  // 다 찼을 때 범례의 옅은 칸과 같은 색이어야 하므로, 옅은 구간(12강 풀이)은 찬 상자도 옅은 면으로 그린다. 9강 빈 칸은 톤이 없어 그대로다
  const cls = p.tone === 'light' ? 'is-light' : undefined
  return (
    <g data-segment={p.id} data-filled={k} className="strip-part strip-empty-part">
      <EmptyOutline p={p} t={t} fit={fit} />
      {k > 1 && (
        <g className="strip-fill-base">
          <IsoBox box={box(k - 1)} ramp={p.role} r={5} fit={fit} className={cls} />
        </g>
      )}
      {k > 0 && (
        // 조각이 닿을 때마다 새 상자가 다시 나타나도록 키에 찬 수를 넣는다
        <g key={k} className="strip-fill-piece" data-pieces={k}>
          <IsoBox box={box(k)} ramp={p.role} r={5} fit={fit} className={cls} />
        </g>
      )}
    </g>
  )
}

/** 머리글 판의 높이(띠 높이에 대한 비율) */
const HEADER_RISE = 1.45

const StripThing = ({
  t,
  fit,
  motions,
  hide = [],
  fills = {},
  masking = [],
}: {
  t: ThingLayout
  fit: Fit
  motions?: ReturnType<typeof chunkMotions>
  hide?: string[]
  /** 빈 칸마다 찬 조각 수(9강 4단계). Stage가 흐름의 도착 수로 센다 */
  fills?: Record<string, number>
  /** 빗금이 아직 나타나지 않은 가린 구간의 id(17강 maskAfter). Stage가 흐름의 도착 수로 정한다 */
  masking?: string[]
}) => {
  const f = t.geom.foot
  const extra = t.geom.strip
  const room = extra?.room ? bandPolygons({ x0: extra.room.x0, x1: extra.room.x1, t, fit }) : null
  const over = extra?.over ? bandPolygons({ x0: extra.over.x0, x1: extra.over.x1, t, fit }) : null
  const dropped = extra?.dropped ?? []
  // 머리글(13강)은 색인 탭처럼 띠 위로 솟은 흰 판이다. 같은 높이로 그리면 짧은 구간이 9강 이름표, 번갈아 옅은 자료와 함께 바코드처럼 보였고, 낮은 판은 이웃 구간에 가려 보이지 않았다
  const box = (p: { x0: number; x1: number; header?: true }) => ({ x0: p.x0, y0: f.y0, x1: p.x1, y1: f.y1, z0: 0, z1: p.header ? THING.strip.h * HEADER_RISE : THING.strip.h })
  const isMoving = (p: StripPart) => !!p.movedFrom && !!motions?.parts[p.id ?? '']
  // 움직임이 바뀌면 다시 그려 처음부터 움직이도록 키에 자리를 넣는다
  const chunkKey = (p: { id?: string; x0: number }, m: ChunkMotion) => `${p.id}:${Math.round(p.x0)}:${m?.kind ?? 'still'}`
  return (
    <g>
      {room && (
        <g className="strip-room" data-room={extra!.room!.size}>
          <polygon points={pts(room.silhouette)} />
          <path d={`M${pts([room.edge[0]])}L${pts([room.edge[1]])}L${pts([room.edge[2]])}`} />
        </g>
      )}
      {/* 옮겨 오는 중인 구간(9강 7단계)은 다른 구간 위로 날아가도록 맨 나중에 그린다. 움직임이 없으면(1~8강, 처음 그림) 차례가 그대로다 */}
      {[...(t.geom.parts ?? []).filter((p) => !isMoving(p)), ...(t.geom.parts ?? []).filter(isMoving)]
        .filter((p) => !hide.includes(p.id ?? ''))
        .map((p, i) => {
          // 채움이 달린 구간(9강 빈 칸, 12강 풀이와 답)은 점선 윤곽 위로 흐름이 닿는 만큼 차오른다
          if (p.empty || p.fill) return <EmptyPart key={`empty:${p.id}`} p={p} t={t} fit={fit} filled={fills[p.id ?? ''] ?? 0} />
          const m = motions?.parts[p.id ?? ''] ?? null
          const cls = [p.reserved ? 'is-reserved' : '', p.tone === 'light' ? 'is-light' : '', p.tag ? 'is-tag' : '', p.header ? 'is-header' : ''].filter(Boolean).join(' ')
          if (motions?.filled?.[p.id ?? '']) {
            // 빠진 정보가 채워졌다(10강): 그 자리의 점선 윤곽 위에 구간 상자가 불투명도로만 나타난다(9강 빈 칸의 채움과 같은 방식)
            return (
              <g key={`filled:${p.id}:${Math.round(p.x0)}`} data-segment={p.id} className="strip-part strip-empty-part">
                <EmptyOutline p={p} t={t} fit={fit} />
                <g className="strip-fill-piece">
                  <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className={cls || undefined} />
                </g>
              </g>
            )
          }
          if (motions?.entered?.[p.id ?? '']) {
            // 들어온 구간(11강): 그 자리에서 불투명도로만 나타난다. 앞에 빈 칸이 있던 것이 아니므로 점선 윤곽은 그리지 않는다
            return (
              <g key={`entered:${p.id}:${Math.round(p.x0)}`} className="strip-fill-piece">
                <g data-segment={p.id} className="strip-part">
                  <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className={cls || undefined} />
                </g>
              </g>
            )
          }
          const copies = (p.movedFrom ?? []).slice(1).map((from) => ({ from, m: motions?.copies?.[`${p.id}<${from}`] ?? null })).filter((c) => c.m)
          const key = chunkKey({ id: p.id ?? String(i), x0: p.x0 }, m)
          const one = p.overlay ? (
            // 덮개가 있는 구간(17강 가림, N1의 캐시·숨은 지시·요약)은 그 역할의 옅은 면 위에 무늬를 한 겹 더 그린다.
            // 무늬 겹만 기다렸다가(maskAfter·overlayAfter) 불투명도로 나타난다. 17강의 빗금은 예전 이름(is-masked)을 그대로 쓴다
            <g key={key} data-segment={p.id ?? i} className={`strip-part${motionClass(m)}`} style={motionStyle(m)}>
              <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className="is-light" />
              <g className={`strip-mask${masking.includes(p.id ?? '') ? ' is-waiting' : ''}`} data-mask={`${t.id}:${p.id ?? ''}`}>
                <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className={p.overlay.pattern === 'mask' ? 'is-masked' : `is-ov-${p.overlay.pattern}`} />
              </g>
            </g>
          ) : (
            <g key={key} data-segment={p.id ?? i} className={`strip-part${motionClass(m)}`} style={motionStyle(m)}>
              <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className={cls || undefined} />
            </g>
          )
          if (!copies.length) return one
          // 함께 옮겨 와 겹치는 사본(두 번째 규칙): 자기 출발점에서 같은 자리로 날아와 내려앉는다(그 뒤에는 원래 구간과 꼭 겹친다)
          return (
            <g key={`${key}:moved`}>
              {copies.map((c) => (
                <g key={c.from} className={`strip-part strip-move-copy${motionClass(c.m)}`} style={motionStyle(c.m)} aria-hidden="true">
                  <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} className={cls || undefined} />
                </g>
              ))}
              {one}
            </g>
          )
        })}
      {over && (
        <g className="strip-over" data-over={extra!.over!.size}>
          <polygon points={pts(over.silhouette)} />
          <path d={`M${pts([over.edge[0]])}L${pts([over.edge[1]])}L${pts([over.edge[2]])}`} />
        </g>
      )}
      {dropped.length > 0 && (
        <g className="strip-dropped-pile" data-dropped-pile={dropped.map((p) => p.id).join(',')}>
          {/* 맞닿은 구간의 면이 겹쳐 짙어지지 않도록, 외곽선을 먼저 또렷하게(불투명) 그리고 면은 그 위에 반투명 한 겹으로 얹는다 */}
          <g className="strip-dropped-lines">
            {dropped.map((p) => {
              const m = motions?.dropped[p.id ?? ''] ?? null
              return (
                <g key={chunkKey(p, m)} className={`strip-dropped${motionClass(m)}`} style={motionStyle(m)}>
                  <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} show="outline" />
                </g>
              )
            })}
          </g>
          <g className="strip-dropped-faces">
            {dropped.map((p) => {
              const m = motions?.dropped[p.id ?? ''] ?? null
              return (
                <g key={chunkKey(p, m)} className={`strip-dropped${motionClass(m)}`} data-dropped={p.id} style={motionStyle(m)}>
                  <IsoBox box={box(p)} ramp={p.role} r={5} fit={fit} show="faces" className={p.tone === 'light' ? 'is-light' : undefined} />
                </g>
              )
            })}
          </g>
        </g>
      )}
      {t.spans && <SpanBars t={t} fit={fit} />}
    </g>
  )
}

const pt = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`

/**
 * 청크 괄호(N1): 띠 지붕 위로 띄운 판(바닥 x축과 나란한 굵은 선)과 두 끝에서 지붕으로 내려오는 짧은 선. 겹친 괄호는 판이 포개져 짙다.
 * 끊긴 자리(tone 'bad' 괄호의 끝)의 선만 빨갛고(괄호의 다른 끝은 보통 선), 괄호 끝의 지붕에 짧은 톱니를 그린다. 괄호가 12px보다 짧아 접히면 옅은 판 하나와 톱니만 남는다.
 * 좁은 배치(한 줄)에서는 포개진 판이 한 선으로 보이므로 겹친 부분을 청크 색으로 칠한다.
 * 표시 라벨의 세로 선은 위 층(라벨 층)에 그리므로 판 앞을 지나간다
 */
const SpanBars = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  const sp = t.spans!
  const cy = (t.geom.foot.y0 + t.geom.foot.y1) / 2
  const half = (t.geom.foot.y1 - t.geom.foot.y0) / 2 - 8
  // 톱니: 지붕 위 바닥 y축(띠의 폭 방향)을 따라 x로 ±3 꺾어, 띠를 가로질러 끊은 선처럼 보이게 한다
  const zig = (x: number) => {
    const n = 6
    const out: Point[] = []
    for (let i = 0; i <= n; i += 1) out.push(project({ x: x + (i % 2 ? 3 : -3), y: cy - half + (2 * half * i) / n, z: t.geom.h }, fit))
    return `M${out.map(pt).join('L')}`
  }
  return (
    <g className={`strip-spans${sp.collapsed ? ' is-collapsed' : ''}`} data-spans={t.id}>
      {sp.bars.map((b) => (
        <g key={b.id} data-span={b.id}>
          {!sp.collapsed && (
            <>
              <path className={`strip-span-tick${b.cutA ? ' is-bad' : ''}`} d={`M${pt(b.roofA)}L${pt(b.a)}`} />
              <path className={`strip-span-tick${b.cutB ? ' is-bad' : ''}`} d={`M${pt(b.roofB)}L${pt(b.b)}`} />
            </>
          )}
          <path className="strip-span-bar" d={`M${pt(b.a)}L${pt(b.b)}`} />
          {b.label && (
            <text className="strip-span-label" x={b.label.x.toFixed(1)} y={b.label.y.toFixed(1)} textAnchor="middle">
              {b.label.text}
            </text>
          )}
        </g>
      ))}
      {sp.overlaps.map((o) => (
        <path key={o.key} className="strip-span-overlap" d={`M${pt(o.a)}L${pt(o.b)}`} />
      ))}
      {sp.cuts.map((c) => (
        <path key={c.x.toFixed(2)} className="strip-span-cut" d={zig(c.x)} />
      ))}
    </g>
  )
}

/**
 * 단어 지도(5강): 낮은 판(무채색) + 윗면의 점·거리 선·이름. 점은 모델 색 한 가지로 그리고, 보는 단어만 질문 색(파랑)으로 크게 그린다.
 * 거리 선의 끝 단어는 이름 뒤에 거리를 고정폭 숫자로 조금 옅게 붙인다("환불 0.6").
 * 옅게 하는 것은 점과 이름의 불투명도뿐이다(이름 색은 옅은 회색이고 대비 4.5:1을 지킨다).
 * appear에 든 점은 차례로 나타난다(불투명도 + 작은 크기). 동작 줄이기를 켜면 CSS가 움직임을 끈다
 */
const MapThing = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const m = t.map
  // 옮겨 가는 점이 있으면(6강) 당기는 선·거리 선·거리 글자는 점이 닿은 뒤에 나타난다
  const moving = !!m?.dots.some((d) => d.from)
  return (
    <g className="iso-map">
      <IsoBox box={{ ...f, z0: 0, z1: THING.map.h }} ramp="slab" r={8} fit={fit} />
      {m && (
        <g className={`map-top${moving ? ' is-after-move' : ''}`}>
          {m.regions && (
            // 칸(N5 근사 색인): 켠 칸의 옅은 면, 칸을 나누는 선 순서로 그린다. 점과 선보다 먼저(아래에) 그린다
            <g className="map-regions" data-map-regions={m.regions.lines.length}>
              {m.regions.lit.map((c, i) => (
                <polygon key={i} className="map-region-lit" points={pts(c)} data-map-lit={i} />
              ))}
              {m.regions.lines.map(([a, b], i) => (
                <path key={i} className="map-region-line" d={`M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`} />
              ))}
            </g>
          )}
          {m.ring && (
            // 거리 고리(N5): 판 위에 누운 점선 원. 판 밖으로 나간 부분은 판 윗면으로 자른다
            <g className="map-ring-clip" clipPath={`url(#map-clip-${t.id})`}>
              <clipPath id={`map-clip-${t.id}`}>
                <polygon points={pts(m.ring.clip)} />
              </clipPath>
              <ellipse className="map-ring" data-map-ring={`${m.ring.from}-${m.ring.to}`} cx={m.ring.c.x} cy={m.ring.c.y} rx={m.ring.rx} ry={m.ring.ry} />
            </g>
          )}
          {m.pulls.map((p) => (
            <path
              key={p.to}
              className={`map-pull${p.strong ? ' is-strong' : ''}`}
              data-map-pull={p.to}
              d={`M${p.a.x.toFixed(1)} ${p.a.y.toFixed(1)}L${p.b.x.toFixed(1)} ${p.b.y.toFixed(1)}`}
              strokeWidth={p.width}
            />
          ))}
          {m.lines.map((l) => (
            <path key={`${l.from}-${l.to}`} className="map-line" data-map-line={`${l.from}-${l.to}`} d={`M${l.a.x.toFixed(1)} ${l.a.y.toFixed(1)}L${l.b.x.toFixed(1)} ${l.b.y.toFixed(1)}`} />
          ))}
          {m.dots.map((d) => (
            <g
              key={d.id}
              className={`map-dot is-${d.state}${d.enter !== undefined ? ' is-entering' : ''}${d.from ? ' is-moving' : ''}`}
              data-map-dot={d.id}
              data-state={d.state}
              style={d.enter !== undefined ? { animationDelay: `calc(var(--build-delay, 0ms) + ${d.enter * 70}ms)` } : undefined}
            >
              {/* 작은 원판: 아래 한 겹(두께)과 윗면. 옮겨 가는 점(6강)은 원판만 출발 자리에서 미끄러져 오고 이름은 닿은 뒤에 나타난다.
                  질문 점(N5)은 모양으로도 보통 점과 구별되도록 바닥에 누운 마름모로 그린다 */}
              {d.state === 'query' ? (
                <>
                  <polygon className="map-dot-side" points={pts(diamond(d, 1.6))} />
                  <polygon className="map-dot-face" points={pts(diamond(d, 0))} />
                </>
              ) : d.from ? (
                <g className="map-dot-body" style={{ '--dx': `${d.from.x.toFixed(1)}px`, '--dy': `${d.from.y.toFixed(1)}px` } as React.CSSProperties}>
                  <ellipse className="map-dot-side" cx={d.c.x} cy={d.c.y + 1.6} rx={d.rx} ry={d.ry} />
                  <ellipse className="map-dot-face" cx={d.c.x} cy={d.c.y} rx={d.rx} ry={d.ry} />
                </g>
              ) : (
                <>
                  <ellipse className="map-dot-side" cx={d.c.x} cy={d.c.y + 1.6} rx={d.rx} ry={d.ry} />
                  <ellipse className="map-dot-face" cx={d.c.x} cy={d.c.y} rx={d.rx} ry={d.ry} />
                </>
              )}
              {!d.bare &&
                (moving && d.dist ? (
                  // 거리 글자만 늦게 나타낸다. 글자 자리가 똑같도록 같은 글줄을 두 번 쓰고 한쪽씩 숨기며, 움직임은 불투명도뿐이다
                  <>
                    <text className="map-label" {...mapLabelAt(d)} y={d.label.y + 12.5} fontSize={FONT}>
                      {d.text}
                      <tspan className="map-dist is-hidden" dx={MAP.distGap} fontSize={FONT_SMALL}>
                        {d.dist}
                      </tspan>
                    </text>
                    <text className="map-label map-label-late" {...mapLabelAt(d)} y={d.label.y + 12.5} fontSize={FONT} aria-hidden="true">
                      <tspan className="is-hidden">{d.text}</tspan>
                      <tspan className="map-dist" dx={MAP.distGap} fontSize={FONT_SMALL}>
                        {d.dist}
                      </tspan>
                    </text>
                  </>
                ) : (
                  <text className="map-label" {...mapLabelAt(d)} y={d.label.y + 12.5} fontSize={FONT}>
                    {d.text}
                    {d.dist && (
                      <tspan className="map-dist" dx={MAP.distGap} fontSize={FONT_SMALL}>
                        {d.dist}
                      </tspan>
                    )}
                  </text>
                ))}
            </g>
          ))}
        </g>
      )}
    </g>
  )
}

/**
 * 단어 줄(6강): 위에서 아래로 선 낮은 받침(칸)·이름·연결. 칸은 무채색 받침이고 보는 단어만 질문 색(파랑)이다.
 * 보는 단어 뒤의 단어는 점선 윤곽(채우지 않는다)과 옅은 이름으로 그린다. 연결은 칸의 오른쪽 꼭짓점끼리 잇고 칸 위에 그린다.
 * 가장 센 연결이 닿는 칸은 테두리를, 그 강도는 글자를 강조 색으로 칠한다.
 * 연결은 가장 센 것만 강조 색이고 나머지는 회색 선이며, 모두 보기의 연결은 가늘고 옅게 긋는다. 이름 뒤의 강도는 고정폭 숫자로 조금 옅게 적는다(5강의 거리 글자와 같다).
 * 선 굵기는 움직이지 않으므로(움직임은 불투명도뿐이다) 굵기가 바뀐 연결은 새 선으로 다시 그려 옅게 나타낸다
 */
const RowThing = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  const r = t.row
  if (!r) return null
  // 연결은 칸의 오른쪽 꼭짓점에서 나가 오른쪽으로만 휘므로 칸을 덮지 않는다. 그래서 칸 그림자나 받침 옆면에 묻히지 않도록 칸 위에 그린다
  return (
    <g className="iso-row">
      {r.cells.map((c) => {
        const box = { ...c.tile, z0: 0, z1: THING.row.h }
        return (
          <g key={c.i} className={`row-cell is-${c.state}`} data-row-cell={c.i} data-state={c.state}>
            {c.state === 'later' ? (
              <polygon className="row-cell-later" points={pts(boxPolygons(box, fit).silhouette)} />
            ) : (
              <IsoBox box={box} ramp={c.state === 'focus' ? 'user' : 'slab'} r={5} fit={fit} />
            )}
            {/* 가장 센 연결이 닿는 칸: 연결과 같은 강조 색 테두리 */}
            {c.state === 'strong' && <polygon className="row-cell-mark" points={pts(boxPolygons(box, fit).silhouette)} />}
            <text className="row-label" x={c.label.x + c.label.w - 2} y={c.label.y + 12.5} textAnchor="end" fontSize={FONT}>
              {c.text}
              {c.pct && (
                <tspan className="row-pct" dx={ROW.pctGap} fontSize={FONT_SMALL}>
                  {c.pct}
                </tspan>
              )}
            </text>
          </g>
        )
      })}
      <g className="row-arcs">
        {r.arcs.map((a) => (
          <path
            key={`${a.from}-${a.to}-${a.tone}-${a.width}`}
            className={`row-arc is-${a.tone}${a.from === a.to ? ' is-self' : ''}`}
            data-row-arc={`${a.from}-${a.to}`}
            data-tone={a.tone}
            d={a.d}
            strokeWidth={a.width}
          />
        ))}
      </g>
    </g>
  )
}

/**
 * 층을 쌓은 기둥(7강): 모델 색의 얇은 판을 아래부터 그린다(위 판이 아래 판의 윗면을 덮는다). 판마다 실루엣을 외곽선 색으로 먼저 깔아서
 * 판 사이에 가는 선이 생긴다. 둥근 모서리로 부풀리는 IsoBox를 쓰면 판이 2~3px이라 그 선이 묻힌다.
 * 층 수를 넘는 자리의 판(off)은 투명하게 위로 비켜 있다가, 조절 막대로 층 수가 바뀌면 판이 쌓이거나 빠진다(transform·opacity만 쓴다).
 * 꺼낸 판(3단계)은 제자리에서 오른쪽 앞으로 미끄러져 나와 강조 색으로 남는다. 괄호와 이름은 기둥 오른쪽에 둔다.
 * 올라가기(4·6·10단계)는 앞 모서리에 가는 안내 선과 위쪽 화살촉을 그리고, 그 위를 패킷이 판마다 멈추며 올라간다(동작 줄이기를 켜면 패킷은 그리지 않는다)
 */
const StackThing = ({ entity, t, fit, paused, reducedMotion }: { entity: StackEntity; t: ThingLayout; fit: Fit; paused: boolean; reducedMotion: boolean }) => {
  const s = t.stack
  if (!s) return null
  const c = s.climb
  const fall = s.fall
  const paper = !!entity.paper
  const top = entity.layers * stackDims(entity).pitch * fit.k
  const f = t.geom.foot
  const base = project({ x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2, z: 0 }, fit)
  // 읽은 부분(8강 7단계)이 있는 더미만 종이마다 강조 색 겹을 하나 더 그린다. 조절 막대로 값이 바뀌면 그 겹의 불투명도만 바뀐다
  const litLayer = entity.lit !== undefined
  return (
    <g
      className={`iso-stack${paper ? ' is-paper' : ''}${entity.build && !reducedMotion ? ' is-building' : ''}${paused ? ' is-paused' : ''}`}
      data-layers={entity.layers}
      data-lit={litLayer ? entity.lit : undefined}
    >
      <g className={`stack-slabs ${paper ? 'ramp-paper' : 'ramp-model'}`}>
        {s.slabs.map((sl, i) => {
          const p = boxPolygons(sl.box, fit)
          const style = {
            '--i': i,
            ...(sl.picked ? { '--dx': `${(-sl.shift.dx).toFixed(1)}px`, '--dy': `${(-sl.shift.dy).toFixed(1)}px` } : {}),
          } as React.CSSProperties
          return (
            <g
              key={sl.layer}
              className={`stack-slab${sl.off ? ' is-off' : ''}${sl.picked ? ' is-picked' : ''}`}
              data-layer={sl.layer}
              data-off={sl.off ? 'true' : undefined}
              style={style}
            >
              <polygon className="stack-sil" points={pts(p.silhouette)} />
              <polygon className="stack-front" points={pts(p.front)} />
              <polygon className="stack-side" points={pts(p.side)} />
              <polygon className="stack-top" points={pts(p.top)} />
              {litLayer && (
                <g className={`stack-lit${sl.lit ? ' is-on' : ''}`} data-lit={sl.lit ? 'true' : undefined}>
                  <polygon className="stack-lit-front" points={pts(p.front)} />
                  <polygon className="stack-lit-side" points={pts(p.side)} />
                  <polygon className="stack-lit-top" points={pts(p.top)} />
                </g>
              )}
            </g>
          )
        })}
      </g>
      {paper ? (
        // 학습 데이터의 맨 윗장: 이 더미가 글이라는 것이 보이도록 모델 칩 대신 글줄 넷을 그린다
        <PaperLines at={s.topCenter} k={fit.k} />
      ) : (
        // 윗면의 모델 칩: 모델 상자(1~6강)와 같은 그림이라 이 기둥이 모델이라는 것이 보인다. 층 수가 바뀌면 맨 위를 따라 오르내린다
        <g className="stack-chip" style={{ transform: `translate(0px, ${(-top).toFixed(1)}px)` }}>
          <Chip at={base} k={fit.k * 0.9} />
        </g>
      )}
      {s.fixGuide && (
        // 수정(8강): 왼쪽 모서리의 가는 안내 선 + 아래쪽 화살촉(동작 줄이기를 켜도 늘 보인다)
        <g className="stack-fix-guide" data-stack-fix-guide={t.id}>
          <path className="stack-fix-line" d={`M${s.fixGuide.a.x.toFixed(1)} ${(s.fixGuide.a.y - 6).toFixed(1)}V${s.fixGuide.b.y.toFixed(1)}`} />
          {/* 화살촉은 올라가기(7강)의 1.3배다. 수정 색이 옅어 같은 크기면 아래를 가리키는 것이 잘 안 보인다(2026-12-08 검토) */}
          <path className="stack-fix-head" d="M0 0L-6.5 -11L6.5 -11Z" transform={`translate(${s.fixGuide.b.x.toFixed(1)} ${(s.fixGuide.b.y + 2).toFixed(1)})`} />
        </g>
      )}
      {fall && reducedMotion && (
        // 동작 줄이기: 본문에 "세모 셋"이 나오므로, 내려가는 세모 대신 안내 선 위에 멈춘 세모 셋(1/4, 1/2, 3/4 자리)을 그린다
        <g className="stack-fix-still" data-stack-fix-still={t.id}>
          {[0.25, 0.5, 0.75].map((f) => (
            <g key={f} transform={`translate(${(fall.from.x + (fall.to.x - fall.from.x) * f).toFixed(1)} ${(fall.from.y + (fall.to.y - fall.from.y) * f).toFixed(1)})`}>
              <PacketShape kind="fix" />
            </g>
          ))}
        </g>
      )}
      {fall &&
        !reducedMotion &&
        // 수정이 끊이지 않고 이어지는 것처럼 보이도록 점 셋이 한 바퀴의 1/3씩 늦게 출발한다(올라가기와 방식이 같고 방향만 거꾸로다).
        // 레슨에 들어오며 쌓을 때는 모델의 쌓기 차례(--build-delay) 뒤에 출발한다. 올라가기와 같은 때를 기준으로 해야 6단계의 "반쯤 간 뒤"가 맞는다
        [0, 1, 2].map((n) => {
          const delay = `calc(var(--build-delay, 0ms) + ${fall.delay + (fall.seconds * n) / 3}s)`
          return (
            <g
              key={n}
              className="stack-climb stack-fall"
              data-stack-fix={t.id}
              data-seconds={fall.seconds}
              style={{ animationDuration: `${fall.seconds}s`, animationDelay: delay } as React.CSSProperties}
            >
              <g
                className="stack-climb-move"
                style={
                  {
                    '--climb-dy': `${(fall.to.y - fall.from.y).toFixed(1)}px`,
                    animationDuration: `${fall.seconds}s`,
                    animationDelay: delay,
                    animationTimingFunction: `steps(${Math.max(2, fall.stops)}, jump-none)`,
                  } as React.CSSProperties
                }
              >
                <g transform={`translate(${fall.from.x.toFixed(1)} ${fall.from.y.toFixed(1)})`}>
                  <PacketShape kind="fix" />
                </g>
              </g>
            </g>
          )
        })}
      {s.guide && (
        <g className="stack-guide" data-stack-guide={t.id}>
          <path className="stack-guide-line" d={`M${s.guide.a.x.toFixed(1)} ${s.guide.a.y.toFixed(1)}V${(s.guide.b.y + 6).toFixed(1)}`} />
          <path className="stack-guide-head" d="M0 0L-5 8.5L5 8.5Z" transform={`translate(${s.guide.b.x.toFixed(1)} ${(s.guide.b.y - 2).toFixed(1)})`} />
        </g>
      )}
      {c && !reducedMotion && (
        // 이어진 두 단계의 올라가기가 서로 다르면(8강 3·4단계) 키가 달라져 점을 새로 그리고 움직임을 처음부터 다시 한다.
        // 같은 올라가기면 키가 같아 이어 간다(7강은 올라가기가 이어진 단계가 없어 그대로다)
        <g
          key={`${c.kind}-${c.seconds}-${c.delay}`}
          className="stack-climb"
          data-stack-climb={t.id}
          data-seconds={c.seconds}
          style={{ animationDuration: `${c.seconds}s`, animationDelay: `calc(var(--build-delay, 0ms) + ${c.delay}s)` } as React.CSSProperties}
        >
          <g
            className="stack-climb-move"
            style={
              {
                '--climb-dy': `${(c.to.y - c.from.y).toFixed(1)}px`,
                animationDuration: `${c.seconds}s`,
                animationDelay: `calc(var(--build-delay, 0ms) + ${c.delay}s)`,
                animationTimingFunction: `steps(${Math.max(2, c.stops)}, jump-none)`,
              } as React.CSSProperties
            }
          >
            <g transform={`translate(${c.from.x.toFixed(1)} ${c.from.y.toFixed(1)})`}>
              {c.kind === 'prompt' && <circle className="pk-glow pk-glow-prompt" r={11} />}
              {c.kind === 'token' && <circle className="pk-glow pk-glow-token" r={11} />}
              <PacketShape kind={c.kind} />
            </g>
          </g>
        </g>
      )}
      {s.brackets.map((b, i) => {
        const mid = (b.y0 + b.y1) / 2
        const moved = Math.abs(b.lead.b.y - b.lead.a.y) > 0.5
        return (
          <g key={`${i}-${b.text}`} className={`stack-bracket${b.active ? ' is-active' : ''}`} data-stack-bracket={i} data-active={b.active ? 'true' : undefined}>
            <path
              className="stack-bracket-line"
              d={`M${(b.x - STACK.tick).toFixed(1)} ${b.y0.toFixed(1)}H${b.x.toFixed(1)}V${b.y1.toFixed(1)}H${(b.x - STACK.tick).toFixed(1)}M${b.x.toFixed(1)} ${mid.toFixed(1)}H${(b.x + STACK.nub).toFixed(1)}`}
            />
            <path
              className="stack-bracket-lead"
              d={
                moved
                  ? `M${b.lead.a.x.toFixed(1)} ${b.lead.a.y.toFixed(1)}L${b.lead.b.x.toFixed(1)} ${b.lead.b.y.toFixed(1)}`
                  : `M${b.lead.a.x.toFixed(1)} ${b.lead.a.y.toFixed(1)}H${b.lead.b.x.toFixed(1)}`
              }
            />
            <text className="stack-label" x={b.label.x + 2} y={b.label.y + 12.5} fontSize={FONT}>
              {b.text}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** 학습 데이터의 맨 윗장에 눕힌 글줄 넷(바닥 단위 길이, 윗면 가운데 기준) */
const PaperLines = ({ at, k }: { at: Point; k: number }) => (
  <g transform={flatOnTop({ at, k, s: 1 })} className="stack-paper-lines">
    <path d="M-48 -30h70M-48 -12h88M-48 6h80M-48 24h52" />
  </g>
)

/**
 * 따로 놓인 종이(8강 9단계): 얇고 높게 선 종이 한 장. 면은 옅은 종이 색이고, 더미에 들지 않은 글(모델이 읽지 못한 글)이라 윤곽은 점선이다.
 * 넓은 옆면(+x)에 글줄 셋을 그린다
 */
const SheetThing = ({ t, fit }: { entity: SheetEntity; t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const { h } = THING.sheet
  const p = boxPolygons({ ...f, z0: 0, z1: h }, fit)
  // 넓은 옆면(x = x1) 위의 한 점
  const P = ({ y, z }: { y: number; z: number }) => project({ x: f.x1, y, z }, fit)
  const line = ({ z, len }: { z: number; len: number }) => `M${pts([P({ y: f.y0 + 12, z })])}L${pts([P({ y: f.y0 + 12 + len, z })])}`
  return (
    <g className="iso-sheet ramp-paper" data-sheet={t.id}>
      <polygon className="sheet-front" points={pts(p.front)} />
      <polygon className="sheet-side" points={pts(p.side)} />
      <polygon className="sheet-top" points={pts(p.top)} />
      <path className="sheet-lines" d={`${line({ z: h - 22, len: 46 })}${line({ z: h - 38, len: 40 })}${line({ z: h - 54, len: 30 })}`} />
      <polygon className="sheet-outline" points={pts(p.silhouette)} />
    </g>
  )
}

/** 질문 점(N5)의 마름모: 바닥의 네모를 아이소메트릭 화면에 눕힌 모양(가로 rx, 세로 ry)이고, dy만큼 아래로 내린다(두께 한 겹) */
const diamond = (d: MapDotLayout, dy: number): Point[] => [
  { x: d.c.x, y: d.c.y - d.ry + dy },
  { x: d.c.x + d.rx, y: d.c.y + dy },
  { x: d.c.x, y: d.c.y + d.ry + dy },
  { x: d.c.x - d.rx, y: d.c.y + dy },
]

/** 이름 글자의 x와 붙는 끝. 자기 점에 가까운 쪽에 붙인다(mapLayout의 labelTextAnchor) */
const mapLabelAt = (d: MapDotLayout) => {
  const { x, anchor } = labelTextAnchor({ box: d.label, own: d.c })
  return { x, textAnchor: anchor }
}

/**
 * 바닥 영역(N6): 바닥에 눕힌 둥근 네모. 반투명이면 격자가 비쳐 얼룩지므로 면은 역할의 가장 옅은 색을 바탕과 섞은 불투명 색으로 칠한다.
 * 외곽선은 역할의 외곽선 색으로 그린 점선이다. 그림자와 높이는 없다
 */
export const ZoneThing = ({ entity, t, fit }: { entity: ZoneEntity; t: ThingLayout; fit: Fit }) => (
  <g className={`iso-zone${entity.role ? ` ramp-${entity.role}` : ' is-plain'}${entity.style === 'solid' ? ' is-solid' : ''}`}>
    <polygon points={pts(zoneOutline(t.geom, fit))} />
  </g>
)

/** 아직 나오지 않은 물건의 자리: 실루엣의 점선 윤곽만 그린다. 바닥 영역은 그 단계에만 나오므로 자리 표시를 쓰지 않는다 */
export const GhostThing = ({ t }: { t: ThingLayout }) => (
  <g className="iso-ghost">
    {t.outlines.map((o, i) => (
      <polygon key={i} points={pts(o)} />
    ))}
  </g>
)

/** hide: 그리지 않을 띠 구간 id. 새 모양에서 밀려나 움직이는 구간이 제자리에 한 번 더 보이지 않도록, 겹쳐 바꾸는 옛 모양에서 쓴다 */
export const ThingShape = ({
  t,
  fit,
  motions,
  hide,
  paused = false,
  reducedMotion = false,
  fills,
  masking,
}: {
  t: ThingLayout
  fit: Fit
  motions?: ReturnType<typeof chunkMotions>
  hide?: string[]
  paused?: boolean
  reducedMotion?: boolean
  /** 띠의 빈 칸마다 찬 조각 수(9강) */
  fills?: Record<string, number>
  /** 빗금이 아직 나타나지 않은 가린 구간(17강) */
  masking?: string[]
}) => {
  const e = t.entity
  if (e.ghost) return <GhostThing t={t} />
  switch (e.kind) {
    case 'card':
      return <CardThing entity={e} t={t} fit={fit} />
    case 'device':
      return <DeviceThing t={t} fit={fit} />
    case 'store':
      return <StoreThing role={e.role} t={t} fit={fit} />
    case 'strip':
      return <StripThing t={t} fit={fit} motions={motions} hide={hide} fills={fills} masking={masking} />
    case 'map':
      return <MapThing t={t} fit={fit} />
    case 'row':
      return <RowThing t={t} fit={fit} />
    case 'stack':
      return <StackThing entity={e} t={t} fit={fit} paused={paused} reducedMotion={reducedMotion} />
    case 'sheet':
      return <SheetThing entity={e} t={t} fit={fit} />
    case 'zone':
      return <ZoneThing entity={e} t={t} fit={fit} />
  }
}

/** 바닥 그림자: 밑면을 오른쪽 아래로 밀고 넓힌 다각형을, 가장자리로 사라지는 그라데이션으로 채운다(필터 없이) */
export const FloorShadow = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  // 단어 줄은 칸마다 작은 그림자를 그린다(밑면 전체로 보면 칸 사이는 비어 있는 바닥이다)
  if (t.entity.kind === 'row') return <>{t.geom.solids.map((s, i) => (s.kind === 'box' ? <TileShadow key={i} f={s} fit={fit} /> : null))}</>
  const f = t.geom.foot
  const P = (x: number, y: number) => project({ x, y }, fit)
  const o = t.entity.kind === 'card' ? 0.3 : t.entity.kind === 'device' ? 0.22 : 0.26
  const g = 22
  return (
    <polygon
      className="iso-floor-shadow"
      points={pts([P(f.x0 + 10 - g, f.y0 + 10 - g), P(f.x1 + 26 + g, f.y0 + 10 - g), P(f.x1 + 26 + g, f.y1 + 26 + g), P(f.x0 + 10 - g, f.y1 + 26 + g)])}
      fill="url(#iso-shadow)"
      opacity={o}
    />
  )
}

/** 작은 받침의 그림자(단어 줄의 칸): 바닥 그림자를 칸 크기에 맞춰 줄인 것 */
const TileShadow = ({ f, fit }: { f: { x0: number; y0: number; x1: number; y1: number }; fit: Fit }) => {
  const P = (x: number, y: number) => project({ x, y }, fit)
  const g = 6
  return (
    <polygon
      className="iso-floor-shadow"
      points={pts([P(f.x0 + 3 - g, f.y0 + 3 - g), P(f.x1 + 8 + g, f.y0 + 3 - g), P(f.x1 + 8 + g, f.y1 + 8 + g), P(f.x0 + 3 - g, f.y1 + 8 + g)])}
      fill="url(#iso-shadow)"
      opacity={0.22}
    />
  )
}
