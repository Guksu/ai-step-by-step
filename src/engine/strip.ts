// 창(capacity)이 있는 띠의 수와 기하(docs/design.md 5.2). 화면을 모르는 순수 함수다.
// - 띠 전체 길이가 창이다. 구간은 창 기준 비율로 놓이고, 그 뒤의 빈 칸이 남은 자리다
// - 구간 합이 창보다 크면 넘친 만큼이 띠 끝 너머로 삐져나온다(작은 수도 보이게 최소 길이)
// - 밀려난 구간은 띠에서 빠져 시작점 앞(−x) 바닥에 놓인다. 떠난 자리(home)를 알아야 빠져나오는 움직임을 그린다
// 창이 없는 띠(1강)는 layout.ts의 stripParts가 그대로 맡는다 — 이 파일은 그 꼴을 바꾸지 않는다.
import type { Lang, PerLang, Role, StripEntity, StripSegment, Text } from './types'

export const sizeOf = (v: PerLang<number>, lang: Lang) => (typeof v === 'number' ? v : v[lang])

/**
 * min: 작은 구간의 최소 길이(바닥 단위). 창이 있는 띠는 구간이 대여섯 개라 1강의 48보다 짧게 둔다 —
 *   48이면 작은 구간 넷이 띠의 절반을 먹어 큰 구간의 비율이 무너진다
 * over: 넘친 조각의 최소 길이. dropMax: 밀려난 구간이 쓰는 길이의 상한(띠 길이에 대한 몫)
 * dropGap: 띠 시작점과 밀려난 구간 사이. 띠 높이(26)보다 넓어야 한다 — 아이소메트릭에서는 앞 물건의 윗면이 제 뒤 바닥을
 *   높이만큼 덮으므로, 그보다 가까우면 밀려난 구간이 안내 구간의 윗면과 화면에서 겹친다(둥근 테두리와 틈까지 44)
 */
export const CAP = { min: 30, over: 26, dropGap: 44, dropMax: 0.3 } as const

export type StripPart = {
  id?: string
  x0: number
  x1: number
  role: Role
  label: string
  size: number
  reserved?: boolean
  /** 구간 위 알약의 글 */
  mark?: string
}

export type DroppedPart = StripPart & {
  /** 띠 안에 있었을 때의 시작 x(띠 시작에서 잰 바닥 길이) — 빠져나오는 움직임의 출발점 */
  home: number
}

export type Span = { x0: number; x1: number; size: number }

export type CapacityLayout = {
  parts: StripPart[]
  /** 남은 자리(창 − 쓴 양 > 0이고 hideRoom이 아닐 때) */
  room?: Span
  /** 넘친 조각(쓴 양 > 창일 때). 띠 끝(length)에서 시작한다 */
  over?: Span
  dropped: DroppedPart[]
  /** 구간이 끝나는 곳 */
  contentEnd: number
}

export type StripTotals = { used: number; capacity?: number; room: number; over: number; dropped: number }

const kept = (e: StripEntity) => e.segments.filter((s) => !s.dropped)

/** 띠의 수: 쓴 양 = 밀려나지 않은 구간의 합(답 자리 포함). 지표 칩·범례·본문이 같은 수를 쓴다 */
export const stripTotals = ({ entity, lang }: { entity: StripEntity; lang: Lang }): StripTotals => {
  const used = kept(entity).reduce((a, s) => a + sizeOf(s.size, lang), 0)
  const dropped = entity.segments.filter((s) => s.dropped).reduce((a, s) => a + sizeOf(s.size, lang), 0)
  const cap = entity.capacity
  if (!cap) return { used, room: 0, over: 0, dropped }
  return { used, capacity: cap, room: Math.max(0, cap - used), over: Math.max(0, used - cap), dropped }
}

/**
 * 길이를 나눈다: 몫(share)이 최소 길이의 1.5배보다 작은 것은 최소 길이 + 몫의 1/3(아주 작아도 보이고, 수가 늘면 함께 자란다),
 * 나머지 큰 것은 남은 길이를 수의 비율대로. 작은 것만으로 넘치면 작은 것을 줄여 맞춘다
 */
const allocate = ({ sizes, total, length, min }: { sizes: number[]; total: number; length: number; min: number }) => {
  const share = sizes.map((s) => (s / Math.max(1, total)) * length)
  const small = share.map((v) => v < min * 1.5)
  const smallW = share.reduce((a, v, i) => a + (small[i] ? min + v / 3 : 0), 0)
  const bigSum = sizes.reduce((a, s, i) => a + (small[i] ? 0 : s), 0)
  if (smallW > length || bigSum === 0) {
    const scale = smallW > 0 ? Math.min(1, length / smallW) : 1
    const left = Math.max(0, length - smallW * scale)
    return sizes.map((s, i) => (small[i] ? (min + share[i] / 3) * scale : bigSum ? (s / bigSum) * left : 0))
  }
  return sizes.map((s, i) => (small[i] ? min + share[i] / 3 : (s / bigSum) * (length - smallW)))
}

