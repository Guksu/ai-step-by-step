// MCP(도구와 에이전트 모듈의 개발자 레슨)의 글 규칙과 숫자. 설계는 docs/lessons/24-mcp.md, 글 규칙은 docs/writing.md 7.26절.
// 레슨 공통 검사(두 언어, 배치, 달라진 점, 대조, 조사, 돈)는 lessons.test.ts가 하고, 여기서는 이 레슨만의 규칙을 본다
import { describe, expect, it } from 'vitest'
import { fitScenes, layoutScene } from '../../engine/layout'
import type { CardEntity, PanelEntity, StripEntity, Text, ZoneEntity } from '../../engine/types'
import { LANGS, SIZES } from '../../test/lessonHelpers'
import { lessonScenes } from '../lib'
import { descTokensOf, readsOf, stripTotalOf, wrongPicksOf } from '../lib/mcp'
import { lessonMeta } from '../modules'
import { LESSON_24, mcp, serversView } from './mcp'

const lesson = mcp
const step = (n: number) => lesson.steps[n - 1]
const plain = (t: string) => t.replace(/<[^>]+>/g, '')
const bodyOf = (n: number, lang: 'ko' | 'en' = 'ko') => step(n).body.map((b) => plain(b[lang])).join(' ')
/** 본문과 콜아웃(개발자 노트 상자와 달라진 점은 뺀다) */
const proseText = (lang: 'ko' | 'en') => lesson.steps.flatMap((s) => [...s.body, ...(s.callout ? [s.callout.text] : [])]).map((t) => plain(t[lang]))
const IDS = ['servers', 'tools', 'desc']
type Chip = { value: Text | string; tone?: string } | null
const chipsOf = (m: unknown) =>
  IDS.map((id) => {
    const v = (m as Record<string, Chip>)[id]?.value
    return v === undefined || v === null ? null : typeof v === 'string' ? v : v.ko
  })
const tonesOf = (m: unknown) => IDS.map((id) => (m as Record<string, Chip>)[id]?.tone ?? '').join(',')
/** 띠 제목의 수 */
const titleTotal = (s: StripEntity) => Number(/(\d[\d,]*)토큰/.exec(s.title!.ko)?.[1].replace(',', ''))
const segSum = (s: StripEntity) => s.segments.reduce((a, g) => a + (typeof g.size === 'number' ? g.size : g.size.ko), 0)
const descOf = (s: StripEntity) => s.segments.find((g) => g.id === 'desc')!.size
const SERVER_CARDS = ['orders', 'stock', 'more', 'suppliers', 'reviews']

