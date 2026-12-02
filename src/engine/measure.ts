// 부품의 크기를 글자 수로 어림한다. 그리기 전에 크기를 알아야 배치·선·라벨 자리를 정할 수 있고,
// 같은 함수를 테스트에서도 돌려 겹침을 미리 잡을 수 있다. 어림은 실제보다 조금 넓게 잡는다(겹침보다 여백이 낫다).
import type { Entity, Lang, Mode, PerMode, Tag } from './types'

export const FONT = 13
export const FONT_SMALL = 12
export const LINE = 18

const isHangul = (c: number) =>
  (c >= 0xac00 && c <= 0xd7a3) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f)

const NARROW = new Set(['i', 'l', 'j', 't', 'f', 'r', 'I', '.', ',', ':', ';', '!', "'", '"', '|', '·'])
const MID = new Set(['-', '(', ')', '/', '?', '[', ']', '+', '~', '“', '”', '‘', '’', '='])
const WIDE = new Set(['%', '…', '→', '←', '—', 'm', 'w', 'M', 'W', '@'])

const charEm = (ch: string, mono: boolean) => {
  const code = ch.codePointAt(0) ?? 0
  if (isHangul(code)) return 0.94
  if (mono) return 0.62
  if (ch === ' ') return 0.27
  if (NARROW.has(ch)) return 0.3
  if (MID.has(ch)) return 0.45
  if (WIDE.has(ch)) return 0.88
  if (ch >= '0' && ch <= '9') return 0.6
  if (ch >= 'A' && ch <= 'Z') return 0.68
  return 0.56
}

export const textWidth = ({ text, size, mono = false, bold = false }: { text: string; size: number; mono?: boolean; bold?: boolean }) => {
  let em = 0
  for (const ch of text) em += charEm(ch, mono)
  return Math.ceil(em * size * (bold ? 1.04 : 1))
}

/** 띄어쓰기에서 줄을 바꾼다(한글 keep-all과 같은 규칙). 한 낱말이 폭보다 길면 글자 단위로 자른다. */
export const wrapText = ({ text, size, maxWidth, bold = false }: { text: string; size: number; maxWidth: number; bold?: boolean }) => {
  const fits = (s: string) => textWidth({ text: s, size, bold }) <= maxWidth
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (fits(candidate)) {
      line = candidate
      continue
    }
    if (line) lines.push(line)
    if (fits(word)) {
      line = word
      continue
    }
    // 낱말 하나가 너무 길다 — 글자 단위로 자른다
    let chunk = ''
    for (const ch of word) {
      if (fits(chunk + ch)) chunk += ch
      else {
        lines.push(chunk)
        chunk = ch
      }
    }
    line = chunk
  }
  if (line) lines.push(line)
  return lines
}

/** maxLines를 넘으면 마지막 줄을 줄임표로 끝낸다 */
export const clampLines = ({ lines, maxLines, size, maxWidth }: { lines: string[]; maxLines: number; size: number; maxWidth: number }) => {
  if (lines.length <= maxLines) return { lines, clipped: false }
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (last.length > 0 && textWidth({ text: `${last}…`, size }) > maxWidth) last = last.slice(0, -1)
  kept[maxLines - 1] = `${last.trimEnd()}…`
  return { lines: kept, clipped: true }
}

// ── 부품별 치수 ────────────────────────────────────────────

export const CARD = { w: 104, h: 84 }
export const DEVICE = { w: 64, h: 112, labelGap: 6, labelH: 16 }
export const STORE = { w: 88, h: 84 }
export const TAG = { h: 20, padX: 8, gap: 6, top: 6 }
export const BUBBLE = { padX: 12, padY: 8, tail: 8, nameH: 16 }
export const TILE = { h: 26, padX: 8, gap: 6, captionH: 16, captionGap: 6 }
export const STRIP = { titleH: 18, titleGap: 4, barH: 28, legendGap: 6, legendH: 18, legendItemGap: 12, swatch: 10, minSeg: 3 }
export const BARS = { pad: 10, titleH: 16, titleGap: 6, rowH: 20, rowGap: 2, barW: 52, pctW: 30, colGap: 8 }
export const PANEL = { pad: 12, titleH: 18, titleGap: 4, lineH: 18, splitH: 8, splitGap: 8, legendH: 20, noteGap: 6 }

