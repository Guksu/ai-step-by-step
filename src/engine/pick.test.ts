import { describe, expect, it } from 'vitest'
import { PICK, pickFrames, pickHops } from './pick'

describe('pickHops: 강조 띠가 지나는 줄(맨 위 → 맨 아래 → 맨 위 → 고른 줄)', () => {
  it('다섯 줄, 고른 줄 0과 1', () => {
    expect(pickHops({ count: 5, landing: 0 })).toEqual([0, 1, 2, 3, 4, 3, 2, 1, 0])
    expect(pickHops({ count: 5, landing: 1 })).toEqual([0, 1, 2, 3, 4, 3, 2, 1, 0, 1])
  })
  it('모든 줄을 한 번 이상 지나고, 늘 이웃한 줄로만 옮긴다', () => {
    for (let landing = 0; landing < 4; landing += 1) {
      const hops = pickHops({ count: 4, landing })
      expect(new Set(hops).size).toBe(4)
      for (let i = 1; i < hops.length; i += 1) expect(Math.abs(hops[i] - hops[i - 1])).toBe(1)
      expect(hops[hops.length - 1]).toBe(landing)
    }
  })
  it('줄이 하나면 제자리다', () => {
    expect(pickHops({ count: 1, landing: 0 })).toEqual([0])
  })
  it('고른 줄이 범위 밖이면 오류를 던진다', () => {
    expect(() => pickHops({ count: 3, landing: 3 })).toThrow()
  })
})

describe('pickFrames: 멈추는 자리는 데이터로 정한다(무작위로 굴리지 않는다)', () => {
  const frames = pickFrames({ count: 5, landing: 1, rowH: 30 })
  it('마지막 자리는 고른 줄(landing × rowH)이고 처음은 맨 위다', () => {
    expect(frames[0]).toEqual({ offset: 0, y: 0 })
    expect(frames[frames.length - 1]).toEqual({ offset: 1, y: 30 })
    expect(pickFrames({ count: 4, landing: 1, rowH: 26 }).at(-1)!.y).toBe(26)
    expect(pickFrames({ count: 5, landing: 0, rowH: 30 }).at(-1)!.y).toBe(0)
  })
  it('시간은 앞으로만 가고, 한 칸 옮기는 시간은 점점 길어진다(느려지며 멈춘다)', () => {
    const gaps = frames.slice(1).map((f, i) => f.offset - frames[i].offset)
    for (const g of gaps) expect(g).toBeGreaterThan(0)
    for (let i = 1; i < gaps.length; i += 1) expect(gaps[i]).toBeGreaterThan(gaps[i - 1])
  })
  it('같은 입력이면 늘 같은 그림이다', () => {
    expect(pickFrames({ count: 5, landing: 1, rowH: 30 })).toEqual(frames)
  })
  it('전체 시간은 약 1.2초이고, 처음 한 칸은 눈으로 따라갈 만큼 걸린다(40ms 이상)', () => {
    expect(PICK.ms).toBeGreaterThanOrEqual(1000)
    expect(PICK.ms).toBeLessThanOrEqual(1400)
    expect((frames[1].offset - frames[0].offset) * PICK.ms).toBeGreaterThan(40)
  })
})

describe('잘라 낸 뒤의 뽑기: 남은 줄만 지난다', () => {
  it('rows가 있으면 그 줄들만 오간다(빠진 줄은 건너뛴다)', () => {
    expect(pickHops({ count: 5, landing: 2, rows: [0, 2, 4] })).toEqual([0, 2, 4, 2, 0, 2])
    expect(pickHops({ count: 4, landing: 1, rows: [0, 1] })).toEqual([0, 1, 0, 1])
  })
  it('남은 줄이 하나면 오가지 않는다(그 줄에서 시작해 그 줄에서 끝난다)', () => {
    expect(pickHops({ count: 4, landing: 0, rows: [0] })).toEqual([0])
  })
  it('고른 줄은 남은 줄이어야 한다', () => {
    expect(() => pickHops({ count: 4, landing: 2, rows: [0, 1] })).toThrow()
  })
  it('남은 줄이 하나면 키프레임은 제자리다. 띠는 기다린 뒤 나타나며 내려앉는다(불투명도만)', () => {
    const f = pickFrames({ count: 4, landing: 0, rowH: 28, rows: [0] })
    expect(f.every((k) => k.y === 0)).toBe(true)
    expect(f[0].opacity).toBe(0)
    expect(f[f.length - 1]).toMatchObject({ offset: 1, y: 0, opacity: 1 })
  })
  it('남은 줄이 둘 이상이면 마지막 자리는 고른 줄이다', () => {
    const f = pickFrames({ count: 5, landing: 2, rowH: 30, rows: [0, 2, 4] })
    expect(f[f.length - 1]).toEqual({ offset: 1, y: 60 })
    expect(new Set(f.map((k) => k.y))).toEqual(new Set([0, 60, 120]))
  })
})