describe('MCP: 숫자와 장면', () => {
  it('단계 라벨과 목표: 개발자 과정, 10단계, 목표는 2 · 3 · 5 · 7 · 8단계', () => {
    expect(lesson.steps.map((s) => s.chapter)).toEqual(['problem', 'problem', 'technique', 'insight', 'technique', 'tradeoff', 'problem', 'solution', 'insight', 'recap'])
    expect(lesson.track).toBe('builder')
    expect(lessonMeta('mcp')!.ready).toBe(true)
    expect(lessonMeta('mcp')!.steps).toBe(lesson.steps.length)
    expect(lesson.goals.map((g) => g.step)).toEqual([2, 3, 5, 7, 8])
  })

  it('지표 칩 = lib 계산(설계 4절): 직접 연결한 1 · 2단계는 서버 0개, 7단계 나빠짐 · 8단계 좋아짐', () => {
    expect(lesson.steps.map((s) => chipsOf(s.metrics))).toEqual([
      ['0개', '3개', '180'],
      ['0개', '6개', '360'],
      ['2개', '6개', '360'],
      ['2개', '6개', '360'],
      ['2개', '6개', '360'],
      ['2개', '6개', '360'],
      ['8개', '24개', '1,440'],
      ['2개', '6개', '360'],
      ['3개', '9개', '540'],
      [null, null, null],
    ])
    expect(lesson.steps.map((s) => tonesOf(s.metrics))).toEqual([',,', ',,', ',,', ',,', ',,', ',,', ',bad,bad', ',good,good', ',,', ',,'])
  })

  it('6단계 조절 막대: 서버 1 · 2 · 4 · 8, 처음 값은 2. 칩 · 띠 · 계산 줄 · 알림이 값을 따른다', () => {
    expect(step(6).control).toMatchObject({ type: 'slider', id: 'servers', min: 0, max: 3, initial: 1 })
    const want = [
      { n: 1, desc: 180, read: 419 },
      { n: 2, desc: 360, read: 599 },
      { n: 4, desc: 720, read: 959 },
      { n: 8, desc: 1440, read: 1679 },
    ]
    want.forEach(({ n, desc, read }, v) => {
      const view = serversView(v)
      const strip = view.scene.entities.window as StripEntity
      expect(descOf(strip), `${n}`).toBe(desc)
      expect(titleTotal(strip), `${n}`).toBe(read)
      expect(readsOf({ servers: n })[0]).toBe(read)
      expect(chipsOf(view.metrics)).toEqual([`${n}개`, `${n * 3}개`, desc.toLocaleString('en-US')])
      expect(tonesOf(view.metrics)).toBe(n > 2 ? ',bad,bad' : ',,')
      const calc = view.scene.entities.calc as PanelEntity
      expect(calc.lines.map((l) => [l.op ?? '', l.value.ko])).toEqual([
        ['', `${n}개`],
        ['×', '3개'],
        ['×', '60'],
        ['=', desc.toLocaleString('en-US')],
      ])
      expect(view.announce!.ko).toBe(`서버 ${n}개. 도구 ${n * 3}개, 설명 토큰 ${desc.toLocaleString('en-US')}.`)
      // 서버 카드: 1은 주문 서버만, 2는 재고 서버까지, 4와 8은 다른 서버 카드(배지 서버 ×3, ×7)
      const servers = Object.keys(view.scene.entities).filter((k) => SERVER_CARDS.includes(k))
      expect(servers, `${n}`).toEqual(n === 1 ? ['orders'] : n === 2 ? ['orders', 'stock'] : ['orders', 'more'])
      if (n >= 4) expect((view.scene.entities.more as CardEntity).badges![0].text.ko).toBe(`서버 ×${n - 1}`)
    })
    // 처음 값의 장면이 단계 장면이다
    expect(step(6).scene).toEqual(serversView(1).scene)
    const ids = (v: number) => serversView(v).scene.flows.map((f) => f.id).join()
    expect(new Set([0, 1, 2, 3].map(ids)).size).toBe(4)
  })

  it('띠 제목의 수 = 구간의 합 = lib(485 · 599 · 665 · 1,745 · 845 · 695)', () => {
    const want = [485, 599, 599, 599, 665, 599, 1745, 599, 845, 695]
    lesson.steps.forEach((s, i) => {
      const strip = s.scene.entities.window as StripEntity
      expect(titleTotal(strip), `${i + 1}`).toBe(want[i])
      expect(segSum(strip), `${i + 1}`).toBe(want[i])
    })
    expect([readsOf({ servers: 1 })[1], readsOf({ servers: 2 })[1], readsOf({ servers: 8 })[1], readsOf({ servers: 3 })[1], stripTotalOf({ servers: 2 })]).toEqual([485, 665, 1745, 845, 695])
    expect(lesson.steps.map((s) => descOf(s.scene.entities.window as StripEntity))).toEqual([180, 360, 360, 360, 360, 360, 1440, 360, 540, 360])
    expect(descTokensOf({ servers: 3 })).toBe(540)
  })

  it('바닥 영역은 4단계에만, 주문 서버의 도구 셋(좁은 배치는 둘)을 담는다. 4단계에는 모델이 없다', () => {
    lesson.steps.forEach((s, i) => expect(Object.values(s.scene.entities).some((e) => e.kind === 'zone'), `${i + 1}`).toBe(i === 3))
    const zone = step(4).scene.entities.zone as ZoneEntity
    expect(zone.inside).toEqual(['lookup', 'swap', 'track'])
    expect((step(4).scene.entities.track as CardEntity).only).toBe('wide')
    expect(step(4).scene.entities.model).toBeUndefined()
    // 가운데 도구가 주문 서버 자리(넓은 배치)에 선다
    expect(step(4).scene.entities.swap.at.wide).toEqual(step(5).scene.entities.orders.at.wide)
  })

  it('서버 카드: 배지 도구 ×3은 이름 아래, 재고 서버는 넓은 배치에만. 7 · 9단계 좁은 배치는 도구 호출이 가는 서버만', () => {
    for (const s of lesson.steps)
      for (const [id, e] of Object.entries(s.scene.entities))
        if (SERVER_CARDS.includes(id)) expect((e as CardEntity).badges![0], id).toMatchObject({ place: 'under', mono: true })
    expect((step(3).scene.entities.stock as CardEntity).only).toBe('wide')
    for (const n of [7, 9]) {
      expect((step(n).scene.entities.orders as CardEntity).only, `${n}`).toBe('wide')
      expect(step(n).scene.entities.stock, `${n}`).toBeUndefined()
    }
    expect(step(7).scene.links.run.to).toBe('suppliers')
    expect(step(9).scene.links.run.to).toBe('reviews')
    expect(step(5).scene.links.run.to).toBe('orders')
  })

  it('도구 목록 선: 3 · 8단계 서버마다 하나, 띠의 도구 설명 구간에 닿고 이름은 첫 선에만', () => {
    for (const n of [3, 8]) {
      const links = Object.entries(step(n).scene.links).filter(([id]) => id.startsWith('list-'))
      expect(links.map(([, l]) => l.from), `${n}`).toEqual(['orders', 'stock'])
      for (const [, l] of links) expect(l.toAnchor).toMatchObject({ segment: 'desc' })
      expect(links.map(([, l]) => l.label?.ko ?? null)).toEqual(['도구 목록', null])
      // 목록은 서버 차례로 온다(둘째는 첫째 뒤)
      const flows = step(n).scene.flows
      expect(flows[1].after).toBe(flows[0].id)
    }
  })

  it('무거운 카드는 한 단계에 하나(4단계는 없음)', () => {
    const heavy = ['doc', 'panel', 'calc', 'picks']
    lesson.steps.forEach((s, i) => expect(Object.keys(s.scene.entities).filter((k) => heavy.includes(k)), `${i + 1}`).toHaveLength(i === 3 ? 0 : 1))
  })

  it('7단계 필드 카드: 도구 호출 20개 가운데 주문 조회 18 · 발주 조회 2(틀림), 잘못 고르기는 서버 8에서만', () => {
    const picks = step(7).scene.entities.picks as PanelEntity
    expect(picks.form).toBe(true)
    expect(picks.lines.map((l) => [l.label.ko, l.value.ko, l.status])).toEqual([
      ['주문 조회', '18개', 'grounded'],
      ['발주 조회', '2개', 'made-up'],
    ])
    expect([1, 2, 4, 8].map((n) => wrongPicksOf({ servers: n }))).toEqual([0, 0, 0, 2])
  })

  it('9단계 문서 카드: 섞인 문장에 빨간 밑줄을 긋고, 본문이 그 문장을 인용한다', () => {
    const doc = step(9).scene.entities.doc as { marks: { text: Text; tone: string }[] }
    expect(doc.marks).toHaveLength(1)
    expect(doc.marks[0].tone).toBe('bad')
    expect(bodyOf(9)).toContain(doc.marks[0].text.ko)
    expect(bodyOf(9, 'en')).toContain(doc.marks[0].text.en)
  })

  it('본문의 수는 계산과 같다', () => {
    expect(bodyOf(1)).toContain(`${LESSON_24.TOTAL.trip1}토큰`)
    expect(bodyOf(5)).toContain(`${LESSON_24.TOTAL.trip2}토큰`)
    expect(bodyOf(6)).toContain('180, 360, 720, 1,440')
    expect(bodyOf(6)).toContain('419, 599, 959, 1,679')
    expect(bodyOf(7)).toContain('1,745토큰')
    expect(bodyOf(9)).toContain('540토큰')
    expect(bodyOf(10)).toContain('1,440토큰')
  })

  it('다음 레슨: 마지막 콜아웃은 개발자 과정의 다음 준비된 레슨', () => {
    expect(step(10).callout!.kind).toBe('next')
    expect(step(10).callout!.text.ko).toContain(LESSON_24.NEXT_READY!.title.ko)
    for (let n = 1; n <= 9; n++) expect(bodyOf(n), `${n}`).not.toContain('다음 레슨')
  })

  it('배치: 서버 카드의 배지는 모든 단계 × 10 크기 × 두 언어에서 그려진다', () => {
    const scenes = lessonScenes(lesson)
    for (const [width, height] of SIZES) {
      const fit = fitScenes({ scenes, width, height })
      for (const lang of LANGS) {
        const l = layoutScene({ scene: step(5).scene, lang, width, height, fit })
        expect(l.things.orders.badges, `${width} ${lang}`).toHaveLength(1)
      }
    }
  })
})

