// 띠: 모델이 한 번에 받는 글(컨텍스트 창). 칸이 정해져 있고 구간마다 역할 색이다.
// 구간의 길이는 transform: scaleX로 바뀐다(레이아웃 속성을 움직이지 않는다)
import { FONT, FONT_SMALL, STRIP, type StripLayout } from '../measure'
import type { StripEntity } from '../types'

const UNIT = 100

export const Strip = ({ entity, body }: { entity: StripEntity; body: StripLayout }) => {
  const top = body.title ? STRIP.titleH + STRIP.titleGap : 0
  const h = STRIP.barH
  return (
    <g className={`strip${entity.overflow ? ' is-overflow' : ''}`}>
      {body.title && (
        <text className="strip-title" y={13} fontSize={FONT}>
          {body.title}
        </text>
      )}
      <g transform={`translate(0 ${top})`}>
        <rect className="strip-track" width={body.w} height={h} rx={6} />
        {body.segments.map((s, i) => (
          <rect
            key={i}
            className={`strip-seg role-${s.role}`}
            width={UNIT}
            height={h}
            style={{ transform: `translate(${s.x}px, 0) scaleX(${s.w / UNIT})` }}
          />
        ))}
        {body.segments.slice(1).map((s, i) => (
          <line key={i} className="strip-divider" x1={s.x} x2={s.x} y1={0} y2={h} />
        ))}
        <rect className="strip-outline" width={body.w} height={h} rx={6} />
      </g>
      {body.legend.map((item, i) => (
        <g key={i} transform={`translate(${item.x} ${item.y})`} className={`role-${item.role}`}>
          <rect className="part-face strip-swatch" y={2} width={STRIP.swatch} height={STRIP.swatch} rx={2} />
          <text className="part-label" x={STRIP.swatch + 5} y={11} fontSize={FONT_SMALL}>
            {item.text}
          </text>
        </g>
      ))}
    </g>
  )
}
