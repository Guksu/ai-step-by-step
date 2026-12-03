// 시험 질문 판(4강 9단계): 운영자가 정해 둔 질문 10개를 그 설정으로 물은 결과.
// 칸마다 세 아이콘을 겹쳐 두고 지금 결과만 보인다(is-on) — 고르기를 바꾸면 같은 요소의 불투명도가 바뀐다(CSS 전이).
// 지어낸 칸은 빨간 테두리도 불투명도로 켠다. 아래 세 수는 칸에서 센다(measure.ts의 boardCounts)
import { BOARD, BOARD_RESULTS, boardCounts, CARD_R, FONT, FONT_SMALL, type BoardLayout } from '../measure'
import type { BoardEntity, Lang } from '../types'
import { ResultIcon } from './ResultIcon'

export const Board = ({ entity, body, lang }: { entity: BoardEntity; body: BoardLayout; lang: Lang }) => {
  const counts = boardCounts(entity)
  const padX = body.compact ? 5 : BOARD.cellPadX
  const iconCx = body.cellW - padX - BOARD.icon / 2
  return (
    <g className={`card-board${body.compact ? ' is-compact' : ''}`}>
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      <text className="card-heading" x={body.pad} y={body.pad + 13} fontSize={FONT}>
        {entity.title[lang]}
      </text>
      {entity.cells.map((cell, i) => {
        const at = body.cells[i]
        return (
          <g key={i} className="board-cell" data-cell={i + 1} data-result={cell.result} transform={`translate(${at.x} ${at.y})`}>
            <rect className="board-cell-face" width={body.cellW} height={body.cellH} rx={8} />
            <rect className={`board-cell-alert${cell.result === 'made-up' ? ' is-on' : ''}`} x={0.75} y={0.75} width={body.cellW - 1.5} height={body.cellH - 1.5} rx={7.5} />
            <text className="board-num mono" x={padX + body.numW} y={body.cellH / 2 + 4} fontSize={FONT_SMALL} textAnchor="end">
              {i + 1}
            </text>
            {!body.compact && (
              <text className="board-label" x={padX + body.numW + BOARD.numGap} y={body.cellH / 2 + 4.5} fontSize={FONT}>
                {cell.label[lang]}
              </text>
            )}
            <g transform={`translate(${iconCx} ${body.cellH / 2})`}>
              {BOARD_RESULTS.map((r) => (
                <ResultIcon key={r} kind={r} on={r === cell.result} className="board-icon" />
              ))}
            </g>
          </g>
        )
      })}
      {BOARD_RESULTS.map((r, i) => {
        const y = body.countsY + i * BOARD.countH
        return (
          <g key={r} className={`board-count${r === 'made-up' && counts[r] > 0 ? ' is-bad' : ''}`} data-count={r} transform={`translate(${body.pad} ${y})`}>
            <g transform={`translate(${BOARD.icon / 2} ${BOARD.countH / 2 - 2})`}>
              <ResultIcon kind={r} className="board-icon board-count-icon" />
            </g>
            <text className="board-count-name" x={BOARD.icon + 6} y={BOARD.countH / 2 + 2} fontSize={FONT_SMALL}>
              {entity.names[r][lang]}
            </text>
            <text className="board-count-value mono" x={body.w - body.pad * 2} y={BOARD.countH / 2 + 2.5} fontSize={FONT} textAnchor="end">
              {counts[r]}
            </text>
          </g>
        )
      })}
    </g>
  )
}
