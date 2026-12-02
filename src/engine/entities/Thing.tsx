// 바닥에 선 물건: 둥근 입체 상자(모델·도구 카드), 받침 위의 휴대폰, 원기둥, 바닥에 누운 띠.
// 둥근 모서리는 면마다 같은 색의 굵은 선(둥근 이음)으로 부풀려 그리고, 그 뒤에 실루엣을 외곽선 색으로 한 단계 더 굵게 깐다.
import type React from 'react'
import { boxPolygons, cylinderShape, project, type Box3, type Fit, type Point } from '../iso'
import { THING, type ThingLayout } from '../layout'
import type { CardEntity, IconName, Role } from '../types'
import type { Ramp } from './Defs'
import { STAGE_ICON_PATHS } from './StageIcon'

const pts = (a: Point[]) => a.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

/** 부풀리는 선의 굵기. 그림이 작아지면(k) 함께 줄인다 */
const inflate = (r: number, k: number) => Math.max(3, (r * k) / 0.74)

export const IsoBox = ({ box, ramp, r, fit, className }: { box: Box3; ramp: Ramp; r: number; fit: Fit; className?: string }) => {
  const p = boxPolygons(box, fit)
  const w = inflate(r, fit.k)
  return (
    <g className={`iso-box ramp-${ramp}${className ? ` ${className}` : ''}`}>
      <polygon className="iso-sil" points={pts(p.silhouette)} strokeWidth={w + 3.2} />
      <polygon className="iso-front" points={pts(p.front)} fill={`url(#iso-l-${ramp})`} strokeWidth={w} />
      <polygon className="iso-side" points={pts(p.side)} strokeWidth={w} />
      <polygon className="iso-top" points={pts(p.top)} fill={`url(#iso-t-${ramp})`} strokeWidth={w} />
      <path className="iso-edge" d={`M${pts([p.edge[0]])}L${pts([p.edge[1]])}L${pts([p.edge[2]])}`} />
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
  return (
    <g>
      <IsoBox box={{ ...f, z0: 0, z1: h }} ramp={rampOf(entity.role, dead)} r={9} fit={fit} />
      {entity.icon === 'model' ? <Chip at={top} k={fit.k} /> : <FlatIcon name={entity.icon} at={top} k={fit.k} />}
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

/** 바닥 x 구간의 화면 꼴(띠와 같은 깊이·높이) */
const bandPolygons = ({ x0, x1, t, fit }: { x0: number; x1: number; t: ThingLayout; fit: Fit }) =>
  boxPolygons({ x0, y0: t.geom.foot.y0, x1, y1: t.geom.foot.y1, z0: 0, z1: THING.strip.h }, fit)

/**
 * 띠. 창이 있으면(2강) 구간 뒤의 남은 자리는 점선 윤곽만(면 없음), 답 자리는 빗금, 넘친 조각은 띠 끝 너머의 빨간 윤곽,
 * 밀려난 구간은 띠 시작점 앞 바닥에 옅게 놓인다. 밀려난 구간은 처음 그려질 때 떠난 자리(--dx, --dy)에서 들려 나와 미끄러진다
 */
const StripThing = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
  const f = t.geom.foot
  const extra = t.geom.strip
  const room = extra?.room ? bandPolygons({ x0: extra.room.x0, x1: extra.room.x1, t, fit }) : null
  const over = extra?.over ? bandPolygons({ x0: extra.over.x0, x1: extra.over.x1, t, fit }) : null
  return (
    <g>
      {room && (
        <g className="strip-room" data-room={extra!.room!.size}>
          <polygon points={pts(room.silhouette)} />
          <path d={`M${pts([room.edge[0]])}L${pts([room.edge[1]])}L${pts([room.edge[2]])}`} />
        </g>
      )}
      {(t.geom.parts ?? []).map((p, i) => (
        <g key={i} data-segment={p.id ?? i}>
          <IsoBox
            box={{ x0: p.x0, y0: f.y0, x1: p.x1, y1: f.y1, z0: 0, z1: THING.strip.h }}
            ramp={p.role}
            r={5}
            fit={fit}
            className={p.reserved ? 'is-reserved' : undefined}
          />
        </g>
      ))}
      {over && (
        <g className="strip-over" data-over={extra!.over!.size}>
          <polygon points={pts(over.silhouette)} />
          <path d={`M${pts([over.edge[0]])}L${pts([over.edge[1]])}L${pts([over.edge[2]])}`} />
        </g>
      )}
      {(extra?.dropped ?? []).map((p) => {
        // 떠난 자리까지의 화면 거리: 바닥 x로만 옮겨졌으므로 (0.866, 0.5)·k 방향
        const dist = p.home - p.x0
        const style = { '--dx': `${(dist * 0.866 * fit.k).toFixed(1)}px`, '--dy': `${(dist * 0.5 * fit.k).toFixed(1)}px` } as React.CSSProperties
        return (
          <g key={`dropped-${p.id}`} className="strip-dropped" data-dropped={p.id} style={style}>
            <g className="strip-dropped-face">
              <IsoBox box={{ x0: p.x0, y0: f.y0, x1: p.x1, y1: f.y1, z0: 0, z1: THING.strip.h }} ramp={p.role} r={5} fit={fit} />
            </g>
          </g>
        )
      })}
    </g>
  )
}

/** 아직 나오지 않은 물건의 자리: 실루엣의 점선 윤곽만 */
export const GhostThing = ({ t }: { t: ThingLayout }) => (
  <g className="iso-ghost">
    {t.outlines.map((o, i) => (
      <polygon key={i} points={pts(o)} />
    ))}
  </g>
)

export const ThingShape = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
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
      return <StripThing t={t} fit={fit} />
  }
}

/** 바닥 그림자: 발자국을 오른쪽 아래로 밀고 넓힌 다각형을, 가장자리로 사라지는 그라데이션으로 채운다(필터 없이) */
export const FloorShadow = ({ t, fit }: { t: ThingLayout; fit: Fit }) => {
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