describe('MCP: 글', () => {
  it('"MCP"는 3단계에서 처음 풀이한다(1 · 2단계 본문에 없다), 영어 풀이 이름은 한 번', () => {
    expect(bodyOf(1)).not.toContain('MCP')
    expect(bodyOf(2)).not.toContain('MCP')
    expect(bodyOf(3)).toMatch(/^MCP는 앱에 도구를 연결하는 방식을 정한 표준이에요/)
    const full = lesson.steps.flatMap((s) => s.body.filter((b) => b.en.includes('Model Context Protocol')))
    expect(full).toHaveLength(1)
    for (const t of proseText('ko')) expect(t).not.toContain('Model Context Protocol')
  })

  it('쓰지 않는 말(본문 · 콜아웃): 연동 · 접속 · 클라이언트 · 호스트 · 프로토콜 · 플러그인', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/연동|접속|클라이언트|호스트|프로토콜|플러그인/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/\b(client|host|plugin|integration)s?\b/i)
  })

  it('의인화하지 않는다: 서버 · 모델이 알다 · 이해하다 · 판단하다를 쓰지 않는다', () => {
    // 본문과 콜아웃에 제목과 목표까지 본다("모델은 MCP를 모르고"도 막는다)
    const ko = [...proseText('ko'), ...lesson.steps.map((st) => st.title.ko), ...lesson.goals.map((g) => g.text.ko)]
    for (const t of ko) expect(t, t).not.toMatch(/(모델|서버)(이|은|는|가) [^.]{0,10}(이해|판단|알아|알고|모르)/)
    for (const t of proseText('en')) expect(t, t).not.toMatch(/(model|server) (understands|knows|decides|judges)/i)
  })

  it('"도구 호출(tool call)"은 1단계에서 한 번만 영어를 붙이고, 5단계가 그림의 도구 호출을 가리킨다', () => {
    expect(bodyOf(1)).toContain('도구 호출(tool call)')
    expect(proseText('ko').join(' ').match(/tool call/g)).toHaveLength(1)
    expect(bodyOf(5)).toContain('그림의 도구 호출은')
  })

  it('옛말을 쓰지 않는다: 잇다 · 이은 서버 · 손으로 잇기는 "연결"로, 틀은 "스키마"로, 칸은 "부분"으로 쓴다', () => {
    for (const t of proseText('ko')) expect(t, t).not.toMatch(/이은 서버|손으로 이|서버[에를만] ?이[어으을]|넣을 값의 틀|(설정|결과|챗봇|고객) 칸/)
  })

  it('"N강"을 쓰지 않는다', () => {
    for (const t of proseText('ko')) expect(t).not.toMatch(/\d+강/)
  })
})
