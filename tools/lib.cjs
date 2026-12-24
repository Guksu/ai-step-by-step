// 공용 함수: 정적 서버, 레슨 목록 읽기, 늘 같은 그림이 나오는 브라우저 컨텍스트, "다 멈춘 그림" 기다리기, PNG 비교.
// 모든 도구(diff·check·sheets)가 이 파일만 쓴다.
const fs = require('fs')
const path = require('path')
const http = require('http')
const { chromium } = require('/opt/node-tools/node_modules/playwright')
// pngjs는 따로 설치하지 않고 플레이와이트에 들어 있는 것을 쓴다
const { PNG } = require('/opt/node-tools/node_modules/playwright-core/lib/utilsBundle.js')

const BASE_PATH = '/ai-step-by-step/'

// 8가지 화면 폭과 높이(앞선 레슨 확인과 같다)
const SIZES = { 320: [320, 800], 360: [360, 800], 390: [390, 844], 414: [414, 896], 768: [768, 1024], 1024: [1024, 768], 1280: [1280, 800], 1440: [1440, 900] }
const ALL_WIDTHS = Object.keys(SIZES).map(Number)

// ── 인자 ────────────────────────────────────────────
const parseArgs = (argv) => {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { out._.push(a); continue }
    const eq = a.indexOf('=')
    if (eq > 0) { out[a.slice(2, eq)] = a.slice(eq + 1); continue }
    const k = a.slice(2)
    const next = argv[i + 1]
    if (next !== undefined && !next.startsWith('--')) { out[k] = next; i++ } else out[k] = true
  }
  return out
}
const list = (v, fallback) => (v === undefined || v === true ? fallback : String(v).split(',').map((s) => s.trim()).filter(Boolean))

// ── 빌드 위치 ───────────────────────────────────────
/** 작업 트리나 dist 폴더를 받아 dist 폴더와 modules.ts 위치를 찾는다 */
const resolveBuild = (p) => {
  const abs = path.resolve(p)
  const dist = fs.existsSync(path.join(abs, 'dist', 'index.html')) ? path.join(abs, 'dist') : fs.existsSync(path.join(abs, 'index.html')) && fs.existsSync(path.join(abs, 'assets')) ? abs : null
  if (!dist) throw new Error(`빌드를 찾지 못했다: ${p} (dist/index.html이 없다. npm run build를 먼저 실행한다)`)
  let src = null
  for (let d = dist; d !== path.dirname(d); d = path.dirname(d)) {
    const m = path.join(d, 'src', 'course', 'modules.ts')
    if (fs.existsSync(m)) { src = path.join(d, 'src'); break }
  }
  return { dist, src, root: src ? path.dirname(src) : null }
}

/** modules.ts에서 준비된 레슨과 단계 수를 순서대로 읽는다 */
const readLessons = (srcDir) => {
  const text = fs.readFileSync(path.join(srcDir, 'course', 'modules.ts'), 'utf8')
  const out = []
  const re = /L\(\s*'([^']+)'[^\n]*?\{([^}]*)\}\s*\)/g
  let m
  while ((m = re.exec(text))) {
    const opts = m[2]
    if (!/ready:\s*true/.test(opts)) continue
    const steps = /steps:\s*(\d+)/.exec(opts)
    if (steps) out.push({ id: m[1], steps: +steps[1] })
  }
  return out
}

