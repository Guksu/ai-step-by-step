// 표시(띠 구간 위의 알약)가 아직 기다리는지. 16강 markAfterFill(그 구간의 채우기 흐름)에 18강 markAfter(이름 붙인 흐름의 묶음)를 더한 판정.
// Stage는 배치를 잰 뒤(그 흐름의 선이 그려졌는지 알 때) 이 판정을 쓴다

type Counts = Record<string, number | undefined>

export const markWaits = ({
  counts,
  fill,
  after,
  reducedMotion,
}: {
  counts: Counts
  /** markAfterFill: 이 구간의 채우기 흐름과 조각 수 */
  fill?: { flow: string; pieces: number }
  /** markAfter: 기다리는 흐름 · 그 묶음의 수 · 이 배치에 그 흐름의 선이 모두 그려졌는지 */
  after?: { flow: string; count: number; drawn: boolean }
  reducedMotion: boolean
}) => {
  if (reducedMotion) return false
  if (fill && (counts[fill.flow] ?? 0) < fill.pieces) return true
  // 선이 없는 흐름은 움직이지 않으므로 다 지나간 것으로 본다(17강 maskAfter와 같은 규칙)
  return !!after && after.drawn && (counts[after.flow] ?? 0) < after.count
}
