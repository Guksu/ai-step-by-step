import { describe, expect, it, vi } from 'vitest'
import type { Lesson } from '../course/types'
import {
  createSwitcher,
  focusRestoreSelector,
  lessonIdFromHref,
  pickShown,
  prefetchOrder,
  sameShown,
  schedulePrefetch,
  shownKey,
} from './lessonSwitch'

const lesson = (id: string) => ({ id }) as unknown as Lesson
const A = lesson('a')
const B = lesson('b')

/** 손으로 풀어 주는 약속 — 불러오기가 끝나는 순서를 테스트가 정한다 */
const deferred = <T,>() => {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('보일 화면 고르기(pickShown)', () => {
  const cachedOf = (map: Record<string, Lesson>) => (id: string) => map[id] ?? null

  it('첫 화면 주소는 바로 첫 화면이다', () => {
    const r = pickShown({ route: { view: 'home' }, cached: cachedOf({}), failedId: null, prev: null })
    expect(r).toEqual({ shown: { view: 'home' }, pending: false })
  })

  it('불러 둔 레슨이면 바로 그 레슨·그 단계다', () => {
    const r = pickShown({ route: { view: 'lesson', id: 'a', step: 3 }, cached: cachedOf({ a: A }), failedId: null, prev: null })
    expect(r).toEqual({ shown: { view: 'lesson', lesson: A, step: 3 }, pending: false })
  })

  it('아직 없는 레슨이면 앞 화면을 그대로 두고 기다린다', () => {
    const prev = { view: 'lesson' as const, lesson: A, step: 4 }
    const r = pickShown({ route: { view: 'lesson', id: 'b', step: 1 }, cached: cachedOf({ a: A }), failedId: null, prev })
    expect(r.shown).toBe(prev)
    expect(r.pending).toBe(true)
  })

  it('앞 화면이 없으면(주소로 바로 들어옴) 빈 자리로 기다린다', () => {
    const r = pickShown({ route: { view: 'lesson', id: 'b', step: 1 }, cached: cachedOf({}), failedId: null, prev: null })
    expect(r).toEqual({ shown: null, pending: true })
  })

  it('불러오지 못한 레슨은 첫 화면으로 간다', () => {
    const prev = { view: 'lesson' as const, lesson: A, step: 4 }
    const r = pickShown({ route: { view: 'lesson', id: 'b', step: 1 }, cached: cachedOf({ a: A }), failedId: 'b', prev })
    expect(r).toEqual({ shown: { view: 'home' }, pending: false })
  })

  it('같은 레슨의 단계만 바뀌면 같은 화면 열쇠다(전환이 아니다)', () => {
    expect(shownKey({ view: 'lesson', lesson: A, step: 1 })).toBe(shownKey({ view: 'lesson', lesson: A, step: 7 }))
    expect(shownKey({ view: 'lesson', lesson: A, step: 1 })).not.toBe(shownKey({ view: 'lesson', lesson: B, step: 1 }))
    expect(shownKey({ view: 'home' })).not.toBe(shownKey(null))
  })

  it('sameShown은 내용으로 비교한다', () => {
    expect(sameShown({ view: 'lesson', lesson: A, step: 2 }, { view: 'lesson', lesson: A, step: 2 })).toBe(true)
    expect(sameShown({ view: 'lesson', lesson: A, step: 2 }, { view: 'lesson', lesson: A, step: 3 })).toBe(false)
    expect(sameShown({ view: 'home' }, { view: 'home', missing: 'x' })).toBe(false)
    expect(sameShown(null, null)).toBe(true)
  })
})

describe('마지막 요청만 이긴다(createSwitcher)', () => {
  it('두 레슨을 빠르게 누르면, 먼저 누른 것이 나중에 와도 화면을 바꾸지 않는다', async () => {
    const loads: Record<string, ReturnType<typeof deferred<Lesson | null>>> = { a: deferred(), b: deferred() }
    const switcher = createSwitcher({ load: (id) => loads[id].promise })
    const ready = vi.fn()
    const fail = vi.fn()
    switcher.request({ id: 'a', onReady: ready, onFail: fail })
    switcher.request({ id: 'b', onReady: ready, onFail: fail })
    loads.b.resolve(B)
    await flush()
    loads.a.resolve(A)
    await flush()
    expect(ready).toHaveBeenCalledTimes(1)
    expect(ready).toHaveBeenCalledWith(B)
    expect(fail).not.toHaveBeenCalled()
  })

  it('먼저 누른 것의 실패도 무시한다', async () => {
    const loads: Record<string, ReturnType<typeof deferred<Lesson | null>>> = { a: deferred(), b: deferred() }
    const switcher = createSwitcher({ load: (id) => loads[id].promise })
    const ready = vi.fn()
    const fail = vi.fn()
    switcher.request({ id: 'a', onReady: ready, onFail: fail })
    switcher.request({ id: 'b', onReady: ready, onFail: fail })
    loads.a.reject(new Error('net'))
    loads.b.resolve(B)
    await flush()
    expect(fail).not.toHaveBeenCalled()
    expect(ready).toHaveBeenCalledWith(B)
  })

  it('지금 요청이 실패하거나 레슨이 없으면 onFail', async () => {
    const switcher = createSwitcher({ load: (id) => (id === 'x' ? Promise.resolve(null) : Promise.reject(new Error('net'))) })
    const fail = vi.fn()
    switcher.request({ id: 'x', onReady: vi.fn(), onFail: fail })
    await flush()
    switcher.request({ id: 'y', onReady: vi.fn(), onFail: fail })
    await flush()
    expect(fail).toHaveBeenCalledTimes(2)
  })

  it('cancel 뒤에 온 결과는 버린다(첫 화면으로 돌아갔을 때)', async () => {
    const d = deferred<Lesson | null>()
    const switcher = createSwitcher({ load: () => d.promise })
    const ready = vi.fn()
    switcher.request({ id: 'a', onReady: ready, onFail: vi.fn() })
    switcher.cancel()
    d.resolve(A)
    await flush()
    expect(ready).not.toHaveBeenCalled()
  })
})

describe('미리 불러오기 순서(prefetchOrder)', () => {
  const ids = ['l1', 'l2', 'l3', 'l4', 'l5']
  it('지금 레슨 다음 것부터, 끝까지 간 뒤 앞의 것', () => {
    expect(prefetchOrder({ current: 'l3', ids })).toEqual(['l4', 'l5', 'l1', 'l2'])
  })
  it('첫 화면이면 처음부터', () => {
    expect(prefetchOrder({ current: null, ids })).toEqual(ids)
  })
  it('모르는 레슨이면 처음부터, 지금 것은 빼고', () => {
    expect(prefetchOrder({ current: 'zz', ids })).toEqual(ids)
  })
})

describe('한가할 때 하나씩 미리 불러오기(schedulePrefetch)', () => {
  /** 한가한 때를 손으로 연다 */
  const manualIdle = () => {
    const queue: (() => void)[] = []
    return {
      idle: (cb: () => void) => {
        queue.push(cb)
        return () => {
          const i = queue.indexOf(cb)
          if (i >= 0) queue.splice(i, 1)
        }
      },
      runOne: async () => {
        queue.shift()?.()
        await flush()
      },
      size: () => queue.length,
    }
  }

  it('한가할 때마다 하나씩, 앞의 것이 끝난 뒤 다음 것', async () => {
    const m = manualIdle()
    const started: string[] = []
    const loaded = new Set<string>()
    const pending: Record<string, ReturnType<typeof deferred<unknown>>> = {}
    schedulePrefetch({
      ids: ['a', 'b', 'c'],
      idle: m.idle,
      isLoaded: (id) => loaded.has(id),
      load: (id) => {
        started.push(id)
        pending[id] = deferred()
        return pending[id].promise
      },
    })
    expect(started).toEqual([])
    await m.runOne()
    expect(started).toEqual(['a'])
    // a가 끝나기 전에는 다음 한가한 때를 잡지 않는다
    expect(m.size()).toBe(0)
    loaded.add('a')
    pending.a.resolve(null)
    await flush()
    await m.runOne()
    expect(started).toEqual(['a', 'b'])
  })

  it('이미 불러 둔 것은 건너뛰고, 실패해도 다음으로 간다', async () => {
    const m = manualIdle()
    const started: string[] = []
    schedulePrefetch({
      ids: ['a', 'b', 'c'],
      idle: m.idle,
      isLoaded: (id) => id === 'b',
      load: (id) => {
        started.push(id)
        return Promise.reject(new Error('net'))
      },
    })
    await m.runOne()
    await m.runOne()
    expect(started).toEqual(['a', 'c'])
    expect(m.size()).toBe(0)
  })

  it('멈추면 더 부르지 않는다', async () => {
    const m = manualIdle()
    const load = vi.fn(() => Promise.resolve(null))
    const stop = schedulePrefetch({ ids: ['a', 'b'], idle: m.idle, isLoaded: () => false, load })
    stop()
    await m.runOne()
    expect(load).not.toHaveBeenCalled()
    expect(m.size()).toBe(0)
  })
})

describe('링크에서 레슨 id 읽기(lessonIdFromHref)', () => {
  const ready = ['question-journey', 'tokens-and-memory']
  it('준비된 레슨의 해시 링크', () => {
    expect(lessonIdFromHref({ href: '#/tokens-and-memory/1', ready })).toBe('tokens-and-memory')
    expect(lessonIdFromHref({ href: 'http://x/ai-step-by-step/#/question-journey/4', ready })).toBe('question-journey')
  })
  it('첫 화면·준비 안 된 레슨·바깥 링크는 null', () => {
    expect(lessonIdFromHref({ href: '#/', ready })).toBeNull()
    expect(lessonIdFromHref({ href: '#/agents/1', ready })).toBeNull()
    expect(lessonIdFromHref({ href: 'https://example.com/', ready })).toBeNull()
    expect(lessonIdFromHref({ href: null, ready })).toBeNull()
  })
})

describe('전환 뒤 포커스를 돌려줄 곳(focusRestoreSelector)', () => {
  it('목록에 있었으면 새 목록의 지금 레슨', () => {
    expect(focusRestoreSelector({ inSidebar: true, nav: null })).toBe('.sidebar a[aria-current="page"]')
  })
  it('이전·다음 버튼이었으면 새 화면의 같은 버튼', () => {
    expect(focusRestoreSelector({ inSidebar: false, nav: 'panel-next' })).toBe('[data-nav="panel-next"]')
  })
  it('그 밖에는 본문', () => {
    expect(focusRestoreSelector({ inSidebar: false, nav: null })).toBe('#main')
  })
})
