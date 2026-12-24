// N3 순위 막대(bars 확장): 단계 사이에 옮기는 줄·들어오는 줄·나가는 줄, 순위 차이 글자, 치수(번호, 태그, 잘라 내는 선, "외 n", 좁은 배치),
// 레슨 데이터의 실수를 막는 상한. 새 속성이 없는 막대는 1~18강 그대로다(배치 해시와 픽셀 비교가 확인한다)
import { describe, expect, it } from 'vitest'
import { measureCard, richBars, textWidth } from './measure'
import { barsMoves, checkRankBars, MORE_TEXT, RANK, rankDeltaText, rankedBars } from './rankBars'
import type { BarItem, BarsEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const item = (id: string, p: number, over: Partial<BarItem> = {}): BarItem => ({ id, label: T(`청크 ${id}`, `Chunk ${id}`), p, text: T(p.toFixed(2), p.toFixed(2)), ...over })

const bars = (over: Partial<BarsEntity> = {}): BarsEntity => ({
  kind: 'bars',
  title: T('가까운 청크', 'Nearest chunks'),
  items: ['a', 'b', 'c', 'd'].map((id, i) => item(id, 0.9 - i * 0.1)),
  at: { wide: [0, 0], tall: [0, 0] },
  ...over,
})

const measure = (e: BarsEntity, over: { mode?: 'wide' | 'tall'; lang?: 'ko' | 'en'; stageWidth?: number } = {}) => {
  const mode = over.mode ?? 'wide'
  const b = measureCard({ entity: e, lang: over.lang ?? 'ko', mode, maxWidth: 900, compact: mode === 'tall', stageWidth: over.stageWidth ?? (mode === 'tall' ? 356 : 950) })
  if (b.kind !== 'bars' || !b.rank) throw new Error('순위 막대가 아니다')
  return { body: b, rank: b.rank }
}

describe('barsMoves: 앞 줄 → 새 줄', () => {
  it('같은 id의 자리 차이, 들어온 줄, 나간 줄을 낸다', () => {
    const m = barsMoves({ prev: ['a', 'b', 'c', 'd'], next: ['c', 'a', 'b', 'e'] })
    expect(m.moves).toEqual([
      { id: 'c', from: 2, to: 0 },
      { id: 'a', from: 0, to: 1 },
      { id: 'b', from: 1, to: 2 },
    ])
    expect(m.entered).toEqual(['e'])
    expect(m.exited).toEqual([{ id: 'd', from: 3 }])
  })

  it('자리가 그대로면 옮기는 줄이 없고, 앞 줄이 없으면 모두 들어온다', () => {
    expect(barsMoves({ prev: ['a', 'b'], next: ['a', 'b'] }).moves).toEqual([])
    expect(barsMoves({ prev: [], next: ['a', 'b'] }).entered).toEqual(['a', 'b'])
  })
})

describe('순위 차이 글자', () => {
  it('올라가면 ↑, 내려가면 ↓, 같으면 없다(순위는 1부터)', () => {
    expect(rankDeltaText({ was: 3, rank: 1 })).toBe('↑2')
    expect(rankDeltaText({ was: 1, rank: 2 })).toBe('↓1')
    expect(rankDeltaText({ was: 2, rank: 2 })).toBe('')
    expect(rankDeltaText({ rank: 2 })).toBe('')
  })
})

describe('순위 막대인가', () => {
  it('새 속성이 하나라도 있으면 순위 막대, 없으면 보통 막대다(1~18강)', () => {
    const plain: BarsEntity = { kind: 'bars', items: [{ label: T('안', 'in'), p: 0.5 }], at: { wide: [0, 0], tall: [0, 0] } }
    expect(rankedBars(plain)).toBe(false)
    expect(rankedBars({ ...plain, numbered: true })).toBe(true)
    expect(rankedBars({ ...plain, items: [{ ...plain.items[0], id: 'x' }] })).toBe(true)
    expect(rankedBars({ ...plain, bars: false })).toBe(true)
    // 3강의 형태(rich)와 구별된다. 순위 막대는 rich로 재지 않는다
    expect(richBars(bars({ items: [item('a', 0.5)] }))).toBe(true)
    expect(measure(bars()).body.rich).toBeUndefined()
  })
})

describe('상한: 레슨 데이터의 실수는 오류다', () => {
  it('id는 모두에게 있거나 아무에게도 없고, 같은 id는 둘일 수 없다', () => {
    expect(() => checkRankBars(bars({ items: [item('a', 0.5), { label: T('x', 'x'), p: 0.4 }] }))).toThrow(/id/)
    expect(() => checkRankBars(bars({ items: [item('a', 0.5), item('a', 0.4)] }))).toThrow(/id/)
  })

  it('잘라 내는 선은 1~(줄 수 − 1) 뒤에만 둔다', () => {
    expect(() => checkRankBars(bars({ cutAfter: 0 }))).toThrow(/cutAfter/)
    expect(() => checkRankBars(bars({ cutAfter: 4 }))).toThrow(/cutAfter/)
    expect(() => checkRankBars(bars({ cutAfter: 2 }))).not.toThrow()
  })

  it('태그는 줄마다 둘까지다', () => {
    const tag = { text: T('뜻', 'Meaning') }
    expect(() => checkRankBars(bars({ items: [item('a', 0.5, { tags: [tag, tag, tag] })] }))).toThrow(/tags/)
  })

  it('좁은 배치는 많아야 5줄, 넓은 배치는 많아야 10줄이다(넘는 줄은 maxRows로 "외 n")', () => {
    expect(() => checkRankBars(bars({ maxRows: { wide: 4, tall: 6 } }))).toThrow(/maxRows/)
    const eleven = bars({ items: Array.from({ length: 11 }, (_, i) => item(`i${i}`, 0.9 - i * 0.05)) })
    expect(() => checkRankBars(eleven)).toThrow(/10/)
    expect(() => checkRankBars({ ...eleven, maxRows: { wide: 10, tall: 5 } })).not.toThrow()
    // 숫자 하나는 두 배치 모두의 상한이라 좁은 배치에 10은 오류다
    expect(() => checkRankBars({ ...eleven, maxRows: 10 })).toThrow(/maxRows/)
  })

  it('좁은 배치에서 보이지 않는 줄 뒤의 선은 오류다(선은 보이는 줄 끝까지만 둔다)', () => {
    const e = bars({ items: Array.from({ length: 8 }, (_, i) => item(`i${i}`, 0.9 - i * 0.05)), cutAfter: 6 })
    expect(() => checkRankBars(e)).toThrow(/cutAfter/)
    expect(() => checkRankBars({ ...e, cutAfter: 5 })).not.toThrow()
  })

  it('3강의 뽑기나 집계표와 함께 쓸 수 없다', () => {
    expect(() => checkRankBars(bars({ picks: [{ index: 0 }] }))).toThrow(/picks/)
    expect(() => checkRankBars(bars({ ticks: 10 }))).toThrow(/ticks/)
  })
})

describe('순위 막대의 치수', () => {
  it('번호 열(20)과 차이 글자 열은 켤 때만 이름 앞 자리를 차지한다', () => {
    const plain = measure(bars()).rank
    const numbered = measure(bars({ numbered: true })).rank
    expect(numbered.labelX - plain.labelX).toBe(RANK.numW)
    const moved = measure(bars({ items: bars().items.map((it, i) => (i === 0 ? { ...it, was: 3 } : it)) })).rank
    expect(moved.labelX).toBeGreaterThan(plain.labelX)
    expect(moved.rows[0].delta).toBe('↑2')
    expect(moved.rows[1].delta).toBe('')
  })

  it('맞음·없음 표시는 이름 앞 16 아이콘이다', () => {
    const r = measure(bars({ items: bars().items.map((it, i) => (i === 1 ? { ...it, mark: 'hit' as const } : it)) })).rank
    expect(r.labelX - measure(bars()).rank.labelX).toBe(RANK.mark + RANK.markGap)
    expect(r.rows[1].mark).toBe('hit')
  })

  it('줄은 줄 높이만큼씩 내려가고, 잘라 내는 선 뒤의 줄은 선 높이만큼 더 내려간다', () => {
    const r = measure(bars({ cutAfter: 2 })).rank
    expect(r.rows.map((x) => x.y)).toEqual([0, r.rowH, r.rowH * 2 + RANK.cutH, r.rowH * 3 + RANK.cutH])
    expect(r.cut!.y).toBe(r.rowH * 2)
    expect(r.cut!.text).toBe('여기까지 가져옴')
    expect(measure(bars({ cutAfter: 2, cutLabel: T('상위 2', 'Top 2') }), { lang: 'en' }).rank.cut!.text).toBe('Top 2')
  })

  it('태그는 높이 18 라벨이고, 줄 끝 칸의 폭은 태그 폭의 합이 가장 큰 줄에 맞춘다', () => {
    const tags = (n: number) => Array.from({ length: n }, (_, i) => ({ text: i ? T('글자', 'Keyword') : T('뜻', 'Meaning'), role: 'data' as const }))
    const r = measure(bars({ items: [item('a', 0.9, { tags: tags(2) }), item('b', 0.8, { tags: tags(1) })] })).rank
    const one = (s: string) => textWidth({ text: s, size: 12, bold: true }) + RANK.tagPadX * 2
    expect(r.rows[0].tags.map((t) => t.w)).toEqual([one('뜻'), one('글자')])
    expect(r.tagsW).toBe(one('뜻') + RANK.tagGap + one('글자'))
  })

  it('좁은 배치: 막대가 없고, 무대 폭을 가득 채우고(무대 − 24), 태그는 한 글자다', () => {
    const e = bars({ items: [item('a', 0.9, { tags: [{ text: T('글자', 'Keyword') }] }), item('b', 0.8)] })
    const { body, rank } = measure(e, { mode: 'tall', stageWidth: 356, lang: 'en' })
    expect(rank.barW).toBe(0)
    expect(body.w).toBe(356 - 24)
    expect(rank.rows[0].tags[0].text).toBe('K')
    // short가 있으면 그것을 쓴다
    const s = measure(bars({ items: [item('a', 0.9, { tags: [{ text: T('글자', 'Keyword'), short: T('글', 'Kw') }] })] }), { mode: 'tall', lang: 'en' })
    expect(s.rank.rows[0].tags[0].text).toBe('Kw')
  })

  it('넓은 배치는 막대가 있고, bars: false면 없다', () => {
    expect(measure(bars()).rank.barW).toBeGreaterThan(0)
    expect(measure(bars({ bars: false })).rank.barW).toBe(0)
  })

  it('좁은 배치는 5줄에 "외 n" 한 줄을 더한다(넓은 배치는 maxRows만큼)', () => {
    const e = bars({ items: Array.from({ length: 8 }, (_, i) => item(`i${i}`, 0.9 - i * 0.05)) })
    const tall = measure(e, { mode: 'tall' }).rank
    expect(tall.rows).toHaveLength(5)
    expect(tall.more!.text).toBe(MORE_TEXT.ko(3))
    expect(tall.more!.y).toBe(tall.rowH * 5)
    expect(measure(e).rank.rows).toHaveLength(8)
    expect(measure(e).rank.more).toBeUndefined()
    expect(measure({ ...e, maxRows: { wide: 6, tall: 4 } }).rank.rows).toHaveLength(6)
    expect(measure(e, { lang: 'en', mode: 'tall' }).rank.more!.text).toBe('+3 more')
  })

  it('좁은 배치에서 이름과 값이 한 줄에 들어가지 못하면 모든 줄의 값을 이름 아래로 내린다', () => {
    const long = T('세일 상품의 환불 기간과 사은품을 함께 보내야 하는 이유', 'Why gift items must ship back together with sale returns')
    const e = bars({ items: [item('a', 0.9, { label: long, tags: [{ text: T('뜻', 'Meaning') }] }), item('b', 0.8)] })
    const narrow = measure(e, { mode: 'tall', stageWidth: 294 })
    expect(narrow.rank.stacked).toBe(true)
    expect(narrow.rank.rowH).toBe(RANK.rowH + RANK.stackH)
    // 넓은 무대의 짧은 이름은 한 줄에 들어간다
    expect(measure(bars(), { mode: 'tall', stageWidth: 356 }).rank.stacked).toBe(false)
  })

  it('카드 높이는 여백, 제목, 보이는 줄, 선, "외 n"의 합이다', () => {
    const e = bars({ cutAfter: 2 })
    const { body, rank } = measure(e)
    expect(body.h).toBe(body.pad * 2 + 16 + 10 + rank.rowH * 4 + RANK.cutH - 4)
  })
})
