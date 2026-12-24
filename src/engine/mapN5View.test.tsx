// N5 지도 확장을 무대가 그리는지 본다: 질문 점은 마름모, 고리는 판 윗면으로 자른 점선 타원, 칸 구분선과 켠 칸.
// 새 속성이 없는 지도(5·6강)에는 새 요소가 하나도 없다
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import css from '../styles/stage.css?raw'
import { Stage } from './Stage'
import type { MapEntity, Scene } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const map = (over: Partial<MapEntity> = {}): MapEntity => ({
  kind: 'map',
  label: T('청크 지도', 'Chunk map'),
  dots: [
    { id: 'q', label: T('질문', 'Question'), x: 5, y: 5 },
    { id: 'c1', label: T('청크 1', 'Chunk 1'), x: 6, y: 5.6 },
    { id: 'c2', label: T('청크 2', 'Chunk 2'), x: 3.8, y: 4.2 },
    { id: 'f1', x: 1, y: 2 },
    { id: 'f2', x: 8, y: 8.5 },
  ],
  domain: { x: [0, 10], y: [0, 10] },
  size: 280,
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})
const scene = (m: MapEntity): Scene => ({ entities: { map: m }, links: {}, flows: [] })
const props = { lang: 'ko' as const, label: '그림', paused: false, replayKey: 0, reducedMotion: true }
const draw = (m: MapEntity) => render(<Stage scene={scene(m)} fitScenes={[scene(m)]} {...props} />).container

describe('N5 지도를 무대에 그린다', () => {
  it('질문 점은 원판이 아니라 마름모(다각형)이고, 이름 없는 점은 글자 없이 그린다', () => {
    const c = draw(map({ query: 'q', near: ['c1'] }))
    const q = c.querySelector('[data-map-dot="q"]')!
    expect(q.getAttribute('data-state')).toBe('query')
    expect(q.querySelectorAll('polygon')).toHaveLength(2)
    expect(q.querySelector('ellipse')).toBeNull()
    expect(c.querySelector('[data-map-dot="f1"] text')).toBeNull()
    expect(c.querySelector('[data-map-dot="c1"] ellipse')).not.toBeNull()
  })

  it('고리는 판 윗면으로 자르고(clipPath), 칸 구분선과 켠 칸을 그린다', () => {
    const c = draw(map({ query: 'q', reach: { from: 'q', to: 'c1' }, regions: { cols: 3, rows: 3, lit: [[1, 1], [2, 1]] } }))
    const ring = c.querySelector('[data-map-ring="q-c1"]')!
    expect(ring.tagName).toBe('ellipse')
    const clip = ring.closest('g')!.getAttribute('clip-path')!
    expect(clip).toMatch(/^url\(#map-clip-map\)$/)
    expect(c.querySelector('#map-clip-map polygon')).not.toBeNull()
    expect(c.querySelectorAll('.map-region-line')).toHaveLength(4)
    expect(c.querySelectorAll('.map-region-lit')).toHaveLength(2)
  })

  it('새 속성이 없는 지도에는 새 요소가 없다', () => {
    const c = draw(map({ dots: map().dots.map((d) => ({ ...d, label: d.label ?? T('점', 'Dot') })) }))
    expect(c.querySelector('.map-ring, .map-regions, .map-dot.is-query')).toBeNull()
  })

  it('고리의 움직임은 transform과 opacity만 쓰고(자라기), 동작 줄이기를 켜면 끈다', () => {
    expect(css).toMatch(/@keyframes ring-in \{[^}]*from \{[^}]*opacity: 0;[^}]*transform: scale/)
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toMatch(/\.map-ring \{[^}]*animation: none/)
  })
})
