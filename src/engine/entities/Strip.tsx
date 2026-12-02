// 띠: 모델이 한 번에 받는 글. 글자(제목·범례)는 위, 막대는 아래 — 선은 막대에만 닿는다.
// 구간마다 역할 색 면 + 1px 짙은 테두리. 길이·자리는 transform(scaleX·translate)으로만 바뀌고,
// 범례도 같은 시간에 transform으로 옮겨 가 막대와 함께 움직인다
import { FONT, FONT_SMALL, STRIP, type StripLayout } from '../measure'
import type { StripEntity } from '../types'

const UNIT = 100

export const Strip = ({ entity, body }: { entity: StripEntity; body: StripLayout }) => {
  const { bar } = body
  return (
    <g className={`strip${entity.overflow ? ' is-overflow' : ''}`}>
      {body.title && (
        <text className="strip-title" y={13} fontSize={FONT}>
          {body.title}
        </text>
      )}
      {body.legend.map((item, i) => (
        <g key={i} className={`strip-legend role-${item.role}`} style={{ transform: `translate(${item.x}px, ${item.y}px)` }}>
          <rect className="part-face strip-swatch" y={4} width={STRIP.swatch} height={STRIP.swatch} rx={2} />
          <text className="part-label" x={STRIP.swatch + 5} y={13} fontSize={FONT_SMALL}>
            {item.text}
          </text>
        </g>
      ))}
      <g transform={`translate(0 ${bar.y})`}>
        <rect className="strip-track" width={bar.w} height={bar.h} rx={6} />
        {body.segments.map((s, i) => (
          <rect
            key={i}
            className={`strip-seg role-${s.role}`}
            x={0}
            y={0.5}
            width={UNIT}
            height={bar.h - 1}
            style={{ transform: `translate(${s.x}px, 0) scaleX(${s.w / UNIT})` }}
          />
        ))}
        {body.free && body.free.label && body.free.w > 64 && (
          <text className="part-label" x={body.free.x + body.free.w / 2} y={bar.h / 2 + 4} fontSize={FONT_SMALL} textAnchor="middle">
            {body.free.label}
          </text>
        )}
        <rect className="strip-outline" width={bar.w} height={bar.h} rx={6} />
      </g>
    </g>
  )
}
