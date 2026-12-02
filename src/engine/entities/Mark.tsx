// 구간 표시: 띠 구간 위에 뜬 작은 알약(예: "사이즈 270")과 그 구간 지붕을 가리키는 짧은 세로 선.
// 구간이 밀려나면 알약도 함께 옮겨진다 — 밀려난 구간과 같은 움직임(떠난 자리 --dx·--dy에서 들려 나와 미끄러짐)을 쓴다
import type React from 'react'
import type { MarkLayout } from '../layout'
import { FONT_SMALL } from '../measure'

export const Mark = ({ mark }: { mark: MarkLayout }) => {
  const { box, tip } = mark
  const style = mark.from ? ({ '--dx': `${mark.from.dx.toFixed(1)}px`, '--dy': `${mark.from.dy.toFixed(1)}px` } as React.CSSProperties) : undefined
  return (
    <g className={`mark ramp-${mark.role}${mark.dropped ? ' is-dropped' : ''}`} style={style}>
      <path className="mark-pointer" d={`M${tip.x.toFixed(1)} ${(box.y + box.h).toFixed(1)}V${(tip.y - 2).toFixed(1)}`} />
      <circle className="mark-dot" cx={tip.x} cy={tip.y - 2} r={2.6} />
      <g transform={`translate(${box.x.toFixed(1)} ${box.y.toFixed(1)})`}>
        <rect width={box.w} height={box.h} rx={box.h / 2} />
        <text x={box.w / 2} y={box.h / 2 + 4} fontSize={FONT_SMALL} textAnchor="middle">
          {mark.text}
        </text>
      </g>
    </g>
  )
}
