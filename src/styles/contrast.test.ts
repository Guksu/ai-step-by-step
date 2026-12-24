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
const ISO_ROLES = ['user', 'model', 'system', 'data', 'tool', 'slab', 'dead']

const pairs = () => {
  const text: [string, string][] = []
  const graphic: [string, string][] = []
  for (const r of ROLES) {
    text.push([`role-${r}-ink`, `role-${r}-bg`]) // 요소 이름·말풍선 이름·토큰 글자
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
  // 무대(아이소메트릭): 글자는 카드·라벨·바탕·말풍선 면 위에서, 외곽선·선·패킷은 바탕 위에서 본다
  const canvas = ['iso-canvas', 'iso-canvas-edge']
  for (const bg of [...canvas, 'iso-pill', 'iso-card']) {
    text.push(['iso-ink', bg])
    text.push(['iso-ink-2', bg])
  }
  for (const r of ISO_ROLES) {
    for (const c of canvas) graphic.push([`iso-${r}-5`, c]) // 물건·띠 구간의 외곽선
    for (const face of ['1', '2']) {
      text.push([`iso-${r}-ink`, `iso-${r}-${face}`]) // 말풍선의 이름·토큰 글자·이름 라벨
      text.push(['iso-ink', `iso-${r}-${face}`]) // 말풍선 본문
    }
  }
  for (const pk of ['prompt', 'token', 'tool', 'chunk', 'bad']) for (const c of canvas) graphic.push([`pk-${pk}`, c])
  for (const c of canvas) graphic.push(['iso-line', c]) // 선과 화살촉
  graphic.push(['iso-bar', 'iso-card'], ['iso-bar', 'iso-track']) // 뽑힌 후보 막대
  graphic.push(['iso-user-5', 'iso-card'], ['iso-model-5', 'iso-card']) // 요약표의 나뉜 막대(읽기는 채움, 쓰기는 테두리)
  // 창이 있는 띠(2강): 답 자리 빗금은 제 면과, 남은 자리 점선·밀려난 구간 외곽선·넘친 칸 빨강은 바탕과
  graphic.push(['iso-hatch-line', 'iso-hatch-bg'])
  // 17강 가린 구간: 빗금 무늬는 제 면(불투명)을 깔고 구간을 덮으므로 빗금은 그 면과만 만난다. 구간 테두리(고객 색 외곽선)는 그 면 위에 그려진다
  graphic.push(['iso-mask-line', 'iso-mask-bg'], ['iso-user-5', 'iso-mask-bg'])
  // N1 덮개 셋: 무늬는 같은 무채색 면(불투명) 위에 있어 그 면과만 만난다. 구간 테두리(역할 외곽선)도 그 면 위에 있다
  graphic.push(['iso-cache-dot', 'iso-mask-bg'], ['iso-poison-line', 'iso-mask-bg'], ['iso-summary-line', 'iso-mask-bg'])
  for (const r of ['system', 'data', 'model']) graphic.push([`iso-${r}-5`, 'iso-mask-bg'])
  // N5 지도 확장: 고리, 질문 점(질문 색), 칸 구분선(선 색)은 판 윗면 위와 켠 칸 위에서, 이름 글자는 켠 칸 위에서도 본다
  for (const face of ['iso-slab-1', 'iso-map-lit']) {
    graphic.push(['iso-user-5', face], ['iso-line', face])
    text.push(['iso-ink', face], ['iso-user-ink', face])
  }
  // N3 순위 막대: 무채색 태그(옅은 면 위 글자), 순위 차이 글자(질문 색)와 자르는 선(선 색)은 카드 면 위.
  // 역할 색 태그(iso-{역할}-1 위 iso-{역할}-ink)는 위의 말풍선 짝에서 이미 본다
  text.push(['iso-ink', 'iso-track'], ['iso-user-ink', 'iso-card'])
  graphic.push(['iso-line', 'iso-card'])
  // N8(23강): 입력칸(iso-track) 위의 값 글자(고정폭, 굵게), 입력칸 테두리와 합 위의 가로선(선 색)은 카드 면과 칸 면 위, 연산 기호(옅은 글자색)는 카드 면 위
  text.push(['iso-ink', 'iso-track'], ['iso-ink-2', 'iso-card'])
  graphic.push(['iso-line', 'iso-track'], ['iso-line', 'iso-card'])
  // N1 청크 괄호: 판, 양 끝 선, 이름 글자 모두 바탕(무대) 위
  for (const c of canvas) {
    graphic.push(['iso-line', c], ['pk-bad', c])
    text.push(['iso-ink-2', c])
  }
  for (const c of canvas) {
    graphic.push(['iso-line', c]) // 남은 자리 점선(불투명)
    graphic.push(['iso-data-5', c], ['iso-model-5', c]) // 밀려난 구간 외곽선(면만 반투명)
    graphic.push(['pk-bad', c]) // 넘친 칸
  }
  // 더미의 양 라벨 글자
  text.push(['iso-ink', 'iso-pill'])
  // 3강: 뽑기의 강조 띠(면 위의 글자·막대, 띠 테두리), 누구의 뽑기인지 동그라미, 틀린 답 말풍선, 잘라 낸 경계의 선
  text.push(['iso-ink', 'iso-pick'], ['iso-ink-2', 'iso-pick'], ['iso-ink-2', 'iso-track'], ['iso-card', 'iso-model-ink'], ['pk-bad', 'iso-card'])
  graphic.push(['iso-bar', 'iso-pick'], ['iso-bar', 'iso-card'], ['pk-bad', 'iso-card'], ['iso-line', 'iso-card'], ['iso-line', 'iso-track'])
  // 4강: 테스트 질문 판(칸 면 위의 번호·이름, 아이콘과 그 안의 표시), 말풍선 근거 줄(흰 라벨 바탕 위의 회색·빨강 글자는 위의 iso-card 짝에서 본다)
  for (const bg of ['iso-card', 'iso-track']) {
    text.push(['iso-ink', bg], ['iso-ink-2', bg])
    graphic.push(['iso-good', bg], ['pk-bad', bg], ['iso-ink-2', bg])
  }
  graphic.push(['iso-card', 'iso-good'], ['iso-card', 'pk-bad'])
  // 5강: 단어 지도(무채색 판 윗면 위의 이름·점·거리 선), 빈칸 카드의 밑줄
  for (const face of ['iso-slab-1', 'iso-slab-2']) {
    text.push(['iso-ink', face], ['iso-ink-2', face], ['iso-user-ink', face])
    graphic.push(['iso-model-5', face], ['iso-user-5', face], ['iso-line', face])
  }
  graphic.push(['iso-ink-2', 'iso-track'])
  // 6강: 단어 줄의 강조 글자(보는 단어 이름·가장 높은 강도)는 바탕 위에, 가장 센 칸의 테두리는 바탕과 칸 면 위에
  for (const c of canvas) text.push(['iso-row-ink', c])
  graphic.push(['iso-user-5', 'iso-slab-1'], ['iso-user-5', 'iso-slab-2'])
  // 8강: 학습 데이터·따로 놓인 종이의 외곽선·글줄(종이 색)은 바탕과, 수정 세모·화살촉은 바탕과 모델 판 면 위에서 본다.
  // 정답(후보 막대·연습 문제·곡선의 값)은 흰 카드 위의 강조 글자·막대·테두리
  for (const c of canvas) graphic.push(['iso-paper-5', c], ['pk-fix', c])
  graphic.push(['iso-paper-5', 'iso-paper-1'], ['iso-paper-5', 'iso-paper-2'])
  // 세모는 왼쪽 모서리(앞면 c2와 바탕 사이)를 지난다
  for (const face of ['iso-model-1', 'iso-model-2']) graphic.push(['pk-fix', face])
  for (const face of ['1', '2']) text.push(['iso-paper-ink', `iso-paper-${face}`])
  text.push(['iso-row-ink', 'iso-card'], ['iso-ink-2', 'iso-card'])
  graphic.push(['iso-user-5', 'iso-card'], ['iso-line', 'iso-card'], ['iso-user-5', 'iso-paper-2'])
  // 21강: 꺼 둔 요소(state: dead)의 납작한 아이콘 선은 회색 윗면 위에서 본다. 이름 라벨은 보통 라벨과 같아 위의 iso-ink·iso-pill 짝에서 본다
  for (const face of ['1', '2']) graphic.push(['iso-dead-5', `iso-dead-${face}`])
  // N4 타임라인: 막대 테두리(역할 --c5)는 카드 면 위, 막대 안 값 글자(--iso-ink)는 역할 --c3 면 위, 줄 이름, 눈금, 표시 글자는 카드 면 위,
  // 가로축과 표시 점선은 카드 면 위
  for (const r of ['user', 'data', 'model']) {
    graphic.push([`iso-${r}-5`, 'iso-card'])
    text.push(['iso-ink', `iso-${r}-3`])
  }
  text.push(['iso-ink', 'iso-card'], ['iso-ink-2', 'iso-card'])
  graphic.push(['iso-line', 'iso-card'], ['iso-ink-2', 'iso-card'])
  // N7 배지: 흰 라벨 바탕 위의 글자. 테두리(선 색, 좋음, 나쁨)는 무대 바탕 위
  text.push(['iso-ink', 'iso-pill'])
  for (const c of canvas) graphic.push(['iso-line', c], ['iso-good', c], ['pk-bad', c])
  // N6 바닥 영역(무채색): 점선은 바탕 위(역할 영역의 점선 --c5는 위의 iso-{역할}-5 짝과 아래의 섞은 면 검사에서 본다)
  for (const c of canvas) graphic.push(['iso-zone-line', c])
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
    expect(text.length + graphic.length).toBeGreaterThan(150)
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

// 6강 단어 줄: 어두운 테마의 질문 색 글자(#d2e0ff)는 본문 글자(#e8ebf5)와 거의 같아 보는 단어 이름이 강조로 읽히지 않았다.
// 강조 글자는 본문 글자와 색으로 구분되어야 한다(빨강·파랑 차이가 본문 글자보다 확실히 크다)
it('단어 줄의 강조 글자는 두 테마 모두 본문 글자보다 확실히 파랗다', () => {
  const blueness = (hex: string) => parseInt(hex.slice(5, 7), 16) - parseInt(hex.slice(1, 3), 16)
  for (const t of [light, dark]) expect(blueness(t['iso-row-ink']) - blueness(t['iso-ink'])).toBeGreaterThan(60)
})

it('어두운 테마 값은 시스템 설정 블록과 data-theme 블록이 같다', () => {
  expect(darkMedia).toEqual(dark)
})

// 4강 규칙 구간(시스템 색의 옅은 면)은 쇼핑몰 안내(같은 시스템 색의 보통 면) 바로 옆에 놓인다.
// 어두운 테마에서 두 면이 거의 같아 보였기에, 규칙 전용 토큰으로 면마다 1.8:1 이상 차이를 둔다
it('어두운 테마에서 규칙 구간의 면은 쇼핑몰 안내의 면과 구분된다', () => {
  const low = [1, 2, 3]
    .map((i) => [i, contrast(dark[`iso-rule-${i}`], dark[`iso-system-${i + 1}`])] as const)
    .filter(([, c]) => c < 1.8)
  expect(low).toEqual([])
})

it('밝은 테마의 규칙 구간 토큰은 시스템 옅은 면 그대로다(다른 레슨과 밝은 테마는 바뀌지 않는다)', () => {
  for (const i of [1, 2, 3]) expect(css).toContain(`--iso-rule-${i}: var(--iso-system-${i});`)
})

// N6 바닥 영역: 면은 역할의 가장 옅은 색 55%를 바탕과 섞은 불투명 색이다(stage.css의 color-mix). 그 위의 점선(--c5)이 면과 3:1 이상인지 본다.
// 영역 이름과 그 안에 선 물건의 이름은 라벨 면 위의 글자라 따로 보지 않고, 면과 바탕의 대비도 보지 않는다
const mix = ({ a, b, t }: { a: string; b: string; t: number }) =>
  `#${[1, 3, 5]
    .map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t)))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`
it('바닥 영역의 점선은 제 면 위에서 3:1 이상(두 테마, 모든 역할과 무채색)', () => {
  const low: string[] = []
  for (const [name, t] of [['light', light], ['dark', dark]] as const) {
    for (const r of ['user', 'model', 'system', 'data', 'tool']) {
      const face = mix({ a: t[`iso-${r}-1`], b: t['iso-canvas'], t: 0.55 })
      const c = contrast(t[`iso-${r}-5`], face)
      if (c < 3) low.push(`${name} ${r}: ${c.toFixed(2)}`)
    }
    const plain = mix({ a: t['iso-pill-line'], b: t['iso-canvas'], t: 0.45 })
    const c = contrast(t['iso-zone-line'], plain)
    if (c < 3) low.push(`${name} plain: ${c.toFixed(2)}`)
  }
  expect(low).toEqual([])
})
