// 화면 틀이 쓰는 상태: 주소, 설정, 진도, 시스템 설정(테마·동작 줄이기).
import { useEffect, useState } from 'react'
import { formatHash, parseHash, type Route } from '../state/route'
import { loadProgress, markStep, saveProgress, type Progress } from '../state/progress'
import { loadSettings, saveSettings, type Settings, type Theme } from '../state/settings'
import { browserStorage } from '../state/storage'

import { LESSON_STEPS } from '../course/modules'
import { cachedLesson, loadLesson } from '../course/lessons'
import type { Lesson } from '../course/types'

const readRoute = () => parseHash({ hash: window.location.hash, lessons: LESSON_STEPS })

export const useRoute = () => {
  const [route, setRoute] = useState<Route>(() => readRoute().route)

  useEffect(function followHash() {
    const sync = () => {
      const { route: next, canonical } = readRoute()
      // 범위 밖 단계·모르는 레슨은 주소를 고쳐 둔다(뒤로 가기 기록을 늘리지 않게 replace)
      if (window.location.hash !== canonical && !(canonical === '#/' && window.location.hash === '')) {
        window.history.replaceState(null, '', canonical)
      }
      setRoute(next)
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  /** replace: 단계 넘기기처럼 기록을 쌓지 않을 이동 */
  const navigate = (next: Route, { replace = false }: { replace?: boolean } = {}) => {
    const hash = formatHash(next)
    if (replace) window.history.replaceState(null, '', hash)
    else if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    setRoute(next)
  }

  return { route, navigate }
}

export const useMediaQuery = (query: string) => {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches
  const [matches, setMatches] = useState(get)
  useEffect(
    function watchMedia() {
      if (typeof window.matchMedia !== 'function') return
      const mq = window.matchMedia(query)
      const on = () => setMatches(mq.matches)
      on()
      mq.addEventListener?.('change', on)
      return () => mq.removeEventListener?.('change', on)
    },
    [query],
  )
  return matches
}

export const useSettings = () => {
  const [settings, setSettings] = useState<Settings>(() =>
    loadSettings({ storage: browserStorage(), languages: typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language] }),
  )
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)')
  const theme: Theme = settings.theme ?? (systemDark ? 'dark' : 'light')

  const update = (patch: Partial<Settings>) =>
    setSettings((prev) => {
      const next = { ...prev, ...patch }
      saveSettings({ storage: browserStorage(), settings: next })
      return next
    })

  useEffect(
    function applyDocumentSettings() {
      const root = document.documentElement
      root.lang = settings.lang
      root.dataset.theme = theme
    },
    [settings.lang, theme],
  )

  return { settings, theme, update }
}

export const useProgress = (route: Route) => {
  const [progress, setProgress] = useState<Progress>(() => loadProgress(browserStorage()))
  const id = route.view === 'lesson' ? route.id : null
  const step = route.view === 'lesson' ? route.step : 0

  useEffect(
    function recordStep() {
      if (!id) return
      const total = LESSON_STEPS[id]
      if (!total) return
      setProgress((prev) => {
        const next = markStep({ progress: prev, id, step, total })
        saveProgress({ storage: browserStorage(), progress: next })
        return next
      })
    },
    [id, step],
  )

  return progress
}

/** 레슨 데이터를 불러온다. 불러오는 동안은 null, 불러오지 못하면 failed */
export const useLesson = (id: string | null) => {
  const [state, setState] = useState<{ id: string | null; lesson: Lesson | null; failed: boolean }>(() => ({
    id,
    lesson: id ? cachedLesson(id) : null,
    failed: false,
  }))
  useEffect(
    function load() {
      if (!id) return
      let alive = true
      const hit = cachedLesson(id)
      if (hit) {
        setState({ id, lesson: hit, failed: false })
        return
      }
      setState({ id, lesson: null, failed: false })
      loadLesson(id)
        .then((lesson) => alive && setState({ id, lesson, failed: !lesson }))
        .catch(() => alive && setState({ id, lesson: null, failed: true }))
      return () => {
        alive = false
      }
    },
    [id],
  )
  const current = state.id === id ? state : { id, lesson: id ? cachedLesson(id) : null, failed: false }
  return { lesson: current.lesson, failed: current.failed }
}
