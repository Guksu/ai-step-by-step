// 레슨 하나의 브라우저 확인(배치·글자 크기·이름·axe·콘솔 오류·동작 줄이기).
// node check.cjs <빌드> --lesson <id> [--quick] [--widths ..] [--langs ..] [--themes ..] [--no-axe] [--no-motion] [--workers 4] [--out 폴더] [--wait 1200]
//   --quick: 폭 320·390·1024·1440 × ko·en × 밝은 테마. 기본(전체): 8폭 × ko·en × 밝음·어두움.
//   ① 멈춘 그림(동작 줄이기를 켜고 가짜 시계를 끝까지 돌림): 단계마다(조작 값 포함) 넘침·최소 글자·무대 밖·겹침·화살촉·글 넘침·괄호 이름,
//     선 이름(가장 넓은 폭과 같은 배치 방식인데 빠진 것), axe, 무한 반복·긴 움직임(동작 줄이기에서), 움직이는 패킷
//   ② 움직이는 그림(보통 움직임, 실제 시간, 단계마다 --wait ms): 콘솔 오류·넘침·무대 밖·최소 글자
// 빌드: 작업 트리(dist/가 있는 곳) 또는 dist 폴더. 단계 수는 그 빌드의 modules.ts에서 읽는다.
// --dev: 작업 트리의 개발 서버(vite)로 예시 무대(#/_parts/sample/…)를 확인한다. --all 또는 --lessons chunks,doc(예시 id). 단계 수는 예시 목록에서 읽는다
const fs = require('fs')
const path = require('path')
const L = require('./lib.cjs')

const args = L.parseArgs(process.argv.slice(2))
if (!args._.length || !(args.lesson || args.lessons || args.all) || args.help) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 7).join('\n'))
  process.exit(args.help ? 0 : 1)
}
const quick = !!args.quick
const dev = !!args.dev
const build = dev ? { dist: `vite dev ${path.resolve(args._[0])}`, root: path.resolve(args._[0]) } : L.resolveBuild(args._[0])
let lessons = dev ? [] : L.pickLessons(args, L.readLessons(build.src))
const widths = L.list(args.widths, quick ? [320, 390, 1024, 1440] : L.ALL_WIDTHS).map(Number)
const langs = L.list(args.langs, ['ko', 'en'])
const themes = L.list(args.themes, quick ? ['light'] : ['light', 'dark'])
const motionWidths = L.list(args['motion-widths'], quick ? [390, 1440] : widths).map(Number)
const motionLangs = quick ? ['ko'] : langs
const workers = +(args.workers ?? 4)
const WAIT = +(args.wait ?? 1200)
const axePath = [build.root && path.join(build.root, 'node_modules', 'axe-core', 'axe.min.js'), path.join(__dirname, '..', 'tools-wt', 'node_modules', 'axe-core', 'axe.min.js')].find((p) => p && fs.existsSync(p))
const AXE = !args['no-axe'] && axePath ? fs.readFileSync(axePath, 'utf8') : null

