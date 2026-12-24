// N9: 판의 줄 이름(rowLabels), 칸 묶음(groups), 앞 결과(was). 설계는 docs/builder-engine.md N9.
// 셋은 slim 판에만 더한다. 셋이 없는 판은 1~26강 그대로다(치수에 새 키가 생기지 않는다)
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BOARD_GROUP, BOARD_ROWS, boardCounts, FONT_SMALL, measureCard, SLIM_BOARD, textWidth, wasTone } from './measure'
import type { BoardCellResult, BoardEntity } from './types'
import { Board } from './entities/Board'

const T = (ko: string, en: string) => ({ ko, en })
const at = { wide: [7.6, 1.2] as [number, number], tall: [0.12, 7] as [number, number] }

const board = (results: BoardCellResult[], over: Partial<BoardEntity> = {}): BoardEntity => ({
  kind: 'board',
  title: T('평가 세트', 'Eval set'),
  cells: results.map((result, i) => ({ label: T(`문항 ${i + 1}`, `Item ${i + 1}`), result })),
  names: { grounded: T('통과', 'Pass'), 'made-up': T('실패', 'Fail') },
  results: ['grounded', 'made-up'],
  slim: 'always',
  cols: 10,
  at,
  ...over,
})
const PASS20: BoardCellResult[] = Array.from({ length: 20 }, (_, i) => (i % 4 === 3 ? 'made-up' : 'grounded'))

const layoutOf = ({ e, mode = 'wide', stageWidth = 950 }: { e: BoardEntity; mode?: 'wide' | 'tall'; stageWidth?: number }) => {
  const b = measureCard({ entity: e, lang: 'ko', mode, maxWidth: stageWidth - 24, stageWidth, compact: mode === 'tall' || stageWidth < 820 })
  if (b.kind !== 'board') throw new Error('board')
  return b
}
const draw = (e: BoardEntity, body = layoutOf({ e })) =>
  render(
    <svg>
      <Board entity={e} body={body} lang="ko" />
    </svg>,
  ).container

describe('N9 판: 셋이 없으면 그대로', () => {
  it('rowLabels, groups, was가 없으면 치수에 새 키가 없고 그림에 새 요소가 없다', () => {
    for (const [mode, stageWidth] of [['wide', 950], ['tall', 294]] as const) {
      const b = layoutOf({ e: board(PASS20), mode, stageWidth })
      expect(b.rowLabels).toBeUndefined()
      expect(b.groups).toBeUndefined()
    }
    const c = draw(board(PASS20))
    expect(c.querySelector('.board-row-label, .board-group, .board-was, .board-cell-was')).toBeNull()
  })
})

describe('N9 판: 줄 이름(rowLabels)', () => {
  const names = [T('규칙', 'Rule'), T('모델', 'Model'), T('사람', 'Person')]
  const three = (over: Partial<BoardEntity> = {}) => board([...PASS20.slice(0, 10), ...PASS20.slice(0, 10), ...PASS20.slice(0, 10)], { rowLabels: names, ...over })

  it('줄 이름 열의 폭은 가장 긴 이름 + 틈이다. 칸은 그만큼 오른쪽으로 가고, 판도 그만큼 넓다', () => {
    const plain = layoutOf({ e: board(three().cells.map((c) => c.result)) })
    const named = layoutOf({ e: three() })
    const colW = Math.max(...names.map((n) => textWidth({ text: n.ko, size: FONT_SMALL, bold: true }))) + BOARD_ROWS.gap
    expect(named.cells[0].x - plain.cells[0].x).toBeCloseTo(colW, 5)
    expect(named.w - plain.w).toBeCloseTo(colW, 5)
    expect(named.cells.map((c) => c.y)).toEqual(plain.cells.map((c) => c.y))
  })

  it('이름은 줄마다 하나이고 그 줄 칸의 세로 가운데에 둔다. 그림에 이름 글자가 줄 차례로 나온다', () => {
    const e = three()
    const b = layoutOf({ e })
    expect(b.rowLabels).toHaveLength(3)
    b.rowLabels!.forEach((r, i) => expect(r.y).toBeCloseTo(b.cells[i * 10].y + SLIM_BOARD.cellH / 2, 5))
    const c = draw(e, b)
    expect([...c.querySelectorAll('.board-row-label')].map((t) => t.textContent)).toEqual(['규칙', '모델', '사람'])
  })
})

