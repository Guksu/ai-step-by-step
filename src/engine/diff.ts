// 앞 장면과 뒤 장면을 비교해 요소와 선마다 들어옴·남음·나감을 정한다. 같은 id는 같은 것이다.
import type { Scene } from './types'

export type DiffStatus = 'enter' | 'stay' | 'exit'
export type DiffItem = { id: string; status: DiffStatus }

const compare = ({ prev, next }: { prev: string[]; next: string[] }): DiffItem[] => {
  const before = new Set(prev)
  const after = new Set(next)
  return [
    ...next.map((id) => ({ id, status: before.has(id) ? ('stay' as const) : ('enter' as const) })),
    ...prev.filter((id) => !after.has(id)).map((id) => ({ id, status: 'exit' as const })),
  ]
}

export const diff = ({ prev, next }: { prev: Scene | null; next: Scene }) => ({
  entities: compare({ prev: prev ? Object.keys(prev.entities) : [], next: Object.keys(next.entities) }),
  links: compare({ prev: prev ? Object.keys(prev.links) : [], next: Object.keys(next.links) }),
})
