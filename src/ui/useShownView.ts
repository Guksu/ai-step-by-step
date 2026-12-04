// 레슨 사이 옮기기를 화면 틀에 잇는 훅들. 규칙은 lessonSwitch.ts에 있다.
import { useEffect, useLayoutEffect, useState } from 'react'
import type { Lesson } from '../course/types'
import type { Route } from '../state/route'
import { createSwitcher, focusRestoreSelector, lessonIdFromHref, pickShown, prefetchOrder, sameShown, schedulePrefetch, SLOW_MS, type Shown } from './lessonSwitch'

/**
 * 주소(route)를 따라가되, 아직 불러오지 않은 레슨이면 앞 화면을 그대로 둔다.
 * pending: 새 레슨을 기다리는 중, slow: SLOW_MS 넘게 기다리는 중(이때만 작은 표시를 보인다)
 */
export const useShownView = ({
  route,
  cached,
  load,
}: {
  route: Route
  cached: (id: string) => Lesson | null
  load: (id: string) => Promise<Lesson | null>
}) => {
  // 마지막 요청의 결과. 진짜 불러오기는 스스로 기억하지만(cachedLesson), 여기서도 들고 있어 다시 그리게 한다
  const [loaded, setLoaded] = useState<{ id: string; lesson: Lesson } | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  const [last, setLast] = useState<Shown | null>(null)
  const [slowFor, setSlowFor] = useState<string | null>(null)
  const [switcher] = useState(() => createSwitcher({ load }))

  // 다른 레슨으로 가면 앞의 실패는 잊는다 — 같은 레슨을 다시 누르면 다시 불러 본다
  const routeId = route.view === 'lesson' ? route.id : null
  if (failedId !== null && failedId !== routeId) setFailedId(null)

  const have = (id: string) => cached(id) ?? (loaded?.id === id ? loaded.lesson : null)
  const { shown, pending } = pickShown({ route, cached: have, failedId, prev: last })
  // 기다리지 않을 때 보인 화면을 기억한다 — 다음에 기다릴 때 이것을 그대로 둔다(그리는 중에 고치는 React의 방법)
  if (!pending && !sameShown(shown, last)) setLast(shown)
  if (!pending && slowFor !== null) setSlowFor(null)

  const pendingId = pending ? routeId : null
  useEffect(
    function loadPending() {
      if (!pendingId) {
        switcher.cancel()
        return
      }
      switcher.request({
        id: pendingId,
        onReady: (lesson) => setLoaded({ id: pendingId, lesson }),
        onFail: () => setFailedId(pendingId),
      })
      const timer = window.setTimeout(() => setSlowFor(pendingId), SLOW_MS)
      return () => window.clearTimeout(timer)
    },
    [pendingId, switcher],
  )
  useEffect(
    function cancelOnUnmount() {
      return () => switcher.cancel()
    },
    [switcher],
  )

  return { shown, pending, slow: pending && slowFor !== null }
}

/**
 * key가 바뀐 그 그림부터 ms 동안 참. 효과를 기다려 켜면 새 화면이 움직임 없이 한 프레임 보였다가 사라진다 —
 * 그래서 "다 끝난 열쇠"를 기억하고, 지금 열쇠와 다르면 참으로 읽는다
 */
export const useEnterFlag = ({ key, ms }: { key: string; ms: number }) => {
  const [settled, setSettled] = useState<string | null>(null)
  useEffect(
    function settleAfter() {
      const timer = window.setTimeout(() => setSettled(key), ms)
      return () => window.clearTimeout(timer)
    },
    [key, ms],
  )
  return settled !== key
}

