// 바뀐 파일로 영향받을 수 있는 레슨을 고른다. 판단할 수 없으면 모든 레슨을 고른다.
// node affected.cjs [--repo 저장소] <기준>[..<대상>] [--ids] [--json] [--no-runtime]
//   <기준>만 주면 기준 ↔ 지금 작업 트리(커밋하지 않은 변경과 새 파일 포함). 예: main, main..HEAD, HEAD~3..HEAD
//   --ids: diff.cjs에 그대로 넘길 인자만 찍는다(--lessons a,b 또는 --all 또는 --none)
//   --no-runtime: 엔진 요소를 어느 레슨이 쓰는지 찾을 때 레슨 데이터를 실제로 불러오지 않는다(그러면 엔진 변경은 모든 레슨을 고른다)
// git은 읽기만 한다(diff·show·ls-files). 저장소에 아무것도 쓰지 않는다(vite 캐시도 임시 폴더에 둔다).
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')
const { pathToFileURL } = require('url')
const L = require('./lib.cjs')

const args = L.parseArgs(process.argv.slice(2))
const repo = path.resolve(args.repo ?? process.cwd())
const range = args._[0] ?? 'main'
const [base, head] = range.includes('..') ? range.split(/\.\.\.?/) : [range, null]
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] })
const show = (rev, file) => { try { return git('show', `${rev}:${file}`) } catch { return null } }
const readNew = (file) => (head ? show(head, file) : fs.existsSync(path.join(repo, file)) ? fs.readFileSync(path.join(repo, file), 'utf8') : null)
const diffArgs = head ? [`${base}..${head}`] : [base]

// ── 바뀐 파일 ───────────────────────────────────────
const changed = git('diff', '--name-only', ...diffArgs).split('\n').filter(Boolean)
if (!head) for (const f of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) if (!changed.includes(f)) changed.push(f)

const srcNow = path.join(repo, 'src')
const lessons = L.readLessons(srcNow) // 지금(또는 작업 트리)의 준비된 레슨
const lessonIds = lessons.map((l) => l.id)
const lessonFile = (id) => `src/course/lessons/${id}.ts`

// ── 선언 단위 분석(최상위 선언의 줄 범위) ─────────────────
const DECL = /^(export\s+)?(declare\s+)?(const|let|var|function|async\s+function|type|interface|enum|class)\s+([A-Za-z_$][\w$]*)/
const declsOf = (text) => {
  const lines = (text ?? '').split('\n')
  const out = []
  lines.forEach((line, i) => {
    const m = DECL.exec(line)
    if (m) out.push({ name: m[4], exported: !!m[1], typeOnly: m[3] === 'type' || m[3] === 'interface', start: i + 1 })
  })
  // 선언 바로 위의 주석 줄은 그 선언에 붙인다
  for (const d of out) {
    let s = d.start
    while (s > 1 && /^\s*(\/\/|\/\*|\*)/.test(lines[s - 2])) s--
    d.from = s
  }
  out.forEach((d, i) => { d.end = i + 1 < out.length ? out[i + 1].from - 1 : lines.length; d.body = lines.slice(d.from - 1, d.end).join('\n') })
  return out
}
/** git diff -U0의 바뀐 줄: 옛 파일 쪽과 새 파일 쪽 */
const hunks = (file) => {
  let text = ''
  try { text = git('diff', '-U0', ...diffArgs, '--', file) } catch {}
  const oldLines = [], newLines = []
  for (const m of text.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const [o, oc, n, nc] = [+m[1], m[2] === undefined ? 1 : +m[2], +m[3], m[4] === undefined ? 1 : +m[4]]
    for (let k = 0; k < oc; k++) oldLines.push(o + k)
    for (let k = 0; k < nc; k++) newLines.push(n + k)
    // 지운 줄만 있는 덩어리는 새 파일의 그 자리(n) 앞뒤 선언이 바뀐 것으로 본다
    if (nc === 0) newLines.push(Math.max(1, n))
  }
  return { oldLines, newLines, raw: text }
}
/** 파일이 상대 경로('./x', '../lib' 등)에서 가져오는 이름들 */
const importedNames = (text) => {
  const out = new Set()
  for (const m of (text ?? '').matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'(\.[^']*)'/g)) {
    if (/^import\s+type/.test(m[0])) continue
    for (const part of m[1].split(',')) {
      const p = part.trim().replace(/^type\s+/, '')
      if (!p || part.trim().startsWith('type ')) continue
      out.add(p.split(/\s+as\s+/)[0].trim())
    }
  }
  return out
}
const word = (name) => new RegExp(`(^|[^\\w$])${name.replace(/\$/g, '\\$')}([^\\w$]|$)`)
/** 한 파일에서 바뀐 런타임 선언 이름(파일 안에서 그것을 쓰는 선언까지 번진다) */
const changedNames = (file) => {
  const oldText = show(base, file)
  const newText = readNew(file)
  const { oldLines, newLines } = hunks(file)
  const hit = new Set()
  let header = false
  for (const [text, lines] of [[oldText, oldLines], [newText, newLines]]) {
    const ds = declsOf(text)
    for (const ln of lines) {
      const d = ds.find((d) => ln >= d.from && ln <= d.end)
      if (d) hit.add(d.name)
      else header = true
    }
  }
  const ds = declsOf(newText)
  const runtime = new Set([...hit].filter((n) => !(ds.find((d) => d.name === n)?.typeOnly)))
  // 같은 파일 안에서 번지기
  for (let grew = true; grew; ) {
    grew = false
    for (const d of ds) if (!d.typeOnly && !runtime.has(d.name) && [...runtime].some((n) => word(n).test(d.body))) { runtime.add(d.name); grew = true }
  }
  // 다른 파일이 쓸 수 있는 것은 내보낸 이름뿐
  const exported = new Set([...runtime].filter((n) => ds.find((d) => d.name === n)?.exported))
  return { names: exported, privateNames: [...runtime].filter((n) => !exported.has(n)), typeOnlyNames: [...hit].filter((n) => !runtime.has(n)), header, isNew: oldText === null, isGone: newText === null }
}

