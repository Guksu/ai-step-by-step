// 배포 빌드에 견본 무대가 새지 않는다: dist/가 있으면(npm run build 뒤) 그 안의 어느 파일에도 견본 무대의 흔적이 없다.
// dist/가 없으면(빌드 전 시험) 건너뛴다 — 완료 문은 빌드 뒤에 이 시험을 한 번 더 돌린다
import { describe, expect, it } from 'vitest'

type Fs = {
  existsSync: (p: string) => boolean
  readdirSync: (p: string, o: { recursive: true }) => string[]
  readFileSync: (p: string, enc: 'utf8') => string
  statSync: (p: string) => { isFile: () => boolean }
}

// 앱의 타입(브라우저)에 node 타입을 끌어오지 않으려고 이름을 글자로 만들어 부른다
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as Fs
// jsdom의 URL은 앱의 base(/ai-step-by-step/)로 풀린다 — 파일 주소에서 글자로 dist 경로를 만든다
const DIST = decodeURIComponent(import.meta.url.replace(/^file:\/\//, '').replace(/src\/test\/[^/]+$/, 'dist'))

describe('배포 빌드', () => {
  it.skipIf(!fs.existsSync(DIST))('견본 무대(#/_parts)의 파일 · 글이 없다', () => {
    const files = fs.readdirSync(DIST, { recursive: true }).filter((f) => fs.statSync(`${DIST}/${f}`).isFile())
    expect(files.length).toBeGreaterThan(0)
    expect(files.filter((f) => /parts|budget/i.test(f))).toEqual([])
    for (const f of files.filter((x) => /\.(js|css|html)$/.test(x))) {
      const text = fs.readFileSync(`${DIST}/${f}`, 'utf8')
      expect(text.includes('_parts'), f).toBe(false)
      expect(text.includes('mountParts'), f).toBe(false)
      expect(text.includes('맞춤 예산'), f).toBe(false)
    }
  })
})
