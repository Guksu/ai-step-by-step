// 4강 요소(근거 줄·테스트 질문 판)의 움직임: stage.css를 읽어 불투명도만 바꾸는지, 동작 줄이기에서 짧아지는지 본다
import { describe, expect, it } from 'vitest'
import css from './stage.css?raw'

describe('4강 요소의 움직임(stage.css)', () => {
  // 선택자 하나의 규칙 본문(첫 번째로 나오는 것)
  const rule = (selector: string, from = 0) => {
    const i = css.indexOf(`${selector} {`, from)
    if (i < 0) throw new Error(`no rule ${selector}`)
    return css.slice(i, css.indexOf('}', i))
  }
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))

  it('판의 아이콘·경고 칸과 근거 줄은 불투명도만 바꾼다(transform·opacity만)', () => {
    for (const sel of ['.bubble-source', '.board-cell-alert', '.card-board .board-icon']) {
      const body = rule(sel)
      expect(body, sel).toMatch(/transition:\s*opacity/)
      expect(body, sel).not.toMatch(/transition:[^;]*\b(width|height|fill|x|y)\b/)
    }
  })

  it('동작 줄이기에서는 짧은 불투명도 변화만 남긴다', () => {
    const i = reduced.indexOf('.bubble-source,')
    expect(i).toBeGreaterThan(-1)
    const body = reduced.slice(i, reduced.indexOf('}', i))
    expect(body).toContain('.board-cell-alert')
    expect(body).toContain('.card-board .board-icon')
    expect(body).toMatch(/transition:\s*opacity 150ms linear/)
  })
})
