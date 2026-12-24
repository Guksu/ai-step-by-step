// N4 타임라인의 순수 함수: 값을 px로 바꾸기, 줄 이름 열, 눈금 고르기, 막대 글자 자리(안, 뒤, 앞, 빠짐 차례), 표시, 높이, 검사 오류
import { describe, expect, it } from 'vitest'
import { textWidth } from './measure'
import { checkTimeline, TL, TL_LABEL_COL, timelineHeight, timelineLayout } from './timeline'
import type { TimelineEntity, TimelineRow } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const ROWS: TimelineRow[] = [
  { id: 'rewrite', label: T('다듬기', 'Rewrite'), bars: [{ id: 'rewrite', from: 0, to: 300, role: 'user', label: T('300', '300') }] },
  { id: 'search', label: T('검색', 'Search'), bars: [{ id: 'search', from: 300, to: 650, role: 'data', label: T('350', '350') }] },
  { id: 'read', label: T('읽기', 'Read'), bars: [{ id: 'read', from: 650, to: 1050, role: 'model', label: T('400', '400') }] },
  { id: 'write', label: T('쓰기', 'Write'), bars: [{ id: 'write', from: 1050, to: 2250, role: 'model', label: T('1,200', '1,200') }] },
]
const tl = (over: Partial<TimelineEntity> = {}): TimelineEntity => ({
  kind: 'timeline',
  title: T('질문 하나의 시간 · 밀리초', 'One question · ms'),
  rows: ROWS,
  span: 2500,
  ticks: [
    { at: 0, text: T('0', '0') },
    { at: 1000, text: T('1,000', '1,000') },
    { at: 2000, text: T('2,000', '2,000') },
  ],
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

describe('타임라인 배치(timelineLayout)', () => {
  it('값을 px로 바꾼다: 0은 막대 칸 시작, span은 막대 칸 끝이고, 길이는 비례한다(두 배치)', () => {
    for (const [mode, width] of [
      ['wide', 300],
      ['tall', 270],
    ] as const) {
      const l = timelineLayout({ entity: tl(), lang: 'ko', mode, width })
      expect(l.w).toBe(width)
      expect(l.barX0 + l.barW).toBe(width - TL.pad)
      const bar = (row: number) => l.rows[row].bars[0]
      expect(bar(0).x).toBeCloseTo(l.barX0, 5)
      expect(bar(3).x + bar(3).w).toBeCloseTo(l.barX0 + (2250 / 2500) * l.barW, 5)
      expect(bar(3).w / bar(0).w).toBeCloseTo(1200 / 300, 5)
      // 앞 막대의 끝이 다음 막대의 시작이다
      expect(bar(1).x).toBeCloseTo(bar(0).x + bar(0).w, 5)
    }
  })

  it('줄 이름 열: 두 언어 중 넓은 이름 + 8을 배치마다의 범위로 자른다. 언어를 바꿔도 막대 자리가 같다', () => {
    const widest = Math.max(...ROWS.flatMap((r) => [r.label.ko, r.label.en].map((t) => textWidth({ text: t, size: TL.labelSize, bold: true }))))
    const ko = timelineLayout({ entity: tl(), lang: 'ko', mode: 'wide', width: 300 })
    const en = timelineLayout({ entity: tl(), lang: 'en', mode: 'wide', width: 300 })
    expect(ko.labelCol).toBe(Math.min(TL_LABEL_COL.wide[1], Math.max(TL_LABEL_COL.wide[0], widest + TL.labelGap)))
    expect(en.barX0).toBe(ko.barX0)
    const tall = timelineLayout({ entity: tl(), lang: 'ko', mode: 'tall', width: 270 })
    expect(tall.labelCol).toBeGreaterThanOrEqual(TL_LABEL_COL.tall[0])
    expect(tall.labelCol).toBeLessThanOrEqual(TL_LABEL_COL.tall[1])
    // 짧은 이름이면 열은 하한 값이다
    const short = tl({ rows: [{ id: 'a', label: T('가', 'A'), bars: [] }] })
    expect(timelineLayout({ entity: short, lang: 'ko', mode: 'wide', width: 300 }).labelCol).toBe(TL_LABEL_COL.wide[0])
  })

  it('눈금: 넓은 배치는 모두, 좁은 배치는 처음과 끝만 그린다', () => {
    expect(timelineLayout({ entity: tl(), lang: 'ko', mode: 'wide', width: 300 }).ticks.map((t) => t.text)).toEqual(['0', '1,000', '2,000'])
    const tall = timelineLayout({ entity: tl(), lang: 'ko', mode: 'tall', width: 270 })
    expect(tall.ticks.map((t) => t.text)).toEqual(['0', '2,000'])
    // 눈금 글자는 카드 안에 들어간다
    for (const t of tall.ticks) {
      const w = textWidth({ text: t.text, size: TL.tickSize, mono: true })
      const left = t.anchor === 'start' ? t.textX : t.anchor === 'end' ? t.textX - w : t.textX - w / 2
      expect(left).toBeGreaterThanOrEqual(TL.pad - 0.5)
      expect(left + w).toBeLessThanOrEqual(tall.w - TL.pad + 0.5)
    }
  })

  it('막대 글자: 안에 들어가면 안, 아니면 뒤, 아니면 앞에 두고, 어디에도 자리가 없으면 dropped다', () => {
    const l = timelineLayout({ entity: tl(), lang: 'ko', mode: 'wide', width: 300 })
    expect(l.rows[3].bars[0].textAt).toBe('in')
    expect(l.dropped).toEqual([])
    // 짧은 막대는 안에 들어가지 않으면 뒤에 둔다
    const narrow = tl({ rows: [{ id: 'r', label: T('검색', 'Search'), bars: [{ id: 'b', from: 0, to: 100, role: 'data', label: T('100', '100') }] }] })
    const n = timelineLayout({ entity: narrow, lang: 'ko', mode: 'wide', width: 300 })
    expect(n.rows[0].bars[0].textAt).toBe('after')
    expect(n.rows[0].bars[0].textX).toBeCloseTo(n.rows[0].bars[0].x + n.rows[0].bars[0].w + TL.textGap, 5)
    // 끝에 붙은 짧은 막대는 뒤에 자리가 없으면 앞에 둔다
    const end = tl({ rows: [{ id: 'r', label: T('검색', 'Search'), bars: [{ id: 'b', from: 2400, to: 2500, role: 'data', label: T('100', '100') }] }] })
    const e = timelineLayout({ entity: end, lang: 'ko', mode: 'wide', width: 300 })
    expect(e.rows[0].bars[0].textAt).toBe('before')
    expect(e.rows[0].bars[0].textAnchor).toBe('end')
    // 같은 줄의 다른 막대가 양쪽을 막으면 빠진다
    const boxed = tl({
      rows: [
        {
          id: 'r',
          label: T('검색', 'Search'),
          bars: [
            { id: 'a', from: 0, to: 1200, role: 'data' },
            { id: 'b', from: 1230, to: 1260, role: 'data', label: T('1,234', '1,234') },
            { id: 'c', from: 1290, to: 2500, role: 'data' },
          ],
        },
      ],
    })
    const bx = timelineLayout({ entity: boxed, lang: 'ko', mode: 'wide', width: 300 })
    expect(bx.rows[0].bars[1].text).toBeUndefined()
    expect(bx.dropped).toEqual(['r.b'])
  })

  it('좁은 배치 294 무대(카드 270)에서도 300, 250 같은 짧은 막대의 글자가 빠지지 않는다(막대 뒤로 간다)', () => {
    const rows: TimelineRow[] = ROWS.map((r) => (r.id === 'search' ? { ...r, bars: [{ ...r.bars[0], to: 550, label: T('250', '250') }] } : r))
    for (const lang of ['ko', 'en'] as const) {
      const l = timelineLayout({ entity: tl({ rows }), lang, mode: 'tall', width: 270 })
      expect(l.dropped).toEqual([])
      for (const row of l.rows) expect(row.bars[0].text).toBeDefined()
    }
  })

  it('표시: x는 그 값의 자리이고, 글자는 오른쪽, 왼쪽, 빠짐 차례로 정한다(자기 줄의 막대와 글자를 덮지 않는다)', () => {
    const rows = ROWS.map((r) => (r.id === 'write' ? { ...r, mark: { at: 1050, text: T('첫 글자', 'First token') } } : r))
    for (const lang of ['ko', 'en'] as const)
      for (const [mode, width] of [
        ['wide', 300],
        ['tall', 270],
      ] as const) {
        const l = timelineLayout({ entity: tl({ rows }), lang, mode, width })
        const m = l.rows[3].mark!
        expect(m.x).toBeCloseTo(l.barX0 + (1050 / 2500) * l.barW, 5)
        // 쓰기 막대가 표시의 오른쪽을 차지하므로 글자는 왼쪽에 둔다
        expect(m.anchor).toBe('end')
        expect(m.textX).toBeCloseTo(m.x - TL.textGap, 5)
        const w = textWidth({ text: m.text!, size: TL.tickSize, bold: true })
        expect(m.textX! - w).toBeGreaterThanOrEqual(l.barX0)
        expect(l.dropped).toEqual([])
      }
    // 막대 칸에 자리가 없으면 빠진다
    const full = tl({ rows: [{ id: 'r', label: T('쓰기', 'Write'), bars: [{ id: 'b', from: 0, to: 2500, role: 'model' }], mark: { at: 1250, text: T('첫 글자', 'First token') } }] })
    const f = timelineLayout({ entity: full, lang: 'ko', mode: 'wide', width: 300 })
    expect(f.rows[0].mark!.text).toBeUndefined()
    expect(f.dropped).toEqual(['r.mark'])
  })

  it('높이는 여백 12 + 제목 26 + 줄 × 22 + 가로축 20 + 여백 12라서, 4줄이면 158이다', () => {
    expect(timelineHeight(4)).toBe(158)
    expect(timelineLayout({ entity: tl(), lang: 'ko', mode: 'tall', width: 270 }).h).toBe(158)
    expect(timelineHeight(7)).toBe(158 + 3 * TL.rowH)
  })

  it('막대가 없는 줄은 옅게(muted) 그린다. 이름은 그대로 두고 카드 높이도 같다', () => {
    const rows = ROWS.map((r, i) => (i > 0 ? { ...r, bars: [] } : r))
    const l = timelineLayout({ entity: tl({ rows }), lang: 'ko', mode: 'wide', width: 300 })
    expect(l.rows.map((r) => r.muted)).toEqual([false, true, true, true])
    expect(l.h).toBe(timelineLayout({ entity: tl(), lang: 'ko', mode: 'wide', width: 300 }).h)
  })

  it('같은 입력이면 같은 출력이다', () => {
    const a = timelineLayout({ entity: tl(), lang: 'en', mode: 'tall', width: 300 })
    const b = timelineLayout({ entity: tl(), lang: 'en', mode: 'tall', width: 300 })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('타임라인 검사(checkTimeline)', () => {
  const bad = (over: Partial<TimelineEntity>) => () => checkTimeline(tl(over))
  it('레슨 데이터의 실수를 그리기 전에 막는다', () => {
    expect(() => checkTimeline(tl())).not.toThrow()
    expect(bad({ rows: [] })).toThrow(/줄/)
    expect(bad({ rows: [ROWS[0], ROWS[0]] })).toThrow(/id/)
    expect(bad({ rows: [{ ...ROWS[0], bars: [ROWS[0].bars[0], ROWS[0].bars[0]] }] })).toThrow(/id/)
    expect(bad({ rows: [{ ...ROWS[0], bars: [{ id: 'x', from: 300, to: 300 }] }] })).toThrow(/from/)
    expect(bad({ rows: [{ ...ROWS[0], bars: [{ id: 'x', from: -1, to: 300 }] }] })).toThrow(/from/)
    expect(bad({ rows: [{ ...ROWS[0], bars: [{ id: 'x', from: 0, to: 2600 }] }] })).toThrow(/span/)
    expect(bad({ ticks: [{ at: 2600, text: T('x', 'x') }] })).toThrow(/눈금/)
    expect(bad({ rows: [{ ...ROWS[0], mark: { at: 2600, text: T('x', 'x') } }] })).toThrow(/표시/)
    expect(bad({ rows: Array.from({ length: 8 }, (_, i) => ({ ...ROWS[0], id: `r${i}` })) })).toThrow(/7/)
    expect(bad({ rows: [{ ...ROWS[0], label: T('아주 아주 아주 긴 줄 이름입니다', 'A very very long row name here') }] })).toThrow(/이름/)
  })
  it('좁은 배치는 많아야 4줄이고, 넘으면 오류다(넓은 배치만 그리는 카드는 7줄까지)', () => {
    const five = tl({ rows: Array.from({ length: 5 }, (_, i) => ({ ...ROWS[0], id: `r${i}` })) })
    expect(() => timelineLayout({ entity: five, lang: 'ko', mode: 'wide', width: 300 })).not.toThrow()
    expect(() => timelineLayout({ entity: five, lang: 'ko', mode: 'tall', width: 300 })).toThrow(/4/)
  })
})
