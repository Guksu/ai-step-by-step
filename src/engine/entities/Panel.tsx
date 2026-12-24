// 요약표: 경우마다 이름과 합계, "읽기 x초 · 쓰기 y초" 글자 줄, 두 부분으로 나뉜 막대를 위아래로 쌓는다.
// 막대의 길이는 가장 큰 경우에 맞춘다. 색뿐 아니라 채움으로도 구별되도록 앞부분(읽기)은 짙게 채우고 뒷부분(쓰기)은 옅은 면에 짙은 테두리를 두른다.
// 좁은 무대에서는 막대를 이름과 합계 사이에 두어 한 경우가 두 줄이 된다(두 부분의 이름은 글자 줄에 있다)
import { CARD_R, FONT, FONT_SMALL, PANEL_DOT, PANEL_LEAD, panelDims, SPARK, type PanelLayout } from '../measure'
import type { Lang, PanelEntity } from '../types'
import { ResultIcon } from './ResultIcon'

export const Panel = ({ entity, body, lang }: { entity: PanelEntity; body: PanelLayout; lang: Lang }) => {
  const PANEL = panelDims(body.compact)
  const legendTop = PANEL.pad + PANEL.titleH + PANEL.titleGap
  const top = legendTop + (entity.splitParts && !body.compact ? PANEL.legendH : 0)
  const inline = body.compact
  const barX = inline ? PANEL.pad + body.labelW + 10 : PANEL.pad
  const barW = inline ? body.w - PANEL.pad * 2 - body.labelW - body.valueW - 20 : body.w - PANEL.pad * 2
  const max = Math.max(...entity.lines.map((l) => (l.split ? l.split[0] + l.split[1] : 0)), 1e-9)
  const linesEnd = top + body.linesH
  // 작은 막대 그림(3강 9단계)은 줄 아래, 설명 줄(note) 위에 둔다
  const sparkTop = linesEnd + SPARK.top
  const noteTop = linesEnd + PANEL.noteGap + (entity.spark ? SPARK.top + SPARK.h : 0)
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
        const { y: rowY, stacked } = body.rows[i]
        const y = top + rowY
        const a = line.split ? (line.split[0] / max) * barW : 0
        const b = line.split ? (line.split[1] / max) * barW : 0
        const barY = inline ? 5 : PANEL.labelH + (line.detail ? PANEL.detailH : 0) + PANEL.barGap
        return (
          <g key={i} className={line.strong ? 'panel-case is-strong' : 'panel-case'} transform={`translate(0 ${y})`}>
            {line.role && <circle className={`panel-dot ramp-${line.role}`} cx={PANEL.pad + PANEL_DOT.r} cy={9} r={PANEL_DOT.r} />}
            {/* N8: '='인 계산 줄 위의 가는 선(합계 줄을 구분한다) */}
            {line.op === '=' && <path className="panel-sum-rule" d={`M${PANEL.pad} ${-PANEL.caseGap / 2}H${body.w - PANEL.pad}`} />}
            {/* N8: 결과 아이콘. 바뀌면 key가 달라져 다시 그리고 불투명도로 들어온다 */}
            {line.status && (
              <g key={line.status} className="panel-status" transform={`translate(${PANEL.pad + (line.role ? PANEL_DOT.w : 0) + PANEL_LEAD.icon / 2} 9)`}>
                <ResultIcon kind={line.status} size={PANEL_LEAD.icon} on />
              </g>
            )}
            {line.op && (
              <text className="card-text panel-op mono" x={PANEL.pad + (line.role ? PANEL_DOT.w : 0) + (line.status ? PANEL_LEAD.status : 0)} y={14} fontSize={FONT}>
                {line.op}
              </text>
            )}
            <text
              className={`card-text panel-label${line.mono ? ' mono' : ''}`}
              x={PANEL.pad + (line.role ? PANEL_DOT.w : 0) + (line.status ? PANEL_LEAD.status : 0) + (line.op ? PANEL_LEAD.op : 0)}
              y={14}
              fontSize={FONT}
            >
              {line.label[lang]}
            </text>
            {/* N8 form: 값 뒤의 옅은 입력칸 */}
            {entity.form && (
              <rect
                className="panel-field"
                x={stacked ? PANEL.pad : body.w - PANEL.pad - body.valueOf[i]}
                y={stacked ? PANEL.labelH : 0}
                width={body.valueOf[i]}
                height={PANEL_LEAD.formH}
                rx={4}
              />
            )}
            {/* 이름과 짝이라는 것이 보이도록, 내린 값은 이름 아래 줄 왼쪽에서 시작한다 */}
            <text
              className={`card-text panel-value${line.word ? '' : ' mono'}${stacked ? ' is-below' : ''}`}
              x={stacked ? PANEL.pad + (entity.form ? PANEL_LEAD.formPad : 0) : body.w - PANEL.pad - (entity.form ? PANEL_LEAD.formPad : 0)}
              y={stacked ? 14 + PANEL.labelH : 14}
              fontSize={FONT}
              textAnchor={stacked ? 'start' : 'end'}
            >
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
      {entity.spark && (
        <g className="panel-spark" transform={`translate(${PANEL.pad} ${sparkTop})`}>
          <path className="spark-base" d={`M0 ${SPARK.h}H${entity.spark.length * (SPARK.w + SPARK.gap) - SPARK.gap}`} />
          {entity.spark.map((v, i) => {
            const h = v <= 0 ? 0 : Math.max(2, v * SPARK.h)
            return <rect key={i} className={i === 0 ? 'spark-bar is-top' : 'spark-bar'} x={i * (SPARK.w + SPARK.gap)} y={SPARK.h - h} width={SPARK.w} height={h} rx={2} data-value={v.toFixed(3)} />
          })}
        </g>
      )}
      {body.noteLines.map((line, i) => (
        <text key={i} className="card-sub" x={PANEL.pad} y={noteTop + i * 16 + 12} fontSize={FONT_SMALL}>
          {line}
        </text>
      ))}
    </g>
  )
}