// ── 정적 서버 ───────────────────────────────────────
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' }
/** dist를 /ai-step-by-step/ 아래로 내보낸다. vite preview보다 빨리 뜨고 꺼진다 */
const serve = (dist, port) =>
  new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split('?')[0])
      if (!u.startsWith(BASE_PATH)) { res.writeHead(302, { location: BASE_PATH }); return res.end() }
      u = u.slice(BASE_PATH.length) || 'index.html'
      let f = path.join(dist, u)
      if (!f.startsWith(dist) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dist, 'index.html')
      // 해시가 붙은 assets/는 컨텍스트 안에서 캐시해도 된다. 그러면 레슨마다 새로 열 때 글꼴 파일 90여 개를 다시 받지 않는다
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': u.startsWith('assets/') ? 'max-age=31536000, immutable' : 'no-cache' })
      fs.createReadStream(f).pipe(res)
    })
    server.on('error', reject)
    server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${port}${BASE_PATH}`, close: () => new Promise((r) => server.close(r)) }))
  })

/**
 * 개발 서버(vite)를 띄운다(--dev). 예시 무대(#/_parts)는 개발 빌드에만 있어 dist로는 열 수 없다.
 * 작업 트리의 vite를 그대로 쓰고, 뜰 때까지 기다린다. close는 프로세스 그룹을 통째로 끝낸다
 */
const serveDev = (root, port) =>
  new Promise((resolve, reject) => {
    const { spawn } = require('child_process')
    const bin = path.join(root, 'node_modules', '.bin', 'vite')
    const child = spawn(bin, ['--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, BROWSER: 'none' } })
    let log = ''
    // 도구가 오류로 끝나도 개발 서버를 남기지 않는다
    process.on('exit', () => { try { process.kill(-child.pid, 'SIGTERM') } catch {} })
    const close = () => new Promise((r) => { if (child.exitCode !== null) return r(); child.once('exit', () => r()); try { process.kill(-child.pid, 'SIGTERM') } catch { r() } })
    const url = `http://127.0.0.1:${port}${BASE_PATH}`
    const timer = setTimeout(() => { close(); reject(new Error(`vite가 뜨지 않았다:\n${log}`)) }, 60000)
    const onData = (d) => {
      log += d
      if (/ready in|Local:/.test(log)) { clearTimeout(timer); child.stdout.off('data', onData); resolve({ url, close }) }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', (d) => { log += d })
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`vite가 끝났다(${code}):\n${log}`)) })
  })

/** 개발 서버의 예시 목록(partsEntry.tsx의 window.__partsManifest): [{ id: '_parts/sample/…', steps }] */
const devLessons = async (browser, base) => {
  const page = await browser.newPage()
  await page.goto(`${base}#/_parts/sample`)
  await page.waitForFunction(() => Array.isArray(window.__partsManifest), null, { timeout: 60000 })
  const list = await page.evaluate(() => window.__partsManifest)
  await page.close()
  return list
}

/** --dev면 예시 id를 짧게 받아도 된다(chunks → _parts/sample/chunks) */
const pickDevLessons = (args, lessons) => {
  if (args.all) return lessons
  const ids = list(args.lessons ?? args.lesson, [])
  if (!ids.length) throw new Error('--lessons a,b 또는 --all을 주세요')
  return ids.map((id) => lessons.find((l) => l.id === id || l.id === `_parts/sample/${id}`) || (() => { throw new Error(`예시가 아니다: ${id} (있는 것: ${lessons.map((l) => l.id).join(', ')})`) })())
}

/** 4700~4719에서 빈 포트를 고른다 */
// TOOLS_PORTS=4540-4549처럼 범위를 넘기면 그 안에서 고른다. 동시에 도는 작업마다 정해 받은 포트를 지킬 때 쓴다. 없으면 4700~4719
const PORTS = (process.env.TOOLS_PORTS || '4700-4719').split('-').map(Number)
const freePort = async (taken = []) => {
  for (let p = PORTS[0]; p <= PORTS[1]; p++) {
    if (taken.includes(p)) continue
    const ok = await new Promise((r) => { const s = http.createServer(); s.once('error', () => r(false)); s.listen(p, '127.0.0.1', () => s.close(() => r(true))) })
    if (ok) return p
  }
  throw new Error(`${PORTS[0]}~${PORTS[1]}에 빈 포트가 없다`)
}