// ── 재기(앞선 레슨 확인 스크립트 check12를 일반화한 것) ───────────────
const measure = (page) =>
  page.evaluate(() => {
    const doc = document.documentElement
    const svg = document.querySelector('.stage-svg')
    const sr = svg.getBoundingClientRect()
    let minFont = Infinity
    for (const t of svg.querySelectorAll('text')) if (t.textContent.trim()) minFont = Math.min(minFont, parseFloat(getComputedStyle(t).fontSize))
    // 무대 밖 HTML 글자(단계 글·지표·조작)의 최소 크기
    let minFontPage = Infinity
    const walker = document.createTreeWalker(document.querySelector('.app') || document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement
      if (!n.textContent.trim() || !el || el.closest('svg') || el.closest('.sr-only, [hidden]')) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.display === 'none' || !el.getClientRects().length) continue
      minFontPage = Math.min(minFontPage, parseFloat(cs.fontSize))
    }
    const outside = []
    for (const el of svg.querySelectorAll('.thing:not(.is-exiting), .card, .pill, .link, .mark, .stack-label')) {
      if (el.closest('.is-exiting')) continue
      const r = el.getBoundingClientRect()
      if (r.width && (r.left < sr.left - 1 || r.right > sr.right + 1 || r.top < sr.top - 1 || r.bottom > sr.bottom + 1)) outside.push(el.dataset?.entity || el.dataset?.link || el.textContent.slice(0, 16) || el.className.baseVal)
    }
    const flats = [...svg.querySelectorAll('.layer-cards > .card, .layer-pills > g')]
      .filter((g) => !g.closest('.is-exiting') && !g.querySelector('.is-exiting'))
      .map((g) => ({ g, id: g.dataset.entity || g.dataset.legend || (g.dataset.mark ? 'mark:' + g.dataset.mark : g.dataset.pill ? 'pill:' + g.dataset.pill : 'label:' + g.dataset.label), r: (g.querySelector('rect') || g).getBoundingClientRect() }))
    const overlaps = new Set()
    for (const f of flats) {
      for (let i = 1; i < 6; i++) for (let j = 1; j < 4; j++) {
        const x = f.r.left + (f.r.width * i) / 6
        const y = f.r.top + (f.r.height * j) / 4
        for (const el of document.elementsFromPoint(x, y)) {
          if (!svg.contains(el) || el.closest('.stack-slab.is-off') || el.closest('.stage-packets')) continue
          // 바닥 영역(N6)은 몸이 아니므로 그 안에 선 물건의 라벨이 영역 위에 놓이는 것이 정상이다
          const thing = el.closest('.thing:not(.kind-zone)')
          if (thing && !thing.classList.contains('is-ghost') && !el.closest('.thing-crossfade') && !el.closest('.stack-bracket')) overlaps.add(`${f.id}×${thing.dataset.entity}`)
          if (el.closest('.stack-bracket')) overlaps.add(`${f.id}×bracket`)
          const other = flats.find((o) => o !== f && o.g.contains(el))
          if (other) overlaps.add([f.id, other.id].sort().join('×'))
        }
      }
    }
    const bracketCovered = []
    const labels = [...svg.querySelectorAll('.stack-label')].filter((t) => !t.closest('.is-exiting'))
    for (const t of labels) {
      const ctm = t.getScreenCTM()
      for (let i = 0; i < t.getNumberOfChars(); i++) {
        if (!t.textContent[i].trim()) continue
        const e = t.getExtentOfChar(i)
        const p = new DOMPoint(e.x + e.width / 2, e.y + e.height / 2).matrixTransform(ctm)
        const hit = document.elementsFromPoint(p.x, p.y).find((el) => svg.contains(el) && el !== svg && !el.closest('.stack-slab.is-off') && !el.closest('.stage-packets'))
        if (hit && hit !== t && !t.contains(hit)) { bracketCovered.push(`${t.textContent} by ${hit.getAttribute('class')}`); break }
      }
    }
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i].getBoundingClientRect(), b = labels[j].getBoundingClientRect()
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) bracketCovered.push(`${labels[i].textContent}×${labels[j].textContent}`)
    }
    const heads = []
    for (const link of svg.querySelectorAll('.link:not(.is-exiting)')) {
      const head = link.querySelector('.link-head')
      if (!head) continue
      const m = /translate\(([-\d.]+) ([-\d.]+)\) rotate\(([-\d.]+)\)/.exec(head.getAttribute('transform') || '')
      if (!m) continue
      const a = (+m[3] * Math.PI) / 180
      const x = sr.left + +m[1] - Math.cos(a) * 5
      const y = sr.top + +m[2] - Math.sin(a) * 5
      const top = document.elementsFromPoint(x, y).find((el) => (svg.contains(el) && el !== svg && !el.closest('defs') && !el.closest('.stage-packets') && el.tagName !== 'rect') || (svg.contains(el) && el.closest('.card,.pill')))
      const ok = top && (top === head || top.closest('.link') === link)
      heads.push({ link: link.dataset.link, ok, visible: +link.dataset.visible, top: top ? top.getAttribute('class') : null })
    }
    const spill = []
    for (const card of svg.querySelectorAll('.layer-cards > .card, .layer-pills > g')) {
      if (card.querySelector('.is-exiting')) continue
      const face = card.querySelector('rect')
      if (!face) continue
      const fr = face.getBoundingClientRect()
      for (const t of card.querySelectorAll('text')) {
        const r = t.getBoundingClientRect()
        if (r.width && (r.left < fr.left - 1 || r.right > fr.right + 1 || r.bottom > fr.bottom + 1)) spill.push(`${card.dataset.entity || card.dataset.legend || card.dataset.label || card.dataset.pill || card.dataset.mark}:${t.textContent.slice(0, 16)}`)
      }
    }
    const labelIds = [...svg.querySelectorAll('.layer-pills > g[data-label]')].filter((g) => !g.closest('.is-exiting')).map((g) => g.dataset.label)
    return {
      overflowX: doc.scrollWidth - doc.clientWidth,
      minFont, minFontPage, outside, overlaps: [...overlaps], spill, bracketCovered,
      hidden: heads.filter((h) => !h.ok).map((h) => `${h.link}:${h.top}`),
      lowVisible: heads.filter((h) => h.visible < 0.6).map((h) => `${h.link}:${h.visible}`),
      labelIds, mode: svg.dataset.mode, fit: svg.dataset.fit,
      movingPackets: document.querySelectorAll('.packet:not(.is-static)').length,
    }
  })

