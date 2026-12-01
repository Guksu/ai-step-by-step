// 꼬리표: 부품 아래의 작은 알약. 뜻은 글자로 전하고 색은 거든다
import { FONT_SMALL, TAG, type tagRow } from '../measure'

export const Tags = ({ row, width, top }: { row: ReturnType<typeof tagRow>; width: number; top: number }) => {
  if (row.items.length === 0) return null
  let x = (width - row.w) / 2
  return (
    <g transform={`translate(0 ${top + TAG.top})`}>
      {row.items.map((item, i) => {
        const g = (
          <g key={i} className={`tag tone-${item.tone}`} transform={`translate(${x} 0)`}>
            <rect width={item.w} height={TAG.h} rx={6} />
            <text x={item.w / 2} y={14} fontSize={FONT_SMALL} textAnchor="middle">
              {item.text}
            </text>
          </g>
        )
        x += item.w + TAG.gap
        return g
      })}
    </g>
  )
}
