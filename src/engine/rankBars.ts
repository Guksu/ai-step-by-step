// N3 순위 막대(3강 bars의 확장). 줄이 단계 사이에 어떻게 옮겨 가는지, 순위 차이 글자, 레슨 데이터의 실수를 막는 상한을 순수 함수로만 둔다.
// 치수는 measure.ts(measureRankBars), 그리기는 entities/Bars.tsx(RankBars)가 맡는다.
// 새 속성이 하나도 없는 막대는 순위 막대가 아니므로, 1~18강의 막대는 예전 방식으로 재고 그린다
import type { BarsEntity, Mode, Text } from './types'

/**
 * 순위 막대의 치수. numW: 번호 열, mark: 맞음/없음 아이콘과 이름까지의 틈, tag*: 태그 라벨(높이 18, 글자 12),
 * cutH: 자르는 선이 차지하는 줄 사이 높이, moreH: "외 n" 줄, rowH: 줄 높이(태그 18이 들어간다),
 * stackH: 값을 이름 아래로 내린 줄이 더 쓰는 높이, deltaGap: 순위 차이 글자 뒤의 틈
 */
export const RANK = { numW: 20, mark: 16, markGap: 6, tagH: 18, tagPadX: 6, tagGap: 4, cutH: 20, moreH: 20, rowH: 24, stackH: 18, deltaGap: 4 } as const

/** 넓은 배치와 좁은 배치의 줄 상한(넘는 줄은 "외 n") */
export const RANK_MAX = { wide: 10, tall: 5 } as const
/** 줄마다 붙일 수 있는 태그 수의 상한 */
export const RANK_MAX_TAGS = 2

export const CUT_LABEL: Text = { ko: '여기까지 가져옴', en: 'Retrieved up to here' }
export const MORE_TEXT = { ko: (n: number) => `외 ${n}`, en: (n: number) => `+${n} more` }

/** 순위 막대로 재고 그릴지 본다. 막대 카드나 줄에 새 속성이 하나라도 있으면 순위 막대다 */
export const rankedBars = (entity: BarsEntity) =>
  !!(
    entity.numbered ||
    entity.cutAfter !== undefined ||
    entity.bars === false ||
    entity.maxRows !== undefined ||
    entity.items.some((it) => it.id !== undefined || it.tags || it.mark || it.was !== undefined)
  )

const perMode = <T,>(v: T | { wide: T; tall: T } | undefined, mode: Mode): T | undefined =>
  v !== null && typeof v === 'object' && 'wide' in (v as object) ? (v as { wide: T; tall: T })[mode] : (v as T | undefined)

/** 그 배치에서 보이는 줄 수(넘는 줄은 "외 n" 한 줄) */
export const rankShown = ({ entity, mode }: { entity: BarsEntity; mode: Mode }) => {
  const cap = perMode(entity.maxRows, mode) ?? (mode === 'tall' ? RANK_MAX.tall : entity.items.length)
  return Math.min(entity.items.length, cap)
}

/** 레슨 데이터의 실수를 그리기 전에 막는다(오류 없이 잘라 그리면 좁은 화면에서만 뜻이 사라진다) */
export const checkRankBars = (entity: BarsEntity) => {
  const ids = entity.items.map((it) => it.id)
  const some = ids.some((id) => id !== undefined)
  if (some && ids.some((id) => id === undefined)) throw new Error('순위 막대: id는 모든 줄에 있거나 아무 줄에도 없다')
  if (some && new Set(ids).size !== ids.length) throw new Error('순위 막대: 같은 id가 둘이다')
  if (entity.picks) throw new Error('순위 막대: 3강의 뽑기(picks)와 함께 쓸 수 없다')
  if (entity.ticks) throw new Error('순위 막대: 집계표(ticks)와 함께 쓸 수 없다')
  for (const it of entity.items) if ((it.tags?.length ?? 0) > RANK_MAX_TAGS) throw new Error(`순위 막대: tags는 줄마다 ${RANK_MAX_TAGS}개까지`)
  const wide = perMode(entity.maxRows, 'wide')
  const tall = perMode(entity.maxRows, 'tall')
  if (tall !== undefined && tall > RANK_MAX.tall) throw new Error(`순위 막대: 좁은 배치의 maxRows는 ${RANK_MAX.tall}까지`)
  if (wide !== undefined && wide > RANK_MAX.wide) throw new Error(`순위 막대: 넓은 배치의 maxRows는 ${RANK_MAX.wide}까지`)
  if (rankShown({ entity, mode: 'wide' }) > RANK_MAX.wide) throw new Error(`순위 막대: 넓은 배치는 많아야 ${RANK_MAX.wide}줄(maxRows로 줄인다)`)
  const cut = entity.cutAfter
  if (cut !== undefined) {
    if (!Number.isInteger(cut) || cut < 1 || cut >= entity.items.length) throw new Error(`순위 막대: cutAfter는 1~${entity.items.length - 1}`)
    for (const mode of ['wide', 'tall'] as const)
      if (cut > rankShown({ entity, mode })) throw new Error(`순위 막대: cutAfter ${cut}이 ${mode === 'wide' ? '넓은' : '좁은'} 배치에서 보이지 않는 줄 뒤다`)
  }
}

/**
 * 앞 줄(id 차례)과 새 줄을 비교해 자리가 바뀐 줄(from·to는 0부터), 들어온 줄, 나간 줄(앞 자리)을 낸다.
 * 앞 자리에서 새 자리로 옮기는 움직임은 CSS 전환이 그리고, 나간 줄을 잠깐 그려 두는 일과 테스트는 이 계산을 쓴다
 */
export const barsMoves = ({ prev, next }: { prev: string[]; next: string[] }) => {
  const at = new Map(prev.map((id, i) => [id, i]))
  const moves: { id: string; from: number; to: number }[] = []
  const entered: string[] = []
  next.forEach((id, to) => {
    const from = at.get(id)
    if (from === undefined) entered.push(id)
    else if (from !== to) moves.push({ id, from, to })
  })
  const kept = new Set(next)
  const exited = prev.flatMap((id, from) => (kept.has(id) ? [] : [{ id, from }]))
  return { moves, entered, exited }
}

/** 순위 차이 글자: 앞 순위(was)보다 올라가면 "↑2", 내려가면 "↓1", 같거나 모르면 없음 */
export const rankDeltaText = ({ was, rank }: { was?: number; rank: number }) => {
  if (was === undefined || was === rank) return ''
  return was > rank ? `↑${was - rank}` : `↓${rank - was}`
}
