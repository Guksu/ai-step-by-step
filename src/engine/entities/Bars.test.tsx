import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { measureCard } from '../measure'
import type { BarsEntity, BarsEntity as B } from '../types'
import { Bars } from './Bars'

const T = (ko: string, en: string) => ({ ko, en })
const at = { wide: [8, 3] as [number, number], tall: [0.1, 7] as [number, number] }
const plain: BarsEntity = {
  kind: 'bars',
  title: T('다음 토큰 후보', 'Next token options'),
  items: [
    { label: T('받은', 'You'), p: 0.46 },
    { label: T('상품', 'Yes'), p: 0.18 },
  ],
  picked: 0,
  at,
}
const rich = (over: Partial<B> = {}): BarsEntity => ({
  kind: 'bars',
  size: 'large',
  scale: 'whole',
  title: T('숫자 자리 후보', 'Number options'),
  items: [
    { label: T('7', '7'), p: 0.97, text: T('97%', '97%') },
    { label: T('14', '14'), p: 0.015, text: T('1.5%', '1.5%'), cut: true },
    { label: T('3', '3'), p: 0.01, text: T('1%', '1%'), cut: true },
  ],
  picks: [{ index: 0, spin: true }],
  at,
  ...over,
})
const body = (e: BarsEntity, mode: 'wide' | 'tall' = 'wide') => {
  const b = measureCard({ entity: e, lang: 'ko', mode, maxWidth: 400, stageWidth: mode === 'wide' ? 822 : 356 })
  if (b.kind !== 'bars') throw new Error('bars')
  return b
}

describe('후보 막대: 1·2강의 형태는 그대로, 3강의 형태(rich)는 따로', () => {
  it('1·2강의 카드는 rich가 아니다(예전 치수와 요소 그대로)', () => {
    const b = body(plain)
    expect(b.rich).toBeUndefined()
    const { container } = render(<svg><Bars entity={plain} body={b} lang="ko" /></svg>)
    expect(container.querySelector('.card-bars.is-rich')).toBeNull()
    expect(container.querySelectorAll('.bar')).toHaveLength(2)
    expect(container.querySelector('.bar.is-picked .bar-pct')?.textContent).toBe('46%')
  })

  it('scale whole: 막대 길이는 실제 비율이고(100%가 꽉 찬다), 0이면 길이도 0이다', () => {
    const e = rich({ items: [{ label: T('a', 'a'), p: 0.5 }, { label: T('b', 'b'), p: 0 }], picks: undefined })
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    const scales = [...container.querySelectorAll('.bar-fill:not(.bar-fill-strong)')].map((el) => Number(el.getAttribute('data-scale')))
    expect(scales).toEqual([0.5, 0])
  })

  it('글자 값(text)을 % 대신 쓰고, 잘린 후보에는 "빠짐"과 선이 있다', () => {
    const e = rich()
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    expect([...container.querySelectorAll('.bar-pct.bar-text-plain')].map((t) => t.textContent)).toEqual(['97%', '1.5%', '1%'])
    expect(container.querySelectorAll('.bar.is-cut')).toHaveLength(2)
    expect([...container.querySelectorAll('.bar-note')].map((t) => t.textContent)).toEqual(['빠짐', '빠짐'])
    expect(container.querySelector('.bar-cutline')).not.toBeNull()
  })

  it('뽑기 띠의 자리는 고른 줄이다(CSS 자리와 멈춘 자리가 같다). 오가다 멈추는 띠의 줄은 멈춘 뒤에 짙어진다(--land)', () => {
    const e = rich({ picks: [{ index: 1, spin: true }], items: rich().items.map((it) => ({ ...it, cut: undefined })) })
    const b = body(e)
    const { container } = render(<svg><Bars entity={e} body={b} lang="ko" /></svg>)
    const band = container.querySelector('.pick-band') as SVGGElement
    expect(band.style.transform).toBe(`translateY(${b.rowH}px)`)
    const landing = container.querySelector('.bar.is-landing') as SVGGElement
    expect(landing.getAttribute('data-bar')).toBe('1')
    expect(landing.style.getPropertyValue('--land')).toBe('1560ms')
  })

  it('동작 줄이기를 켜면 띠는 고른 줄에 그대로 있고, 그 줄은 처음부터 짙다(--land 없음)', () => {
    const e = rich({ picks: [{ index: 1, spin: true }] })
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" reducedMotion /></svg>)
    expect(container.querySelector('.bar.is-landing')).toBeNull()
    expect(container.querySelector('.bar.is-picked')?.getAttribute('data-bar')).toBe('1')
  })

  it('누구의 뽑기인지(A·B) 동그라미로 표시하고, 그 자리만큼 카드가 넓어진다', () => {
    const without = body(rich({ picks: [{ index: 0 }] }))
    const withWho = body(rich({ picks: [{ index: 0, who: T('A', 'A') }] }))
    expect(withWho.w).toBeGreaterThanOrEqual(without.w)
    const e = rich({ picks: [{ index: 0, who: T('A', 'A') }, { index: 1, who: T('B', 'B') }] })
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    expect([...container.querySelectorAll('.pick-badge-text')].map((t) => t.textContent)).toEqual(['A', 'B'])
  })

  it('집계표(ticks): 채운 부분만 열 칸으로 나눈다. 46번은 구분선이 4개, 0번은 구분선 없이 빈 칸이다', () => {
    const e = rich({
      size: undefined,
      ticks: 10,
      picks: undefined,
      items: [
        { label: T('받은', 'You'), p: 0.46, text: T('46번', '46×') },
        { label: T('상품', 'Yes'), p: 0, text: T('0번', '0×') },
      ],
    })
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    const rows = container.querySelectorAll('.bar')
    expect(rows[0].querySelectorAll('.bar-tick')).toHaveLength(4)
    expect(rows[1].querySelectorAll('.bar-tick')).toHaveLength(0)
  })

  it('100%가 꽉 차는 막대의 최소 길이는 1px이라, 좁은 카드(막대 36px)에서도 5%와 3%, 4%와 2.5%가 구별된다', () => {
    const e = rich({ picks: undefined, items: [0.05, 0.03, 0.04, 0.025, 0.001].map((p, i) => ({ label: T(`${i}`, `${i}`), p })) })
    const b = body(e, 'tall')
    const { container } = render(<svg><Bars entity={e} body={b} lang="ko" /></svg>)
    const px = [...container.querySelectorAll('.bar-fill:not(.bar-fill-strong)')].map((el) => Number(el.getAttribute('data-scale')) * b.barW)
    expect(px[0]).toBeGreaterThan(px[1] + 0.5)
    expect(px[2]).toBeGreaterThan(px[3] + 0.3)
    expect(px[4]).toBeCloseTo(1, 2)
  })

  it('기준 눈금(ref)과 틀린 후보(tone bad)', () => {
    const e = rich({ picks: undefined, items: [{ label: T('7', '7'), p: 0.88, ref: 0.97 }, { label: T('14', '14'), p: 0.055, tone: 'bad' }] })
    const b = body(e)
    const { container } = render(<svg><Bars entity={e} body={b} lang="ko" /></svg>)
    expect(container.querySelector('.bar-ref')?.getAttribute('data-ref')).toBe('0.970')
    expect(container.querySelectorAll('.bar.is-bad')).toHaveLength(1)
  })

  it('큰 카드는 값 칸과 맨 오른쪽 칸을 늘 비워 두므로, 뽑기 띠나 100%가 있어도 없어도 폭이 같다', () => {
    const a = body(rich({ picks: undefined, items: [{ label: T('받은', 'You'), p: 0.46, text: T('46%', '46%') }] }))
    const c = body(rich({ picks: [{ index: 0, who: T('A', 'A') }], items: [{ label: T('받은', 'You'), p: 1, text: T('100%', '100%') }] }))
    expect(a.w).toBe(c.w)
  })

  it('좁은 배치의 큰 카드는 무대의 반쯤이다(옆 칸에 집계표·말풍선이 나란히 놓인다)', () => {
    expect(body(rich({ cut: undefined } as Partial<B>), 'tall').w).toBeLessThanOrEqual(185)
  })
})

