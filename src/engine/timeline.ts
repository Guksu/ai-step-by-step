// N4 타임라인(개발자 과정). 값 → px, 줄 이름 열, 눈금 고르기, 막대 글자와 표시 글자의 자리, 레슨 데이터의 실수를 막는 검사를 순수 함수로만 둔다.
// 치수는 measure.ts(measureCard의 'timeline')가 이 함수를 불러 정하고, 그리기는 entities/Timeline.tsx가 맡는다.
// 글자 자리를 찾지 못하면 그리지 않고 dropped에 적는다. 글자가 모르는 사이에 빠지지 않도록 레슨 테스트가 이 목록이 비었는지 확인한다
import { textWidth } from './measure'
import type { Lang, Mode, Role, TimelineEntity } from './types'

/**
 * 치수. 여백 12, 제목(13 굵게) 줄 18 + 틈 8, 줄 높이 22, 막대 높이 10에 반경 3, 줄 이름 12 굵게, 이름 열과 막대 칸 사이 8,
 * 가로축 칸 20(눈금 선 4 + 눈금 글자 12 고정폭), 글자와 막대·표시 사이 4
 */
export const TL = {
  pad: 12,
  titleSize: 13,
  titleH: 18,
  titleGap: 8,
  rowH: 22,
  barH: 10,
  r: 3,
  labelSize: 12,
  labelGap: 8,
  axisH: 20,
  tickLen: 4,
  tickSize: 12,
  textGap: 4,
} as const

/** 줄 이름 열의 범위(두 언어 가운데 넓은 이름 + 8을 이 안으로 자른다) */
export const TL_LABEL_COL = { wide: [64, 120], tall: [48, 88] } as const
/** 배치마다 줄 수의 상한. 좁은 배치에서 4줄이면 카드 높이가 158이다 */
export const TL_MAX_ROWS = { wide: 7, tall: 4 } as const
/** 넓은 배치의 기본 카드 폭 */
export const TL_WIDTH = 300

export type TimelineBarLayout = {
  id: string
  x: number
  w: number
  role?: Role
  text?: string
  textX?: number
  textAnchor?: 'start' | 'middle' | 'end'
  /** 글자 자리: 막대 안(가운데), 막대 뒤, 막대 앞 */
  textAt?: 'in' | 'after' | 'before'
}

export type TimelineRowLayout = {
  id: string
  /** 줄 위 끝(카드 안 좌표) */
  y: number
  label: string
  /** 막대가 없는 줄이라 이름을 옅게 그린다 */
  muted: boolean
  bars: TimelineBarLayout[]
  mark?: { x: number; text?: string; textX?: number; anchor?: 'start' | 'end' }
}

export type TimelineLayout = {
  kind: 'timeline'
  w: number
  h: number
  pad: number
  title: string
  labelCol: number
  barX0: number
  barW: number
  rows: TimelineRowLayout[]
  /** 가로축 선의 y */
  axisY: number
  ticks: { x: number; text: string; textX: number; anchor: 'start' | 'middle' | 'end' }[]
  /** 자리가 없어 그리지 않은 글자: "{줄}.{막대}" 또는 "{줄}.mark" */
  dropped: string[]
}

/** 카드 높이: 여백 + 제목 + 줄 × 22 + 가로축 + 여백 */
export const timelineHeight = (rows: number) => TL.pad + TL.titleH + TL.titleGap + rows * TL.rowH + TL.axisH + TL.pad

const labelW = (text: string) => textWidth({ text, size: TL.labelSize, bold: true })
const valueW = (text: string) => textWidth({ text, size: TL.tickSize, mono: true })
const markW = (text: string) => textWidth({ text, size: TL.tickSize, bold: true })

/** 레슨 데이터의 실수를 그리기 전에 막는다(오류 없이 잘라 그리면 좁은 화면에서만 뜻이 사라진다) */
export const checkTimeline = (entity: TimelineEntity) => {
  const { rows, span } = entity
  if (rows.length === 0) throw new Error('타임라인: 줄이 하나도 없다')
  if (rows.length > TL_MAX_ROWS.wide) throw new Error(`타임라인: 줄은 많아야 ${TL_MAX_ROWS.wide}개`)
  if (!(span > 0)) throw new Error('타임라인: span은 0보다 커야 한다')
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new Error('타임라인: 같은 줄 id가 둘이다')
  for (const row of rows) {
    if (new Set(row.bars.map((b) => b.id)).size !== row.bars.length) throw new Error(`타임라인: 줄 ${row.id}에 같은 막대 id가 둘이다`)
    for (const b of row.bars) {
      if (b.from < 0 || b.from >= b.to) throw new Error(`타임라인: 막대 ${row.id}.${b.id}의 from은 0 이상이고 to보다 작아야 한다`)
      if (b.to > span) throw new Error(`타임라인: 막대 ${row.id}.${b.id}가 span(${span})을 넘는다`)
    }
    if (row.mark && (row.mark.at < 0 || row.mark.at > span)) throw new Error(`타임라인: 줄 ${row.id}의 표시가 0~span 밖이다`)
    const widest = Math.max(labelW(row.label.ko), labelW(row.label.en))
    if (widest + TL.labelGap > TL_LABEL_COL.wide[1]) throw new Error(`타임라인: 줄 이름 "${row.label.ko}"가 이름 열(${TL_LABEL_COL.wide[1]})보다 길다`)
  }
  for (const t of entity.ticks) if (t.at < 0 || t.at > span) throw new Error(`타임라인: 눈금 ${t.at}이 0~span 밖이다`)
}

