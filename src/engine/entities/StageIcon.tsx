// 무대 부품 안의 선 아이콘. 24 격자, 선 1.75 — 바깥 아이콘 묶음을 가져오지 않고 직접 그린다.
import type { IconName } from '../types'

const PATHS: Record<IconName, string[]> = {
  // 모델: 칩 모양(네모 + 다리)
  model: [
    'M7 7h10v10H7z',
    'M10 10h4v4h-4z',
    'M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
  ],
  phone: ['M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3z', 'M11 18h2'],
  store: ['M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z', 'M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6', 'M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3'],
  tool: ['M14.5 5.5a4 4 0 0 0-5 5L4 16l4 4 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-3-1-1-3z'],
  search: ['M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14z', 'M16 16l4.5 4.5'],
  file: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6M9 16h6'],
  user: ['M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8z', 'M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5'],
  clock: ['M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z', 'M12 7.5V12l3 2'],
  // 초시계: 걸린 전체 시간
  timer: ['M12 6a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15z', 'M10 2.5h4', 'M12 10v3.5', 'M18 6.5l1.5-1.5'],
  // 펜: 쓰는 속도
  pen: ['M4 20l1-4L16 5l3 3L8 19z', 'M14 7l3 3'],
  // 2강의 띠 칩: 창 크기(긴 칸) · 채운 양(칸 안을 채운 줄) · 남은 자리(칸 끝의 빈 곳) · 밀려난 양(칸 밖으로 나간 조각)
  window: ['M3 8.5h18v7H3z', 'M3 6v12M21 6v12'],
  fill: ['M3 8.5h18v7H3z', 'M6.5 11v2M9.5 11v2M12.5 11v2'],
  room: ['M3 8.5h18v7H3z', 'M13 8.5v7', 'M15.5 12h3'],
  drop: ['M10 8.5h11v7H10z', 'M2.5 15.5h5v-4h-5z', 'M7.5 9.5L10 7'],
  // 3강의 칩: 무작위 정도(주사위) · 1등 후보(시상대) · 뽑은 토큰(체크한 칸) · 틀린 숫자 가능성(느낌표 세모)
  dice: ['M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z', 'M8.5 8.5h.01M15.5 15.5h.01M12 12h.01M15.5 8.5h.01M8.5 15.5h.01'],
  rank: ['M9 9h6v11H9z', 'M3 14h6v6H3z', 'M15 16h6v4h-6z', 'M12 3.5v2.5'],
  pick: ['M5 5h14v14H5z', 'M8.5 12.5l2.5 2.5 4.5-5'],
  alert: ['M12 4l9 16H3z', 'M12 10v4.5', 'M12 17.5h.01'],
}

export const STAGE_ICON_PATHS = PATHS

export const StageIcon = ({ name, x, y, size = 24 }: { name: IconName; x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 24})`} className="stage-icon" aria-hidden="true">
    {PATHS[name].map((d, i) => (
      <path key={i} d={d} />
    ))}
  </g>
)
