// 무대가 함께 쓰는 정의: 역할별 면 그라데이션, 바탕(빛·마름모 격자·가장자리로 사라짐), 덮개 무늬, 그림자 필터.
// 색은 모두 CSS 변수(tokens.css)라 테마를 바꾸면 그림도 따라 바뀐다.
// 필터는 라벨 묶음과 카드 묶음에만 하나씩 건다. 바닥 그림자는 그라데이션이고, 패킷에는 필터를 걸지 않는다.

export const RAMPS = ['user', 'model', 'system', 'data', 'tool', 'slab', 'dead'] as const
export type Ramp = (typeof RAMPS)[number]

const v = (name: string) => ({ stopColor: `var(--${name})` })

/** 격자 마름모: 바닥 x축·y축 40 단위를 k배 한 크기 */
export const gridSize = (k: number) => ({ w: 2 * 40 * 0.866 * k, h: 2 * 40 * 0.5 * k })

/** 개발자 과정(N1)의 덮개 무늬. 늘 넣으면 1~18강의 SVG가 바뀌므로 쓰는 장면에만 정의를 넣는다 */
export type ExtraOverlay = 'cache' | 'poison' | 'summary'

export const StageDefs = ({ k, overlays = [] }: { k: number; overlays?: readonly ExtraOverlay[] }) => {
  const g = gridSize(k)
  return (
    <defs>
      {RAMPS.map((r) => (
        <g key={r}>
          <linearGradient id={`iso-t-${r}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={v(`iso-${r}-1`)} />
            <stop offset="1" style={v(`iso-${r}-2`)} />
          </linearGradient>
          <linearGradient id={`iso-l-${r}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={v(`iso-${r}-3`)} />
            <stop offset="1" style={v(`iso-${r}-4`)} />
          </linearGradient>
        </g>
      ))}
      <radialGradient id="iso-bg" cx="50%" cy="42%" r="78%">
        <stop offset="0" style={v('iso-canvas')} />
        <stop offset="1" style={v('iso-canvas-edge')} />
      </radialGradient>
      <radialGradient id="iso-fade" cx="50%" cy="48%" r="62%">
        <stop offset="0.35" style={{ ...v('iso-fade'), stopOpacity: 0 }} />
        <stop offset="1" style={{ ...v('iso-fade'), stopOpacity: 1 }} />
      </radialGradient>
      <pattern id="iso-grid" width={g.w} height={g.h} patternUnits="userSpaceOnUse">
        <path className="iso-grid-line" d={`M0 ${g.h / 2}L${g.w / 2} 0L${g.w} ${g.h / 2}L${g.w / 2} ${g.h}Z`} />
      </pattern>
      {/* 바닥 그림자: 흐림 필터 대신 가운데가 짙고 가장자리로 사라지는 그라데이션(필터는 매 프레임 합성 비용이 든다) */}
      <radialGradient id="iso-shadow" cx="50%" cy="50%" r="50%">
        <stop offset="0.35" style={{ ...v('iso-floor-shadow'), stopOpacity: 1 }} />
        <stop offset="1" style={{ ...v('iso-floor-shadow'), stopOpacity: 0 }} />
      </radialGradient>
      {/* 답 자리: 모델 색의 옅은 면 위 빗금(아직 글이 아니라 비워 둔 자리) */}
      <pattern id="iso-hatch" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width={7} height={7} className="iso-hatch-bg" />
        <path d="M0 0V7" className="iso-hatch-line" />
      </pattern>
      {/* 가린 구간(17강): 무채색 면 위 빗금. 답 자리 빗금(모델 보라, 45°)과 색이 다르고 방향이 반대라 구별된다 */}
      <pattern id="iso-mask" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <rect width={6} height={6} className="iso-mask-bg" />
        <path d="M0 0V6" className="iso-mask-line" />
      </pattern>
      {/* N1 덮개 셋: 바탕은 17강 빗금과 같은 무채색 면이고, 색만으로 구별하지 않도록 무늬가 셋 다 다르다 */}
      {overlays.includes('cache') && (
        // 캐시(저장해 둔 앞부분): 촘촘한 점(모델 색)
        <pattern id="iso-cache" width={6} height={6} patternUnits="userSpaceOnUse">
          <rect width={6} height={6} className="iso-mask-bg" />
          <circle cx={3} cy={3} r={1.3} className="iso-cache-dot" />
        </pattern>
      )}
      {overlays.includes('poison') && (
        // 숨은 지시: 빨간 굵은 사선. 17강 빗금(가는 무채색, −45°)과 굵기, 색, 방향이 다르다
        <pattern id="iso-poison" width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width={8} height={8} className="iso-mask-bg" />
          <path d="M2 0V8" className="iso-poison-line" />
        </pattern>
      )}
      {overlays.includes('summary') && (
        // 요약: 가는 가로줄. 접은 종이의 줄처럼 보인다
        <pattern id="iso-summary" width={6} height={5} patternUnits="userSpaceOnUse">
          <rect width={6} height={5} className="iso-mask-bg" />
          <path d="M0 2.5H6" className="iso-summary-line" />
        </pattern>
      )}
      <filter id="iso-soft" x="-20%" y="-30%" width="140%" height="180%">
        <feDropShadow dx="0" dy="8" stdDeviation="10" className="iso-soft-shadow" />
      </filter>
    </defs>
  )
}
