import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PROGRESS_KEY } from '../state/progress'
import { SETTINGS_KEY } from '../state/settings'
import { loadLesson } from '../course/lessons'
import { App } from './App'

const open = async (hash: string, lang: 'ko' | 'en' = 'ko', track: 'everyone' | 'builder' | null = null) => {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang, theme: 'light', track }))
  window.history.replaceState(null, '', hash)
  const r = render(<App />)
  // 레슨 데이터는 따로 불러오므로 무대가 그려질 때까지 기다린다
  if (/^#\/[a-z]/.test(hash) && !hash.startsWith('#/nope') && !hash.startsWith('#/%')) await screen.findByRole('img', {}, { timeout: 3000 })
  else await act(async () => {})
  return r
}

const stepTitle = () => document.querySelector('.step-title')

const metric = (label: string) => {
  const chips = screen.getByRole('list', { name: '지표' })
  const item = within(chips).getByText(label).closest('li')!
  return item.querySelector('.metric-value .mono')!.textContent
}

describe('레슨 화면', () => {
  it('→ ← 키로 단계를 넘기고 주소가 따라온다', async () => {
    await open('#/question-journey/1')
    expect(stepTitle()).toHaveTextContent('고객이 답이 늦다고 해요')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/2')
    expect(stepTitle()).toHaveTextContent('글을 토큰으로 나눠요')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(window.location.hash).toBe('#/question-journey/1')
    // 첫 단계에서 ←는 그대로
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(window.location.hash).toBe('#/question-journey/1')
  })

  it('입력칸에 포커스가 있으면 화살표를 가로채지 않는다', async () => {
    await open('#/question-journey/9')
    const slider = screen.getByRole('slider')
    slider.focus()
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/9')
  })

  it('다음을 마우스로 누른 뒤에도(포커스가 링크에 남아도) 화살표가 단계를 넘긴다', async () => {
    const user = userEvent.setup()
    await open('#/question-journey/1')
    const next = document.querySelector<HTMLAnchorElement>('[data-nav="panel-next"]')!
    await user.click(next)
    expect(window.location.hash).toBe('#/question-journey/2')
    expect(document.activeElement).toBe(next)
    await user.keyboard('{ArrowRight}')
    expect(window.location.hash).toBe('#/question-journey/3')
    await user.keyboard('{ArrowLeft}')
    expect(window.location.hash).toBe('#/question-journey/2')
  })

  it('버튼 위의 Space는 그 버튼을 누르고, 멈춤을 가로채지 않는다', async () => {
    const user = userEvent.setup()
    await open('#/question-journey/4')
    const replay = screen.getByRole('button', { name: '다시 재생' })
    replay.focus()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: '멈춤' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('단계 넘기기(다음·키·단계 줄)는 기록을 쌓지 않는다', async () => {
    const user = userEvent.setup()
    await open('#/question-journey/1')
    const before = window.history.length
    await user.click(document.querySelector<HTMLAnchorElement>('[data-nav="panel-next"]')!)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    const rail = screen.getByRole('navigation', { name: '단계' })
    await user.click(within(rail).getByRole('link', { name: /긴 대화/ }))
    expect(window.location.hash).toBe('#/question-journey/8')
    expect(window.history.length).toBe(before)
  })

  it('목록에서 지금 레슨을 다시 눌러도 1단계로 돌아가지 않는다', async () => {
    const user = userEvent.setup()
    await open('#/question-journey/6')
    const sidebar = document.querySelector('.sidebar')!
    const link = within(sidebar as HTMLElement).getByRole('link', { name: '질문이 답이 되기까지' })
    expect(link).toHaveAttribute('href', '#/question-journey/6')
    await user.click(link)
    expect(window.location.hash).toBe('#/question-journey/6')
  })

  it('목록이 사이드바와 서랍에 두 번 그려져도 id가 겹치지 않는다', async () => {
    await open('#/question-journey/1')
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const b of document.querySelectorAll('[aria-controls]')) {
      expect(document.querySelectorAll(`[id="${b.getAttribute('aria-controls')}"]`)).toHaveLength(1)
    }
  })

  it('나쁜 값의 칩은 색만이 아니라 보이는 글자로도 알린다', async () => {
    await open('#/question-journey/8')
    const chips = screen.getByRole('list', { name: '지표' })
    expect(within(chips).getAllByText('나빠짐')).toHaveLength(2)
  })

  it('Space는 멈춤·재생을 바꾼다', async () => {
    await open('#/question-journey/4')
    const button = screen.getByRole('button', { name: '멈춤' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByRole('button', { name: '재생' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('바뀐 단계를 스크린 리더용 알림 영역에서 알린다', async () => {
    await open('#/question-journey/3')
    expect(screen.getByText('10단계 중 3단계: 모델은 질문만 받지 않아요')).toHaveAttribute('aria-live', 'polite')
  })

  it('마지막 단계에 닿으면 레슨을 완료로 적고, 목표가 모두 체크된다', async () => {
    await open('#/question-journey/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['question-journey'])
    expect(saved.last).toEqual({ id: 'question-journey', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    // 다음 레슨(2강)이 준비됐으니 마지막 버튼은 다음 레슨의 제목
    expect(screen.getAllByText('다음: 토큰과 기억의 한계').length).toBeGreaterThan(0)
  })

  it('2강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(3강) 제목이다', async () => {
    await open('#/tokens-and-memory/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['tokens-and-memory'])
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 왜 매번 답이 다른가').length).toBeGreaterThan(0)
  })

  it('3강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(4강) 제목이다', async () => {
    await open('#/why-answers-differ/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['why-answers-differ'])
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 왜 지어내는가').length).toBeGreaterThan(0)
  })

  it('4강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(5강) 제목이다', async () => {
    await open('#/why-it-makes-things-up/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['why-it-makes-things-up'])
    expect(saved.last).toEqual({ id: 'why-it-makes-things-up', step: 11 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 단어가 숫자가 되는 법').length).toBeGreaterThan(0)
  })

  it('5강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(6강) 제목이다', async () => {
    await open('#/words-as-numbers/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['words-as-numbers'])
    expect(saved.last).toEqual({ id: 'words-as-numbers', step: 11 })
    expect(screen.getAllByText('다음: 문맥을 읽는 법').length).toBeGreaterThan(0)
  })

  it('6강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(7강) 제목이다', async () => {
    await open('#/looking-around/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['looking-around'])
    expect(saved.last).toEqual({ id: 'looking-around', step: 11 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 층을 쌓으면').length).toBeGreaterThan(0)
  })

  it('7강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(8강) 제목이다', async () => {
    await open('#/stacking-layers/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['stacking-layers'])
    expect(saved.last).toEqual({ id: 'stacking-layers', step: 11 })
    expect(screen.getAllByText('다음: 어디서 배웠나').length).toBeGreaterThan(0)
  })

  it('7강의 마지막 버튼은 영어에서 "Next: Where it learned"', async () => {
    await open('#/stacking-layers/11', 'en')
    expect(screen.getAllByText('Next: Where it learned').length).toBeGreaterThan(0)
  })

  it('8강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(9강) 제목이다', async () => {
    await open('#/where-it-learned/11')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['where-it-learned'])
    expect(saved.last).toEqual({ id: 'where-it-learned', step: 11 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 모델이 받는 글의 구조').length).toBeGreaterThan(0)
  })

  it('8강의 마지막 버튼은 영어에서 "Next: The shape of what the model receives"', async () => {
    await open('#/where-it-learned/11', 'en')
    expect(screen.getAllByText('Next: The shape of what the model receives').length).toBeGreaterThan(0)
  })

  it('9강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(10강) 제목이다', async () => {
    await open('#/what-the-model-receives/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['what-the-model-receives'])
    expect(saved.last).toEqual({ id: 'what-the-model-receives', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 구체적으로 말하기').length).toBeGreaterThan(0)
  })

  it('9강의 마지막 버튼은 영어에서 "Next: Being specific"', async () => {
    await open('#/what-the-model-receives/10', 'en')
    expect(screen.getAllByText('Next: Being specific').length).toBeGreaterThan(0)
  })

  it('10강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(11강) 제목이다', async () => {
    await open('#/being-specific/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['being-specific'])
    expect(saved.last).toEqual({ id: 'being-specific', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 예시로 가르치기').length).toBeGreaterThan(0)
  })

  it('10강의 마지막 버튼은 영어에서 "Next: Teaching by example"', async () => {
    await open('#/being-specific/10', 'en')
    expect(screen.getAllByText('Next: Teaching by example').length).toBeGreaterThan(0)
  })

  it('11강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(12강) 제목이다', async () => {
    await open('#/teaching-by-example/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['teaching-by-example'])
    expect(saved.last).toEqual({ id: 'teaching-by-example', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 생각할 시간 주기').length).toBeGreaterThan(0)
  })

  it('11강의 마지막 버튼은 영어에서 "Next: Giving it room to think"', async () => {
    await open('#/teaching-by-example/10', 'en')
    expect(screen.getAllByText('Next: Giving it room to think').length).toBeGreaterThan(0)
  })

  it('11강의 마지막 버튼은 12강 1단계로, 12강의 마지막 버튼은 13강 1단계로 가는 링크다', async () => {
    const r = await open('#/teaching-by-example/10')
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/room-to-think/1')
    r.unmount()
    window.localStorage.clear()
    await open('#/room-to-think/10')
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/long-material/1')
  })

  it('12강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(13강) 제목이다', async () => {
    await open('#/room-to-think/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['room-to-think'])
    expect(saved.last).toEqual({ id: 'room-to-think', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 긴 자료 다루기').length).toBeGreaterThan(0)
  })

  it('12강의 마지막 버튼은 영어에서 "Next: Working with long material"', async () => {
    await open('#/room-to-think/10', 'en')
    expect(screen.getAllByText('Next: Working with long material').length).toBeGreaterThan(0)
  })

  it('13강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 레슨(14강) 제목이고 14강 1단계로 가는 링크다', async () => {
    await open('#/long-material/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['long-material'])
    expect(saved.last).toEqual({ id: 'long-material', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 답 확인하기').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/checking-answers/1')
  })

  it('13강의 마지막 버튼은 영어에서 "Next: Checking answers"', async () => {
    await open('#/long-material/10', 'en')
    expect(screen.getAllByText('Next: Checking answers').length).toBeGreaterThan(0)
  })

  it('14강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 준비된 레슨(15강) 제목이다', async () => {
    await open('#/checking-answers/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['checking-answers'])
    expect(saved.last).toEqual({ id: 'checking-answers', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 도구 쓰기').length).toBeGreaterThan(0)
    // 과정을 고르지 않았으면 누구나 과정으로 보므로 04의 개발자 레슨을 건너뛰고 05의 15강으로 간다
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/tool-use/1')
  })

  it('14강의 마지막 버튼: 누구나 과정은 도구 쓰기, 개발자 과정은 04의 문서 쪼개기', async () => {
    const { unmount } = await open('#/checking-answers/10', 'ko', 'everyone')
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/tool-use/1')
    unmount()
    await open('#/checking-answers/10', 'ko', 'builder')
    expect(screen.getAllByText('다음: 문서 쪼개기').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/chunking/1')
  })

  it('14강의 마지막 버튼은 개발자 과정의 영어에서 "Next: Splitting documents"', async () => {
    await open('#/checking-answers/10', 'en', 'builder')
    expect(screen.getAllByText('Next: Splitting documents').length).toBeGreaterThan(0)
  })

  it('문서 쪼개기의 마지막 단계: 완료로 적고, 개발자 과정은 04의 벡터 검색, 다른 과정은 05의 도구 쓰기', async () => {
    for (const [track, title, href] of [
      ['builder', '다음: 벡터 검색', '#/vector-search/1'],
      ['everyone', '다음: 도구 쓰기', '#/tool-use/1'],
      [null, '다음: 도구 쓰기', '#/tool-use/1'],
    ] as const) {
      window.localStorage.clear()
      const { unmount } = await open('#/chunking/10', 'ko', track)
      const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
      expect(saved.completed).toEqual(['chunking'])
      expect(saved.last).toEqual({ id: 'chunking', step: 10 })
      const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
      expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
      expect(screen.getAllByText(title).length).toBeGreaterThan(0)
      for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', href)
      unmount()
    }
  })

  it('벡터 검색의 마지막 단계: 완료로 적고, 개발자 과정은 04의 하이브리드 검색과 재순위화, 다른 과정은 05의 도구 쓰기', async () => {
    for (const [track, title, href] of [
      ['builder', '다음: 하이브리드 검색과 재순위화', '#/hybrid-rerank/1'],
      ['everyone', '다음: 도구 쓰기', '#/tool-use/1'],
      [null, '다음: 도구 쓰기', '#/tool-use/1'],
    ] as const) {
      window.localStorage.clear()
      const { unmount } = await open('#/vector-search/10', 'ko', track)
      const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
      expect(saved.completed).toEqual(['vector-search'])
      expect(saved.last).toEqual({ id: 'vector-search', step: 10 })
      expect(screen.getAllByText(title).length).toBeGreaterThan(0)
      for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', href)
      unmount()
    }
  })

  it('하이브리드 검색과 재순위화의 마지막 단계: 완료로 적고, 개발자 과정은 04의 RAG 전체 흐름, 다른 과정은 05의 도구 쓰기', async () => {
    for (const [track, title, href] of [
      ['builder', '다음: RAG 전체 흐름', '#/rag-end-to-end/1'],
      ['everyone', '다음: 도구 쓰기', '#/tool-use/1'],
      [null, '다음: 도구 쓰기', '#/tool-use/1'],
    ] as const) {
      window.localStorage.clear()
      const { unmount } = await open('#/hybrid-rerank/10', 'ko', track)
      const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
      expect(saved.completed).toEqual(['hybrid-rerank'])
      expect(saved.last).toEqual({ id: 'hybrid-rerank', step: 10 })
      expect(screen.getAllByText(title).length).toBeGreaterThan(0)
      for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', href)
      unmount()
    }
  })

  it('RAG 전체 흐름의 마지막 단계: 완료로 적고, 04가 끝나 마지막 버튼은 어느 과정에서나 05의 도구 쓰기', async () => {
    for (const track of ['builder', 'everyone', null] as const) {
      window.localStorage.clear()
      const { unmount } = await open('#/rag-end-to-end/10', 'ko', track)
      const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
      expect(saved.completed).toEqual(['rag-end-to-end'])
      expect(saved.last).toEqual({ id: 'rag-end-to-end', step: 10 })
      expect(screen.getAllByText('다음: 도구 쓰기').length).toBeGreaterThan(0)
      for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/tool-use/1')
      unmount()
    }
  })

  it('21강의 마지막 버튼은 개발자 과정의 영어에서 "Next: RAG end to end"', async () => {
    await open('#/hybrid-rerank/10', 'en', 'builder')
    expect(screen.getAllByText('Next: RAG end to end').length).toBeGreaterThan(0)
  })

  it('20강의 마지막 버튼은 개발자 과정의 영어에서 "Next: Hybrid search and reranking"', async () => {
    await open('#/vector-search/10', 'en', 'builder')
    expect(screen.getAllByText('Next: Hybrid search and reranking').length).toBeGreaterThan(0)
  })

  it('14강의 마지막 버튼은 영어에서 "Next: Using tools"', async () => {
    await open('#/checking-answers/10', 'en')
    expect(screen.getAllByText('Next: Using tools').length).toBeGreaterThan(0)
  })

  it('15강의 마지막 단계: 완료로 적고, 마지막 버튼은 다음 준비된 레슨(16강) 제목이다', async () => {
    await open('#/tool-use/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['tool-use'])
    expect(saved.last).toEqual({ id: 'tool-use', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 에이전트란').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/what-is-an-agent/1')
  })

  it('15강의 마지막 버튼은 영어에서 "Next: What an agent is"', async () => {
    await open('#/tool-use/10', 'en')
    expect(screen.getAllByText('Next: What an agent is').length).toBeGreaterThan(0)
  })

  it('16강의 마지막 단계: 완료로 적고, 마지막 버튼은 17강으로 가는 "다음: 무엇을 넣으면 안 되나"', async () => {
    await open('#/what-is-an-agent/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['what-is-an-agent'])
    expect(saved.last).toEqual({ id: 'what-is-an-agent', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 무엇을 넣으면 안 되나').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/what-not-to-share/1')
  })

  it('16강의 마지막 버튼은 영어에서 "Next: What not to put in"', async () => {
    await open('#/what-is-an-agent/10', 'en')
    expect(screen.getAllByText('Next: What not to put in').length).toBeGreaterThan(0)
  })

  it('17강의 마지막 단계: 완료로 적고, 마지막 버튼은 18강으로 가는 "다음: 어디까지 맡길까"', async () => {
    await open('#/what-not-to-share/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['what-not-to-share'])
    expect(saved.last).toEqual({ id: 'what-not-to-share', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('다음: 어디까지 맡길까').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/how-much-to-trust/1')
  })

  it('17강의 마지막 버튼은 영어에서 "Next: How much to hand over"', async () => {
    await open('#/what-not-to-share/10', 'en')
    expect(screen.getAllByText('Next: How much to hand over').length).toBeGreaterThan(0)
  })

  it('18강의 마지막 단계: 완료로 적고, 누구나 과정은 여기서 끝나 마지막 버튼은 첫 화면으로 가는 "첫 화면"', async () => {
    await open('#/how-much-to-trust/10')
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!)
    expect(saved.completed).toEqual(['how-much-to-trust'])
    expect(saved.last).toEqual({ id: 'how-much-to-trust', step: 10 })
    const goals = screen.getByRole('heading', { name: '목표' }).parentElement!
    expect(goals.querySelectorAll('.goal.is-done')).toHaveLength(5)
    expect(screen.getAllByText('첫 화면').length).toBeGreaterThan(0)
    for (const where of ['panel', 'bar']) expect(document.querySelector(`[data-nav="${where}-next"]`)).toHaveAttribute('href', '#/')
  })

  it('18강의 마지막 버튼은 영어에서 "Home"', async () => {
    await open('#/how-much-to-trust/10', 'en')
    expect(screen.getAllByText('Home').length).toBeGreaterThan(0)
  })

  it('18강 9단계: 확인 단계 위치를 고르면 칩, 띠, 표가 바뀌고 수를 조용히(polite) 알린다', async () => {
    const user = userEvent.setup()
    await open('#/how-much-to-trust/9')
    const segmentsOf = () => [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    const panelText = () => document.querySelector('[data-entity="panel"]')!.textContent
    const live = () => document.querySelector('[data-live="control"]')!.textContent
    expect(segmentsOf()).not.toContain('answer')
    expect(metric('사람 확인')).toBe('20개')
    expect(panelText()).toContain('환불 처리')
    expect(panelText()).toContain('멈춤')
    await user.click(screen.getByRole('radio', { name: '없음' }))
    expect(segmentsOf()).toEqual(expect.arrayContaining(['call', 'result', 'answer']))
    expect(metric('사람 확인')).toBe('0개')
    expect(metric('잘못된 환불')).toBe('1번')
    expect(panelText()).toContain('나감')
    expect(live()).toBe('확인 단계: 없음. 한 주에 사람이 본 도구 호출 0개, 상담원이 쓰는 시간 0시간, 잘못 나간 환불 1번.')
    // 모든 도구 앞에 두면 상담원이 살피지 못한 채 누르기 쉬우므로 잘못된 환불은 값이 없고(—), 표는 "멈춤(살핀다면)"이다
    await user.click(screen.getByRole('radio', { name: '모든 도구 앞' }))
    expect(segmentsOf()).not.toContain('answer')
    expect(metric('사람 확인')).toBe('220개')
    expect(metric('상담원 시간')).toBe('44시간')
    expect(metric('잘못된 환불')).toBe('—')
    expect(panelText()).toContain('다섯 모두')
    expect(panelText()).toContain('12분쯤')
    expect(panelText()).toContain('멈춤(잘 살피면)')
    expect(live()).toBe('확인 단계: 모든 도구 앞. 한 주에 사람이 본 도구 호출 220개, 상담원이 쓰는 시간 44시간, 잘못 나간 환불은 상담원이 제대로 살피는지에 달려 있어요.')
  })

  it('17강 9단계: 가리기를 끄면 칩, 띠 표시, 표가 바뀌고 조용히(polite) 알린다', async () => {
    const user = userEvent.setup()
    await open('#/what-not-to-share/9')
    expect(document.querySelector('[data-entity="window"] > .entity-motion [data-mask="window:phone"]')).not.toBeNull()
    await user.click(screen.getByRole('checkbox', { name: '가리기' }))
    expect(document.querySelector('[data-entity="window"] > .entity-motion [data-mask="window:phone"]')).toBeNull()
    expect(screen.getAllByText('010-0000-1234').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/가리기 끔\. 가린 항목 0개/).length).toBeGreaterThan(0)
  })

  it('16강 9단계: 최대 왕복을 고르면 칩, 띠, 표가 바뀌고 수를 조용히(polite) 알린다', async () => {
    const user = userEvent.setup()
    await open('#/what-is-an-agent/9')
    await user.click(screen.getByRole('radio', { name: '2번' }))
    const segments = [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    expect(segments).toEqual(expect.arrayContaining(['call-1', 'result-1', 'call-2']))
    expect(segments).not.toContain('answer')
    expect(metric('끝남')).toBe('한도')
    expect(document.querySelector('[data-live="control"]')!.textContent).toContain('최대 왕복 2번. 왕복 2번, 기다림 2.1초, 끝남 한도.')
  })

  it('15강 주소로 바로 열면 그 단계가 나오고, 진도에 마지막 자리로 적힌다. 띠에 도구 호출과 도구 결과 구간이 있고 도구 상자는 하나다', async () => {
    await open('#/tool-use/6')
    expect(screen.getByText(/10단계 중 6단계/)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).last).toEqual({ id: 'tool-use', step: 6 })
    expect(document.querySelectorAll('[data-entity="tools"]')).toHaveLength(1)
    const segments = [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    expect(segments).toEqual(expect.arrayContaining(['call-order', 'result-order', 'answer']))
  })

  it('15강 8단계: 질문을 고르면 띠·칩이 바뀌고, 세 수를 조용히(polite) 알린다', async () => {
    const user = userEvent.setup()
    await open('#/tool-use/8')
    const both = screen.getByRole('radio', { name: /도착 \+ 재고/ })
    await user.click(both)
    const segments = [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    expect(segments).toEqual(expect.arrayContaining(['call-order', 'call-stock', 'result-order', 'result-stock']))
    expect(metric('도구 호출')).toBe('2개')
    expect(document.querySelector('[data-live="control"]')!.textContent).toBe('질문 도착 + 재고. 도구 호출 2개, 왕복 2번, 기다림 3.0초.')
  })

  it('14강 주소로 바로 열면 그 단계가 나오고, 진도에 마지막 자리로 적힌다. 판은 칸 20개, 6단계는 걸린 칸 여섯에 점', async () => {
    await open('#/checking-answers/6')
    expect(screen.getByText(/10단계 중 6단계/)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).last).toEqual({ id: 'checking-answers', step: 6 })
    expect(document.querySelectorAll('[data-entity="board"] .board-flag')).toHaveLength(6)
    // 모델이 아닌 카드 물건(자료, 출처 대조)의 지붕 아이콘은 역할 색을 받는다. 예전에는 역할 색 묶음 밖에 그려 선 색이 없어 보이지 않았다
    expect(document.querySelector('[data-entity="material"] .iso-flat-icon')!.closest('.ramp-system')).not.toBeNull()
    expect(document.querySelector('[data-entity="matcher"] .iso-flat-icon')!.closest('.ramp-data')).not.toBeNull()
  })

  it('13강 주소로 바로 열면 그 단계가 나오고, 진도에 마지막 자리로 적힌다', async () => {
    await open('#/long-material/9')
    expect(screen.getByText(/10단계 중 9단계/)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).last).toEqual({ id: 'long-material', step: 9 })
    // 이름표 셋, 자료마다 머리글과 자료, 지시 둘, 질문, 인용한 문장, 답
    const segments = [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    expect(segments.filter((s) => !s?.startsWith('tag-'))).toEqual([
      'header-notes', 'notes', 'header-faq', 'faq', 'header-products', 'products', 'header-notices', 'notices', 'header-reviews', 'reviews',
      'cue-headers', 'cue-quote', 'question', 'quote', 'answer',
    ])
  })

  it('13강 7단계: 자료 양을 고르면 띠·판·칩이 함께 바뀌고, 세 수를 조용히(polite) 알린다', async () => {
    await open('#/long-material/7')
    const live = () => document.querySelector('[data-live="control"]')
    const segments = () => [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    const results = () => [...document.querySelectorAll('[data-entity="board"] [data-cell]')].map((c) => c.getAttribute('data-result'))
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    expect(screen.getByRole('radio', { name: '다 넣음' })).toBeChecked()
    expect(metric('자료')).toBe('60,000토큰')
    expect(metric('맞힌 질문')).toBe('5 / 10')
    const cases: [string, string, string, string, string, string[]][] = [
      ['안내만', '1,000토큰', '100%', '3 / 10', '자료 양 안내만. 자료 1,000토큰, 쓰이는 비율 100%, 맞힌 질문 3 / 10.', ['notes']],
      ['골라 넣음', '3,800토큰', '100%', '9 / 10', '자료 양 골라 넣음. 자료 3,800토큰, 쓰이는 비율 100%, 맞힌 질문 9 / 10.', ['notes', 'faq', 'products']],
      ['상품 전부', '33,000토큰', '12%', '8 / 10', '자료 양 상품 전부. 자료 33,000토큰, 쓰이는 비율 12%, 맞힌 질문 8 / 10.', ['notes', 'faq', 'products']],
      ['다 넣음', '60,000토큰', '7%', '5 / 10', '자료 양 다 넣음. 자료 60,000토큰, 쓰이는 비율 7%, 맞힌 질문 5 / 10.', ['notes', 'faq', 'products', 'notices', 'reviews']],
    ]
    for (const [label, material, relevant, right, said, parts] of cases) {
      fireEvent.click(screen.getByRole('radio', { name: label }))
      expect(screen.getByRole('radio', { name: label })).toBeChecked()
      expect(metric('자료')).toBe(material)
      expect(metric('쓰이는 비율')).toBe(relevant)
      expect(metric('맞힌 질문')).toBe(right)
      expect(live()!.textContent).toBe(said)
      expect(segments().filter((s) => !s?.startsWith('tag-') && !['question', 'answer'].includes(s!))).toEqual(parts)
      expect(results()).toHaveLength(10)
      expect(results().filter((r) => r === 'grounded')).toHaveLength(Number(right.split(' / ')[0]))
    }
  })

  it('13강 7단계의 알림은 영어로도 나온다', async () => {
    await open('#/long-material/7', 'en')
    fireEvent.click(screen.getByRole('radio', { name: 'Hand-picked' }))
    expect(document.querySelector('[data-live="control"]')!.textContent).toBe('How much material: Hand-picked. Material 3,800 tokens, relevant 100%, questions right 9 / 10.')
  })

  it('12강 주소로 바로 열면 그 단계가 나오고, 진도에 마지막 자리로 적힌다', async () => {
    await open('#/room-to-think/8')
    expect(screen.getByText(/10단계 중 8단계/)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).last).toEqual({ id: 'room-to-think', step: 8 })
    // 이름표 셋, 배송 규칙, 답 먼저 지시, 질문, 답, 풀이
    const segments = [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    expect(segments.filter((s) => !s?.startsWith('tag-'))).toEqual(['rules', 'cue-answerFirst', 'question', 'answer', 'reasoning'])
  })

  it('12강 7단계: "풀이 쓰기"를 끄고 켜면 띠·판·칩이 함께 바뀌고, 세 수를 조용히(polite) 알린다', async () => {
    await open('#/room-to-think/7')
    const live = () => document.querySelector('[data-live="control"]')
    const segments = () => [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    const results = () => [...document.querySelectorAll('[data-entity="board"] [data-cell]')].map((c) => c.getAttribute('data-result'))
    const box = screen.getByRole('checkbox', { name: '풀이 쓰기' }) as HTMLInputElement
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    expect(box).toBeChecked()
    expect(metric('맞힌 질문')).toBe('9 / 10')
    expect(metric('풀이')).toBe('80토큰')
    expect(metric('기다림')).toBe('2.4초')
    expect(segments()).toContain('reasoning')
    const cases: [boolean, string, string, string, string][] = [
      [false, '5 / 10', '0토큰', '0.8초', '풀이 쓰기 끔. 맞힌 질문 5 / 10, 풀이 0토큰, 기다림 0.8초.'],
      [true, '9 / 10', '80토큰', '2.4초', '풀이 쓰기 켬. 맞힌 질문 9 / 10, 풀이 80토큰, 기다림 2.4초.'],
    ]
    for (const [on, right, reasoning, wait, said] of cases) {
      fireEvent.click(box)
      expect(box.checked).toBe(on)
      expect(metric('맞힌 질문')).toBe(right)
      expect(metric('풀이')).toBe(reasoning)
      expect(metric('기다림')).toBe(wait)
      expect(live()!.textContent).toBe(said)
      expect(segments().includes('reasoning')).toBe(on)
      expect(segments().includes('cue-steps')).toBe(on)
      expect(results()).toHaveLength(10)
      expect(results().filter((r) => r === 'grounded')).toHaveLength(Number(right.split(' / ')[0]))
    }
  })

  it('12강 7단계의 알림은 영어로도 나온다', async () => {
    await open('#/room-to-think/7', 'en')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Write the steps' }))
    expect(document.querySelector('[data-live="control"]')!.textContent).toBe('Write the steps off. Questions right 5 / 10, reasoning 0 tokens, wait 0.8 s.')
  })

  it('11강 주소로 바로 열면 그 단계가 나오고, 진도에 마지막 자리로 적힌다', async () => {
    await open('#/teaching-by-example/8')
    expect(screen.getByText(/10단계 중 8단계/)).toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem(PROGRESS_KEY)!).last).toEqual({ id: 'teaching-by-example', step: 8 })
    expect(document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')).toHaveLength(5)
  })

  it('11강 7단계: 예시 수를 고르면 띠·판·칩이 함께 바뀌고, 세 수와 프롬프트 길이를 조용히(polite) 알린다', async () => {
    await open('#/teaching-by-example/7')
    const live = () => document.querySelector('[data-live="control"]')
    const segments = () => [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    const results = () => [...document.querySelectorAll('[data-entity="board"] [data-cell]')].map((c) => c.getAttribute('data-result'))
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    expect(screen.getByRole('radio', { name: '3개' })).toBeChecked()
    expect(metric('맞은 카드')).toBe('9 / 10')
    expect(metric('프롬프트')).toBe('210토큰')
    const cases: [string, string, string, string, number][] = [
      ['0개', '4 / 10', '60토큰', '예시 0개. 맞은 카드 4 / 10, 형식이 다른 카드 6, 내용이 틀린 카드 0. 프롬프트 60토큰.', 0],
      ['1개', '6 / 10', '110토큰', '예시 1개. 맞은 카드 6 / 10, 형식이 다른 카드 1, 내용이 틀린 카드 3. 프롬프트 110토큰.', 1],
      ['2개', '8 / 10', '160토큰', '예시 2개. 맞은 카드 8 / 10, 형식이 다른 카드 0, 내용이 틀린 카드 2. 프롬프트 160토큰.', 2],
      ['5개', '9 / 10', '310토큰', '예시 5개. 맞은 카드 9 / 10, 형식이 다른 카드 0, 내용이 틀린 카드 1. 프롬프트 310토큰.', 5],
      ['3개', '9 / 10', '210토큰', '예시 3개. 맞은 카드 9 / 10, 형식이 다른 카드 0, 내용이 틀린 카드 1. 프롬프트 210토큰.', 3],
    ]
    for (const [label, right, request, said, n] of cases) {
      fireEvent.click(screen.getByRole('radio', { name: label }))
      expect(metric('예시')).toBe(label)
      expect(metric('맞은 카드')).toBe(right)
      expect(metric('프롬프트')).toBe(request)
      expect(live()!.textContent).toBe(said)
      expect(segments().filter((s) => s?.startsWith('ex-'))).toHaveLength(n)
      expect(results()).toHaveLength(10)
      expect(results().filter((r) => r === 'grounded')).toHaveLength(Number(right.split(' / ')[0]))
    }
  })

  it('11강 7단계의 알림은 영어로도 나온다', async () => {
    await open('#/teaching-by-example/7', 'en')
    fireEvent.click(screen.getByRole('radio', { name: '1' }))
    expect(document.querySelector('[data-live="control"]')!.textContent).toBe('1 example. Cards right 6 / 10, wrong format 1, wrong content 3. Request 110 tokens.')
  })

  it('4강 9단계의 고르기가 띠·테스트 질문 판·칩을 함께 바꾼다', async () => {
    await open('#/why-it-makes-things-up/9')
    const board = () => document.querySelector('[data-entity="board"]')!
    // 띠의 구간은 새 모양만 센다. 옛 모양은 잠깐 겹쳐 사라지는 thing-crossfade에 따로 그려진다
    const segments = () => [...document.querySelectorAll('[data-entity="window"] > .entity-motion [data-segment]')].map((g) => g.getAttribute('data-segment'))
    const stage = () => screen.getByRole('img').textContent
    const results = () => [...board().querySelectorAll('[data-cell]')].map((c) => c.getAttribute('data-result'))
    const count = (r: string) => board().querySelector(`[data-count="${r}"]`)!.textContent
    // 기본값: 행사 안내까지
    expect(screen.getByRole('radio', { name: '+ 행사 안내' })).toBeChecked()
    expect(metric('근거 있는 답')).toBe('7/10')
    expect(metric('지어낸 답')).toBe('3/10')
    expect(results().filter((r) => r === 'made-up')).toHaveLength(3)
    expect(segments()).toEqual(['notes', 'events', 'question'])
    expect(stage()).toContain('948')
    const cases: [string, string, string, [number, number, number]][] = [
      ['안내 없이', '0/10', '10/10', [0, 0, 10]],
      ['쇼핑몰 안내', '4/10', '6/10', [4, 0, 6]],
      ['+ 규칙', '7/10', '1/10', [7, 2, 1]],
      ['+ 행사 안내', '7/10', '3/10', [7, 0, 3]],
    ]
    for (const [label, grounded, madeUp, [g, u, m]] of cases) {
      fireEvent.click(screen.getByRole('radio', { name: label }))
      expect(metric('근거 있는 답')).toBe(grounded)
      expect(metric('지어낸 답')).toBe(madeUp)
      // 칩과 판의 수가 같다
      expect(results().filter((r) => r === 'grounded')).toHaveLength(g)
      expect(results().filter((r) => r === 'unknown')).toHaveLength(u)
      expect(results().filter((r) => r === 'made-up')).toHaveLength(m)
      expect(count('grounded')).toContain(String(g))
      expect(count('unknown')).toContain(String(u))
      expect(count('made-up')).toContain(String(m))
    }
    fireEvent.click(screen.getByRole('radio', { name: '안내 없이' }))
    expect(segments()).toEqual(['question'])
    fireEvent.click(screen.getByRole('radio', { name: '쇼핑몰 안내' }))
    expect(segments()).toEqual(['notes', 'question'])
    expect(stage()).toContain('828')
    fireEvent.click(screen.getByRole('radio', { name: '+ 규칙' }))
    expect(segments()).toEqual(['notes', 'events', 'rule', 'question'])
    expect(stage()).toContain('988')
    // 결과는 판에서 보이므로 그림에는 막대·말풍선이 없다
    expect(document.querySelector('[data-entity="next"]')).toBeNull()
    expect(document.querySelector('[data-entity="answer"]')).toBeNull()
  })

  it('3강 6단계의 무작위성 막대가 1등 후보 칩과 집계표를 바꾼다', async () => {
    await open('#/why-answers-differ/6')
    expect(metric('무작위성')).toBe('1.0')
    expect(metric('1등 후보')).toBe('"받은" 46%')
    const slider = screen.getByRole('slider', { name: /무작위성/ })
    fireEvent.change(slider, { target: { value: '0' } })
    expect(metric('무작위성')).toBe('0')
    expect(metric('1등 후보')).toBe('"받은" 100%')
    expect(document.querySelector('[data-entity="tally"]')?.textContent).toContain('100번')
    fireEvent.change(slider, { target: { value: '0.5' } })
    expect(metric('1등 후보')).toBe('"받은" 74%')
    expect(document.querySelector('[data-entity="tally"]')?.textContent).toContain('74번')
  })

  it('4강 9단계: 고르기를 바꾸면 세 수를 조용히(polite) 알린다. 처음 열 때는 비어 있고, 다른 레슨의 조절에는 이 영역이 없다', async () => {
    const first = await open('#/why-it-makes-things-up/9')
    const live = () => document.querySelector('[data-live="control"]')
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    fireEvent.click(screen.getByRole('radio', { name: '안내 없이' }))
    expect(live()!.textContent).toBe('근거 있는 답 0 · 모른다고 한 답 0 · 지어낸 답 10')
    fireEvent.click(screen.getByRole('radio', { name: '+ 규칙' }))
    expect(live()!.textContent).toBe('근거 있는 답 7 · 모른다고 한 답 2 · 지어낸 답 1')
    first.unmount()
    await open('#/tokens-and-memory/9')
    expect(document.querySelector('[data-live="control"]')).toBeNull()
  })

  it('5강 9단계: 단어를 고르면 칩이 바뀌고 가까운 셋을 조용히(polite) 알린다. 처음 열 때는 비어 있다', async () => {
    await open('#/words-as-numbers/9')
    const live = () => document.querySelector('[data-live="control"]')
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    expect(screen.getByRole('radio', { name: '반품' })).toBeChecked()
    expect(metric('가까운 단어')).toContain('환불')
    fireEvent.click(screen.getByRole('radio', { name: '택배' }))
    expect(live()!.textContent).toBe('"택배"에서 가까운 단어: 배송 0.8 · 도착 1.1 · 무료 3.5')
    expect(metric('보는 단어')).toContain('택배')
    expect(metric('가까운 단어')).toContain('배송')
    expect(metric('거리')).toBe('0.8')
    fireEvent.click(screen.getByRole('radio', { name: '할인' }))
    expect(live()!.textContent).toBe('"할인"에서 가까운 단어: 쿠폰 0.8 · 유료 2.7 · 무료 3.2')
  })

  it('6강 9단계: 보는 단어를 고르면 칩이 바뀌고 연결과 강도를 조용히(polite) 알린다. 처음 열 때는 비어 있다', async () => {
    await open('#/looking-around/9')
    const live = () => document.querySelector('[data-live="control"]')
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveClass('sr-only')
    expect(live()!.textContent).toBe('')
    expect(screen.getByRole('radio', { name: '그건' })).toBeChecked()
    expect(metric('가장 센 연결')).toContain('양말을')
    fireEvent.click(screen.getByRole('radio', { name: '왔어요' }))
    expect(live()!.textContent).toBe('"왔어요"에서 가는 연결: 운동화랑 10% · 양말을 12% · 주문했는데 14% · 운동화만 52% · 왔어요 12% · 가장 센 연결: 운동화만 52%')
    expect(metric('보는 단어')).toContain('왔어요')
    expect(metric('가장 센 연결')).toBe('"운동화만" 52%')
    fireEvent.click(screen.getByRole('radio', { name: '언제 와요' }))
    expect(metric('가장 센 연결')).toBe('"그건" 38%')
  })

  it('7강 9단계: 층 수 막대가 칩·모델 카드·후보 막대를 함께 바꾸고, 바꾼 값을 조용히(polite) 알린다', async () => {
    await open('#/stacking-layers/9')
    const live = () => document.querySelector('[data-live="control"]')
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()!.textContent).toBe('')
    expect(metric('층 수')).toBe('80')
    expect(metric('맞힌 비율')).toBe('93%')
    expect(metric('쓰는 속도')).toBe('초당 50토큰')
    const slider = screen.getByRole('slider', { name: /층 수/ })
    fireEvent.change(slider, { target: { value: '1' } })
    expect(metric('층 수')).toBe('12')
    expect(metric('맞힌 비율')).toBe('24%')
    expect(metric('쓰는 속도')).toBe('초당 150토큰')
    expect(live()!.textContent).toContain('작은 모델: 층 수 12 · 맞힌 비율 24% · 쓰는 속도 초당 150토큰')
    expect(live()!.textContent).toContain('첫 후보 "아니요" 52%(틀린 답)')
    expect(document.querySelector('[data-entity="card"]')?.textContent).toContain('작은 모델목록 길이768')
    expect(document.querySelector('[data-entity="bars"]')?.textContent).toContain('아니요')
    fireEvent.change(slider, { target: { value: '2' } })
    expect(metric('층 수')).toBe('32')
    expect(metric('맞힌 비율')).toBe('71%')
    expect(live()!.textContent).toContain('중간 모델: 층 수 32')
  })

  it('6강 9단계: 고르기 위의 화살표는 다음 단어를 고르고, 단계를 넘기지 않는다', async () => {
    const user = userEvent.setup()
    await open('#/looking-around/9')
    const first = screen.getByRole('radio', { name: '그건' })
    first.focus()
    await user.keyboard('{ArrowRight}')
    expect(window.location.hash).toBe('#/looking-around/9')
    expect(screen.getByRole('radio', { name: '왔어요' })).toBeChecked()
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '왔어요' }))
    await user.keyboard('{ArrowLeft}')
    expect(window.location.hash).toBe('#/looking-around/9')
    expect(first).toBeChecked()
  })

  it('5강 9단계: 고르기 위의 화살표는 다음 단어를 고르고, 단계를 넘기지 않는다', async () => {
    const user = userEvent.setup()
    await open('#/words-as-numbers/9')
    const first = screen.getByRole('radio', { name: '반품' })
    first.focus()
    await user.keyboard('{ArrowRight}')
    expect(window.location.hash).toBe('#/words-as-numbers/9')
    expect(screen.getByRole('radio', { name: '택배' })).toBeChecked()
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '택배' }))
    await user.keyboard('{ArrowLeft}')
    expect(window.location.hash).toBe('#/words-as-numbers/9')
    expect(first).toBeChecked()
  })

  it('2강 9단계의 창 크기 막대가 밀려난 양·남은 자리를 바꾼다', async () => {
    await open('#/tokens-and-memory/9')
    expect(metric('창 크기')).toBe('8,000토큰')
    expect(metric('밀려난 양')).toBe('0토큰')
    const slider = screen.getByRole('slider', { name: /창 크기/ })
    fireEvent.change(slider, { target: { value: '1' } })
    expect(metric('창 크기')).toBe('2,000토큰')
    expect(metric('밀려난 양')).toBe('2,040토큰')
    expect(metric('남은 자리')).toBe('28토큰')
    fireEvent.change(slider, { target: { value: '2' } })
    expect(metric('밀려난 양')).toBe('64토큰')
    expect(screen.getByText('모델이 읽는 토큰')).toBeInTheDocument()
  })

  it('9단계의 답 길이 막대가 전체 시간을 바꾸고, 첫 글자까지는 그대로 둔다', async () => {
    await open('#/question-journey/9')
    expect(metric('전체')).toBe('9.0초')
    expect(metric('첫 글자까지')).toBe('0.4초')
    const slider = screen.getByRole('slider', { name: /답 길이/ })
    fireEvent.change(slider, { target: { value: '1' } })
    expect(metric('전체')).toBe('0.8초')
    expect(metric('첫 글자까지')).toBe('0.4초')
    expect(screen.getByText('한 문장 · 20토큰')).toBeInTheDocument()
    const svg = screen.getByRole('img', { name: '"환불 규정 전부 알려 주세요"라고 하면' })
    expect(svg.textContent).toContain('챗봇 · 20토큰')
  })

  it('무대는 단계 제목을 이름으로 가진 그림이다', async () => {
    await open('#/question-journey/6')
    expect(screen.getByRole('img', { name: '고른 토큰을 끝에 붙이고 되풀이해요' })).toBeInTheDocument()
  })

  it('범위 밖 단계는 끝 단계로 고친다', async () => {
    await open('#/question-journey/42')
    expect(window.location.hash).toBe('#/question-journey/10')
  })

  it('영어로 바꾸면 화면 글에 한글이 남지 않는다(언어 버튼 제외)', async () => {
    const user = userEvent.setup()
    await open('#/question-journey/5')
    await user.click(screen.getByRole('button', { name: 'English' }))
    const main = document.querySelector('.lesson-layout')!
    const text = (main.textContent ?? '').replace('한국어', '')
    expect(/[가-힣]/.test(text)).toBe(false)
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('3차: 다시 재생·칩 줄·불러오기', () => {
  it('다시 재생(R)은 멈춤을 풀고 처음부터 흐르게 한다', async () => {
    await open('#/question-journey/4')
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByRole('button', { name: '재생' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByRole('button', { name: '멈춤' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    fireEvent.click(screen.getByRole('button', { name: '다시 재생' }))
    expect(screen.getByRole('button', { name: '멈춤' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('넘치는 지표 칩 줄에 포커스가 있으면 화살표는 단계를 넘기지 않고 줄을 스크롤한다', async () => {
    await open('#/question-journey/4')
    const row = screen.getByRole('list', { name: '지표' })
    // jsdom은 넘침을 재지 못해 넘치는 줄의 표시를 직접 단다
    row.dataset.scrollX = 'true'
    row.tabIndex = 0
    row.focus()
    fireEvent.keyDown(row, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/4')
    row.dataset.scrollX = ''
    fireEvent.keyDown(row, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/question-journey/5')
  })

  it('레슨 주소로 바로 들어와도 "불러오는 중" 글자를 보이지 않는다(빈 자리였다가 레슨)', async () => {
    window.history.replaceState(null, '', '#/question-journey/2')
    render(<App />)
    expect(document.querySelector('.lesson-loading')).toBeNull()
    expect(screen.queryByText('레슨을 불러오는 중이에요…')).toBeNull()
    // 건너뛰기 링크가 갈 곳이 있어야 하므로 빈 자리도 본문(main)이다
    expect(document.querySelector('main#main')).not.toBeNull()
    expect(await screen.findByRole('img', {}, { timeout: 3000 })).toBeInTheDocument()
  })

  it('영어 지표 이름은 "Time to first token"이다', async () => {
    await open('#/question-journey/4', 'en')
    expect(screen.getByText('Time to first token')).toBeInTheDocument()
  })
})

describe('첫 화면', () => {
  it('모듈 9개, 레슨 40개가 모두 링크이고 준비 중은 없다', async () => {
    await open('#/')
    const map = screen.getByRole('heading', { name: '전체 레슨' }).closest('section')!
    expect(map.querySelectorAll('.map-module')).toHaveLength(9)
    expect(within(map).queryAllByText('준비 중')).toHaveLength(0)
    expect(within(map).getByRole('link', { name: '질문이 답이 되기까지' })).toHaveAttribute('href', '#/question-journey/1')
    expect(within(map).getByRole('link', { name: '토큰과 기억의 한계' })).toHaveAttribute('href', '#/tokens-and-memory/1')
    expect(within(map).getByRole('link', { name: '왜 매번 답이 다른가' })).toHaveAttribute('href', '#/why-answers-differ/1')
    expect(within(map).getByRole('link', { name: '왜 지어내는가' })).toHaveAttribute('href', '#/why-it-makes-things-up/1')
    expect(within(map).getByRole('link', { name: '단어가 숫자가 되는 법' })).toHaveAttribute('href', '#/words-as-numbers/1')
    expect(within(map).getByRole('link', { name: '문맥을 읽는 법' })).toHaveAttribute('href', '#/looking-around/1')
    expect(within(map).getByRole('link', { name: '층을 쌓으면' })).toHaveAttribute('href', '#/stacking-layers/1')
    expect(within(map).getByRole('link', { name: '어디서 배웠나' })).toHaveAttribute('href', '#/where-it-learned/1')
    expect(within(map).getByRole('link', { name: '모델이 받는 글의 구조' })).toHaveAttribute('href', '#/what-the-model-receives/1')
    expect(within(map).getByRole('link', { name: '구체적으로 말하기' })).toHaveAttribute('href', '#/being-specific/1')
    expect(within(map).getByRole('link', { name: '예시로 가르치기' })).toHaveAttribute('href', '#/teaching-by-example/1')
    expect(within(map).getByRole('link', { name: '생각할 시간 주기' })).toHaveAttribute('href', '#/room-to-think/1')
    expect(within(map).getByRole('link', { name: '긴 자료 다루기' })).toHaveAttribute('href', '#/long-material/1')
    expect(within(map).getByRole('link', { name: 'RAG 전체 흐름' })).toHaveAttribute('href', '#/rag-end-to-end/1')
    expect(within(map).getByRole('link', { name: '답 확인하기' })).toHaveAttribute('href', '#/checking-answers/1')
    expect(within(map).getByRole('link', { name: '문서 쪼개기' })).toHaveAttribute('href', '#/chunking/1')
    expect(within(map).getByRole('link', { name: '벡터 검색' })).toHaveAttribute('href', '#/vector-search/1')
    expect(within(map).getByRole('link', { name: '하이브리드 검색과 재순위화' })).toHaveAttribute('href', '#/hybrid-rerank/1')
    expect(within(map).getByRole('link', { name: '도구 쓰기' })).toHaveAttribute('href', '#/tool-use/1')
    expect(within(map).getByRole('link', { name: '어디까지 맡길까' })).toHaveAttribute('href', '#/how-much-to-trust/1')
    expect(within(map).getByRole('link', { name: 'MCP' })).toHaveAttribute('href', '#/mcp/1')
    expect(within(map).getByRole('link', { name: '기억과 압축' })).toHaveAttribute('href', '#/memory-compaction/1')
    expect(within(map).getByRole('link', { name: '위임과 일시 중지' })).toHaveAttribute('href', '#/delegation-and-pausing/1')
    expect(within(map).getByRole('link', { name: '평가 세트 만들기' })).toHaveAttribute('href', '#/building-evals/1')
    expect(within(map).getByRole('link', { name: '채점 방법' })).toHaveAttribute('href', '#/grading/1')
    expect(within(map).getByRole('link', { name: '회귀와 실패 분석' })).toHaveAttribute('href', '#/regressions/1')
    expect(within(map).getByRole('link', { name: '어림 계산' })).toHaveAttribute('href', '#/napkin-math/1')
    expect(within(map).getByRole('link', { name: '스트리밍' })).toHaveAttribute('href', '#/streaming/1')
    expect(within(map).getByRole('link', { name: '프롬프트 캐시' })).toHaveAttribute('href', '#/prompt-cache/1')
    expect(within(map).getByRole('link', { name: '모델 고르기' })).toHaveAttribute('href', '#/choosing-models/1')
    expect(within(map).getByRole('link', { name: '한도·재시도·모니터링' })).toHaveAttribute('href', '#/limits-retries-observability/1')
    expect(within(map).getByRole('link', { name: '프롬프트 인젝션' })).toHaveAttribute('href', '#/prompt-injection/1')
    expect(within(map).getByRole('link', { name: '가드레일과 권한' })).toHaveAttribute('href', '#/guardrails-permissions/1')
    expect(within(map).getByRole('link', { name: '요구 사항에서 설계로' })).toHaveAttribute('href', '#/requirements-to-design/1')
    expect(within(map).getByRole('link', { name: '고객 응대 챗봇 설계' })).toHaveAttribute('href', '#/support-bot/1')
    expect(within(map).getByRole('link', { name: '문서 질의응답 설계' })).toHaveAttribute('href', '#/document-qa/1')
    expect(within(map).getByRole('link', { name: '코딩 에이전트 설계' })).toHaveAttribute('href', '#/coding-agent/1')
  })

  it('과정을 고르면 저장되고, 선택한 과정 밖의 레슨이 옅어진다', async () => {
    const user = userEvent.setup()
    await open('#/')
    await user.click(screen.getByRole('radio', { name: /누구나/ }))
    expect(JSON.parse(window.localStorage.getItem(SETTINGS_KEY)!).track).toBe('everyone')
    expect(document.querySelectorAll('.map .lesson-row.is-faded')).toHaveLength(22)
  })

  it('깨진 주소도 빈 화면이 아니라 첫 화면을 보인다', async () => {
    await open('#/%E0%A4%A')
    expect(window.location.hash).toBe('#/')
    expect(screen.getByRole('heading', { name: '전체 레슨' })).toBeInTheDocument()
  })

  it('모르는 레슨 주소는 첫 화면으로 보내고 알린다', async () => {
    await open('#/nope/2')
    expect(window.location.hash).toBe('#/')
    expect(screen.getByRole('status')).toHaveTextContent('그 레슨은 열 수 없어요')
  })

  it('이어 보기는 마지막으로 본 자리로 간다', async () => {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify({ completed: [], last: { id: 'question-journey', step: 4 }, reached: { 'question-journey': 4 } }))
    await open('#/')
    await act(async () => {})
    expect(screen.getByRole('link', { name: /이어 보기/ })).toHaveAttribute('href', '#/question-journey/4')
  })
})

describe('레슨 전환', () => {
  it('목록에서 다른 레슨을 누르면(불러 둔 레슨) 그 자리에서 바뀌고, 불러오는 중 자리가 없다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    const sidebar = document.querySelector<HTMLElement>('.sidebar')!
    await user.click(within(sidebar).getByRole('link', { name: '토큰과 기억의 한계' }))
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    expect(document.querySelector('.lesson-loading')).toBeNull()
    expect(document.querySelector('main#main.lesson-main')).not.toBeNull()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('토큰과 기억의 한계')
    expect(stepTitle()).toHaveTextContent(/./)
    expect(document.title).toContain('토큰과 기억의 한계')
  })

  it('목록 링크로 옮기면 포커스가 새 목록의 지금 레슨에 남고, 새 레슨 이름을 조용히 알린다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    const live = document.querySelector('[data-live="lesson"]')!
    expect(live).toHaveAttribute('aria-live', 'polite')
    // 처음 연 화면은 알리지 않는다
    expect(live).toHaveTextContent('')
    const sidebar = document.querySelector<HTMLElement>('.sidebar')!
    const link = within(sidebar).getByRole('link', { name: '토큰과 기억의 한계' })
    link.focus()
    await user.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    const current = document.querySelector('.sidebar a[aria-current="page"]')!
    expect(current).toHaveTextContent('토큰과 기억의 한계')
    expect(document.activeElement).toBe(current)
    expect(document.querySelector('[data-live="lesson"]')).toHaveTextContent('토큰과 기억의 한계')
  })

  it('마지막 단계의 "다음 레슨"으로 옮기면 포커스가 새 레슨의 같은 버튼에 남는다(Enter로 이어서 넘긴다)', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/10')
    const next = document.querySelector<HTMLAnchorElement>('[data-nav="panel-next"]')!
    next.focus()
    await user.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    expect(document.activeElement).toBe(document.querySelector('[data-nav="panel-next"]'))
    await user.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/tokens-and-memory/2')
  })

  it('뒤로 가기로 앞 레슨에 돌아간다(기록에 쌓인 레슨 옮기기)', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    await user.click(within(document.querySelector<HTMLElement>('.sidebar')!).getByRole('link', { name: '토큰과 기억의 한계' }))
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    await act(async () => {
      window.history.back()
      await new Promise((r) => window.addEventListener('hashchange', r, { once: true }))
    })
    expect(window.location.hash).toBe('#/question-journey/4')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('질문이 답이 되기까지')
    expect(screen.getByText(/10단계 중 4단계/)).toHaveAttribute('aria-live', 'polite')
    // 처음 연 레슨으로 돌아와도 알린다
    expect(document.querySelector('[data-live="lesson"]')).toHaveTextContent('질문이 답이 되기까지')
  })

  it('전환 움직임은 새 화면이 들어오는 동안만 붙고, 단계 넘기기에는 다시 붙지 않는다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    const app = document.querySelector('.app')!
    await waitFor(() => expect(app).not.toHaveAttribute('data-entering'), { timeout: 2000 })
    await user.click(within(document.querySelector<HTMLElement>('.sidebar')!).getByRole('link', { name: '토큰과 기억의 한계' }))
    expect(app).toHaveAttribute('data-entering')
    await waitFor(() => expect(app).not.toHaveAttribute('data-entering'), { timeout: 2000 })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/tokens-and-memory/2')
    expect(app).not.toHaveAttribute('data-entering')
  })

  it('레슨이 들어오는 중에 단계를 넘기면 새 단계의 설명 글이 들어오는 움직임을 다시 하지 않도록 전환 움직임을 바로 뗀다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    const app = document.querySelector('.app')!
    await user.click(within(document.querySelector<HTMLElement>('.sidebar')!).getByRole('link', { name: '토큰과 기억의 한계' }))
    expect(app).toHaveAttribute('data-entering')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(window.location.hash).toBe('#/tokens-and-memory/2')
    expect(app).not.toHaveAttribute('data-entering')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(app).not.toHaveAttribute('data-entering')
  })

  it('포인터로 누르면 키보드 포커스 기억을 지워서, 한참 뒤에 뒤로 가도 다음 버튼으로 포커스를 옮기지 않는다', async () => {
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/4')
    document.querySelector<HTMLElement>('[data-nav="panel-next"]')!.focus()
    fireEvent.pointerDown(document.querySelector('.stage-box') ?? document.body)
    ;(document.activeElement as HTMLElement).blur()
    await act(async () => {
      window.location.hash = '#/tokens-and-memory/1'
      await new Promise((r) => window.addEventListener('hashchange', r, { once: true }))
    })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('토큰과 기억의 한계')
    expect(document.activeElement).toBe(document.body)
  })

  it('돌려준 포커스가 그 자리에 있는 동안은 기억이 이어져서, 이어서 뒤로 가기를 해도 같은 버튼으로 돌려준다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/10')
    document.querySelector<HTMLElement>('[data-nav="panel-next"]')!.focus()
    await user.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    await act(async () => {
      window.history.back()
      await new Promise((r) => window.addEventListener('hashchange', r, { once: true }))
    })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('질문이 답이 되기까지')
    expect(document.activeElement).toBe(document.querySelector('[data-nav="panel-next"]'))
  })

  it('돌려준 뒤 포커스가 어디에도 남지 않으면 기억을 지워서, 다음 전환은 그 기억으로 포커스를 옮기지 않는다', async () => {
    const user = userEvent.setup()
    await loadLesson('tokens-and-memory')
    await open('#/question-journey/10')
    document.querySelector<HTMLElement>('[data-nav="panel-next"]')!.focus()
    await user.keyboard('{Enter}')
    expect(window.location.hash).toBe('#/tokens-and-memory/1')
    expect(document.activeElement).toBe(document.querySelector('[data-nav="panel-next"]'))
    ;(document.activeElement as HTMLElement).blur()
    await act(async () => {
      window.history.back()
      await new Promise((r) => window.addEventListener('hashchange', r, { once: true }))
    })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('질문이 답이 되기까지')
    expect(document.activeElement).toBe(document.body)
  })

  it('StrictMode(개발)에서도 배포판과 같이, 레슨을 열거나 옮길 때는 좁은 화면이 무대로 스크롤하지 않고 단계를 넘길 때만 스크롤한다', async () => {
    const realMatch = window.matchMedia
    const realScroll = window.scrollTo
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia
    const scrollTo = vi.fn()
    window.scrollTo = scrollTo as typeof window.scrollTo
    try {
      const user = userEvent.setup()
      await loadLesson('tokens-and-memory')
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ lang: 'ko', theme: 'light', track: null }))
      window.history.replaceState(null, '', '#/question-journey/4')
      render(
        <StrictMode>
          <App />
        </StrictMode>,
      )
      await screen.findByRole('img', {}, { timeout: 3000 })
      const toStage = () => scrollTo.mock.calls.filter(([arg]) => typeof arg === 'object' && arg !== null && 'behavior' in arg)
      expect(toStage()).toHaveLength(0)
      await user.click(within(document.querySelector<HTMLElement>('.sidebar')!).getByRole('link', { name: '토큰과 기억의 한계' }))
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('토큰과 기억의 한계')
      expect(toStage()).toHaveLength(0)
      // 단계를 넘기면 스크롤한다(jsdom의 상자는 크기가 0이라 늘 화면 밖으로 읽힌다)
      fireEvent.keyDown(window, { key: 'ArrowRight' })
      expect(toStage()).toHaveLength(1)
    } finally {
      window.matchMedia = realMatch
      window.scrollTo = realScroll
    }
  })
})
