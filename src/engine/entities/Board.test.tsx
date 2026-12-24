import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BOARD, boardCounts, FONT, FONT_SMALL, measureBubble, measureCard, measurePanel, panelDims, SLIM_BOARD, SOURCE, sourceHeight, textWidth } from '../measure'
import type { BoardCellResult, BoardEntity, BoardResult, BubbleEntity, PanelEntity } from '../types'
import { Board } from './Board'
import { Bubble } from './Bubble'
import { Panel } from './Panel'

const T = (ko: string, en: string) => ({ ko, en })
const at = { wide: [7.6, 1.2] as [number, number], tall: [0.12, 7] as [number, number] }

const NAMES = ['환불 기간', '사이즈 교환', '배송 기간', '반품 배송비', '첫 구매 쿠폰', '무료 배송', '이번 달 행사', '다음 달 행사', '끈만 교환', '매장에서 입어 보기']
const board = (results: BoardResult[]): BoardEntity => ({
  kind: 'board',
  title: T('테스트 질문 10개', '10 test questions'),
  cells: results.map((result, i) => ({ label: T(NAMES[i], `Question ${i + 1}`), result })),
  names: { grounded: T('근거', 'Backed'), unknown: T('모름', "Don't know"), 'made-up': T('지어냄', 'Made up') },
  at,
})
const EVENTS: BoardResult[] = ['grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'made-up', 'made-up', 'made-up']
const RULE: BoardResult[] = ['grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'grounded', 'unknown', 'made-up', 'unknown']

const layoutOf = ({ e, mode, stageWidth }: { e: BoardEntity; mode: 'wide' | 'tall'; stageWidth: number }) => {
  const b = measureCard({ entity: e, lang: 'ko', mode, maxWidth: stageWidth - 24, stageWidth, compact: mode === 'tall' || stageWidth < 820 })
  if (b.kind !== 'board') throw new Error('board')
  return b
}

describe('테스트 질문 판', () => {
  it('세 수는 칸과 어긋나지 않도록 따로 적지 않고 칸에서 센다', () => {
    expect(boardCounts(board(EVENTS))).toEqual({ grounded: 7, unknown: 0, 'made-up': 3 })
    expect(boardCounts(board(RULE))).toEqual({ grounded: 7, unknown: 2, 'made-up': 1 })
  })

  it('넓은 배치에서는 짧은 이름이 있는 한 열 열 줄이고, 좁은 형태에서는 번호와 아이콘만 다섯 열 두 줄로 둔다(아래 세 수가 아이콘의 뜻을 알려 준다)', () => {
    const wide = layoutOf({ e: board(EVENTS), mode: 'wide', stageWidth: 950 })
    expect(wide.compact).toBe(false)
    expect(wide.cols).toBe(1)
    expect(wide.cells).toHaveLength(10)
    expect(new Set(wide.cells.map((c) => c.x)).size).toBe(1)
    const tall = layoutOf({ e: board(EVENTS), mode: 'tall', stageWidth: 356 })
    expect(tall.compact).toBe(true)
    expect(tall.cols).toBe(5)
    expect(new Set(tall.cells.map((c) => c.y)).size).toBe(2)
    // 그림이 줄어들지 않도록 좁은 형태는 넓은 형태보다 훨씬 낮다
    expect(tall.h).toBeLessThan(wide.h * 0.6)
  })

  it('좁은 형태는 320 화면의 무대(294)에도 들어간다', () => {
    const b = layoutOf({ e: board(RULE), mode: 'tall', stageWidth: 294 })
    expect(b.w).toBeLessThanOrEqual(294 - 24)
  })

  it('칸마다 세 아이콘을 겹쳐 두고 지금 결과만 보인다. 결과가 바뀌면 같은 요소의 불투명도가 바뀐다', () => {
    const b = layoutOf({ e: board(EVENTS), mode: 'wide', stageWidth: 950 })
    const { container, rerender } = render(
      <svg>
        <Board entity={board(EVENTS)} body={b} lang="ko" />
      </svg>,
    )
    const cell = () => container.querySelector('[data-cell="8"]')!
    const before = cell()
    expect(before.getAttribute('data-result')).toBe('made-up')
    expect(before.querySelectorAll('.board-icon')).toHaveLength(3)
    expect(before.querySelector('.board-icon.is-on')?.getAttribute('data-icon')).toBe('made-up')
    rerender(
      <svg>
        <Board entity={board(RULE)} body={b} lang="ko" />
      </svg>,
    )
    // 새로 그리지 않은 같은 요소이고, CSS가 불투명도로 바꾼다
    expect(cell()).toBe(before)
    expect(cell().getAttribute('data-result')).toBe('unknown')
    expect(cell().querySelector('.board-icon.is-on')?.getAttribute('data-icon')).toBe('unknown')
    expect(container.querySelectorAll('.board-icon.is-on')).toHaveLength(10)
    expect(container.querySelector('[data-count="made-up"]')?.textContent).toContain('1')
    expect(container.querySelector('[data-count="unknown"]')?.textContent).toContain('2')
  })

  it('색만으로 구별하지 않도록 세 결과는 모양이 다르다: 원 + 체크, 원 + 물음표, 세모 + 느낌표', () => {
    const b = layoutOf({ e: board(RULE), mode: 'tall', stageWidth: 356 })
    const { container } = render(
      <svg>
        <Board entity={board(RULE)} body={b} lang="ko" />
      </svg>,
    )
    const shapes = ['grounded', 'unknown', 'made-up'].map((k) => container.querySelector(`[data-count="${k}"] .board-icon`)?.getAttribute('data-shape'))
    expect(shapes).toEqual(['circle-check', 'circle-question', 'triangle-alert'])
    expect(container.querySelector('[data-count="made-up"]')?.textContent).toContain('지어냄')
  })

  it('결과 종류를 판마다 고른다(11강: 맞음, 형식이 다름, 내용이 틀림). "형식이 다름"은 4강의 세 모양과 다른 모양(테두리 네모 + 물결)이고, 4강 판은 그대로다', () => {
    const OFF: BoardResult[] = ['off', 'grounded', 'off', 'grounded', 'off', 'off', 'grounded', 'off', 'grounded', 'made-up']
    const cards: BoardEntity = {
      kind: 'board',
      title: T('새 상품 10개', '10 new products'),
      cells: OFF.map((result, i) => ({ label: T(NAMES[i], `Product ${i + 1}`), result })),
      results: ['grounded', 'off', 'made-up'],
      names: { grounded: T('맞음', 'Right'), off: T('형식이 다름', 'Wrong format'), 'made-up': T('내용이 틀림', 'Wrong content') },
      at,
    }
    expect(boardCounts(cards)).toEqual({ grounded: 4, off: 5, 'made-up': 1 })
    // 고르지 않은 4강 판의 수는 그대로 세 가지(형식이 다름 없음)
    expect(Object.keys(boardCounts(board(EVENTS)))).toEqual(['grounded', 'unknown', 'made-up'])
    for (const mode of ['wide', 'tall'] as const) {
      const b = layoutOf({ e: cards, mode, stageWidth: mode === 'wide' ? 950 : 294 })
      // 세 수 줄이 셋이라 4강 판과 높이가 같다
      expect(b.h, mode).toBe(layoutOf({ e: board(EVENTS), mode, stageWidth: mode === 'wide' ? 950 : 294 }).h)
      const { container } = render(
        <svg>
          <Board entity={cards} body={b} lang="en" />
        </svg>,
      )
      expect([...container.querySelectorAll('[data-count]')].map((c) => c.getAttribute('data-count'))).toEqual(['grounded', 'off', 'made-up'])
      expect(container.querySelector('[data-count="off"]')?.textContent).toContain('Wrong format')
      expect(container.querySelector('[data-count="off"]')?.textContent).toContain('5')
      // 칸마다 고른 세 아이콘만 겹친다
      expect(container.querySelectorAll('[data-cell="1"] .board-icon')).toHaveLength(3)
      expect(container.querySelector('[data-cell="1"] .board-icon.is-on')?.getAttribute('data-icon')).toBe('off')
      expect(container.querySelector('[data-cell="1"] [data-icon="unknown"]')).toBeNull()
      const shapes = ['grounded', 'off', 'made-up'].map((k) => container.querySelector(`[data-count="${k}"] .board-icon`)?.getAttribute('data-shape'))
      expect(shapes).toEqual(['circle-check', 'square-wave', 'triangle-alert'])
      // 빨간 테두리는 내용이 틀린 칸에만
      expect(container.querySelectorAll('.board-cell-alert.is-on')).toHaveLength(1)
    }
  })

  it('slim(11강): 좁은 형태를 번호는 위, 아이콘은 아래인 한 줄 열 칸으로 줄이고, 세 수는 이름 없이 아이콘과 수만 둔다(이름은 title에 둔다). 넓은 형태와 slim이 없는 판은 그대로다', () => {
    const RES: BoardResult[] = ['off', 'grounded', 'off', 'grounded', 'off', 'off', 'grounded', 'off', 'grounded', 'made-up']
    const slim: BoardEntity = {
      kind: 'board',
      title: T('새 상품 10개', '10 new products'),
      cells: RES.map((result, i) => ({ label: T(NAMES[i], `Product ${i + 1}`), result })),
      results: ['grounded', 'off', 'made-up'],
      names: { grounded: T('맞음', 'Right'), off: T('형식이 다름', 'Wrong format'), 'made-up': T('내용이 틀림', 'Wrong content') },
      slim: true,
      at,
    }
    const plain = { ...slim, slim: undefined }
    // 넓은 형태는 slim과 상관없다
    expect(layoutOf({ e: slim, mode: 'wide', stageWidth: 950 })).toEqual(layoutOf({ e: plain, mode: 'wide', stageWidth: 950 }))
    for (const stageWidth of [294, 326, 356, 398, 584]) {
      const b = layoutOf({ e: slim, mode: 'tall', stageWidth })
      const old = layoutOf({ e: plain, mode: 'tall', stageWidth })
      expect(b.cols, `${stageWidth}`).toBe(10)
      expect(new Set(b.cells.map((c) => c.y)).size).toBe(1)
      expect(b.w).toBeLessThanOrEqual(stageWidth - 24)
      // 말풍선과 함께 아래 줄에 쌓여도 그림이 줄어들지 않도록 5×2 형태보다 80 넘게 낮다
      expect(old.h - b.h, `${stageWidth}`).toBeGreaterThan(80)
      for (const lang of ['ko', 'en'] as const) {
        const { container } = render(
          <svg>
            <Board entity={slim} body={layoutOf({ e: slim, mode: 'tall', stageWidth })} lang={lang} />
          </svg>,
        )
        const counts = [...container.querySelectorAll('[data-count]')]
        expect(counts.map((c) => c.getAttribute('data-count'))).toEqual(['grounded', 'off', 'made-up'])
        expect(counts.map((c) => c.querySelector('.board-count-value')?.textContent)).toEqual(['4', '5', '1'])
        expect(counts.map((c) => c.querySelector('title')?.textContent)).toEqual(lang === 'ko' ? ['맞음 4', '형식이 다름 5', '내용이 틀림 1'] : ['Right 4', 'Wrong format 5', 'Wrong content 1'])
        expect(container.querySelector('.board-count-name')).toBeNull()
        for (const t of container.querySelectorAll('text')) expect(Number(t.getAttribute('font-size'))).toBeGreaterThanOrEqual(12)
        // 칸 번호는 1~10 그대로
        expect([...container.querySelectorAll('.board-num')].map((t) => t.textContent)).toEqual(RES.map((_, i) => String(i + 1)))
      }
    }
  })

  it("slim 'always'(12강): 넓은 배치의 큰 무대(820 이상)에서도 한 줄 열 칸이다. 좁은 무대와 좁은 배치에서는 slim과 같다", () => {
    const base: BoardEntity = { ...board(RULE), slim: true }
    const always: BoardEntity = { ...base, slim: 'always' }
    for (const stageWidth of [822, 950]) {
      const b = layoutOf({ e: always, mode: 'wide', stageWidth })
      expect(b.slim, `${stageWidth}`).toBeDefined()
      expect(b.cols).toBe(10)
      expect(new Set(b.cells.map((c) => c.y)).size).toBe(1)
      // 오른쪽 열에 범례, 판, 말풍선을 함께 쌓을 수 있도록 넓은 형태(한 열 열 줄)보다 훨씬 낮다
      expect(layoutOf({ e: base, mode: 'wide', stageWidth }).h - b.h).toBeGreaterThan(200)
    }
    for (const [mode, stageWidth] of [['wide', 662], ['tall', 398], ['tall', 294]] as const) {
      expect(layoutOf({ e: always, mode, stageWidth }), `${mode} ${stageWidth}`).toEqual(layoutOf({ e: base, mode, stageWidth }))
    }
  })

  describe('14강: 두 줄 판, 확인 전 칸, 걸린 점, 놓친 칸, 수 줄 숨김', () => {
    const RES20 = (n: number): BoardCellResult[] => Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 'pending' : i % 4 === 1 ? 'made-up' : 'grounded'))
    const twenty = (over: Partial<BoardEntity> = {}): BoardEntity => ({
      kind: 'board',
      title: T('하루의 답 20개', "A day's 20 answers"),
      cells: RES20(20).map((result, i) => ({ label: T(`답 ${i + 1}`, `Answer ${i + 1}`), result, ...(i === 3 ? { flag: true as const } : {}), ...(i === 6 ? { missed: true as const } : {}) })),
      results: ['grounded', 'made-up'],
      names: { grounded: T('맞음', 'Right'), 'made-up': T('틀림', 'Wrong') },
      slim: 'always',
      cols: 10,
      counts: false,
      at,
      ...over,
    })

    it('cols: slim 판을 열 칸씩 두 줄로 놓는다. 320 화면의 무대(294)에도 들어간다. cols가 없으면 전과 같다', () => {
      for (const [mode, stageWidth] of [['wide', 950], ['wide', 600], ['tall', 294], ['tall', 398]] as const) {
        const b = layoutOf({ e: twenty(), mode, stageWidth })
        expect(b.cols, `${stageWidth}`).toBe(10)
        expect(new Set(b.cells.map((c) => c.y)).size).toBe(2)
        expect(new Set(b.cells.map((c) => c.x)).size).toBe(10)
        // 걸린 점(칸 오른쪽 위 모서리에 걸친다)이 윗줄에 닿지 않도록 두 줄 사이를 벌린다
        expect(b.cells[10].y - b.cells[0].y - b.cellH).toBe(SLIM_BOARD.rowGap)
        expect(b.w, `${stageWidth}`).toBeLessThanOrEqual(stageWidth - 24)
      }
      const ten: BoardEntity = { ...board(RULE), slim: 'always' }
      for (const [mode, stageWidth] of [['wide', 950], ['tall', 294]] as const)
        expect(layoutOf({ e: { ...ten, cols: 10 }, mode, stageWidth })).toEqual(layoutOf({ e: ten, mode, stageWidth }))
    })

    it('counts: false면 아래 수를 그리지 않고 그만큼 낮다', () => {
      const shown = layoutOf({ e: twenty({ counts: undefined }), mode: 'tall', stageWidth: 294 })
      const hidden = layoutOf({ e: twenty(), mode: 'tall', stageWidth: 294 })
      expect(hidden.h).toBeLessThanOrEqual(shown.h)
      const { container } = render(
        <svg>
          <Board entity={twenty()} body={hidden} lang="ko" />
        </svg>,
      )
      expect(container.querySelector('[data-count]')).toBeNull()
      // 수 줄이 없으면 맨 아래 칸 밑이 카드 바닥에서 pad - 4 위
      expect(hidden.h).toBe(hidden.cells[19].y + hidden.cellH + hidden.pad - 4)
    })

    it('pending(확인 전): 아이콘이 하나도 켜지지 않은 빈 칸이다. 결과가 드러나면 같은 요소의 불투명도가 바뀐다', () => {
      const e = twenty()
      const body = layoutOf({ e, mode: 'tall', stageWidth: 294 })
      const { container, rerender } = render(
        <svg>
          <Board entity={e} body={body} lang="ko" />
        </svg>,
      )
      const cell = () => container.querySelector('[data-cell="1"]')!
      const before = cell()
      expect(before.getAttribute('data-result')).toBe('pending')
      expect(before.querySelectorAll('.board-icon.is-on')).toHaveLength(0)
      expect(before.querySelector('.board-cell-alert.is-on')).toBeNull()
      const shown: BoardEntity = { ...e, cells: e.cells.map((c) => ({ ...c, result: c.result === 'pending' ? 'grounded' : c.result })) }
      rerender(
        <svg>
          <Board entity={shown} body={body} lang="ko" />
        </svg>,
      )
      expect(cell()).toBe(before)
      expect(cell().querySelector('.board-icon.is-on')?.getAttribute('data-icon')).toBe('grounded')
    })

    it('flag: 걸린 칸에는 점을 찍고(모양으로도 보이도록 흰 테두리를 두른다), 없으면 그리지 않는다. missed: 놓친 틀린 칸은 끊긴 테두리로 그린다', () => {
      const e = twenty()
      const { container } = render(
        <svg>
          <Board entity={e} body={layoutOf({ e, mode: 'wide', stageWidth: 950 })} lang="ko" />
        </svg>,
      )
      expect([...container.querySelectorAll('.board-flag')].map((f) => f.closest('[data-cell]')!.getAttribute('data-cell'))).toEqual(['4'])
      expect(container.querySelector('[data-cell="4"]')!.getAttribute('data-flag')).toBe('true')
      expect(container.querySelector('[data-cell="7"] .board-cell-alert')!.classList.contains('is-missed')).toBe(true)
      expect(container.querySelectorAll('.board-cell-alert.is-missed')).toHaveLength(1)
      // 4·11·12강 판(flag와 missed가 없다)에는 점도 끊긴 테두리도 없다
      const { container: old } = render(
        <svg>
          <Board entity={board(EVENTS)} body={layoutOf({ e: board(EVENTS), mode: 'wide', stageWidth: 950 })} lang="ko" />
        </svg>,
      )
      expect(old.querySelector('.board-flag')).toBeNull()
      expect(old.querySelector('.is-missed')).toBeNull()
      expect(old.querySelector('[data-flag]')).toBeNull()
    })

    it('수는 확인 전 칸을 세지 않는다', () => {
      expect(boardCounts(twenty())).toEqual({ grounded: 10, 'made-up': 5 })
    })
  })

  it('그림 안 글자는 12px 이상', () => {
    for (const mode of ['wide', 'tall'] as const) {
      const b = layoutOf({ e: board(RULE), mode, stageWidth: mode === 'wide' ? 950 : 294 })
      const { container } = render(
        <svg>
          <Board entity={board(RULE)} body={b} lang="en" />
        </svg>,
      )
      for (const t of container.querySelectorAll('text')) expect(Number(t.getAttribute('font-size'))).toBeGreaterThanOrEqual(12)
    }
    expect(BOARD.font).toBeGreaterThanOrEqual(12)
  })
})

