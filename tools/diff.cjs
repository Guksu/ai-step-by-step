// 두 빌드의 픽셀 비교. 결과가 늘 같으므로 같은 빌드끼리 비교하면 다른 그림이 0장이어야 한다.
// node diff.cjs <A> <B> (--all | --lessons a,b) [--widths 320,1440] [--langs ko,en] [--themes light,dark]
//   [--mask .sidebar] [--no-controls] [--workers 4] [--out 폴더] [--tolerance 0]
// A·B: 작업 트리(dist/가 있는 곳) 또는 dist 폴더. 레슨 목록·단계 수는 B의 modules.ts에서 읽는다(없으면 A).
const fs = require('fs')
const path = require('path')
const L = require('./lib.cjs')

const args = L.parseArgs(process.argv.slice(2))
if (args._.length < 2 || args.help) {
  console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 5).join('\n'))
  process.exit(args.help ? 0 : 1)
}

;(async () => {
  const t0 = Date.now()
  const A = L.resolveBuild(args._[0]), B = L.resolveBuild(args._[1])
  const lessonsB = B.src ? L.readLessons(B.src) : [], lessonsA = A.src ? L.readLessons(A.src) : []
  // 두 빌드 모두에 있는 레슨만 비교한다. 한쪽에만 있거나 단계 수가 다르면 보고서에 적는다(새 레슨은 check.cjs로 확인한다)
  const inA = new Map(lessonsA.map((l) => [l.id, l.steps]))
  const both = (lessonsB.length ? lessonsB : lessonsA).filter((l) => !lessonsA.length || inA.has(l.id))
  const onlyOne = [...lessonsA.filter((l) => !lessonsB.some((b) => b.id === l.id)).map((l) => `${l.id}(A에만)`), ...lessonsB.filter((l) => lessonsA.length && !inA.has(l.id)).map((l) => `${l.id}(B에만)`)]
  const stepNotes = both.filter((l) => inA.has(l.id) && inA.get(l.id) !== l.steps).map((l) => `${l.id}: 단계 수 A ${inA.get(l.id)} · B ${l.steps}, 적은 쪽까지만 비교한다`)
  const lessons = L.pickLessons(args, both.map((l) => ({ id: l.id, steps: Math.min(l.steps, inA.get(l.id) ?? l.steps) })))
  const widths = L.list(args.widths, L.ALL_WIDTHS).map(Number)
  const langs = L.list(args.langs, ['ko', 'en'])
  const themes = L.list(args.themes, ['light', 'dark'])
  const masks = args.mask === false || args['no-mask'] ? [] : L.list(args.mask, [])
  const controls = !args['no-controls']
  const tolerance = +(args.tolerance ?? 0)
  const workers = +(args.workers ?? 4)
  const out = path.resolve(args.out ?? path.join(__dirname, 'out', `diff-${new Date().toISOString().replace(/[:.]/g, '-')}`))
  fs.mkdirSync(out, { recursive: true })

  const pA = await L.freePort(), sA = await L.serve(A.dist, pA)
  const pB = await L.freePort([pA]), sB = await L.serve(B.dist, pB)
  const browser = await L.launch()

  const tasks = []
  for (const w of widths) for (const lang of langs) for (const theme of themes) for (const lesson of lessons) tasks.push({ w, lang, theme, lesson })

  const rows = []
  let shots = 0, unstable = 0, done = 0
  const settleAndShot = async (side) => {
    const st = await L.settle(side.page, side.net)
    if (st.unstable) unstable++
    return L.captureTiles(side.page, { masks })
  }
  const shoot = async (side, { first, step }) => {
    await L.goStep(side.page, { base: side.base, lesson: side.lesson, step, first })
    return settleAndShot(side)
  }

  await L.pool(tasks, workers, async ({ w, lang, theme, lesson }) => {
    const mk = async (base) => {
      const ctx = await L.newContext(browser, { width: w, lang, theme })
      const { page, errors, net } = await L.newPage(ctx)
      return { ctx, page, errors, net, base, lesson: lesson.id }
    }
    const a = await mk(sA.url), b = await mk(sB.url)
    const record = async (tag, step, pa, pb) => {
      shots++
      const r = L.compareShots(pa, pb, { tolerance })
      if (r.diff !== 0) {
        pa = r.a; pb = r.b
        const name = `${lesson.id}-${tag}-${w}-${lang}-${theme}`
        fs.writeFileSync(path.join(out, `${name}-a.png`), pa)
        fs.writeFileSync(path.join(out, `${name}-b.png`), pb)
        if (r.image) fs.writeFileSync(path.join(out, `${name}-diff.png`), r.image)
        rows.push({ lesson: lesson.id, step: tag, width: w, lang, theme, pixels: r.diff, size: r.size, box: r.box, files: name })
        console.log(`DIFF ${lesson.id} ${tag} ${w} ${lang} ${theme} ${r.diff === -1 ? r.size : r.diff + 'px'}${r.box ? ` @x${r.box.x0}-${r.box.x1},y${r.box.y0}-${r.box.y1}` : ''}`)
      }
    }
    try {
      for (let s = 1; s <= lesson.steps; s++) {
        const [pa, pb] = await Promise.all([shoot(a, { first: s === 1, step: s }), shoot(b, { first: s === 1, step: s })])
        await record(`s${s}`, s, pa, pb)
        if (!controls) continue
        const [va, vb] = await Promise.all([L.controlVariants(a.page), L.controlVariants(b.page)])
        const cv = va || vb
        if (!cv) continue
        if (!va || !vb || va.kind !== vb.kind) { rows.push({ lesson: lesson.id, step: `s${s}`, width: w, lang, theme, pixels: 'control', note: `조작이 다르다: A=${va?.kind} B=${vb?.kind}` }); continue }
        for (const v of [...new Set([...va.values, ...vb.values])]) {
          await Promise.all([L.setControl(a.page, va.kind, v), L.setControl(b.page, vb.kind, v)])
          const [qa, qb] = await Promise.all([settleAndShot(a), settleAndShot(b)])
          await record(`s${s}~${v}`, s, qa, qb)
        }
      }
    } catch (e) {
      rows.push({ lesson: lesson.id, step: '-', width: w, lang, theme, pixels: 'error', note: `실행 오류: ${e.message.split('\n')[0]}` })
      console.log(`ERROR ${lesson.id} ${w} ${lang} ${theme}: ${e.message.split('\n')[0]}`)
    } finally {
      done++
      if (!args.quiet) console.log(`진행 ${done}/${tasks.length} · ${lesson.id} ${w} ${lang} ${theme} · ${L.secs(t0)}`)
      for (const side of [a, b]) {
        if (side.errors.length) console.log(`ERRORS ${side === a ? 'A' : 'B'} ${lesson.id} ${w} ${lang} ${theme}: ${side.errors.slice(0, 3).join(' | ')}`)
        await side.ctx.close()
      }
    }
  })

  await browser.close(); await sA.close(); await sB.close()

  rows.sort((x, y) => (x.lesson + x.step + x.width + x.lang + x.theme).localeCompare(y.lesson + y.step + y.width + y.lang + y.theme))
  const took = L.secs(t0)
  const md = [
    `# 픽셀 비교`,
    ``,
    `- A: ${A.dist}`,
    `- B: ${B.dist}`,
    `- 레슨 ${lessons.length}개, 폭 ${widths.join('·')}, 언어 ${langs.join('·')}, 테마 ${themes.join('·')}, 조작 값 ${controls ? '포함' : '뺌'}, 가림 ${masks.join(' ') || '없음'}, 허용 오차 ${tolerance}`,
    ...(onlyOne.length ? [`- 한쪽에만 있는 레슨(비교하지 않음): ${onlyOne.join(', ')}`] : []),
    ...stepNotes.map((n) => `- ${n}`),
    `- 비교한 그림 ${shots}장, 다른 그림 ${rows.length}장, 안정되지 않은 찍기 ${unstable}번, 걸린 시간 ${took}`,
    ``,
    ...(rows.length ? ['| 레슨 | 단계 | 폭 | 언어 | 테마 | 다른 픽셀 | 영역 | 파일 |', '|---|---|---|---|---|---|---|---|', ...rows.map((r) => `| ${r.lesson} | ${r.step} | ${r.width} | ${r.lang} | ${r.theme} | ${r.pixels === -1 ? r.size : r.pixels} | ${r.box ? `x${r.box.x0}-${r.box.x1} y${r.box.y0}-${r.box.y1}` : r.note || ''} | ${r.files ? `${r.files}-{a,b,diff}.png` : ''} |`)] : ['다른 그림이 없다.']),
  ].join('\n')
  fs.writeFileSync(path.join(out, 'report.md'), md + '\n')
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ a: A.dist, b: B.dist, shots, differing: rows.length, unstable, took, rows }, null, 1))
  console.log(`\n비교한 그림 ${shots}장, 다른 그림 ${rows.length}장, 안정되지 않은 찍기 ${unstable}번, ${took}\n보고서: ${path.join(out, 'report.md')}`)
  process.exit(rows.length ? 2 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
