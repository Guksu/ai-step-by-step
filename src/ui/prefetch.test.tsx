// 미리 불러오기 — 이 파일은 모듈을 새로 읽으므로(파일마다 따로) 아무 레슨도 불러 두지 않은 채 시작한다
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as lessons from '../course/lessons'
import { App } from './App'

vi.mock('../course/lessons', async (importOriginal) => {
  const real = await importOriginal<typeof import('../course/lessons')>()
  return { ...real, loadLesson: vi.fn(real.loadLesson) }
})

describe('미리 불러오기', () => {
  it('레슨 링크에 마우스를 올리면 그 레슨을 바로 부른다(누르기 전에)', async () => {
    window.history.replaceState(null, '', '#/')
    render(<App />)
    await act(async () => {})
    const link = document.querySelector('a[href="#/looking-around/1"]')!
    expect(lessons.loadLesson).not.toHaveBeenCalledWith('looking-around')
    fireEvent.pointerOver(link)
    expect(lessons.loadLesson).toHaveBeenCalledWith('looking-around')
  })

  it('첫 화면을 그린 뒤 한가할 때 준비된 레슨을 모두 불러 둔다', async () => {
    window.history.replaceState(null, '', '#/')
    render(<App />)
    await waitFor(
      () => {
        for (const id of lessons.READY_LESSON_IDS) expect(lessons.cachedLesson(id)).not.toBeNull()
      },
      { timeout: 10000, interval: 100 },
    )
  }, 15000)
})
