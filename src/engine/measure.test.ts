import { describe, expect, it } from 'vitest'
import { BLANK, measureBlank, textWidth, FONT_BODY, wrapText } from './measure'
import type { BlankEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const blank = (text: { ko: string; en: string }): BlankEntity => ({
  kind: 'blank',
  text,
  options: [T('무료', 'free'), T('유료', 'paid')],
  at: { wide: [0, 0], tall: [0, 0] },
})

describe('빈칸 문장 카드의 글', () => {
  it('빈칸 사이의 글은 줄마다 <text> 하나다(띄어쓰기 그대로) — 어림한 폭은 빈칸 자리에만 쓴다', () => {
    const l = measureBlank({ entity: blank(T('배송비는 ___예요', '___ shipping on every order')), lang: 'en', compact: false, maxWidth: 400 })
    expect(l.lines).toHaveLength(1)
    const runs = l.lines[0].runs
    expect(runs.map((r) => ('slot' in r ? '[slot]' : r.text))).toEqual(['[slot]', 'shipping on every order'])
    // 빈칸 뒤 띄어쓰기 한 칸만큼 떨어진다
    const after = runs[1] as { x: number; text: string }
    expect(after.x).toBe(l.pad + BLANK.slot + textWidth({ text: ' ', size: FONT_BODY }))
  })

  it('빈칸에 붙은 조사는 빈칸 바로 뒤에 붙는다(틈 없음)', () => {
    const l = measureBlank({ entity: blank(T('배송비는 ___예요', '___ shipping on every order')), lang: 'ko', compact: false, maxWidth: 400 })
    const runs = l.lines[0].runs
    expect(runs.map((r) => ('slot' in r ? '[slot]' : r.text))).toEqual(['배송비는', '[slot]', '예요'])
    const slot = runs[1] as { x: number; slot: number }
    expect((runs[2] as { x: number }).x).toBe(slot.x + slot.slot)
    // 빈칸 앞의 글은 띄어쓰기까지 잰 자리 뒤에 빈칸이 온다
    expect(slot.x).toBe(l.pad + textWidth({ text: '배송비는 ', size: FONT_BODY }))
  })

  it('줄이 넘치면 낱말 사이에서 바꾸고, 줄마다 글은 한 덩어리다', () => {
    const l = measureBlank({ entity: blank(T('___ 신청은 받은 날부터 7일 안에 해 주세요', '___ requests: within 7 days of delivery')), lang: 'en', compact: true, maxWidth: 180 })
    expect(l.lines.length).toBeGreaterThan(1)
    for (const line of l.lines) expect(line.runs.filter((r) => !('slot' in r)).length).toBeLessThanOrEqual(1)
    expect(l.lines.flatMap((line) => line.runs.map((r) => ('slot' in r ? '___' : r.text))).join(' ')).toBe('___ requests: within 7 days of delivery')
  })
})

describe('줄바꿈하지 않는 띄어쓰기(U+00A0)', () => {
  it('wrapText는 U+00A0에서 줄을 바꾸지 않는다 — 수와 단위("초당 150토큰")가 한 줄에 남는다', () => {
    const text = '작은 모델 · 초당 150토큰'
    const lines = wrapText({ text, size: 12, maxWidth: textWidth({ text: '작은 모델 · 초당', size: 12 }) + 2 })
    expect(lines).toEqual(['작은 모델 ·', '초당 150토큰'])
  })
  it('U+00A0의 폭은 보통 띄어쓰기와 같다', () => {
    expect(textWidth({ text: '150 tokens/s', size: 12 })).toBe(textWidth({ text: '150 tokens/s', size: 12 }))
  })
})