// ── 레슨마다 쓰는 엔진 요소(레슨 데이터를 실제로 불러와서) ──────
const runtimeFeatures = async () => {
  const viteEntry = [path.join(repo, 'node_modules', 'vite'), path.join(__dirname, '..', 'tools-wt', 'node_modules', 'vite')].find((p) => fs.existsSync(p))
  if (!viteEntry) throw new Error('vite를 찾지 못했다')
  const vite = await import(pathToFileURL(path.join(viteEntry, 'dist', 'node', 'index.js')).href)
  const server = await vite.createServer({ root: repo, configFile: false, logLevel: 'silent', cacheDir: path.join(os.tmpdir(), 'aisbs-affected-vite'), server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' })
  try {
    const mod = await server.ssrLoadModule('/src/course/lessons/index.ts')
    const out = {}
    for (const id of mod.READY_LESSON_IDS) {
      const lesson = await mod.loadLesson(id)
      const f = { kinds: new Set(), flows: false, links: false, controls: new Set(), stripFill: false, live: false, climb: false }
      const scan = (scene) => {
        for (const e of Object.values(scene.entities)) {
          f.kinds.add(e.kind)
          if (e.kind === 'strip' && e.segments?.some((s) => s.fill)) f.stripFill = true
          if (e.kind === 'bubble' && e.live) f.live = true
          if (e.climb) f.climb = true
        }
        if (Object.keys(scene.links).length) f.links = true
        if (scene.flows.length) f.flows = true
      }
      for (const st of lesson.steps) {
        scan(st.scene)
        const c = st.control
        if (!c || !st.view) continue
        f.controls.add(c.type)
        const values = c.type === 'slider' ? Array.from({ length: Math.floor((c.max - c.min) / c.step) + 1 }, (_, k) => c.min + k * c.step) : c.type === 'toggle' ? [true, false] : c.options.map((o) => o.value)
        for (const v of values) scan(st.view(v).scene)
      }
      out[id] = f
    }
    return out
  } finally {
    await server.close()
  }
}

// 엔진 파일 → 그 요소를 쓰는 레슨을 고르는 조건. 여기 없는 엔진 파일이 바뀌면 모든 레슨을 고른다
const ENGINE_FEATURE = {
  'src/engine/entities/Bars.tsx': ['막대(bars)', (f) => f.kinds.has('bars')],
  'src/engine/entities/Blank.tsx': ['빈칸(blank)', (f) => f.kinds.has('blank')],
  'src/engine/entities/Board.tsx': ['판(board)', (f) => f.kinds.has('board')],
  'src/engine/entities/Bubble.tsx': ['말풍선(bubble)', (f) => f.kinds.has('bubble')],
  'src/engine/entities/Curve.tsx': ['곡선(curve)', (f) => f.kinds.has('curve')],
  'src/engine/entities/Panel.tsx': ['패널(panel)', (f) => f.kinds.has('panel')],
  'src/engine/entities/Tokens.tsx': ['토큰 줄(tokens)', (f) => f.kinds.has('tokens')],
  'src/engine/entities/Legend.tsx': ['띠 범례(strip)', (f) => f.kinds.has('strip')],
  'src/engine/entities/Packet.tsx': ['패킷(flows)', (f) => f.flows],
  'src/engine/strip.ts': ['띠(strip)', (f) => f.kinds.has('strip')],
  'src/engine/mapLayout.ts': ['지도(map)', (f) => f.kinds.has('map')],
  'src/engine/rowLayout.ts': ['단어 줄(row)', (f) => f.kinds.has('row')],
  'src/engine/stackLayout.ts': ['층을 쌓은 기둥(stack)', (f) => f.kinds.has('stack')],
  'src/engine/packets.ts': ['패킷(flows)', (f) => f.flows],
}

// ── 판정 ────────────────────────────────────────────
;(async () => {
  const hits = new Map() // 레슨 → 이유들
  const add = (id, why) => { if (!hits.has(id)) hits.set(id, new Set()); hits.get(id).add(why) }
  const allWhy = []
  const notes = []
  const ignored = []
  const libChanged = new Map() // lib 파일 → 바뀐 런타임 이름
  let features = null
  const needFeatures = changed.some((f) => ENGINE_FEATURE[f])
  if (needFeatures && !args['no-runtime']) {
    try { features = await runtimeFeatures() } catch (e) { notes.push(`레슨 데이터를 불러오지 못해 엔진 변경을 전부로 본다: ${e.message.split('\n')[0]}`) }
  }

  for (const f of changed) {
    if (!f.startsWith('src/')) {
      if (/^(package(-lock)?\.json|vite\.config\.ts|index\.html|tsconfig.*\.json|public\/)/.test(f)) allWhy.push(`${f}(빌드·페이지 설정)`)
      else ignored.push(f)
      continue
    }
    if (/\.test\.tsx?$/.test(f) || f.startsWith('src/test/')) { ignored.push(f); continue }
    const lm = /^src\/course\/lessons\/([^/]+)\.ts$/.exec(f)
    if (lm && lm[1] !== 'index') { add(lm[1], '레슨 파일'); continue }
    if (f === 'src/course/lessons/index.ts') {
      const { raw } = hunks(f)
      for (const id of lessonIds) if (raw.split('\n').some((l) => /^[+-]/.test(l) && l.includes(`'${id}'`))) add(id, '레슨 목록(lessons/index.ts)')
      continue
    }
    if (f === 'src/course/modules.ts') {
      const { raw } = hunks(f)
      const ids = [...raw.matchAll(/^[+-].*L\(\s*'([^']+)'/gm)].map((m) => m[1])
      for (const id of new Set(ids)) {
        if (lessonIds.includes(id)) add(id, '모듈 목록(modules.ts)의 그 레슨 줄')
        // 앞 레슨의 마지막 단계에 "다음: …" 버튼이 있다
        const i = lessonIds.indexOf(id)
        if (i > 0) add(lessonIds[i - 1], `다음 레슨(${id})의 이름·준비 상태가 마지막 단계의 "다음" 버튼에 나온다`)
      }
      if (!ids.length) allWhy.push('modules.ts(레슨 줄이 아닌 곳)')
      notes.push('modules.ts가 바뀌면 옆 목록(사이드바)·첫 화면은 모든 레슨에서 바뀐다. 비교할 때 --mask .sidebar를 쓴다')
      continue
    }
    if (f.startsWith('src/course/lib/')) {
      if (f === 'src/course/lib/index.ts') { allWhy.push(`${f}(다시 내보내기 목록)`); continue }
      const c = changedNames(f)
      if (c.isNew) { notes.push(`${f}: 새 파일이라 쓰는 레슨만 고른다`) }
      libChanged.set(f, c)
      continue
    }
    if (f === 'src/course/types.ts' || f === 'src/engine/types.ts') {
      const c = changedNames(f)
      if (c.names.size) allWhy.push(`${f}(런타임 값 ${[...c.names].join(', ')})`)
      else notes.push(`${f}: 타입만 바뀜(${c.typeOnlyNames.join(', ') || '머리말'}). 그림에는 영향이 없고 빌드에서 확인한다`)
      continue
    }
    if (ENGINE_FEATURE[f]) {
      const [name, pred] = ENGINE_FEATURE[f]
      if (!features) { allWhy.push(`${f}(엔진, 어느 레슨이 쓰는지 알 수 없음)`); continue }
      const ids = Object.entries(features).filter(([, ft]) => pred(ft)).map(([id]) => id)
      for (const id of ids) add(id, `${f}: ${name}을 쓴다`)
      if (!ids.length) notes.push(`${f}: ${name}을 쓰는 준비된 레슨이 없다`)
      continue
    }
    allWhy.push(`${f}(${f.startsWith('src/engine/') ? '엔진 공통' : f.startsWith('src/styles/') ? '스타일' : f.startsWith('src/ui/') ? '화면 틀' : '공통'})`)
  }

  // 바뀐 lib 이름을 쓰는 다른 lib 선언도 바뀐 이름으로 본다. 더 늘지 않을 때까지 되풀이한 뒤 레슨 파일을 본다
  if (libChanged.size) {
    const libDir = path.join(repo, 'src', 'course', 'lib')
    const libFiles = fs.readdirSync(libDir).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts') && n !== 'index.ts').map((n) => `src/course/lib/${n}`)
    const names = new Map() // 이름 → 출처
    for (const [f, c] of libChanged) for (const n of c.names) names.set(n, f)
    for (let grew = true; grew; ) {
      grew = false
      for (const lf of libFiles) {
        const text = readNew(lf)
        const imp = importedNames(text)
        const ds = declsOf(text)
        for (const d of ds) {
          if (d.typeOnly || !d.exported || names.has(d.name)) continue
          // 다른 파일에서 바뀐 이름은 이 파일이 가져와야 쓸 수 있다
          const via = [...names.keys()].find((n) => imp.has(n) && word(n).test(d.body))
          if (via) { names.set(d.name, `${lf}(${via} 경유)`); grew = true }
        }
      }
    }
    for (const [f, c] of libChanged) {
      if (c.header && !c.names.size && !c.typeOnlyNames.length) notes.push(`${f}: 선언 밖(가져오기 줄·머리 주석)만 바뀜`)
      if (c.typeOnlyNames.length) notes.push(`${f}: 타입만 바뀐 선언 ${c.typeOnlyNames.join(', ')}`)
      if (c.isGone) allWhy.push(`${f}(파일이 사라짐)`)
    }
    for (const id of lessonIds) {
      const text = readNew(lessonFile(id)) ?? ''
      const imp = importedNames(text)
      const used = [...names.entries()].filter(([n]) => imp.has(n))
      if (used.length) add(id, `lib: ${used.slice(0, 6).map(([n, from]) => `${n}(${path.basename(from.split('(')[0])})`).join(', ')}${used.length > 6 ? ` 외 ${used.length - 6}` : ''}`)
    }
  }

  const all = allWhy.length > 0
  const picked = all ? lessonIds : lessonIds.filter((id) => hits.has(id))
  if (args.json) { console.log(JSON.stringify({ range, changed, all, allWhy, lessons: picked, reasons: Object.fromEntries([...hits].map(([k, v]) => [k, [...v]])), notes, ignored }, null, 1)); return }
  if (args.ids) { console.log(all ? '--all' : picked.length ? `--lessons ${picked.join(',')}` : '--none'); return }
  console.log(`범위: ${range}${head ? '' : ' ↔ 작업 트리'} · 바뀐 파일 ${changed.length}개`)
  if (all) console.log(`\n전부(${lessonIds.length}개 레슨). 이유:\n  ${allWhy.join('\n  ')}`)
  if (hits.size) {
    console.log(`\n${all ? '그중 직접 걸린 레슨' : '영향받을 수 있는 레슨'}:`)
    for (const id of lessonIds) if (hits.has(id)) console.log(`  ${id}\n    - ${[...hits.get(id)].join('\n    - ')}`)
    for (const id of hits.keys()) if (!lessonIds.includes(id)) console.log(`  ${id} (준비되지 않은 레슨)\n    - ${[...hits.get(id)].join('\n    - ')}`)
  }
  if (!all && !hits.size) console.log('\n그림에 영향을 줄 변경이 없다.')
  if (notes.length) console.log(`\n참고:\n  ${notes.join('\n  ')}`)
  if (ignored.length) console.log(`\n그림과 상관없어 뺀 파일: ${ignored.join(', ')}`)
  console.log(`\ndiff.cjs 인자: ${all ? '--all' : picked.length ? `--lessons ${picked.join(',')}` : '(없음)'}`)
})().catch((e) => { console.error(e); process.exit(1) })