/** 줄 이름 열. 언어를 바꿔도 막대 자리가 같도록 두 언어 가운데 넓은 이름 + 8을 배치마다의 범위로 자른다 */
const labelColOf = ({ entity, mode }: { entity: TimelineEntity; mode: Mode }) => {
  const widest = Math.max(...entity.rows.flatMap((r) => [labelW(r.label.ko), labelW(r.label.en)]))
  const [lo, hi] = TL_LABEL_COL[mode]
  return Math.min(hi, Math.max(lo, widest + TL.labelGap))
}

type Span = [number, number]
const overlaps = (a: Span, b: Span) => a[0] < b[1] && b[0] < a[1]

export const timelineLayout = ({ entity, lang, mode, width }: { entity: TimelineEntity; lang: Lang; mode: Mode; width: number }): TimelineLayout => {
  checkTimeline(entity)
  if (entity.rows.length > TL_MAX_ROWS[mode]) throw new Error(`타임라인: ${mode === 'tall' ? '좁은' : '넓은'} 배치는 많아야 ${TL_MAX_ROWS[mode]}줄`)
  const pad = TL.pad
  const w = width
  const labelCol = labelColOf({ entity, mode })
  const barX0 = pad + labelCol
  const barW = w - pad - barX0
  const xOf = (v: number) => barX0 + (v / entity.span) * barW
  const top = pad + TL.titleH + TL.titleGap
  const dropped: string[] = []
  const rows: TimelineRowLayout[] = entity.rows.map((row, i) => {
    const y = top + i * TL.rowH
    const bars: TimelineBarLayout[] = row.bars.map((b) => ({ id: b.id, x: xOf(b.from), w: xOf(b.to) - xOf(b.from), ...(b.role ? { role: b.role } : {}) }))
    // 이 줄에서 이미 차지한 가로 구간(막대와 먼저 놓은 글자). 글자는 이것을 피한다
    const taken: Span[] = bars.map((b) => [b.x - 1, b.x + b.w + 1])
    const free = (s: Span) => s[0] >= barX0 - 0.01 && s[1] <= w - pad + 0.01 && !taken.some((t) => overlaps(t, s))
    row.bars.forEach((b, j) => {
      if (!b.label) return
      const bar = bars[j]
      const text = b.label[lang]
      const tw = valueW(text)
      const others = taken.filter((_, k) => k !== j)
      if (tw + TL.textGap * 2 <= bar.w) {
        Object.assign(bar, { text, textX: bar.x + bar.w / 2, textAnchor: 'middle', textAt: 'in' })
        return
      }
      const after: Span = [bar.x + bar.w + TL.textGap, bar.x + bar.w + TL.textGap + tw]
      const before: Span = [bar.x - TL.textGap - tw, bar.x - TL.textGap]
      const fits = (s: Span) => s[0] >= barX0 - 0.01 && s[1] <= w - pad + 0.01 && !others.some((t) => overlaps(t, s))
      if (fits(after)) {
        Object.assign(bar, { text, textX: after[0], textAnchor: 'start', textAt: 'after' })
        taken.push(after)
      } else if (fits(before)) {
        Object.assign(bar, { text, textX: before[1], textAnchor: 'end', textAt: 'before' })
        taken.push(before)
      } else dropped.push(`${row.id}.${b.id}`)
    })
    let mark: TimelineRowLayout['mark']
    if (row.mark) {
      const x = xOf(row.mark.at)
      const text = row.mark.text[lang]
      const tw = markW(text)
      const right: Span = [x + TL.textGap, x + TL.textGap + tw]
      const left: Span = [x - TL.textGap - tw, x - TL.textGap]
      if (free(right)) mark = { x, text, textX: right[0], anchor: 'start' }
      else if (free(left)) mark = { x, text, textX: left[1], anchor: 'end' }
      else {
        mark = { x }
        dropped.push(`${row.id}.mark`)
      }
    }
    return { id: row.id, y, label: row.label[lang], muted: row.bars.length === 0, bars, ...(mark ? { mark } : {}) }
  })
  const axisY = top + entity.rows.length * TL.rowH + 2
  const shown = mode === 'tall' && entity.ticks.length > 2 ? [entity.ticks[0], entity.ticks[entity.ticks.length - 1]] : entity.ticks
  const ticks = shown.map((t) => {
    const x = xOf(t.at)
    const text = t.text[lang]
    const tw = valueW(text)
    // 글자 가운데를 눈금에 맞추고, 카드 밖으로 나가면 안쪽 끝에 붙인다
    if (x + tw / 2 > w - pad) return { x, text, textX: w - pad, anchor: 'end' as const }
    if (x - tw / 2 < pad) return { x, text, textX: pad, anchor: 'start' as const }
    return { x, text, textX: x, anchor: 'middle' as const }
  })
  return {
    kind: 'timeline',
    w,
    h: timelineHeight(entity.rows.length),
    pad,
    title: entity.title[lang],
    labelCol,
    barX0,
    barW,
    rows,
    axisY,
    ticks,
    dropped,
  }
}
