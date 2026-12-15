import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BUDGET_SKETCHES } from './budgetScenes'
import { parsePartsHash, PartsGallery } from './PartsGallery'

describe('견본 무대 주소', () => {
  it('예산 장면 · 아이콘 · 설명 칸을 고르고, 언어 · 테마를 읽는다', () => {
    expect(parsePartsHash('#/_parts').route).toEqual({ page: 'budget', sketch: 0, scene: 0 })
    expect(parsePartsHash('#/_parts/icons?lang=en')).toEqual({ route: { page: 'icons' }, lang: 'en', theme: null })
    expect(parsePartsHash('#/_parts/explain?theme=dark').theme).toBe('dark')
    const i = BUDGET_SKETCHES.findIndex((s) => s.id === 'mcp' && s.version === 'revised')
    expect(parsePartsHash('#/_parts/budget/mcp~/2').route).toEqual({ page: 'budget', sketch: i, scene: 2 })
    // 장면 번호는 그 스케치의 장면 수 안으로
    expect(parsePartsHash('#/_parts/budget/mcp~/99').route).toEqual({ page: 'budget', sketch: i, scene: BUDGET_SKETCHES[i].scenes.length - 1 })
    expect(parsePartsHash('#/_parts/budget/없는것').route).toEqual({ page: 'budget', sketch: 0, scene: 0 })
  })

  it('그려도 진도 · 설정을 저장소에 쓰지 않는다', () => {
    window.localStorage.clear()
    for (const hash of ['#/_parts/budget/0/1', '#/_parts/icons', '#/_parts/explain?lang=en']) {
      const { unmount } = render(<PartsGallery hash={hash} reducedMotion />)
      unmount()
    }
    expect(window.localStorage.length).toBe(0)
  })
})
