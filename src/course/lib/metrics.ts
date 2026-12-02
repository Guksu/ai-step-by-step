// 지표 칩의 값. 값이 없으면 null(칩에 —), 나빠진 값은 tone: 'bad'.
import type { MetricValue, Metrics } from '../types'
import type { Text } from '../../engine/types'

export const metric = (value: Text | undefined, bad = false): MetricValue | null =>
  value === undefined ? null : { value, ...(bad ? { tone: 'bad' as const } : {}) }

/** ids의 순서대로 값을 채운다. 없는 값은 null, bad에 든 id는 나빠진 값 */
export const metricsOf = ({ values, bad = [] }: { values: Record<string, Text | undefined>; bad?: string[] }): Metrics =>
  Object.fromEntries(Object.entries(values).map(([id, v]) => [id, metric(v, bad.includes(id))]))
