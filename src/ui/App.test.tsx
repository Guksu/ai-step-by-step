import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PROGRESS_KEY } from '../state/progress'
import { SETTINGS_KEY } from '../state/settings'
import { App } from './App'

const open = (hash: string, lang: 'ko' | 'en' = 'ko') => {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang, theme: 'light', track: null }))
  window.history.replaceState(null, '', hash)
  return render(<App />)
}

const stepTitle = () => document.querySelector('.step-title')

const metric = (label: string) => {
  const chips = screen.getByRole('list', { name: '지표' })
  const item = within(chips).getByText(label).closest('li')!
  // 낭독용 "(나빠짐)"은 빼고 보이는 값만 견준다
  const value = item.querySelector('.metric-value')!.cloneNode(true) as HTMLElement
  value.querySelector('.sr-only')?.remove()
  return value.textContent
}

describe('레슨 화면', () => {
  it('→ ← 키로 단계를 넘기고 주소가 따라온다', async () => {
    open('#/question-journey/1')
    expect(stepTitle()).toHaveTextContent('손님이 답이 늦다고 해요')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/2')
    expect(stepTitle()).toHaveTextContent('글을 조각으로 나눠요')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(window.location.hash).toBe('#/question-journey/1')
    // 첫 단계에서 ←는 그대로
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(window.location.hash).toBe('#/question-journey/1')
  })

  it('입력칸에 포커스가 있으면 화살표를 가로채지 않는다', () => {
    open('#/question-journey/9')
    const slider = screen.getByRole('slider')
    slider.focus()
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/9')
  })

  it('Space는 멈춤·재생을 바꾼다', () => {
    open('#/question-journey/4')
    const button = screen.getByRole('button', { name: '멈춤' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByRole('button', { name: '재생' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('바뀐 단계를 낭독 영역이 알린다', () => {
    open('#/question-journey/3')
    expect(screen.getByText('10단계 중 3단계: 모델이 받는 것은 질문만이 아니에요')).toHaveAttribute('aria-live', 'polite')
  })

  it('마지막 단계에 닿으면 레슨을 완료로 적고, 목표가 모두 체크된다', () => {
    open('#/question-journey/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['question-journey'])
    expect(saved.last).toEqual({ id: 'question-journey', step: 10 })
    const goals = screen.getByRole('heading', { name: '이 레슨에서 배우는 것' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    // 다음 레슨이 준비 중이라 마지막 버튼은 "목록으로"
    expect(screen.getAllByText('목록으로').length).toBeGreaterThan(0)
  })

  it('9단계의 답 길이 막대가 전체 시간을 바꾸고, 첫 글자까지는 그대로 둔다', () => {
    open('#/question-journey/9')
    expect(metric('전체')).toBe('9.0초')
    expect(metric('첫 글자까지')).toBe('0.4초')
    const slider = screen.getByRole('slider', { name: /답 길이/ })
    fireEvent.change(slider, { target: { value: '1' } })
    expect(metric('전체')).toBe('0.8초')
    expect(metric('첫 글자까지')).toBe('0.4초')
    expect(screen.getByText('한 문장 · 20조각')).toBeInTheDocument()
    const svg = screen.getByRole('img', { name: '사례: "메뉴 전부 설명해 줘"' })
    expect(svg.textContent).toContain('챗봇 · 20조각')
  })

  it('무대는 단계 제목을 이름으로 가진 그림이다', () => {
    open('#/question-journey/6')
    expect(screen.getByRole('img', { name: '뽑은 조각을 다시 넣고 되풀이해요' })).toBeInTheDocument()
  })

  it('범위 밖 단계는 끝 단계로 고친다', () => {
    open('#/question-journey/42')
    expect(window.location.hash).toBe('#/question-journey/10')
  })

  it('영어로 바꾸면 화면 글에 한글이 남지 않는다(언어 버튼 제외)', async () => {
    const user = userEvent.setup()
    open('#/question-journey/5')
    await user.click(screen.getByRole('button', { name: 'English' }))
    const main = document.querySelector('.lesson-layout')!
    const text = (main.textContent ?? '').replace('한국어', '')
    expect(/[가-힣]/.test(text)).toBe(false)
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('첫 화면', () => {
  it('모듈 9개, 준비된 레슨은 링크, 나머지는 준비 중', () => {
    open('#/')
    const map = screen.getByRole('heading', { name: '강의 지도' }).closest('section')!
    expect(map.querySelectorAll('.map-module')).toHaveLength(9)
    expect(within(map).getAllByText('준비 중')).toHaveLength(39)
    expect(within(map).getByRole('link', { name: '질문 하나의 여행' })).toHaveAttribute('href', '#/question-journey/1')
  })

  it('길을 고르면 저장되고, 고른 길 밖의 레슨이 옅어진다', async () => {
    const user = userEvent.setup()
    open('#/')
    await user.click(screen.getByRole('radio', { name: /쓰는 사람/ }))
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_KEY)!).track).toBe('everyone')
    expect(document.querySelectorAll('.map .lesson-row.is-faded')).toHaveLength(22)
  })

  it('모르는 레슨 주소는 첫 화면으로 보내고 알린다', () => {
    open('#/nope/2')
    expect(window.location.hash).toBe('#/')
    expect(screen.getByRole('status')).toHaveTextContent('찾는 레슨이 아직 없어요')
  })

  it('이어 보기는 마지막으로 본 자리로 간다', async () => {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify({ completed: [], last: { id: 'question-journey', step: 4 }, reached: { 'question-journey': 4 } }))
    open('#/')
    await act(async () => {})
    expect(screen.getByRole('link', { name: /이어 보기/ })).toHaveAttribute('href', '#/question-journey/4')
  })
})
