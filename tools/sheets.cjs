// 콘택트 시트: 레슨 하나의 모든 단계(조작 값 포함)를 한 장에 모은다. 긴 변 8000px 미만의 -small도 함께 만든다.
// node sheets.cjs <빌드> --lesson <id> [--width 390] [--lang ko] [--theme light] [--dpr 1] [--cols 자동]
//   [--region view|stage|page] [--no-controls] [--motion [--wait 10000]] [--out 폴더]
//   [--frames 3:4 [--every 500] [--span 8000]]   단계 3 → 4로 넘길 때의 움직임 프레임 시트(0:1은 첫 화면에서 1단계로 들어올 때)
// 기본은 멈춘 그림이다. 동작 줄이기를 켜고 가짜 시계를 끝까지 돌리므로 기다리지 않아 빠르고 매번 같다.
// --motion: 보통 움직임으로 단계마다 --wait ms 기다린 그림(패킷이 흐르는 중, 말풍선이 차는 중).
// region view: 좁은 폭은 무대 머리가 위에 오게 스크롤한 화면, 넓은 폭은 옆 목록을 뺀 화면. stage: 무대만. page: 페이지 전체.
// --dev: 작업 트리의 개발 서버로 예시 무대(#/_parts/sample/…)를 찍는다. --all이면 모든 예시의 모든 단계를 한 장에 모은다(칸 이름 "예시 단계").
//   예시 무대에는 무대 머리가 없어 --region stage를 쓴다(기본도 stage)
const fs = require('fs')
const path = require('path')
const L = require('./lib.cjs')

const args = L.parseArgs(process.argv.slice(2))
if (!args._.length || !(args.lesson || args.lessons || args.all) || args.help) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 9).join('\n'))
  process.exit(args.help ? 0 : 1)
}
const dev = !!args.dev
const build = dev ? { root: path.resolve(args._[0]) } : L.resolveBuild(args._[0])
let lessons = dev ? [] : L.pickLessons(args, L.readLessons(build.src)).slice(0, 1)
let lesson = lessons[0]
const width = +(args.width ?? 390)
const lang = args.lang ?? 'ko'
const theme = args.theme ?? 'light'
const dpr = +(args.dpr ?? 1)
const region = args.region ?? (dev ? 'stage' : 'view')
const motion = !!args.motion
const WAIT = +(args.wait ?? 10000)
const out = path.resolve(args.out ?? path.join(__dirname, 'out', `sheets-${dev ? 'parts' : lesson.id}`))
fs.mkdirSync(out, { recursive: true })
const SMALL_MAX = 7990

/** 지금 화면에서 찍을 영역(CSS px, 문서 기준). view: 좁으면 무대 머리 64px 위부터 한 화면, 넓으면 옆 목록 오른쪽 */
const regionClip = async (page) =>
  page.evaluate((region) => {
    const vw = innerWidth, vh = innerHeight
    if (region === 'stage') {
      const r = document.querySelector('.stage').getBoundingClientRect()
      return { scroll: Math.max(0, r.top + scrollY - 8), rect: { x: r.left, y: r.top + scrollY, width: r.width, height: r.height } }
    }
    const side = document.querySelector('.sidebar')
    const sr = side && side.getBoundingClientRect()
    const left = sr && sr.width && getComputedStyle(side).display !== 'none' && sr.right < vw * 0.5 ? Math.round(sr.right) : 0
    if (vw < 1024) {
      const head = document.querySelector('.stage-head')
      const top = Math.max(0, Math.round(head.getBoundingClientRect().top + scrollY - 64))
      return { scroll: top, rect: { x: 0, y: top, width: vw, height: vh } }
    }
    return { scroll: 0, rect: { x: left, y: 0, width: vw - left, height: vh } }
  }, region)

