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

describe('Stage — 창이 있는 띠(2강)', () => {
  const seg = (id: string, size: number, over: object = {}) => ({ id, label: T(id, id), size, role: 'data' as const, ...over })
  const win = (segments: ReturnType<typeof seg>[]): Scene['entities'][string] => ({
    kind: 'strip',
    segments,
    capacity: 4000,
    width: 400,
    at: { wide: [10, -10], tall: [-110, -66] },
    legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
  })
  const full = [seg('notes', 820), seg('first', 64, { mark: T('사이즈 270', 'Size 270') }), seg('later', 2616), seg('q', 12), seg('room', 500, { reserved: true })]
  const over: Scene = { entities: { ...base, window: win(full) }, links: {}, flows: [] }
  const dropped: Scene = { entities: { ...base, window: win(full.map((s) => (s.id === 'first' ? { ...s, dropped: true } : s))) }, links: {}, flows: [] }
  // 창 2,000: 처음 주고받기와 그 뒤 대화 앞부분이 함께 빠진다(더미가 상한에 걸린다)
  const small: Scene = {
    entities: {
      ...base,
      window: {
        ...(win([seg('notes', 820), seg('first', 64, { mark: T('사이즈 270', 'Size 270'), dropped: true }), seg('gone', 1976, { dropped: true }), seg('later', 640), seg('q', 12), seg('room', 500, { reserved: true })]) as object),
        capacity: 2000,
      } as Scene['entities'][string],
    },
    links: {},
    flows: [],
  }
  const p = { ...props, fitScenes: [over, dropped, small] }
  const moveOf = (el: Element | null) => [...(el?.querySelectorAll('[class*="move-"]') ?? [])].map((x) => x.getAttribute('class'))[0] ?? null

  it('넘침은 띠 끝 너머의 빨간 칸, 답 자리는 빗금, 범례에 넘침 12', () => {
    const { container } = render(<Stage scene={over} {...p} />)
    expect(container.querySelector('.strip-over')?.getAttribute('data-over')).toBe('12')
    expect(container.querySelector('.is-reserved')).not.toBeNull()
    expect(container.querySelector('[data-legend="window"]')?.textContent).toContain('넘침12')
    expect(container.querySelector('[data-mark="window:first"]')?.textContent).toBe('사이즈 270')
  })

  it('밀려난 구간은 떠난 자리(--dx·--dy)에서 들려 나오고, 표시 알약도 같은 움직임으로 따라온다. 옛 꼴에는 그 구간이 없다', () => {
    const { container, rerender } = render(<Stage scene={over} {...p} />)
    rerender(<Stage scene={dropped} {...p} />)
    const box = container.querySelector<SVGGElement>('.layer-things .entity-motion [data-dropped="first"]')!
    expect(box.getAttribute('class')).toContain('move-lift')
    const dx = parseFloat(box.style.getPropertyValue('--dx'))
    expect(dx).toBeGreaterThan(0)
    const mark = container.querySelector('[data-mark="window:first"]')!
    expect(mark.getAttribute('data-dropped')).toBe('true')
    const inner = mark.querySelector<SVGGElement>('.move-lift')!
    expect(parseFloat(inner.style.getPropertyValue('--dx'))).toBeCloseTo(dx, 0)
    // 겹쳐 바꾸는 옛 꼴(넘친 띠)에는 처음 주고받기가 그려지지 않는다 — 같은 덩어리가 두 번 보이지 않게
    const old = container.querySelector('.thing-crossfade')
    expect(old).not.toBeNull()
    expect(old!.querySelector('[data-segment="first"]')).toBeNull()
    expect(container.querySelector('.strip-room')).not.toBeNull()
    expect(container.querySelector('[data-legend="window"]')?.textContent).toContain('밀려남64')
  })

  it('되돌아가면 밀려난 구간이 더미에서 들려 제자리로 돌아온다', () => {
    const { container, rerender } = render(<Stage scene={dropped} {...p} />)
    rerender(<Stage scene={over} {...p} />)
    const part = container.querySelector<SVGGElement>('.layer-things .entity-motion [data-segment="first"]')!
    expect(part.getAttribute('class')).toContain('move-lift')
    expect(parseFloat(part.style.getPropertyValue('--dx'))).toBeLessThan(0)
  })

  it('창을 줄이면 이미 밀려난 구간은 바닥 위로 미끄러지고(들지 않는다), 짧게 그린 새 구간은 제자리에 내려놓인다. 더미에 양 알약', () => {
    const { container, rerender } = render(<Stage scene={dropped} {...p} />)
    rerender(<Stage scene={small} {...p} />)
    const first = container.querySelector('.layer-things .entity-motion [data-dropped="first"]')!
    expect(first.getAttribute('class')).toContain('move-slide')
    const gone = container.querySelector('.layer-things .entity-motion [data-dropped="gone"]')!
    expect(gone.getAttribute('class')).toContain('move-settle')
    expect(moveOf(container.querySelector('[data-mark="window:first"]'))).toContain('move-slide')
    expect(container.querySelector('[data-droptag="window"]')?.textContent).toBe('밀려남 2,040')
  })

  it('처음 그릴 때(바로 들어온 단계)는 밀려난 구간이 떠난 자리에서 들려 나온다', () => {
    const { container } = render(<Stage scene={dropped} {...p} />)
    expect(container.querySelector('[data-dropped="first"]')?.getAttribute('class')).toContain('move-lift')
  })
})

