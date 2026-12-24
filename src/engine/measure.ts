// 그림 요소의 크기를 글자 수로 어림한다. 그리기 전에 크기를 알아야 배치·선·라벨 자리를 정할 수 있고,
// 같은 함수를 테스트에서도 돌려 겹침을 미리 잡을 수 있다. 겹치는 것보다 여백이 남는 편이 나으므로 실제보다 조금 넓게 어림한다.
import { checkRankBars, CUT_LABEL, MORE_TEXT, RANK, rankDeltaText, rankedBars, rankShown } from './rankBars'
import { legendEntries, type LegendSwatch } from './strip'
import { timelineLayout, TL_WIDTH, type TimelineLayout } from './timeline'
import type { BarItem, BarsEntity, Role, BlankEntity, BoardEntity, BoardResult, BubbleEntity, CurveEntity, FloatEntity, Lang, Mode, PanelEntity, PanelLine, PerLang, PerMode, StripEntity, Tag, TokensEntity } from './types'

export const FONT = 13
export const FONT_SMALL = 12
/** 말풍선 본문 */
export const FONT_BODY = 14
export const LINE = 18
export const LINE_BODY = 20

const isHangul = (c: number) =>
  (c >= 0xac00 && c <= 0xd7a3) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f)

const NARROW = new Set(['i', 'l', 'j', 't', 'f', 'r', 'I', '.', ',', ':', ';', '!', "'", '"', '|', '·'])
const MID = new Set(['-', '(', ')', '/', '?', '[', ']', '+', '~', '“', '”', '‘', '’', '='])
const WIDE = new Set(['%', '…', '→', '←', '—', 'm', 'w', 'M', 'W', '@'])

