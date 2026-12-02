// 말풍선: 화면에 뜬 둥근 카드. 꼬리는 없다 — 이름 줄("고객", "챗봇")이 누구의 말인지 알린다.
// 조각 수 막대가 있으면 이름 아래에 둔다(길이 = 조각 수 ÷ 가장 긴 답)
import { BUBBLE, CARD_R, FONT_SMALL, type BubbleLayout } from '../measure'
import type { BubbleEntity } from '../types'

export const Bubble = ({ entity, body }: { entity: BubbleEntity; body: BubbleLayout }) => {
  const role = entity.from === 'user' ? 'user' : 'model'
  let y = BUBBLE.padY
  const nameY = y + 12
  if (body.name) y += BUBBLE.nameH + (body.nameLines.length - 1) * BUBBLE.nameLineH
  const barY = y
  if (body.bar !== undefined) y += BUBBLE.barH + BUBBLE.barGap
  const inner = body.w - BUBBLE.padX * 2
  return (
    <g className={`card-bubble ramp-${role}${entity.past ? ' is-past' : ''}${entity.tone === 'bad' ? ' is-bad' : ''}`}>
      <rect
        className="card-face card-face-role"
        width={body.w}
        height={body.h}
        rx={CARD_R}
        style={entity.past || entity.tone === 'bad' ? undefined : { fill: `url(#iso-t-${role})` }}
      />
      {body.name &&
        body.nameLines.map((line, i) => (
          <text key={i} className="card-name" x={BUBBLE.padX} y={nameY + i * BUBBLE.nameLineH} fontSize={FONT_SMALL}>
            {line}
          </text>
        ))}
      {body.bar !== undefined && (
        <g transform={`translate(${BUBBLE.padX} ${barY})`} data-pieces-bar={body.bar.toFixed(3)}>
          <rect className="bubble-track" width={inner} height={BUBBLE.barH} rx={BUBBLE.barH / 2} />
          <rect
            className="bubble-bar"
            width={inner}
            height={BUBBLE.barH}
            rx={BUBBLE.barH / 2}
            style={{ transform: `scaleX(${Math.max(BUBBLE.barH / inner, body.bar)})` }}
          />
        </g>
      )}
      {body.lines.map((line, i) => (
        <text key={i} className="card-text" x={BUBBLE.padX} y={y + i * body.lineH + body.font + 1} fontSize={body.font}>
          {line}
        </text>
      ))}
      {body.more && (
        <text className="card-more" x={BUBBLE.padX} y={y + body.lines.length * body.lineH + 14} fontSize={FONT_SMALL}>
          {body.more}
        </text>
      )}
    </g>
  )
}
