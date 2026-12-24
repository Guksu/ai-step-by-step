// N4 타임라인 그리기: 막대마다 역할 색으로 실제 폭의 사각형을 그리고, 새 막대는 scaleX로 차오르며(차례마다 60ms 늦게),
// 같은 id의 막대가 자리나 폭을 바꾸면 FLIP(앞 자리와 앞 폭의 translateX·scaleX → 변환 없음)으로 옮긴다. 동작 줄이기를 켜면 둘 다 없다
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import css from '../styles/stage.css?raw'
import { Timeline } from './entities/Timeline'
import { measureCard } from './measure'
import type { TimelineEntity, TimelineRow } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const rows = (search: number, write: number, mark?: number): TimelineRow[] => {
  const s1 = 300 + search
  const r1 = s1 + 400
  return [
    { id: 'rewrite', label: T('다듬기', 'Rewrite'), bars: [{ id: 'rewrite', from: 0, to: 300, role: 'user', label: T('300', '300') }] },
    { id: 'search', label: T('검색', 'Search'), bars: [{ id: 'search', from: 300, to: s1, role: 'data', label: T(String(search), String(search)) }] },
    { id: 'read', label: T('읽기', 'Read'), bars: [{ id: 'read', from: s1, to: r1, role: 'model', label: T('400', '400') }] },
    {
      id: 'write',
      label: T('쓰기', 'Write'),
      bars: write ? [{ id: 'write', from: r1, to: r1 + write, role: 'model', label: T(String(write), String(write)) }] : [],
      ...(mark ? { mark: { at: mark, text: T('첫 글자', 'First token') } } : {}),
    },
  ]
}
const tl = (r: TimelineRow[]): TimelineEntity => ({
  kind: 'timeline',
  title: T('질문 하나의 시간 · 밀리초', 'One question · ms'),
  rows: r,
  span: 2500,
  ticks: [0, 1000, 2000].map((at) => ({ at, text: T(at.toLocaleString('en-US'), at.toLocaleString('en-US')) })),
  at: { wide: [0, 0], tall: [0, 0] },
})
const view = (e: TimelineEntity, reducedMotion = false) => {
  const body = measureCard({ entity: e, lang: 'ko', mode: 'wide', maxWidth: 600, stageWidth: 950 })
  if (body.kind !== 'timeline') throw new Error('timeline')
  return (
    <svg>
      <Timeline body={body} reducedMotion={reducedMotion} />
    </svg>
  )
}
const bar = (c: HTMLElement, id: string) => c.querySelector(`[data-tl-bar="${id}"]`) as SVGGElement