const pick = ({ text, lang }: { text: { ko: string; en: string }; lang: Lang }) => text[lang]

export const tagRow = ({ tags, lang }: { tags: Tag[] | undefined; lang: Lang }) => {
  if (!tags || tags.length === 0) return { w: 0, h: 0, items: [] as { text: string; tone: Tag['tone']; w: number }[] }
  const items = tags.map((t) => {
    const text = pick({ text: t.text, lang })
    return { text, tone: t.tone, w: textWidth({ text, size: FONT_SMALL, bold: true }) + TAG.padX * 2 }
  })
  const w = items.reduce((sum, it) => sum + it.w, 0) + TAG.gap * (items.length - 1)
  return { w, h: TAG.top + TAG.h, items }
}

/** 넓은 배치·좁은 배치에서 다를 수 있는 값을 고른다 */
export const pickMode = <T,>(value: PerMode<T> | undefined, mode: Mode): T | undefined =>
  value !== null && typeof value === 'object' && 'wide' in (value as object) ? (value as { wide: T; tall: T })[mode] : (value as T | undefined)

type Rect = { x: number; y: number; w: number; h: number }

export type BubbleLayout = {
  kind: 'bubble'
  w: number
  h: number
  name?: string
  lines: string[]
  pending: boolean
  tail: 'left' | 'right' | 'top' | 'bottom'
  /** 꼬리를 뺀 말풍선 몸통 */
  face: Rect
  anchor: Rect
}
export type TokensLayout = {
  kind: 'tokens'
  w: number
  h: number
  caption?: string
  tiles: { text: string; x: number; y: number; w: number }[]
  anchor: Rect
}
export type StripLayout = {
  kind: 'strip'
  w: number
  h: number
  title?: string
  /** 띠 막대. 선은 글자(제목·범례)가 아니라 이 막대에 닿는다 */
  bar: Rect
  /** 채워진 부분의 끝(막대 안 x) */
  contentEnd: number
  segments: { x: number; w: number; role: string; label: string; size: number }[]
  free?: { x: number; w: number; label?: string }
  legend: { x: number; y: number; text: string; role: string }[]
  anchor: Rect
}
export type BarsLayout = { kind: 'bars'; w: number; h: number; title?: string; labelW: number; anchor: Rect }
export type PanelLayout = {
  kind: 'panel'
  w: number
  h: number
  noteLines: string[]
  /** 한 줄의 높이(나뉜 막대가 있으면 막대까지) */
  lineH: number
  anchor: Rect
}
export type FixedLayout = { kind: 'card' | 'device' | 'store'; w: number; h: number; anchor: Rect }

export type BodyLayout = BubbleLayout | TokensLayout | StripLayout | BarsLayout | PanelLayout | FixedLayout

const FREE = { ko: '남은 자리', en: 'free' }

