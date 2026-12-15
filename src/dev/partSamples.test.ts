// 견본 무대(묶음 1a)의 배치: 레슨과 같은 무대 크기 10곳 × 두 언어에서 겹침 · 가림 · 무대 밖이 없고 맞춤이 성립한다.
// 견본은 레슨이 아니지만, 새 부품이 좁은 무대에서도 그려지는지를 레슨보다 먼저 여기서 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene, modeFor } from '../engine/layout'
import { LANGS, problemsOf, SIZES } from '../test/lessonHelpers'
import { PART_SAMPLES } from './partSamples'

const CASES = PART_SAMPLES.flatMap((s) => SIZES.map(([w, h]) => [s.id, w, h] as [string, number, number]))

describe('견본 무대 배치', () => {
  it.each(CASES)('%s %i×%i: 겹침 · 가림 · 무대 밖이 없고 맞춤이 성립한다', (id, width, height) => {
    const sample = PART_SAMPLES.find((s) => s.id === id)!
    const fit = fitScenes({ scenes: sample.steps, width, height })
    expect.soft(fit.ok, `${width}×${height} 맞춤`).toBe(true)
    expect(fit.k).toBeGreaterThanOrEqual(0.5)
    const problems: string[] = []
    sample.steps.forEach((scene, i) => {
      for (const lang of LANGS) {
        const l = layoutScene({ scene, lang, width, height, fit })
        expect(l.mode).toBe(modeFor(width))
        problems.push(...problemsOf({ l, scene, where: `${width}x${height} ${lang} step ${i + 1}`, lessonId: `_parts/${id}` }))
      }
    })
    expect(problems).toEqual([])
  })

  it('청크 괄호: 넓은 무대의 괄호 10개는 읽히고(12px 이상), 가장 좁은 무대에서는 접힌다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'collapse')!
    const at = ([width, height]: [number, number]) => {
      const fit = fitScenes({ scenes: sample.steps, width, height })
      return layoutScene({ scene: sample.steps[0], lang: 'ko', width, height, fit }).things.doc.spans!
    }
    expect(at([950, 560]).collapsed).toBe(false)
    expect(at([294, 640]).collapsed).toBe(true)
    // 접혀도 끊긴 자리의 톱니는 남는다
    expect(at([294, 640]).cuts).toHaveLength(1)
  })
})
