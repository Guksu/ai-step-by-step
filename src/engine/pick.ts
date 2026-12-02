// 뽑기 움직임(3강): 후보 막대 카드에서 강조 띠가 후보들 위를 오가다가 고른 후보에 멈춘다.
// 멈추는 자리는 데이터(picks)로 정한다 — 무작위로 굴리지 않으므로 단계마다 늘 같은 그림이다.
// 여기는 순수 함수만: 지나는 줄의 순서와 키프레임(시간 비율·세로 자리). 그리기는 entities/Bars.tsx가 transform으로 한다.

/** 띠가 움직이는 시간(ms)과 카드가 들어오는 움직임(420ms)을 기다리는 시간. 한 칸씩 갈수록 ratio배 느려진다 */
export const PICK = { ms: 1200, delay: 360, ratio: 1.16 } as const

/** 지나는 줄: 맨 위에서 맨 아래까지, 다시 맨 위까지 오간 뒤 고른 줄로 내려온다. 늘 이웃한 줄로만 옮긴다 */
export const pickHops = ({ count, landing }: { count: number; landing: number }): number[] => {
  if (landing < 0 || landing >= count) throw new Error(`고른 줄 ${landing}이 범위(0~${count - 1}) 밖이다`)
  if (count <= 1) return [0]
  const down = Array.from({ length: count }, (_, i) => i)
  const up = down.slice(0, -1).reverse()
  const land = down.slice(1, landing + 1)
  return [...down, ...up, ...land]
}

/**
 * 키프레임: offset(0~1)과 세로 자리 y(px, 첫 줄 0). 한 칸 옮기는 시간이 ratio배씩 길어져 점점 느려지다 멈춘다.
 * 줄과 줄 사이는 선형으로 미끄러진다 — 느려짐은 칸마다의 시간이 맡는다
 */
export const pickFrames = ({ count, landing, rowH }: { count: number; landing: number; rowH: number }): { offset: number; y: number }[] => {
  const hops = pickHops({ count, landing })
  if (hops.length === 1) return [{ offset: 0, y: 0 }, { offset: 1, y: 0 }]
  const spans = hops.slice(1).map((_, i) => PICK.ratio ** i)
  const total = spans.reduce((a, b) => a + b, 0)
  let t = 0
  return hops.map((row, i) => {
    if (i > 0) t += spans[i - 1]
    return { offset: i === hops.length - 1 ? 1 : t / total, y: row * rowH }
  })
}
