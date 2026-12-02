// 말풍선. 꼬리는 tail 쪽 변에서 나와 기기를 가리킨다
import { BUBBLE, FONT, FONT_SMALL, LINE, type BubbleLayout } from '../measure'
import type { BubbleEntity } from '../types'

// 꼬리는 열린 경로다: 바깥 두 변만 테두리를 그리고, 채움이 몸의 테두리를 1.5px 덮어 이음매가 보이지 않는다
const tailPath = ({ body }: { body: BubbleLayout }) => {
  const f = body.face
  const t = BUBBLE.tail
  const k = 1.5
  switch (body.tail) {
    case 'left':
      return `M${f.x + k} 12 L0 20 L${f.x + k} 28`
    case 'right':
      return `M${f.x + f.w - k} 12 L${f.x + f.w + t} 20 L${f.x + f.w - k} 28`
    case 'top':
      return `M16 ${f.y + k} L24 0 L32 ${f.y + k}`
    case 'bottom':
      return `M16 ${f.y + f.h - k} L24 ${f.y + f.h + t} L32 ${f.y + f.h - k}`
  }
}

export const Bubble = ({ entity, body }: { entity: BubbleEntity; body: BubbleLayout }) => {
  const f = body.face
  const top = f.y + BUBBLE.padY + (body.name ? BUBBLE.nameH : 0)
  return (
    <g className={`bubble role-${entity.from === 'user' ? 'user' : 'model'}`}>
      <rect className="part-face" x={f.x} y={f.y} width={f.w} height={f.h} rx={12} />
      <path className="part-face bubble-tail" d={tailPath({ body })} />
      {body.name && (
        <text className="part-ink part-name" x={f.x + BUBBLE.padX} y={f.y + BUBBLE.padY + 11} fontSize={FONT_SMALL}>
          {body.name}
        </text>
      )}
      {body.lines.map((line, i) => (
        <text key={i} className="bubble-text" x={f.x + BUBBLE.padX} y={top + i * LINE + 13} fontSize={FONT}>
          {line}
        </text>
      ))}
    </g>
  )
}
