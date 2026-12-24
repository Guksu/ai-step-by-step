import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BUDGET_SKETCHES } from './budgetScenes'
import { PART_SAMPLES } from './partSamples'
import { partsManifest, partsPrefs, parsePartsHash, PartsGallery } from './PartsGallery'

describe('예시 무대 주소', () => {
  it('예산 장면, 아이콘, 설명 칸을 고르고 언어와 테마를 읽는다', () => {
    expect(parsePartsHash('#/_parts').route).toEqual({ page: 'budget', sketch: 0, scene: 0 })
    expect(parsePartsHash('#/_parts/icons?lang=en')).toEqual({ route: { page: 'icons' }, lang: 'en', theme: null })
    expect(parsePartsHash('#/_parts/explain?theme=dark').theme).toBe('dark')
    const i = BUDGET_SKETCHES.findIndex((s) => s.id === 'mcp' && s.version === 'revised')
    expect(parsePartsHash('#/_parts/budget/mcp~/2').route).toEqual({ page: 'budget', sketch: i, scene: 2 })
    // 장면 번호는 그 스케치의 장면 수 안으로 맞춘다
    expect(parsePartsHash('#/_parts/budget/mcp~/99').route).toEqual({ page: 'budget', sketch: i, scene: BUDGET_SKETCHES[i].scenes.length - 1 })
    expect(parsePartsHash('#/_parts/budget/없는것').route).toEqual({ page: 'budget', sketch: 0, scene: 0 })
  })

  it('새 요소 예시: #/_parts/sample/{예시}/{단계}. 단계는 레슨 주소처럼 1부터 세고, 범위 밖은 범위 안으로 맞춘다', () => {
    const i = PART_SAMPLES.findIndex((s) => s.id === 'window')
    expect(parsePartsHash('#/_parts/sample/window/2').route).toEqual({ page: 'sample', sample: i, step: 1 })
    expect(parsePartsHash('#/_parts/sample/window/99').route).toEqual({ page: 'sample', sample: i, step: PART_SAMPLES[i].steps.length - 1 })
    expect(parsePartsHash('#/_parts/sample/window').route).toEqual({ page: 'sample', sample: i, step: 0 })
    expect(parsePartsHash('#/_parts/sample/없는것/1').route).toEqual({ page: 'sample', sample: 0, step: 0 })
  })

  it('목록(manifest): 브라우저 확인 도구가 레슨처럼 돌 수 있게 예시마다 주소와 단계 수를 준다', () => {
    expect(partsManifest()).toEqual(PART_SAMPLES.map((s) => ({ id: `_parts/sample/${s.id}`, steps: s.steps.length })))
  })

  it('언어와 테마: 주소에 없으면 앱 설정(저장소)을 읽기만 한다', () => {
    window.localStorage.setItem('aisbs.settings', JSON.stringify({ lang: 'en', theme: 'dark', track: null }))
    expect(partsPrefs('#/_parts/sample/doc/1')).toEqual({ lang: 'en', theme: 'dark' })
    expect(partsPrefs('#/_parts/sample/doc/1?lang=ko&theme=light')).toEqual({ lang: 'ko', theme: 'light' })
    window.localStorage.setItem('aisbs.settings', '{깨진')
    expect(partsPrefs('#/_parts/sample/doc/1')).toEqual({ lang: 'ko', theme: null })
    window.localStorage.clear()
  })

  it('그려도 진도와 설정을 저장소에 쓰지 않는다', () => {
    window.localStorage.clear()
    for (const hash of ['#/_parts/budget/0/1', '#/_parts/icons', '#/_parts/explain?lang=en', ...PART_SAMPLES.map((s) => `#/_parts/sample/${s.id}/1`)]) {
      const { unmount } = render(<PartsGallery hash={hash} reducedMotion />)
      unmount()
    }
    expect(window.localStorage.length).toBe(0)
  })
})