// ── 브라우저 ────────────────────────────────────────
/**
 * 늘 같은 그림이 나오게 하는 크로미움 옵션.
 * --num-raster-threads=1: 타일을 나눠 칠하는 순서가 달라 생기는 1~2픽셀 차이를 막는다.
 * --disable-threaded-animation: CSS 애니메이션(transform·opacity)을 합성기 스레드가 아니라 메인 스레드에서 돌린다.
 *   이것이 없으면 animation.finish()로 끝낸 뒤에도 합성기가 한두 프레임 전의 그림(반쯤 들어온 요소)을 내놓아,
 *   같은 DOM을 두 번 찍어도 다르게 나왔다(병렬로 돌릴 때 특히). 이 옵션을 켠 뒤로는 1,500여 번 다시 찍어도 차이가 0이었다.
 */
const launch = () => chromium.launch({ args: ['--num-raster-threads=1', '--disable-partial-raster', '--disable-lcd-text', '--font-render-hinting=none', '--hide-scrollbars', '--disable-threaded-animation', ...(process.env.XFLAGS ? process.env.XFLAGS.split(' ') : [])] })

const FIXED_TIME = Date.UTC(2026, 11, 1, 3, 0, 0)

/**
 * 컨텍스트 하나: 크기·언어·테마·동작 줄이기, 고정 난수(시드 1).
 * clock: true면 플레이와이트 가짜 시계를 건다(Date·setTimeout·requestAnimationFrame·performance.now가 우리가 돌릴 때만 간다).
 * 그러면 "450ms 뒤 필터 영역을 붙잡는 사각형을 뺀다" 같은 타이머 때문에 찍는 시각마다 그림이 달라지지 않는다.
 */
const newContext = async (browser, { width, height, lang = 'ko', theme = 'light', reduced = true, clock = true, dpr = 1 }) => {
  const [w, h] = height ? [width, height] : SIZES[width] || [width, 800]
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, reducedMotion: reduced ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US', timezoneId: 'Asia/Seoul', colorScheme: theme })
  await ctx.addInitScript(([lang, theme]) => {
    // 가짜 시계가 바꿔 놓아도 "한 프레임이 실제로 그려졌는지"를 기다릴 수 있도록 진짜 requestAnimationFrame을 남겨 둔다
    window.__realRAF = window.requestAnimationFrame.bind(window)
    try { localStorage.setItem('aisbs.settings', JSON.stringify({ lang, theme, track: null })) } catch {}
    let s = 1
    Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
  }, [lang, theme])
  if (clock) {
    await ctx.clock.install({ time: FIXED_TIME })
    // 시계를 멈춰 둔다: 우리가 runFor로 돌릴 때만 시간이 간다(멈추지 않으면 설치한 뒤에도 실제 속도로 흐른다)
    await ctx.clock.pauseAt(FIXED_TIME + 1000)
  }
  return ctx
}

/** 페이지 하나와 오류 모음(콘솔 오류·페이지 오류·실패한 요청), 진행 중인 요청 수 */
const newPage = async (ctx) => {
  const page = await ctx.newPage()
  const errors = []
  const net = { inflight: 0 }
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  page.on('request', () => net.inflight++)
  page.on('requestfinished', () => net.inflight--)
  page.on('requestfailed', (r) => { net.inflight--; errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`) })
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`) })
  return { page, errors, net }
}

/**
 * 다 멈춘 그림을 기다린다.
 * 1) 가짜 시계를 400ms씩 앞으로 돌린다. 앱의 타이머(나감 150, 겹침 250, 필터 영역 사각형 450, 들어옴 표시 등)가 차례로 다 돈다
 * 2) 어떤 글자가 어떤 순서로 처음 나왔는지에 그림이 영향받지 않도록 Pretendard 부분 글꼴을 모두 불러 둔다
 * 3) 남은 CSS 애니메이션·전환은 끝으로 보낸다(무한 반복은 0에서 멈춘다)
 * 4) 요청이 없고, 화면 상태(body HTML 해시, 문서 높이, 스크롤)가 두 번 연속 같으면 끝낸다
 */
