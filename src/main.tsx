import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles/fonts'
import './styles/tokens.css'
import './styles/base.css'
import './styles/layout.css'
import './styles/lesson.css'
import './styles/stage.css'
import './styles/home.css'
import { loadLesson } from './course/lessons'
import { LESSON_STEPS } from './course/modules'
import { parseHash } from './state/route'
import { App } from './ui/App'
import { SLOW_MS } from './ui/lessonSwitch'

// 레슨 주소로 바로 들어오면 "불러오는 중" 자리가 한 번 번쩍이지 않도록 그 레슨을 받은 뒤에 처음 그린다.
// 오래 걸리면(SLOW_MS) 기다리지 않고 그린다(그때는 화면 틀과 가는 막대가 먼저 보인다)
const first = parseHash({ hash: window.location.hash, lessons: LESSON_STEPS }).route
const firstLesson =
  first.view === 'lesson'
    ? Promise.race([loadLesson(first.id).catch(() => null), new Promise((resolve) => window.setTimeout(resolve, SLOW_MS))])
    : Promise.resolve()

// 예시 무대(#/_parts)는 개발 빌드에서만 연다. 배포 빌드는 이 분기와 여기서 불러오는 파일을 통째로 버린다(import.meta.env.DEV가 false로 바뀐다).
// 앱을 그리지 않으므로 진도와 설정을 쓰지 않는다
if (import.meta.env.DEV && window.location.hash.startsWith('#/_parts')) {
  void import('./dev/partsEntry').then((m) => m.mountParts(document.getElementById('root')!))
} else {
  firstLesson.then(() =>
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
}
