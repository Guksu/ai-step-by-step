// 창(capacity)이 있는 띠의 수와 기하를 계산한다(docs/design.md 5.2). 화면을 모르는 순수 함수다.
// - 띠 전체 길이가 창이다. 구간은 창 기준 비율로 놓이고, 그 뒤의 빈 칸이 남은 자리다
// - 구간 합이 창보다 크면 넘친 만큼이 띠 끝 너머로 나온다(적게 넘쳐도 보이도록 최소 길이를 둔다)
// - 밀려난 구간은 띠에서 빠져 시작점 앞(−x) 바닥에 놓인다. 빠져나오는 움직임을 그리려면 원래 자리(home)를 알아야 한다
// 창이 없는 띠(1강)는 layout.ts의 stripParts가 맡고, 이 파일은 그 모양을 바꾸지 않는다.
import type { Lang, Mode, PerLang, PerMode, Role, StripEntity, StripSegment, StripSpan, Text } from './types'

export const sizeOf = (v: PerLang<number>, lang: Lang) => (typeof v === 'number' ? v : v[lang])

/**
 * min: 작은 구간의 최소 길이(바닥 단위). 창이 있는 띠는 구간이 대여섯 개라 1강처럼 48로 두면 작은 구간 넷이 띠의 절반을
 *   차지해 큰 구간의 비율이 무너진다. 그래서 48보다 짧게 둔다
 * minFloor: 창이 baseCapacity보다 커서 최소 길이를 줄일 때의 하한(띠 길이에 대한 비율. 넓은 배치 400이면 12)
 * over: 넘친 부분의 최소 길이. overMax: 그 상한(띠 길이에 대한 비율). 아주 많이 넘쳐도 띠 끝 너머로 끝없이 늘지 않게 한다. 넘친 수는 범례에 적힌다
 * dropMax: 밀려난 구간 더미가 쓰는 길이의 상한(띠 길이에 대한 비율)
 * dropGap: 띠 시작점과 밀려난 구간 사이. 아이소메트릭에서는 앞 물건의 윗면이 자기 뒤 바닥을 높이만큼 덮으므로, 띠 높이(26)보다
 *   가까우면 밀려난 구간이 안내 구간의 윗면과 화면에서 겹친다. 그래서 26보다 넓게 둔다(둥근 테두리와 틈까지 40)
 */
export const CAP = { min: 30, minFloor: 0.03, over: 26, overMax: 0.3, dropGap: 40, dropMax: 0.2 } as const

export type StripPart = {
  id?: string
  x0: number
  x1: number
  role: Role
  label: string
  size: number
  reserved?: boolean
  /** 구간 위 라벨의 글 */
  mark?: string
  markAccent?: true
  markSide?: PerMode<'left' | 'right'>
  tone?: 'light'
  /** 9강: 이름표 구간, 빈 칸, 빈 칸의 채움, 옮겨 온 자리, 표시 라벨의 줄(StripSegment와 같은 뜻) */
  tag?: true
  empty?: true
  fill?: { flow: string; pieces: number }
  movedFrom?: string[]
  markRow?: PerMode<0 | 1 | 2 | 3>
  /** 11강: 앞 단계의 띠에 없던 구간이면 불투명도로 나타난다(StripSegment와 같은 뜻) */
  fadeIn?: true
  /** 13강: 머리글 구간(StripSegment와 같은 뜻) */
  header?: true
  /** 구간 위에 한 겹 더 칠하는 덮개(17강의 가린 구간. segOverlay가 읽는다) */
  overlay?: StripOverlay
}

/**
 * 구간 위의 덮개. 17강의 빗금(mask)과 개발자 과정(N1)의 캐시(cache), 숨은 지시(poison), 요약(summary)이 있다.
 * 무늬만 다르고 같은 겹이라서 그리기, 범례, 기다리기가 모두 이 형식 하나만 읽는다. after: 이 흐름(id)이 다 닿은 뒤에 덮개가 나타난다
 */
export type OverlayPattern = 'mask' | 'cache' | 'poison' | 'summary'
export type StripOverlay = { pattern: OverlayPattern; after?: string }

/**
 * 데이터의 덮개를 읽는다. masked와 maskAfter는 17강이 쓰는 이름(빗금)이고, overlay와 overlayAfter가 N1의 이름이다.
 * 둘이 함께 있으면 masked가 먼저다(17강 데이터는 overlay를 쓰지 않는다). after는 덮개가 있을 때만 의미가 있다
 */
