// 기기: 정면에서 본 휴대폰 + 아래 이름. 사람 한 명을 뜻한다
import { DEVICE, FONT_SMALL } from '../measure'
import type { DeviceEntity, Lang } from '../types'

export const Device = ({ entity, lang, width }: { entity: DeviceEntity; lang: Lang; width: number }) => {
  const x = (width - DEVICE.w) / 2
  return (
    <g className="device role-user">
      <g transform={`translate(${x} 0)`} className="has-shadow">
        <rect className="device-body" width={DEVICE.w} height={DEVICE.h} rx={12} />
        <rect className="part-face" x={5} y={12} width={DEVICE.w - 10} height={DEVICE.h - 26} rx={5} />
        <path className="device-detail" d={`M${DEVICE.w / 2 - 7} 6.5h14M${DEVICE.w / 2 - 9} ${DEVICE.h - 7}h18`} />
      </g>
      <text
        className="part-label"
        x={width / 2}
        y={DEVICE.h + DEVICE.labelGap + 12}
        fontSize={FONT_SMALL}
        textAnchor="middle"
      >
        {entity.label[lang]}
      </text>
    </g>
  )
}
