import { describe, expect, it } from 'vitest'
import { diff } from './diff'
import type { Entity, Scene } from './types'

const card = (label: string): Entity => ({
  kind: 'card',
  icon: 'model',
  label: { ko: label, en: label },
  role: 'model',
  at: { wide: [1, 1], tall: [1, 1] },
})

const scene = (ids: string[], links: string[] = []): Scene => ({
  entities: Object.fromEntries(ids.map((id) => [id, card(id)])),
  links: Object.fromEntries(links.map((id) => [id, { from: ids[0], to: ids[1] }])),
  flows: [],
})

describe('diff', () => {
  it('앞 장면이 없으면 모두 들어온다', () => {
    const r = diff({ prev: null, next: scene(['a', 'b'], ['l']) })
    expect(r.entities).toEqual([
      { id: 'a', status: 'enter' },
      { id: 'b', status: 'enter' },
    ])
    expect(r.links).toEqual([{ id: 'l', status: 'enter' }])
  })

  it('같은 id는 남고, 새 id는 들어오고, 없어진 id는 나간다', () => {
    const r = diff({ prev: scene(['a', 'b'], ['l']), next: scene(['a', 'c'], ['m']) })
    expect(r.entities).toEqual([
      { id: 'a', status: 'stay' },
      { id: 'c', status: 'enter' },
      { id: 'b', status: 'exit' },
    ])
    expect(r.links).toEqual([
      { id: 'm', status: 'enter' },
      { id: 'l', status: 'exit' },
    ])
  })

  it('나가는 것은 뒤 장면의 순서 뒤에, 앞 장면의 순서대로 붙는다', () => {
    const r = diff({ prev: scene(['x', 'a', 'y']), next: scene(['a']) })
    expect(r.entities.map((e) => `${e.id}:${e.status}`)).toEqual(['a:stay', 'x:exit', 'y:exit'])
  })
})
