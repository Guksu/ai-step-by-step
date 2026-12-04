// 앱의 틀: 위 줄 + 첫 화면 또는 레슨 화면. 주소·설정·진도를 여기서 잇는다
import { useEffect, useLayoutEffect, useState } from 'react'
import { cachedLesson, loadLesson, READY_LESSON_IDS } from '../course/lessons'
import { ALL_LESSONS } from '../course/modules'
import { COPY } from '../i18n/ui'
import type { Route } from '../state/route'
import { Home } from './Home'
import { useMediaQuery, useProgress, useRoute, useSettings } from './hooks'
import { ENTER_MS, shownKey } from './lessonSwitch'
import { LessonPage } from './LessonPage'
import { TopBar } from './TopBar'
import { useEnterFlag, usePrefetchLessons, useRestoreAfterSwitch, useShownView } from './useShownView'

/** 미리 불러올 차례는 강의 순서다(다음 레슨이 먼저) */
const READY_IN_ORDER = ALL_LESSONS.map((l) => l.id).filter((id) => READY_LESSON_IDS.includes(id))
const isLoaded = (id: string) => cachedLesson(id) !== null

export const App = () => {
  const { route, navigate } = useRoute()
  const { settings, theme, update } = useSettings()
  // 화면에 보이는 것. 새 레슨을 기다리는 동안은 앞 화면 그대로다(주소는 이미 바뀌었다)
  // 받지 못하면(오프라인·배포 중 파일 교체) 알림과 함께 첫 화면으로 보내고 주소도 #/로 고친다(기록은 쌓지 않는다).
  // 주소가 레슨에 남으면 같은 레슨을 다시 눌러도 주소가 바뀌지 않아 다시 불러오지 않는다
  const { shown, slow } = useShownView({
    route,
    cached: cachedLesson,
    load: loadLesson,
    onFail: (id) => navigate({ view: 'home', missing: id }, { replace: true }),
  })
  const shownRoute: Route =
    shown === null || shown.view === 'home' ? (shown ?? { view: 'home' }) : { view: 'lesson', id: shown.lesson.id, step: shown.step }
  const progress = useProgress(shownRoute)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const lang = settings.lang
  const lessonId = shown?.view === 'lesson' ? shown.lesson.id : null

  // 화면이 바뀌면(레슨 ↔ 레슨, 첫 화면 ↔ 레슨) 맨 위에서 시작한다. 단계 넘기기는 같은 레슨이라 그대로 둔다.
  // 그린 직후·칠하기 전에 옮긴다 — 새 화면이 앞 화면의 스크롤 자리에서 한 번 보이지 않게
  const page = shownKey(shown)
  useLayoutEffect(
    function scrollTopOnPage() {
      window.scrollTo?.(0, 0)
      setDrawerOpen(false)
    },
    [page],
  )
  // 새 화면이 들어오는 동안(ENTER_MS)만, 그리고 들어온 단계에 있는 동안만 전환 움직임을 붙인다 —
  // 끝나거나 단계를 넘기면 떼어 내 단계 사이의 그림은 그대로다
  const entering = useEnterFlag({ key: page, step: shown?.view === 'lesson' ? shown.step : 0, ms: ENTER_MS })
  useRestoreAfterSwitch({ pageKey: page, reducedMotion })
  usePrefetchLessons({ current: route.view === 'lesson' ? route.id : null, ids: READY_IN_ORDER, isLoaded, load: loadLesson })

  const meta = shown?.view === 'lesson' ? shown.lesson : null
  // 화면이 바뀌면 새 레슨 이름을 조용히 알린다. 레슨 화면의 단계 알림 영역은 레슨과 함께 새로 생겨서
  // 처음 담긴 글을 읽지 않는다 — 그래서 늘 있는 이 영역이 알린다(처음 연 화면은 알리지 않는다)
  const [firstPage] = useState(page)
  const [moved, setMoved] = useState(false)
  if (!moved && page !== firstPage) setMoved(true)
  const title = meta ? `${meta.title[lang]} · ${COPY[lang].siteName}` : COPY[lang].siteName
  useEffect(
    function setDocumentTitle() {
      document.title = title
    },
    [title],
  )

  return (
    <div className="app" data-entering={entering && page !== 'none' ? '' : undefined}>
      <a className="skip-link" href="#main" onClick={(e) => {
        e.preventDefault()
        document.getElementById('main')?.focus()
      }}>
        {lang === 'ko' ? '본문으로 건너뛰기' : 'Skip to content'}
      </a>
      <TopBar
        lang={lang}
        theme={theme}
        onLang={() => update({ lang: lang === 'ko' ? 'en' : 'ko' })}
        onTheme={() => update({ theme: theme === 'dark' ? 'light' : 'dark' })}
        onMenu={lessonId ? () => setDrawerOpen(true) : undefined}
      />
      {shown?.view === 'lesson' ? (
        <LessonPage
          key={shown.lesson.id}
          lesson={shown.lesson}
          step={shown.step}
          lang={lang}
          progress={progress}
          track={settings.track}
          reducedMotion={reducedMotion}
          drawerOpen={drawerOpen}
          onCloseDrawer={() => setDrawerOpen(false)}
          navigate={navigate}
        />
      ) : shown?.view === 'home' ? (
        <Home
          lang={lang}
          progress={progress}
          track={settings.track}
          missing={shown.missing}
          onTrack={(t) => update({ track: t })}
        />
      ) : (
        // 주소로 바로 들어왔는데 레슨이 아직 오지 않았다: 빈 자리만(글자를 보이지 않는다 — 대개 곧 온다)
        <main id="main" tabIndex={-1} />
      )}
      <p className="sr-only" aria-live="polite" aria-atomic="true" data-live="lesson">
        {meta && moved ? meta.title[lang] : ''}
      </p>
      {/* 오래 걸릴 때만: 위 줄 아래 가는 막대(자리를 차지하지 않는다). 알림 영역은 늘 두고 글만 채운다 —
          새로 생긴 영역의 첫 글은 화면 읽기 프로그램이 읽지 않는다 */}
      <p className="sr-only" aria-live="polite" data-live="slow">
        {slow ? COPY[lang].loading : ''}
      </p>
      {slow && <div className="switch-progress" aria-hidden="true" />}
    </div>
  )
}