/** 한 칸 찍기 */
const shootCell = async (page, net, cdp) => {
  if (!motion) await L.settle(page, net)
  if (region === 'page') return L.capture(page)
  const { scroll, rect } = await regionClip(page)
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), scroll)
  if (!motion) await L.settle(page, net, { scrollTop: false })
  await L.realFrames(page, 2)
  // clip 없이 찍는 것이 가장 믿을 만하므로 화면 전체를 찍고 필요한 부분을 잘라 낸다. 좌표는 문서 기준에서 지금 스크롤 기준으로 바꾼다
  const { sy, vh } = await page.evaluate(() => ({ sy: scrollY, vh: innerHeight }))
  // 플레이와이트의 화면 찍기(창 크기를 바꾸지 않는 보통 찍기). CDP를 바로 부르면 dpr 2에서도 CSS 크기로 나온다
  const full = L.decode(await page.screenshot({ animations: 'disabled', caret: 'hide' }))
  const x = Math.round(rect.x * dpr), y = Math.max(0, Math.round((rect.y - sy) * dpr))
  const w = Math.min(full.width - x, Math.round(rect.width * dpr)), h = Math.min(full.height - y, Math.round(Math.min(rect.height, vh) * dpr))
  const cut = new L.PNG({ width: w, height: h })
  L.PNG.bitblt(full, cut, x, y, w, h, 0, 0)
  return L.encode(cut)
}

/** 칸마다 라벨을 단 격자 한 장 + 긴 변 SMALL_MAX 이하의 -small */
const montage = async (browser, file, cells, cols) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: dpr })
  await page.setContent(`<body style="margin:0;background:#888"><div id=g style="display:grid;grid-template-columns:repeat(${cols},auto);gap:8px;padding:8px;width:max-content;background:#888">${cells.map((c, i) => `<div style="position:relative"><img id=i${i} style="display:block;width:${c.w}px;height:${c.h}px"><b style="position:absolute;left:6px;top:4px;background:#000;color:#fff;font:bold ${Math.max(14, Math.round(c.w / 16))}px sans-serif;padding:2px 8px">${c.label}</b></div>`).join('')}</div></body>`)
  // HTML이 너무 길어지지 않도록 그림은 하나씩 넣는다
  for (const [i, c] of cells.entries()) await page.evaluate(([i, src]) => new Promise((r) => { const im = document.getElementById('i' + i); im.onload = r; im.src = src }), [i, `data:image/png;base64,${c.buf.toString('base64')}`])
  const box = await page.locator('#g').boundingBox()
  fs.writeFileSync(file, await page.locator('#g').screenshot())
  const scale = Math.min(1, SMALL_MAX / (Math.max(box.width, box.height) * dpr))
  const small = file.replace(/\.png$/, '-small.png')
  await page.evaluate((s) => { document.getElementById('g').style.zoom = s }, scale)
  fs.writeFileSync(small, await page.locator('#g').screenshot())
  await page.close()
  return { file, small, size: `${Math.round(box.width * dpr)}x${Math.round(box.height * dpr)}`, smallSize: `${Math.round(box.width * scale * dpr)}x${Math.round(box.height * scale * dpr)}` }
}

