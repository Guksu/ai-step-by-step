import { describe, expect, it } from 'vitest'
import { ANSWER_TEXT, BLANK, CURVE, FONT, FONT_SMALL, bubbleWords, bubbleLineWords, clampLines, liveShown, liveShownLines, measureBlank, measureBubble, measureCard, measureCurve, textWidth, FONT_BODY, wrapText, type BarsLayout } from './measure'
import type { BarsEntity, BlankEntity, BubbleEntity, CurveEntity } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const blank = (text: { ko: string; en: string }): BlankEntity => ({
  kind: 'blank',
  text,
  options: [T('무료', 'free'), T('유료', 'paid')],
  at: { wide: [0, 0], tall: [0, 0] },
})

describe('빈칸 문장 카드의 글', () => {
  it('빈칸 사이의 글은 줄마다 <text> 하나다(띄어쓰기 그대로). 어림한 폭은 빈칸 자리에만 쓴다', () => {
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
    // 빈칸은 앞의 글을 띄어쓰기까지 잰 자리 뒤에 온다
    expect(slot.x).toBe(l.pad + textWidth({ text: '배송비는 ', size: FONT_BODY }))
  })

  it('줄이 넘치면 단어 사이에서 바꾸고, 줄마다 글은 한 덩어리다', () => {
    const l = measureBlank({ entity: blank(T('___ 신청은 받은 날부터 7일 안에 해 주세요', '___ requests: within 7 days of delivery')), lang: 'en', compact: true, maxWidth: 180 })
    expect(l.lines.length).toBeGreaterThan(1)
    for (const line of l.lines) expect(line.runs.filter((r) => !('slot' in r)).length).toBeLessThanOrEqual(1)
    expect(l.lines.flatMap((line) => line.runs.map((r) => ('slot' in r ? '___' : r.text))).join(' ')).toBe('___ requests: within 7 days of delivery')
  })
})

describe('줄바꿈하지 않는 띄어쓰기(U+00A0)', () => {
  it('wrapText는 U+00A0에서 줄을 바꾸지 않아 수와 단위("초당 150토큰")가 한 줄에 남는다', () => {
    const text = '작은 모델 · 초당 150토큰'
    const lines = wrapText({ text, size: 12, maxWidth: textWidth({ text: '작은 모델 · 초당', size: 12 }) + 2 })
    expect(lines).toEqual(['작은 모델 ·', '초당 150토큰'])
  })
  it('U+00A0의 폭은 보통 띄어쓰기와 같다', () => {
    expect(textWidth({ text: '150 tokens/s', size: 12 })).toBe(textWidth({ text: '150 tokens/s', size: 12 }))
  })
})

describe('말풍선 글의 U+00A0(12강: "2 p.m."이 줄 끝에서 나뉘지 않게 한다)', () => {
  const say = (text: string): BubbleEntity => ({ kind: 'bubble', from: 'ai', text: T(text, text), at: { wide: [0, 0], tall: [0, 0] } })
  it('U+00A0으로 이은 말은 단어 하나라서, 쓰는 중에도 함께 나타나고 줄을 바꿔도 한 줄에 남는다', () => {
    const text = 'past the 2\u00a0p.m. cutoff'
    expect(bubbleWords({ text: T(text, text), lang: 'en' })).toBe(4)
    const typing = measureBubble({ entity: say(text), lang: 'en', mode: 'wide', maxWidth: 400, shown: 3 })
    expect(typing.lines).toEqual(['past the 2\u00a0p.m. …'])
    const narrow = measureBubble({ entity: { ...say(text), maxWidth: { wide: textWidth({ text: 'past the 2', size: FONT_BODY }) + 30, tall: 100 } }, lang: 'en', mode: 'wide', maxWidth: 400 })
    // "past the 2"까지 들어가는 폭이다. 단어가 나뉘면 "2"가 윗줄 끝에 남는다
    expect(narrow.lines[0]).toBe('past the')
    expect(narrow.lines.some((l) => l.startsWith('2\u00a0p.m.'))).toBe(true)
  })
  it('글 안의 줄바꿈은 단어를 나눈다', () => {
    expect(bubbleWords({ text: T('하나 둘\n셋', 'one\ntwo'), lang: 'ko' })).toBe(3)
    expect(bubbleWords({ text: T('하나 둘\n셋', 'one\ntwo'), lang: 'en' })).toBe(2)
  })
})

