import { act, render, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Lesson } from '../course/types'
import type { Route } from '../state/route'
import { SLOW_MS } from './lessonSwitch'
import { useEnterFlag, useRestoreAfterSwitch, useShownView } from './useShownView'

const lesson = (id: string) => ({ id }) as unknown as Lesson

const deferred = <T,>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** 손으로 끝내는 가짜 불러오기. 끝난 것은 기억된다(진짜 cachedLesson처럼) */
const fakeLoader = (initial: Record<string, Lesson>) => {
  const cache = new Map(Object.entries(initial))
  const waits = new Map<string, ReturnType<typeof deferred<Lesson | null>>>()
  const load = vi.fn((id: string) => {
    const d = deferred<Lesson | null>()
    waits.set(id, d)
    return d.promise.then((l) => {
      if (l) cache.set(id, l)
      return l
    })
  })
  const finish = async (id: string, value: Lesson | null | Error = lesson(id)) => {
    await act(async () => {
      const d = waits.get(id)!
      if (value instanceof Error) d.reject(value)
      else d.resolve(value)
      await Promise.resolve()
    })
  }
  return { cached: (id: string) => cache.get(id) ?? null, load, finish }
}

const L = (id: string, step = 1): Route => ({ view: 'lesson', id, step })
// 불러오지 못했을 때 부르는 쪽(App)이 할 일. 여기서는 불렸는지만 본다
let onFail = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  onFail = vi.fn()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useShownView: 새 레슨이 올 때까지 앞 화면을 둔다', () => {
  it('불러 둔 레슨으로는 같은 렌더에서 바로 바뀐다', () => {
    const a = lesson('a')
    const b = lesson('b')
    const f = fakeLoader({ a, b })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a', 4) },
    })
    expect(result.current.shown).toEqual({ view: 'lesson', lesson: a, step: 4 })
    rerender({ route: L('b') })
    expect(result.current.shown).toEqual({ view: 'lesson', lesson: b, step: 1 })
    expect(result.current.pending).toBe(false)
    expect(f.load).not.toHaveBeenCalled()
  })

  it('아직 없는 레슨: 앞 레슨을 그대로 보이고, 400ms 뒤에만 느림 표시, 오면 바꾼다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a', 4) },
    })
    rerender({ route: L('b') })
    expect(result.current.shown).toEqual({ view: 'lesson', lesson: a, step: 4 })
    expect(result.current.pending).toBe(true)
    expect(result.current.slow).toBe(false)
    act(() => vi.advanceTimersByTime(SLOW_MS - 1))
    expect(result.current.slow).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.slow).toBe(true)
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ view: 'lesson', lesson: { id: 'b' }, step: 1 })
    expect(result.current.pending).toBe(false)
    expect(result.current.slow).toBe(false)
  })

  it('빠르게 두 레슨을 누르면 마지막 것만 오른다(먼저 누른 것이 늦게 와도)', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    rerender({ route: L('c') })
    await f.finish('c')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'c' } })
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'c' } })
  })

  it('먼저 누른 것이 먼저 와도 마지막 것을 기다린다(앞 화면 그대로)', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    rerender({ route: L('c') })
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'a' } })
    expect(result.current.pending).toBe(true)
    await f.finish('c')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'c' } })
  })

  it('기다리는 동안 첫 화면으로 가면 바로 첫 화면이고, 늦게 온 레슨은 화면을 바꾸지 않는다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') as Route },
    })
    rerender({ route: L('b') })
    rerender({ route: { view: 'home' } })
    expect(result.current.shown).toEqual({ view: 'home' })
    await f.finish('b')
    expect(result.current.shown).toEqual({ view: 'home' })
  })

  it('불러오지 못하면 그 레슨 id로 onFail을 부른다(부르는 쪽이 첫 화면으로 보낸다). 같은 레슨을 다시 가면 다시 불러 본다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') as Route },
    })
    rerender({ route: L('b') })
    await f.finish('b', new Error('offline'))
    expect(onFail).toHaveBeenCalledTimes(1)
    expect(onFail).toHaveBeenCalledWith('b')
    // App은 알림과 함께 첫 화면으로 보낸다(주소도 #/로)
    rerender({ route: { view: 'home', missing: 'b' } })
    expect(result.current.shown).toEqual({ view: 'home', missing: 'b' })
    expect(result.current.pending).toBe(false)
    rerender({ route: L('b') })
    expect(f.load).toHaveBeenCalledTimes(2)
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'b' } })
  })

  it('레슨이 없다고 하면(null) 실패와 같다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    await f.finish('b', null)
    expect(onFail).toHaveBeenCalledWith('b')
  })

  it('먼저 누른 것의 실패는 알리지 않는다(마지막 것을 기다린다)', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    rerender({ route: L('c') })
    await f.finish('b', new Error('offline'))
    expect(onFail).not.toHaveBeenCalled()
    await f.finish('c')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'c' } })
  })

  it('기다리는 동안 뒤로 가면(앞 레슨으로) 앞 레슨에 그대로 있고, 늦게 온 레슨은 화면을 바꾸지 않는다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a', 4) },
    })
    rerender({ route: L('b') })
    act(() => vi.advanceTimersByTime(SLOW_MS + 10))
    expect(result.current.slow).toBe(true)
    rerender({ route: L('a', 4) })
    expect(result.current.shown).toEqual({ view: 'lesson', lesson: a, step: 4 })
    expect(result.current.pending).toBe(false)
    expect(result.current.slow).toBe(false)
    await f.finish('b')
    expect(result.current.shown).toEqual({ view: 'lesson', lesson: a, step: 4 })
  })

  it('사라진 뒤에 온 결과는 버린다', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender, unmount } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    const before = result.current
    unmount()
    await f.finish('b', new Error('offline'))
    expect(onFail).not.toHaveBeenCalled()
    expect(result.current).toBe(before)
  })

  it('주소로 바로 들어와 앞 화면이 없으면 빈 자리(null)로 기다린다', async () => {
    const f = fakeLoader({})
    const { result } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('b', 3) },
    })
    expect(result.current.shown).toBeNull()
    expect(result.current.pending).toBe(true)
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'b' }, step: 3 })
  })

  it('주소로 바로 들어오면 느림 표시를 페이지를 연 때부터 센다(첫 그림 전에 기다린 시간을 다시 세지 않는다)', () => {
    const f = fakeLoader({})
    // 첫 그림을 SLOW_MS 가까이 기다렸다가 그렸다
    const now = vi.spyOn(performance, 'now').mockReturnValue(SLOW_MS - 50)
    const { result } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('b', 3) },
    })
    expect(result.current.slow).toBe(false)
    act(() => vi.advanceTimersByTime(49))
    expect(result.current.slow).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current.slow).toBe(true)
    now.mockRestore()
  })

  it('주소로 바로 들어왔는데 이미 SLOW_MS가 지났으면 바로 느림 표시', () => {
    const f = fakeLoader({})
    const now = vi.spyOn(performance, 'now').mockReturnValue(SLOW_MS + 300)
    const { result } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load, onFail }), {
      initialProps: { route: L('b', 3) },
    })
    act(() => vi.advanceTimersByTime(0))
    expect(result.current.slow).toBe(true)
    now.mockRestore()
  })
})