;(async () => {
  const t0 = Date.now()
  const port = await L.freePort()
  const server = dev ? await L.serveDev(build.root, port) : await L.serve(build.dist, port)
  const browser = await L.launch()
  if (dev) {
    lessons = L.pickDevLessons(args, await L.devLessons(browser, server.url))
    lesson = lessons[0]
  }
  const sizeOf = (buf) => { const p = L.decode(buf); return { w: p.width / dpr, h: p.height / dpr } }
  try {
    if (args.frames) {
      // ── 움직임 프레임 시트 ──
      const [from, to] = String(args.frames).split(':').map(Number)
      const every = +(args.every ?? 500), span = +(args.span ?? 8000)
      const ctx = await L.newContext(browser, { width, lang, theme, reduced: false, clock: false, dpr })
      const { page, errors } = await L.newPage(ctx)
      if (from > 0) {
        await L.goStep(page, { base: server.url, lesson: lesson.id, step: from, first: true })
        await page.waitForTimeout(+(args.before ?? 9500)) // 앞 단계의 흐름이 다 끝난 뒤에 넘긴다
      } else {
        await page.goto(server.url + '#/')
        await page.waitForTimeout(800)
      }
      await page.evaluate(() => document.activeElement?.blur?.())
      if (from > 0) { const { scroll } = await regionClip(page); await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), scroll) }
      const cdp = await ctx.newCDPSession(page)
      const frames = []
      cdp.on('Page.screencastFrame', async (f) => { frames.push({ t: f.metadata.timestamp, data: f.data }); try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }) } catch {} })
      await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
      await page.waitForTimeout(300)
      const t1 = Date.now() / 1000
      if (from === 0) await page.evaluate((h) => { location.hash = h }, `#/${lesson.id}/${to}`)
      else await page.evaluate((h) => { location.hash = h }, `#/${lesson.id}/${to}`)
      await page.waitForTimeout(span + 400)
      await cdp.send('Page.stopScreencast')
      const cells = []
      for (let ms = 0; ms <= span; ms += every) {
        const before = frames.filter((f) => f.t <= t1 + ms / 1000)
        const f = before.length ? before[before.length - 1] : frames[0]
        const buf = Buffer.from(f.data, 'base64')
        cells.push({ label: `${ms}ms`, buf, ...sizeOf(buf) })
      }
      const file = path.join(out, `frames-${lesson.id}-${from}to${to}-${width}-${lang}-${theme}.png`)
      const r = await montage(browser, file, cells, args.cols ? +args.cols : width >= 1000 ? 4 : 6)
      console.log(`프레임 ${frames.length}개에서 ${cells.length}칸: ${r.file} (${r.size})\n작은 그림: ${r.small} (${r.smallSize})${errors.length ? '\n오류: ' + errors.join(' | ') : ''}`)
      await ctx.close()
    } else {
      // ── 콘택트 시트 ──
      const ctx = await L.newContext(browser, { width, lang, theme, reduced: !motion, clock: !motion, dpr })
      const { page, errors, net } = await L.newPage(ctx)
      const cdp = await ctx.newCDPSession(page)
      const cells = []
      let first = true
      for (const one of lessons) for (let s = 1; s <= one.steps; s++) {
        await L.goStep(page, { base: server.url, lesson: one.id, step: s, first })
        first = false
        if (motion) await page.waitForTimeout(WAIT)
        let buf = await shootCell(page, net, cdp)
        const name = lessons.length > 1 ? `${one.id.replace(/^_parts\/sample\//, '')} ${s}` : String(s)
        cells.push({ label: name, buf, ...sizeOf(buf) })
        if (args['no-controls']) continue
        const cv = await L.controlVariants(page)
        if (!cv) continue
        for (const v of cv.values) {
          await L.setControl(page, cv.kind, v)
          if (motion) await page.waitForTimeout(WAIT)
          buf = await shootCell(page, net, cdp)
          cells.push({ label: `${s}~${v}`, buf, ...sizeOf(buf) })
        }
        // 같은 단계를 다시 볼 일은 없지만, 상태를 남기지 않도록 다음 단계로 가기 전에 처음 값으로 되돌린다
        await L.setControl(page, cv.kind, cv.initial)
      }
      const cols = args.cols ? +args.cols : width >= 1000 ? 4 : region === 'page' ? 6 : 5
      const file = path.join(out, `contact-${dev ? (lessons.length > 1 ? 'parts' : lesson.id.replace(/\//g, '-')) : lesson.id}-${width}-${lang}-${theme}${motion ? '-motion' : ''}${region !== 'view' ? '-' + region : ''}.png`)
      const r = await montage(browser, file, cells, cols)
      console.log(`${cells.length}칸: ${r.file} (${r.size})\n작은 그림: ${r.small} (${r.smallSize})${errors.length ? '\n오류: ' + errors.join(' | ') : ''}`)
      await ctx.close()
    }
  } finally {
    await browser.close(); await server.close()
  }
  console.log(`걸린 시간 ${L.secs(t0)}`)
})().catch((e) => { console.error(e); process.exit(1) })
