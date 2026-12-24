// 예시 무대(묶음 1a)의 배치: 레슨과 같은 무대 크기 10곳 × 두 언어에서 겹치거나 가리거나 무대 밖으로 나가는 것이 없고 맞춤이 성립한다.
// 예시는 레슨이 아니지만, 새 요소가 좁은 무대에서도 그려지는지를 레슨보다 먼저 여기서 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene, modeFor } from '../engine/layout'
import { LANGS, problemsOf, SIZES } from '../test/lessonHelpers'
import { PART_SAMPLES } from './partSamples'

const CASES = PART_SAMPLES.flatMap((s) => SIZES.map(([w, h]) => [s.id, w, h] as [string, number, number]))

describe('예시 무대 배치', () => {
  it.each(CASES)('%s %i×%i: 겹침, 가림, 무대 밖이 없고 맞춤이 성립한다', (id, width, height) => {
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

  it('벡터 검색(N5 + N3): 10개 목록은 넓은 무대에서 10줄, 좁은 무대에서 5줄 + "외 5"이고 막대가 없다. 고리와 칸이 그려진다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'vector')!
    const at = ([width, height]: [number, number], step: number) => {
      const fit = fitScenes({ scenes: sample.steps, width, height })
      return layoutScene({ scene: sample.steps[step], lang: 'ko', width, height, fit })
    }
    const wide = at([950, 560], 2).cards.list.body
    const tall = at([356, 600], 2).cards.list.body
    if (wide.kind !== 'bars' || tall.kind !== 'bars') throw new Error('bars')
    expect(wide.rank!.rows).toHaveLength(10)
    expect(tall.rank!.rows).toHaveLength(5)
    expect(tall.rank!.more!.text).toBe('외 5')
    expect(tall.rank!.barW).toBe(0)
    expect(at([950, 560], 2).things.map.map!.ring).toBeDefined()
    expect(at([294, 640], 3).things.map.map!.regions!.lit).toHaveLength(1)
    // 좁은 무대의 지도는 질문과 가까운 점만 이름을 단다
    const named = at([294, 640], 1).things.map.map!.dots.filter((d) => !d.bare).map((d) => d.id)
    expect(named.sort()).toEqual(['k1', 'k2', 'k3', 'q'])
  })

  it('순위 막대 예시: 가장 좁은 무대는 긴 이름 때문에 값을 이름 아래로 내리고, 넓은 무대는 한 줄이다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'rerank')!
    const body = ([width, height]: [number, number]) => {
      const fit = fitScenes({ scenes: sample.steps, width, height })
      const b = layoutScene({ scene: sample.steps[1], lang: 'ko', width, height, fit }).cards.list.body
      if (b.kind !== 'bars') throw new Error('bars')
      return b.rank!
    }
    expect(body([294, 640]).stacked).toBe(true)
    expect(body([950, 560]).stacked).toBe(false)
    expect(body([950, 560]).rows.find((r) => r.id === 'order')!.delta).toBe('↑5')
  })

  it('타임라인(N4): 막대 글자와 표시 글자가 10 크기 × 두 언어에서 빠지지 않고, 좁은 무대는 폭이 무대 폭 − 24이고 눈금이 둘이다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'timeline')!
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: sample.steps, width, height })
      sample.steps.forEach((scene, i) => {
        for (const lang of LANGS) {
          const body = layoutScene({ scene, lang, width, height, fit }).cards.time.body
          if (body.kind !== 'timeline') throw new Error('timeline')
          expect(body.dropped, `${width} ${lang} ${i + 1}`).toEqual([])
          if (width < 600) {
            expect(body.w).toBe(width - 24)
            expect(body.ticks).toHaveLength(2)
          }
        }
      })
    }
  })
  it('필드 카드와 계산 줄(N8): 입력칸 폭이 값 글자보다 넓고 카드 폭 안이며, 줄이 10 크기 × 두 언어에서 다 그려진다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'field')!
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes: sample.steps, width, height })
      sample.steps.forEach((scene, i) => {
        const id = i === 3 ? 'calc' : 'form'
        for (const lang of LANGS) {
          const body = layoutScene({ scene, lang, width, height, fit }).cards[id].body
          if (body.kind !== 'panel') throw new Error('panel')
          expect(body.rows, `${width} ${lang} ${i + 1}`).toHaveLength(4)
          for (const v of body.valueOf) expect(v, `${width} ${lang} ${i + 1}`).toBeLessThan(body.w)
        }
      })
    }
  })

  it('정해진 실패(N12): 예시의 넣기 흐름은 20개 중 정한 셋만 실패로 적는다', () => {
    const sample = PART_SAMPLES.find((s) => s.id === 'fail')!
    for (const scene of sample.steps) expect(scene.flows[0].failAt).toEqual([3, 8, 16])
    expect(sample.steps[0].flows[0].failBounce).toBe(true)
    expect(sample.steps[1].flows[0].failBounce).toBeUndefined()
  })
})