describe('타임라인 그리기', () => {
  afterEach(() => vi.restoreAllMocks())

  it('줄마다 이름, 역할 색 막대, 값 글자를 두고, 막대가 없는 줄은 이름만 옅게 그린다', () => {
    const { container } = render(view(tl(rows(350, 0))))
    expect([...container.querySelectorAll('.tl-label')].map((n) => n.textContent)).toEqual(['다듬기', '검색', '읽기', '쓰기'])
    expect(container.querySelectorAll('.tl-label.is-muted')).toHaveLength(1)
    expect(bar(container, 'search').classList.contains('ramp-data')).toBe(true)
    expect(bar(container, 'rewrite').classList.contains('ramp-user')).toBe(true)
    expect(container.querySelector('[data-tl-value="search"]')!.textContent).toBe('350')
    // 멈춘 그림은 실제 폭의 사각형이다(변환 없음)
    expect(bar(container, 'search').style.transform).toBe('')
    expect(Number(bar(container, 'search').querySelector('rect')!.getAttribute('width'))).toBeGreaterThan(20)
    expect([...container.querySelectorAll('.tl-tick-text')].map((n) => n.textContent)).toEqual(['0', '1,000', '2,000'])
  })

  it('처음 그린 막대는 모두 차오른다(scaleX). 쌓기의 지연 시간 뒤에 시작 값의 차례로 60ms씩 늦게 시작한다', () => {
    const { container } = render(view(tl(rows(350, 1200))))
    const delays = ['rewrite', 'search', 'read', 'write'].map((id) => bar(container, id).style.animationDelay)
    expect(delays).toEqual(['calc(var(--build-delay, 0ms) + 0ms)', 'calc(var(--build-delay, 0ms) + 60ms)', 'calc(var(--build-delay, 0ms) + 120ms)', 'calc(var(--build-delay, 0ms) + 180ms)'])
    for (const id of ['rewrite', 'write']) expect(bar(container, id).classList.contains('is-entering')).toBe(true)
    expect(css).toMatch(/\.tl-bar\.is-entering\s*\{[^}]*animation:\s*tl-grow var\(--motion-enter\)/)
    expect(css).toMatch(/@keyframes tl-grow\s*\{\s*from\s*\{[^}]*transform:\s*scaleX\(0\)/)
  })

  it('다음 단계에 새로 들어온 막대만 차오른다(있던 막대는 그대로)', () => {
    const { container, rerender } = render(view(tl(rows(350, 0))))
    rerender(view(tl(rows(350, 1200))))
    expect(bar(container, 'write').classList.contains('is-entering')).toBe(true)
    expect(bar(container, 'write').style.animationDelay).toBe('calc(var(--build-delay, 0ms) + 0ms)')
    expect(bar(container, 'read').classList.contains('is-entering')).toBe(false)
  })

  it('같은 id의 막대가 자리나 폭을 바꾸면 같은 요소가 앞 자리와 앞 폭의 변환에서 풀린다(FLIP, 250ms 전환)', () => {
    const seen: { id: string | null; transform: string }[] = []
    const real = Element.prototype.getBoundingClientRect
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      seen.push({ id: this.getAttribute('data-tl-bar'), transform: (this as SVGGElement).style.transform })
      return real.call(this)
    })
    const { container, rerender } = render(view(tl(rows(350, 1200))))
    const before = bar(container, 'write')
    const x0 = Number(before.dataset.x)
    const w0 = Number(before.dataset.w)
    rerender(view(tl(rows(250, 600))))
    const after = bar(container, 'write')
    expect(after).toBe(before)
    const x1 = Number(after.dataset.x)
    const w1 = Number(after.dataset.w)
    const flip = seen.find((s) => s.id === 'write')!
    const [, dx, sx] = /translateX\((-?[\d.]+)px\) scaleX\(([\d.]+)\)/.exec(flip.transform)!
    expect(Number(dx)).toBeCloseTo(x0 - x1, 0)
    expect(Number(sx)).toBeCloseTo(w0 / w1, 1)
    // 변환을 푼 뒤에는 실제 폭이다(변환 없음). 전환은 transform 하나다
    expect(after.style.transform).toBe('')
    expect(after.classList.contains('is-entering')).toBe(false)
    expect(css).toMatch(/\.tl-bar\s*\{[^}]*transition:\s*transform var\(--motion-base\)/)
    // 바뀌지 않은 막대(다듬기)는 옮기지 않는다
    expect(seen.some((s) => s.id === 'rewrite')).toBe(false)
  })

  it('동작 줄이기를 켜면 차오르는 지연 시간도 FLIP도 없고(다 찬 막대), CSS도 움직임을 끈다', () => {
    const seen: string[] = []
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      seen.push(this.getAttribute('data-tl-bar') ?? '')
      return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) }
    })
    const { container, rerender } = render(view(tl(rows(350, 1200)), true))
    expect(bar(container, 'write').style.animationDelay).toBe('')
    rerender(view(tl(rows(250, 600)), true))
    expect(seen.filter((s) => s === 'write')).toEqual([])
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/\.tl-bar,\s*\.tl-bar\.is-entering,[^{]*\{\s*animation:\s*none;\s*transition:\s*none;/)
  })

  it('표시는 세로 점선과 글자다(쓰기 줄의 "첫 글자"는 막대 왼쪽)', () => {
    const { container } = render(view(tl(rows(350, 1200, 1050))))
    const mark = container.querySelector('[data-tl-mark="write"]')!
    expect(mark.querySelector('.tl-mark-line')).not.toBeNull()
    const text = mark.querySelector('.tl-mark-text')!
    expect(text.textContent).toBe('첫 글자')
    expect(text.getAttribute('text-anchor')).toBe('end')
  })
})
