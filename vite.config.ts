/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages의 프로젝트 페이지는 /저장소이름/ 아래에 놓인다.
export default defineConfig({
  base: '/ai-step-by-step/',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // 대비 테스트가 tokens.css를, 움직임 테스트가 stage.css를 문자열로 읽는다(?raw). 나머지 CSS는 처리하지 않는다
    css: { include: [/tokens\.css/, /stage\.css/] },
  },
})
