// 패널: 무대 위 글 상자(정산표). 값은 오른쪽 정렬 고정폭 숫자.
// split이 있는 줄은 아래에 두 부분(예: 읽기·쓰기)으로 나뉜 막대를 그린다 — 막대 길이는 가장 큰 줄에 맞춘다.
// 두 역할의 옅은 면은 서로 거의 같아 보이므로 앞 부분은 잉크로 채워 색이 아니라 채움으로도 갈린다
import { FONT, FONT_SMALL, PANEL, type PanelLayout } from '../measure'
import type { Lang, PanelEntity } from '../types'

export const Panel = ({ entity, body, lang }: { entity: PanelEntity; body: PanelLayout; lang: Lang }) => {
  const legendTop = PANEL.pad + PANEL.titleH + PANEL.titleGap
  const top = legendTop + (entity.splitParts ? PANEL.legendH : 0)
  const noteTop = top + entity.lines.length * body.lineH + PANEL.noteGap
  const barW = body.w - PANEL.pad * 2
  const max = Math.max(...entity.lines.map((l) => (l.split ? l.split[0] + l.split[1] : 0)), 1e-9)
  return (
    <g className="panel">
      <rect className="panel-face has-shadow" width={body.w} height={body.h} rx={12} />
      <text className="panel-title" x={PANEL.pad} y={PANEL.pad + 13} fontSize={FONT}>
        {entity.title[lang]}
      </text>
      {entity.splitParts && (
        <g transform={`translate(${PANEL.pad} ${legendTop})`}>
          {entity.splitParts.map((part, i) => (
            <g key={i} className={`role-${part.role}`} transform={`translate(${i * (barW / 2)} 0)`}>
              <rect className={`split-swatch${i === 0 ? ' is-solid' : ''}`} y={3} width={10} height={10} rx={2} />
              <text className="part-label" x={15} y={12} fontSize={FONT_SMALL}>
                {part.label[lang]}
              </text>
            </g>
          ))}
        </g>
      )}
      {entity.lines.map((line, i) => {
        const y = top + i * body.lineH
        const a = line.split ? (line.split[0] / max) * barW : 0
        const b = line.split ? (line.split[1] / max) * barW : 0
        return (
          <g key={i} className={line.strong ? 'panel-line is-strong' : 'panel-line'} transform={`translate(0 ${y})`}>
            <text x={PANEL.pad} y={13} fontSize={FONT}>
              {line.label[lang]}
            </text>
            <text className="mono" x={body.w - PANEL.pad} y={13} fontSize={FONT} textAnchor="end">
              {line.value[lang]}
            </text>
            {line.split && entity.splitParts && (
              <g transform={`translate(${PANEL.pad} ${PANEL.lineH})`}>
                <rect className="split-track" width={barW} height={PANEL.splitH} rx={2} />
                <rect className={`split-part is-solid role-${entity.splitParts[0].role}`} width={Math.max(2, a)} height={PANEL.splitH} rx={2} />
                <rect
                  className={`split-part role-${entity.splitParts[1].role}`}
                  x={a}
                  width={Math.max(2, b)}
                  height={PANEL.splitH}
                  rx={2}
                />
              </g>
            )}
          </g>
        )
      })}
      {body.noteLines.map((line, i) => (
        <text key={i} className="part-label" x={PANEL.pad} y={noteTop + i * 16 + 12} fontSize={FONT_SMALL}>
          {line}
        </text>
      ))}
    </g>
  )
}
