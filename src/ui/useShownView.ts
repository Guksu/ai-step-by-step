// 레슨 사이 옮기기를 화면 틀에 잇는 훅들. 규칙은 lessonSwitch.ts에 있다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Lesson } from '../course/types'
import type { Route } from '../state/route'
import { focusRestoreSelector, lessonIdFromHref, pickShown, prefetchOrder, sameShown, schedulePrefetch, slowDelay, type Shown } from './lessonSwitch'

/**
 * 주소(route)를 따라가되, 아직 불러오지 않은 레슨이면 앞 화면을 그대로 둔다.
 * pending: 새 레슨을 기다리는 중, slow: 느림 표시를 보일 때(slowDelay)
 * 받지 못하면 onFail(id)을 부른다 — 부르는 쪽이 알림과 함께 첫 화면으로 보내고 주소를 #/로 고친다.
 * 주소가 레슨에 남아 있으면 같은 레슨을 다시 눌러도 주소가 바뀌지 않아 아무 일도 일어나지 않는다
 */
export const useShownView = ({
  route,
  cached,
  load,
  onFail,
}: {
  route: Route
  cached: (id: string) => Lesson | null
  load: (id: string) => Promise<Lesson | null>
  onFail: (id: string) => void
}) => {
  // 마지막에 받은 레슨. 진짜 불러오기는 스스로 기억하지만(cachedLesson), 여기서도 들고 있어 다시 그리게 한다
  const [loaded, setLoaded] = useState<{ id: string; lesson: Lesson } | null>(null)
  const [last, setLast] = useState<Shown | null>(null)
  const [slowFor, setSlowFor] = useState<string | null>(null)
  // 부르는 쪽은 그릴 때마다 새 함수를 건넨다 — 불러오기를 다시 시작하지 않게 ref로 읽는다
  const onFailRef = useRef(onFail)
  useEffect(function keepOnFail() {
    onFailRef.current = onFail
  })

  const routeId = route.view === 'lesson' ? route.id : null
  const have = (id: string) => cached(id) ?? (loaded?.id === id ? loaded.lesson : null)
  const { shown, pending } = pickShown({ route, cached: have, prev: last })
  // 기다리지 않을 때 보인 화면을 기억한다 — 다음에 기다릴 때 이것을 그대로 둔다(그리는 중에 고치는 React의 방법)
  if (!pending && !sameShown(shown, last)) setLast(shown)
  if (!pending && slowFor !== null) setSlowFor(null)

  const pendingId = pending ? routeId : null
  const hasPrev = last !== null
  useEffect(
    function loadPending() {
      if (!pendingId) return
      // 마지막에 누른 레슨만 화면에 오른다: 다른 레슨·첫 화면으로 가거나(뒤로 가기 포함) 화면이 사라지면
      // 정리 함수가 alive를 꺼서, 먼저 누른 것이 늦게 오거나 실패해도 아무것도 바꾸지 않는다
      let alive = true
      load(pendingId).then(
        (lesson) => {
          if (!alive) return
          if (lesson) setLoaded({ id: pendingId, lesson })
          else onFailRef.current(pendingId)
        },
        () => {
          if (alive) onFailRef.current(pendingId)
        },
      )
      const timer = window.setTimeout(() => setSlowFor(pendingId), slowDelay({ hasPrev, sinceStart: performance.now() }))
      return () => {
        alive = false
        window.clearTimeout(timer)
      }
    },
    [pendingId, hasPrev, load],
  )

  return { shown, pending, slow: pending && slowFor !== null }
}

/**
 * 화면이 바뀐 그 그림부터 ms 동안 참, 그리고 들어온 단계에 있는 동안만. 효과를 기다려 켜면 새 화면이
 * 움직임 없이 한 프레임 보였다가 사라진다 — 그래서 "다 끝난 열쇠"를 기억하고, 지금 열쇠와 다르면 참으로 읽는다.
 * 들어오는 중에 단계를 넘기면 바로 거짓이다 — 새 단계에 처음 생긴 설명 칸이 들어오는 움직임을 다시 하지 않게.
 * 되돌아와도 다시 켜지지 않는다
 */
export const useEnterFlag = ({ key, step, ms }: { key: string; step: number; ms: number }) => {
  const [settled, setSettled] = useState<string | null>(null)
  const [entry, setEntry] = useState({ key, step, left: false })
  const e = entry.key === key ? entry : { key, step, left: false }
  const left = e.left || e.step !== step
  if (entry.key !== key || left !== entry.left) setEntry({ ...e, left })
  useEffect(
    function settleAfter() {
      const timer = window.setTimeout(() => setSettled(key), ms)
      return () => window.clearTimeout(timer)
    },
    [key, ms],
  )
  return settled !== key && !left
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
  const note = useRef<FocusNote | null>(null)
  // 목록 칸의 스크롤. 마우스로 누른 링크는 포커스를 받지 않는 브라우저(사파리)가 있어 포커스와 따로 적는다
  const sidebarScroll = useRef(0)
  // 앞 화면의 열쇠. "처음인가" 표시를 뒤집는 대신 열쇠를 견준다 — StrictMode(개발)는 효과를 두 번 돌려서
  // 뒤집는 표시는 두 번째에 처음이 아닌 것으로 읽혀 배포판과 다르게 움직였다. 견주기는 두 번 돌아도 같다
  const prevKey = useRef(pageKey)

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
      // 기억은 키보드 포커스가 그 자리에 있는 동안만 쓴다. 포인터로 누르거나 포커스가 아무 데도 없게 빠지면 지운다 —
      // 한참 전에 Tab으로 갔던 버튼으로 다음 전환이 포커스를 옮기지 않게
      const forget = () => {
        note.current = null
      }
      const forgetOnBlur = (e: FocusEvent) => {
        if (e.relatedTarget) return
        const el = e.target
        // 요소가 화면에서 빠지며 포커스를 잃은 것(전환)은 지우지 않는다 — 그때 돌려주려고 적어 둔 것이다
        queueMicrotask(() => {
          if (note.current?.el === el && el instanceof Element && el.isConnected && document.activeElement === document.body) forget()
        })
      }
      const rememberScroll = (e: Event) => {
        if (e.target instanceof Element && e.target.classList.contains('sidebar')) sidebarScroll.current = e.target.scrollTop
      }
      document.addEventListener('focusin', remember)
      document.addEventListener('focusout', forgetOnBlur)
      document.addEventListener('pointerdown', forget, true)
      document.addEventListener('scroll', rememberScroll, true)
      return () => {
        document.removeEventListener('focusin', remember)
        document.removeEventListener('focusout', forgetOnBlur)
        document.removeEventListener('pointerdown', forget, true)
        document.removeEventListener('scroll', rememberScroll, true)
      }
    },
    [],
  )

  useLayoutEffect(
    function restoreAfterSwitch() {
      if (prevKey.current === pageKey) return
      prevKey.current = pageKey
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
      // 포커스가 떨어지지 않았으면(서랍이 메뉴 버튼으로 돌려준 경우 등) 그대로 둔다.
      // 돌려주면 기억은 돌려준 요소로 바뀐다(focusin) — Enter로 다음 레슨을 이어서 넘길 수 있게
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
