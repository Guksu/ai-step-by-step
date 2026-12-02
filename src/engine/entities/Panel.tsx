// 정산표: 경우마다 이름과 합계, "읽기 x초 · 쓰기 y초" 글자 줄, 두 부분으로 나뉜 막대를 위아래로 쌓는다.
// 막대의 길이는 가장 큰 경우에 맞춘다. 앞 부분(읽기)은 짙게 채우고 뒷 부분(쓰기)은 옅은 면 + 짙은 테두리 — 색만이 아니라 채움으로도 갈린다.
// 좁은 무대에서는 막대를 이름과 합계 사이에 두어 한 경우가 두 줄이 된다(글자 줄이 두 부분의 이름을 말한다)
import { CARD_R, FONT, FONT_SMALL, panelDims, type PanelLayout } from '../measure'
import type { Lang, PanelEntity } from '../types'

export const Panel = ({ entity, body, lang }: { entity: PanelEntity; body: PanelLayout; lang: Lang }) => {
  const PANEL = panelDims(body.compact)
  const legendTop = PANEL.pad + PANEL.titleH + PANEL.titleGap
  const top = legendTop + (entity.splitParts && !body.compact ? PANEL.legendH : 0)
  const inline = body.compact
  const barX = inline ? PANEL.pad + body.labelW + 10 : PANEL.pad
  const barW = inline ? body.w - PANEL.pad * 2 - body.labelW - body.valueW - 20 : body.w - PANEL.pad * 2
  const max = Math.max(...entity.lines.map((l) => (l.split ? l.split[0] + l.split[1] : 0)), 1e-9)
  const noteTop = top + entity.lines.length * body.caseH + (entity.lines.length - 1) * PANEL.caseGap + PANEL.noteGap
  return (
    <g className="card-panel">
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      <text className="card-heading" x={PANEL.pad} y={PANEL.pad + 13} fontSize={FONT}>
        {entity.title[lang]}
      </text>
      {entity.splitParts && !inline && (
        <g transform={`translate(${PANEL.pad} ${legendTop})`}>
          {entity.splitParts.map((part, i) => (
            <g key={i} transform={`translate(${i * 84} 0)`}>
              <rect className={`split-part ramp-${part.role}${i === 0 ? ' is-solid' : ''}`} y={2} width={12} height={10} rx={3} />
              <text className="card-sub" x={18} y={11} fontSize={FONT_SMALL}>
                {part.label[lang]}
              </text>
            </g>
          ))}
        </g>
      )}
      {entity.lines.map((line, i) => {
        const y = top + i * (body.caseH + PANEL.caseGap)
        const a = line.split ? (line.split[0] / max) * barW : 0
        const b = line.split ? (line.split[1] / max) * barW : 0
        const barY = inline ? 5 : PANEL.labelH + (line.detail ? PANEL.detailH : 0) + PANEL.barGap
        return (
          <g key={i} className={line.strong ? 'panel-case is-strong' : 'panel-case'} transform={`translate(0 ${y})`}>
            <text className="card-text panel-label" x={PANEL.pad} y={14} fontSize={FONT}>
              {line.label[lang]}
            </text>
            <text className="card-text panel-value mono" x={body.w - PANEL.pad} y={14} fontSize={FONT} textAnchor="end">
              {line.value[lang]}
            </text>
            {line.detail && (
              <text className="card-sub" x={PANEL.pad} y={PANEL.labelH + PANEL.detailH - 4} fontSize={FONT_SMALL}>
                {line.detail[lang]}
              </text>
            )}
            {line.split && entity.splitParts && (
              <g transform={`translate(${barX} ${barY})`}>
                <rect className="split-track" width={barW} height={PANEL.barH} rx={PANEL.barH / 2} />
                <rect className={`split-part is-solid ramp-${entity.splitParts[0].role}`} width={Math.max(3, a)} height={PANEL.barH} rx={3} />
                <rect className={`split-part ramp-${entity.splitParts[1].role}`} x={a + 1} width={Math.max(3, b - 1)} height={PANEL.barH} rx={3} />
              </g>
            )}
          </g>
        )
      })}
      {body.noteLines.map((line, i) => (
        <text key={i} className="card-sub" x={PANEL.pad} y={noteTop + i * 16 + 12} fontSize={FONT_SMALL}>
          {line}
        </text>
      ))}
    </g>
  )
}
