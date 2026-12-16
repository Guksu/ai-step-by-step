const fs = require('fs'); const path = require('path')
const { chromium } = require('/opt/node-tools/node_modules/playwright')
;(async () => {
  const dir = process.argv[2]; const pat = process.argv[3] || ''
  const b = await chromium.launch(); const p = await b.newPage()
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.svg') && f.includes(pat))) {
    const svg = fs.readFileSync(path.join(dir, f), 'utf8')
    const m = svg.match(/width="(\d+)" height="(\d+)"/)
    await p.setViewportSize({ width: +m[1], height: +m[2] })
    await p.setContent(`<body style="margin:0">${svg}</body>`)
    await p.screenshot({ path: path.join(dir, f.replace('.svg', '.png')) })
  }
  await b.close()
})()
