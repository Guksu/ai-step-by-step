// 앱의 틀: 위 줄 + 첫 화면 또는 레슨 화면. 주소·설정·진도를 여기서 잇는다
import { useEffect, useState } from 'react'
import { lessonMeta } from '../course/modules'
import { COPY } from '../i18n/ui'
import { Home } from './Home'
import { useLesson, useMediaQuery, useProgress, useRoute, useSettings } from './hooks'
import { LessonPage } from './LessonPage'
import { TopBar } from './TopBar'

export const App = () => {
  const { route, navigate } = useRoute()
  const { settings, theme, update } = useSettings()
  const progress = useProgress(route)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const lang = settings.lang
  const lessonId = route.view === 'lesson' ? route.id : null
  const { lesson, failed } = useLesson(lessonId)
  const meta = lessonId ? lessonMeta(lessonId) : null

  // 화면이 바뀌면 맨 위에서 시작한다(단계 넘기기는 같은 레슨이라 그대로 둔다)
  const page = lessonId ?? 'home'
  useEffect(
    function scrollTopOnPage() {
      window.scrollTo?.(0, 0)
      setDrawerOpen(false)
    },
    [page],
  )

  const title = meta ? `${meta.title[lang]} · ${COPY[lang].siteName}` : COPY[lang].siteName
  useEffect(
    function setDocumentTitle() {
      document.title = title
    },
    [title],
  )

  return (
    <div className="app">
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
      {lesson && route.view === 'lesson' ? (
        <LessonPage
          key={lesson.id}
          lesson={lesson}
          step={route.step}
          lang={lang}
          progress={progress}
          track={settings.track}
          reducedMotion={reducedMotion}
          drawerOpen={drawerOpen}
          onCloseDrawer={() => setDrawerOpen(false)}
          navigate={navigate}
        />
      ) : lessonId && !failed ? (
        // 레슨 데이터를 따로 불러오는 동안: 자리만 잡아 두고 알린다
        <main className="lesson-loading" id="main" tabIndex={-1}>
          <p role="status">{COPY[lang].loading}</p>
        </main>
      ) : (
        <Home
          lang={lang}
          progress={progress}
          track={settings.track}
          missing={route.view === 'home' ? route.missing : undefined}
          onTrack={(t) => update({ track: t })}
        />
      )}
    </div>
  )
}
