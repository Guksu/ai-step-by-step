// 레슨 사이 옮기기의 규칙(순수 함수). 화면 틀(App·hooks)이 이 규칙대로 움직인다.
//
// 레슨 데이터는 레슨마다 따로 불러온다(첫 화면을 가볍게). 그래서 옮겨 갈 레슨이 아직 없을 수 있다.
// 그때 "불러오는 중" 자리를 보이지 않는다 — 앞 화면을 그대로 두고, 새 레슨이 오면 그때 바꾼다.
// 평소에는 첫 화면이 그려진 뒤 한가할 때 준비된 레슨을 모두 미리 불러 두어서 기다릴 일이 없다.
import type { Lesson } from '../course/types'
import type { Route } from '../state/route'

/** 화면에 실제로 보이는 것. 주소(route)와 잠깐 다를 수 있다 — 새 레슨을 기다리는 동안 */
export type Shown = { view: 'home'; missing?: string } | { view: 'lesson'; lesson: Lesson; step: number }

/** 불러오기가 이만큼 넘게 걸릴 때만 작은 표시를 보인다. 그 전에는 아무것도 바꾸지 않는다 */
export const SLOW_MS = 400

/** 전환 움직임이 모두 끝나는 때(가장 늦은 설명 칸 넷째 줄: 220ms 기다림 + 360ms) 뒤. 이때 전환 표시를 뗀다 */
export const ENTER_MS = 700

export const pickShown = ({
  route,
  cached,
  failedId,
  prev,
}: {
  route: Route
  cached: (id: string) => Lesson | null
  failedId: string | null
  prev: Shown | null
}): { shown: Shown | null; pending: boolean } => {
  if (route.view === 'home') return { shown: route, pending: false }
  const lesson = cached(route.id)
  if (lesson) return { shown: { view: 'lesson', lesson, step: route.step }, pending: false }
  // 불러오지 못하면 빈 화면 대신 첫 화면(예전과 같다)
  if (failedId === route.id) return { shown: { view: 'home' }, pending: false }
  return { shown: prev, pending: true }
}

/** 화면이 바뀌었는지 가르는 열쇠. 같은 레슨의 단계만 바뀌면 같다 — 그건 단계 넘기기이지 전환이 아니다 */
export const shownKey = (s: Shown | null) => (s === null ? 'none' : s.view === 'home' ? 'home' : `lesson:${s.lesson.id}`)

export const sameShown = (a: Shown | null, b: Shown | null) => {
  if (a === null || b === null) return a === b
  if (a.view === 'home' || b.view === 'home') return a.view === b.view && (a as { missing?: string }).missing === (b as { missing?: string }).missing
  return a.lesson === b.lesson && a.step === b.step
}

/**
 * 마지막에 누른 레슨만 화면에 오른다. 빠르게 두 레슨을 누르면 먼저 누른 것이 늦게 도착해도 버린다.
 * 실패도 마지막 요청의 것만 알린다
 */
export const createSwitcher = ({ load }: { load: (id: string) => Promise<Lesson | null> }) => {
  let latest = 0
  const request = ({ id, onReady, onFail }: { id: string; onReady: (lesson: Lesson) => void; onFail: () => void }) => {
    latest += 1
    const mine = latest
    load(id).then(
      (lesson) => {
        if (mine !== latest) return
        if (lesson) onReady(lesson)
        else onFail()
      },
      () => {
        if (mine === latest) onFail()
      },
    )
  }
  const cancel = () => {
    latest += 1
  }
  return { request, cancel }
}

/** 미리 불러올 차례: 지금 레슨 다음 것부터(마지막 단계의 "다음 레슨"이 가장 먼저 쓰인다), 끝에 닿으면 앞의 것 */
export const prefetchOrder = ({ current, ids }: { current: string | null; ids: string[] }) => {
  const i = current === null ? -1 : ids.indexOf(current)
  if (i < 0) return [...ids]
  return [...ids.slice(i + 1), ...ids.slice(0, i)]
}

/**
 * 한가할 때마다 하나씩 불러온다. 앞의 것이 끝나야 다음 한가한 때를 잡는다 — 한꺼번에 내려받아
 * 사용자가 누른 것(마우스를 올린 링크)이 줄 뒤에서 기다리지 않게. 실패는 조용히 넘긴다(누를 때 다시 부른다).
 * 돌려주는 함수로 멈춘다
 */
export const schedulePrefetch = ({
  ids,
  idle,
  isLoaded,
  load,
}: {
  ids: string[]
  /** cb를 한가할 때 부르고, 부르기 전에 취소하는 함수를 돌려준다 */
  idle: (cb: () => void) => () => void
  isLoaded: (id: string) => boolean
  load: (id: string) => Promise<unknown>
}) => {
  let stopped = false
  let cancelIdle: (() => void) | null = null
  const rest = [...ids]
  const next = () => {
    if (stopped) return
    while (rest.length > 0 && isLoaded(rest[0])) rest.shift()
    const id = rest.shift()
    if (id === undefined) return
    cancelIdle = idle(() => {
      cancelIdle = null
      if (stopped) return
      load(id).then(next, next)
    })
  }
  next()
  return () => {
    stopped = true
    cancelIdle?.()
  }
}

/** 링크 주소에서 준비된 레슨 id를 읽는다(마우스를 올리거나 포커스한 링크를 미리 불러오려고) */
export const lessonIdFromHref = ({ href, ready }: { href: string | null; ready: string[] }) => {
  const at = href ? href.indexOf('#') : -1
  if (!href || at < 0) return null
  const m = /^#\/([^/]+)/.exec(href.slice(at))
  return m && ready.includes(m[1]) ? m[1] : null
}

/**
 * 레슨을 옮기면 화면이 새로 그려져 누른 것이 사라진다(포커스가 body로 떨어진다). 같은 자리로 돌려준다:
 * 목록의 링크였으면 새 목록의 지금 레슨, 이전·다음 버튼이었으면 같은 버튼, 그 밖에는 본문
 */
export const focusRestoreSelector = ({ inSidebar, nav }: { inSidebar: boolean; nav: string | null }) => {
  if (inSidebar) return '.sidebar a[aria-current="page"]'
  if (nav) return `[data-nav="${nav}"]`
  return '#main'
}
