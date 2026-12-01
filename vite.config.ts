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
    css: false,
  },
})
