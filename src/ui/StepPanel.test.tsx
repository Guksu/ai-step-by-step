import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Step } from '../course/types'
import { StepPanel } from './StepPanel'

const t = (ko: string, en = ko) => ({ ko, en })

const base: Step = {
  short: t('짧게', 'Short'),
  chapter: 'technique',
  title: t('제목', 'Title'),
  body: [t('본문', 'Body')],
  metrics: {},
  scene: { entities: {}, links: {}, flows: [] },
}

const panel = (step: Step, lang: 'ko' | 'en' = 'ko') =>
  render(<StepPanel step={step} index={1} total={3} lang={lang} nav={null} />)

describe('설명 칸의 코드 조각', () => {
  it('없으면 그리지 않는다(누구나 레슨의 설명 칸은 그대로)', () => {
    const { container } = panel(base)
    expect(container.querySelector('.snippet')).toBeNull()
    expect(container.querySelector('.step-table')).toBeNull()
  })

  it('본문 아래 고정폭 상자 하나: 글은 꺾쇠를 해석하지 않고 글자 그대로 그리며, 넘치면 상자 안에서 스크롤하도록 포커스를 받는다', () => {
    const { container } = panel({
      ...base,
      callout: { kind: 'tip', text: t('팁', 'Tip') },
      snippet: { title: t('요청 한 줄', 'One request'), text: t('{"top_k": 5, "q": "<b>환불</b>"}', '{"top_k": 5, "q": "<b>refund</b>"}') },
    })
    const box = container.querySelector('figure.snippet')!
    expect(box).not.toBeNull()
    const pre = box.querySelector('pre')!
    expect(pre.textContent).toBe('{"top_k": 5, "q": "<b>환불</b>"}')
    expect(pre.querySelector('b')).toBeNull()
    expect(pre.getAttribute('tabindex')).toBe('0')
    expect(box.querySelector('figcaption')?.textContent).toBe('요청 한 줄')
    // 제목이 있으면 상자의 이름이 된다(포커스를 받은 상자를 스크린 리더가 읽을 이름)
    expect(pre.getAttribute('aria-labelledby')).toBe(box.querySelector('figcaption')!.id)
    // 순서: 본문 → 코드 조각 → 콜아웃
    const order = [...container.querySelectorAll('.step-body, .snippet, .callout')].map((e) => e.className.split(' ')[0])
    expect(order).toEqual(['step-body', 'snippet', 'callout'])
  })

  it('제목이 없으면 figcaption 없이 그린다', () => {
    const { container } = panel({ ...base, snippet: { text: t('max_tokens: 400') } }, 'en')
    expect(container.querySelector('figure.snippet figcaption')).toBeNull()
    expect(container.querySelector('figure.snippet pre')?.textContent).toBe('max_tokens: 400')
  })
})

describe('설명 칸의 긴 표', () => {
  const table: Step['table'] = {
    caption: t('실패 유형', 'Failure kinds'),
    head: [t('유형', 'Kind'), t('횟수', 'Count'), t('고칠 곳', 'Fix')],
    rows: [
      [t('빠진 근거', 'Missing source'), t('7'), t('<b>찾기</b>', '<b>Search</b>')],
      [t('틀린 형식', 'Wrong format'), t('3'), t('출력', 'Output')],
    ],
  }

  it('caption과 열·행 제목(scope)이 있는 HTML 표로 그리고, 칸의 글은 허용한 서식 태그만 해석한다', () => {
    panel({ ...base, table })
    const el = screen.getByRole('table', { name: '실패 유형' })
    expect(el.querySelectorAll('thead th[scope="col"]')).toHaveLength(3)
    expect(el.querySelectorAll('tbody th[scope="row"]')).toHaveLength(2)
    expect(el.querySelectorAll('tbody td')).toHaveLength(4)
    expect(el.querySelector('tbody b')?.textContent).toBe('찾기')
  })

  it('좁은 화면에서 스크롤되는 바깥 칸은 이름 있는 영역이고 포커스를 받는다', () => {
    const { container } = panel({ ...base, table }, 'en')
    const wrap = container.querySelector('.step-table')!
    expect(wrap.getAttribute('tabindex')).toBe('0')
    expect(wrap.getAttribute('role')).toBe('region')
    expect(screen.getByRole('region', { name: 'Failure kinds' })).toBe(wrap)
  })

  it('captionHidden이면 표 이름은 화면에서 감추고(첫 열 제목과 겹칠 때) 스크린 리더용 이름으로만 남긴다', () => {
    const { container } = panel({ ...base, table: { ...table, captionHidden: true } })
    const cap = container.querySelector('.step-table caption')!
    expect(cap.classList.contains('sr-only')).toBe(true)
    expect(screen.getByRole('table', { name: '실패 유형' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '실패 유형' })).toBeTruthy()
    const { container: c2 } = panel({ ...base, table })
    expect(c2.querySelector('.step-table caption')!.classList.contains('sr-only')).toBe(false)
  })

  it('코드 조각과 표가 함께 있으면 본문 → 코드 → 표 → 콜아웃 순서다', () => {
    const { container } = panel({ ...base, table, snippet: { text: t('x') }, callout: { kind: 'tip', text: t('팁') } })
    const order = [...container.querySelectorAll('.step-body, .snippet, .step-table, .callout')].map((e) => e.className.split(' ')[0])
    expect(order).toEqual(['step-body', 'snippet', 'step-table', 'callout'])
  })
})
