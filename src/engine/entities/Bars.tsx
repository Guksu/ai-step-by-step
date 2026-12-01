// 후보 막대: 다음 조각이 될 후보와 가능성. 뽑힌 것은 채운 막대 + 굵은 글자
import { BARS, FONT, FONT_SMALL, type BarsLayout } from '../measure'
import type { BarsEntity, Lang } from '../types'

export const Bars = ({ entity, body, lang }: { entity: BarsEntity; body: BarsLayout; lang: Lang }) => {
  const top = BARS.pad + (body.title ? BARS.titleH + BARS.titleGap : 0)
  const barX = BARS.pad + body.labelW + BARS.colGap
  return (
    <g className="bars role-model">
      <rect className="panel-face has-shadow" width={body.w} height={body.h} rx={12} />
      {body.title && (
        <text className="part-label" x={BARS.pad} y={BARS.pad + 12} fontSize={FONT_SMALL}>
          {body.title}
        </text>
      )}
      {entity.items.map((item, i) => {
        const y = top + i * (BARS.rowH + BARS.rowGap)
        const picked = entity.picked === i
        return (
          <g key={i} className={picked ? 'bar is-picked' : 'bar'} transform={`translate(0 ${y})`}>
            <text className="bar-label" x={BARS.pad} y={14} fontSize={FONT}>
              {item.label[lang]}
            </text>
            <rect className="bar-track" x={barX} y={5} width={BARS.barW} height={10} rx={5} />
            <rect
              className="bar-fill"
              x={0}
              y={5}
              width={BARS.barW}
              height={10}
              rx={5}
              style={{ transform: `translate(${barX}px, 0) scaleX(${Math.max(0.02, Math.min(1, item.p))})` }}
            />
            <text
              className="bar-pct mono"
              x={body.w - BARS.pad}
              y={14}
              fontSize={FONT_SMALL}
              textAnchor="end"
            >
              {Math.round(item.p * 100)}%
            </text>
          </g>
        )
      })}
    </g>
  )
}
