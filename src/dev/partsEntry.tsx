// 예시 무대의 입구. main.tsx가 개발 빌드에서 #/_parts 주소일 때만 불러온다(배포 빌드에는 이 파일이 들어가지 않는다)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { partsManifest, partsPrefs, PartsGallery } from './PartsGallery'
import './parts.css'

export const mountParts = (el: HTMLElement) => {
  const root = createRoot(el)
  const render = () => {
    // 앱은 이 문서에서 한 번도 그려지지 않았으므로 예시 무대를 떠나면 앱을 처음부터 연다
    if (!window.location.hash.startsWith('#/_parts')) {
      window.location.reload()
      return
    }
    const { theme } = partsPrefs(window.location.hash)
    if (theme) document.documentElement.dataset.theme = theme
    else delete document.documentElement.dataset.theme
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    root.render(
      <StrictMode>
        <PartsGallery hash={window.location.hash} reducedMotion={reducedMotion} />
      </StrictMode>,
    )
  }
  // 브라우저 확인 도구(check.cjs --dev)가 예시를 레슨처럼 돌 때 쓰는 목록
  ;(window as Window & { __partsManifest?: ReturnType<typeof partsManifest> }).__partsManifest = partsManifest()
  window.addEventListener('hashchange', render)
  render()
}
