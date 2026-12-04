// 구간 표시: 띠 구간 위에 뜬 작은 알약(예: "사이즈 270")과 그 구간 지붕을 가리키는 짧은 세로 선.
// 구간이 밀려나면 알약도 함께 옮겨진다 — 밀려난 구간과 같은 움직임(move-lift·move-slide, --dx·--dy에서 출발)을 쓴다.
// 더미의 양 알약("밀려남 2,040")도 같은 꼴이다(가리키는 선 없이)
import type React from 'react'
import type { Box } from '../iso'
import type { MarkLayout } from '../layout'
import { FONT_SMALL } from '../measure'
import type { ChunkMotion } from './Thing'

const motionProps = (m: ChunkMotion | null | undefined) =>
  m
    ? { className: `move-${m.kind}`, style: { '--dx': `${m.dx.toFixed(1)}px`, '--dy': `${m.dy.toFixed(1)}px` } as React.CSSProperties }
    : {}

export const Mark = ({ mark, motion }: { mark: MarkLayout; motion?: ChunkMotion }) => {
  const { box, tip } = mark
  return (
    <g className={`mark ramp-${mark.role}${mark.dropped ? ' is-dropped' : ''}${mark.accent ? ' is-accent' : ''}`}>
      <g {...motionProps(motion)}>
        <path className="mark-pointer" d={`M${tip.x.toFixed(1)} ${(box.y + box.h).toFixed(1)}V${(tip.y - 2).toFixed(1)}`} />
        <circle className="mark-dot" cx={tip.x} cy={tip.y - 2} r={2.6} />
        <g transform={`translate(${box.x.toFixed(1)} ${box.y.toFixed(1)})`}>
          <rect width={box.w} height={box.h} rx={box.h / 2} />
          <text x={box.w / 2} y={box.h / 2 + 4} fontSize={FONT_SMALL} textAnchor="middle">
            {mark.text}
          </text>
        </g>
      </g>
    </g>
  )
}

/** 밀려난 더미가 상한에 걸려 짧게 그려졌을 때 그 양을 글로 */
export const DropTag = ({ box, text, motion }: { box: Box; text: string; motion?: ChunkMotion }) => (
  <g className="mark drop-tag">
    <g {...motionProps(motion)}>
      <g transform={`translate(${box.x.toFixed(1)} ${box.y.toFixed(1)})`}>
        <rect width={box.w} height={box.h} rx={box.h / 2} />
        <text x={box.w / 2} y={box.h / 2 + 4} fontSize={FONT_SMALL} textAnchor="middle">
          {text}
        </text>
      </g>
    </g>
  </g>
)
