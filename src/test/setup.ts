import '@testing-library/jest-dom/vitest'
import { afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// jsdom이 구현하지 않은 것들을 화면 테스트가 막히지 않을 만큼만 채운다
window.scrollTo = () => {}
if (typeof window.requestAnimationFrame !== 'function') {
  window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16)
  window.cancelAnimationFrame = (id) => window.clearTimeout(id)
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  window.history.replaceState(null, '', '#/')
})
