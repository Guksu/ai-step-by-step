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
import { App } from './ui/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
