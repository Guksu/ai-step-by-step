// 패널: 무대 위 글 상자(정산표). 값은 오른쪽 정렬 고정폭 숫자
import { FONT, FONT_SMALL, PANEL, type PanelLayout } from '../measure'
import type { Lang, PanelEntity } from '../types'

export const Panel = ({ entity, body, lang }: { entity: PanelEntity; body: PanelLayout; lang: Lang }) => {
  const top = PANEL.pad + PANEL.titleH + PANEL.titleGap
  const noteTop = top + entity.lines.length * PANEL.lineH + PANEL.noteGap
  return (
    <g className="panel">
      <rect className="panel-face has-shadow" width={body.w} height={body.h} rx={12} />
      <text className="panel-title" x={PANEL.pad} y={PANEL.pad + 13} fontSize={FONT}>
        {entity.title[lang]}
      </text>
      {entity.lines.map((line, i) => {
        const y = top + i * PANEL.lineH
        return (
          <g key={i} className={line.strong ? 'panel-line is-strong' : 'panel-line'} transform={`translate(0 ${y})`}>
            {line.strong && <line className="panel-rule" x1={PANEL.pad} x2={body.w - PANEL.pad} y1={1} y2={1} />}
            <text x={PANEL.pad} y={16} fontSize={FONT}>
              {line.label[lang]}
            </text>
            <text className="mono" x={body.w - PANEL.pad} y={16} fontSize={FONT} textAnchor="end">
              {line.value[lang]}
            </text>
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