export const segOverlay = (s: Pick<StripSegment, 'masked' | 'maskAfter' | 'overlay' | 'overlayAfter'>): StripOverlay | null => {
  if (s.masked) return { pattern: 'mask', ...(s.maskAfter ? { after: s.maskAfter } : {}) }
  if (s.overlay) return { pattern: s.overlay, ...(s.overlayAfter ? { after: s.overlayAfter } : {}) }
  return null
}

// ── 청크 괄호(N1) ─────────────────────────────────────────

/**
 * max: 괄호 수의 상한. 문서 2,000토큰을 200토큰씩 자르면 10이고, 그보다 많으면 좁은 무대에서 괄호 하나가 몇 px밖에 되지 않는다
 * minPx: 화면 위 괄호 길이의 하한. 이보다 짧은 괄호가 하나라도 있으면 모두를 옅은 판 하나로 접는다(끊긴 자리의 빨간 선만 남긴다)
 * rise: 띠 지붕에서 0줄 괄호까지(px), row: 한 줄 더 위(px), stroke: 괄호 판의 굵기(px).
 *   괄호 묶음의 높이는 rise + stroke(한 줄 18) 또는 rise + row + stroke(두 줄 32)이고, 표시 라벨이 그만큼 더 뜬다
 * label: 괄호 이름 글자 크기(넓은 배치만), labelGap: 괄호 판과 이름 사이, inset: 이웃 괄호와 떨어지도록 양 끝을 들이는 화면 거리(px)
 */
export const SPANS = { max: 10, minPx: 12, rise: 14, row: 14, stroke: 4, label: 12, labelGap: 4, inset: 4 } as const

export type SpanRange = { id: string; x0: number; x1: number; row: 0 | 1; tone?: 'bad'; label?: Text }

/**
 * 괄호의 바닥 범위: from 구간의 시작 + fromAt × 그 구간 길이부터 to 구간의 시작 + toAt × 그 길이까지(기본값은 0과 1이라 구간 경계와 같다).
 * 좁은 배치(mode 'tall')는 위로 쌓을 자리가 없으므로 두 줄로 번갈지 않고 한 줄에 잇닿게 놓는다
 */
export const spanRanges = ({ spans, parts, mode = 'wide' }: { spans: readonly StripSpan[]; parts: readonly StripPart[]; mode?: Mode }): SpanRange[] => {
  if (spans.length > SPANS.max) throw new Error(`청크 괄호는 많아야 ${SPANS.max}개다: ${spans.length}개`)
  const find = (id: string) => {
    const p = parts.find((x) => x.id === id)
    if (!p) throw new Error(`청크 괄호가 없는 구간을 가리킨다: ${id}`)
    return p
  }
  return spans.map((sp) => {
    const a = find(sp.from)
    const b = find(sp.to)
    return {
      id: sp.id,
      x0: a.x0 + (a.x1 - a.x0) * (sp.fromAt ?? 0),
      x1: b.x0 + (b.x1 - b.x0) * (sp.toAt ?? 1),
      row: mode === 'tall' ? 0 : (sp.row ?? 0),
      ...(sp.tone ? { tone: sp.tone } : {}),
      ...(sp.label ? { label: sp.label } : {}),
    }
  })
}

/** 괄호가 모두 화면에서 SPANS.minPx 이상인지. 바닥 x 1은 화면에서 길이 k다(iso.ts) */
export const spansReadable = ({ ranges, k }: { ranges: readonly Pick<SpanRange, 'x0' | 'x1'>[]; k: number }) =>
  ranges.every((r) => (r.x1 - r.x0) * k >= SPANS.minPx - 1e-9)

/** 괄호 묶음의 높이(px): 띠 지붕에서 가장 위 괄호 판의 윗변까지. 표시 라벨이 이만큼 더 뜬다. 괄호가 없으면 0 */
export const spansHeight = (ranges: readonly Pick<SpanRange, 'row'>[]) =>
  ranges.length === 0 ? 0 : SPANS.rise + SPANS.stroke + (ranges.some((r) => r.row === 1) ? SPANS.row : 0)

export type DroppedPart = StripPart & {
  /** 띠 안에 있었을 때의 시작 x(띠 시작에서 잰 바닥 길이). 빠져나오는 움직임이 여기서 출발한다 */
  home: number
  /** 더미의 상한 때문에 띠 안에 있을 때보다 짧게 그렸다. 이때는 빠져나오는 움직임 없이 제자리에 내려놓는다 */
  shrunk?: boolean
}

export type Span = { x0: number; x1: number; size: number }

