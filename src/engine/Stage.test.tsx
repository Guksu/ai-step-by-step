import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'
import type { Scene } from './types'

const T = (ko: string, en: string) => ({ ko, en })

const base: Scene['entities'] = {
  phone: { kind: 'device', label: T('고객', 'Customer'), at: { wide: [-150, 200], tall: [0, 160] } },
  model: { kind: 'card', icon: 'model', label: T('모델', 'Model'), role: 'model', at: { wide: [250, 200], tall: [160, 80] } },
}
const A: Scene = {
  entities: {
    ...base,
    note: { kind: 'bubble', from: 'user', name: T('고객', 'Customer'), text: T('환불 되나요?', 'Refund?'), at: { wide: [0.2, 4], tall: [0.1, 7] } },
  },
  links: { write: { from: 'model', to: 'phone', fromAnchor: 'left', toAnchor: 'right' } },
  flows: [{ id: 'w', route: ['write'], kind: 'token', mode: 'stream', rate: 2 }],
}
const B: Scene = { entities: { ...base }, links: {}, flows: [] }

const props = { fitScenes: [A, B], lang: 'ko' as const, label: '그림', paused: false, replayKey: 0, reducedMotion: false }

describe('Stage — 단계 사이', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('나가는 부품은 잠시 남았다 사라진다', () => {
    const { container, rerender } = render(<Stage scene={A} {...props} />)
    expect(container.querySelector('[data-entity="note"]')).not.toBeNull()
    rerender(<Stage scene={B} {...props} />)
    expect(container.querySelectorAll('.is-exiting').length).toBeGreaterThan(0)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(container.querySelectorAll('.is-exiting')).toHaveLength(0)
  })

  it('250ms 안에 앞뒤로 오가도 사라지는 사본이 남지 않는다(같은 id를 두 번 그리지 않는다)', () => {
    const { container, rerender } = render(<Stage scene={A} {...props} />)
    rerender(<Stage scene={B} {...props} />)
    act(() => {
      vi.advanceTimersByTime(80)
    })
    rerender(<Stage scene={A} {...props} />)
    // 다시 들어온 말풍선은 하나뿐이고, 나가는 사본은 없다
    expect(container.querySelectorAll('[data-entity="note"]')).toHaveLength(1)
    expect(container.querySelectorAll('.card .is-exiting')).toHaveLength(0)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(container.querySelectorAll('.is-exiting')).toHaveLength(0)
  })

  it('동작 줄이기: 패킷이 움직이지 않고, 흐름이 있는 선에 멈춘 그림을 둔다', () => {
    const { container } = render(<Stage scene={A} {...props} reducedMotion />)
    const still = container.querySelectorAll('.packet.is-static')
    expect(still.length).toBeGreaterThan(0)
    expect(container.querySelectorAll('.packet:not(.is-static)')).toHaveLength(0)
  })
})
