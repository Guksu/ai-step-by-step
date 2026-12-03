import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BOARD, boardCounts, FONT_SMALL, measureBubble, measureCard, SOURCE, sourceHeight, textWidth } from '../measure'
import type { BoardEntity, BoardResult, BubbleEntity } from '../types'
import { Board } from './Board'
import { Bubble } from './Bubble'

const T = (ko: string, en: string) => ({ ko, en })
const at = { wide: [7.6, 1.2] as [number, number], tall: [0.12, 7] as [number, number] }

const NAMES = ['환불 기간', '사이즈 교환', '배송 기간', '반품 배송비', '첫 구매 쿠폰', '무료 배송', '이번 달 행사', '다음 달 행사', '끈만 교환', '매장에서 입어 보기']
const board = (results: BoardResult[]): BoardEntity => ({
  kind: 'board',
  title: T('시험 질문 10개', '10 test questions'),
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

describe('시험 질문 판', () => {
  it('세 수는 칸에서 센다(따로 적지 않는다 — 칸과 어긋날 수 없게)', () => {
    expect(boardCounts(board(EVENTS))).toEqual({ grounded: 7, unknown: 0, 'made-up': 3 })
    expect(boardCounts(board(RULE))).toEqual({ grounded: 7, unknown: 2, 'made-up': 1 })
  })

  it('넓은 배치: 짧은 이름이 있는 한 열 열 줄. 좁은 꼴: 번호와 아이콘만 다섯 열 두 줄(아래 세 수가 아이콘의 뜻을 말한다)', () => {
    const wide = layoutOf({ e: board(EVENTS), mode: 'wide', stageWidth: 950 })
    expect(wide.compact).toBe(false)
    expect(wide.cols).toBe(1)
    expect(wide.cells).toHaveLength(10)
    expect(new Set(wide.cells.map((c) => c.x)).size).toBe(1)
    const tall = layoutOf({ e: board(EVENTS), mode: 'tall', stageWidth: 356 })
    expect(tall.compact).toBe(true)
    expect(tall.cols).toBe(5)
    expect(new Set(tall.cells.map((c) => c.y)).size).toBe(2)
    // 좁은 꼴은 넓은 꼴보다 훨씬 낮다 — 그림이 줄지 않게
    expect(tall.h).toBeLessThan(wide.h * 0.6)
  })

  it('좁은 꼴은 320 화면의 무대(294)에도 들어간다', () => {
    const b = layoutOf({ e: board(RULE), mode: 'tall', stageWidth: 294 })
    expect(b.w).toBeLessThanOrEqual(294 - 24)
  })

  it('칸마다 세 아이콘을 겹쳐 두고 지금 결과만 보인다 — 결과가 바뀌면 같은 요소의 불투명도가 바뀐다', () => {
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
    // 같은 요소다(새로 그리지 않는다) — CSS가 불투명도로 바꾼다
    expect(cell()).toBe(before)
    expect(cell().getAttribute('data-result')).toBe('unknown')
    expect(cell().querySelector('.board-icon.is-on')?.getAttribute('data-icon')).toBe('unknown')
    expect(container.querySelectorAll('.board-icon.is-on')).toHaveLength(10)
    expect(container.querySelector('[data-count="made-up"]')?.textContent).toContain('1')
    expect(container.querySelector('[data-count="unknown"]')?.textContent).toContain('2')
  })

  it('세 결과는 모양이 다르다(색만으로 말하지 않는다): 원 + 체크 · 원 + 물음표 · 세모 + 느낌표', () => {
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

  it('근거 줄은 잘리지 않는다 — 좁은 말풍선에서는 "근거 ·" 다음에서 줄을 바꾸고 알약이 한 줄만큼 높아진다', () => {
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

  it('"근거 없음"은 색만이 아니라 아이콘과 글자로 말한다', () => {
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

  it('글을 다 쓰기 전에는 근거 줄을 감춰 두고(자리는 그대로) 다 쓰면 나타난다 — 글이 그림보다 앞서지 않게', () => {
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
