// N3 순위 막대 그리기: 줄은 id로 이어지고(같은 id면 같은 요소라 다시 그려지지 않는다), 자리는 transform으로만 옮긴다.
// 나가는 줄은 잠깐 남아 사라지고, 동작 줄이기를 켜도 "↑2" 글자는 정지 글자로 남는다
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import css from '../styles/stage.css?raw'
import { Bars } from './entities/Bars'
import { measureCard } from './measure'
import type { BarItem, BarsEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const item = (id: string, p: number, over: Partial<BarItem> = {}): BarItem => ({ id, label: T(`청크 ${id}`, `Chunk ${id}`), p, text: T(p.toFixed(2), p.toFixed(2)), ...over })
const list = (ids: string[], over: Partial<BarsEntity> = {}): BarsEntity => ({
  kind: 'bars',
  title: T('다시 줄 세움', 'Reranked'),
  numbered: true,
  items: ids.map((id, i) => item(id, 0.9 - i * 0.1)),
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})
const view = (e: BarsEntity, { reducedMotion = false, mode = 'wide' as 'wide' | 'tall' } = {}) => {
  const body = measureCard({ entity: e, lang: 'ko', mode, maxWidth: 600, stageWidth: mode === 'wide' ? 950 : 356, compact: mode === 'tall' })
  if (body.kind !== 'bars') throw new Error('bars')
  return <svg><Bars entity={e} body={body} lang="ko" reducedMotion={reducedMotion} /></svg>
}
const rowOf = (c: HTMLElement, id: string) => c.querySelector(`[data-rank-row="${id}"]`) as SVGGElement | null

describe('순위 막대 그리기', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('줄마다 번호, 이름, 값을 두고, 막대는 scaleX로 그린다(넓은 배치)', () => {
    const { container } = render(view(list(['a', 'b', 'c'])))
    expect(container.querySelector('.card-bars.is-ranked')).not.toBeNull()
    expect([...container.querySelectorAll('.rank-num')].map((n) => n.textContent)).toEqual(['1', '2', '3'])
    expect(rowOf(container, 'b')!.querySelector('.bar-label')!.textContent).toBe('청크 b')
    expect((rowOf(container, 'a')!.querySelector('.bar-fill') as SVGElement).style.transform).toMatch(/scaleX/)
  })

  it('자리가 바뀐 줄은 같은 요소에서 translateY만 바뀐다(다시 그려지지 않는다)', () => {
    const { container, rerender } = render(view(list(['a', 'b', 'c'])))
    const before = rowOf(container, 'c')!
    expect(before.style.transform).toMatch(/translateY\(\d+(\.\d+)?px\)/)
    const y0 = before.style.transform
    rerender(view(list(['c', 'a', 'b'], { items: ['c', 'a', 'b'].map((id, i) => item(id, 0.9 - i * 0.1, id === 'c' ? { was: 3 } : {})) })))
    const after = rowOf(container, 'c')!
    expect(after).toBe(before)
    expect(after.style.transform).not.toBe(y0)
    expect(after.style.transform).toBe('translateY(0px)')
    // 움직임은 transform 전환 하나다(레이아웃 속성 없음)
    expect(css).toMatch(/\.rank-row,\s*\.rank-cut\s*\{[^}]*transition:\s*transform var\(--motion-enter\)/)
    // 순위 차이 글자
    expect(after.querySelector('.rank-delta')!.textContent).toBe('↑2')
  })

  it('나간 줄은 250ms 동안 앞 자리에서 사라지고(불투명도), 들어온 줄은 불투명도로 나타난다', () => {
    const { container, rerender } = render(view(list(['a', 'b', 'c'])))
    rerender(view(list(['a', 'b', 'd'])))
    const gone = container.querySelector('[data-rank-leaving="c"]')
    expect(gone).not.toBeNull()
    expect(gone!.classList.contains('is-exiting')).toBe(true)
    expect(rowOf(container, 'd')!.classList.contains('is-entering')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(260)
    })
    expect(container.querySelector('[data-rank-leaving="c"]')).toBeNull()
  })

  it('동작 줄이기를 켜면 옮기는 전환을 끄고(CSS), 순위 차이 글자는 그대로 남긴다', () => {
    const e = list(['c', 'a'], { items: [item('c', 0.9, { was: 3 }), item('a', 0.8, { was: 1 })] })
    const { container } = render(view(e, { reducedMotion: true }))
    expect(rowOf(container, 'c')!.querySelector('.rank-delta')!.textContent).toBe('↑2')
    expect(rowOf(container, 'a')!.querySelector('.rank-delta')!.textContent).toBe('↓1')
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/\.rank-row[^{]*\{[^}]*transition:\s*none/)
  })

  it('잘라 내는 선, "외 n", 태그, 맞음 표시', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id, i) =>
      item(id, 0.9 - i * 0.1, { tags: [{ text: T('뜻', 'Meaning'), role: 'model' }], ...(i === 1 ? { mark: 'hit' as const } : {}), ...(i === 6 ? { mark: 'miss' as const } : {}) }),
    )
    const e = list([], { items, cutAfter: 3 })
    const { container } = render(view(e, { mode: 'tall' }))
    expect(container.querySelector('.rank-cut-text')!.textContent).toBe('여기까지 가져옴')
    expect(container.querySelector('.rank-more')!.textContent).toBe('외 2')
    expect(container.querySelectorAll('[data-rank-row]')).toHaveLength(5)
    // 좁은 배치에는 막대가 없고 태그가 한 글자다
    expect(container.querySelector('.bar-fill')).toBeNull()
    expect(container.querySelector('.rank-tag.ramp-model text')!.textContent).toBe('뜻')
    expect(rowOf(container, 'b')!.querySelector('.result-icon--grounded')).not.toBeNull()
  })
})
