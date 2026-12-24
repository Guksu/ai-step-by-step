// 3강의 뽑기(샘플링) 계산. 모델은 후보마다 확률을 매기고, 챗봇은 그 확률대로 하나를 뽑는다.
// 무작위성은 확률의 모양을 바꾼다: 새 확률 ∝ (원래 확률)^(1 / 무작위성). 0이면 늘 1등만 뽑는다.
// 서로 어긋나지 않도록 화면의 모든 %·횟수(본문·칩·막대·집계표)는 이 파일의 값 하나에서 나온다.
import type { Text } from '../../engine/types'

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** 무작위성에 따라 확률의 모양을 바꾼다. 합은 1. 순서는 그대로다 */
export const reshape = ({ probs, randomness }: { probs: number[]; randomness: number }): number[] => {
  if (randomness <= 0) {
    // 0이면 식이 정의되지 않는다(1/0). 극한은 "늘 1등만"이고, 같은 값이 둘이면 앞의 것을 쓴다
    const top = probs.indexOf(Math.max(...probs))
    return probs.map((_, i) => (i === top ? 1 : 0))
  }
  const raised = probs.map((p) => p ** (1 / randomness))
  const total = sum(raised)
  return raised.map((p) => p / total)
}

/**
 * 확률(0~1)을 step 단위의 %로 반올림한다(첫 토큰은 1, 숫자 자리는 0.5).
 * 반올림한 합이 100이 아니면 가장 큰 값에서 차이를 맞춘다(작은 값을 건드리면 순서가 뒤집힐 수 있다)
 */
export const roundPercents = ({ values, step = 1 }: { values: number[]; step?: number }): number[] => {
  const units = values.map((v) => Math.round((v * 100) / step))
  const whole = Math.round(100 / step)
  const top = units.indexOf(Math.max(...units))
  units[top] += whole - sum(units)
  return units.map((u) => u * step)
}

/** "46%". 반올림해 100이나 0이 되었지만 실제로는 아니면 "거의 100%", "거의 0%"로 적는다(0.5의 "7"은 99.96%다) */
export const percentText = ({ value, rounded }: { value: number; rounded: number }): Text => {
  const n = `${rounded}%`
  if (rounded >= 100 && value < 1) return { ko: `거의 ${n}`, en: `almost ${n}` }
  if (rounded <= 0 && value > 0) return { ko: `거의 ${n}`, en: `almost ${n}` }
  return { ko: n, en: n }
}

/**
 * 잘라 내기: 확률이 큰 후보부터 더해 until(%)에 닿을 때까지만 남긴다. 남는 후보는 true.
 * 남은 후보의 합이 늘 until 이상이 되도록, 닿은 그 후보까지 남긴다
 */
export const keepTop = ({ percents, until }: { percents: number[]; until: number }): boolean[] => {
  const order = percents.map((p, i) => [p, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  const keep = percents.map(() => false)
  let acc = 0
  for (const [p, i] of order) {
    if (acc >= until) break
    keep[i] = true
    acc += p
  }
  return keep
}

/**
 * 집계표: 같은 질문을 times번 물으면 그 후보로 시작하는 답이 몇 번쯤 나오는지 센다(기대값이다. 표본을 뽑아 보지는 않는다).
 * 반올림한 합이 times가 아니면 가장 큰 값에서 맞춘다
 */
export const tally = ({ percents, times = 100 }: { percents: number[]; times?: number }): number[] => {
  const counts = percents.map((p) => Math.round((p * times) / 100))
  const top = counts.indexOf(Math.max(...counts))
  counts[top] += times - sum(counts)
  return counts
}