const settle = async (page, net, { clock = true, scrollTop = true, maxRounds = 30 } = {}) => {
  let prev = null
  let same = 0
  for (let i = 0; i < maxRounds; i++) {
    // 가장 긴 타이머(한가할 때 미리 불러오기의 2초)를 넘기도록 처음에 2.5초를 한 번에 돌리고, 그다음은 400ms씩 돌린다
    if (clock) await page.clock.runFor(i === 0 ? 2500 : 400)
    const sig = await page.evaluate(async ({ scrollTop }) => {
      document.fonts.forEach((f) => { if (f.status === 'unloaded') f.load().catch(() => {}) })
      await document.fonts.ready
      // 끝내기 전에 본 움직임 중 무한 반복과 300ms 넘는 것을 적어 둔다(check.cjs가 동작 줄이기 확인에 쓴다)
      const seen = (window.__motionSeen = window.__motionSeen || new Set())
      for (const a of document.getAnimations()) {
        const t = a.effect?.getComputedTiming?.() ?? {}
        if (a.playState !== 'finished' && (t.iterations === Infinity || t.duration > 300)) seen.add(`${a.animationName || a.transitionProperty || 'anim'}${t.iterations === Infinity ? '(무한)' : `(${Math.round(t.duration)}ms)`}@${String(a.effect?.target?.getAttribute?.('class') ?? '').split(' ')[0]}`)
        try { a.finish() } catch { a.pause(); a.currentTime = 0 }
      }
      if (scrollTop) window.scrollTo(0, 0)
      const s = document.body.innerHTML
      let h = 0
      for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) | 0
      const loading = [...document.fonts].filter((f) => f.status === 'loading').length
      return `${h}:${s.length}:${document.documentElement.scrollHeight}:${window.scrollY}:${loading}:${!!document.querySelector('.stage-svg')}`
    }, { scrollTop })
    // 동적 import로 레슨 파일이 오고 리액트가 그릴 수 있도록 실제 시간도 조금 기다린다
    await page.waitForTimeout(20)
    const fontsLoading = sig.split(':')[4] !== '0'
    if (sig === prev && net.inflight === 0 && !fontsLoading) same++
    else same = 0
    if (same >= 1) return { rounds: i + 1, sig }
    prev = sig
  }
  return { rounds: maxRounds, sig: prev, unstable: true }
}

/** 레슨의 한 단계로 간다. 첫 번째는 주소로 열고, 그다음은 해시만 바꾼다(다시 불러오지 않아 빠르다) */
const goStep = async (page, { base, lesson, step, first }) => {
  const hash = `#/${lesson}/${step}`
  if (first) await page.goto(base + hash)
  else await page.evaluate((h) => { location.hash = h }, hash)
  await page.waitForSelector('.stage-svg', { timeout: 15000 })
}

/** 지금 단계의 조작(슬라이더·토글·고르기)과 바꿔 볼 값들 */
const controlVariants = (page) =>
  page.evaluate(() => {
    const slider = document.querySelector('.control-slider input[type=range]')
    if (slider) {
      const v = +slider.value, min = +slider.min, max = +slider.max
      return { kind: 'slider', id: slider.id, initial: v, values: [...new Set([min, max])].filter((x) => x !== v) }
    }
    const box = document.querySelector('.control-toggle input[type=checkbox]')
    if (box) return { kind: 'toggle', initial: box.checked, values: [!box.checked] }
    const radios = [...document.querySelectorAll('.control-choice input[type=radio]')]
    if (radios.length) return { kind: 'choice', initial: radios.find((r) => r.checked)?.value, values: radios.filter((r) => !r.checked).map((r) => r.value) }
    return null
  })

/** 리액트가 알아차리도록 이벤트를 보내며 조작 값을 바꾼다 */
const setControl = (page, kind, value) =>
  page.evaluate(({ kind, value }) => {
    if (kind === 'slider') {
      const el = document.querySelector('.control-slider input[type=range]')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(value))
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    } else if (kind === 'toggle') {
      const el = document.querySelector('.control-toggle input[type=checkbox]')
      if (el.checked !== value) el.click()
    } else {
      document.querySelector(`.control-choice input[type=radio][value="${CSS.escape(String(value))}"]`).click()
    }
    document.activeElement?.blur?.()
  }, { kind, value })

