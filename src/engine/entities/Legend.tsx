// 띠의 범례 카드: 제목(합계)과, 구간마다 색 표시·이름·수를 둔다. 눕힌 글자를 쓰지 않으려고 띠 막대 위에는 글자를 두지 않는다.
// 색 표시는 띠의 모양을 따른다: 답 자리는 빗금, 남은 자리는 점선 윤곽, 넘침은 빨간 윤곽, 밀려남은 옅게 그린다
import { CARD_R, FONT, FONT_SMALL, LEGEND, type LegendLayout } from '../measure'
import { TAG_ROLES } from '../strip'

export const Legend = ({ body, ghost }: { body: LegendLayout; ghost: boolean }) => (
  <g className={ghost ? 'card-legend is-ghost' : 'card-legend'}>
    {!ghost && <rect className="card-face" width={body.w} height={body.h} rx={CARD_R} />}
    {body.title && (
      <text className={ghost ? 'ghost-label' : 'card-heading'} x={LEGEND.pad} y={LEGEND.pad + 13} fontSize={FONT}>
        {body.title}
      </text>
    )}
    {body.items.map((it, i) => (
      <g key={i} transform={`translate(${it.x} ${it.y})`}>
        {it.swatch === 'tag' ? (
          // 이름표(9강): 부분마다 그 역할의 가장 짙은 색을 쓰므로 세 역할(설정, 고객, 챗봇)의 짙은 색을 나란히 그린다.
          // 15강: 그 밖의 역할(도구 결과 부분)의 이름표가 띠에 있으면 roles가 그 역할까지 덧붙여 온다
          <g className="legend-swatch-tag">
            {(it.roles ?? TAG_ROLES).map((role, j, all) => (
              <rect key={role} className={`legend-swatch swatch-tag ramp-${role}`} x={j * (LEGEND.swatch / all.length)} y={3} width={LEGEND.swatch / all.length} height={LEGEND.swatch} />
            ))}
          </g>
        ) : it.swatch === 'header' ? (
          // 머리글(13강): 칸 아래쪽 절반에 흰 면과 외곽선으로 납작한 판을 그린다. 네모 칸(지시, 자료)과 모양으로 구별된다
          <rect className={`legend-swatch ramp-${it.role} swatch-header`} data-legend={it.id} y={3 + LEGEND.swatch / 2} width={LEGEND.swatch} height={LEGEND.swatch / 2} rx={2} />
        ) : (
          <rect className={`legend-swatch ramp-${it.role} swatch-${it.swatch}`} data-legend={it.id} y={3} width={LEGEND.swatch} height={LEGEND.swatch} rx={3} />
        )}
        <text className="card-text legend-label" x={LEGEND.swatch + LEGEND.swatchGap} y={13} fontSize={FONT_SMALL}>
          {it.label}
          {/* 고정폭이면 띄어쓰기가 벌어지므로 단어 값(10강 "받지 못함")은 본문 글꼴로 쓴다 */}
          <tspan className={it.word ? 'card-sub' : 'card-sub mono'} dx={LEGEND.valueGap}>
            {it.value}
          </tspan>
        </text>
      </g>
    ))}
  </g>
)
