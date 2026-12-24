// 토큰 줄: 글이 토큰으로 나뉜 모습. 사람 쪽(user) 옅은 카드 안에 흰 타일을 줄바꿈하며 놓는다
import { CARD_R, FONT, FONT_SMALL, TILE, TILE_NUM, type TokensLayout } from '../measure'
import type { TokensEntity } from '../types'

export const Tokens = ({ entity, body }: { entity: TokensEntity; body: TokensLayout }) => {
  const role = entity.role ?? 'user'
  return (
    <g className={`card-tokens ramp-${role}`}>
      <rect className="card-face card-face-role" width={body.w} height={body.h} rx={CARD_R} style={{ fill: `url(#iso-t-${role})` }} />
      {body.caption && (
        <text className="card-name" x={TILE.pad} y={TILE.pad + 12} fontSize={FONT_SMALL}>
          {body.caption}
        </text>
      )}
      {body.tiles.map((tile, i) => {
        const hidden = entity.shown !== undefined && i >= entity.shown
        const strong = entity.highlight === i
        // 8강: 가린 자리(빈칸)와 드러난 정답. 쓰지 않는 레슨은 클래스가 붙지 않아 그대로다
        const isLast = i === body.tiles.length - 1
        const blank = isLast && entity.last === 'blank'
        const answer = isLast && entity.last === 'answer'
        return (
          // 한 요소에 두면 CSS가 자리를 덮으므로, 자리(transform 속성)와 들어오는 움직임(CSS transform)을 다른 g에 둔다
          <g
            key={i}
            className={`tile${hidden ? ' is-ghost' : ''}${strong ? ' is-strong' : ''}${blank ? ' is-blank' : ''}${answer ? ' is-answer' : ''}`}
            transform={`translate(${tile.x} ${tile.y})`}
            data-tile={blank ? 'blank' : answer ? 'answer' : undefined}
          >
            <g className="tile-motion" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
              <rect className="tile-face" width={tile.w} height={TILE.h} rx={8} />
              <text className="card-text" x={tile.w / 2} y={19} fontSize={FONT} textAnchor="middle">
                {tile.text.trim()}
              </text>
              {/* 토큰 번호(5강): 타일 아래 작은 고정폭 글자. 번호가 없으면 1강과 같다 */}
              {tile.num !== undefined && (
                <text className="tile-num" x={tile.w / 2} y={TILE.h + TILE_NUM.gap + 11} fontSize={FONT_SMALL} textAnchor="middle">
                  {tile.num}
                </text>
              )}
            </g>
          </g>
        )
      })}
      {body.note &&
        body.note.lines.map((line, i) => (
          <text key={i} className="card-sub tile-note" x={TILE.pad} y={body.note!.y + 12 + i * TILE_NUM.noteLineH} fontSize={FONT_SMALL}>
            {line}
          </text>
        ))}
    </g>
  )
}
