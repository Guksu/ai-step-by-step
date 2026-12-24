// 맞춤 예산: 개발자 레슨 스케치의 가장 무거운 단계를 지금 있는 요소로 흉내 낸 장면(src/dev/budgetScenes.ts)이
// 무대 크기 10곳에서 맞춤 k 0.5 이상인지 본다. 고친 스케치(revised)는 모두 맞아야 하고, 처음 스케치(first)는 표로만 알린다.
// 처음 스케치가 맞지 않아서 docs/builder-engine.md에서 스케치를 고쳤다
import { describe, expect, it } from 'vitest'
import { BUDGET_SKETCHES } from '../dev/budgetScenes'
import { fitScenes } from '../engine/layout'
import { SIZES, SLOW } from './lessonHelpers'

const kRow = (scenes: (typeof BUDGET_SKETCHES)[number]['scenes']) => SIZES.map(([width, height]) => fitScenes({ scenes, width, height }))

/** 고친 버전이 따로 있는 스케치. 처음 버전은 표에만 나온다 */
const revisedIds = new Set(BUDGET_SKETCHES.filter((s) => s.version === 'revised').map((s) => s.id))

describe('맞춤 예산 장면', () => {
  it('표: 스케치마다 무대 크기 10곳의 k(맞춤이 성립하지 않으면 *)', () => {
    const head = `${'sketch'.padEnd(34)} ${SIZES.map(([w]) => String(w).padStart(5)).join(' ')}`
    const rows = BUDGET_SKETCHES.map((s) => {
      const ks = kRow(s.scenes).map((f) => `${f.k.toFixed(2)}${f.ok ? ' ' : '*'}`.padStart(5))
      return `${`${s.id}${s.version === 'revised' ? ' (수정)' : ''}`.padEnd(34)} ${ks.join(' ')}`
    })
    console.log(['', head, ...rows].join('\n'))
    expect(rows.length).toBe(BUDGET_SKETCHES.length)
  }, SLOW)

  it.each(BUDGET_SKETCHES.filter((s) => s.version === 'revised' || !revisedIds.has(s.id)).map((s) => [`${s.id}${s.version === 'revised' ? ' (수정)' : ''}`, s] as const))(
    '%s: 모든 무대 크기에서 k ≥ 0.5이고 맞춤이 성립한다(카드가 그림을 덮지 않는다)',
    (_name, s) => {
      // 대역 장면의 바닥 자리는 레슨을 쓸 때 다시 잡으므로 물건끼리의 겹침은 보지 않는다. 이 테스트는 카드가 차지하는 자리(예산)만 본다
      kRow(s.scenes).forEach((fit, i) => {
        const [width, height] = SIZES[i]
        expect.soft(fit.k, `${width}×${height}`).toBeGreaterThanOrEqual(0.5)
        expect.soft(fit.ok, `${width}×${height} 맞춤`).toBe(true)
      })
    },
    SLOW,
  )
})
