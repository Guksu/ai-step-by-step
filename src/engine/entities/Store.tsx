// 저장소: 정면 원기둥 + 아래 이름
import { DEVICE, FONT_SMALL, STORE } from '../measure'
import type { Lang, StoreEntity } from '../types'

export const Store = ({ entity, lang }: { entity: StoreEntity; lang: Lang }) => {
  const rx = STORE.w / 2
  const ry = 10
  const { w, h } = STORE
  return (
    <g className={`store role-${entity.role}`}>
      <path
        className="part-face has-shadow"
        d={`M0 ${ry} A${rx} ${ry} 0 0 1 ${w} ${ry} V${h - ry} A${rx} ${ry} 0 0 1 0 ${h - ry} Z`}
      />
      <path className="part-line" d={`M0 ${ry} A${rx} ${ry} 0 0 0 ${w} ${ry}`} />
      <text
        className="part-label"
        x={w / 2}
        y={h + DEVICE.labelGap + 12}
        fontSize={FONT_SMALL}
        textAnchor="middle"
      >
        {entity.label[lang]}
      </text>
    </g>
  )
}