describe('뽑기 움직임: 남은 줄만 지나고, 멈춤을 따른다', () => {
  const calls: { frames: Keyframe[]; anim: { pause: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn> } }[] = []
  beforeEach(() => {
    calls.length = 0
    ;(Element.prototype as unknown as { animate: unknown }).animate = function animate(frames: Keyframe[]) {
      const anim = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn(), playState: 'running' }
      anim.pause.mockImplementation(() => {
        anim.playState = 'paused'
      })
      calls.push({ frames, anim })
      return anim
    }
  })
  afterEach(() => {
    delete (Element.prototype as unknown as { animate?: unknown }).animate
  })

  it('잘라 낸 뒤에는 남은 줄만 지난다. 남은 줄이 하나면 오가지 않고 그 줄에 나타난다(불투명도)', () => {
    const e = rich({ picks: [{ index: 0, spin: true }] })
    render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    expect(calls).toHaveLength(1)
    const ys = new Set(calls[0].frames.map((f) => f.transform))
    expect([...ys]).toEqual(['translateY(0px)'])
    expect(calls[0].frames[0].opacity).toBe(0)
    expect(calls[0].frames.at(-1)!.opacity).toBe(1)
  })

  it('멈춤(paused)이면 움직임도 멈추고, 다시 재생하면 이어 간다', () => {
    const e = rich({ picks: [{ index: 1, spin: true }], items: rich().items.map((it) => ({ ...it, cut: undefined })) })
    const b = body(e)
    const { rerender, container } = render(<svg><Bars entity={e} body={b} lang="ko" paused /></svg>)
    expect(calls[0].anim.pause).toHaveBeenCalled()
    expect(container.querySelector('.card-bars.is-paused')).not.toBeNull()
    rerender(<svg><Bars entity={e} body={b} lang="ko" paused={false} /></svg>)
    expect(calls[0].anim.play).toHaveBeenCalled()
  })

  it('오가는 동안 테두리는 감추고(멈춘 뒤에 나타나는 선이다), 띠 면만 글자 뒤에 둔다', () => {
    const e = rich({ picks: [{ index: 1, spin: true }], items: rich().items.map((it) => ({ ...it, cut: undefined })) })
    const { container } = render(<svg><Bars entity={e} body={body(e)} lang="ko" /></svg>)
    expect(container.querySelector('.pick-band.is-spinning .pick-band-line')).not.toBeNull()
    const order = [...container.querySelectorAll('.pick-band, .bar')].map((el) => el.getAttribute('class')!.split(' ')[0])
    expect(order[0]).toBe('pick-band')
  })
})
