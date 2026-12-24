// 위쪽 바: 사이트 이름(첫 화면 링크), 레슨 목록 버튼(좁은 화면), 언어, 테마. 없는 기능의 탭은 두지 않는다
import type { Lang } from '../engine/types'
import { COPY } from '../i18n/ui'
import type { Theme } from '../state/settings'
import { Icon } from './icons'

export const TopBar = ({
  lang,
  theme,
  onLang,
  onTheme,
  onMenu,
}: {
  lang: Lang
  theme: Theme
  onLang: () => void
  onTheme: () => void
  onMenu?: () => void
}) => {
  const copy = COPY[lang]
  return (
    <header className="topbar">
      <a className="brand" href="#/">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true" className="brand-mark">
          <rect x="3" y="18" width="7" height="11" rx="2" />
          <rect x="12.5" y="11" width="7" height="18" rx="2" />
          <rect x="22" y="4" width="7" height="25" rx="2" />
        </svg>
        <span>{copy.siteName}</span>
      </a>
      <div className="topbar-tools">
        {onMenu && (
          <button type="button" className="text-button menu-button" onClick={onMenu} aria-haspopup="dialog">
            <Icon name="menu" size={20} />
            <span>{copy.menu}</span>
          </button>
        )}
        <button type="button" className="text-button" onClick={onLang} lang={lang === 'ko' ? 'en' : 'ko'}>
          {copy.switchLang}
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={onTheme}
          aria-label={theme === 'dark' ? copy.themeToLight : copy.themeToDark}
          title={theme === 'dark' ? copy.themeToLight : copy.themeToDark}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </div>
    </header>
  )
}
