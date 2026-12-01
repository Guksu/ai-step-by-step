// 숫자·코드 조각용 고정폭 글꼴. 한글 글리프가 없으니 라틴 파일 하나만 등록한다(나머지 문자는 본문 글꼴로 내려간다)
import monoLatin from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'

const LATIN =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'

if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
  try {
    const face = new FontFace('JetBrains Mono Variable', `url(${monoLatin}) format('woff2-variations')`, {
      weight: '100 800',
      style: 'normal',
      display: 'swap',
      unicodeRange: LATIN,
    })
    document.fonts.add(face)
  } catch {
    // 글꼴을 못 불러와도 운영체제 고정폭 글꼴로 내려간다
  }
}