describe('useEnterFlag: 화면이 바뀐 첫 렌더부터 정해진 시간 동안만 참', () => {
  it('처음 그릴 때와 키가 바뀐 렌더에서 바로 참이고, ms 뒤 거짓이 된다', () => {
    const { result, rerender } = renderHook(({ k }) => useEnterFlag({ key: k, step: 1, ms: 700 }), { initialProps: { k: 'a' } })
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(700))
    expect(result.current).toBe(false)
    rerender({ k: 'b' })
    // 새 화면의 첫 렌더부터 움직임이 붙어야 한 프레임도 번쩍이지 않으므로 효과(effect)를 기다리지 않는다
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(699))
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(false)
  })

  it('들어온 단계에서만 참이다. 들어오는 중에 단계를 넘기면 바로 거짓이고, 되돌아와도 다시 켜지지 않는다', () => {
    const { result, rerender } = renderHook(({ k, step }) => useEnterFlag({ key: k, step, ms: 700 }), { initialProps: { k: 'a', step: 3 } })
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(100))
    rerender({ k: 'a', step: 4 })
    expect(result.current).toBe(false)
    rerender({ k: 'a', step: 3 })
    expect(result.current).toBe(false)
    // 다른 화면으로 가면 그 화면의 들어온 단계에서 다시 참
    rerender({ k: 'b', step: 1 })
    expect(result.current).toBe(true)
  })

  it('같은 키로 다시 그려도 다시 켜지지 않는다(단계 넘기기)', () => {
    const { result, rerender } = renderHook(({ k }) => useEnterFlag({ key: k, step: 1, ms: 700 }), { initialProps: { k: 'a' } })
    act(() => vi.advanceTimersByTime(700))
    rerender({ k: 'a' })
    expect(result.current).toBe(false)
  })
})

describe('useRestoreAfterSwitch: 화면이 바뀔 때만 되돌리고, 두 번 불려도 한 번처럼 동작한다', () => {
  const Probe = ({ pageKey }: { pageKey: string }) => {
    useRestoreAfterSwitch({ pageKey, reducedMotion: false })
    return null
  }
  const at = (pageKey: string) => (
    <StrictMode>
      <Probe pageKey={pageKey} />
    </StrictMode>
  )

  /** 지금 레슨을 목록 칸 밖에 둔다. 되돌리기가 돌면 scrollIntoView가 불린다 */
  const sidebarWithCurrentOutside = () => {
    const sidebar = document.createElement('div')
    sidebar.className = 'sidebar'
    const cur = document.createElement('a')
    cur.setAttribute('aria-current', 'page')
    cur.href = '#/a/1'
    sidebar.append(cur)
    document.body.append(sidebar)
    sidebar.getBoundingClientRect = () => ({ top: 0, bottom: 100 }) as DOMRect
    cur.getBoundingClientRect = () => ({ top: 300, bottom: 320 }) as DOMRect
    const into = vi.fn()
    cur.scrollIntoView = into
    return { sidebar, into }
  }

  it('StrictMode(개발)에서도 배포판과 같이 처음 열 때는 아무것도 하지 않는다', () => {
    const { sidebar, into } = sidebarWithCurrentOutside()
    const { rerender } = render(at('lesson:a'))
    expect(into).not.toHaveBeenCalled()
    rerender(at('lesson:a'))
    expect(into).not.toHaveBeenCalled()
    rerender(at('lesson:b'))
    expect(into).toHaveBeenCalledTimes(1)
    sidebar.remove()
  })
})
