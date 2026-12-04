import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Lesson } from '../course/types'
import type { Route } from '../state/route'
import { SLOW_MS } from './lessonSwitch'
import { useEnterFlag, useShownView } from './useShownView'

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

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useShownView — 새 레슨이 올 때까지 앞 화면을 둔다', () => {
  it('불러 둔 레슨으로는 같은 그림(render)에서 바로 바뀐다', () => {
    const a = lesson('a')
    const b = lesson('b')
    const f = fakeLoader({ a, b })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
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
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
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
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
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
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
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
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
      initialProps: { route: L('a') as Route },
    })
    rerender({ route: L('b') })
    rerender({ route: { view: 'home' } })
    expect(result.current.shown).toEqual({ view: 'home' })
    await f.finish('b')
    expect(result.current.shown).toEqual({ view: 'home' })
  })

  it('불러오지 못하면 첫 화면', async () => {
    const a = lesson('a')
    const f = fakeLoader({ a })
    const { result, rerender } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
      initialProps: { route: L('a') },
    })
    rerender({ route: L('b') })
    await f.finish('b', new Error('offline'))
    expect(result.current.shown).toEqual({ view: 'home' })
    expect(result.current.pending).toBe(false)
  })

  it('주소로 바로 들어와 앞 화면이 없으면 빈 자리(null)로 기다린다', async () => {
    const f = fakeLoader({})
    const { result } = renderHook(({ route }) => useShownView({ route, cached: f.cached, load: f.load }), {
      initialProps: { route: L('b', 3) },
    })
    expect(result.current.shown).toBeNull()
    expect(result.current.pending).toBe(true)
    await f.finish('b')
    expect(result.current.shown).toMatchObject({ lesson: { id: 'b' }, step: 3 })
  })
})

describe('useEnterFlag — 화면이 바뀐 그 그림부터 정해진 시간 동안만 참', () => {
  it('처음과 열쇠가 바뀐 그림에서 바로 참, ms 뒤 거짓', () => {
    const { result, rerender } = renderHook(({ k }) => useEnterFlag({ key: k, ms: 700 }), { initialProps: { k: 'a' } })
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(700))
    expect(result.current).toBe(false)
    rerender({ k: 'b' })
    // 효과(effect)를 기다리지 않는다 — 새 화면의 첫 그림부터 움직임이 붙어야 한 프레임도 번쩍이지 않는다
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(699))
    expect(result.current).toBe(true)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(false)
  })

  it('같은 열쇠로 다시 그려도 다시 켜지지 않는다(단계 넘기기)', () => {
    const { result, rerender } = renderHook(({ k }) => useEnterFlag({ key: k, ms: 700 }), { initialProps: { k: 'a' } })
    act(() => vi.advanceTimersByTime(700))
    rerender({ k: 'a' })
    expect(result.current).toBe(false)
  })
})