/** 창이 있는 띠의 구간·남은 자리·넘침·밀려난 구간(바닥 x, 띠 시작이 0) */
export const capacityLayout = ({ entity, lang, length }: { entity: StripEntity; lang: Lang; length: number }): CapacityLayout => {
  const cap = entity.capacity ?? 1
  const { used, room, over } = stripTotals({ entity, lang })
  const keep = kept(entity)
  // 남은 자리도 한 칸으로 함께 나눈다(hideRoom이어도 — 창이 나오기 전후로 구간 길이가 같게)
  const sizes = [...keep.map((s) => sizeOf(s.size, lang)), ...(room > 0 ? [room] : [])]
  const total = Math.max(cap, used)
  const w = allocate({ sizes, total, length, min: CAP.min })
  const toPart = (s: StripSegment, x0: number, x1: number): StripPart => ({
    id: s.id,
    x0,
    x1,
    role: s.role,
    label: s.label[lang],
    size: sizeOf(s.size, lang),
    ...(s.reserved ? { reserved: true } : {}),
    ...(s.mark ? { mark: s.mark[lang] } : {}),
  })
  let x = 0
  const parts = keep.map((s, i) => {
    const p = toPart(s, x, x + w[i])
    x += w[i]
    return p
  })
  const contentEnd = x
  const roomSpan = room > 0 && !entity.hideRoom ? { x0: x, x1: x + w[w.length - 1], size: room } : undefined
  const overSpan = over > 0 ? { x0: length, x1: length + Math.max(CAP.over, (length * over) / cap), size: over } : undefined

  // 밀려난 구간: 띠 안에 있을 때와 같은 규칙으로 길이를 잰 뒤, 합이 상한을 넘으면 큰 것만 줄인다
  const gone = entity.segments.filter((s) => s.dropped)
  const goneSizes = gone.map((s) => sizeOf(s.size, lang))
  const share = goneSizes.map((s) => (s / total) * length)
  const small = share.map((v) => v < CAP.min * 1.5)
  let gw = share.map((v, i) => (small[i] ? CAP.min + v / 3 : v))
  const limit = length * CAP.dropMax
  const sum = gw.reduce((a, b) => a + b, 0)
  if (sum > limit) {
    const smallSum = gw.reduce((a, v, i) => a + (small[i] ? v : 0), 0)
    const bigSum = sum - smallSum
    const scale = bigSum > 0 ? Math.max(0, limit - smallSum) / bigSum : 1
    gw = gw.map((v, i) => (small[i] ? v : Math.max(CAP.min, v * scale)))
  }
  const goneTotal = gw.reduce((a, b) => a + b, 0)
  let dx = -CAP.dropGap - goneTotal
  // 떠난 자리: 배열 순서에서 앞에 있던 띠 안 구간의 끝 + 그 사이에 함께 빠진 구간들
  const homes: number[] = []
  let cursor = 0
  let k = 0
  let g = 0
  for (const s of entity.segments) {
    if (s.dropped) {
      homes.push(cursor)
      cursor += gw[g]
      g += 1
    } else {
      cursor = parts[k].x1
      k += 1
    }
  }
  const dropped = gone.map((s, i) => {
    const p = { ...toPart(s, dx, dx + gw[i]), home: homes[i] }
    dx += gw[i]
    return p
  })
  return { parts, room: roomSpan, over: overSpan, dropped, contentEnd }
}

// ── 범례 ──────────────────────────────────────────────────

export type LegendSwatch = 'role' | 'reserved' | 'room' | 'over' | 'dropped'
export type LegendEntry = { label: string; value: string; role: string; swatch: LegendSwatch }

export const LEGEND_TEXT: Record<'room' | 'over' | 'dropped', Text> = {
  room: { ko: '남은 자리', en: 'Room left' },
  over: { ko: '넘침', en: 'Overflow' },
  dropped: { ko: '밀려남', en: 'Dropped' },
}

const num = (n: number) => n.toLocaleString('en-US')

/** 범례 카드의 칸: 띠 안 구간 → 남은 자리 또는 넘침 → 밀려남(합). 창이 없는 띠는 구간만이다 */
export const legendEntries = ({ entity, lang }: { entity: StripEntity; lang: Lang }): LegendEntry[] => {
  const out: LegendEntry[] = kept(entity).map((s) => ({
    label: s.label[lang],
    value: num(sizeOf(s.size, lang)),
    role: s.role,
    swatch: s.reserved ? 'reserved' : 'role',
  }))
  if (!entity.capacity) return out
  const t = stripTotals({ entity, lang })
  if (t.over > 0) out.push({ label: LEGEND_TEXT.over[lang], value: num(t.over), role: 'user', swatch: 'over' })
  else if (!entity.hideRoom) out.push({ label: LEGEND_TEXT.room[lang], value: num(t.room), role: 'slab', swatch: 'room' })
  if (t.dropped > 0) {
    const first = entity.segments.find((s) => s.dropped)!
    out.push({ label: LEGEND_TEXT.dropped[lang], value: num(t.dropped), role: first.role, swatch: 'dropped' })
  }
  return out
}