describe('live의 비례 쓰기(12강: 띠를 채우는 흐름을 말풍선도 쓴다)', () => {
  it('over가 없으면 도착 하나에 단어 하나(1~11강)', () => {
    expect(liveShown({ from: 0, arrived: 3, words: 10 })).toBe(3)
    expect(liveShown({ from: 2, arrived: 3, words: 10 })).toBe(5)
  })
  it('over가 있으면 남은 단어를 도착 수에 비례해 보이고 over번째 도착에서 글 전부를 보인다. 언어마다 단어 수가 달라도 함께 끝난다', () => {
    expect(liveShown({ from: 0, arrived: 0, words: 17, over: 20 })).toBe(0)
    expect(liveShown({ from: 0, arrived: 1, words: 17, over: 20 })).toBe(1)
    expect(liveShown({ from: 0, arrived: 10, words: 17, over: 20 })).toBe(9)
    expect(liveShown({ from: 0, arrived: 10, words: 32, over: 20 })).toBe(16)
    // 띠의 마지막 조각과 같은 때에 끝나도록, 마지막 도착 전에는 글 전부를 보이지 않는다
    expect(liveShown({ from: 0, arrived: 19, words: 17, over: 20 })).toBe(16)
    expect(liveShown({ from: 0, arrived: 19, words: 32, over: 20 })).toBe(30)
    expect(liveShown({ from: 0, arrived: 20, words: 17, over: 20 })).toBe(17)
    expect(liveShown({ from: 0, arrived: 20, words: 32, over: 20 })).toBe(32)
    // 넘쳐 도착해도 글보다 많이 보이지 않는다
    expect(liveShown({ from: 0, arrived: 25, words: 17, over: 20 })).toBe(17)
    expect(liveShown({ from: 2, arrived: 5, words: 12, over: 10 })).toBe(7)
  })
})

describe('live의 줄마다 흐름(13강: 인용한 줄은 인용하는 흐름이, 답 줄은 답 흐름이 쓴다)', () => {
  it('글의 줄마다 단어 수', () => {
    expect(bubbleLineWords({ text: T('하나 둘\n셋', 'one\ntwo three'), lang: 'ko' })).toEqual([2, 1])
    expect(bubbleLineWords({ text: T('하나 둘\n셋', 'one\ntwo three'), lang: 'en' })).toEqual([1, 2])
  })
  it('흐름 i는 줄 i만 쓴다. 앞 줄이 다 써지기 전에는 다음 줄의 단어가 나오지 않는다', () => {
    // 인용한 줄은 6단어에 패킷 5, 답 줄은 6단어에 패킷 4
    const at = (q: number, a: number) => liveShownLines({ from: 0, arrived: [q, a], lines: [6, 6], over: [5, 4] })
    expect(at(0, 0)).toBe(0)
    expect(at(2, 0)).toBe(2)
    // 인용하는 흐름의 마지막 패킷이 닿기 전에는 첫 줄도 다 보이지 않는다
    expect(at(4, 0)).toBe(5)
    expect(at(5, 0)).toBe(6)
    expect(at(5, 1)).toBe(8)
    // 끝나는 때는 그대로다. 답 흐름의 마지막 패킷이 닿을 때 글 전부가 보인다
    expect(at(5, 3)).toBe(11)
    expect(at(5, 4)).toBe(12)
    expect(at(9, 9)).toBe(12)
  })
  it('앞 흐름이 덜 끝났으면 뒤 흐름의 도착은 세지 않는다', () => {
    expect(liveShownLines({ from: 0, arrived: [3, 2], lines: [6, 6], over: [5, 4] })).toBe(4)
  })
})

// ── 8강: 곡선 카드, 후보 막대의 정답 칸 ──────────────────

