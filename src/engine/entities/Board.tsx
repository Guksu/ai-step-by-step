// 테스트 질문 판(4강 9단계): 운영자가 정해 둔 질문 10개를 그 설정으로 물은 결과.
// 칸마다 결과 아이콘(판이 쓰는 셋)을 겹쳐 두고 지금 결과만 보인다(is-on). 고르기를 바꾸면 같은 요소의 불투명도가 바뀐다(CSS 전환).
// 지어낸 칸은 빨간 테두리도 불투명도로 켠다. 아래 세 수는 칸에서 센다(measure.ts의 boardCounts).
// 14강: 확인 전 칸(pending)은 아이콘이 켜지지 않은 빈 칸, 걸린 칸(flag)은 오른쪽 위 모서리의 빨간 점, 놓친 칸(missed)은 끊긴 빨간 테두리로 그린다.
// 셋 다 없는 판(4·11·12·13강)은 요소가 그대로다.
// N9(slim 판): 줄 이름(왼쪽 열), 칸 묶음(칸 위의 선과 이름), 앞 결과(결과가 달라진 칸만 굵은 테두리 + 왼쪽 아래 모서리의 작은 앞 결과 아이콘). 셋이 없으면 요소가 그대로다

/** 앞 결과 아이콘(N9): 칸 왼쪽 아래 모서리에 걸친 작은 원판 위에 그린다. 칸의 지금 아이콘(가운데 아래)과 겹치지 않는 크기다 */
const WAS = { r: 5.5, icon: 8, dx: 2.5, dy: -2.5 }
import { BOARD, BOARD_FLAG, BOARD_GROUP, boardCounts, boardResults, CARD_R, FONT, FONT_SMALL, SLIM_BOARD, wasTone, type BoardLayout } from '../measure'
import type { BoardEntity, Lang } from '../types'
import { ResultIcon } from './ResultIcon'

