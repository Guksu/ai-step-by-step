// N7의 나머지: 카드 몸 겹치기(stack). 26강 나눠 맡기기의 서브 에이전트 여럿을 카드 하나로 그린다
import { describe, expect, it } from 'vitest'
import { CARD_STACK, layoutScene, THING, thingGeom } from './layout'
import type { CardEntity, Scene } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const fit = { ox: 400, oy: 200, k: 1 }
const card = (over: Partial<CardEntity> = {}): CardEntity => ({ kind: 'card', icon: 'model', label: T('보조', 'Helper'), role: 'model', at: { wide: [100, 100], tall: [40, 40] }, ...over })

describe('카드 몸 겹치기(N7 stack)', () => {
  it('겹치지 않은 카드는 그대로다. 몸이 하나이고 밑면은 앞 몸이다', () => {
    const g = thingGeom({ entity: card(), mode: 'wide', lang: 'ko' })
    expect(g.solids).toHaveLength(1)
    expect(g.foot).toEqual({ x0: 100, y0: 100, x1: 100 + THING.card.w, y1: 100 + THING.card.d })
  })

  it('stack 2와 3은 같은 몸을 바닥 (−step, −step)씩 뒤로 비켜 깐다. 밑면(이름 라벨, 그림자)은 앞 몸 그대로다', () => {
    for (const n of [2, 3] as const) {
      const g = thingGeom({ entity: card({ stack: n }), mode: 'wide', lang: 'ko' })
      expect(g.solids).toHaveLength(n)
      expect(g.foot.x0).toBe(100)
      g.solids.forEach((s, i) => {
        if (s.kind !== 'box') throw new Error('box')
        // 뒤 것부터 앞 것 순서다(그리는 순서와 같다)
        const back = n - 1 - i
        expect([s.x0, s.y0]).toEqual([100 - back * CARD_STACK.step, 100 - back * CARD_STACK.step])
        expect(s.x1 - s.x0).toBe(THING.card.w)
        expect(s.z1).toBe(THING.card.h)
      })
    }
  })

  it('좁은 배치는 2까지만 겹친다(3이면 밑면이 커져 맞춤을 줄인다)', () => {
    expect(thingGeom({ entity: card({ stack: 3 }), mode: 'tall', lang: 'ko' }).solids).toHaveLength(2)
  })

  it('자리 표시(ghost)는 몸이 없다', () => {
    expect(thingGeom({ entity: card({ stack: 2, ghost: true }), mode: 'wide', lang: 'ko' }).solids).toHaveLength(0)
  })

  it('실루엣은 몸마다 있다. 맞춤, 겹침, 선 가림이 뒤 몸도 본다', () => {
    const scene: Scene = { entities: { a: card({ stack: 3 }) }, links: {}, flows: [] }
    const one = layoutScene({ scene: { ...scene, entities: { a: card() } }, lang: 'ko', width: 900, height: 500, fit }).things.a
    const three = layoutScene({ scene, lang: 'ko', width: 900, height: 500, fit }).things.a
    expect(three.outlines).toHaveLength(3)
    // 뒤 몸은 화면에서 위로 올라간다(뒤 = −x −y)
    const top = (o: { y: number }[][]) => Math.min(...o.flat().map((p) => p.y))
    expect(top(three.outlines)).toBeLessThan(top(one.outlines))
    // 이름 라벨은 앞 몸 아래 그대로다
    expect(three.pill!.box).toEqual(one.pill!.box)
  })
})