describe('곡선 카드(8강)', () => {
  const curve = (current: number): CurveEntity => ({
    kind: 'curve',
    title: T('오차', 'Error'),
    points: [100, 45, 38, 32, 27, 23, 20, 18],
    max: 100,
    current,
    value: T('18', '18'),
    axes: { x: T('읽은 글', 'Text read'), y: T('오차', 'Error') },
    ticks: [
      { at: 0, text: '0' },
      { at: 1, text: '1%' },
      { at: 4, text: '10%' },
      { at: 7, text: '100%' },
    ],
    at: { wide: [0, 0], tall: [0, 0] },
  })

  it('점은 가로로 같은 간격이고 세로는 값에 비례한다(위가 큰 값). 처음에 빨리 내려가다 갈수록 느려지는 모양이다', () => {
    const l = measureCurve({ entity: curve(7), lang: 'ko', maxWidth: 300, compact: false })
    const dx = l.pts.map((p, i) => (i ? p.x - l.pts[i - 1].x : 0)).slice(1)
    for (const d of dx) expect(d).toBeCloseTo(dx[0], 6)
    expect(l.pts[0].y).toBeCloseTo(l.plot.y, 6)
    expect(l.pts[7].y).toBeCloseTo(l.plot.y + l.plot.h * 0.82, 6)
    const drop = l.pts.map((p, i) => (i ? p.y - l.pts[i - 1].y : 0)).slice(1)
    expect(drop[0]).toBeGreaterThan(drop[1] * 3)
  })

  it('지금 자리가 바뀌어도 카드 크기는 같고, 점과 값 글자는 카드 안에 들어간다', () => {
    const sizes = new Set<string>()
    for (const lang of ['ko', 'en'] as const)
      for (const i of [0, 1, 4, 7]) {
        const l = measureCurve({ entity: curve(i), lang, maxWidth: 260, compact: true })
        sizes.add(`${lang}:${l.w}x${l.h}`)
        expect(l.now).toEqual(l.pts[i])
        const vw = textWidth({ text: l.value.text, size: FONT, mono: true, bold: true })
        const x0 = l.value.anchor === 'start' ? l.value.x : l.value.x - vw
        expect(x0).toBeGreaterThanOrEqual(0)
        expect(x0 + vw).toBeLessThanOrEqual(l.w)
        expect(l.value.y - 12).toBeGreaterThanOrEqual(l.plot.y - CURVE.nameGap - CURVE.nameH)
      }
    expect(sizes.size).toBe(2)
  })

  it('눈금 글자는 그 점 아래에 있고, 첫 눈금과 마지막 눈금도 카드 안에 들어간다', () => {
    const l = measureCurve({ entity: curve(7), lang: 'en', maxWidth: 260, compact: false })
    expect(l.ticks.map((t) => t.x)).toEqual([0, 1, 4, 7].map((i) => l.pts[i].x))
    const last = textWidth({ text: '100%', size: FONT_SMALL, mono: true })
    expect(l.ticks[3].x + last / 2).toBeLessThanOrEqual(l.w - l.pad + 0.5)
    expect(l.ticks[0].x - textWidth({ text: '0', size: FONT_SMALL, mono: true }) / 2).toBeGreaterThanOrEqual(l.pad - 0.5)
  })
  it('좁은 배치: 축 이름 줄 둘을 빼고 가로축 이름을 제목 줄 오른쪽 끝에 둔다(제목과 18px 이상 띄운다). 카드가 낮아진다', () => {
    for (const lang of ['ko', 'en'] as const) {
      const wide = measureCurve({ entity: curve(7), lang, maxWidth: 260, compact: true })
      const tall = measureCurve({ entity: curve(7), lang, maxWidth: 330, compact: true, tall: true })
      expect(wide.yName).toBeDefined()
      expect(tall.yName).toBeUndefined()
      expect(tall.h).toBeLessThan(wide.h - 50)
      const titleEnd = tall.pad + textWidth({ text: tall.title, size: FONT, bold: true })
      const xNameStart = tall.xName.x - textWidth({ text: tall.xName.text, size: FONT_SMALL, bold: true })
      expect(xNameStart - titleEnd, lang).toBeGreaterThanOrEqual(18 - 0.5)
      expect(tall.xName.y).toBeLessThan(tall.plot.y)
      // 값 글자(위로 12px)는 어느 자리에서도 제목 줄 아래에 있다
      for (const i of [0, 1, 4, 7]) {
        const l = measureCurve({ entity: curve(i), lang, maxWidth: 330, compact: true, tall: true })
        expect(l.value.y - 12, `${lang} ${i}`).toBeGreaterThanOrEqual(l.pad + CURVE.titleH)
        expect(l.ticks[3].y + 4).toBeLessThanOrEqual(l.h)
      }
    }
  })
})

describe('후보 막대의 정답 칸(8강)', () => {
  const bars = (tone?: 'answer'): BarsEntity => ({
    kind: 'bars',
    size: 'large',
    scale: 'whole',
    items: [
      { label: T('하늘', 'banana'), p: 0.02, text: T('2%', '2%') },
      { label: T('안에', 'days'), p: 0.01, text: T('1%', '1%'), ...(tone ? { tone } : {}) },
    ],
    at: { wide: [0, 0], tall: [0, 0] },
  })
  it('정답 줄이 있으면 맨 오른쪽 칸이 "정답" 글자만큼 넓고, 없으면 다른 레슨과 같다', () => {
    for (const lang of ['ko', 'en'] as const) {
      const without = measureCard({ entity: bars(), lang, mode: 'wide', maxWidth: 400 }) as BarsLayout
      const withAnswer = measureCard({ entity: bars('answer'), lang, mode: 'wide', maxWidth: 400 }) as BarsLayout
      const need = textWidth({ text: ANSWER_TEXT[lang], size: FONT_SMALL, bold: true })
      expect(withAnswer.rich!.noteW).toBe(Math.max(without.rich!.noteW, need))
    }
  })
})

