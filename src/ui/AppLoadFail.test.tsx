// 레슨 파일을 받지 못할 때(오프라인·배포 중 파일 교체). 진짜 불러오기를 감싸 고른 레슨만 실패시킨다
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SETTINGS_KEY } from '../state/settings'
import { App } from './App'

const failing = vi.hoisted(() => new Set<string>())

vi.mock('../course/lessons', async (importOriginal) => {
  const real = await importOriginal<typeof import('../course/lessons')>()
  return {
    ...real,
    loadLesson: (id: string) => (failing.has(id) ? Promise.reject(new Error('offline')) : real.loadLesson(id)),
  }
})

afterEach(() => failing.clear())

const open = (hash: string) => {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang: 'ko', theme: 'light', track: null }))
  window.history.replaceState(null, '', hash)
  return render(<App />)
}

describe('레슨을 불러오지 못하면', () => {
  it('알림과 함께 첫 화면으로 가고 주소도 #/로 고친다 — 같은 레슨을 다시 누르면 다시 불러온다', async () => {
    const user = userEvent.setup()
    failing.add('tokens-and-memory')
    open('#/question-journey/4')
    await screen.findByRole('img', {}, { timeout: 3000 })
    await user.click(within(document.querySelector<HTMLElement>('.sidebar')!).getByRole('link', { name: '토큰과 기억의 한계' }))
    await waitFor(() => expect(window.location.hash).toBe('#/'))
    expect(screen.getByRole('status')).toHaveTextContent('찾는 레슨이 아직 없어요')
    expect(screen.getByRole('heading', { name: '강의 지도' })).toBeInTheDocument()
    // 다시 누르면(이번에는 받아진다) 그 레슨이 열린다
    failing.clear()
    const map = screen.getByRole('heading', { name: '강의 지도' }).closest('section')!
    await user.click(within(map).getByRole('link', { name: '토큰과 기억의 한계' }))
    expect(await screen.findByRole('heading', { level: 1, name: '토큰과 기억의 한계' }, { timeout: 3000 })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
  })

  it('주소로 바로 들어온 레슨을 받지 못해도 같다(빈 자리에 머물지 않는다)', async () => {
    failing.add('words-as-numbers')
    open('#/words-as-numbers/3')
    await act(async () => {})
    await waitFor(() => expect(window.location.hash).toBe('#/'))
    expect(screen.getByRole('status')).toHaveTextContent('찾는 레슨이 아직 없어요')
  })
})
