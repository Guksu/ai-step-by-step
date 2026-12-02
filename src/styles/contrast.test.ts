// 색 대비: tokens.css의 값을 읽어, 글자는 4.5:1, 그림(테두리·패킷·구간 테두리)은 3:1 이상인지 밝은·어두운 테마 모두에서 본다
import { describe, expect, it } from 'vitest'
import css from './tokens.css?raw'

const block = (selector: RegExp) => {
  const m = selector.exec(css)
  if (!m) throw new Error(`no block ${selector}`)
  const start = m.index + m[0].length
  const body = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((x) => [x[1], x[2].toLowerCase()]))
}

const light = block(/^:root \{/m)
const darkMedia = block(/:root:not\(\[data-theme='light'\]\) \{/)
const dark = block(/:root\[data-theme='dark'\] \{/)

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const ROLES = ['user', 'model', 'system', 'data', 'tool', 'dead']
const SURFACES = ['bg', 'surface', 'canvas', 'stage']

const pairs = () => {
  const text: [string, string][] = []
  const graphic: [string, string][] = []
  for (const r of ROLES) {
    text.push([`role-${r}-ink`, `role-${r}-bg`]) // 부품 이름·말풍선 이름·조각 글자
    text.push(['color-text', `role-${r}-bg`]) // 말풍선 본문
    for (const s of SURFACES) graphic.push([`role-${r}-ink`, `color-${s}`]) // 테두리·패킷·구간 테두리
    for (const o of ROLES) if (o !== 'dead') graphic.push([`role-${r}-ink`, `role-${o}-bg`]) // 이웃 구간의 면과 구간 테두리
  }
  for (const fg of ['color-text', 'color-text-2', 'color-text-3', 'color-bad', 'color-good'])
    for (const s of SURFACES) text.push([fg, `color-${s}`])
  text.push(['color-on-accent', 'color-accent'])
  text.push(['color-disabled-text', 'color-disabled-bg'])
  graphic.push(['color-text-3', 'color-stage']) // 선과 화살촉
  for (const s of SURFACES) graphic.push(['color-line-graphic', `color-${s}`]) // 띠 테두리·글 상자·자리 표시
  return { text, graphic }
}

describe.each([
  ['밝은 테마', light],
  ['어두운 테마', dark],
])('%s', (_name, tokens) => {
  const { text, graphic } = pairs()

  it('검사하는 색이 모두 tokens.css에 있다', () => {
    const missing = [...text, ...graphic].flat().filter((name) => !/^#[0-9a-f]{6}$/.test(tokens[name] ?? ''))
    expect(missing).toEqual([])
    expect(text.length + graphic.length).toBeGreaterThan(80)
  })

  it('글자는 바탕과 4.5:1 이상', () => {
    const low = text
      .map(([fg, bg]) => [fg, bg, contrast(tokens[fg], tokens[bg])] as const)
      .filter(([, , c]) => c < 4.5)
      .map(([fg, bg, c]) => `${fg} on ${bg}: ${c.toFixed(2)}`)
    expect(low).toEqual([])
  })

  it('그림(테두리·패킷·띠 구간 테두리)은 3:1 이상', () => {
    const low = graphic
      .map(([fg, bg]) => [fg, bg, contrast(tokens[fg], tokens[bg])] as const)
      .filter(([, , c]) => c < 3)
      .map(([fg, bg, c]) => `${fg} on ${bg}: ${c.toFixed(2)}`)
    expect(low).toEqual([])
  })
})

it('어두운 테마 값은 시스템 설정 블록과 data-theme 블록이 같다', () => {
  expect(darkMedia).toEqual(dark)
})
