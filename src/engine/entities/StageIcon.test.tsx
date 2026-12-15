import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { IconName } from '../types'
import { STAGE_ICON_PATHS, StageIcon } from './StageIcon'

// 만드는 사람 길의 칩·카드 아이콘(docs/builder-engine.md N10)
const BUILDER_ICONS: IconName[] = [
  'scissors',
  'merge',
  'sort',
  'plug',
  'shrink',
  'network',
  'gauge',
  'zap',
  'signpost',
  'gate',
  'retry',
  'trace',
  'shield',
  'key',
  'coins',
]

/** 경로 글에서 절대 좌표(대문자 명령 뒤의 수 짝)만 뽑는다 — 24 격자를 벗어나면 칩 안에서 잘린다 */
const absolutePoints = (d: string) => {
  const out: number[] = []
  for (const m of d.matchAll(/([MLCSQT])([^A-Za-z]*)/g)) {
    const nums = (m[2].match(/-?\d*\.?\d+/g) ?? []).map(Number)
    out.push(...nums)
  }
  for (const m of d.matchAll(/([HV])([^A-Za-z]*)/g)) out.push(...(m[2].match(/-?\d*\.?\d+/g) ?? []).map(Number))
  return out
}

describe('만드는 사람 길의 아이콘 열다섯', () => {
  it.each(BUILDER_ICONS)('%s: 24 격자 안의 선으로 그려진다', (name) => {
    const paths = STAGE_ICON_PATHS[name]
    expect(paths.length).toBeGreaterThan(0)
    for (const d of paths) {
      expect(d).toMatch(/^[MLHVCSQTAZmlhvcsqtaz0-9.,\s-]+$/)
      for (const n of absolutePoints(d)) {
        expect(n, `${name}: ${d}`).toBeGreaterThanOrEqual(1)
        expect(n, `${name}: ${d}`).toBeLessThanOrEqual(23)
      }
    }
    const { container } = render(
      <svg>
        <StageIcon name={name} x={0} y={0} />
      </svg>,
    )
    expect(container.querySelectorAll('path')).toHaveLength(paths.length)
  })

  it('모든 아이콘의 모양이 서로 다르다(같은 경로 묶음이 둘이면 칩을 구별하지 못한다)', () => {
    const shapes = Object.values(STAGE_ICON_PATHS).map((p) => p.join('|'))
    expect(new Set(shapes).size).toBe(shapes.length)
  })
})