/** 한가할 때를 잡는다. requestIdleCallback이 없는 브라우저(사파리)는 잠깐 뒤로 미룬다 */
const onIdle = (cb: () => void) => {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(cb, { timeout: 2000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(cb, 200)
  return () => window.clearTimeout(id)
}

/**
 * 준비된 레슨을 미리 불러 둔다.
 * 1) 첫 화면이 다 그려진 뒤(load 이벤트) 한가할 때 하나씩 — 첫 그림을 무겁게 하지 않는다.
 * 2) 레슨 링크에 마우스를 올리거나 포커스·터치하면 그 레슨을 바로 — 누르기 전에 받아 둔다
 */
export const usePrefetchLessons = ({
  current,
  ids,
  isLoaded,
  load,
}: {
  current: string | null
  ids: string[]
  isLoaded: (id: string) => boolean
  load: (id: string) => Promise<unknown>
}) => {
  useEffect(
    function prefetchAtIdle() {
      let stop: (() => void) | null = null
      const start = () => {
        stop = schedulePrefetch({ ids: prefetchOrder({ current, ids }), idle: onIdle, isLoaded, load })
      }
      if (document.readyState === 'complete') start()
      else window.addEventListener('load', start, { once: true })
      return () => {
        window.removeEventListener('load', start)
        stop?.()
      }
    },
    // 첫 화면에서 한 번만 — 차례는 처음 연 레슨 기준이면 된다(다 불러 두므로)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  useEffect(
    function prefetchOnIntent() {
      const onIntent = (e: Event) => {
        const a = e.target instanceof Element ? e.target.closest('a[href]') : null
        const id = a ? lessonIdFromHref({ href: a.getAttribute('href'), ready: ids }) : null
        if (id && !isLoaded(id)) load(id).catch(() => {})
      }
      document.addEventListener('pointerover', onIntent, { passive: true })
      document.addEventListener('focusin', onIntent)
      document.addEventListener('touchstart', onIntent, { passive: true })
      return () => {
        document.removeEventListener('pointerover', onIntent)
        document.removeEventListener('focusin', onIntent)
        document.removeEventListener('touchstart', onIntent)
      }
    },
    [ids, isLoaded, load],
  )
}

type FocusNote = { el: Element; inSidebar: boolean; nav: string | null }

/**
 * 화면이 바뀐 뒤(레슨 ↔ 레슨, 첫 화면 ↔ 레슨):
 * - 누른 것이 사라져 포커스가 떨어졌으면 같은 자리로 돌려준다(키보드로 이어서 옮길 수 있게).
 * - 왼쪽 목록의 스크롤을 그대로 두고, 지금 레슨이 목록 칸 밖이면 보이는 데까지만 스크롤한다.
 * 첫 그림(처음 열 때)에는 아무것도 하지 않는다
 */
export const useRestoreAfterSwitch = ({ pageKey, reducedMotion }: { pageKey: string; reducedMotion: boolean }) => {
  const [note] = useState<{ current: FocusNote | null }>(() => ({ current: null }))
  // 목록 칸의 스크롤. 마우스로 누른 링크는 포커스를 받지 않는 브라우저(사파리)가 있어 포커스와 따로 적는다
  const [sidebarScroll] = useState(() => ({ current: 0 }))
  const [first] = useState(() => ({ current: true }))

  useEffect(
    function rememberFocus() {
      const remember = () => {
        const el = document.activeElement
        if (!el || el === document.body) return
        const sidebar = document.querySelector('.sidebar')
        note.current = {
          el,
          inSidebar: !!sidebar && sidebar.contains(el),
          nav: el instanceof HTMLElement ? (el.dataset.nav ?? null) : null,
        }
      }
      const rememberScroll = (e: Event) => {
        if (e.target instanceof Element && e.target.classList.contains('sidebar')) sidebarScroll.current = e.target.scrollTop
      }
      document.addEventListener('focusin', remember)
      document.addEventListener('scroll', rememberScroll, true)
      return () => {
        document.removeEventListener('focusin', remember)
        document.removeEventListener('scroll', rememberScroll, true)
      }
    },
    [note, sidebarScroll],
  )

  useLayoutEffect(
    function restoreAfterSwitch() {
      if (first.current) {
        first.current = false
        return
      }
      const n = note.current
      const sidebar = document.querySelector('.sidebar')
      if (sidebar) {
        // 목록은 레슨과 함께 새로 그려져 스크롤이 0으로 돌아간다 — 앞 자리로 되돌린다
        sidebar.scrollTop = sidebarScroll.current
        const cur = sidebar.querySelector('a[aria-current="page"]')
        if (cur) {
          const s = sidebar.getBoundingClientRect()
          const c = cur.getBoundingClientRect()
          if (c.top < s.top || c.bottom > s.bottom) cur.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })
        }
      }
      // 포커스가 떨어지지 않았으면(서랍이 메뉴 버튼으로 돌려준 경우 등) 그대로 둔다
      if (n && !n.el.isConnected && (document.activeElement === null || document.activeElement === document.body)) {
        const target = document.querySelector<HTMLElement>(focusRestoreSelector({ inSidebar: n.inSidebar, nav: n.nav }))
        ;(target ?? document.getElementById('main'))?.focus({ preventScroll: true })
      }
    },
    // 화면이 바뀔 때만
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pageKey],
  )
}
