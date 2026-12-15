// 견본 무대의 입구. main.tsx가 개발 빌드에서 #/_parts 주소일 때만 불러온다(배포 빌드에는 이 파일이 들어가지 않는다)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { parsePartsHash, PartsGallery } from './PartsGallery'
import './parts.css'

export const mountParts = (el: HTMLElement) => {
  const root = createRoot(el)
  const render = () => {
    // 견본 무대를 떠나면 앱을 처음부터 연다 — 앱은 이 문서에서 한 번도 그려지지 않았다
    if (!window.location.hash.startsWith('#/_parts')) {
      window.location.reload()
      return
    }
    const { theme } = parsePartsHash(window.location.hash)
    if (theme) document.documentElement.dataset.theme = theme
    else delete document.documentElement.dataset.theme
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    root.render(
      <StrictMode>
        <PartsGallery hash={window.location.hash} reducedMotion={reducedMotion} />
      </StrictMode>,
    )
  }
  window.addEventListener('hashchange', render)
  render()
}