describe('줄 수를 넘는 말풍선 글의 줄임표', () => {
  it('마지막 줄이 문장 끝 문장부호로 끝나면 그 부호를 떼고 줄임표를 붙인다("있어요.…"가 아니라 "있어요…")', () => {
    const r = clampLines({ lines: ['첫 줄이에요.', '환불은 30일까지 할 수 있어요.', '셋째 줄'], maxLines: 2, size: 14, maxWidth: 1000 })
    expect(r.clipped).toBe(true)
    expect(r.lines[1]).toBe('환불은 30일까지 할 수 있어요…')
    const en = clampLines({ lines: ['First line.', 'You can get a refund!', 'third'], maxLines: 2, size: 14, maxWidth: 1000 })
    expect(en.lines[1]).toBe('You can get a refund…')
  })

  it('문장 중간에서 잘리면 그 자리에 줄임표를 붙인다', () => {
    const r = clampLines({ lines: ['하나', '환불은 30일까지', '셋'], maxLines: 2, size: 14, maxWidth: 1000 })
    expect(r.lines[1]).toBe('환불은 30일까지…')
  })
})

describe('말풍선 글 안의 표시(10강)', () => {
  const say = (text: string, marks: BubbleEntity['marks'], over: Partial<BubbleEntity> = {}): BubbleEntity => ({
    kind: 'bubble',
    from: 'ai',
    text: T(text, text),
    marks,
    at: { wide: [0, 0], tall: [0, 0] },
    ...over,
  })
  const joined = (spans: { text: string; mark?: string }[][]) => spans.map((line) => line.map((s) => (s.mark ? `[${s.text}]` : s.text)).join(''))

  it('표시가 없으면 spans가 없다(1~9강과 같은 치수)', () => {
    const l = measureBubble({ entity: say('고객님께 안내드립니다.', undefined), lang: 'ko', mode: 'wide', maxWidth: 400 })
    expect(l.spans).toBeUndefined()
  })

  it('줄마다 표시한 단어만 따로 떼고, 줄의 글은 그대로다(폭·줄바꿈이 바뀌지 않는다)', () => {
    const text = '고객님께 안내드립니다. 12월 23일까지 주문하시면 연내에 받아 보실 수 있습니다.'
    const plain = measureBubble({ entity: say(text, undefined), lang: 'ko', mode: 'wide', maxWidth: 400 })
    const l = measureBubble({ entity: say(text, [{ text: T('12월 23일', '12월 23일'), tone: 'bad' }]), lang: 'ko', mode: 'wide', maxWidth: 400 })
    expect(l.lines).toEqual(plain.lines)
    expect(l.w).toBe(plain.w)
    expect(l.spans!.map((line) => line.map((s) => s.text).join(''))).toEqual(l.lines)
    expect(l.spans!.flat().filter((s) => s.mark === 'bad').map((s) => s.text).join(' ')).toBe('12월 23일')
  })

  it('표시가 줄을 넘어가면 두 줄에 나뉘어 표시된다', () => {
    const l = measureBubble({ entity: say('가나다라 마바사아 자차카타', [{ text: T('마바사아 자차카타', ''), tone: 'extra' }], { maxWidth: { wide: 112, tall: 112 } }), lang: 'ko', mode: 'wide', maxWidth: 400 })
    expect(l.lines.length).toBeGreaterThan(1)
    expect(l.spans!.flat().filter((s) => s.mark === 'extra').map((s) => s.text)).toEqual(['마바사아', '자차카타'])
  })

  it('줄임표로 잘리면 보인 앞부분만 표시하고 줄임표는 표시하지 않는다. 쓰는 중이면 보인 단어까지만 표시한다', () => {
    const text = '하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열 열하나 열둘 열셋 열넷 열다섯 열여섯'
    const clipped = measureBubble({ entity: say(text, [{ text: T('열하나 열둘 열셋 열넷 열다섯 열여섯', ''), tone: 'bad' }], { maxLines: 1, maxWidth: { wide: 150, tall: 150 } }), lang: 'ko', mode: 'wide', maxWidth: 400 })
    expect(clipped.lines).toHaveLength(1)
    expect(clipped.spans![0].some((s) => s.mark)).toBe(false)
    const live = measureBubble({ entity: say('12월 19일까지 주문하면 받아요.', [{ text: T('12월 19일', ''), tone: 'bad' }]), lang: 'ko', mode: 'wide', maxWidth: 400, shown: 1 })
    expect(joined(live.spans!)).toEqual(['[12월] …'])
  })
})