describe('말풍선의 근거 줄', () => {
  const ai = (over: Partial<BubbleEntity> = {}): BubbleEntity => ({
    kind: 'bubble',
    from: 'ai',
    name: T('챗봇', 'Chatbot'),
    text: T('지금은 첫 구매 쿠폰이 없어요.', "Right now there's no first-order coupon."),
    at,
    ...over,
  })

  it('근거 줄이 없는 말풍선은 전과 같은 크기다(1~3강의 그림은 그대로)', () => {
    const plain = measureBubble({ entity: ai(), lang: 'ko', mode: 'wide', maxWidth: 260 })
    const withSource = measureBubble({ entity: ai({ source: { text: T('근거 · 행사 안내', 'Source · event notes') } }), lang: 'ko', mode: 'wide', maxWidth: 260 })
    expect(plain.source).toBeUndefined()
    expect(withSource.h).toBeGreaterThan(plain.h)
    expect(withSource.source?.text).toBe('근거 · 행사 안내')
    const { container } = render(
      <svg>
        <Bubble entity={ai()} body={plain} />
      </svg>,
    )
    expect(container.querySelector('.bubble-source')).toBeNull()
  })

  it('근거 줄은 잘리지 않는다. 좁은 말풍선에서는 "근거 ·" 다음에서 줄을 바꾸고 라벨이 한 줄만큼 높아진다', () => {
    const e = ai({ source: { text: T('근거 · 행사 안내', 'Source · event notes') } })
    const pad = (SOURCE.inset + SOURCE.padIn) * 2 + SOURCE.icon + SOURCE.iconGap
    const want = { 260: { ko: 1, en: 1 }, 124: { ko: 1, en: 2 }, 102: { ko: 2, en: 2 } }
    for (const maxWidth of [260, 124, 102] as const) {
      for (const lang of ['ko', 'en'] as const) {
        const b = measureBubble({ entity: e, lang, mode: 'tall', maxWidth })
        expect(b.source!.lines, `${maxWidth} ${lang}`).toHaveLength(want[maxWidth][lang])
        for (const l of b.source!.lines) expect(textWidth({ text: l, size: FONT_SMALL, bold: true }) + pad, `${maxWidth} ${lang} ${l}`).toBeLessThanOrEqual(b.w)
      }
    }
    expect(measureBubble({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 102 }).source!.lines).toEqual(['근거 ·', '행사 안내'])
    const one = measureBubble({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 124 })
    const two = measureBubble({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 102 })
    expect(two.h - one.h).toBe(sourceHeight(2) - sourceHeight(1) + (two.lines.length - one.lines.length) * two.lineH)
  })

  it('"근거 없음"은 색뿐 아니라 아이콘과 글자로도 나타낸다', () => {
    const e = ai({ source: { text: T('근거 없음', 'No source'), tone: 'bad' } })
    const b = measureBubble({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 200 })
    const { container } = render(
      <svg>
        <Bubble entity={e} body={b} />
      </svg>,
    )
    const line = container.querySelector('.bubble-source')!
    expect(line.classList.contains('is-bad')).toBe(true)
    expect(line.querySelector('[data-shape="triangle-alert"]')).not.toBeNull()
    expect(line.textContent).toContain('근거 없음')
    expect(Number(line.querySelector('text')?.getAttribute('font-size'))).toBeGreaterThanOrEqual(12)
  })

  it('모른다고 한 답의 근거 줄(tone unknown)에는 물음표 원 아이콘을 쓴다. 테스트 질문 판의 "모름"과 같은 모양이고 빨갛지 않다', () => {
    const e = ai({ source: { text: T('모름 · 규칙대로', "Don't know · per the rule"), tone: 'unknown' } })
    const b = measureBubble({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 200 })
    const { container } = render(
      <svg>
        <Bubble entity={e} body={b} />
      </svg>,
    )
    const line = container.querySelector('.bubble-source')!
    expect(line.classList.contains('is-bad')).toBe(false)
    expect(line.querySelector('[data-shape="circle-question"]')).not.toBeNull()
    expect(line.textContent).toContain('모름 · 규칙대로')
  })

  it('글이 그림보다 앞서지 않도록, 다 쓰기 전에는 근거 줄을 감춰 두고(자리는 그대로) 다 쓰면 나타난다', () => {
    const e = ai({ source: { text: T('근거 없음', 'No source'), tone: 'bad' } })
    const writing = measureBubble({ entity: e, lang: 'ko', mode: 'wide', maxWidth: 260, shown: 1 })
    const done = measureBubble({ entity: e, lang: 'ko', mode: 'wide', maxWidth: 260 })
    expect(writing.pending).toBe(true)
    const { container } = render(
      <svg>
        <Bubble entity={e} body={writing} />
      </svg>,
    )
    expect(container.querySelector('.bubble-source')?.classList.contains('is-waiting')).toBe(true)
    const r2 = render(
      <svg>
        <Bubble entity={e} body={done} />
      </svg>,
    )
    expect(r2.container.querySelector('.bubble-source')?.classList.contains('is-waiting')).toBe(false)
  })
})

