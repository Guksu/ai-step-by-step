import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Stage } from './Stage'
import { STAGE_ICON_PATHS, StageIcon } from './entities/StageIcon'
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

describe('Stage: 단계 사이', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('나가는 요소는 잠시 남았다 사라진다', () => {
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

  it('동작 줄이기: 패킷은 움직이지 않고, 흐름이 있는 선에 멈춘 그림을 둔다', () => {
    const { container } = render(<Stage scene={A} {...props} reducedMotion />)
    const still = container.querySelectorAll('.packet.is-static')
    expect(still.length).toBeGreaterThan(0)
    expect(container.querySelectorAll('.packet:not(.is-static)')).toHaveLength(0)
  })
})

describe('Stage: 레슨에 들어올 때 차례로 쌓기(buildIn)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  const delayOf = (el: Element | null) => (el as HTMLElement | SVGElement | null)?.style.animationDelay ?? ''
  const thingDelays = (c: HTMLElement) =>
    [...c.querySelectorAll('.thing[data-entity] > .entity-motion')].map((el) => delayOf(el)).sort()

  it('물건은 그리는 순서대로 0·130ms, 카드는 그다음, 선은 두 끝 뒤, 패킷은 다 쌓은 뒤에 나타난다', () => {
    const { container } = render(<Stage scene={A} {...props} buildIn />)
    const svg = container.querySelector('.stage-svg')!
    expect(svg.hasAttribute('data-build')).toBe(true)
    expect(thingDelays(container)).toEqual(['0ms', '130ms'])
    // 안쪽의 늦는 움직임(7강 판 쌓기, 5·6강 지도 이름 등)이 쌓기 차례를 더할 수 있도록 지연 시간을 변수로도 둔다
    const vars = [...container.querySelectorAll('.thing[data-entity] > .entity-motion')].map((el) => (el as SVGElement).style.getPropertyValue('--build-delay'))
    expect(vars.sort()).toEqual(['0ms', '130ms'])
    expect((container.querySelector('[data-entity="note"] > .entity-motion') as SVGElement).style.getPropertyValue('--build-delay')).toBe('260ms')
    // 내려앉는 높이: 화면 px(위가 음수)
    const drops = [...container.querySelectorAll('.thing[data-entity] > .entity-motion')].map((el) => (el as SVGElement).style.getPropertyValue('--build-y'))
    expect(drops.every((v) => v.startsWith('-'))).toBe(true)
    expect(delayOf(container.querySelector('[data-entity="note"] > .entity-motion'))).toBe('260ms')
    // 선: 두 끝(0·130ms) 중 늦은 것 130 + 680×0.8 + 60
    expect(delayOf(container.querySelector('[data-link="write"]'))).toBe(`${130 + 544 + 60}ms`)
    // 바닥 그림자도 자기 물건과 함께 나타난다(내려앉지는 않는다)
    expect(container.querySelectorAll('.layer-shadows > .build-fade')).toHaveLength(2)
    const packets = container.querySelector('.stage-packets') as SVGElement
    expect(packets.style.animationDelay).toBe(`${130 + 544 + 60 + 560}ms`)
  })

  it('다 쌓으면 무대의 쌓기 표시를 떼고, 쌓은 요소의 시간은 그대로 둔다(끝난 움직임을 바꾸지 않는다)', () => {
    const { container } = render(<Stage scene={A} {...props} buildIn />)
    act(() => {
      vi.advanceTimersByTime(130 + 544 + 60 + 560 + 420)
    })
    expect(container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(false)
    // 끝난 움직임의 시간을 바꾸면 크로미움이 가장자리를 다르게 칠하므로 요소에 그대로 남긴다
    expect(thingDelays(container)).toEqual(['0ms', '130ms'])
    expect(container.querySelectorAll('.thing .build-in')).toHaveLength(2)
  })

  it('쌓는 중에 단계를 넘기면 쌓기 표시를 떼고, 남은 요소는 자기 쌓기를 마저 하고, 새 단계의 요소는 예전처럼 들어온다', () => {
    const { container, rerender } = render(<Stage scene={B} {...props} buildIn />)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    rerender(<Stage scene={A} {...props} buildIn />)
    expect(container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(false)
    // 1단계부터 있던 물건은 그대로
    expect(thingDelays(container)).toEqual(['0ms', '130ms'])
    // 새로 들어온 말풍선과 선은 쌓기가 없다
    const note = container.querySelector('[data-entity="note"] > .entity-motion')!
    expect(note.classList.contains('build-in')).toBe(false)
    expect(delayOf(note)).toBe('')
    expect(container.querySelector('[data-link="write"]')!.classList.contains('build-in')).toBe(false)
    // 패킷은 쌓기의 지연 시간 없이 바로 보인다
    const packets = container.querySelector('.stage-packets') as SVGElement
    expect(packets.hasAttribute('data-build')).toBe(false)
    expect(packets.style.animationDelay).toBe('')
    // 나가는 요소는 예전 그대로다(쌓기 없이)
    rerender(<Stage scene={B} {...props} buildIn />)
    expect(container.querySelectorAll('.is-exiting').length).toBeGreaterThan(0)
    expect(container.querySelectorAll('.is-exiting.build-in')).toHaveLength(0)
  })

  it('같은 장면으로 다시 그리는 것(멈춤 등)은 쌓기를 끊지 않는다. 다시 재생은 끊는다', () => {
    const { container, rerender } = render(<Stage scene={A} {...props} buildIn />)
    rerender(<Stage scene={A} {...props} paused buildIn />)
    expect(container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(true)
    rerender(<Stage scene={A} {...props} paused replayKey={1} buildIn />)
    expect(container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(false)
    expect(container.querySelector('.stage-packets')!.hasAttribute('data-build')).toBe(false)
  })

  it('처음 그린 뒤와 쌓는 동안만 필터 묶음에 무대 크기의 빈 사각형을 둔다(검은 네모 막기), 끝나면 뺀다', () => {
    const { container, rerender } = render(<Stage scene={A} {...props} buildIn />)
    expect(container.querySelectorAll('.layer-cards > .filter-guard, .layer-pills > .filter-guard')).toHaveLength(2)
    // 중간에 단계를 넘겨도 남은 요소가 쌓기를 마저 하므로 쌓기가 끝날 때까지 둔다
    rerender(<Stage scene={B} {...props} buildIn />)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(container.querySelectorAll('.filter-guard')).toHaveLength(2)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(container.querySelectorAll('.filter-guard')).toHaveLength(0)
    // 쌓지 않는 무대(동작 줄이기)도 처음 몇 프레임은 둔다
    const r = render(<Stage scene={A} {...props} reducedMotion />)
    expect(r.container.querySelectorAll('.filter-guard')).toHaveLength(2)
    act(() => {
      vi.advanceTimersByTime(450)
    })
    expect(r.container.querySelectorAll('.filter-guard')).toHaveLength(0)
  })

  it('안쪽의 늦는 움직임(7강 올라가는 패킷)은 아직 보이지 않는 기둥 위에서 먼저 돌지 않도록 자기 지연 시간에 쌓기 차례를 더한다', () => {
    const tower: Scene = {
      entities: {
        phone: base.phone,
        big: { kind: 'stack', label: T('큰 모델', 'Big'), layers: 20, climb: { kind: 'prompt', seconds: 2, delay: 0.3 }, at: { wide: [250, 200], tall: [160, 80] } },
      },
      links: {},
      flows: [],
    }
    const { container } = render(<Stage scene={tower} {...props} fitScenes={[tower]} buildIn />)
    const climb = container.querySelector('[data-stack-climb="big"]') as SVGElement
    expect(climb.style.animationDelay).toBe('calc(var(--build-delay, 0ms) + 0.3s)')
    // 기둥의 쌓기 지연 시간이 변수로 온다(그리는 순서대로 0·130ms 가운데 하나)
    const motion = container.querySelector('[data-entity="big"] > .entity-motion') as SVGElement
    expect(['0ms', '130ms']).toContain(motion.style.getPropertyValue('--build-delay'))
  })

  it('수정(8강): 움직이면 내려가는 세모 셋을, 동작 줄이기를 켜면 안내 선 위에 멈춘 세모 셋을 그린다(본문에 "세모 셋"이 나온다)', () => {
    const tower: Scene = {
      entities: { big: { kind: 'stack', label: T('큰 모델', 'Big'), layers: 20, fix: { seconds: 3 }, at: { wide: [250, 200], tall: [160, 80] } } },
      links: {},
      flows: [],
    }
    const moving = render(<Stage scene={tower} {...props} fitScenes={[tower]} />)
    expect(moving.container.querySelectorAll('[data-stack-fix="big"]')).toHaveLength(3)
    expect(moving.container.querySelector('[data-stack-fix-still]')).toBeNull()
    moving.unmount()
    const still = render(<Stage scene={tower} {...props} fitScenes={[tower]} reducedMotion />)
    expect(still.container.querySelectorAll('[data-stack-fix="big"]')).toHaveLength(0)
    const triangles = [...still.container.querySelectorAll('[data-stack-fix-still="big"] > g')].map((g) => g.getAttribute('transform')!)
    expect(triangles).toHaveLength(3)
    // 위에서 아래로 같은 간격(1/4, 1/2, 3/4)
    const ys = triangles.map((tr) => Number(/translate\(\S+ (\S+)\)/.exec(tr)![1]))
    expect(ys[0]).toBeLessThan(ys[1])
    expect(ys[1] - ys[0]).toBeCloseTo(ys[2] - ys[1], 0)
    // 안내 선과 화살촉은 둘 다에서 보인다
    expect(still.container.querySelector('[data-stack-fix-guide="big"] .stack-fix-head')).not.toBeNull()
  })

  it('동작 줄이기를 켜면 쌓지 않는다. buildIn이 없어도 예전처럼 쌓지 않는다', () => {
    const a = render(<Stage scene={A} {...props} reducedMotion buildIn />)
    expect(a.container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(false)
    expect(thingDelays(a.container)).toEqual(['', ''])
    expect(a.container.querySelectorAll('.build-in')).toHaveLength(0)
    a.unmount()
    const b = render(<Stage scene={A} {...props} />)
    expect(b.container.querySelector('.stage-svg')!.hasAttribute('data-build')).toBe(false)
  })
})

describe('Stage: 창이 있는 띠(2강)', () => {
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
  // 창 2,000: 첫 대화와 그 뒤 대화 앞부분이 함께 빠진다(더미가 상한에 걸린다)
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

  it('밀려난 구간은 원래 자리(--dx·--dy)에서 들려 나오고, 표시 라벨도 같은 움직임으로 따라온다. 옛 모양에는 그 구간이 없다', () => {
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
    // 같은 덩어리가 두 번 보이지 않도록, 겹쳐 바꾸는 옛 모양(넘친 띠)에는 첫 대화를 그리지 않는다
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

  it('창을 줄이면 이미 밀려난 구간은 바닥 위로 미끄러지고(들지 않는다), 짧게 그린 새 구간은 제자리에 내려놓인다. 더미에는 토큰 수 라벨이 붙는다', () => {
    const { container, rerender } = render(<Stage scene={dropped} {...p} />)
    rerender(<Stage scene={small} {...p} />)
    const first = container.querySelector('.layer-things .entity-motion [data-dropped="first"]')!
    expect(first.getAttribute('class')).toContain('move-slide')
    const gone = container.querySelector('.layer-things .entity-motion [data-dropped="gone"]')!
    expect(gone.getAttribute('class')).toContain('move-settle')
    expect(moveOf(container.querySelector('[data-mark="window:first"]'))).toContain('move-slide')
    expect(container.querySelector('[data-droptag="window"]')?.textContent).toBe('밀려남 2,040')
  })

  it('처음 그릴 때(바로 들어온 단계)는 밀려난 구간이 원래 자리에서 들려 나온다', () => {
    const { container } = render(<Stage scene={dropped} {...p} />)
    expect(container.querySelector('[data-dropped="first"]')?.getAttribute('class')).toContain('move-lift')
  })
})

describe('Stage: 이름표가 붙은 띠(9강)', () => {
  const seg = (id: string, size: number, over: object = {}) => ({ id, label: T(id, id), size, role: 'user' as const, ...over })
  const win = (segments: ReturnType<typeof seg>[]): Scene['entities'][string] => ({
    kind: 'strip',
    tagged: true,
    segments,
    width: 380,
    at: { wide: [10, -10], tall: [-110, -66] },
    legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
  })
  const empty = (fill?: object) => seg('empty', 0, { role: 'model', empty: true, legend: false, ...(fill ? { fill } : {}) })
  const beforeSegs = [
    seg('tag-setup', 3, { role: 'system', tag: true }),
    seg('notes', 800, { role: 'system' }),
    seg('tag-c1', 3, { tag: true }),
    seg('rule', 30, { role: 'system', tone: 'light' }),
    seg('c1', 10),
    seg('tag-c2', 3, { tag: true }),
    seg('rule2', 30, { role: 'system', tone: 'light' }),
    seg('c2', 26),
    seg('tag-b', 3, { role: 'model', tag: true }),
  ]
  const before: Scene = { entities: { ...base, window: win([...beforeSegs, empty()]) }, links: {}, flows: [] }
  const after: Scene = {
    entities: {
      ...base,
      window: win([
        seg('tag-setup', 3, { role: 'system', tag: true }),
        seg('notes', 800, { role: 'system' }),
        seg('rule', 30, { role: 'system', tone: 'light', movedFrom: ['rule', 'rule2'] }),
        seg('tag-c1', 3, { tag: true }),
        seg('c1', 10),
        seg('tag-c2', 3, { tag: true }),
        seg('c2', 26),
        seg('tag-b', 3, { role: 'model', tag: true }),
        empty(),
      ]),
    },
    links: {},
    flows: [],
  }
  const filling: Scene = {
    entities: { ...base, window: win([...beforeSegs, empty({ flow: 'w', pieces: 4 })]) },
    links: { write: { from: 'model', to: 'window', toAnchor: { segment: 'empty' }, over: 40 } },
    flows: [{ id: 'w', route: ['write'], kind: 'token', mode: 'burst', count: 4, gap: 30 }],
  }
  const p = { ...props, fitScenes: [before, after, filling] }

  it('이름표 구간은 따로 칠한 면(is-tag), 빈 칸은 점선 윤곽이고 범례는 이름표를 한 줄로 묶는다', () => {
    const { container } = render(<Stage scene={before} {...p} />)
    expect(container.querySelectorAll('.layer-things .entity-motion .is-tag')).toHaveLength(4)
    expect(container.querySelector('.layer-things .entity-motion [data-segment="empty"] .strip-empty')).not.toBeNull()
    expect(container.querySelector('[data-legend="window"]')?.textContent).toContain('이름표3×4')
    expect(container.querySelectorAll('.swatch-tag')).toHaveLength(3)
  })

  it('규칙이 설정 부분 끝으로 옮겨 오면 첫 규칙의 자리에서 들려 나오고, 두 번째 규칙 자리에서 사본이 함께 온다. 옛 모양에는 두 규칙이 없다', () => {
    const { container, rerender } = render(<Stage scene={before} {...p} />)
    rerender(<Stage scene={after} {...p} />)
    const rule = container.querySelector<SVGGElement>('.layer-things .entity-motion [data-segment="rule"]')!
    expect(rule.getAttribute('class')).toContain('move-lift')
    // 두 번째 규칙은 더 뒤쪽 부분(고객 2)에 있었으므로 사본이 더 멀리서 온다
    const copy = container.querySelector<SVGGElement>('.layer-things .entity-motion .strip-move-copy')!
    expect(copy.getAttribute('class')).toContain('move-lift')
    expect(parseFloat(copy.style.getPropertyValue('--dx'))).toBeGreaterThan(parseFloat(rule.style.getPropertyValue('--dx')))
    const old = container.querySelector('.thing-crossfade')!
    expect(old.querySelector('[data-segment="rule"]')).toBeNull()
    expect(old.querySelector('[data-segment="rule2"]')).toBeNull()
  })

  it('바로 들어온 단계(앞 모양 없음)에서는 옮겨 온 구간이 제자리에 있고 사본도 없다', () => {
    const { container } = render(<Stage scene={after} {...p} />)
    expect(container.querySelector('[data-segment="rule"]')?.getAttribute('class')).not.toContain('move-')
    expect(container.querySelector('.strip-move-copy')).toBeNull()
  })

  it('빈 칸은 흐름이 닿기 전에는 비어 있고, 동작 줄이기를 켜면 처음부터 꽉 차 있다', () => {
    const moving = render(<Stage scene={filling} {...p} />)
    expect(moving.container.querySelector('[data-segment="empty"]')?.getAttribute('data-filled')).toBe('0')
    const still = render(<Stage scene={filling} {...p} reducedMotion />)
    expect(still.container.querySelector('[data-segment="empty"]')?.getAttribute('data-filled')).toBe('4')
    // 다 차면 조각 넷이 아니라 칸 전체 길이의 상자 하나다(줄무늬 없이 챗봇 구간 하나로 읽힌다)
    const pieces = still.container.querySelectorAll('[data-segment="empty"] .strip-fill-piece')
    expect(pieces).toHaveLength(1)
    expect(pieces[0].getAttribute('data-pieces')).toBe('4')
    const sil = pieces[0].querySelector('.iso-sil')!.getAttribute('points')
    expect(sil).toBe(still.container.querySelector('[data-segment="empty"] .strip-empty polygon')!.getAttribute('points'))
  })

  it('12강: 크기가 있는 구간의 채움은 흐름이 닿기 전에는 윤곽만 있고, 옅은 구간은 찬 상자도 옅은 면이며, 동작 줄이기를 켜면 꽉 차 있다', () => {
    const writing: Scene = {
      entities: {
        ...base,
        window: win([
          ...beforeSegs,
          seg('reasoning', 80, { role: 'model', tone: 'light', fill: { flow: 'think', pieces: 16 } }),
          seg('answer', 20, { role: 'model', fill: { flow: 'say', pieces: 4 } }),
        ]),
      },
      links: { write: { from: 'model', to: 'window', toAnchor: { segment: 'reasoning' }, over: 40 } },
      flows: [
        { id: 'think', route: ['write'], kind: 'token', mode: 'burst', count: 16, gap: 30 },
        { id: 'say', route: ['write'], kind: 'token', mode: 'burst', count: 4, gap: 30, after: 'think' },
      ],
    }
    const q = { ...props, fitScenes: [before, writing] }
    const moving = render(<Stage scene={writing} {...q} />)
    const part = (c: HTMLElement, id: string) => c.querySelector(`.layer-things .entity-motion [data-segment="${id}"]`)!
    expect(part(moving.container, 'reasoning').getAttribute('data-filled')).toBe('0')
    expect(part(moving.container, 'answer').getAttribute('data-filled')).toBe('0')
    expect(part(moving.container, 'reasoning').querySelector('.strip-empty')).not.toBeNull()
    // 이 구간은 빈 칸과 달리 범례에 그대로 들어간다
    expect(moving.container.querySelector('[data-legend="window"]')?.textContent).toContain('reasoning80')
    const still = render(<Stage scene={writing} {...q} reducedMotion />)
    expect(part(still.container, 'reasoning').getAttribute('data-filled')).toBe('16')
    expect(part(still.container, 'answer').getAttribute('data-filled')).toBe('4')
    expect(part(still.container, 'reasoning').querySelector('.strip-fill-piece .is-light')).not.toBeNull()
    expect(part(still.container, 'answer').querySelector('.strip-fill-piece .is-light')).toBeNull()
  })

  it('빈 칸에는 옅은 윗면·앞면이 깔린다(앞 이름표의 옆면을 덮어 마지막 이름표도 같은 크기로 읽힌다)', () => {
    const { container } = render(<Stage scene={before} {...p} />)
    const face = container.querySelector('.layer-things .entity-motion [data-segment="empty"] .strip-empty-face')!
    expect(face.getAttribute('class')).toContain('ramp-model')
    expect(face.querySelector('.strip-empty-top')).not.toBeNull()
    expect(face.querySelector('.strip-empty-front')).not.toBeNull()
  })
})

describe('Stage: 부탁에서 빠진 정보의 빈 칸(10강)', () => {
  const seg = (id: string, size: number, over: object = {}) => ({ id, label: T(id, id), size, role: 'user' as const, ...over })
  const gap = (id: string) => seg(id, 0, { empty: true })
  const win = (segments: ReturnType<typeof seg>[]): Scene['entities'][string] => ({
    kind: 'strip',
    tagged: true,
    segments,
    width: 300,
    at: { wide: [10, -10], tall: [-110, -66] },
    legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
  })
  const open: Scene = { entities: { ...base, window: win([seg('ask', 9), gap('facts'), gap('goal')]) }, links: {}, flows: [] }
  const filled: Scene = { entities: { ...base, window: win([seg('ask', 9), seg('facts', 24, { tone: 'light' }), gap('goal')]) }, links: {}, flows: [] }
  const p = { ...props, fitScenes: [open, filled] }

  it('범례 맨 끝에 빠진 정보 한 줄이 온다: 점선 색 표시 + "빠진 정보 받지 못함"(값은 고정폭이 아닌 본문 글꼴)', () => {
    const { container } = render(<Stage scene={open} {...p} />)
    const legend = container.querySelector('[data-legend="window"]')!
    expect(legend.textContent).toContain('빠진 정보받지 못함')
    expect(legend.querySelectorAll('.swatch-gap')).toHaveLength(1)
    const values = [...legend.querySelectorAll('.legend-label tspan')]
    expect(values.at(-1)!.getAttribute('class')).not.toContain('mono')
    expect(values[0].getAttribute('class')).toContain('mono')
  })

  it('단계가 바뀌며 빈 칸이 실제 구간이 되면 점선 윤곽 위에 그 구간이 불투명도로 나타나고, 옛 모양에는 그 빈 칸이 없다', () => {
    const { container, rerender } = render(<Stage scene={open} {...p} />)
    rerender(<Stage scene={filled} {...p} />)
    const facts = container.querySelector('.layer-things .entity-motion [data-segment="facts"]')!
    expect(facts.querySelector('.strip-empty')).not.toBeNull()
    expect(facts.querySelector('.strip-fill-piece .is-light')).not.toBeNull()
    // 아직 채워지지 않은 다른 빈 칸은 그대로다
    expect(container.querySelector('.layer-things .entity-motion [data-segment="goal"] .strip-fill-piece')).toBeNull()
    expect(container.querySelector('.thing-crossfade [data-segment="facts"]')).toBeNull()
    expect(container.querySelector('.thing-crossfade [data-segment="goal"]')).not.toBeNull()
  })

  it('바로 들어온 단계(앞 모양 없음)나 구간이 다시 빈 칸이 될 때는 채움 움직임이 없다', () => {
    const direct = render(<Stage scene={filled} {...p} />)
    expect(direct.container.querySelector('[data-segment="facts"] .strip-fill-piece')).toBeNull()
    expect(direct.container.querySelector('[data-segment="facts"] .strip-empty')).toBeNull()
    const back = render(<Stage scene={filled} {...p} />)
    back.rerender(<Stage scene={open} {...p} />)
    expect(back.container.querySelector('.layer-things .entity-motion .strip-fill-piece')).toBeNull()
  })
})

describe('Stage: 들고 나는 예시 구간(11강)', () => {
  const seg = (id: string, size: number, over: object = {}) => ({ id, label: T(id, id), size, role: 'user' as const, ...over })
  const ex = (id: string) => seg(id, 50, { role: 'data' as const, fadeIn: true })
  const win = (segments: ReturnType<typeof seg>[]): Scene['entities'][string] => ({
    kind: 'strip',
    tagged: true,
    segments,
    width: 300,
    at: { wide: [10, -10], tall: [-110, -66] },
    legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
  })
  const none: Scene = { entities: { ...base, window: win([seg('format', 30), seg('info', 30, { tone: 'light' })]) }, links: {}, flows: [] }
  const one: Scene = { entities: { ...base, window: win([seg('format', 30), ex('ex-1'), seg('info', 30, { tone: 'light' })]) }, links: {}, flows: [] }
  const two: Scene = { entities: { ...base, window: win([seg('format', 30), ex('ex-1'), ex('ex-2'), seg('info', 30, { tone: 'light' })]) }, links: {}, flows: [] }
  const p = { ...props, fitScenes: [none, one, two] }
  const inMotion = (c: HTMLElement, id: string) => c.querySelector(`.layer-things .entity-motion [data-segment="${id}"]`)

  it('앞 모양에 없던 fadeIn 구간은 불투명도로 나타나고(빈 칸 윤곽 없이), 이미 있던 구간은 그대로 옮겨 간다', () => {
    const { container, rerender } = render(<Stage scene={none} {...p} />)
    rerender(<Stage scene={two} {...p} />)
    for (const id of ['ex-1', 'ex-2']) {
      const g = inMotion(container, id)!
      expect(g.closest('.strip-fill-piece') ?? g.querySelector('.strip-fill-piece')).not.toBeNull()
      expect(g.querySelector('.strip-empty')).toBeNull()
    }
    expect(inMotion(container, 'info')!.closest('.strip-fill-piece')).toBeNull()
    expect(inMotion(container, 'info')!.getAttribute('class')).toContain('move-slide')
    // 미끄러지는 구간은 옛 모양에 두 번 보이지 않는다
    expect(container.querySelector('.thing-crossfade [data-segment="info"]')).toBeNull()
    // 자리가 같은 구간(형식)은 움직이지 않는다
    expect(inMotion(container, 'format')!.getAttribute('class')).toBe('strip-part')
  })

  it('이미 있던 fadeIn 구간은 다시 나타나지 않고, 처음 그린 띠(앞 모양 없음)도 그대로다', () => {
    const { container, rerender } = render(<Stage scene={one} {...p} />)
    expect(container.querySelector('.layer-things .entity-motion .strip-fill-piece')).toBeNull()
    rerender(<Stage scene={two} {...p} />)
    expect(inMotion(container, 'ex-1')!.closest('.strip-fill-piece')).toBeNull()
    expect(inMotion(container, 'ex-2')!.closest('.strip-fill-piece')).not.toBeNull()
  })

  it('빠지는 구간은 옛 모양(겹쳐 사라짐)에만 있다', () => {
    const { container, rerender } = render(<Stage scene={two} {...p} />)
    rerender(<Stage scene={none} {...p} />)
    expect(inMotion(container, 'ex-1')).toBeNull()
    expect(container.querySelector('.thing-crossfade [data-segment="ex-1"]')).not.toBeNull()
  })
})

describe('Stage: 3강', () => {
  it('live의 시작 단어 수는 언어마다 다를 수 있다(이미 쓴 앞부분)', () => {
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

  it('뽑기: 동작 줄이기를 켜면 띠가 고른 줄에 멈춘 그림으로 있다', () => {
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

describe('Stage: 12강', () => {
  it('live는 여러 흐름을 셀 수 있다. 닿기 전에는 쓰는 중("…")이고, 동작 줄이기를 켜면 글 전부가 보인다', () => {
    const scene: Scene = {
      entities: {
        ...base,
        say: { kind: 'bubble', from: 'ai', text: T('풀이 한 줄\n답 한 줄', 'One line of steps\nOne line of answer'), live: { flow: ['think', 'say'], from: 0, over: 20 }, at: { wide: [0.2, 4], tall: [0.1, 7] } },
      },
      links: A.links,
      flows: A.flows,
    }
    const moving = render(<Stage scene={scene} {...props} fitScenes={[scene]} />)
    expect(moving.container.querySelector('[data-entity="say"]')?.textContent).not.toContain('답 한 줄')
    expect(moving.container.querySelector('[data-entity="say"]')?.textContent).toContain('…')
    const still = render(<Stage scene={scene} {...props} fitScenes={[scene]} reducedMotion lang="en" />)
    expect(still.container.querySelector('[data-entity="say"]')?.textContent).toContain('One line of answer')
  })
})

describe('Stage: 늦게 들어오는 카드와 멈춤', () => {
  const late: Scene = {
    entities: { ...base, note: { kind: 'bubble', from: 'ai', text: T('네', 'Yes'), at: { wide: [0.2, 4], tall: [0.1, 7] }, enterDelay: 3000 } },
    links: {},
    flows: [],
  }
  const motionOf = (c: HTMLElement) => c.querySelector('[data-entity="note"] > .entity-motion')!

  it('멈추면 늦게 들어오는 카드의 지연 시간도 멈추고(is-paused), 다시 재생하면 이어서 기다린다', () => {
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

describe('Stage: 16강', () => {
  // 정해 둔 글(live.whole)은 단어 단위로 늘리지 않고, 흐름이 다 닿기 전에는 감춘다(자리는 글 전부로 잡는다)
  const preset: Scene = {
    entities: {
      ...base,
      say: { kind: 'bubble', from: 'ai', text: T('상담원을 연결해 드릴게요.', "I'll connect you to our support team."), live: { flow: 'w', from: 0, whole: true }, at: { wide: [0.2, 4], tall: [0.1, 7] } },
    },
    links: A.links,
    flows: A.flows,
  }
  const bubbleOf = (c: HTMLElement) => c.querySelector('[data-entity="say"] .card-bubble')!

  it('live.whole 말풍선은 흐름이 닿기 전에 감춰져(is-waiting) 있지만 글은 처음부터 전부다', () => {
    const { container } = render(<Stage scene={preset} {...props} fitScenes={[preset]} />)
    expect(bubbleOf(container).classList.contains('is-whole')).toBe(true)
    expect(bubbleOf(container).classList.contains('is-waiting')).toBe(true)
    expect(container.querySelector('[data-entity="say"]')?.textContent).toContain('상담원을 연결해 드릴게요.')
    expect(container.querySelector('[data-entity="say"]')?.textContent).not.toContain('…')
  })

  it('동작 줄이기를 켜면 live.whole 말풍선은 처음부터 보인다', () => {
    const { container } = render(<Stage scene={preset} {...props} fitScenes={[preset]} reducedMotion lang="en" />)
    expect(bubbleOf(container).classList.contains('is-waiting')).toBe(false)
    expect(container.querySelector('[data-entity="say"]')?.textContent).toContain('support team')
  })

  // "실행 안 함" 표시(markAfterFill)는 그 구간의 도구 호출 쓰기 흐름이 다 닿기 전에는 감춰 두고(is-waiting), 동작 줄이기를 켜면 처음부터 보인다
  const stopped: Scene = {
    entities: {
      ...base,
      window: {
        kind: 'strip',
        segments: [
          { id: 'notes', label: T('안내', 'Notes'), size: 200, role: 'system' },
          { id: 'call', label: T('도구 호출', 'Tool call'), size: 20, role: 'model', fill: { flow: 'w', pieces: 4 }, mark: T('실행 안 함', 'Not run'), markAfterFill: true },
          { id: 'plain', label: T('질문', 'Question'), size: 20, role: 'user', mark: T('앞', 'Before') },
        ],
        width: 400,
        at: { wide: [10, -10], tall: [-110, -66] },
        legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
      },
    },
    links: { w: { from: 'model', to: 'window', toAnchor: { segment: 'call' }, over: 40 } },
    flows: [{ id: 'w', route: ['w'], kind: 'token', mode: 'burst', count: 4, gap: 30 }],
  }
  const markOf = (c: HTMLElement, seg: string) => c.querySelector(`[data-mark="window:${seg}"]`)!

  it('markAfterFill 표시는 채우기 흐름이 닿기 전에 감춰져(is-waiting) 있고, 다른 표시와 동작 줄이기를 켠 화면에서는 그대로 보인다', () => {
    const moving = render(<Stage scene={stopped} {...props} fitScenes={[stopped]} />)
    expect(markOf(moving.container, 'call').classList.contains('mark-after-fill')).toBe(true)
    expect(markOf(moving.container, 'call').classList.contains('is-waiting')).toBe(true)
    expect(markOf(moving.container, 'plain').classList.contains('mark-after-fill')).toBe(false)
    expect(markOf(moving.container, 'plain').classList.contains('is-waiting')).toBe(false)
    const still = render(<Stage scene={stopped} {...props} fitScenes={[stopped]} reducedMotion />)
    expect(markOf(still.container, 'call').classList.contains('is-waiting')).toBe(false)
    expect(markOf(still.container, 'call').textContent).toBe('실행 안 함')
  })

  // 가린 구간(17강, maskAfter)은 질문 흐름이 다 닿기 전에는 빗금과 표시를 감춘다(is-waiting). 그 흐름의 선이 이 배치에 없으면(휴대폰이 넓은 배치에만 있을 때)
  // 다 지나간 것으로 보고 처음부터 보인다. 동작 줄이기를 켜도 처음부터 보인다
  const masking = (phoneOnly?: 'wide' | 'tall'): Scene => ({
    entities: {
      ...base,
      phone: { ...(base.phone as Extract<Scene['entities'][string], { kind: 'device' }>), ...(phoneOnly ? { only: phoneOnly } : {}) },
      window: {
        kind: 'strip',
        tagged: true,
        segments: [
          { id: 'question', label: T('질문', 'Question'), size: 30, role: 'user' },
          { id: 'phone', label: T('가린 번호', 'Masked number'), size: 3, role: 'user', masked: true, maskAfter: 'ask', mark: T('[전화번호]', '[phone number]') },
          { id: 'card', label: T('가린 번호', 'Masked number'), size: 3, role: 'user', masked: true },
        ],
        width: 400,
        at: { wide: [10, -10], tall: [-110, -66] },
        legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
      },
    },
    links: { ask: { from: 'phone', to: 'window', fromAnchor: 'top', toAnchor: { segment: 'question' } } },
    flows: [{ id: 'ask', route: ['ask'], kind: 'prompt', mode: 'burst', count: 4, gap: 12 }],
  })
  const maskOf = (c: HTMLElement, seg: string) => c.querySelector(`[data-mask="window:${seg}"]`)

  it('maskAfter 구간의 빗금과 표시는 그 흐름이 다 닿기 전에 감춰진다. maskAfter가 없는 가린 구간이나 동작 줄이기를 켠 화면에서는 처음부터 보인다', () => {
    const s = masking()
    const moving = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    expect(maskOf(moving.container, 'phone')!.classList.contains('is-waiting')).toBe(true)
    expect(markOf(moving.container, 'phone').classList.contains('is-waiting')).toBe(true)
    expect(maskOf(moving.container, 'card')!.classList.contains('is-waiting')).toBe(false)
    expect(maskOf(moving.container, 'question')).toBeNull()
    const still = render(<Stage scene={s} {...props} fitScenes={[s]} reducedMotion />)
    expect(maskOf(still.container, 'phone')!.classList.contains('is-waiting')).toBe(false)
    expect(markOf(still.container, 'phone').classList.contains('is-waiting')).toBe(false)
  })

  it('maskAfter의 흐름이 이 배치에 그려지지 않으면(선이 없다) 처음부터 보인다', () => {
    const s = masking('tall')
    const { container } = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    expect(maskOf(container, 'phone')!.classList.contains('is-waiting')).toBe(false)
    expect(markOf(container, 'phone').classList.contains('is-waiting')).toBe(false)
  })

  // 표시가 기다리는 흐름(18강 markAfter). "확인 대기"는 도구 호출을 다 쓴 뒤가 아니라 확인 묶음이 상담원에게 닿은 뒤에 나타난다.
  // 확인 선이 이 배치에 없으면(상담원이 넓은 배치에만 있을 때) 채우기만 기다린다
  const awaiting = (staffOnly?: 'wide' | 'tall'): Scene => ({
    entities: {
      ...stopped.entities,
      staff: { kind: 'card', icon: 'user', label: T('상담원', 'Support team'), role: 'system', at: { wide: [250, -100], tall: [160, 200] }, ...(staffOnly ? { only: staffOnly } : {}) },
      window: {
        ...(stopped.entities.window as Extract<Scene['entities'][string], { kind: 'strip' }>),
        segments: [
          { id: 'notes', label: T('안내', 'Notes'), size: 200, role: 'system' },
          { id: 'call', label: T('도구 호출', 'Tool call'), size: 20, role: 'model', fill: { flow: 'w', pieces: 4 }, mark: T('확인 대기', 'Awaiting OK'), markAfterFill: true, markAfter: 'c' },
        ],
      },
    },
    links: { ...stopped.links, c: { from: 'window', to: 'staff', fromAnchor: { segment: 'call' }, over: 40 } },
    flows: [...stopped.flows, { id: 'c', route: ['c'], kind: 'call', mode: 'burst', count: 1, after: 'w' }],
  })

  it('markAfter 표시는 처음에 감춰져 있고(is-waiting), 동작 줄이기를 켜면 처음부터 보인다', () => {
    const s = awaiting()
    const moving = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    expect(markOf(moving.container, 'call').classList.contains('mark-after-fill')).toBe(true)
    expect(markOf(moving.container, 'call').classList.contains('is-waiting')).toBe(true)
    const still = render(<Stage scene={s} {...props} fitScenes={[s]} reducedMotion />)
    expect(markOf(still.container, 'call').classList.contains('is-waiting')).toBe(false)
  })

  it('markAfter만 있고 그 흐름의 선이 그려지지 않으면 처음부터 보인다', () => {
    const s = awaiting('tall')
    const segs = (s.entities.window as Extract<Scene['entities'][string], { kind: 'strip' }>).segments
    segs[1] = { ...segs[1], markAfterFill: undefined, fill: undefined }
    const { container } = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    expect(markOf(container, 'call').classList.contains('is-waiting')).toBe(false)
  })

  it('눈 가림 아이콘(가린 항목 칩)이 그려진다', () => {
    const { container } = render(
      <svg>
        <StageIcon name="hide" x={0} y={0} />
      </svg>,
    )
    expect(container.querySelectorAll('path').length).toBe(STAGE_ICON_PATHS.hide.length)
  })

  it('깃발 아이콘(끝남 칩)이 그려진다', () => {
    const { container } = render(
      <svg>
        <StageIcon name="flag" x={0} y={0} />
      </svg>,
    )
    expect(container.querySelectorAll('path').length).toBe(STAGE_ICON_PATHS.flag.length)
  })
})