/** 부품의 몸 크기(꼬리표 제외). maxWidth는 무대에서 쓸 수 있는 폭이다. anchor는 선이 닿는 사각형(몸 기준) */
export const measureBody = ({
  entity,
  lang,
  mode,
  maxWidth,
}: {
  entity: Entity
  lang: Lang
  mode: Mode
  maxWidth: number
}): BodyLayout => {
  switch (entity.kind) {
    case 'card':
      return { kind: 'card', w: CARD.w, h: CARD.h, anchor: { x: 0, y: 0, w: CARD.w, h: CARD.h } }
    case 'store':
      return {
        kind: 'store',
        w: STORE.w,
        h: STORE.h + DEVICE.labelGap + DEVICE.labelH,
        anchor: { x: 0, y: 0, w: STORE.w, h: STORE.h },
      }
    case 'device': {
      const labelW = textWidth({ text: pick({ text: entity.label, lang }), size: FONT_SMALL, bold: true })
      const w = Math.max(DEVICE.w, labelW)
      // 선은 아래 이름이 아니라 휴대폰 몸에 닿는다
      return { kind: 'device', w, h: DEVICE.h + DEVICE.labelGap + DEVICE.labelH, anchor: { x: (w - DEVICE.w) / 2, y: 0, w: DEVICE.w, h: DEVICE.h } }
    }
    case 'bubble': {
      const tail = entity.tail ?? 'left'
      const side = tail === 'left' || tail === 'right'
      const limit = Math.min(pickMode(entity.maxWidth, mode) ?? 260, maxWidth)
      const inner = limit - BUBBLE.padX * 2 - (side ? BUBBLE.tail : 0)
      const full = pick({ text: entity.text, lang })
      const words = full.split(/\s+/).filter(Boolean)
      const shown = entity.typing === undefined ? words.length : Math.max(0, Math.min(words.length, entity.typing))
      const pending = shown < words.length
      const visible = words.slice(0, shown).join(' ') + (pending ? ' …' : '')
      const wrapped = wrapText({ text: visible.trim() || '…', size: FONT, maxWidth: inner })
      const { lines } = clampLines({ lines: wrapped, maxLines: entity.maxLines ?? 99, size: FONT, maxWidth: inner })
      const name = entity.name ? pick({ text: entity.name, lang }) : undefined
      const nameW = name ? textWidth({ text: name, size: FONT_SMALL, bold: true }) : 0
      const textW = Math.max(nameW, ...lines.map((l) => textWidth({ text: l, size: FONT })))
      const faceW = Math.min(limit - (side ? BUBBLE.tail : 0), textW + BUBBLE.padX * 2)
      const faceH = BUBBLE.padY * 2 + (name ? BUBBLE.nameH : 0) + lines.length * LINE
      const face = {
        x: tail === 'left' ? BUBBLE.tail : 0,
        y: tail === 'top' ? BUBBLE.tail : 0,
        w: faceW,
        h: faceH,
      }
      return {
        kind: 'bubble',
        w: faceW + (side ? BUBBLE.tail : 0),
        h: faceH + (side ? 0 : BUBBLE.tail),
        name,
        lines,
        pending,
        tail,
        face,
        anchor: face,
      }
    }
    case 'tokens': {
      const limit = Math.min(pickMode(entity.maxWidth, mode) ?? 320, maxWidth)
      const caption = entity.caption ? pick({ text: entity.caption, lang }) : undefined
      const top = caption ? TILE.captionH + TILE.captionGap : 0
      const tiles: TokensLayout['tiles'] = []
      let x = 0
      let y = top
      let widest = caption ? textWidth({ text: caption, size: FONT_SMALL, bold: true }) : 0
      for (const item of entity.items) {
        const text = pick({ text: item, lang })
        // 조각 앞의 띄어쓰기는 조각의 일부지만, 처음 보는 사람에게는 기호가 헷갈려 빼고 그린다
        const w = textWidth({ text: text.trim(), size: FONT }) + TILE.padX * 2
        if (x > 0 && x + w > limit) {
          x = 0
          y += TILE.h + TILE.gap
        }
        tiles.push({ text, x, y, w })
        x += w + TILE.gap
        widest = Math.max(widest, x - TILE.gap)
      }
      return { kind: 'tokens', w: widest, h: y + TILE.h, caption, tiles, anchor: { x: 0, y: top, w: widest, h: y + TILE.h - top } }
    }
    case 'strip': {
      const want = pickMode(entity.width, mode) ?? (mode === 'wide' ? 380 : 300)
      const w = Math.min(want, maxWidth)
      const title = entity.title ? pick({ text: entity.title, lang }) : undefined
      // 글자(제목 → 범례)를 위에, 막대를 맨 아래에 둔다. 선은 막대의 아래·옆으로만 닿는다
      const legend: StripLayout['legend'] = []
      let lx = 0
      let ly = title ? STRIP.titleH + STRIP.titleGap : 0
      for (const s of entity.segments) {
        const text = `${pick({ text: s.label, lang })} ${s.size.toLocaleString('en-US')}`
        const iw = STRIP.swatch + 5 + textWidth({ text, size: FONT_SMALL })
        if (lx > 0 && lx + iw > w) {
          lx = 0
          ly += STRIP.legendH
        }
        legend.push({ x: lx, y: ly, text, role: s.role })
        lx += iw + STRIP.legendItemGap
      }
      const barY = ly + STRIP.legendH + STRIP.legendGap
      const sum = entity.segments.reduce((a, s) => a + s.size, 0)
      // capacity가 없으면 띠 전체가 내용이다. 아주 작은 구간도 보이게 최소 폭만 둔다
      const total = Math.max(entity.capacity ?? sum, sum, 1)
      const minTotal = STRIP.minSeg * entity.segments.length
      const room = Math.max(0, (entity.capacity ? (sum / total) * w : w) - minTotal)
      const shareTotal = Math.max(sum, 1)
      let x = 0
      const segments = entity.segments.map((s) => {
        const sw = STRIP.minSeg + (s.size / shareTotal) * room
        const seg = { x, w: sw, role: s.role, label: pick({ text: s.label, lang }), size: s.size }
        x += sw
        return seg
      })
      const bar = { x: 0, y: barY, w, h: STRIP.barH }
      return {
        kind: 'strip',
        w,
        h: barY + STRIP.barH,
        title,
        bar,
        contentEnd: x,
        segments,
        free: entity.capacity ? { x, w: Math.max(0, w - x), label: FREE[lang] } : undefined,
        legend,
        anchor: bar,
      }
    }
    case 'bars': {
      const title = entity.title ? pick({ text: entity.title, lang }) : undefined
      const labelW = Math.max(...entity.items.map((it) => textWidth({ text: pick({ text: it.label, lang }), size: FONT, bold: true })))
      const w = BARS.pad * 2 + labelW + BARS.colGap + BARS.barW + BARS.colGap + BARS.pctW
      const titleW = title ? textWidth({ text: title, size: FONT_SMALL, bold: true }) + BARS.pad * 2 : 0
      const h =
        BARS.pad * 2 + (title ? BARS.titleH + BARS.titleGap : 0) + entity.items.length * BARS.rowH + (entity.items.length - 1) * BARS.rowGap
      const bw = Math.max(w, titleW)
      return { kind: 'bars', w: bw, h, title, labelW, anchor: { x: 0, y: 0, w: bw, h } }
    }
    case 'panel': {
      const w = Math.min(pickMode(entity.width, mode) ?? (mode === 'wide' ? 280 : 300), maxWidth)
      const noteLines = entity.note
        ? wrapText({ text: pick({ text: entity.note, lang }), size: FONT_SMALL, maxWidth: w - PANEL.pad * 2 })
        : []
      const hasSplit = entity.lines.some((l) => l.split)
      const lineH = hasSplit ? PANEL.lineH + PANEL.splitH + PANEL.splitGap : PANEL.lineH
      const h =
        PANEL.pad * 2 +
        PANEL.titleH +
        PANEL.titleGap +
        (entity.splitParts ? PANEL.legendH : 0) +
        entity.lines.length * lineH +
        (noteLines.length ? PANEL.noteGap + noteLines.length * 16 : 0)
      return { kind: 'panel', w, h, noteLines, lineH, anchor: { x: 0, y: 0, w, h } }
    }
  }
}
