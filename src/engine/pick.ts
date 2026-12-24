// 뽑기 움직임(3강): 후보 막대 카드에서 강조 띠가 후보들 위를 오가다가 고른 후보에 멈춘다.
// 멈추는 자리는 무작위가 아니라 데이터(picks)로 정하므로 단계마다 늘 같은 그림이다.
// 여기에는 지나는 줄의 순서와 키프레임(시간 비율·세로 자리)을 구하는 순수 함수만 둔다. 그리기는 entities/Bars.tsx가 transform으로 한다.

/** 띠가 움직이는 시간(ms)과 카드가 들어오는 움직임(420ms)을 기다리는 시간. 한 칸씩 갈수록 ratio배 느려진다 */
export const PICK = { ms: 1200, delay: 360, ratio: 1.16 } as const

/**
 * 지나는 줄: 맨 위에서 맨 아래까지, 다시 맨 위까지 오간 뒤 고른 줄로 내려온다. 늘 이웃한 줄로만 옮긴다.
 * 잘라 내기로 남은 후보만 뽑힐 때는 rows에 그 줄들을 넣는다. 그러면 그 줄들만 지나고 빠진 줄은 건너뛴다. 남은 줄이 하나면 제자리다
 */
export const pickHops = ({ count, landing, rows }: { count: number; landing: number; rows?: number[] }): number[] => {
  if (landing < 0 || landing >= count) throw new Error(`고른 줄 ${landing}이 범위(0~${count - 1}) 밖이다`)
  const kept = rows ? [...rows].sort((a, b) => a - b) : Array.from({ length: count }, (_, i) => i)
  const at = kept.indexOf(landing)
  if (at < 0) throw new Error(`고른 줄 ${landing}이 남은 줄(${kept.join(', ')})에 없다`)
  if (kept.length <= 1) return [landing]
  const up = kept.slice(0, -1).reverse()
  const land = kept.slice(1, at + 1)
  return [...kept, ...up, ...land]
}

/**
 * 키프레임: offset(0~1)과 세로 자리 y(px, 첫 줄 0). 한 칸 옮기는 시간이 ratio배씩 길어져 점점 느려지다 멈춘다.
 * 느려지는 정도는 칸마다의 시간으로 정하므로, 줄과 줄 사이는 선형으로 미끄러진다.
 * 지날 줄이 하나뿐이면 오가지 않고, 띠가 기다린 뒤 그 줄에 나타난다(opacity 0 → 1, 끝의 짧은 순간)
 */
export const pickFrames = ({ count, landing, rowH, rows }: { count: number; landing: number; rowH: number; rows?: number[] }): { offset: number; y: number; opacity?: number }[] => {
  const hops = pickHops({ count, landing, rows })
  if (hops.length === 1) return [{ offset: 0, y: landing * rowH, opacity: 0 }, { offset: 0.85, y: landing * rowH, opacity: 0 }, { offset: 1, y: landing * rowH, opacity: 1 }]
  const spans = hops.slice(1).map((_, i) => PICK.ratio ** i)
  const total = spans.reduce((a, b) => a + b, 0)
  let t = 0
  return hops.map((row, i) => {
    if (i > 0) t += spans[i - 1]
    return { offset: i === hops.length - 1 ? 1 : t / total, y: row * rowH }
  })
}