const charEm = (ch: string, mono: boolean) => {
  const code = ch.codePointAt(0) ?? 0
  if (isHangul(code)) return 0.94
  if (mono) return 0.62
  if (ch === ' ' || ch === '\u00a0') return 0.27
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

/**
 * 띄어쓰기에서 줄을 바꾼다(한글 keep-all과 같은 규칙). 한 단어가 폭보다 길면 글자 단위로 자른다.
 * 수와 단위("초당 150토큰")를 한 줄에 두려고 줄바꿈하지 않는 띄어쓰기(U+00A0)를 넣은 자리에서는 줄을 바꾸지 않는다
 */
export const wrapText = ({ text, size, maxWidth, bold = false, mono = false }: { text: string; size: number; maxWidth: number; bold?: boolean; mono?: boolean }) => {
  const fits = (s: string) => textWidth({ text: s, size, bold, mono }) <= maxWidth
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/[^\S\u00a0]+/).filter(Boolean)) {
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
    // 단어 하나가 너무 길면 글자 단위로 자른다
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

/** maxLines를 넘으면 마지막 줄을 줄임표로 끝낸다(문장 끝 부호 바로 뒤에는 붙이지 않는다) */
export const clampLines = ({ lines, maxLines, size, maxWidth, mono = false }: { lines: string[]; maxLines: number; size: number; maxWidth: number; mono?: boolean }) => {
  if (lines.length <= maxLines) return { lines, clipped: false }
  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (last.length > 0 && textWidth({ text: `${last}…`, size, mono }) > maxWidth) last = last.slice(0, -1)
  // 문장이 끝난 자리에 줄임표를 바로 붙이면 "있어요.…"처럼 부호가 겹친다. 끝 부호를 떼고 줄임표가 대신 끝을 맡는다
  kept[maxLines - 1] = `${last.trimEnd().replace(/[.!?。！？]+$/u, '')}…`
  return { lines: kept, clipped: true }
}

// ── 떠 있는 카드의 치수 ───────────────────────────────────
// 카드는 화면에 뜬다(아이소메트릭으로 눕히지 않는다). 반경 18, 부드러운 그림자.

export const CARD_R = 18
export const TAG = { h: 20, padX: 8, gap: 6, top: 6 }
export const BUBBLE = { padX: 16, padY: 12, nameH: 18, nameLineH: 16, barH: 8, barGap: 8, moreH: 18 }
/**
 * 문서 카드(N2, look 'doc'): 접힌 모서리의 크기(좁은 배치는 작게), 이름 앞 문서 아이콘의 크기와 이름까지의 틈.
 * 이름 줄은 아이콘과 접힌 모서리 자리를 비운다
 */
export const DOC = { fold: { wide: 12, tall: 8 }, icon: 14, iconGap: 6 } as const
/** 근거 줄 라벨의 높이(줄이 둘이면 한 줄만큼 높다) */
export const sourceHeight = (lines: number) => SOURCE.h + (lines - 1) * SOURCE.lineH
/** 말풍선의 근거 줄(4강): 말풍선 안 아래쪽의 흰 라벨에 아이콘(14)과 글자(12)를 넣는다. 좁으면 "근거 ·" 다음에서 줄을 바꾼다 */
export const SOURCE = { gap: 9, h: 20, lineH: 15, icon: 14, iconGap: 5, inset: 4, padIn: 6 }
export const TILE = { h: 28, padX: 9, gap: 6, captionH: 18, captionGap: 8, pad: 14 }
/** 토큰 카드의 번호 줄과 설명 줄(5강). 번호는 타일 아래의 작은 고정폭 글자, 설명은 타일 아래의 한 줄이다(좁으면 줄을 바꾼다) */
export const TILE_NUM = { gap: 3, h: 15, noteGap: 10, noteLineH: 16 }
export const LEGEND = { pad: 12, titleH: 18, titleGap: 6, rowH: 20, swatch: 12, swatchGap: 6, itemGap: 12, valueGap: 5 }
export const BARS = { pad: 16, titleH: 16, titleGap: 10, rowH: 24, barW: 74, barH: 11, pctW: 36, colGap: 12 }
export const PANEL = { pad: 16, titleH: 18, titleGap: 10, legendH: 22, labelH: 20, detailH: 18, barH: 10, barGap: 6, caseGap: 12, noteGap: 8 }
/** 요약표의 작은 막대 그림(3강 9단계): 세로 막대 높이·폭·틈, 줄과의 틈 */
export const SPARK = { h: 30, w: 12, gap: 5, top: 8 }

/** 토큰 하나가 대략 몇 글자인지 정한 예시. 2단계의 설명(한글은 흔히 한두 글자)에 맞췄다 */
export const CHARS_PER_PIECE: Record<Lang, number> = { ko: 1.5, en: 3.5 }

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

/** 언어마다 다를 수 있는 값(PerLang)에서 그 언어의 값을 고른다. 5강과 6강의 지도 좌표, 6강 단어 줄의 보는 단어와 강도에 쓴다 */
export const pickLang = <T,>(value: PerLang<T> | undefined, lang: Lang): T | undefined =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && 'ko' in (value as object) ? (value as { ko: T; en: T })[lang] : (value as T | undefined)

export type BubbleLayout = {
  kind: 'bubble'
  w: number
  h: number
  name?: string
  /** 이름이 말풍선 폭보다 길면 줄을 바꾼다(3강: 좁은 무대의 "1.5였다면 · 틀린 답"). 한 줄이면 [name] */
  nameLines: string[]
  lines: string[]
  /** 아직 다 쓰지 않았다(끝에 …) */
  pending: boolean
  /** "… +N토큰" 줄 */
  more?: string
  /** 토큰 수 막대의 채움(0~1) */
  bar?: number
  /** 본문 글자 크기와 줄 높이(좁은 배치는 13/18) */
  font: number
  lineH: number
  /** 근거 줄(4강). 없으면 1~3강과 같은 치수다 */
  source?: { text: string; lines: string[]; bad: boolean; unknown: boolean }
  /** 글 안의 표시가 있으면(10강) 줄마다 표시로 나눈 조각. 조각을 이으면 그 줄의 글과 같다 */
  spans?: BubbleSpan[][]
  /** 문서 카드(N2)만: 접힌 모서리 크기와 고정폭 글인지 */
  doc?: { fold: number; mono: boolean }
}
export type BubbleMark = 'bad' | 'extra' | 'poison'
export type BubbleSpan = { text: string; mark?: BubbleMark }

/**
 * 줄마다 표시 조각으로 나눈다. 표시는 글 전체에서 찾고(쓰는 중이면 앞부분만 보여도 그만큼 표시한다), 줄의 글자를 앞에서부터
 * 글 전체의 글자와 맞춰 간다. 줄 사이의 띄어쓰기는 건너뛰고, 맞지 않는 글자(줄임표, 쓰는 중의 "…")는 표시하지 않는다
 */
export const markSpans = ({ full, lines, marks }: { full: string; lines: string[]; marks: { text: string; mark: BubbleMark }[] }): BubbleSpan[][] => {
  const mask: (BubbleMark | undefined)[] = Array.from({ length: full.length }, () => undefined)
  for (const m of marks) {
    if (!m.text) continue
    for (let at = full.indexOf(m.text); at >= 0; at = full.indexOf(m.text, at + m.text.length)) {
      for (let i = at; i < at + m.text.length; i += 1) mask[i] = m.mark
    }
  }
  let offset = 0
  return lines.map((line) => {
    const spans: BubbleSpan[] = []
    let matching = true
    for (let j = 0; j < line.length; j += 1) {
      matching = matching && full[offset + j] === line[j]
      const mark = matching ? mask[offset + j] : undefined
      const last = spans.at(-1)
      if (last && last.mark === mark) last.text += line[j]
      else spans.push(mark ? { text: line[j], mark } : { text: line[j] })
    }
    offset += line.length
    if (full[offset] === ' ') offset += 1
    // 쓰는 중에 "12월 …"처럼 단어 뒤에서 끊기면 밑줄이 빈칸까지 늘어나므로 표시 끝의 띄어쓰기는 표시에서 뺀다
    return spans.flatMap((sp) => {
      const body = sp.text.trimEnd()
      return sp.mark && body.length < sp.text.length && body ? [{ text: body, mark: sp.mark }, { text: sp.text.slice(body.length) }] : [sp]
    })
  })
}
export type TokensLayout = {
  kind: 'tokens'
  w: number
  h: number
  caption?: string
  tiles: { text: string; x: number; y: number; w: number; num?: string }[]
  /** 설명 줄(5강). 없으면 1강과 같다 */
  note?: { lines: string[]; y: number }
}
export type LegendLayout = {
  kind: 'legend'
  w: number
  h: number
  title?: string
  items: { x: number; y: number; label: string; value: string; role: string; ghost: boolean; swatch: LegendSwatch; id?: string; word?: true; roles?: string[] }[]
}
export type BarsLayout = {
  kind: 'bars'
  w: number
  h: number
  title?: string
  labelW: number
  pad: number
  barW: number
  colGap: number
  rowH: number
  /** 3강의 형태(큰 카드, 글자 값, 잘린 후보, 뽑기 띠, 집계표)를 쓰는지. 아니면 1·2강과 똑같이 그린다 */
  rich?: {
    /** 값 칸(%·횟수)의 폭 */
    pctW: number
    /** 맨 오른쪽 칸(빠짐·누구의 뽑기)의 폭. 없으면 0 */
    noteW: number
    /** 줄 안의 가운데(세로) */
    mid: number
    titleFont: number
    titleH: number
    pctFont: number
  }
  /** N3 순위 막대(번호, 태그, 자르는 선, "외 n"). 있으면 RankBars가 그린다 */
  rank?: RankLayout
}

/** 순위 막대 줄 하나(카드 안 좌표). y는 줄 맨 위(제목 아래 첫 줄에서부터), i는 items의 차례 */
export type RankRow = {
  i: number
  id: string
  y: number
  rank: number
  delta: string
  mark?: BarItem['mark']
  label: string
  value: string
  /** 값 글자의 폭(값을 아래로 내린 줄에서 태그를 그 뒤에 놓는다) */
  valueW: number
  /** 막대 길이(0~1, scaleX) */
  fill: number
  tone?: BarItem['tone']
  /** 태그: x는 태그 칸의 왼쪽에서부터 잰다(값을 아래로 내린 줄은 값 뒤에서부터) */
  tags: { text: string; w: number; x: number; role?: Role }[]
}

export type RankLayout = {
  rowH: number
  /** 첫 줄 위(카드 위에서부터) */
  top: number
  numX: number
  deltaX: number
  markX: number
  labelX: number
  barX: number
  /** 막대 폭. 0이면 막대가 없다(좁은 배치이거나 bars: false) */
  barW: number
  /** 값 칸의 오른쪽 끝(값을 내린 줄은 쓰지 않는다) */
  valueX: number
  tagsX: number
  tagsW: number
  colGap: number
  /** 이름과 값이 한 줄에 들어가지 않아 모든 줄의 값과 태그를 이름 아래로 내렸다(좁은 배치) */
  stacked: boolean
  rows: RankRow[]
  cut?: { y: number; text: string; textW: number }
  more?: { y: number; text: string }
}
export type PanelLayout = {
  kind: 'panel'
  w: number
  h: number
  noteLines: string[]
  /** 한 경우(줄)의 높이 */
  caseH: number
  compact: boolean
  /** 좁은 형태에서 이름 칸과 합계 칸의 폭 */
  labelW: number
  valueW: number
  /** 줄마다 위쪽 위치(첫 줄 위에서부터)와 값을 이름 아래로 내렸는지 */
  rows: { y: number; stacked: boolean }[]
  /** 줄들이 차지하는 높이(줄 사이 틈 포함) */
  linesH: number
  /** 줄마다 값의 폭(N8 form이면 여백을 더한 칸의 폭) */
  valueOf: number[]
}

/** 표 카드에서 이름과 값 사이에 남겨야 하는 틈. 이보다 좁으면 그 줄만 값을 이름 아래로 내린다 */
export const PANEL_ROW_GAP = 16
/** 표 줄 이름 앞의 역할 색 점(9강): 반지름과 이름까지의 자리 */
export const PANEL_DOT = { r: 5, w: 16 }
/** N8: 이름 앞 결과 아이콘 열(아이콘 14 + 틈)과 연산 기호 열의 폭, 값 입력칸의 안쪽 여백과 높이 */
export const PANEL_LEAD = { status: 20, op: 14, icon: 14, formPad: 6, formH: 20 }
/** 줄 이름 앞에 오는 것들(역할 점, 결과 아이콘, 연산 기호)의 폭 */
export const panelLeadW = (l: PanelLine) => (l.role ? PANEL_DOT.w : 0) + (l.status ? PANEL_LEAD.status : 0) + (l.op ? PANEL_LEAD.op : 0)

/** 테스트 질문 판(4강). 칸의 자리(카드 안), 아래 세 수 줄의 위쪽 */
export type BoardLayout = {
  kind: 'board'
  w: number
  h: number
  compact: boolean
  /** 칸의 열 수(넓은 형태 1, 좁은 형태 5) */
  cols: number
  pad: number
  cellW: number
  cellH: number
  /** 번호 칸의 폭(고정폭 글꼴) */
  numW: number
  cells: { x: number; y: number }[]
  /** 아래 세 수의 첫 줄 위쪽 */
  countsY: number
  /** slim(11강): 세 수를 이름 없이 아이콘과 수만으로 한 줄에 둔다. countsX는 그 줄의 왼쪽, countW는 한 수의 폭 */
  slim?: { countsX: number; countW: number }
  /** 줄 이름(N9): 줄마다 이름 글자의 왼쪽 x와 세로 가운데 y */
  rowLabels?: { x: number; y: number }[]
  /** 칸 묶음(N9): 묶음 구분선의 양 끝 x와 y, 몇째 묶음인지(of), 이름을 그리는지(좁은 배치이거나 다음 줄로 이어진 선이면 선만 그린다) */
  groups?: { x0: number; x1: number; y: number; of: number; label: boolean }[]
}

/**
 * 빈칸 문장 카드(5강). 문장의 줄마다 글 조각과 빈칸(밑줄 칸)의 자리, 그 아래에 놓일 단어 라벨의 자리
 */
export type BlankLayout = {
  kind: 'blank'
  w: number
  h: number
  pad: number
  title?: string
  titleY: number
  font: number
  lineH: number
  lines: { y: number; runs: ({ x: number; text: string } | { x: number; slot: number })[] }[]
  options: { x: number; y: number; w: number; text: string }[]
}

/**
 * 곡선 카드(8강). 카드 안 좌표: 제목, 세로축 이름(그림 왼쪽 위), 그림 칸(plot), 점들, 가로축 눈금 글자, 가로축 이름(오른쪽 아래),
 * 지금 자리의 점과 값 글자(자리에 따라 오른쪽, 오른쪽 위, 왼쪽 위)
 */
export type CurveLayout = {
  kind: 'curve'
  w: number
  h: number
  pad: number
  title: string
  plot: { x: number; y: number; w: number; h: number }
  pts: { x: number; y: number }[]
  /** 좁은 배치(세로)에는 없다. 카드 제목("오차 곡선")이 세로축의 이름을 겸한다 */
  yName?: { x: number; y: number; text: string }
  xName: { x: number; y: number; text: string }
  ticks: { x: number; y: number; text: string }[]
  now: { x: number; y: number }
  value: { x: number; y: number; text: string; anchor: 'start' | 'end' }
}

export type CardBody = BubbleLayout | TokensLayout | LegendLayout | BarsLayout | PanelLayout | BoardLayout | BlankLayout | CurveLayout | TimelineLayout

const MORE = { ko: (n: number) => `… +${n.toLocaleString('en-US')}토큰`, en: (n: number) => `… +${n.toLocaleString('en-US')} more tokens` }

const nonSpace = (s: string) => s.replace(/\s+/g, '').length

/** 말풍선. 누구의 말인지는 이름 줄로 알 수 있어서 꼬리를 그리지 않는다 */
/** 말풍선 글의 줄(글 안의 줄바꿈)과 단어. U+00A0으로 이은 말("2 p.m.")은 단어 하나로 보고, wrapText처럼 그 자리에서 줄을 바꾸지 않는다 */
const bubbleParas = (full: string) => full.split('\n').map((p) => p.split(/[^\S\u00a0]+/).filter(Boolean))
/** 말풍선 글의 단어 수(쓰는 중에는 한 번에 한 단어씩 늘어난다) */
export const bubbleWords = ({ text, lang }: { text: { ko: string; en: string }; lang: Lang }) => bubbleParas(pick({ text, lang })).flat().length
/**
 * live 말풍선에 보일 단어 수. over가 없으면 도착 하나에 단어 하나다(1~11강).
 * over가 있으면 남은 단어를 도착 수에 비례해 보이고, over번째 도착에서 글 전부를 보인다. 12강에서는 띠의 챗봇 부분을 채우는 흐름을
 * 말풍선도 함께 써서, 언어마다 단어 수가 달라도 말풍선과 띠가 함께 끝난다
 */
export const liveShown = ({ from, arrived, words, over }: { from: number; arrived: number; words: number; over?: number }) => {
  if (over === undefined) return from + arrived
  if (arrived >= over) return words
  // 글이 띠의 마지막 조각과 같은 때에 끝나도록 마지막 도착 전에는 한 단어 이상 남긴다
  return Math.max(0, Math.min(words - 1, from + Math.round(((words - from) * arrived) / over)))
}

/** 말풍선 글의 줄마다 단어 수(13강 live의 줄마다 흐름) */
export const bubbleLineWords = ({ text, lang }: { text: { ko: string; en: string }; lang: Lang }) => bubbleParas(pick({ text, lang })).map((p) => p.length)
/**
 * live의 over가 흐름마다 있을 때(13강): 흐름 i의 도착이 줄 i만 쓴다. 줄마다 liveShown처럼 비례해서 쓰고(마지막 도착 전에는
 * 한 단어 이상 남긴다), 앞 줄이 다 써지기 전에는 다음 줄로 넘어가지 않는다. 인용한 줄과 답 줄을 over 하나로 고르게 나누면
 * 인용하는 동안 답 줄의 첫 단어가 먼저 나왔다. 끝나는 때는 같아서, 마지막 흐름의 마지막 도착에서 글 전부가 보인다
 */
export const liveShownLines = ({ from, arrived, lines, over }: { from: number; arrived: readonly number[]; lines: readonly number[]; over: readonly number[] }) => {
  let total = 0
  for (let i = 0; i < lines.length; i++) {
    const part = liveShown({ from: i === 0 ? from : 0, arrived: arrived[i] ?? 0, words: lines[i], over: over[i] ?? 1 })
    total += part
    if (part < lines[i]) break
  }
  return total
}

export const measureBubble = ({
  entity,
  lang,
  mode,
  maxWidth,
  shown,
}: {
  entity: BubbleEntity
  lang: Lang
  mode: Mode
  maxWidth: number
  /** 보일 토큰 수(live면 도착 수로 정한다). 없으면 entity.typing */
  shown?: number
}): BubbleLayout => {
  const limit = Math.min(pickMode(entity.maxWidth, mode) ?? 260, maxWidth)
  const inner = limit - BUBBLE.padX * 2
  const font = mode === 'tall' ? FONT : FONT_BODY
  const lineH = mode === 'tall' ? LINE : LINE_BODY
  const full = pick({ text: entity.text, lang })
  // 글 안의 줄바꿈(11강의 세 줄 카드)은 줄로 그린다. 줄마다 따로 줄바꿈을 계산하고, 보일 단어 수는 모든 줄을 이어서 센다.
  // 줄바꿈이 없으면 줄이 하나라 1~10강과 같다
  const paras = bubbleParas(full)
  const words = paras.flat()
  const want = shown ?? entity.typing
  const count = want === undefined ? words.length : Math.max(0, Math.min(words.length, want))
  const pending = count < words.length
  const shownParas: string[][] = []
  let left = count
  for (const p of paras) {
    if (left <= 0) break
    shownParas.push(p.slice(0, left))
    left -= p.length
  }
  const visible = shownParas.map((p, i) => p.join(' ') + (pending && i === shownParas.length - 1 ? ' …' : ''))
  // 문서 카드(N2)의 고정폭 글은 고정폭으로 잰다. 말풍선은 mono가 없어서 1~18강 그대로다
  const mono = entity.look === 'doc' && !!entity.mono
  const wrapped = visible.length ? visible.flatMap((t) => wrapText({ text: t.trim() || '…', size: font, maxWidth: inner, mono })) : wrapText({ text: '…', size: font, maxWidth: inner, mono })
  const { lines, clipped } = clampLines({ lines: wrapped, maxLines: pickMode(entity.maxLines, mode) ?? 99, size: font, maxWidth: inner, mono })
  let more: string | undefined
  if (entity.pieces && !pending) {
    // 보인 글자만큼의 토큰을 빼고 남은 토큰 수를 구한다. 글이 앞부분뿐이면(partial) 보인 글자 수 ÷ 토큰당 글자 수를 빼고,
    // 글 전부라면 잘린 비율만큼 남는다
    const total = entity.pieces.total
    const shownChars = nonSpace(lines.join(' ').replace(/…$/, ''))
    const left = entity.pieces.partial
      ? total - Math.round(shownChars / CHARS_PER_PIECE[lang])
      : clipped
        ? total - Math.round((total * shownChars) / Math.max(1, nonSpace(full)))
        : 0
    if (left > 0) more = MORE[lang](left)
  }
  const name = entity.name ? pick({ text: entity.name, lang }) : undefined
  // 문서 카드의 이름 줄은 앞에 문서 아이콘이, 오른쪽 끝에 접힌 모서리가 있어서 그만큼 좁게 줄을 바꾸고 폭은 그만큼 넓게 잰다
  const fold = entity.look === 'doc' ? (mode === 'tall' ? DOC.fold.tall : DOC.fold.wide) : 0
  const nameExtra = entity.look === 'doc' ? DOC.icon + DOC.iconGap + fold : 0
  const nameFull = name ? textWidth({ text: name, size: FONT_SMALL, bold: true }) : 0
  const nameLines = !name ? [] : nameFull > inner - nameExtra ? wrapText({ text: name, size: FONT_SMALL, maxWidth: inner - nameExtra, bold: true }) : [name]
  const nameW = Math.max(0, ...nameLines.map((l) => textWidth({ text: l, size: FONT_SMALL, bold: true }) + nameExtra))
  const moreW = more ? textWidth({ text: more, size: FONT_SMALL, bold: true }) : 0
  // 근거 줄이 한 줄에 들어가지 않으면(320 화면의 좁은 말풍선) "근거 ·" 다음에서 줄을 바꾼다. 말풍선을 넓히면 옆 카드와 겹쳐 그림이 줄어들기 때문이다
  const sourceText = entity.source ? pick({ text: entity.source.text, lang }) : ''
  const sourceRoom = limit - (SOURCE.inset + SOURCE.padIn) * 2 - SOURCE.icon - SOURCE.iconGap
  const sourceLines = !entity.source
    ? []
    : textWidth({ text: sourceText, size: FONT_SMALL, bold: true }) <= sourceRoom || !sourceText.includes(' · ')
      ? [sourceText]
      : [`${sourceText.slice(0, sourceText.indexOf(' · '))} ·`, sourceText.slice(sourceText.indexOf(' · ') + 3)]
  const source = entity.source ? { text: sourceText, lines: sourceLines, bad: entity.source.tone === 'bad', unknown: entity.source.tone === 'unknown' } : undefined
  const sourceW = source ? SOURCE.icon + SOURCE.iconGap + Math.max(...sourceLines.map((l) => textWidth({ text: l, size: FONT_SMALL, bold: true }))) : 0
  const textW = Math.max(nameW, moreW, sourceW, ...lines.map((l) => textWidth({ text: l, size: font, mono })))
  // 토큰 수 막대가 있으면 막대의 길이로 값을 비교할 수 있도록 폭을 값과 상관없이 고정한다
  // 근거 줄은 위에서 "근거 ·" 다음에서 줄을 바꿨다. 그래도 가장 긴 줄이 폭 한도보다 길면 말풍선이 그만큼 넓어진다(근거 줄이 없으면 1~3강과 같다).
  // 좁은 말풍선에도 짧은 근거 줄이 들어가도록 라벨은 말풍선 가장자리 가까이(inset)까지 쓴다
  const sourceMin = source ? sourceW + (SOURCE.inset + SOURCE.padIn) * 2 : 0
  const w = entity.pieces ? limit : Math.max(sourceMin, Math.min(limit, textW + BUBBLE.padX * 2))
  const bar = entity.pieces ? Math.max(0, Math.min(1, entity.pieces.total / Math.max(1, entity.pieces.max))) : undefined
  const h =
    BUBBLE.padY * 2 +
    (name ? BUBBLE.nameH + (nameLines.length - 1) * BUBBLE.nameLineH : 0) +
    (bar !== undefined ? BUBBLE.barH + BUBBLE.barGap : 0) +
    lines.length * lineH +
    (more ? BUBBLE.moreH : 0) +
    (source ? SOURCE.gap + sourceHeight(source.lines.length) : 0)
  const spans = entity.marks?.length
    ? markSpans({ full: words.join(' '), lines, marks: entity.marks.map((m) => ({ text: pick({ text: m.text, lang }), mark: m.tone })) })
    : undefined
  return {
    kind: 'bubble',
    w,
    h,
    name,
    nameLines,
    lines,
    pending,
    more,
    bar,
    font,
    lineH,
    ...(source ? { source } : {}),
    ...(spans ? { spans } : {}),
    ...(entity.look === 'doc' ? { doc: { fold, mono } } : {}),
  }
}

const measureTokens = ({ entity, lang, mode, maxWidth }: { entity: TokensEntity; lang: Lang; mode: Mode; maxWidth: number }): TokensLayout => {
  const limit = Math.min(pickMode(entity.maxWidth, mode) ?? 320, maxWidth) - TILE.pad * 2
  const caption = entity.caption ? pick({ text: entity.caption, lang }) : undefined
  const top = TILE.pad + (caption ? TILE.captionH + TILE.captionGap : 0)
  const tiles: TokensLayout['tiles'] = []
  let x = 0
  let y = 0
  let widest = caption ? textWidth({ text: caption, size: FONT_SMALL, bold: true }) : 0
  const items = Array.isArray(entity.items) ? entity.items.map((it) => pick({ text: it, lang })) : entity.items[lang]
  const nums = !entity.numbers ? undefined : Array.isArray(entity.numbers) ? entity.numbers.map((it) => pick({ text: it, lang })) : entity.numbers[lang]
  // 번호 줄이 있으면 줄 높이가 번호만큼 크다(번호가 없으면 1강과 같은 치수)
  const rowH = TILE.h + (nums ? TILE_NUM.gap + TILE_NUM.h : 0)
  items.forEach((text, i) => {
    // 토큰 앞의 띄어쓰기는 토큰의 일부지만, 띄어쓰기 기호를 처음 보는 사람은 헷갈리므로 빼고 그린다
    const num = nums?.[i]
    const w = Math.max(textWidth({ text: text.trim(), size: FONT }), num ? textWidth({ text: num, size: FONT_SMALL, mono: true }) : 0) + TILE.padX * 2
    if (x > 0 && x + w > limit) {
      x = 0
      y += rowH + TILE.gap
    }
    tiles.push({ text, x: TILE.pad + x, y: top + y, w, ...(num !== undefined ? { num } : {}) })
    x += w + TILE.gap
    widest = Math.max(widest, x - TILE.gap)
  })
  const bottom = top + y + rowH
  if (!entity.note) return { kind: 'tokens', w: widest + TILE.pad * 2, h: bottom + TILE.pad, caption, tiles }
  // 설명 줄: 타일 줄 폭에 맞춰 줄을 바꾼다. 타일 줄보다 길면 한도까지 카드가 넓어진다
  const noteText = pick({ text: entity.note, lang })
  const noteW = Math.min(limit, Math.max(widest, textWidth({ text: noteText, size: FONT_SMALL, bold: true })))
  const lines = wrapText({ text: noteText, size: FONT_SMALL, maxWidth: noteW, bold: true })
  const inner = Math.max(widest, ...lines.map((l) => textWidth({ text: l, size: FONT_SMALL, bold: true })))
  const noteY = bottom + TILE_NUM.noteGap
  return { kind: 'tokens', w: inner + TILE.pad * 2, h: noteY + lines.length * TILE_NUM.noteLineH + TILE.pad - 2, caption, tiles, note: { lines, y: noteY } }
}

/** 띠의 범례 카드: 제목과, 구간마다 색 표시·이름·수를 적은 표. 두 열로 놓아서 단계가 바뀌어도 폭이 거의 같다 */
export const measureLegend = ({
  entity,
  lang,
  maxWidth,
}: {
  entity: StripEntity
  lang: Lang
  maxWidth: number
}): LegendLayout => {
  const title = entity.title ? pick({ text: entity.title, lang }) : undefined
  const ghost = !!entity.ghost
  const titleW = title ? textWidth({ text: title, size: FONT, bold: true }) : 0
  const top = LEGEND.pad + (title ? LEGEND.titleH + LEGEND.titleGap : 0)
  // 칸: 띠 안 구간, 창이 있으면 남은 자리(또는 넘침)와 밀려남(strip.ts)
  const cells = (ghost ? [] : legendEntries({ entity, lang })).map((c) => {
    const w = LEGEND.swatch + LEGEND.swatchGap + textWidth({ text: c.label, size: FONT_SMALL, bold: true }) + LEGEND.valueGap + textWidth({ text: c.value, size: FONT_SMALL, mono: !c.word })
    return { ...c, w }
  })
  // 네 칸까지는 두 열로 놓고(가게 안내·지난 대화 / 질문·답), 폭이 모자라면 한 열로 놓는다
  let cols = Math.min(2, Math.max(1, cells.length))
  const colWidths = (n: number) =>
    Array.from({ length: n }, (_, c) => Math.max(0, ...cells.filter((_, i) => i % n === c).map((x) => x.w)))
  let widths = colWidths(cols)
  if (cols > 1 && widths.reduce((a, b) => a + b, 0) + LEGEND.itemGap * (cols - 1) + LEGEND.pad * 2 > maxWidth) {
    cols = 1
    widths = colWidths(1)
  }
  const items: LegendLayout['items'] = cells.map((c, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const x = LEGEND.pad + widths.slice(0, col).reduce((a, b) => a + b + LEGEND.itemGap, 0)
    return { x, y: top + row * LEGEND.rowH, label: c.label, value: c.value, role: c.role, ghost, swatch: c.swatch, ...(c.id ? { id: c.id } : {}), ...(c.word ? { word: true as const } : {}), ...(c.roles ? { roles: c.roles } : {}) }
  })
  const rows = Math.ceil(cells.length / cols)
  const gridW = widths.reduce((a, b) => a + b, 0) + LEGEND.itemGap * (cols - 1)
  const w = Math.min(maxWidth, Math.max(titleW, gridW) + LEGEND.pad * 2)
  const h = ghost ? LEGEND.pad * 2 + LEGEND.titleH : top + rows * LEGEND.rowH + LEGEND.pad - 4
  return { kind: 'legend', w, h, title, items }
}

/** 3강의 형태를 쓰는 후보 막대인지 본다. 아니면 그림이 한 픽셀도 바뀌지 않도록 1·2강과 똑같이 잰다 */
export const richBars = (entity: BarsEntity) =>
  !!(entity.size || entity.scale || entity.picks || entity.ticks || entity.items.some((it) => it.text || it.cut))

/** 잘린 후보 옆의 글자 */
export const CUT_TEXT = { ko: '빠짐', en: 'cut' }
/** 정답 후보 옆의 글자(8강). 색만으로 정답을 나타내지 않으려고 적는다 */
export const ANSWER_TEXT = { ko: '정답', en: 'answer' }
/** 뽑기 띠 끝의 동그라미. 누구의 뽑기인지(A·B) 적는다 */
export const PICK_BADGE = 20

/** 막대의 값 글자: text가 있으면 그것, 아니면 반올림한 % */
export const barValueText = ({ item, lang }: { item: BarsEntity['items'][number]; lang: Lang }) => (item.text ? item.text[lang] : `${Math.round(item.p * 100)}%`)

const measureRichBars = ({ entity, lang, compact, tight, tall }: { entity: BarsEntity; lang: Lang; compact: boolean; tight: boolean; tall: boolean }): BarsLayout => {
  const large = entity.size === 'large'
  const pad = tight ? 9 : tall ? 12 : compact ? 14 : large ? 18 : BARS.pad
  // 좁은 배치(세로)에서는 옆 칸에 집계표나 말풍선이 나란히 놓이므로 큰 카드가 무대 폭의 반쯤에 들어가야 한다
  const barW = large ? (tight ? 24 : tall ? 36 : compact ? 84 : 130) : tight ? 26 : compact ? 40 : BARS.barW
  const colGap = tight ? 5 : tall ? (large ? 7 : 8) : compact ? 10 : BARS.colGap
  const rowH = large ? (tall ? 25 : 28) : compact ? 22 : BARS.rowH
  const titleFont = large ? FONT : FONT_SMALL
  const pctFont = large && !tight ? FONT : FONT_SMALL
  const title = entity.title ? pick({ text: entity.title, lang }) : undefined
  const labelW = Math.max(...entity.items.map((it) => textWidth({ text: pick({ text: it.label, lang }), size: FONT_BODY, bold: true })))
  // 단계가 바뀌거나 조절 막대를 움직여도 카드 폭이 달라지지 않도록, 큰 카드는 값 칸("100%")과 맨 오른쪽 칸(빠짐·A/B)을 늘 비워 둔다
  const reserve = large ? textWidth({ text: '100%', size: pctFont, mono: true, bold: true }) : 0
  const pctW = Math.max(reserve, ...entity.items.map((it) => textWidth({ text: barValueText({ item: it, lang }), size: pctFont, mono: true, bold: true })))
  const cutText = textWidth({ text: CUT_TEXT[lang], size: FONT_SMALL, bold: true })
  const cutW = large || entity.items.some((it) => it.cut) ? cutText : 0
  // 다른 레슨의 막대 폭이 바뀌지 않도록 "정답" 칸은 정답 줄(8강)이 있는 막대에서만 잰다
  const answerW = entity.items.some((it) => it.tone === 'answer') ? textWidth({ text: ANSWER_TEXT[lang], size: FONT_SMALL, bold: true }) : 0
  const noteW = Math.max(cutW, answerW, large || entity.picks?.some((p) => p.who) ? PICK_BADGE : 0)
  const w = pad * 2 + labelW + colGap + barW + colGap + pctW + (noteW ? colGap + noteW : 0)
  const titleW = title ? textWidth({ text: title, size: titleFont, bold: true }) + pad * 2 : 0
  const titleH = large ? 18 : BARS.titleH
  const h = pad * 2 + (title ? titleH + BARS.titleGap : 0) + entity.items.length * rowH - 4
  return { kind: 'bars', w: Math.max(w, titleW), h, title, labelW, pad, barW, colGap, rowH, rich: { pctW, noteW, mid: (rowH - 4) / 2, titleFont, titleH, pctFont } }
}

/**
 * N3 순위 막대: [번호][순위 차이][맞음/없음][이름] … [막대][값][태그]. 좁은 배치에서는 막대 없이 무대 폭을 가득 쓰고(무대 − 24),
 * 줄은 많아야 5 + "외 n", 태그는 한 글자다. 이름과 값이 한 줄에 들어가지 않으면 모든 줄의 값과 태그를 이름 아래로 내린다
 */
const measureRankBars = ({ entity, lang, mode, compact, tight, stageWidth }: { entity: BarsEntity; lang: Lang; mode: Mode; compact: boolean; tight: boolean; stageWidth?: number }): BarsLayout => {
  checkRankBars(entity)
  const tall = mode === 'tall'
  const pad = tight ? 9 : tall ? 12 : compact ? 14 : BARS.pad
  const colGap = tight ? 5 : tall ? 8 : compact ? 10 : BARS.colGap
  const title = entity.title ? pick({ text: entity.title, lang }) : undefined
  const shown = rankShown({ entity, mode })
  const items = entity.items.slice(0, shown)
  const tagText = (t: NonNullable<BarItem['tags']>[number]) => (tall ? (t.short ? pick({ text: t.short, lang }) : [...pick({ text: t.text, lang })][0]) : pick({ text: t.text, lang }))
  const tagsOf = (it: BarItem) => {
    let x = 0
    return (it.tags ?? []).map((t) => {
      const text = tagText(t)
      const w = textWidth({ text, size: FONT_SMALL, bold: true }) + RANK.tagPadX * 2
      const out = { text, w, x, ...(t.role ? { role: t.role } : {}) }
      x += w + RANK.tagGap
      return out
    })
  }
  const tagRows = items.map(tagsOf)
  const tagsW = Math.max(0, ...tagRows.map((r) => (r.length ? r[r.length - 1].x + r[r.length - 1].w : 0)))
  const deltas = items.map((it, i) => rankDeltaText({ was: it.was, rank: i + 1 }))
  // 단계가 바뀌어도 이름 자리가 움직이지 않도록, 앞 순위를 적은 줄이 하나라도 있으면 순위 차이 칸을 비워 둔다
  const deltaW = entity.items.some((it) => it.was !== undefined) ? Math.max(textWidth({ text: '↑9', size: FONT_SMALL, mono: true, bold: true }), ...deltas.map((d) => textWidth({ text: d, size: FONT_SMALL, mono: true, bold: true }))) + RANK.deltaGap : 0
  const markW = entity.items.some((it) => it.mark) ? RANK.mark + RANK.markGap : 0
  const numW = entity.numbered ? RANK.numW : 0
  const labelX = pad + numW + deltaW + markW
  const labels = items.map((it) => pick({ text: it.label, lang }))
  const values = items.map((it) => barValueText({ item: it, lang }))
  const labelW = Math.max(0, ...labels.map((t) => textWidth({ text: t, size: FONT_BODY, bold: true })))
  const valueW = Math.max(0, ...values.map((t) => textWidth({ text: t, size: FONT_SMALL, mono: true, bold: true })))
  const barW = tall || entity.bars === false ? 0 : compact ? 40 : BARS.barW
  const natural = labelX + labelW + (barW ? colGap + barW : 0) + colGap + valueW + (tagsW ? colGap + tagsW : 0) + pad
  const titleW = title ? textWidth({ text: title, size: FONT_SMALL, bold: true }) + pad * 2 : 0
  const avail = (stageWidth ?? 356) - 24
  const stacked = tall && natural > avail
  const w = tall ? avail : Math.max(natural, titleW)
  const rowH = RANK.rowH + (stacked ? RANK.stackH : 0)
  const tagsX = w - pad - tagsW
  const valueX = stacked ? labelX : w - pad - (tagsW ? tagsW + colGap : 0)
  const barX = valueX - valueW - colGap - barW
  const cutAfter = entity.cutAfter
  // 막대 길이는 3강과 같은 기준으로 정한다(가장 큰 값이 꽉 차고, whole이면 100%일 때 꽉 찬다). 아주 작은 값도 막대 높이만큼은 보인다
  const max = entity.scale === 'whole' ? 1 : Math.max(...entity.items.map((it) => it.p), 1e-9)
  const fillOf = (p: number) => (p <= 0 || !barW ? 0 : Math.max(BARS.barH / barW, p / max))
  const top = pad + (title ? BARS.titleH + BARS.titleGap : 0)
  const rows: RankRow[] = items.map((it, i) => ({
    i,
    id: it.id ?? String(i),
    y: i * rowH + (cutAfter !== undefined && i >= cutAfter ? RANK.cutH : 0),
    rank: i + 1,
    delta: deltas[i],
    ...(it.mark ? { mark: it.mark } : {}),
    label: labels[i],
    value: values[i],
    valueW: textWidth({ text: values[i], size: FONT_SMALL, mono: true, bold: true }),
    fill: fillOf(it.p),
    ...(it.tone ? { tone: it.tone } : {}),
    tags: tagRows[i],
  }))
  const cutText = cutAfter !== undefined ? pick({ text: entity.cutLabel ?? CUT_LABEL, lang }) : ''
  const cut = cutAfter !== undefined ? { y: cutAfter * rowH, text: cutText, textW: textWidth({ text: cutText, size: FONT_SMALL, bold: true }) } : undefined
  const hidden = entity.items.length - shown
  const listH = shown * rowH + (cut ? RANK.cutH : 0)
  const more = hidden > 0 ? { y: listH, text: MORE_TEXT[lang](hidden) } : undefined
  const h = top + listH + (more ? RANK.moreH : 0) + pad - 4
  return {
    kind: 'bars',
    w,
    h,
    title,
    labelW,
    pad,
    barW,
    colGap,
    rowH,
    rank: { rowH, top, numX: pad, deltaX: pad + numW, markX: pad + numW + deltaW, labelX, barX, barW, valueX, tagsX, tagsW, colGap, stacked, rows, ...(cut ? { cut } : {}), ...(more ? { more } : {}) },
  }
}

/** 좁은 배치에서는 오른쪽 반 칸에 들어가도록 막대와 여백을 줄인다 */
const measureBars = ({ entity, lang, compact, tight, vertical = compact }: { entity: BarsEntity; lang: Lang; compact: boolean; tight: boolean; vertical?: boolean }): BarsLayout => {
  if (richBars(entity)) return measureRichBars({ entity, lang, compact, tight, tall: vertical })
  const tall = compact
  const pad = tight ? 9 : tall ? 12 : BARS.pad
  const barW = tight ? 26 : tall ? 40 : BARS.barW
  const colGap = tight ? 5 : tall ? 8 : BARS.colGap
  const rowH = tall ? 22 : BARS.rowH
  const title = entity.title ? pick({ text: entity.title, lang }) : undefined
  const labelW = Math.max(...entity.items.map((it) => textWidth({ text: pick({ text: it.label, lang }), size: FONT_BODY, bold: true })))
  const pctW = tight ? 26 : tall ? 30 : BARS.pctW
  const w = pad * 2 + labelW + colGap + barW + colGap + pctW
  const titleW = title ? textWidth({ text: title, size: FONT_SMALL, bold: true }) + pad * 2 : 0
  const h = pad * 2 + (title ? BARS.titleH + BARS.titleGap : 0) + entity.items.length * rowH - 4
  return { kind: 'bars', w: Math.max(w, titleW), h, title, labelW, pad, barW, colGap, rowH }
}

/** 요약표의 치수. 좁은 무대에서는 한 경우를 한 줄(이름, 나뉜 막대, 합계)과 글자 줄로 줄인다 */
export const panelDims = (compact: boolean) =>
  compact
    ? { ...PANEL, pad: 12, titleH: 16, titleGap: 6, legendH: 0, labelH: 18, detailH: 15, barH: 8, barGap: 0, caseGap: 6 }
    : PANEL

export const measurePanel = ({
  entity,
  lang,
  mode,
  maxWidth,
  compact,
  stretchTo = maxWidth,
}: {
  entity: PanelEntity
  lang: Lang
  mode: Mode
  maxWidth: number
  compact: boolean
  /** 설명 줄이 잘리지 않도록 늘릴 수 있는 폭의 한도(무대 폭 − 여백). 배치가 카드를 왼쪽으로 당겨 무대 안에 둔다 */
  stretchTo?: number
}): PanelLayout => {
  const d = panelDims(compact)
  // 설명 줄(detail)은 한 줄이라, 잘리지 않도록 폭을 그만큼 늘린다(무대 폭까지). 굵기가 600이라 잰 값에 여유 8%를 더한다
  const detailW = Math.max(0, ...entity.lines.map((l) => (l.detail ? textWidth({ text: pick({ text: l.detail, lang }), size: FONT_SMALL, bold: true }) * 1.08 + d.pad * 2 : 0)))
  const w = Math.min(Math.max(Math.min(pickMode(entity.width, mode) ?? 300, maxWidth), detailW), Math.max(maxWidth, stretchTo))
  const noteLines = entity.note ? wrapText({ text: pick({ text: entity.note, lang }), size: FONT_SMALL, maxWidth: w - d.pad * 2 }) : []
  const hasSplit = entity.lines.some((l) => l.split)
  const hasDetail = entity.lines.some((l) => l.detail)
  // 좁은 형태에서는 막대를 이름과 합계 사이에 둔다(줄이 하나 준다)
  const caseH = d.labelH + (hasDetail ? d.detailH : 0) + (hasSplit && !compact ? d.barGap + d.barH : 0)
  // 역할 색 점, 결과 아이콘, 연산 기호(N8)가 있는 줄은 이름이 그만큼 오른쪽에서 시작한다
  const nameW = (l: PanelLine) => textWidth({ text: pick({ text: l.label, lang }), size: FONT, bold: !l.mono, mono: !!l.mono }) + panelLeadW(l)
  const labelW = compact ? Math.max(...entity.lines.map(nameW)) : 0
  // N8 form: 값을 옅은 칸 안에 그리므로 칸의 안쪽 여백만큼 넓다
  const formW = entity.form ? PANEL_LEAD.formPad * 2 : 0
  const widthOf = (l: PanelLine) => ({
    label: nameW(l),
    // 단어 값은 본문 글꼴(굵게), 숫자 값은 고정폭으로 잰다
    value: (l.word ? textWidth({ text: pick({ text: l.value, lang }), size: FONT, bold: true }) : textWidth({ text: pick({ text: l.value, lang }), size: FONT, mono: true })) + formW,
  })
  const valueW = compact ? Math.max(...entity.lines.map((l) => widthOf(l).value)) : 0
  // 이름과 값이 한 줄에 붙을 만큼 좁은 줄이 하나라도 있으면 그 표의 값을 모두 이름 아래로 내린다(4강 10단계의 좁은 배치).
  // 한 줄만 내리면 값 칸이 섞여 표로 읽히지 않는다. 1~3강의 표는 그림이 바뀌면 안 되므로 표가 stackTight를 켰을 때만 내린다.
  // 막대나 설명 줄이 있는 줄은 자리가 따로 정해져 있어 내리지 않는다
  const inner = w - d.pad * 2
  const canStack = (l: PanelLine) => !!entity.stackTight && !l.split && !l.detail
  const tight = entity.lines.some((l) => {
    const { label, value } = widthOf(l)
    return canStack(l) && label + value + PANEL_ROW_GAP > inner
  })
  let y = 0
  const rows = entity.lines.map((l) => {
    const stacked = tight && canStack(l)
    const row = { y, stacked }
    y += caseH + (stacked ? d.labelH : 0) + d.caseGap
    return row
  })
  const linesH = y - d.caseGap
  const h =
    d.pad * 2 +
    d.titleH +
    d.titleGap +
    (entity.splitParts && !compact ? d.legendH : 0) +
    linesH +
    (noteLines.length ? d.noteGap + noteLines.length * 16 : 0) +
    (entity.spark ? SPARK.top + SPARK.h : 0)
  return { kind: 'panel', w, h, noteLines, caseH, compact, labelW, valueW, rows, linesH, valueOf: entity.lines.map((l) => widthOf(l).value) }
}

// ── 테스트 질문 판(4강) ─────────────────────────────────────

/** 세 결과의 순서(칸의 아이콘을 겹쳐 두는 순서, 아래 세 수의 순서) */
export const BOARD_RESULTS: BoardResult[] = ['grounded', 'unknown', 'made-up']

/**
 * 판의 치수. 넓은 형태는 칸마다 번호, 짧은 이름, 아이콘을 둔다(한 열 열 줄). 좁은 형태는 번호와 아이콘만 둔다(다섯 열 두 줄).
 * 아래에는 세 수를 아이콘, 이름, 수로 한 줄씩 적는다. 좁은 형태에서는 이 줄이 아이콘의 뜻을 알려 주는 범례가 된다
 */
export const BOARD = { font: FONT, small: FONT_SMALL, icon: 16, titleH: 18, titleGap: 10, cellGap: 3, numGap: 8, iconGap: 12, cellPadX: 8, countH: 20, countsGap: 10 }

/** 판이 쓰는 결과(없으면 4강의 셋) */
export const boardResults = (entity: BoardEntity): BoardResult[] => entity.results ?? BOARD_RESULTS

/** 아래 수는 칸과 어긋나지 않도록 칸에서 센다. 판이 쓰는 결과만 키로 둔다 */
export const boardCounts = (entity: BoardEntity): Partial<Record<BoardResult, number>> => {
  const out: Partial<Record<BoardResult, number>> = Object.fromEntries(boardResults(entity).map((r) => [r, 0]))
  // 확인 전(14강)은 결과가 아니라서 세지 않는다
  for (const c of entity.cells) if (c.result !== 'pending') out[c.result] = (out[c.result] ?? 0) + 1
  return out
}

/** slim 판(11강)의 치수: 칸(번호는 위, 아이콘은 아래), 세 수 하나의 폭(아이콘 + 틈 + 수)과 그 사이 */
export const SLIM_BOARD = { cellW: 22, cellH: 38, gap: 3, numY: 14, iconY: 28, countGap: 12, countIconGap: 4, titleGap: 16, rowGap: 6 }
/** 걸린 칸의 점(14강): 칸 오른쪽 위 모서리에 걸친 원. 이 점이 윗줄에 닿지 않도록 두 줄 판의 줄 사이(rowGap)를 벌린다 */
export const BOARD_FLAG = { r: 4.5, dx: -2, dy: 2 }

/** 줄 이름(N9): 이름 글자(작은 굵은 글자)와 칸 사이 */
export const BOARD_ROWS = { gap: 8 } as const
/**
 * 칸 묶음(N9): 줄마다 칸 위에 묶음 이름과 선이 놓일 자리를 둔다(넓은 배치 h, 좁은 배치 tallH). 선은 칸 윗변에서 lineGap 위에 긋고
 * 양 끝은 tick만큼 아래로 꺾는다. 이름의 글자 바닥선은 선에서 labelGap 위에 둔다
 */
export const BOARD_GROUP = { h: 20, tallH: 8, lineGap: 4, tick: 3, labelGap: 4 } as const

/** 앞 결과(N9)와의 비교. 판 결과의 첫째가 좋은 결과라서, 그 결과로 바뀌면 나아진 것이고 그 결과에서 바뀌면 새로 깨진 것이다 */
export const wasTone = ({ entity, cell }: { entity: BoardEntity; cell: BoardEntity['cells'][number] }): 'good' | 'bad' | 'neutral' | null => {
  if (cell.was === undefined || cell.was === cell.result || cell.result === 'pending' || cell.was === 'pending') return null
  const best = boardResults(entity)[0]
  return cell.result === best ? 'good' : cell.was === best ? 'bad' : 'neutral'
}

const measureSlimBoard = ({ entity, lang, tight, tall, maxWidth }: { entity: BoardEntity; lang: Lang; tight: boolean; tall: boolean; maxWidth: number }): BoardLayout => {
  const pad = tight ? 10 : 12
  const n = entity.cells.length
  const S = SLIM_BOARD
  const numW = textWidth({ text: String(n), size: FONT_SMALL, mono: true, bold: true })
  const top = pad + BOARD.titleH + BOARD.titleGap
  // cols(14강)가 있으면 그만큼씩 여러 줄로 놓는다. 없으면 한 줄에 모두 놓는다(11·12·13강 그대로)
  const cols = Math.min(entity.cols ?? n, n)
  const rows = Math.ceil(n / cols)
  // N9: 줄 이름 열의 폭(칸이 그만큼 오른쪽으로 간다)과 줄마다 칸 위에 두는 묶음 자리의 높이. 없으면 0이라 1~26강의 수 그대로다
  const labelColW = entity.rowLabels?.length ? Math.max(...entity.rowLabels.map((t) => textWidth({ text: pick({ text: t, lang }), size: FONT_SMALL, bold: true }))) + BOARD_ROWS.gap : 0
  const band = entity.groups?.length ? (tall ? BOARD_GROUP.tallH : BOARD_GROUP.h) : 0
  const rowY = (r: number) => top + r * (band + S.cellH + S.rowGap) + band
  const cells = entity.cells.map((_, i) => ({ x: pad + labelColW + (i % cols) * (S.cellW + S.gap), y: rowY(Math.floor(i / cols)) }))
  const gridW = labelColW + cols * S.cellW + (cols - 1) * S.gap
  const gridBottom = rowY(rows - 1) + S.cellH
  const extra = {
    ...(labelColW ? { rowLabels: Array.from({ length: rows }, (_, r) => ({ x: pad, y: rowY(r) + S.cellH / 2 })) } : {}),
    ...(band
      ? {
          // 줄을 넘는 묶음은 줄마다 선을 나누고 이름은 첫 선에만 적는다
          groups: entity.groups!.flatMap((g, of) => {
            const out: { x0: number; x1: number; y: number; of: number; label: boolean }[] = []
            for (let r = Math.floor(g.from / cols); r <= Math.floor(g.to / cols); r++) {
              const a = Math.max(g.from, r * cols)
              const b = Math.min(g.to, r * cols + cols - 1)
              out.push({ x0: cells[a].x, x1: cells[b].x + S.cellW, y: rowY(r) - BOARD_GROUP.lineGap, of, label: !tall && out.length === 0 })
            }
            return out
          }),
        }
      : {}),
  }
  const titleW = textWidth({ text: pick({ text: entity.title, lang }), size: FONT, bold: true })
  if (entity.counts === false) {
    // 수 줄 없이 제목과 칸만 둔다(14강)
    const w = pad * 2 + Math.max(gridW, titleW)
    return { kind: 'board', w, h: gridBottom + pad - 4, compact: true, cols, pad, cellW: S.cellW, cellH: S.cellH, numW, cells, countsY: gridBottom, slim: { countsX: pad, countW: 0 }, ...extra }
  }
  const countW = BOARD.icon + S.countIconGap + textWidth({ text: String(n), size: FONT, mono: true, bold: true })
  const k = boardResults(entity).length
  const countsW = k * countW + (k - 1) * S.countGap
  // 세 수는 제목 줄 끝에 둔다. 제목과 한 줄에 들어가지 않으면 칸 아래에 한 줄로 둔다
  const inline = pad * 2 + titleW + S.titleGap + countsW <= maxWidth
  const w = pad * 2 + Math.max(gridW, inline ? titleW + S.titleGap + countsW : Math.max(titleW, countsW))
  const countsY = inline ? pad : gridBottom + BOARD.countsGap
  const h = (inline ? gridBottom : countsY + BOARD.countH) + pad - 4
  return { kind: 'board', w, h, compact: true, cols, pad, cellW: S.cellW, cellH: S.cellH, numW, cells, countsY, slim: { countsX: inline ? w - pad - countsW : pad, countW }, ...extra }
}

export const measureBoard = ({ entity, lang, compact, tight, tall = false, maxWidth = Infinity }: { entity: BoardEntity; lang: Lang; compact: boolean; tight: boolean; tall?: boolean; maxWidth?: number }): BoardLayout => {
  if (entity.slim && (compact || entity.slim === 'always')) return measureSlimBoard({ entity, lang, tight, tall, maxWidth })
  const pad = tight ? 10 : compact ? 12 : 16
  const n = entity.cells.length
  const numW = textWidth({ text: String(n), size: FONT_SMALL, mono: true, bold: true })
  const labelW = compact ? 0 : Math.max(...entity.cells.map((c) => textWidth({ text: pick({ text: c.label, lang }), size: FONT, bold: true })))
  const cols = compact ? 5 : 1
  const rows = Math.ceil(n / cols)
  const padX = compact ? 5 : BOARD.cellPadX
  const cellW = compact ? padX * 2 + numW + 4 + BOARD.icon : padX * 2 + numW + BOARD.numGap + labelW + BOARD.iconGap + BOARD.icon
  const cellH = compact ? 30 : 22
  const gap = compact ? 4 : BOARD.cellGap
  const top = pad + BOARD.titleH + BOARD.titleGap
  const cells = entity.cells.map((_, i) => ({ x: pad + (i % cols) * (cellW + gap), y: top + Math.floor(i / cols) * (cellH + gap) }))
  const gridW = cols * cellW + (cols - 1) * gap
  const countsY = top + rows * cellH + (rows - 1) * gap + BOARD.countsGap
  // 세 수 줄: 아이콘, 이름, (틈), 수. 수는 오른쪽 끝에 맞춘다
  const countW = Math.max(
    ...boardResults(entity).map((r) => BOARD.icon + 6 + textWidth({ text: entity.names[r] ? pick({ text: entity.names[r], lang }) : '', size: FONT_SMALL, bold: true }) + 14 + textWidth({ text: String(n), size: FONT, mono: true, bold: true })),
  )
  const titleW = textWidth({ text: pick({ text: entity.title, lang }), size: FONT, bold: true })
  const w = pad * 2 + Math.max(gridW, countW, titleW)
  const h = countsY + boardResults(entity).length * BOARD.countH + pad - 4
  return { kind: 'board', w, h, compact, cols, pad, cellW, cellH, numW, cells, countsY }
}

// ── 빈칸 문장 카드(5강) ───────────────────────────────────

/** 빈칸 카드의 치수: 빈칸(밑줄 칸)의 폭, 단어 라벨 */
export const BLANK = { pad: 14, titleH: 18, titleGap: 8, slot: 50, lineH: 24, optH: 24, optPadX: 10, optGap: 6, optTop: 10 }
const SLOT = '___'

export const measureBlank = ({ entity, lang, compact, maxWidth }: { entity: BlankEntity; lang: Lang; compact: boolean; maxWidth: number }): BlankLayout => {
  const pad = compact ? 12 : BLANK.pad
  const font = compact ? FONT : FONT_BODY
  const lineH = compact ? 22 : BLANK.lineH
  const inner = maxWidth - pad * 2
  const title = entity.title ? pick({ text: entity.title, lang }) : undefined
  const titleW = title ? textWidth({ text: title, size: FONT_SMALL, bold: true }) : 0
  const top = pad + (title ? BLANK.titleH + BLANK.titleGap : 0)
  // 단어마다 폭을 잰다. 빈칸이 든 단어("___예요")는 앞 글 + 빈칸 + 뒤 글이다
  const words = pick({ text: entity.text, lang }).split(/\s+/).filter(Boolean)
  const space = textWidth({ text: ' ', size: font })
  const wordW = (word: string) => {
    const i = word.indexOf(SLOT)
    if (i < 0) return textWidth({ text: word, size: font })
    return textWidth({ text: word.slice(0, i), size: font }) + BLANK.slot + textWidth({ text: word.slice(i + SLOT.length), size: font })
  }
  const rows: string[][] = [[]]
  let x = 0
  for (const word of words) {
    const w = wordW(word)
    const row = rows[rows.length - 1]
    if (row.length && x + space + w > inner) {
      rows.push([word])
      x = w
    } else {
      x += (row.length ? space : 0) + w
      row.push(word)
    }
  }
  let widest = titleW
  // 단어마다 따로 놓으면 어림한 폭만큼 틈이 들쭉날쭉해지므로, 줄마다 빈칸 사이의 글은 <text> 하나로 그린다(띄어쓰기도 글자 그대로).
  // 어림한 폭은 빈칸의 자리를 정할 때만 쓴다
  const lines = rows.map((row, r) => {
    const runs: BlankLayout['lines'][number]['runs'] = []
    let cx = pad
    row
      .join(' ')
      .split(SLOT)
      .forEach((part, i) => {
        if (i) {
          runs.push({ x: cx, slot: BLANK.slot })
          cx += BLANK.slot
        }
        const text = part.trim()
        if (text) {
          const lead = part.length - part.trimStart().length
          runs.push({ x: cx + (lead ? textWidth({ text: part.slice(0, lead), size: font }) : 0), text })
        }
        cx += part ? textWidth({ text: part, size: font }) : 0
      })
    widest = Math.max(widest, cx - pad)
    return { y: top + r * lineH, runs }
  })
  // 단어 라벨: 문장 아래에 왼쪽부터 놓고, 넘치면 다음 줄로 내린다
  const optY0 = top + lines.length * lineH + BLANK.optTop - 4
  const options: BlankLayout['options'] = []
  let ox = 0
  let oy = 0
  for (const t of entity.options) {
    const text = pick({ text: t, lang })
    const w = textWidth({ text, size: FONT_SMALL, bold: true }) + BLANK.optPadX * 2
    if (ox > 0 && ox + w > inner) {
      ox = 0
      oy += BLANK.optH + BLANK.optGap
    }
    options.push({ x: pad + ox, y: optY0 + oy, w, text })
    ox += w + BLANK.optGap
    widest = Math.max(widest, ox - BLANK.optGap)
  }
  const h = optY0 + oy + BLANK.optH + pad
  return { kind: 'blank', w: Math.min(maxWidth, widest + pad * 2), h, pad, title, titleY: pad, font, lineH, lines, options }
}

/** 곡선 카드의 치수: 여백, 제목, 축 이름 줄, 그림 칸의 높이와 가장 넓은 폭, 눈금 글자 줄, 값 글자와 점 사이 */
export const CURVE = { pad: 14, titleH: 18, titleGap: 8, nameH: 16, nameGap: 6, plotH: 86, plotTall: 48, plotMax: 220, tickGap: 6, tickH: 15, valueGap: 9, dot: 6 }

/**
 * 곡선 카드(8강 6·7단계). 점은 가로로 같은 간격이라 앞쪽 눈금이 넓고(0, 1, 2, 5, 10, 20, 50, 100%), 세로는 0~max다.
 * 카드 폭은 그림 칸에 마지막 눈금 글자의 반을 더한 값이라(그림 칸 오른쪽 끝에 글자 가운데를 맞춘다) 지금 자리가 바뀌어도 같다
 */
export const measureCurve = ({ entity, lang, maxWidth, compact, tall = false }: { entity: CurveEntity; lang: Lang; maxWidth: number; compact: boolean; tall?: boolean }): CurveLayout => {
  const pad = compact ? 12 : CURVE.pad
  const title = pick({ text: entity.title, lang })
  const ticks = entity.ticks.map((t) => ({ ...t, w: textWidth({ text: t.text, size: FONT_SMALL, mono: true }) }))
  const lastTick = ticks.find((t) => t.at === entity.points.length - 1)
  const firstTick = ticks.find((t) => t.at === 0)
  const left = firstTick ? Math.ceil(firstTick.w / 2) : 0
  const right = lastTick ? Math.ceil(lastTick.w / 2) : 0
  const titleW = textWidth({ text: title, size: FONT, bold: true })
  const yNameText = pick({ text: entity.axes.y, lang })
  const xNameText = pick({ text: entity.axes.x, lang })
  const plotW = Math.max(120, Math.min(CURVE.plotMax, maxWidth - pad * 2 - left - right))
  const xNameW = textWidth({ text: xNameText, size: FONT_SMALL, bold: true })
  // 좁은 배치: 가로축 이름은 제목 줄의 오른쪽 끝에 둔다(제목과 18px 띄운다)
  const inner = Math.max(tall ? titleW + 18 + xNameW : titleW, left + plotW + right, tall ? 0 : textWidth({ text: yNameText, size: FONT_SMALL, bold: true }), xNameW)
  const w = inner + pad * 2
  const titleY = pad
  const nameY = titleY + CURVE.titleH + CURVE.titleGap
  // 좁은 배치: 기둥(80층) 아래에 곡선과 후보 막대(넷째 줄까지)가 함께 들어가야 하므로 두 축 이름 줄을 빼고 그림 칸을 낮춘다.
  // 세로축은 카드 제목("오차 곡선")이 이름을 겸하고, 가로축 이름은 제목 줄 오른쪽 끝으로 옮긴다
  const plot = { x: pad + left, y: tall ? nameY : nameY + CURVE.nameH + CURVE.nameGap, w: plotW, h: tall ? CURVE.plotTall : CURVE.plotH }
  const n = entity.points.length
  const pts = entity.points.map((v, i) => ({ x: plot.x + (n > 1 ? (plot.w * i) / (n - 1) : 0), y: plot.y + plot.h * (1 - v / entity.max) }))
  const tickY = plot.y + plot.h + CURVE.tickGap
  const xNameY = tall ? titleY : tickY + CURVE.tickH
  const h = (tall ? tickY + CURVE.tickH : xNameY + CURVE.nameH) + pad - 2
  const now = pts[Math.max(0, Math.min(n - 1, entity.current))]
  const valueText = pick({ text: entity.value, lang })
  // 선이 오른쪽 아래로 내려가 그 위쪽이 비므로 값은 점의 오른쪽 위에 둔다. 첫 점(맨 위)은 오른쪽 옆에, 마지막 점은 왼쪽 위에 둔다
  const i = Math.max(0, Math.min(n - 1, entity.current))
  const value =
    i === 0
      ? { x: now.x + CURVE.valueGap, y: now.y + 4, text: valueText, anchor: 'start' as const }
      : i === n - 1
        ? { x: now.x - CURVE.valueGap, y: now.y - CURVE.valueGap, text: valueText, anchor: 'end' as const }
        : { x: now.x + CURVE.valueGap - 2, y: now.y - CURVE.valueGap, text: valueText, anchor: 'start' as const }
  return {
    kind: 'curve',
    w,
    h,
    pad,
    title,
    plot,
    pts,
    ...(tall ? {} : { yName: { x: pad, y: nameY + 12, text: yNameText } }),
    xName: { x: w - pad, y: tall ? titleY + 13 : xNameY + 12, text: xNameText },
    ticks: ticks.map((t) => ({ x: pts[t.at].x, y: tickY + 11, text: t.text })),
    now,
    value,
  }
}

/** 넓은 배치라도 무대가 이보다 좁으면(1024·1280 화면) 카드를 좁은 배치처럼 줄인다 */
export const COMPACT_BELOW = 820

export const measureCard = ({
  entity,
  lang,
  mode,
  maxWidth,
  shown,
  compact = mode === 'tall',
  stageWidth,
}: {
  entity: FloatEntity
  lang: Lang
  mode: Mode
  maxWidth: number
  shown?: number
  compact?: boolean
  /** 무대 폭. 좁은 배치에서 356보다 좁으면 320 화면에서도 두 카드가 나란히 들어가도록 카드 폭을 그만큼 줄인다 */
  stageWidth?: number
}): CardBody => {
  // 무대가 좁은 넓은 배치에서는 폭을 넓은 값의 85%로 줄이고, 좁은 배치에서는 무대 폭에 비례해 정한다
  const narrowWide = compact && mode === 'wide'
  const want = pickMode('maxWidth' in entity ? entity.maxWidth : undefined, mode) ?? (entity.kind === 'panel' ? (pickMode(entity.width, mode) ?? 300) : 260)
  const tallScale = mode === 'tall' && stageWidth ? Math.min(1, stageWidth / 356) : 1
  const limit = narrowWide ? Math.round(want * 0.85) : Math.round(want * tallScale)
  const tight = mode === 'tall' && (stageWidth ?? 999) < 340
  switch (entity.kind) {
    case 'bubble':
      return measureBubble({ entity, lang, mode, maxWidth: Math.min(maxWidth, limit), shown })
    case 'tokens':
      return measureTokens({ entity, lang, mode, maxWidth: Math.min(maxWidth, limit) })
    case 'bars':
      // 순위 막대(N3)는 따로 잰다. 새 속성이 없는 막대는 1~18강과 같은 방식으로 잰다
      if (rankedBars(entity)) return measureRankBars({ entity, lang, mode, compact, tight, stageWidth })
      return measureBars({ entity, lang, compact, tight, vertical: mode === 'tall' })
    case 'panel':
      return measurePanel({ entity, lang, mode, maxWidth: narrowWide ? Math.min(maxWidth, 270) : Math.min(maxWidth, limit), compact, stretchTo: stageWidth ? stageWidth - 24 : undefined })
    case 'board':
      return measureBoard({ entity, lang, compact, tight, tall: mode === 'tall', maxWidth })
    case 'blank':
      return measureBlank({ entity, lang, compact, maxWidth: Math.min(maxWidth, limit) })
    case 'curve':
      return measureCurve({ entity, lang, compact, maxWidth: Math.min(maxWidth, limit), tall: mode === 'tall' })
    case 'timeline': {
      // N4 타임라인: 좁은 배치는 무대 폭 − 24(순위 막대와 같다), 넓은 배치는 maxWidth(기본 300, 무대가 좁으면 85%)
      if (mode === 'tall') return timelineLayout({ entity, lang, mode, width: (stageWidth ?? 356) - 24 })
      const wantW = pickMode(entity.maxWidth, mode) ?? TL_WIDTH
      return timelineLayout({ entity, lang, mode, width: Math.min(maxWidth, narrowWide ? Math.round(wantW * 0.85) : wantW) })
    }
  }
}