describe('N9 판: 칸 묶음(groups)', () => {
  const groups = [
    { label: T('환불', 'Refunds'), from: 0, to: 4 },
    { label: T('배송', 'Shipping'), from: 5, to: 9 },
    { label: T('교환', 'Exchanges'), from: 10, to: 14 },
    { label: T('도구', 'Tools'), from: 15, to: 19 },
  ]

  it('묶음 구분선은 그 줄 칸의 바로 위에, 첫 칸의 왼변에서 끝 칸의 오른변까지 긋는다. 줄마다 그 위에 묶음 띠가 생긴다', () => {
    const plain = layoutOf({ e: board(PASS20) })
    const b = layoutOf({ e: board(PASS20, { groups }) })
    expect(b.groups).toHaveLength(4)
    groups.forEach((g, i) => {
      const seg = b.groups![i]
      expect(seg.x0).toBe(b.cells[g.from].x)
      expect(seg.x1).toBe(b.cells[g.to].x + b.cellW)
      expect(seg.y).toBeLessThan(b.cells[g.from].y)
      expect(b.cells[g.from].y - seg.y).toBeLessThanOrEqual(BOARD_GROUP.lineGap + 0.001)
      expect(seg.label).toBe(true)
    })
    // 두 줄 모두 띠만큼 내려간다
    expect(b.cells[0].y - plain.cells[0].y).toBe(BOARD_GROUP.h)
    expect(b.cells[10].y - plain.cells[10].y).toBe(BOARD_GROUP.h * 2)
    expect(b.h - plain.h).toBe(BOARD_GROUP.h * 2)
  })

  it('줄을 넘는 묶음은 줄마다 선을 나누고 이름은 첫 선에만 적는다', () => {
    const b = layoutOf({ e: board(PASS20, { groups: [{ label: T('환불', 'Refunds'), from: 6, to: 13 }] }) })
    expect(b.groups!.map((g) => [g.x0, g.x1, g.label])).toEqual([
      [b.cells[6].x, b.cells[9].x + b.cellW, true],
      [b.cells[10].x, b.cells[13].x + b.cellW, false],
    ])
  })

  it('좁은 배치는 이름을 빼고 선만 그려서 띠가 낮다. 그림에 묶음 이름 글자가 없다', () => {
    const e = board(PASS20, { groups })
    const tall = layoutOf({ e, mode: 'tall', stageWidth: 294 })
    const plain = layoutOf({ e: board(PASS20), mode: 'tall', stageWidth: 294 })
    expect(tall.groups!.every((g) => !g.label)).toBe(true)
    expect(tall.cells[0].y - plain.cells[0].y).toBe(BOARD_GROUP.tallH)
    expect(tall.w).toBeLessThanOrEqual(294 - 24)
    const c = draw(e, tall)
    expect(c.querySelectorAll('.board-group')).toHaveLength(4)
    expect(c.querySelector('.board-group-label')).toBeNull()
    const wide = draw(e)
    expect([...wide.querySelectorAll('.board-group-label')].map((t) => t.textContent)).toEqual(['환불', '배송', '교환', '도구'])
  })
})

describe('N9 판: 앞 결과(was)', () => {
  it('wasTone: 같거나 없으면 null, 판의 첫 결과(좋은 결과)로 오면 good, 그것에서 벗어나면 bad, 나머지는 neutral', () => {
    const e = board(['grounded'])
    expect(wasTone({ entity: e, cell: { label: T('a', 'a'), result: 'grounded' } })).toBeNull()
    expect(wasTone({ entity: e, cell: { label: T('a', 'a'), result: 'grounded', was: 'grounded' } })).toBeNull()
    expect(wasTone({ entity: e, cell: { label: T('a', 'a'), result: 'grounded', was: 'made-up' } })).toBe('good')
    expect(wasTone({ entity: e, cell: { label: T('a', 'a'), result: 'made-up', was: 'grounded' } })).toBe('bad')
    expect(wasTone({ entity: { ...e, results: ['grounded', 'unknown', 'made-up'] }, cell: { label: T('a', 'a'), result: 'made-up', was: 'unknown' } })).toBe('neutral')
    // 확인 전 칸은 앞 결과와 비교하지 않는다
    expect(wasTone({ entity: e, cell: { label: T('a', 'a'), result: 'pending', was: 'grounded' } })).toBeNull()
  })

  it('결과가 다른 칸에만 왼쪽 아래 모서리의 앞 결과 아이콘과 굵은 테두리(나아짐, 새로 깨짐)를 두고, 같은 칸에는 표시가 없다', () => {
    const e = board(['grounded', 'made-up', 'grounded', 'made-up'], { cols: 4 })
    e.cells[0].was = 'made-up'
    e.cells[1].was = 'grounded'
    e.cells[2].was = 'grounded'
    const c = draw(e)
    const cell = (n: number) => c.querySelector(`[data-cell="${n}"]`)!
    expect(cell(1).querySelector('.board-cell-was')!.classList.contains('is-good')).toBe(true)
    expect(cell(1).querySelector('.board-was [data-icon="made-up"]')).not.toBeNull()
    expect(cell(2).querySelector('.board-cell-was')!.classList.contains('is-bad')).toBe(true)
    expect(cell(2).getAttribute('data-was')).toBe('grounded')
    for (const n of [3, 4]) expect(cell(n).querySelector('.board-cell-was, .board-was')).toBeNull()
  })

  it('아래 수는 지금 결과로 센다', () => {
    const e = board(['grounded', 'made-up', 'grounded', 'made-up'], { cols: 4 })
    e.cells[0].was = 'made-up'
    e.cells[1].was = 'grounded'
    expect(boardCounts(e)).toEqual({ grounded: 2, 'made-up': 2 })
  })
})

describe('N9 판: 칸 번호(no, 28강)', () => {
  it('no가 있으면 그 번호를 적고, 없으면 차례 그대로다. data-cell은 늘 차례다', () => {
    const e = board(['grounded', 'made-up', 'grounded', 'made-up'], { cols: 2 })
    ;[3, 17, 3, 17].forEach((no, i) => (e.cells[i].no = no))
    expect([...draw(e).querySelectorAll('.board-num')].map((t) => t.textContent)).toEqual(['3', '17', '3', '17'])
    expect(draw(e).querySelector('[data-cell="4"]')).not.toBeNull()
    expect([...draw(board(['grounded', 'made-up'])).querySelectorAll('.board-num')].map((t) => t.textContent)).toEqual(['1', '2'])
  })

  it('번호는 칸의 자리와 치수를 바꾸지 않는다', () => {
    const plain = board(PASS20)
    const numbered = { ...plain, cells: plain.cells.map((c, i) => ({ ...c, no: 20 - i })) }
    expect(layoutOf({ e: numbered })).toEqual(layoutOf({ e: plain }))
  })
})
