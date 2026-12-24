// 25강 기억과 압축의 수(설계 docs/lessons/25-memory-compaction.md 3절 표)
import { describe, expect, it } from 'vitest'
import { FIXED, ITEM_IDS, MEMORY_TOKENS, POINTS, runTask, TRIP_SIZE, TRIPS, WINDOW } from './memory'

const fills = (r: ReturnType<typeof runTask>) => r.frames.map((f) => f.fill)
const befores = (r: ReturnType<typeof runTask>) => r.frames.map((f) => f.fillBefore)
const events = (r: ReturnType<typeof runTask>) => r.frames.map((f) => f.event)

describe('기억과 압축: 수', () => {
  it('고정 부분 · 왕복 크기 · 창', () => {
    expect(FIXED).toEqual({ plain: 396, memo: 429 })
    expect(TRIP_SIZE).toEqual({ order: 276, exchange: 126, stock: 86, memo: 31 })
    expect(TRIPS).toHaveLength(9)
    expect(TRIPS.slice(0, 3).reduce((a, t) => a + t.size, 0)).toBe(488)
    expect(WINDOW).toBe(1800)
    expect(POINTS).toEqual([50, 70, 90])
    expect(ITEM_IDS).toEqual(['sneakers', 'tshirt', 'pants'])
    expect(MEMORY_TOKENS.message + MEMORY_TOKENS.tag).toBe(93)
  })

  it('아무것도 안 함: 바지의 교환 확인에서 1,867로 넘쳐 고객의 메시지를 빼고, 사이즈 셋을 잃는다', () => {
    const r = runTask({ memo: false })
    expect(befores(r).slice(0, 8)).toEqual([765, 891, 977, 1253, 1379, 1465, 1741, 1867])
    const f = r.frames[7]
    expect(f.event).toBe('overflow')
    expect(f.dropped.map((p) => p.id)).toEqual(['message'])
    expect(f.fill).toBe(1774)
    expect(f.lost).toEqual(['size-sneakers', 'size-tshirt', 'size-pants'])
  })

  it('압축 70%, 메모 없음: 티셔츠의 교환 확인에서 1,379 → 622, 요약이 바지 32를 빠뜨린다', () => {
    const r = runTask({ point: 70, memo: false })
    expect(befores(r)).toEqual([765, 891, 977, 1253, 1379, 708, 984, 1110, 1196])
    expect(fills(r)).toEqual([765, 891, 977, 1253, 622, 708, 984, 1110, 1196])
    const c = r.frames[4]
    expect(c.event).toBe('compact')
    expect(c.covered).toEqual(['message', 'sneakers-order', 'sneakers-exchange', 'sneakers-stock', 'tshirt-order'])
    expect(r.compactions).toBe(1)
    expect(r.lost).toEqual(['size-pants'])
  })

  it('압축 시점 50 · 70 · 90%(메모): 압축 5 · 2 · 0번, 90%만 넘침 하나에 잃은 사실 하나', () => {
    const r5 = runTask({ point: 50, memo: true })
    expect(fills(r5)).toEqual([829, 655, 741, 805, 655, 741, 805, 655, 741])
    expect([r5.compactions, r5.overflows, r5.lost.length]).toEqual([5, 0, 0])
    const r7 = runTask({ point: 70, memo: true })
    expect(fills(r7)).toEqual([829, 955, 1041, 805, 931, 1017, 805, 931, 1017])
    expect(befores(r7)[3]).toBe(1317)
    expect(befores(r7)[6]).toBe(1293)
    expect([r7.compactions, r7.overflows, r7.lost.length]).toEqual([2, 0, 0])
    const r9 = runTask({ point: 90, memo: true })
    expect(befores(r9)).toEqual([829, 955, 1041, 1317, 1443, 1529, 1805, 1531, 1617])
    expect(fills(r9)).toEqual([829, 955, 1041, 1317, 1443, 1529, 1405, 1531, 1617])
    expect(events(r9)).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'overflow', 'none', 'none'])
    // 1,805에서 한 번 넘쳐, 압축 시점(1,620) 아래로 내려갈 때까지 오래된 것부터 뺀다
    expect(r9.frames[6].dropped.map((p) => p.id)).toEqual(['message', 'memo-write', 'sneakers-order'])
    expect([r9.compactions, r9.overflows]).toEqual([0, 1])
    // 메모가 사이즈를 지키고, 요약 없이 뺀 운동화 주문 내역만 잃는다
    expect(r9.lost).toEqual(['order-sneakers'])
    // 90%는 압축할 틈이 없다: 85%에서 주문 조회 하나로 창을 넘는다
    expect(befores(r9)[5] / WINDOW).toBeLessThan(0.9)
  })

  it('압축 없이 끝까지: 넘침 둘, 둘째 넘침에 운동화 주문 내역까지 잃는다(사실 넷)', () => {
    const r = runTask({ memo: false })
    expect(events(r).filter((e) => e === 'overflow')).toHaveLength(2)
    expect(r.frames[8].dropped.map((p) => p.id)).toEqual(['sneakers-order'])
    expect(r.lost).toEqual(['size-sneakers', 'size-tshirt', 'size-pants', 'order-sneakers'])
    expect(r.compactions).toBe(0)
  })

  it('압축은 띠를 늘리지 않는다: 덮을 앞부분이 요약보다 작으면 압축하지 않는다', () => {
    for (const p of POINTS)
      for (const f of runTask({ point: p, memo: true }).frames.filter((x) => x.event === 'compact')) expect(f.fill, `${p}`).toBeLessThan(f.fillBefore)
  })

  it('도구 결과 지우기 70%(메모): 1,317 → 922, 1,410 → 1,015, 잃은 사실 없음', () => {
    const r = runTask({ point: 70, memo: true, clear: true })
    expect(fills(r)).toEqual([829, 955, 1041, 922, 1048, 1134, 1015, 1141, 1227])
    expect(befores(r)[6]).toBe(1410)
    expect([r.clears, r.compactions, r.overflows, r.lost.length]).toEqual([2, 0, 0, 0])
    const last = r.frames.at(-1)!.pieces
    expect(last.filter((p) => p.kind === 'trip' && p.cleared).map((p) => p.id)).toEqual([
      'sneakers-order',
      'sneakers-exchange',
      'sneakers-stock',
      'tshirt-order',
      'tshirt-exchange',
      'tshirt-stock',
    ])
  })

  it('채운 양 = 고정 부분 + 조각의 합', () => {
    const cases: Parameters<typeof runTask>[0][] = [{ memo: false }, { point: 70, memo: false }, { point: 50, memo: true }, { point: 90, memo: true }, { point: 70, memo: true, clear: true }]
    for (const o of cases)
      for (const f of runTask(o).frames) expect(f.fill).toBe((o.memo ? FIXED.memo : FIXED.plain) + f.pieces.reduce((a, p) => a + p.size, 0))
  })
})