describe('표 카드의 값 칸', () => {
  const panel = (word?: true): PanelEntity => ({
    kind: 'panel',
    title: T('함께 쓰는 방법', 'Layer the fixes'),
    lines: [{ label: T('테스트 질문', 'Test set'), value: T('고칠 때', 'each fix'), word }, { label: T('규칙 넣기', 'Add the rule'), value: T('3→1', '3→1') }],
    at,
  })

  it('값은 기본으로 숫자 글꼴(고정폭)이고, 1~3강의 표는 그대로다', () => {
    const e = panel()
    const { container } = render(
      <svg>
        <Panel entity={e} body={measurePanel({ entity: e, lang: 'en', mode: 'tall', maxWidth: 250, compact: true })} lang="en" />
      </svg>,
    )
    for (const v of container.querySelectorAll('.panel-value')) expect(v.classList.contains('mono')).toBe(true)
  })

  it('단어 값(word)은 본문 글꼴로 그리고 그 글꼴로 잰다. 고정폭이면 "each fix"의 띄어쓰기가 벌어지고 이름 칸에 붙는다', () => {
    const e = panel(true)
    const b = measurePanel({ entity: e, lang: 'en', mode: 'tall', maxWidth: 250, compact: true })
    const { container } = render(
      <svg>
        <Panel entity={e} body={b} lang="en" />
      </svg>,
    )
    const [word, num] = [...container.querySelectorAll('.panel-value')]
    expect(word.classList.contains('mono')).toBe(false)
    expect(num.classList.contains('mono')).toBe(true)
    expect(b.valueW).toBe(Math.max(textWidth({ text: 'each fix', size: FONT, bold: true }), textWidth({ text: '3→1', size: FONT, mono: true })))
  })

  it('이름과 값 사이가 16px보다 좁아지는 줄이 하나라도 있으면 칸이 섞이지 않도록 그 표의 값을 모두 이름 아래 줄로 내린다. 카드는 내린 줄만큼 높아진다', () => {
    const e: PanelEntity = {
      kind: 'panel',
      title: T('함께 쓰는 방법', 'Layer the fixes'),
      lines: [
        { label: T('근거 문장', 'Cite notes'), value: T('답마다', 'always'), word: true },
        { label: T('사람 확인', 'Human check'), value: T('규정 답', 'policy'), word: true },
      ],
      width: { wide: 260, tall: 250 },
      stackTight: true,
      at,
    }
    const roomy = measurePanel({ entity: e, lang: 'en', mode: 'tall', maxWidth: 250, compact: true })
    expect(roomy.rows.map((r) => r.stacked)).toEqual([false, false])
    // 안쪽 폭 = 135 − 24 = 111: "Cite notes"(63) + "always"(47)도, "Human check"(86) + "policy"(39)도 16px을 남기지 못한다
    const tight = measurePanel({ entity: e, lang: 'en', mode: 'tall', maxWidth: 135, compact: true })
    expect(tight.rows.map((r) => r.stacked)).toEqual([true, true])
    const d = panelDims(true)
    expect(tight.h - roomy.h).toBe(2 * d.labelH)
    expect(tight.rows[1].y - tight.rows[0].y).toBe(tight.caseH + d.labelH + d.caseGap)
    // 안쪽 135: "Cite notes"(63 + 47 + 16 = 126)는 들어가도 "Human check"(86 + 39 + 16 = 141)가 넘는다 → 둘 다 내린다
    const one = measurePanel({ entity: e, lang: 'en', mode: 'tall', maxWidth: 159, compact: true })
    expect(one.rows.map((r) => r.stacked)).toEqual([true, true])
    // 한국어는 더 짧아 160에서는 한 줄 그대로(안쪽 136 ≥ 55 + 42 + 16)
    const ko = measurePanel({ entity: e, lang: 'ko', mode: 'tall', maxWidth: 160, compact: true })
    expect(ko.rows.map((r) => r.stacked)).toEqual([false, false])
    // 켜지 않은 표(1~3강)는 좁아도 내리지 않는다
    const off = measurePanel({ entity: { ...e, stackTight: undefined }, lang: 'en', mode: 'tall', maxWidth: 135, compact: true })
    expect(off.rows.map((r) => r.stacked)).toEqual([false, false])
    expect(off.h).toBe(roomy.h)
    const { container } = render(
      <svg>
        <Panel entity={e} body={tight} lang="en" />
      </svg>,
    )
    const value = container.querySelectorAll('.panel-value')[1]
    // 두 줄짜리 이름으로 읽히지 않도록, 내린 값은 이름과 다른 글자(옅은 색)로 그린다
    expect(value.classList.contains('is-below')).toBe(true)
    expect(value.getAttribute('text-anchor')).toBe('start')
    expect(value.getAttribute('x')).toBe(String(d.pad))
    expect(Number(value.getAttribute('y'))).toBeGreaterThan(Number(container.querySelectorAll('.panel-label')[1].getAttribute('y')))
  })
})
