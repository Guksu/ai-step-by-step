// 곡선 카드(8강 6·7단계): 오차가 읽은 글에 따라 내려가는 꺾은선 + 지금 자리의 점과 값.
// 선 긋기 움직임은 쓰지 않는다(엔진 규칙에 따라 transform·opacity만 쓴다). 선은 카드와 함께 나타나고,
// 직접 해 보기로 자리가 바뀌면 지금 자리의 점과 값 글자만 transform으로 옮겨 간다
import { CARD_R, CURVE, FONT, FONT_SMALL, type CurveLayout } from '../measure'

export const Curve = ({ body }: { body: CurveLayout }) => {
  const { plot } = body
  const line = body.pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
  return (
    <g className="card-curve">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      <text className="card-title curve-title" x={body.pad} y={body.pad + 13} fontSize={FONT}>
        {body.title}
      </text>
      {body.yName && (
        <text className="curve-axis-name" x={body.yName.x} y={body.yName.y} fontSize={FONT_SMALL}>
          {body.yName.text}
        </text>
      )}
      {/* 두 축: 왼쪽 세로선과 아래 가로선 */}
      <path className="curve-axis" d={`M${plot.x} ${plot.y}V${plot.y + plot.h}H${plot.x + plot.w}`} />
      {body.ticks.map((t, i) => (
        <g key={i}>
          <path className="curve-tick" d={`M${t.x.toFixed(1)} ${plot.y + plot.h}v4`} />
          <text className="curve-tick-text mono" x={t.x} y={t.y} fontSize={FONT_SMALL} textAnchor="middle">
            {t.text}
          </text>
        </g>
      ))}
      <text className="curve-axis-name" x={body.xName.x} y={body.xName.y} fontSize={FONT_SMALL} textAnchor="end">
        {body.xName.text}
      </text>
      <path className="curve-line" d={line} />
      {body.pts.map((p, i) => (
        <circle key={i} className="curve-point" cx={p.x} cy={p.y} r={2.5} />
      ))}
      {/* 지금 자리: 점과 값 글자는 자리(transform)만 바뀐다 */}
      <g className="curve-now" style={{ transform: `translate(${body.now.x.toFixed(1)}px, ${body.now.y.toFixed(1)}px)` }} data-curve-now={`${Math.round(body.now.x)},${Math.round(body.now.y)}`}>
        <circle className="curve-now-dot" r={CURVE.dot} />
      </g>
      <g className="curve-value" style={{ transform: `translate(${body.value.x.toFixed(1)}px, ${body.value.y.toFixed(1)}px)` }}>
        <text className="curve-value-text mono" fontSize={FONT} textAnchor={body.value.anchor}>
          {body.value.text}
        </text>
      </g>
    </g>
  )
}
