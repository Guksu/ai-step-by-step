// 알약: 물건의 이름표와 선 라벨. 흰 면 + 부드러운 그림자(묶음에 필터 하나). 모델에 속한 것은 옅은 보라
import type { Box } from '../iso'
import type { BadgeLayout } from '../layout'
import { FONT, FONT_SMALL } from '../measure'

export const Pill = ({ box, text, tone, ghost = false }: { box: Box; text: string; tone: 'plain' | 'model'; ghost?: boolean }) => (
  <g className={`pill pill-${tone}${ghost ? ' is-ghost' : ''}`} transform={`translate(${box.x} ${box.y})`}>
    <rect width={box.w} height={box.h} rx={box.h / 2} />
    <text x={box.w / 2} y={box.h / 2 + 4.5} fontSize={FONT} textAnchor="middle">
      {text}
    </text>
  </g>
)

/** 배지(N7): 몸에 붙는 작은 알약. 이름 알약보다 낮고 글자가 작다. tone이 있으면 그 색 테두리 */
export const BadgePill = ({ badge }: { badge: BadgeLayout }) => (
  <g className={`badge badge-${badge.place}${badge.tone ? ` tone-${badge.tone}` : ''}${badge.mono ? ' is-mono' : ''}`} transform={`translate(${badge.box.x.toFixed(1)} ${badge.box.y.toFixed(1)})`}>
    <rect width={badge.box.w} height={badge.box.h} rx={badge.box.h / 2} />
    <text x={badge.box.w / 2} y={badge.box.h / 2 + 4} fontSize={FONT_SMALL} textAnchor="middle">
      {badge.text}
    </text>
  </g>
)