/**
 * 화면 높이만큼 스크롤하며 여러 장(타일)으로 페이지 전체를 찍는다.
 * fullPage(captureBeyondViewport)는 찍는 동안 창 크기를 잠깐 바꿔 resize 이벤트를 일으키므로 쓰지 않는다.
 * 그 이벤트가 나면 지표 줄이 가로로 넘치는지 다시 재고(tabindex, data-scroll-x), 무대가 다시 배치되며 들어오는 움직임(fade-in)이
 * 처음부터 다시 돈다. 그 순간을 찍으면 요소가 반투명하게 나온다. 앞선 비교에서 "다른 그림"은 대부분 이 때문에 생겼다.
 * 타일은 창 크기를 바꾸지 않는다. 고정된(fixed·sticky) 요소가 전체 페이지 그림에서처럼 맨 위에 한 번만 보이도록
 * 두 번째 타일부터는 숨긴다(자리는 그대로).
 * 결과: { width, height, tiles: [{ y, from, buf }] }. y: 스크롤 위치, from: 이 타일에서 쓰는 첫 줄(앞 타일과 겹치는 부분은 버린다)
 */
const cdpOf = new WeakMap()
const realFrames = (page, n = 2) => page.evaluate((n) => new Promise((r) => { const f = (k) => (k ? window.__realRAF(() => f(k - 1)) : r()); f(n) }), n)
const captureTiles = async (page, { masks = [] } = {}) => {
  let cdp = cdpOf.get(page)
  if (!cdp) { cdp = await page.context().newCDPSession(page); cdpOf.set(page, cdp) }
  const dims = await page.evaluate((masks) => {
    document.querySelectorAll('[data-shot-mask]').forEach((n) => n.remove())
    for (const sel of masks) for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue
      const d = document.createElement('div')
      d.dataset.shotMask = ''
      d.style.cssText = `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;background:#ff00ff;z-index:2147483647;pointer-events:none`
      document.body.appendChild(d)
    }
    const de = document.documentElement
    return { width: window.innerWidth, vh: window.innerHeight, height: Math.max(de.scrollHeight, de.clientHeight) }
  }, masks)
  const tiles = []
  let covered = 0
  for (let y = 0; covered < dims.height; ) {
    const top = Math.min(y, dims.height - dims.vh)
    await page.evaluate(({ top, hide }) => {
      window.scrollTo({ top, left: 0, behavior: 'instant' })
      if (hide) {
        for (const el of document.querySelectorAll('body *')) {
          const p = getComputedStyle(el).position
          if ((p === 'fixed' || p === 'sticky') && !el.hasAttribute('data-shot-mask')) { el.dataset.shotHidden = el.style.visibility || '-'; el.style.visibility = 'hidden' }
        }
      }
    }, { top, hide: y > 0 && tiles.length === 1 })
    // 마지막 상태가 실제로 합성기에 올라간 뒤에 찍는다(안 그러면 가끔 한 프레임 전 그림이 찍힌다)
    await realFrames(page, 2)
    const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
    tiles.push({ y: top, from: covered - top, buf: Buffer.from(r.data, 'base64') })
    covered = top + dims.vh
    y = covered
  }
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-shot-hidden]')) { el.style.visibility = el.dataset.shotHidden === '-' ? '' : el.dataset.shotHidden; delete el.dataset.shotHidden }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  })
  // 안에서 스크롤되는 칸(768 이상의 단계 글 칸 .explain, 넓은 화면의 옆 목록): 페이지 타일에는 보이는 부분만 들어간다.
  // 칸 안을 칸 높이만큼 스크롤하며 칸 영역만 찍어 따로 잇는다(가린 칸은 건너뛴다). 끝나면 스크롤을 되돌린다
  const scrollers = await page.evaluate((masks) => {
    const out = []
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el)
      if (!(cs.overflowY === 'auto' || cs.overflowY === 'scroll') || el.scrollHeight <= el.clientHeight + 1 || !el.clientHeight) continue
      if (masks.some((m) => el.closest(m))) continue
      const r = el.getBoundingClientRect()
      const x = r.left + el.clientLeft, y = r.top + el.clientTop
      if (x < 0 || y < 0 || x + el.clientWidth > innerWidth + 0.5 || y + el.clientHeight > innerHeight + 0.5) continue // 화면 밖으로 걸친 칸은 페이지 타일에서 찍는다
      el.dataset.shotScroller = String(out.length)
      out.push({ name: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`, x, y, w: el.clientWidth, h: el.clientHeight, sh: el.scrollHeight, top0: el.scrollTop })
    }
    return out
  }, masks)
  const scrolled = []
  for (const [i, sc] of scrollers.entries()) {
    const parts = []
    let covered = 0
    while (covered < sc.sh) {
      const top = Math.min(covered, sc.sh - sc.h)
      await page.evaluate(([i, top]) => { document.querySelector(`[data-shot-scroller="${i}"]`).scrollTop = top }, [i, top])
      await realFrames(page, 2)
      const r = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: sc.x, y: sc.y, width: sc.w, height: sc.h, scale: 1 } })
      parts.push({ y: top, from: covered - top, buf: Buffer.from(r.data, 'base64') })
      covered = top + sc.h
    }
    scrolled.push({ name: sc.name, width: Math.round(sc.w), height: sc.sh, tiles: parts })
  }
  await page.evaluate((list) => {
    for (const el of document.querySelectorAll('[data-shot-scroller]')) { el.scrollTop = list[+el.dataset.shotScroller].top0; delete el.dataset.shotScroller }
    document.querySelectorAll('[data-shot-mask]').forEach((n) => n.remove())
  }, scrollers)
  return { width: dims.width, height: dims.height, tiles, scrollers: scrolled }
}

/** 타일을 이어 한 장(PNG 객체)으로 만든다 */
const joinTiles = ({ width, height, tiles }) => {
  const out = new PNG({ width, height })
  for (const t of tiles) {
    const img = decode(t.buf)
    const rows = Math.min(img.height - t.from, height - (t.y + t.from))
    PNG.bitblt(img, out, 0, t.from, Math.min(img.width, width), rows, 0, t.y + t.from)
  }
  return out
}
/** 한 장의 PNG로 잇는다: 페이지 전체, 그 아래에 안에서 스크롤되는 칸의 전체 내용을 차례로 붙인다(회색 띠로 나눈다) */
const stitch = (shot) => {
  const page = joinTiles(shot)
  const extra = (shot.scrollers ?? []).map(joinTiles)
  if (!extra.length) return encode(page)
  const GAP = 16
  const width = Math.max(page.width, ...extra.map((e) => e.width))
  const out = new PNG({ width, height: page.height + extra.reduce((n, e) => n + GAP + e.height, 0) })
  for (let k = 0; k < out.data.length; k += 4) { out.data[k] = out.data[k + 1] = out.data[k + 2] = 136; out.data[k + 3] = 255 }
  PNG.bitblt(page, out, 0, 0, page.width, page.height, 0, 0)
  let y = page.height
  for (const e of extra) { y += GAP; PNG.bitblt(e, out, 0, 0, e.width, e.height, 0, y); y += e.height }
  return encode(out)
}

/** 한 장의 PNG로 찍는다(시트·확인용) */
const capture = async (page, opts = {}) => stitch(await captureTiles(page, opts))

/** 타일로 찍은 두 그림을 비교한다: 높이와 타일 바이트가 모두 같으면 0, 아니면 이어 붙여 픽셀을 센다 */
const compareShots = (a, b, opts) => {
  const same = (x, y) => x.width === y.width && x.height === y.height && x.tiles.length === y.tiles.length && x.tiles.every((t, i) => t.y === y.tiles[i].y && t.buf.equals(y.tiles[i].buf))
  const sa = a.scrollers ?? [], sb = b.scrollers ?? []
  if (same(a, b) && sa.length === sb.length && sa.every((x, i) => x.name === sb[i].name && same(x, sb[i]))) return { diff: 0, a: null, b: null }
  const pa = stitch(a), pb = stitch(b)
  return { ...comparePng(pa, pb, opts), a: pa, b: pb }
}

// ── PNG ─────────────────────────────────────────────
const decode = (buf) => PNG.sync.read(buf)
const encode = (png) => PNG.sync.write(png)

/**
 * 두 PNG를 비교한다. 바이트가 같으면 바로 0. 아니면 픽셀을 센다(RGB 중 하나라도 다르면 다른 픽셀).
 * tolerance: 채널 차이가 이 값 이하면 같은 것으로 본다(기본 0)
 */
const comparePng = (a, b, { tolerance = 0, makeDiff = true } = {}) => {
  if (a.equals(b)) return { diff: 0 }
  const A = decode(a), B = decode(b)
  if (A.width !== B.width || A.height !== B.height) return { diff: -1, size: `${A.width}x${A.height} vs ${B.width}x${B.height}`, image: makeDiff ? sideBySide(A, B) : null }
  let n = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1
  const out = makeDiff ? new PNG({ width: A.width, height: A.height }) : null
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]))
    const px = (i / 4) % A.width, py = Math.floor(i / 4 / A.width)
    if (d > tolerance) {
      n++
      if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py
      if (out) { out.data[i] = 255; out.data[i + 1] = 0; out.data[i + 2] = 0; out.data[i + 3] = 255 }
    } else if (out) {
      // 어디가 달라졌는지 알아볼 수 있도록 같은 픽셀은 B를 옅게(회색조 30%) 깐다
      const g = Math.round(0.3 * (B.data[i] * 0.3 + B.data[i + 1] * 0.59 + B.data[i + 2] * 0.11) + 0.7 * 255)
      out.data[i] = out.data[i + 1] = out.data[i + 2] = g; out.data[i + 3] = 255
    }
  }
  if (n === 0) return { diff: 0, belowTolerance: true }
  return { diff: n, box: { x0, y0, x1, y1 }, image: out ? encode(out) : null }
}

/** 크기가 다른 두 그림: 나란히 붙인다 */
const sideBySide = (A, B) => {
  const out = new PNG({ width: A.width + B.width + 8, height: Math.max(A.height, B.height) })
  out.data.fill(255)
  PNG.bitblt(A, out, 0, 0, A.width, A.height, 0, 0)
  PNG.bitblt(B, out, 0, 0, B.width, B.height, A.width + 8, 0)
  return encode(out)
}

/** 작업 여럿을 n개씩 동시에 돌린다 */
const pool = async (items, n, fn) => {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i], i) }
  }))
  return results
}

const pad = (n) => String(n).padStart(2, '0')
const secs = (t0) => ((Date.now() - t0) / 1000).toFixed(1) + 's'

/** 레슨 선택: --lessons a,b | --all | --lesson a */
const pickLessons = (args, lessons) => {
  if (args.all) return lessons
  const ids = list(args.lessons ?? args.lesson, [])
  if (!ids.length) throw new Error('--lessons a,b 또는 --all을 주세요')
  return ids.map((id) => lessons.find((l) => l.id === id) || (() => { throw new Error(`준비된 레슨이 아니다: ${id} (있는 것: ${lessons.map((l) => l.id).join(', ')})`) })())
}

module.exports = { serveDev, devLessons, pickDevLessons, capture, captureTiles, stitch, compareShots, realFrames, chromium, PNG, SIZES, ALL_WIDTHS, BASE_PATH, parseArgs, list, resolveBuild, readLessons, serve, freePort, launch, newContext, newPage, settle, goStep, controlVariants, setControl, comparePng, decode, encode, pool, pad, secs, pickLessons }
