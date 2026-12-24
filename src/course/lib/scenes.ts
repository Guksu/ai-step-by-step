// 레슨의 모든 장면을 모은다. 단계마다 하나이고, 조작이 있는 단계는 값마다 하나다. 무대의 맞춤(ox·oy·k)과 배치 테스트가 쓴다.
import type { Scene } from '../../engine/types'
import type { ControlValue, Lesson, Step } from '../types'

export const controlValues = (step: Step): ControlValue[] => {
  const c = step.control
  if (!c) return []
  if (c.type === 'slider') return Array.from({ length: Math.floor((c.max - c.min) / c.step) + 1 }, (_, i) => c.min + i * c.step)
  if (c.type === 'toggle') return [true, false]
  return c.options.map((o) => o.value)
}

const cache = new WeakMap<Lesson, Scene[]>()

/** 같은 레슨이면 늘 같은 배열을 돌려준다(무대가 이 배열로 맞춤을 기억한다) */
export const lessonScenes = (lesson: Lesson): Scene[] => {
  const hit = cache.get(lesson)
  if (hit) return hit
  const scenes = lesson.steps.flatMap((s) => [s.scene, ...(s.view ? controlValues(s).map((v) => s.view!(v).scene) : [])])
  cache.set(lesson, scenes)
  return scenes
}
