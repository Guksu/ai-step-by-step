// 레슨에 들어올 때 무대를 차례로 쌓는 시간표. 레퍼런스의 첫 장면 쌓기와 같은 값을 쓴다(조사 문서 1.2절).
// 물건마다 680ms 동안 위에서 내려앉으며 나타나고, 그리는 순서대로 130ms씩 늦게 들어온다.
// 선은 두 끝이 거의 다 들어온 뒤(680ms의 80%) 60ms에, 선마다 90ms씩 더 늦게 560ms 동안 나타난다. 패킷은 다 쌓은 뒤 흐른다.
// 같은 레슨 안에서 단계를 옮길 때는 쓰지 않는다. 그때는 예전처럼 새 요소만 420ms 동안 떠오른다.
import type { ThingEntity } from './types'

export const BUILD = {
  enter: 680,
  stagger: 130,
  draw: 560,
  /** 선은 끝 물건이 이만큼(들어오는 시간의 비율) 들어오면 다 들어온 것으로 본다 */
  ready: 0.8,
  linkGap: 60,
  linkStep: 90,
  /** 패킷이 나타나는 시간(무대의 요소가 들어오는 시간과 같다) */
  packetsIn: 420,
} as const

/**
 * 내려앉는 높이(바닥 단위, 화면에서는 k배). 레퍼런스: 상자 120, 사람 무리 26, 기기 40, 자리 표시 0, 카드 −14(아래에서).
 * 넓고 납작한 바닥판(지도·단어 줄)은 높은 곳에서 떨어지면 무겁게 보이므로 레퍼런스의 사람 무리 판처럼 낮게 둔다.
 * 층을 쌓은 기둥(7강)은 높아서(80층이면 높이 320, 모델 상자 70의 네 배 반) 기기처럼 40이다. 120이면 390에서 기둥 꼭대기가 자기 이름 라벨에
 * 닿은 채 출발하고, 1440에서도 기둥이 자기 그림자에서 약 100px 떠 있다가 내리꽂혀 무겁게 보였다(2026-12-08에 두 값을 찍어 비교했다).
 * 레퍼런스도 키가 큰 것(기기)은 낮은 곳에서 내린다.
 * 8강의 학습 데이터(stack + paper, 높이 60)와 종이 한 장(sheet, 세워 둔 얇은 판 높이 92)도 40이다. 120이면 더미가 자기 그림자에서
 * 1440 약 94px·390 약 65px 위에서 출발하고, 9단계에서 더미 앞에 놓인 종이가 내려오며 더미의 앞면을 뚫고 지나갔다(300~420ms, 두 폭 모두).
 * 40이면 종이가 더미 아래에서 내려앉는다(2026-12-08에 두 값을 멈춘 프레임으로 비교했다)
 */
export const liftOf = ({ kind, ghost }: { kind: ThingEntity['kind']; ghost: boolean }) => {
  if (ghost) return 0
  // 모든 종류를 적어 둔다. 새 물건 종류를 더하면 여기서 컴파일이 막혀 높이를 정하게 된다
  switch (kind) {
    case 'device':
    case 'stack':
    case 'sheet':
      return 40
    case 'map':
    case 'row':
      return 26
    // 바닥 영역(N6)은 바닥 그림이라 떨어지지 않고 나타나기만 한다
    case 'zone':
      return 0
    case 'card':
    case 'store':
    case 'strip':
      return 120
    default: {
      const unknownKind: never = kind
      return unknownKind
    }
  }
}
const CARD_LIFT = -14

export type BuildPart = { delay: number; y: number }
export type BuildPlan = {
  /** 물건·카드 id → 기다리는 시간(ms)과 출발 높이(화면 px, 음수면 위) */
  parts: Record<string, BuildPart>
  /** 선 id → 기다리는 시간(ms) */
  links: Record<string, number>
  /** 패킷이 나타나기 시작하는 때 */
  packets: number
  /** 쌓기가 다 끝나는 때(이 뒤에는 단계 사이의 그림과 똑같다) */
  total: number
}

const round1 = (v: number) => Math.round(v * 10) / 10 || 0

export const buildPlan = ({
  things,
  cards,
  links,
  k,
}: {
  /** 그리는 순서(깊이 순) */
  things: { id: string; kind: ThingEntity['kind']; ghost: boolean }[]
  /** of: 짝이 되는 물건(띠의 범례). 그 물건과 함께 들어온다 */
  cards: { id: string; of?: string }[]
  links: { id: string; from: string; to: string }[]
  k: number
}): BuildPlan => {
  const parts: Record<string, BuildPart> = {}
  let i = 0
  for (const t of things) {
    parts[t.id] = { delay: i * BUILD.stagger, y: round1(-liftOf(t) * k) }
    i += 1
  }
  for (const c of cards) {
    const mate = c.of ? parts[c.of] : undefined
    if (mate) {
      parts[c.id] = { delay: mate.delay, y: round1(-CARD_LIFT * k) }
      continue
    }
    parts[c.id] = { delay: i * BUILD.stagger, y: round1(-CARD_LIFT * k) }
    i += 1
  }
  const ready = (id: string) => (parts[id] ? parts[id].delay + BUILD.enter * BUILD.ready : 0)
  const out: Record<string, number> = {}
  let end = 0
  for (const p of Object.values(parts)) end = Math.max(end, p.delay + BUILD.enter)
  links.forEach((l, n) => {
    const d = Math.max(ready(l.from), ready(l.to)) + BUILD.linkGap + n * BUILD.linkStep
    out[l.id] = d
    end = Math.max(end, d + BUILD.draw)
  })
  return { parts, links: out, packets: end, total: end === 0 ? 0 : end + BUILD.packetsIn }
}