describe('말풍선 글 안의 줄바꿈(11강: 세 줄 카드)', () => {
  const say = (text: string, over: Partial<BubbleEntity> = {}): BubbleEntity => ({ kind: 'bubble', from: 'ai', text: T(text, text), at: { wide: [0, 0], tall: [0, 0] }, ...over })
  const CARD = '털 안감 부츠\n발목까지 따뜻한 털 안감\n발볼 보통 · 반 치수 크게'

  it('글 안의 줄바꿈은 줄로 그린다(넓은 말풍선에서도 세 줄)', () => {
    const l = measureBubble({ entity: say(CARD), lang: 'ko', mode: 'wide', maxWidth: 600 })
    expect(l.lines).toEqual(['털 안감 부츠', '발목까지 따뜻한 털 안감', '발볼 보통 · 반 치수 크게'])
  })

  it('줄바꿈이 없는 글은 전과 같다(1~10강의 그림은 그대로)', () => {
    const text = '고객님께 안내드립니다. 12월 23일까지 주문하시면 연내에 받아 보실 수 있습니다.'
    const l = measureBubble({ entity: say(text), lang: 'ko', mode: 'wide', maxWidth: 200 })
    expect(l.lines).toEqual(wrapText({ text, size: FONT_BODY, maxWidth: 200 - 32 }))
  })

  it('줄마다 폭을 넘으면 그 줄 안에서 다시 바꾸고, 줄 수 한도는 모든 줄을 합쳐 센다', () => {
    const narrow = measureBubble({ entity: say(CARD, { maxWidth: { wide: 150, tall: 150 } }), lang: 'ko', mode: 'wide', maxWidth: 600 })
    expect(narrow.lines.length).toBeGreaterThan(3)
    expect(narrow.lines[0]).toBe('털 안감 부츠')
    const clipped = measureBubble({ entity: say(CARD, { maxLines: 2 }), lang: 'ko', mode: 'wide', maxWidth: 600 })
    expect(clipped.lines).toEqual(['털 안감 부츠', '발목까지 따뜻한 털 안감…'])
  })

  it('표시는 줄이 바뀐 뒤에도 그 단어에만 붙는다(셋째 줄의 "반 치수 크게")', () => {
    const l = measureBubble({ entity: say(CARD, { marks: [{ text: T('반 치수 크게', ''), tone: 'bad' }] }), lang: 'ko', mode: 'wide', maxWidth: 600 })
    expect(l.spans!.map((line) => line.map((s) => (s.mark ? `[${s.text}]` : s.text)).join(''))).toEqual(['털 안감 부츠', '발목까지 따뜻한 털 안감', '발볼 보통 · [반 치수 크게]'])
  })

  it('쓰는 중이면 보인 단어까지 줄을 나눠 그리고 끝에 "…"를 붙인다', () => {
    const l = measureBubble({ entity: say(CARD), lang: 'ko', mode: 'wide', maxWidth: 600, shown: 4 })
    expect(l.lines).toEqual(['털 안감 부츠', '발목까지 …'])
    expect(l.pending).toBe(true)
    const none = measureBubble({ entity: say(CARD), lang: 'ko', mode: 'wide', maxWidth: 600, shown: 0 })
    expect(none.lines).toEqual(['…'])
  })
})

describe('말풍선의 줄 수 한도는 배치마다 다를 수 있다(11강)', () => {
  const b = { kind: 'bubble' as const, from: 'ai' as const, text: T('하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열 열하나 열둘 열셋 열넷 열다섯 열여섯', 'one two three'), at: { wide: [0, 0] as [number, number], tall: [0, 0] as [number, number] } }
  it('maxLines { wide, tall }: 그 배치의 값으로 줄인다. 수 하나면 두 배치가 같다', () => {
    const wide = measureBubble({ entity: { ...b, maxLines: { wide: 4, tall: 2 } }, lang: 'ko', mode: 'wide', maxWidth: 90 })
    const tall = measureBubble({ entity: { ...b, maxLines: { wide: 4, tall: 2 } }, lang: 'ko', mode: 'tall', maxWidth: 90 })
    expect(wide.lines).toHaveLength(4)
    expect(tall.lines).toHaveLength(2)
    expect(measureBubble({ entity: { ...b, maxLines: 2 }, lang: 'ko', mode: 'wide', maxWidth: 90 }).lines).toHaveLength(2)
  })
})
