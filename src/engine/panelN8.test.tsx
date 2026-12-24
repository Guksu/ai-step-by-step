// N8 표 카드의 칸 상태와 계산 줄(개발자 과정, 23강 구조화 출력): 줄 앞의 결과 아이콘(status), 연산 기호(op), 고정폭 이름(mono), 값의 입력칸(form).
// 다섯이 없으면 1~22강의 표와 한 픽셀도 다르지 않다. 치수와 DOM이 그대로인지 함께 본다
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Panel } from './entities/Panel'
import { measurePanel, PANEL_LEAD } from './measure'
import type { PanelEntity, PanelLine } from './types'

const T = (ko: string, en: string) => ({ ko, en })
const line = (over: Partial<PanelLine> = {}): PanelLine => ({ label: T('주문 번호', 'Order'), value: T('51208', '51208'), ...over })
const panel = (lines: PanelLine[], over: Partial<PanelEntity> = {}): PanelEntity => ({ kind: 'panel', title: T('신청서', 'Form'), lines, at: { wide: [0, 0], tall: [0, 0] }, ...over })
const measure = (e: PanelEntity, compact = false) => measurePanel({ entity: e, lang: 'ko', mode: compact ? 'tall' : 'wide', maxWidth: 400, compact })
const view = (e: PanelEntity) => {
  const body = measure(e)
  return render(
    <svg>
      <Panel entity={e} body={body} lang="ko" />
    </svg>,
  ).container
}

describe('N8 치수', () => {
  it('status나 op가 있으면 좁은 형태의 이름 칸이 그만큼 넓어진다(아이콘 열, 연산 기호 열)', () => {
    const plain = measure(panel([line()]), true)
    const withStatus = measure(panel([line({ status: 'grounded' })]), true)
    const withOp = measure(panel([line({ op: '+' })]), true)
    expect(withStatus.labelW - plain.labelW).toBe(PANEL_LEAD.status)
    expect(withOp.labelW - plain.labelW).toBe(PANEL_LEAD.op)
  })
  it('form이면 값 칸의 안쪽 여백만큼 값 폭이 늘어난다', () => {
    const plain = measure(panel([line()]), true)
    const form = measure(panel([line()], { form: true }), true)
    expect(form.valueW - plain.valueW).toBe(PANEL_LEAD.formPad * 2)
  })
  it('mono 이름은 고정폭으로 잰다(order_id는 본문 글꼴보다 넓다)', () => {
    const body = measure(panel([line({ label: T('order_id', 'order_id') })]), true)
    const mono = measure(panel([line({ label: T('order_id', 'order_id'), mono: true })]), true)
    expect(mono.labelW).not.toBe(body.labelW)
  })
  it('다섯이 없으면 치수가 그대로다', () => {
    const a = measure(panel([line(), line({ label: T('상품', 'Item'), value: T('운동화', 'Sneakers'), word: true })], { stackTight: true }))
    expect(a.rows.map((r) => r.y)).toEqual([0, 32])
  })
})

describe('N8 그리기', () => {
  it('status마다 결과 아이콘을 그린다(모양이 같으면 뜻도 같다. ResultIcon)', () => {
    const c = view(panel([line({ status: 'grounded' }), line({ status: 'made-up' }), line({ status: 'unknown' })]))
    expect([...c.querySelectorAll('.panel-status [data-icon]')].map((n) => n.getAttribute('data-icon'))).toEqual(['grounded', 'made-up', 'unknown'])
  })
  it('op는 이름 앞 연산 기호이고, "="인 줄 위에는 가는 선을 긋는다', () => {
    const c = view(panel([line({ op: '+' }), line({ op: '=', strong: true })]))
    expect([...c.querySelectorAll('.panel-op')].map((n) => n.textContent)).toEqual(['+', '='])
    expect(c.querySelectorAll('.panel-sum-rule')).toHaveLength(1)
  })
  it('form이면 값마다 옅은 칸을 그린다', () => {
    const c = view(panel([line(), line()], { form: true }))
    expect(c.querySelectorAll('.panel-field')).toHaveLength(2)
  })
  it('mono 이름에 mono 클래스를 붙인다', () => {
    const c = view(panel([line({ mono: true })]))
    expect(c.querySelector('.panel-label')?.classList.contains('mono')).toBe(true)
  })
  it('다섯이 없으면 아이콘, 기호, 선, 칸이 하나도 없다', () => {
    const c = view(panel([line(), line()]))
    expect(c.querySelectorAll('.panel-status, .panel-op, .panel-sum-rule, .panel-field')).toHaveLength(0)
  })
})
