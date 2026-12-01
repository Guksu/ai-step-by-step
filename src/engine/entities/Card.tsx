// 카드: 둥근 네모 + 아이콘(위) + 이름(아래). 모델·도구·검색기 같은 "일하는 것"
import { CARD, FONT, FONT_SMALL } from '../measure'
import type { CardEntity, Lang } from '../types'
import { StageIcon } from './StageIcon'

export const Card = ({ entity, lang }: { entity: CardEntity; lang: Lang }) => {
  const dead = entity.state === 'dead'
  return (
    <g className={`card role-${dead ? 'dead' : entity.role} has-shadow`}>
      <rect className="part-face" width={CARD.w} height={CARD.h} rx={12} />
      <StageIcon name={entity.icon} x={CARD.w / 2 - 14} y={entity.sub ? 10 : 14} size={28} />
      <text className="part-ink part-name" x={CARD.w / 2} y={entity.sub ? 58 : 64} fontSize={FONT} textAnchor="middle">
        {entity.label[lang]}
      </text>
      {entity.sub && (
        <text className="part-ink" x={CARD.w / 2} y={74} fontSize={FONT_SMALL} textAnchor="middle">
          {entity.sub[lang]}
        </text>
      )}
      {dead && <path className="part-dead" d={`M${CARD.w - 22} 8l14 14M${CARD.w - 8} 8l-14 14`} />}
    </g>
  )
}
