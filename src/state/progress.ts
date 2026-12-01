// 진도: 완료한 레슨, 마지막으로 본 자리, 레슨마다 닿은 가장 먼 단계(목표 체크에 쓴다).
import { readJSON, writeJSON, type KeyValue } from './storage'

export const PROGRESS_KEY = 'aisbs.progress'

export type Progress = {
  completed: string[]
  last: { id: string; step: number } | null
  reached: Record<string, number>
}

export const emptyProgress = (): Progress => ({ completed: [], last: null, reached: {} })

const isProgress = (v: unknown): v is Progress => {
  if (!v || typeof v !== 'object') return false
  const p = v as Record<string, unknown>
  const lastOk =
    p.last === null ||
    (typeof p.last === 'object' &&
      typeof (p.last as Record<string, unknown>).id === 'string' &&
      typeof (p.last as Record<string, unknown>).step === 'number')
  return (
    Array.isArray(p.completed) &&
    p.completed.every((x) => typeof x === 'string') &&
    lastOk &&
    !!p.reached &&
    typeof p.reached === 'object' &&
    Object.values(p.reached as object).every((x) => typeof x === 'number')
  )
}

export const loadProgress = (storage: KeyValue | null): Progress => {
  const v = readJSON({ storage, key: PROGRESS_KEY, fallback: null })
  return isProgress(v) ? v : emptyProgress()
}

export const saveProgress = ({ storage, progress }: { storage: KeyValue | null; progress: Progress }) =>
  writeJSON({ storage, key: PROGRESS_KEY, value: progress })

/** 단계에 닿았다. 마지막 단계면 레슨을 완료로 적는다 */
export const markStep = ({ progress, id, step, total }: { progress: Progress; id: string; step: number; total: number }): Progress => {
  const reached = Math.max(progress.reached[id] ?? 0, step)
  const done = step >= total && !progress.completed.includes(id)
  return {
    completed: done ? [...progress.completed, id] : progress.completed,
    last: { id, step },
    reached: { ...progress.reached, [id]: reached },
  }
}