export type CapacityLayout = {
  parts: StripPart[]
  /** 남은 자리(창 − 쓴 양 > 0이고 hideRoom이 아닐 때) */
  room?: Span
  /** 넘친 부분(쓴 양 > 창일 때). 띠 끝(length)에서 시작한다 */
  over?: Span
  dropped: DroppedPart[]
  /** 밀려난 구간 더미가 상한에 걸려 실제 비율보다 짧다. 이때는 더미 옆에 토큰 수("밀려남 2,040")를 글로 붙인다 */
  dropCapped: boolean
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
 * 작은 구간의 최소 길이. 큰 창에서 작은 구간 서넛이 최소 길이를 그대로 받으면 내용이 실제 비율보다 길어 보이므로, 창이 baseCapacity보다 크면
 * 줄인다(하한 minFloor). 줄이는 정도는 비율의 1.25제곱이다(창이 두 배면 0.42배). 비율 그대로 줄이면 좁은 배치(띠 280)의 창 8,000에서
 * 내용이 56%로 보인다(실제 50%)
 */
export const minLength = ({ entity, length }: { entity: StripEntity; length: number }) => {
  const cap = entity.capacity ?? 1
  const base = entity.baseCapacity ?? cap
  return Math.max(Math.min(CAP.min, CAP.minFloor * length), CAP.min * Math.min(1, base / cap) ** 1.25)
}

/**
 * 길이를 나눈다. 비율대로 나눈 길이(share)가 최소 길이의 1.5배보다 짧은 것은 최소 길이 + share의 1/3을 받는다(아주 작아도 보이고, 수가 늘면 함께 자란다).
 * 나머지 큰 것은 남은 길이를 수의 비율대로 받는다. 0인 것은 길이도 0이다.
 * 모두 작거나 작은 것만으로 길이를 넘으면, 받아야 할 길이(작은 것 = 최소 + share/3, 큰 것 = share)의 비율대로 띠를 꼭 채운다
 */
export const allocate = ({ sizes, total, length, min }: { sizes: number[]; total: number; length: number; min: number }) => {
  const share = sizes.map((s) => (s > 0 ? (s / Math.max(1, total)) * length : 0))
  const small = share.map((v, i) => sizes[i] > 0 && v < min * 1.5)
  const want = share.map((v, i) => (sizes[i] <= 0 ? 0 : small[i] ? min + v / 3 : v))
  const smallW = want.reduce((a, v, i) => a + (small[i] ? v : 0), 0)
  const bigSum = sizes.reduce((a, s, i) => a + (small[i] || s <= 0 ? 0 : s), 0)
  if (bigSum === 0 || smallW >= length) {
    const all = want.reduce((a, b) => a + b, 0)
    return want.map((v) => (all > 0 ? (v / all) * length : 0))
  }
  return sizes.map((s, i) => (s <= 0 ? 0 : small[i] ? want[i] : (s / bigSum) * (length - smallW)))
}

/** 창이 있는 띠의 구간·남은 자리·넘침·밀려난 구간(바닥 x, 띠 시작이 0) */
export const capacityLayout = ({ entity, lang, length }: { entity: StripEntity; lang: Lang; length: number }): CapacityLayout => {
  // 13강: 이름표가 붙은 창 띠는 따로 잰다(아래). 2강의 창 띠는 이 함수에서 그대로 잰다
  if (entity.tagged) return taggedCapacityLayout({ entity, lang, length })
  const cap = entity.capacity ?? 1
  const { used, room, over, dropped: droppedSum } = stripTotals({ entity, lang })
  const min = minLength({ entity, length })
  const keep = kept(entity)
  // 남은 자리도 한 칸으로 함께 나눈다. 창이 나오기 전후로 구간 길이가 같도록 hideRoom이어도 넣는다
  const sizes = [...keep.map((s) => sizeOf(s.size, lang)), ...(room > 0 ? [room] : [])]
  const w = allocate({ sizes, total: Math.max(cap, used), length, min })
  const toPart = (s: StripSegment, x0: number, x1: number): StripPart => ({
    id: s.id,
    x0,
    x1,
    role: s.role,
    label: s.label[lang],
    size: sizeOf(s.size, lang),
    ...(s.reserved ? { reserved: true } : {}),
    ...(s.mark ? { mark: s.mark[lang] } : {}),
    ...(s.mark && s.markAccent ? { markAccent: true as const } : {}),
    ...(s.mark && s.markSide ? { markSide: s.markSide } : {}),
    ...(s.tone ? { tone: s.tone } : {}),
  })
  let x = 0
  const parts = keep.map((s, i) => {
    const p = toPart(s, x, x + w[i])
    x += w[i]
    return p
  })
  const contentEnd = x
  const roomSpan = room > 0 && !entity.hideRoom ? { x0: x, x1: x + w[w.length - 1], size: room } : undefined
  const overLen = Math.min(length * CAP.overMax, Math.max(CAP.over, (length * over) / cap))
  const overSpan = over > 0 ? { x0: length, x1: length + overLen, size: over } : undefined

  // 밀려난 구간은 빼기 전의 띠(모든 구간이 들어 있던 띠)에서 잰 길이와 자리를 쓴다. 그래야 빠져나올 때 옮기기만 하면 된다
  const all = entity.segments.map((s) => sizeOf(s.size, lang))
  const whole = used + droppedSum
  const wholeRoom = Math.max(0, cap - whole)
  const wAll = allocate({ sizes: [...all, ...(wholeRoom > 0 ? [wholeRoom] : [])], total: Math.max(cap, whole), length, min })
  const homeOf = (i: number) => wAll.slice(0, i).reduce((a, b) => a + b, 0)
  const { dropped, dropCapped } = dropPile({ entity, length, min, natural: (i) => ({ home: homeOf(i), len: wAll[i] }), toPart: (s, x0, x1) => toPart(s, x0, x1) })
  return { parts, room: roomSpan, over: overSpan, dropped, dropCapped, contentEnd }
}

/**
 * 밀려난 구간 더미. 시작점 앞(−dropGap − 합)부터 차례로 놓는다. natural(i)는 구간 i가 빼기 전 띠에서 있던 자리와 길이다.
 * 더미의 합이 상한(length × dropMax)을 넘으면 큰 것부터 줄이고, 그래도 넘으면 모두 같은 비율로 줄인다(상한은 넘지 않는다).
 * 2강(이름표 없는 창 띠)과 N1(이름표 창 띠)이 같은 규칙을 쓴다
 */
const dropPile = ({
  entity,
  length,
  min,
  natural,
  toPart,
}: {
  entity: StripEntity
  length: number
  min: number
  natural: (i: number) => { home: number; len: number }
  toPart: (s: StripSegment, x0: number, x1: number) => StripPart
}): { dropped: DroppedPart[]; dropCapped: boolean } => {
  const goneIdx = entity.segments.map((s, i) => (s.dropped ? i : -1)).filter((i) => i >= 0)
  const nat = goneIdx.map((i) => natural(i).len)
  let gw = [...nat]
  const limit = length * CAP.dropMax
  const sum = gw.reduce((a, b) => a + b, 0)
  const dropCapped = sum > limit + 1e-6
  if (dropCapped) {
    const isSmall = gw.map((v) => v <= min * 2)
    const smallSum = gw.reduce((a, v, i) => a + (isSmall[i] ? v : 0), 0)
    const bigSum = sum - smallSum
    const scale = bigSum > 0 ? Math.max(0, limit - smallSum) / bigSum : 1
    gw = gw.map((v, i) => (isSmall[i] ? v : Math.max(min, v * scale)))
    const after = gw.reduce((a, b) => a + b, 0)
    if (after > limit) gw = gw.map((v) => (v * limit) / after)
  }
  const goneTotal = gw.reduce((a, b) => a + b, 0)
  let dx = -CAP.dropGap - goneTotal
  const dropped = goneIdx.map((i, j) => {
    const s = entity.segments[i]
    const p: DroppedPart = { ...toPart(s, dx, dx + gw[j]), home: natural(i).home, ...(Math.abs(gw[j] - nat[j]) > 0.5 ? { shrunk: true } : {}) }
    dx += gw[j]
    return p
  })
  return { dropped, dropCapped }
}

// ── 이름표가 붙은 띠(9강, tagged) ───────────────────────────

/**
 * tag: 이름표 구간의 바닥 길이. 이름표는 3토큰이라 실제 비율로는 보이지 않으므로, 띠 높이(26)보다 짧은 구간으로 그려 각 부분이 시작되는 경계선처럼 보이게 한다
 * empty: 빈 챗봇 부분의 바닥 길이(점선 윤곽이 칸으로 읽히는 가장 짧은 길이)
 * min: 작은 구간의 최소 길이. 1강처럼 48로 두면 구간 여섯 개(규칙 둘, 고객 둘, 챗봇, 빈 칸)가 띠의 절반을 넘게 차지해 설정 부분이 작아 보인다
 */
export const TAGGED = { tag: 10, empty: 34, min: 24, header: 7 } as const
/**
 * 16강: 왕복이 여럿 붙어 이름표가 11개, 작은 구간이 13개가 되는 띠(dense). TAGGED 값을 그대로 쓰면 이름표와 작은 구간만으로 띠가 15강의 두 배가 되고
 * 레슨 전체의 맞춤이 0.5까지 줄어든다. 그래서 이름표와 작은 구간의 최소 길이만 줄이고, 칸으로 읽혀야 하는 빈 칸은 그대로 둔다
 */
export const DENSE = { tag: 6, min: 16 } as const

/** 이름표 띠의 고정 길이 구간: 이름표, 머리글, 빈 칸. 0이면 수에 따라 나눠 받는다 */
const fixedLength = (s: StripSegment, dense = false) => (s.tag ? (dense ? DENSE.tag : TAGGED.tag) : s.header ? TAGGED.header : s.empty ? TAGGED.empty : 0)

/** 이름표 띠의 구간 하나를 그릴 때 쓰는 형식으로 바꾼다(9강과 13강이 같은 값을 싣는다) */
const taggedPart = ({ s, lang, x0, x1 }: { s: StripSegment; lang: Lang; x0: number; x1: number }): StripPart => ({
  id: s.id,
  x0,
  x1,
  role: s.role,
  label: s.label[lang],
  size: sizeOf(s.size, lang),
  ...(s.mark ? { mark: s.mark[lang] } : {}),
  ...(s.mark && s.markAccent ? { markAccent: true as const } : {}),
  ...(s.mark && s.markSide ? { markSide: s.markSide } : {}),
  ...(s.mark && s.markRow ? { markRow: s.markRow } : {}),
  ...(s.tone ? { tone: s.tone } : {}),
  ...(s.tag ? { tag: true as const } : {}),
  ...(s.header ? { header: true as const } : {}),
  ...(s.empty ? { empty: true as const } : {}),
  // 채움: 9강은 빈 칸에, 12·13강은 크기가 있는 구간(풀이, 답, 인용한 줄)에 쓴다. 길이는 수에 비례해 정해 두고, 그 안이 차오르는 모습만 그린다
  ...(s.fill ? { fill: s.fill } : {}),
  ...(s.movedFrom ? { movedFrom: s.movedFrom } : {}),
  ...(s.fadeIn ? { fadeIn: true as const } : {}),
  ...(segOverlay(s) ? { overlay: segOverlay(s)! } : {}),
})

/**
 * 9강의 띠: 이름표와 빈 칸은 고정 길이고, 나머지 구간이 남은 길이를 allocate로 나눈다(작은 것 = min + share/3). 띠를 꼭 채운다.
 * 9강은 창을 다루지 않으므로 창이 없는 띠에만 쓴다
 */
export const taggedLayout = ({ entity, lang, length }: { entity: StripEntity; lang: Lang; length: number }): StripPart[] => {
  const dense = !!entity.dense
  const fixedSum = entity.segments.reduce((a, s) => a + fixedLength(s, dense), 0)
  const free = entity.segments.map((s) => (fixedLength(s, dense) ? 0 : sizeOf(s.size, lang)))
  const total = free.reduce((a, b) => a + b, 0)
  const w = allocate({ sizes: free, total, length: Math.max(0, length - fixedSum), min: dense ? DENSE.min : TAGGED.min })
  let x = 0
  return entity.segments.map((s, i) => {
    const len = fixedLength(s, dense) || w[i]
    const part = taggedPart({ s, lang, x0: x, x1: x + len })
    x += len
    return part
  })
}

/**
 * 13강: 창이 있는 이름표 띠. 띠 전체 길이가 창이다. 이름표와 머리글은 고정 길이고, 나머지 구간과 남은 자리가 그 밖의 길이를 allocate로 나눈다
 * (작은 것 = 최소 길이 + share/3. 최소 길이는 2강의 minLength이고 baseCapacity로 줄일 수 있다). 머리글의 길이는 나눈 뒤에 뒤따르는 자료의 길이에서 뺀다(아래).
 * 넘치면 2강처럼 넘친 부분이 띠 끝 너머로 나온다. 밀려난 구간(N1)은 2강과 같은 더미 규칙(dropPile)으로 시작점 앞에 놓는다
 */
const taggedCapacityLayout = ({ entity, lang, length }: { entity: StripEntity; lang: Lang; length: number }): CapacityLayout => {
  const cap = entity.capacity ?? 1
  const { room, over } = stripTotals({ entity, lang })
  const keep = kept(entity)
  // dense(N1): 16강처럼 이름표와 작은 구간의 최소 길이를 줄인다. 없으면 13강 그대로다(최소 길이는 minLength)
  const dense = !!entity.dense
  const fixed = (s: StripSegment) => fixedLength(s, dense)
  // 머리글이 붙어도(7 → 8단계) 다른 구간의 길이가 바뀌지 않도록, 머리글은 길이를 나눌 때 넣지 않고 아래에서 뒤따르는 자료의 길이에서 뺀다
  const fixedSum = keep.reduce((a, s) => a + (s.header ? 0 : fixed(s)), 0)
  const free = [...keep.map((s) => (fixed(s) ? 0 : sizeOf(s.size, lang))), ...(room > 0 ? [room] : [])]
  const total = free.reduce((a, b) => a + b, 0)
  const min = dense ? Math.min(minLength({ entity, length }), DENSE.min) : minLength({ entity, length })
  const w = allocate({ sizes: free, total, length: Math.max(0, length - fixedSum), min })
  // 머리글 하나의 길이는 TAGGED.header다. 뒤의 자료가 머리글을 빼고도 최소 길이 이상이면 그 자료에서 빼고, 아니면(최소 길이에 가까운 작은 자료)
  // 남은 자리에서 뺀다. 남은 자리도 모자라면 띠가 창 길이를 꼭 채우도록 머리글이 아닌 구간 모두에서 비율대로 뺀다
  const roomIdx = room > 0 ? w.length - 1 : -1
  let short = 0
  keep.forEach((s, i) => {
    if (!s.header) return
    const j = keep.findIndex((t, k) => k > i && !fixed(t))
    if (j >= 0 && w[j] - TAGGED.header >= min) w[j] -= TAGGED.header
    else if (roomIdx >= 0 && w[roomIdx] - TAGGED.header >= min) w[roomIdx] -= TAGGED.header
    else short += TAGGED.header
  })
  if (short > 0) {
    const sum = w.reduce((a, b) => a + b, 0)
    for (let i = 0; i < w.length; i++) w[i] *= Math.max(0, sum - short) / Math.max(1, sum)
  }
  let x = 0
  const parts = keep.map((s, i) => {
    const len = fixed(s) || w[i]
    const part = taggedPart({ s, lang, x0: x, x1: x + len })
    x += len
    return part
  })
  const contentEnd = x
  const roomSpan = room > 0 && !entity.hideRoom ? { x0: x, x1: x + w[w.length - 1], size: room } : undefined
  const overLen = Math.min(length * CAP.overMax, Math.max(CAP.over, (length * over) / cap))
  const overSpan = over > 0 ? { x0: length, x1: length + overLen, size: over } : undefined
  if (!entity.segments.some((s) => s.dropped)) return { parts, room: roomSpan, over: overSpan, dropped: [], dropCapped: false, contentEnd }
  // 밀려난 구간(N1: 기억과 압축의 "오래된 것부터 뺌")은 빼기 전의 띠(밀려남을 지운 같은 띠)를 같은 방식으로 재서 자리와 길이를 얻는다.
  // 빼기 전에는 모든 구간이 들어 있으므로 그 띠의 구간 i가 곧 segments의 i다
  const before = taggedCapacityLayout({ entity: { ...entity, segments: entity.segments.map((s) => (s.dropped ? { ...s, dropped: undefined } : s)) }, lang, length }).parts
  const { dropped, dropCapped } = dropPile({
    entity,
    length,
    min,
    natural: (i) => ({ home: before[i].x0, len: before[i].x1 - before[i].x0 }),
    toPart: (s, x0, x1) => taggedPart({ s, lang, x0, x1 }),
  })
  return { parts, room: roomSpan, over: overSpan, dropped, dropCapped, contentEnd }
}

// ── 범례 ──────────────────────────────────────────────────

export type LegendSwatch = 'role' | 'light' | 'reserved' | 'room' | 'over' | 'dropped' | 'tag' | 'gap' | 'header' | 'masked' | 'cache' | 'poison' | 'summary'

/** 덮개의 범례 예시. 17강의 빗금은 예전 이름 'masked'를 그대로 쓴다 */
const overlaySwatch = (o: StripOverlay): LegendSwatch => (o.pattern === 'mask' ? 'masked' : o.pattern)
/**
 * id: 띠 구간의 id(구간 칸만). 스타일이 한 구간의 색 표시만 고를 수 있게 한다(4강 규칙).
 * word: 값이 수가 아니라 글이다(10강 "빠진 정보: 받지 못함"). 고정폭으로 그리면 띄어쓰기가 벌어지므로 본문 글꼴로 재고 그린다
 */
export type LegendEntry = { label: string; value: string; role: string; swatch: LegendSwatch; id?: string; word?: true; roles?: string[] }

/** 이름표 예시에 늘 그리는 세 역할(9강: 설정, 고객, 챗봇) */
export const TAG_ROLES = ['system', 'user', 'model'] as const

/**
 * 9강: 구간 하나(anchor)가 정해 둔 바닥 길이가 되는 띠 길이를 구한다. taggedLayout이 길이를 나누는 방식에서 거꾸로 찾는다.
 * 레슨이 allocate의 계산을 베껴 거꾸로 풀면 엔진의 계산이 바뀔 때 모르는 사이에 어긋난다. 그래서 엔진이 taggedLayout을 직접 불러 찾는다.
 * 그 구간의 길이는 띠 길이에 따라 끊김 없이 늘어나므로(작은 구간이 큰 구간이 되는 경계에서도 min + share/3 = share) 이분 탐색으로 충분하다
 */
export const anchoredLength = ({ entity, lang, id, length }: { entity: StripEntity; lang: Lang; id: string; length: number }) => {
  const seg = entity.segments.find((s) => s.id === id)
  if (!seg || seg.tag || seg.empty) throw new Error(`anchoredLength: 길이를 나눠 받는 구간이 아니다: ${id}`)
  const lenAt = (total: number) => {
    const p = taggedLayout({ entity, lang, length: total }).find((x) => x.id === id)!
    return p.x1 - p.x0
  }
  let lo = 0
  let hi = Math.max(1, length)
  while (lenAt(hi) < length) hi *= 2
  for (let i = 0; i < 60; i += 1) {
    const mid = (lo + hi) / 2
    if (lenAt(mid) < length) lo = mid
    else hi = mid
  }
  // 띠 길이는 화면 좌표로 쓰이므로 0.01 단위면 충분하고, 배치마다 같은 값이 나온다
  return Math.round(hi * 100) / 100
}

export const LEGEND_TEXT: Record<'room' | 'over' | 'dropped' | 'tag' | 'gap' | 'notReceived' | 'header', Text> = {
  room: { ko: '남은 자리', en: 'Room left' },
  over: { ko: '넘침', en: 'Overflow' },
  dropped: { ko: '밀려남', en: 'Dropped' },
  tag: { ko: '이름표', en: 'Tags' },
  gap: { ko: '빠진 정보', en: 'Gaps' },
  notReceived: { ko: '받지 못함', en: 'not received' },
  header: { ko: '머리글', en: 'Headers' },
}

const num = (n: number) => n.toLocaleString('en-US')

/**
 * 9강의 범례: 이름, 역할, 면이 같은 구간을 처음 나온 자리에 한 줄로 묶는다. 수가 모두 같으면 "30×2"(같은 글이 두 번 붙었다)로,
 * 다르면 합(고객 10 + 26 = 36)으로 적는다. 이름표는 모두 맨 뒤 한 줄("3×5")로 묶는다.
 * 빈 칸: legend: false(9강 빈 챗봇 부분)는 두지 않는다. 그 밖의 빈 칸(10강 부탁에서 빠진 정보)은 토큰이 아니라 받지 못한 자리라서
 * 수 대신 글 한 줄 "빠진 정보: 받지 못함"으로 맨 뒤에 묶는다. 그래서 범례의 수를 더하면 띠의 합과 같다
 */
const taggedLegend = ({ entity, lang }: { entity: StripEntity; lang: Lang }): LegendEntry[] => {
  const groups: { key: string; seg: StripSegment; sizes: number[] }[] = []
  for (const s of kept(entity)) {
    if (s.tag || s.header || s.empty || s.legend === false) continue
    // 번갈아 옅게 그리는 구간(11강)은 면이 달라도 같은 줄에 묶는다. 면은 띠에서 이웃과 구별하려고 바꾼 것일 뿐 내용은 같은 종류다
    // 덮개가 있는 구간(17강 가림, N1의 캐시·숨은 지시·요약)은 이름이 같아도 덮개가 없는 구간과 다른 줄이다(예시도 그 무늬로 그린다)
    const key = `${s.label[lang]}|${s.role}|${s.alternate ? 'alternate' : (s.tone ?? '')}|${segOverlay(s)?.pattern ?? ''}`
    const g = groups.find((x) => x.key === key)
    if (g) g.sizes.push(sizeOf(s.size, lang))
    else groups.push({ key, seg: s, sizes: [sizeOf(s.size, lang)] })
  }
  const value = (sizes: number[]) => (sizes.length > 1 && sizes.every((v) => v === sizes[0]) ? `${num(sizes[0])}×${sizes.length}` : num(sizes.reduce((a, b) => a + b, 0)))
  const out: LegendEntry[] = groups.map(({ seg, sizes }) => ({
    label: seg.label[lang],
    value: value(sizes),
    role: seg.role,
    swatch: segOverlay(seg) ? overlaySwatch(segOverlay(seg)!) : seg.tone === 'light' ? 'light' : 'role',
    ...(seg.id ? { id: seg.id } : {}),
  }))
  // 머리글(13강)은 이름표 앞에 한 줄로 둔다. 이름표와 같은 형식이다("20×5")
  const headers = kept(entity).filter((s) => s.header)
  if (headers.length) out.push({ label: LEGEND_TEXT.header[lang], value: value(headers.map((s) => sizeOf(s.size, lang))), role: headers[0].role, swatch: 'header' })
  const tags = kept(entity).filter((s) => s.tag)
  if (tags.length) {
    // 예시에는 세 역할을 나란히 그린다. 그 밖의 역할(15강 도구 결과 부분)의 이름표가 있을 때만 그 역할을 뒤에 덧붙인다. 1~14강은 그대로다
    const extra = [...new Set(tags.map((s) => s.role))].filter((r) => !(TAG_ROLES as readonly string[]).includes(r))
    out.push({
      label: LEGEND_TEXT.tag[lang],
      value: value(tags.map((s) => sizeOf(s.size, lang))),
      role: tags[0].role,
      swatch: 'tag',
      ...(extra.length ? { roles: [...TAG_ROLES, ...extra] } : {}),
    })
  }
  const gaps = kept(entity).filter((s) => s.empty && s.legend !== false)
  if (gaps.length) out.push({ label: LEGEND_TEXT.gap[lang], value: LEGEND_TEXT.notReceived[lang], role: gaps[0].role, swatch: 'gap', word: true })
  return out
}

/** 밀려난 구간의 합 한 줄(2강과 N1의 창 띠) */
const droppedEntries = ({ entity, lang }: { entity: StripEntity; lang: Lang }): LegendEntry[] => {
  const t = stripTotals({ entity, lang })
  if (t.dropped <= 0) return []
  const first = entity.segments.find((s) => s.dropped)!
  return [{ label: LEGEND_TEXT.dropped[lang], value: num(t.dropped), role: first.role, swatch: 'dropped' }]
}

/** 창의 남은 자리 또는 넘침 한 줄(2강과 13강) */
const roomEntries = ({ entity, lang }: { entity: StripEntity; lang: Lang }): LegendEntry[] => {
  const t = stripTotals({ entity, lang })
  if (t.over > 0) return [{ label: LEGEND_TEXT.over[lang], value: num(t.over), role: 'user', swatch: 'over' }]
  if (!entity.hideRoom) return [{ label: LEGEND_TEXT.room[lang], value: num(t.room), role: 'slab', swatch: 'room' }]
  return []
}

/** 범례 카드의 칸: 띠 안 구간 → 남은 자리 또는 넘침 → 밀려남(합). 창이 없는 띠는 구간만이다 */
export const legendEntries = ({ entity, lang }: { entity: StripEntity; lang: Lang }): LegendEntry[] => {
  if (entity.tagged && !entity.capacity) return taggedLegend({ entity, lang })
  // 13강: 창이 있는 이름표 띠는 이름표 띠의 묶음 뒤에 남은 자리(또는 넘침) 한 줄을 둔다
  if (entity.tagged) return [...taggedLegend({ entity, lang }), ...roomEntries({ entity, lang }), ...droppedEntries({ entity, lang })]
  // legend: false인 구간은 띠에만 그리고 범례 칸은 두지 않는다. 3강 4단계의 뽑은 토큰처럼 범례가 한 줄 늘면 좁은 배치의 그림이 줄어들 때 쓴다
  const out: LegendEntry[] = kept(entity).filter((s) => s.legend !== false).map((s) => ({
    label: s.label[lang],
    value: num(sizeOf(s.size, lang)),
    role: s.role,
    swatch: s.reserved ? 'reserved' : s.tone === 'light' ? 'light' : 'role',
    ...(s.id ? { id: s.id } : {}),
  }))
  if (!entity.capacity) return out
  return [...out, ...roomEntries({ entity, lang }), ...droppedEntries({ entity, lang })]
}