export const Board = ({ entity, body, lang }: { entity: BoardEntity; body: BoardLayout; lang: Lang }) => {
  const counts = boardCounts(entity)
  // 판이 쓰는 결과(4강: 근거, 모름, 지어냄 / 11강: 맞음, 형식이 다름, 내용이 틀림)
  const results = boardResults(entity)
  const padX = body.compact ? 5 : BOARD.cellPadX
  const iconCx = body.cellW - padX - BOARD.icon / 2
  return (
    <g className={`card-board${body.compact ? ' is-compact' : ''}`}>
      <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />
      <text className="card-heading" x={body.pad} y={body.pad + 13} fontSize={FONT}>
        {entity.title[lang]}
      </text>
      {body.rowLabels?.map((r, i) => (
        <text key={i} className="board-row-label" x={r.x} y={r.y + 4} fontSize={FONT_SMALL}>
          {entity.rowLabels?.[i]?.[lang]}
        </text>
      ))}
      {body.groups?.map((g, i) => {
        const T = BOARD_GROUP.tick
        return (
          <g key={i} className="board-group">
            <path className="board-group-line" d={`M${g.x0 + 1} ${g.y + T}V${g.y}H${g.x1 - 1}V${g.y + T}`} />
            {g.label && (
              <text className="board-group-label" x={g.x0 + 1} y={g.y - BOARD_GROUP.labelGap} fontSize={FONT_SMALL}>
                {entity.groups?.[g.of]?.label[lang]}
              </text>
            )}
          </g>
        )
      })}
      {entity.cells.map((cell, i) => {
        const at = body.cells[i]
        const tone = body.slim ? wasTone({ entity, cell }) : null
        if (body.slim)
          // slim(11강): 번호는 위, 아이콘은 아래
          return (
            <g
              key={i}
              className="board-cell"
              data-cell={i + 1}
              data-result={cell.result}
              {...(cell.flag ? { 'data-flag': 'true' } : {})}
              {...(tone ? { 'data-was': cell.was } : {})}
              transform={`translate(${at.x} ${at.y})`}
            >
              <rect className="board-cell-face" width={body.cellW} height={body.cellH} rx={7} />
              <rect className={`board-cell-alert${cell.result === 'made-up' ? ' is-on' : ''}${cell.missed ? ' is-missed' : ''}`} x={0.75} y={0.75} width={body.cellW - 1.5} height={body.cellH - 1.5} rx={6.5} />
              <text className="board-num mono" x={body.cellW / 2} y={SLIM_BOARD.numY} fontSize={FONT_SMALL} textAnchor="middle">
                {cell.no ?? i + 1}
              </text>
              <g transform={`translate(${body.cellW / 2} ${SLIM_BOARD.iconY})`}>
                {results.map((r) => (
                  <ResultIcon key={r} kind={r} on={r === cell.result} className="board-icon" />
                ))}
              </g>
              {tone && <rect className={`board-cell-was is-${tone}`} x={1} y={1} width={body.cellW - 2} height={body.cellH - 2} rx={6} />}
              {tone && (
                <g className="board-was" transform={`translate(${WAS.dx} ${body.cellH + WAS.dy})`}>
                  <circle className="board-was-bg" r={WAS.r} />
                  <ResultIcon kind={cell.was as Exclude<typeof cell.was, 'pending' | undefined>} size={WAS.icon} on className="board-icon" />
                </g>
              )}
              {cell.flag && <circle className="board-flag" cx={body.cellW + BOARD_FLAG.dx} cy={BOARD_FLAG.dy} r={BOARD_FLAG.r} />}
            </g>
          )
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
              {results.map((r) => (
                <ResultIcon key={r} kind={r} on={r === cell.result} className="board-icon" />
              ))}
            </g>
          </g>
        )
      })}
      {body.slim &&
        entity.counts !== false &&
        results.map((r, i) => {
          // 이름 없이 아이콘과 수만 둔다. 이름은 마우스를 올렸을 때 보이는 title에 둔다(넓은 형태와 달라진 점 목록에도 이름이 있다)
          const x = body.slim!.countsX + i * (body.slim!.countW + SLIM_BOARD.countGap)
          return (
            <g key={r} className={`board-count${r === 'made-up' && (counts[r] ?? 0) > 0 ? ' is-bad' : ''}`} data-count={r} transform={`translate(${x} ${body.countsY})`}>
              <title>{`${entity.names[r]?.[lang] ?? ''} ${counts[r] ?? 0}`}</title>
              <g transform={`translate(${BOARD.icon / 2} ${BOARD.countH / 2 - 2})`}>
                <ResultIcon kind={r} className="board-icon board-count-icon" />
              </g>
              <text className="board-count-value mono" x={BOARD.icon + SLIM_BOARD.countIconGap} y={BOARD.countH / 2 + 2.5} fontSize={FONT}>
                {counts[r] ?? 0}
              </text>
            </g>
          )
        })}
      {!body.slim && results.map((r, i) => {
        const y = body.countsY + i * BOARD.countH
        return (
          <g key={r} className={`board-count${r === 'made-up' && (counts[r] ?? 0) > 0 ? ' is-bad' : ''}`} data-count={r} transform={`translate(${body.pad} ${y})`}>
            <g transform={`translate(${BOARD.icon / 2} ${BOARD.countH / 2 - 2})`}>
              <ResultIcon kind={r} className="board-icon board-count-icon" />
            </g>
            <text className="board-count-name" x={BOARD.icon + 6} y={BOARD.countH / 2 + 2} fontSize={FONT_SMALL}>
              {entity.names[r]?.[lang]}
            </text>
            <text className="board-count-value mono" x={body.w - body.pad * 2} y={BOARD.countH / 2 + 2.5} fontSize={FONT} textAnchor="end">
              {counts[r] ?? 0}
            </text>
          </g>
        )
      })}
    </g>
  )
}
