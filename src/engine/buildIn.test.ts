import { describe, expect, it } from 'vitest'
import { BUILD, buildPlan, liftOf } from './buildIn'
import { THING_KINDS, type ThingEntity } from './types'

describe('buildPlan: 레슨에 들어올 때 무대를 차례로 쌓는 시간표', () => {
  const things = [
    { id: 'phone', kind: 'device' as const, ghost: false },
    { id: 'model', kind: 'card' as const, ghost: false },
    { id: 'db', kind: 'store' as const, ghost: true },
  ]

  it('물건은 그리는 순서대로 130ms씩 늦게 들어오고, 카드는 물건 다음 차례다', () => {
    const p = buildPlan({ things, cards: [{ id: 'note' }], links: [], k: 1 })
    expect(p.parts.phone.delay).toBe(0)
    expect(p.parts.model.delay).toBe(130)
    expect(p.parts.db.delay).toBe(260)
    expect(p.parts.note.delay).toBe(390)
  })

  it('내려앉는 높이: 상자 120, 기기 40, 바닥판(지도·단어 줄) 26, 자리 표시는 0, 카드는 아래에서 14다. 모두 무대 배율 k를 곱한다', () => {
    expect(liftOf({ kind: 'card', ghost: false })).toBe(120)
    expect(liftOf({ kind: 'store', ghost: false })).toBe(120)
    expect(liftOf({ kind: 'strip', ghost: false })).toBe(120)
    expect(liftOf({ kind: 'device', ghost: false })).toBe(40)
    expect(liftOf({ kind: 'map', ghost: false })).toBe(26)
    expect(liftOf({ kind: 'row', ghost: false })).toBe(26)
    // 층을 쌓은 기둥(7강)은 높아서 기기처럼 낮게 둔다. 높이 320짜리 기둥이 120 위에서 떨어지면 자기 그림자에서 멀리 떠 있다가 내리꽂힌다
    expect(liftOf({ kind: 'stack', ghost: false })).toBe(40)
    // 종이 한 장(8강)은 세워 둔 얇은 판이라 기기와 같은 40으로 둔다. 120이면 가벼운 종이가 무대 위 멀리서 떨어진다
    expect(liftOf({ kind: 'sheet', ghost: false })).toBe(40)
    expect(liftOf({ kind: 'card', ghost: true })).toBe(0)
    const p = buildPlan({ things, cards: [{ id: 'note' }], links: [], k: 0.8 })
    // 위에서 내려오므로 물건의 화면 y는 음수(위)이고, 카드는 양수(아래)다
    expect(p.parts.model.y).toBeCloseTo(-96)
    expect(p.parts.phone.y).toBeCloseTo(-32)
    expect(p.parts.db.y).toBe(0)
    expect(p.parts.note.y).toBeCloseTo(11.2)
  })

  it('모든 물건 종류에 내려앉는 높이가 있다(새 종류를 더하면 여기서 높이를 정한다)', () => {
    for (const kind of THING_KINDS) {
      const lift = liftOf({ kind: kind as ThingEntity['kind'], ghost: false })
      // 바닥 영역(N6)만 0이다. 바닥 그림이라 떨어지지 않고 나타나기만 한다
      if (kind === 'zone') expect(lift).toBe(0)
      else expect(lift, kind).toBeGreaterThan(0)
    }
  })

  it('범례 카드(띠의 짝)는 자기 띠와 함께 들어온다', () => {
    const p = buildPlan({ things: [{ id: 'win', kind: 'strip', ghost: false }], cards: [{ id: 'note' }, { id: 'win:legend', of: 'win' }], links: [], k: 1 })
    expect(p.parts['win:legend'].delay).toBe(p.parts.win.delay)
    expect(p.parts.note.delay).toBe(130)
  })

  it('선은 두 끝이 거의 다 들어온 뒤(680ms의 80%) 60ms에 시작하고, 선마다 90ms씩 더 늦게 560ms 동안 그린다', () => {
    const p = buildPlan({
      things,
      cards: [],
      links: [
        { id: 'a', from: 'phone', to: 'model' },
        { id: 'b', from: 'model', to: 'db' },
        { id: 'c', from: 'phone', to: 'nowhere' },
      ],
      k: 1,
    })
    const ready = (d: number) => d + BUILD.enter * 0.8
    expect(p.links.a).toBe(ready(130) + 60)
    expect(p.links.b).toBe(ready(260) + 60 + 90)
    // 모르는 끝은 0으로 친다
    expect(p.links.c).toBe(ready(0) + 60 + 180)
  })

  it('패킷은 다 쌓은 뒤 흐른다. 끝은 가장 늦은 물건이나 선이 끝난 때이고, 쌓기는 패킷이 다 나타난 뒤에 풀린다', () => {
    const p = buildPlan({ things, cards: [], links: [{ id: 'a', from: 'phone', to: 'model' }], k: 1 })
    const lastPart = 260 + BUILD.enter
    const lastLink = p.links.a + BUILD.draw
    expect(p.packets).toBe(Math.max(lastPart, lastLink))
    expect(p.total).toBe(p.packets + BUILD.packetsIn)
  })

  it('6강 첫 장면 크기(물건 5, 카드 2, 선 4)면 레퍼런스처럼 1.3~2.5초 안에 다 쌓인다', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, kind: 'card' as const, ghost: false }))
    const p = buildPlan({
      things: five,
      cards: [{ id: 'x' }, { id: 'y' }],
      links: [
        { id: 'l1', from: 'a', to: 'b' },
        { id: 'l2', from: 'b', to: 'c' },
        { id: 'l3', from: 'c', to: 'd' },
        { id: 'l4', from: 'd', to: 'e' },
      ],
      k: 1,
    })
    expect(p.packets).toBeGreaterThanOrEqual(1300)
    expect(p.packets).toBeLessThanOrEqual(2500)
  })

  it('아무것도 없으면 바로 끝난다', () => {
    const p = buildPlan({ things: [], cards: [], links: [], k: 1 })
    expect(p.packets).toBe(0)
  })
})
