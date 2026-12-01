// 말풍선: 기기 옆에 붙는다. 꼬리는 왼쪽(기기 쪽)을 가리킨다
import { BUBBLE, FONT, FONT_SMALL, LINE, type BubbleLayout } from '../measure'
import type { BubbleEntity } from '../types'

export const Bubble = ({ entity, body }: { entity: BubbleEntity; body: BubbleLayout }) => {
  const t = BUBBLE.tail
  const top = BUBBLE.padY + (body.name ? BUBBLE.nameH : 0)
  return (
    <g className={`bubble role-${entity.from === 'user' ? 'user' : 'model'}`}>
      <rect className="part-face" x={t} width={body.w - t} height={body.h} rx={12} />
      <path className="part-face bubble-tail" d={`M${t + 1} 12 L0 20 L${t + 1} 26 Z`} />
      {body.name && (
        <text className="part-ink part-name" x={t + BUBBLE.padX} y={BUBBLE.padY + 11} fontSize={FONT_SMALL}>
          {body.name}
        </text>
      )}
      {body.lines.map((line, i) => (
        <text key={i} className="bubble-text" x={t + BUBBLE.padX} y={top + i * LINE + 13} fontSize={FONT}>
          {line}
        </text>
      ))}
    </g>
  )
}
