// N1 덮개(cache, poison, summary)와 청크 괄호를 무대가 그리는지 본다. 17강 빗금(mask)은 Stage.test.tsx가 확인한다
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Stage } from './Stage'
import { StageDefs } from './entities/Defs'
import type { Scene, StripEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })

const scene = (strip: Partial<StripEntity> = {}): Scene => ({
  entities: {
    phone: { kind: 'device', label: T('고객', 'Customer'), at: { wide: [-150, 200], tall: [0, 160] } },
    window: {
      kind: 'strip',
      tagged: true,
      segments: [
        { id: 'question', label: T('질문', 'Question'), size: 30, role: 'user' },
        { id: 'notes', label: T('안내', 'Notes'), size: 300, role: 'system', overlay: 'cache' },
        { id: 'review', label: T('후기', 'Review'), size: 60, role: 'data', overlay: 'poison', overlayAfter: 'ask', mark: T('숨은 지시', 'Hidden instruction') },
        { id: 'old', label: T('지난 대화', 'Earlier chat'), size: 80, role: 'model', overlay: 'summary' },
      ],
      width: 400,
      at: { wide: [10, -10], tall: [-110, -66] },
      legendAt: { wide: [8, 4.3], tall: [0.1, 0.1] },
      ...strip,
    },
  },
  links: { ask: { from: 'phone', to: 'window', fromAnchor: 'top', toAnchor: { segment: 'question' } } },
  flows: [{ id: 'ask', route: ['ask'], kind: 'prompt', mode: 'burst', count: 4, gap: 12 }],
})
const props = { lang: 'ko' as const, label: '그림', paused: false, replayKey: 0, reducedMotion: false }
const ovOf = (c: HTMLElement, seg: string) => c.querySelector(`[data-mask="window:${seg}"]`)

describe('덮개 무늬 정의', () => {
  it('덮개 무늬(cache, poison, summary)는 쓰는 장면에만 넣는다. 1~18강의 defs는 그대로다', () => {
    const none = render(<svg><StageDefs k={0.6} /></svg>).container
    for (const id of ['iso-cache', 'iso-poison', 'iso-summary']) expect(none.querySelector(`#${id}`)).toBeNull()
    expect(none.querySelector('#iso-mask')).not.toBeNull()
    const some = render(<svg><StageDefs k={0.6} overlays={['poison']} /></svg>).container
    expect(some.querySelector('#iso-poison')).not.toBeNull()
    expect(some.querySelector('#iso-cache')).toBeNull()
  })
})

describe('덮개와 괄호를 무대에 그린다', () => {
  it('덮개 구간은 옅은 면 위에 그 무늬 한 겹(is-ov-*)을 얹고, 무대 defs에 그 무늬가 들어간다', () => {
    const s = scene()
    const { container } = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    expect(ovOf(container, 'notes')!.querySelector('.is-ov-cache')).not.toBeNull()
    expect(ovOf(container, 'review')!.querySelector('.is-ov-poison')).not.toBeNull()
    expect(ovOf(container, 'old')!.querySelector('.is-ov-summary')).not.toBeNull()
    for (const id of ['iso-cache', 'iso-poison', 'iso-summary']) expect(container.querySelector(`#${id}`)).not.toBeNull()
  })

  it('overlayAfter: 그 흐름이 다 닿기 전에는 덮개가 기다리고(is-waiting), 동작 줄이기를 켜면 처음부터 보인다', () => {
    const s = scene()
    const moving = render(<Stage scene={s} {...props} fitScenes={[s]} />).container
    expect(ovOf(moving, 'review')!.classList.contains('is-waiting')).toBe(true)
    expect(ovOf(moving, 'notes')!.classList.contains('is-waiting')).toBe(false)
    const still = render(<Stage scene={s} {...props} fitScenes={[s]} reducedMotion />).container
    expect(ovOf(still, 'review')!.classList.contains('is-waiting')).toBe(false)
  })

  it('청크 괄호: 괄호마다 판 하나와 끝 선 둘을 그리고, 끊긴 자리(bad의 끝)에만 빨간 선과 톱니를 둔다', () => {
    const s = scene({
      spans: [
        { id: 'c1', from: 'question', to: 'notes', toAt: 0.5 },
        { id: 'c2', from: 'notes', to: 'old', fromAt: 0.5, tone: 'bad', row: 1 },
      ],
    })
    const { container } = render(<Stage scene={s} {...props} fitScenes={[s]} />)
    const spans = container.querySelector('[data-spans="window"]')!
    expect(spans.querySelectorAll('.strip-span-bar')).toHaveLength(2)
    expect(spans.querySelectorAll('.strip-span-tick')).toHaveLength(4)
    // 빨간 선은 끊긴 자리(c2의 끝)에만 있다. c2의 시작 선은 c1의 끝과 같은 자리이고 끊긴 자리가 아니라서 보통 선이다
    expect(spans.querySelectorAll('.strip-span-tick.is-bad')).toHaveLength(1)
    expect(spans.querySelectorAll('.strip-span-cut')).toHaveLength(1)
    // 괄호가 없는 띠는 그리지 않는다
    const plain = scene()
    expect(render(<Stage scene={plain} {...props} fitScenes={[plain]} />).container.querySelector('[data-spans]')).toBeNull()
  })
})
