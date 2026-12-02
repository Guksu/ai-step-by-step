// 알약: 물건의 이름표와 선 라벨. 흰 면 + 부드러운 그림자(묶음에 필터 하나). 모델에 속한 것은 옅은 보라
import type { Box } from '../iso'
import { FONT } from '../measure'

export const Pill = ({ box, text, tone, ghost = false }: { box: Box; text: string; tone: 'plain' | 'model'; ghost?: boolean }) => (
  <g className={`pill pill-${tone}${ghost ? ' is-ghost' : ''}`} transform={`translate(${box.x} ${box.y})`}>
    <rect width={box.w} height={box.h} rx={box.h / 2} />
    <text x={box.w / 2} y={box.h / 2 + 4.5} fontSize={FONT} textAnchor="middle">
      {text}
    </text>
  </g>
)