/** 동작 줄이기에서 보인 움직임(settle이 끝내기 전에 적어 둔 것)을 읽고 비운다 */
const motionSeen = (page) => page.evaluate(() => { const s = [...(window.__motionSeen || [])]; window.__motionSeen = new Set(); return s })

/** axe를 돌린다. 가짜 시계가 멈춰 있으면 axe의 타이머가 돌지 않으므로, 도는 동안 시계를 조금씩 앞으로 보낸다 */
const runAxe = async (page) => {
  await page.addScriptTag({ content: AXE })
  let done = false
  const p = page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`)
  }).finally(() => { done = true })
  while (!done) { await page.clock.runFor(50).catch(() => {}); await page.waitForTimeout(10) }
  return p
}

;(async () => {
  const t0 = Date.now()
  const port = await L.freePort()
  const server = dev ? await L.serveDev(build.root, port) : await L.serve(build.dist, port)
  const browser = await L.launch()
  if (dev) lessons = L.pickDevLessons(args, await L.devLessons(browser, server.url))
  const out = path.resolve(args.out ?? path.join(__dirname, 'out', `check-${dev ? 'parts' : lessons.map((l) => l.id).join('+')}-${quick ? 'quick' : 'full'}`))
  fs.mkdirSync(out, { recursive: true })
  const report = { build: build.dist, quick, lessons: lessons.map((l) => l.id), matrix: [], motion: [] }

  // ① 멈춘 그림
  const tasks = []
  for (const lesson of lessons) for (const w of widths) for (const lang of langs) for (const theme of themes) tasks.push({ lesson, w, lang, theme })
  await L.pool(tasks, workers, async ({ lesson, w, lang, theme }) => {
    const ctx = await L.newContext(browser, { width: w, lang, theme })
    const { page, errors, net } = await L.newPage(ctx)
    const row = { lesson: lesson.id, width: w, lang, theme, steps: {}, problems: [], axe: [], errors }
    const take = async (tag) => {
      await L.settle(page, net)
      const moving = await motionSeen(page)
      const m = await measure(page)
      row.steps[tag] = { mode: m.mode, labels: m.labelIds, overflowX: m.overflowX, minFont: m.minFont, minFontPage: m.minFontPage }
      const P = (kind, list) => { for (const x of list) row.problems.push(`${tag} ${kind} ${x}`) }
      if (m.overflowX > 0) P('가로넘침', [`${m.overflowX}px`])
      P('무대밖', m.outside); P('겹침', m.overlaps); P('화살촉가림', m.hidden); P('화살촉흐림', m.lowVisible); P('글넘침', m.spill); P('괄호이름', m.bracketCovered)
      if (m.movingPackets) P('동작줄이기-움직이는패킷', [m.movingPackets])
      P('동작줄이기-움직임', [...new Set(moving)])
      return m
    }
    try {
      for (let s = 1; s <= lesson.steps; s++) {
        await L.goStep(page, { base: server.url, lesson: lesson.id, step: s, first: s === 1 })
        await take(`s${s}`)
        if (AXE) { const v = await runAxe(page); if (v.length) row.axe.push(`s${s}: ${v.join('; ')}`) }
        const cv = await L.controlVariants(page)
        if (cv) for (const v of cv.values) { await L.setControl(page, cv.kind, v); await take(`s${s}~${v}`) }
      }
    } catch (e) {
      row.problems.push(`실행 오류: ${e.message.split('\n')[0]}`)
    }
    row.minFont = Math.min(...Object.values(row.steps).map((x) => x.minFont))
    row.minFontPage = Math.min(...Object.values(row.steps).map((x) => x.minFontPage))
    row.overflowX = Math.max(0, ...Object.values(row.steps).map((x) => x.overflowX))
    report.matrix.push(row)
    console.log(`${lesson.id} ${w} ${lang} ${theme}: 넘침 ${row.overflowX} · 글자 ${row.minFont}/${row.minFontPage} · 문제 ${row.problems.length} · axe ${row.axe.length} · 오류 ${errors.length}${row.problems.length ? ': ' + row.problems.slice(0, 3).join(' | ') : ''}`)
    await ctx.close()
  })

  // 선 이름: 같은 레슨·언어·테마에서 가장 넓은 폭과 배치 방식(mode)이 같은데 빠진 이름
  for (const row of report.matrix) {
    const ref = report.matrix.filter((r) => r.lesson === row.lesson && r.lang === row.lang && r.theme === row.theme).sort((a, b) => b.width - a.width)[0]
    if (ref === row) continue
    for (const [tag, st] of Object.entries(row.steps)) {
      const rs = ref.steps[tag]
      if (!rs || rs.mode !== st.mode) continue
      const miss = rs.labels.filter((id) => !st.labels.includes(id))
      if (miss.length) (row.notes = row.notes || []).push(`${tag} 선 이름 ${miss.join(',')} 없음 (${ref.width}에는 있음, 같은 배치 ${st.mode})`)
    }
  }

  // ② 움직이는 그림
  if (!args['no-motion']) {
    const mt = []
    for (const lesson of lessons) for (const w of motionWidths) for (const lang of motionLangs) mt.push({ lesson, w, lang })
    await L.pool(mt, workers, async ({ lesson, w, lang }) => {
      const ctx = await L.newContext(browser, { width: w, lang, theme: 'light', reduced: false, clock: false })
      const { page, errors } = await L.newPage(ctx)
      const row = { lesson: lesson.id, width: w, lang, problems: [], errors }
      try {
        for (let s = 1; s <= lesson.steps; s++) {
          await L.goStep(page, { base: server.url, lesson: lesson.id, step: s, first: s === 1 })
          await page.waitForTimeout(WAIT)
          const m = await measure(page)
          if (m.overflowX > 0) row.problems.push(`s${s} 가로넘침 ${m.overflowX}px`)
          for (const o of m.outside) row.problems.push(`s${s} 무대밖 ${o}`)
          row.minFont = Math.min(row.minFont ?? Infinity, m.minFont)
        }
      } catch (e) { row.problems.push(`실행 오류: ${e.message.split('\n')[0]}`) }
      report.motion.push(row)
      console.log(`[움직임] ${lesson.id} ${w} ${lang}: 문제 ${row.problems.length} · 오류 ${errors.length}${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`)
      await ctx.close()
    })
  }

  await browser.close(); await server.close()
  report.took = L.secs(t0)
  const sortRows = (rs) => rs.sort((a, b) => (a.lesson + a.width + a.lang + (a.theme ?? '')).localeCompare(b.lesson + b.width + b.lang + (b.theme ?? ''), undefined, { numeric: true }))
  sortRows(report.matrix); sortRows(report.motion)
  const bad = report.matrix.filter((r) => r.problems.length || r.axe.length || r.errors.length).length + report.motion.filter((r) => r.problems.length || r.errors.length).length
  const md = [
    `# 브라우저 확인: ${report.lessons.join(', ')} (${quick ? '빠른' : '전체'})`,
    ``,
    `- 빌드: ${build.dist}`,
    `- 멈춘 그림: 폭 ${widths.join('·')} × ${langs.join('·')} × ${themes.join('·')} (동작 줄이기, 조작 값 포함)${AXE ? ' + axe' : ''}`,
    `- 움직이는 그림: ${args['no-motion'] ? '건너뜀' : `폭 ${motionWidths.join('·')} × ${motionLangs.join('·')} × 밝음, 단계마다 ${WAIT}ms`}`,
    `- 걸린 시간 ${report.took}, 문제가 있는 줄 ${bad}개`,
    ``,
    `| 레슨 | 폭 | 언어 | 테마 | 가로 넘침 | 최소 글자(그림/글) | 문제 | axe | 콘솔 오류 |`,
    `|---|---|---|---|---|---|---|---|---|`,
    ...report.matrix.map((r) => `| ${r.lesson} | ${r.width} | ${r.lang} | ${r.theme} | ${r.overflowX} | ${r.minFont}/${r.minFontPage} | ${r.problems.length} | ${r.axe.length} | ${r.errors.length} |`),
    ``,
    ...(report.motion.length ? ['| 움직임: 레슨 | 폭 | 언어 | 문제 | 콘솔 오류 |', '|---|---|---|---|---|', ...report.motion.map((r) => `| ${r.lesson} | ${r.width} | ${r.lang} | ${r.problems.length} | ${r.errors.length} |`), ''] : []),
    `## 자세히`,
    ``,
    `(참고) 선 이름: 가장 넓은 폭과 같은 배치 방식인데 이름 라벨이 없는 선. 자리가 모자라 일부러 빼는 경우가 많아 실패로 세지 않는다. 꼭 있어야 하는 이름인지 보고 판단한다.`,
    ``,
    ...[...report.matrix, ...report.motion]
      .filter((r) => r.problems.length || r.axe?.length || r.errors.length || r.notes?.length).flatMap((r) => [
      `### ${r.lesson} ${r.width} ${r.lang} ${r.theme ?? '(움직임)'}`,
      ...r.problems.map((p) => `- ${p}`),
      ...(r.notes ?? []).map((p) => `- (참고) ${p}`),
      ...(r.axe ?? []).map((p) => `- axe ${p}`),
      ...[...new Set(r.errors)].map((p) => `- 오류 ${p}`),
    ]),
  ].join('\n')
  fs.writeFileSync(path.join(out, 'report.md'), md + '\n')
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1))
  console.log(`\n${quick ? '빠른' : '전체'} 확인 끝: ${report.took}, 문제가 있는 줄 ${bad}개\n보고서: ${path.join(out, 'report.md')}`)
  process.exit(bad ? 2 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
