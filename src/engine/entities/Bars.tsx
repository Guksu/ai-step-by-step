// 후보 막대: 다음 조각이 될 후보와 가능성. 뽑힌 것은 짙은 막대 + 굵은 글자 + 굵은 % — 색만이 아니라 굵기로도 갈린다
import { BARS, CARD_R, FONT_BODY, FONT_SMALL, type BarsLayout } from '../measure'
import type { BarsEntity, Lang } from '../types'

export const Bars = ({ entity, body, lang }: { entity: BarsEntity; body: BarsLayout; lang: Lang }) => {
  const top = body.pad + (body.title ? BARS.titleH + BARS.titleGap : 0)
  const barX = body.pad + body.labelW + body.colGap
  const max = Math.max(...entity.items.map((it) => it.p), 1e-9)
  return (
    <g className="card-bars">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      {body.title && (
        <text className="card-title" x={body.pad} y={body.pad + 12} fontSize={FONT_SMALL}>
          {body.title}
        </text>
      )}
      {entity.items.map((item, i) => {
        const y = top + i * body.rowH
        const picked = entity.picked === i
        return (
          <g key={i} className={picked ? 'bar is-picked' : 'bar'} transform={`translate(0 ${y})`}>
            <text className="bar-label" x={body.pad} y={14} fontSize={FONT_BODY}>
              {item.label[lang]}
            </text>
            <rect className="bar-track" x={barX} y={4} width={body.barW} height={BARS.barH} rx={BARS.barH / 2} />
            <rect
              className="bar-fill"
              x={0}
              y={4}
              width={body.barW}
              height={BARS.barH}
              rx={BARS.barH / 2}
              style={{ transform: `translate(${barX}px, 0) scaleX(${Math.max(BARS.barH / body.barW, item.p / max)})` }}
            />
            <text className="bar-pct mono" x={body.w - body.pad} y={14} fontSize={FONT_SMALL} textAnchor="end">
              {Math.round(item.p * 100)}%
            </text>
          </g>
        )
      })}
    </g>
  )
}