describe('Stage — 3강', () => {
  it('live의 시작 낱말 수는 언어마다 다를 수 있다(이미 쓴 앞부분)', () => {
    const scene: Scene = {
      entities: {
        ...base,
        say: { kind: 'bubble', from: 'ai', text: T('받은 날부터 14일 안에', 'You can return them within 14 days'), live: { flow: 'w', from: { ko: 2, en: 5 } }, at: { wide: [0.2, 4], tall: [0.1, 7] } },
      },
      links: A.links,
      flows: A.flows,
    }
    const ko = render(<Stage scene={scene} {...props} fitScenes={[scene]} />)
    expect(ko.container.querySelector('[data-entity="say"]')?.textContent).toContain('받은 날부터 …')
    const en = render(<Stage scene={scene} {...props} fitScenes={[scene]} lang="en" />)
    expect(en.container.querySelector('[data-entity="say"]')?.textContent).toContain('You can return them within …')
  })

  it('뽑기: 동작 줄이기면 띠가 고른 줄에 멈춘 그림으로 있다', () => {
    const scene: Scene = {
      entities: {
        ...base,
        next: {
          kind: 'bars',
          size: 'large',
          scale: 'whole',
          items: [
            { label: T('받은', 'You'), p: 0.46 },
            { label: T('상품', 'Yes'), p: 0.18 },
          ],
          picks: [{ index: 1, spin: true }],
          at: { wide: [8, 3], tall: [0.1, 7] },
        },
      },
      links: {},
      flows: [],
    }
    const { container } = render(<Stage scene={scene} {...props} fitScenes={[scene]} reducedMotion />)
    expect(container.querySelector('.pick-band')?.getAttribute('data-pick')).toBe('1')
    expect(container.querySelector('.bar.is-landing')).toBeNull()
    expect(container.querySelector('.bar.is-picked')?.getAttribute('data-bar')).toBe('1')
  })
})

describe('Stage — 늦게 들어오는 카드와 멈춤', () => {
  const late: Scene = {
    entities: { ...base, note: { kind: 'bubble', from: 'ai', text: T('네', 'Yes'), at: { wide: [0.2, 4], tall: [0.1, 7] }, enterDelay: 3000 } },
    links: {},
    flows: [],
  }
  const motionOf = (c: HTMLElement) => c.querySelector('[data-entity="note"] > .entity-motion')!

  it('멈추면 늦게 들어오는 카드의 기다림도 멈춘다(is-paused), 다시 재생하면 이어서 기다린다', () => {
    const { container, rerender } = render(<Stage scene={late} {...props} fitScenes={[late]} />)
    expect(motionOf(container).getAttribute('data-enter-delay')).toBe('3000')
    expect(motionOf(container).classList.contains('is-paused')).toBe(false)
    rerender(<Stage scene={late} {...props} fitScenes={[late]} paused />)
    expect(motionOf(container).classList.contains('is-paused')).toBe(true)
    rerender(<Stage scene={late} {...props} fitScenes={[late]} />)
    expect(motionOf(container).classList.contains('is-paused')).toBe(false)
  })

  it('늦추지 않는 카드는 멈춰도 is-paused를 달지 않는다', () => {
    const { container } = render(<Stage scene={A} {...props} paused />)
    expect(motionOf(container).classList.contains('is-paused')).toBe(false)
  })
})
