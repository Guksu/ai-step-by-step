// 말풍선: 화면에 뜬 둥근 카드. 누구의 말인지는 이름 줄("고객", "챗봇")로 알 수 있어서 꼬리를 그리지 않는다.
// 토큰 수 막대가 있으면 이름 아래에 둔다(길이 = 토큰 수 ÷ 가장 긴 답).
// 근거 줄(4강)은 본문 아래 흰 라벨에 둔다: 아이콘 + "근거 · 행사 안내" 또는 빨간 세모 + "근거 없음"
import { BUBBLE, CARD_R, DOC, FONT_SMALL, SOURCE, sourceHeight, type BubbleLayout } from '../measure'
import type { BubbleEntity } from '../types'
import { ResultIcon } from './ResultIcon'
import { StageIcon } from './StageIcon'

/** 문서 카드의 모서리 반경. 말풍선(18)보다 작아 종이처럼 보인다 */
const DOC_R = 8

/** 문서 카드(N2)의 종이 면: 오른쪽 위 모서리를 fold만큼 접어 자른 둥근 네모 */
const docFace = ({ w, h, fold }: { w: number; h: number; fold: number }) =>
  `M${DOC_R} 0H${w - fold}L${w} ${fold}V${h - DOC_R}Q${w} ${h} ${w - DOC_R} ${h}H${DOC_R}Q0 ${h} 0 ${h - DOC_R}V${DOC_R}Q0 0 ${DOC_R} 0Z`

/** waiting: live.whole 말풍선의 흐름이 아직 다 닿지 않았다. 불투명도 0으로 두었다가(자리는 그대로) 닿으면 한꺼번에 나타낸다(16강의 정해 둔 글) */
export const Bubble = ({ entity, body, waiting = false }: { entity: BubbleEntity; body: BubbleLayout; waiting?: boolean }) => {
  const role = entity.from === 'user' ? 'user' : 'model'
  const doc = body.doc
  let y = BUBBLE.padY
  const nameY = y + 12
  if (body.name) y += BUBBLE.nameH + (body.nameLines.length - 1) * BUBBLE.nameLineH
  const barY = y
  if (body.bar !== undefined) y += BUBBLE.barH + BUBBLE.barGap
  const inner = body.w - BUBBLE.padX * 2
  // 문서 카드는 누구의 말이 아니므로 역할 색(ramp) 없이 흰 종이 면과 외곽선만 그린다
  const kind = doc ? `card-bubble is-doc${doc.mono ? ' is-mono' : ''}` : `card-bubble ramp-${role}${entity.past ? ' is-past' : ''}`
  const nameX = BUBBLE.padX + (doc ? DOC.icon + DOC.iconGap : 0)
  return (
    <g className={`${kind}${entity.tone === 'bad' ? ' is-bad' : ''}${entity.live?.whole ? ' is-whole' : ''}${waiting ? ' is-waiting' : ''}`}>
      {doc ? (
        <>
          <path className="card-face doc-face" d={docFace({ w: body.w, h: body.h, fold: doc.fold })} />
          <path className="doc-fold" d={`M${body.w - doc.fold} 0V${doc.fold}H${body.w}Z`} />
        </>
      ) : (
        <rect
          className="card-face card-face-role"
          width={body.w}
          height={body.h}
          rx={CARD_R}
          style={entity.past || entity.tone === 'bad' ? undefined : { fill: `url(#iso-t-${role})` }}
        />
      )}
      {doc && body.name && <StageIcon name="file" x={BUBBLE.padX} y={nameY - DOC.icon + 2} size={DOC.icon} />}
      {body.name &&
        body.nameLines.map((line, i) => (
          <text key={i} className="card-name" x={nameX} y={nameY + i * BUBBLE.nameLineH} fontSize={FONT_SMALL}>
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
          {body.spans
            ? body.spans[i].map((s, j) =>
                s.mark ? (
                  <tspan key={j} className={`bubble-mark is-${s.mark}`}>
                    {s.text}
                  </tspan>
                ) : (
                  s.text
                ),
              )
            : line}
        </text>
      ))}
      {body.more && (
        <text className="card-more" x={BUBBLE.padX} y={y + body.lines.length * body.lineH + 14} fontSize={FONT_SMALL}>
          {body.more}
        </text>
      )}
      {body.source && (
        // 답이 끝나지 않았는데 근거가 보이면 글이 그림보다 앞서므로, 다 쓰기 전에는 감춰 둔다(is-waiting, 불투명도)
        <g
          className={`bubble-source${body.source.bad ? ' is-bad' : ''}${body.pending ? ' is-waiting' : ''}`}
          transform={`translate(0 ${body.h - BUBBLE.padY - sourceHeight(body.source.lines.length)})`}
        >
          {/* 챗봇 면(보라) 위에서는 빨간 글자의 대비가 4.5:1에 못 미치므로 흰 라벨 위에 쓴다 */}
          <rect
            className="bubble-source-face"
            x={SOURCE.inset}
            width={body.w - SOURCE.inset * 2}
            height={sourceHeight(body.source.lines.length)}
            rx={SOURCE.h / 2}
          />
          <g transform={`translate(${SOURCE.inset + SOURCE.padIn + SOURCE.icon / 2} ${SOURCE.h / 2})`}>
            <ResultIcon kind={body.source.bad ? 'made-up' : body.source.unknown ? 'unknown' : 'note'} size={SOURCE.icon} />
          </g>
          <text className="bubble-source-text" x={SOURCE.inset + SOURCE.padIn + SOURCE.icon + SOURCE.iconGap} y={SOURCE.h / 2 + 4} fontSize={FONT_SMALL}>
            {body.source.lines.map((l, i) => (
              <tspan key={i} x={SOURCE.inset + SOURCE.padIn + SOURCE.icon + SOURCE.iconGap} dy={i === 0 ? 0 : SOURCE.lineH}>
                {l}
              </tspan>
            ))}
          </text>
        </g>
      )}
    </g>
  )
}
