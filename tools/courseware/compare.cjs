// 对比原单文件与在线版：逐幕核对读数和画面，并在限速网络下计时。
// 用法：node compare.cjs <截图目录> <课号> <原文件.html> 名称=在线版目录 ...
const { chromium } = require('playwright')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib')
const [shots, code, original, ...rest] = process.argv.slice(2)
const roots = Object.fromEntries(rest.map(a => [a.slice(0, a.indexOf('=')), path.resolve(a.slice(a.indexOf('=') + 1))]))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
fs.mkdirSync(shots, { recursive: true })

const server = http.createServer((q, r) => {
  const [, kind, ...p] = decodeURIComponent(q.url.split('?')[0]).split('/')
  const file = kind === 'original' ? original : roots[kind] && path.join(roots[kind], ...p)
  if (!file || !fs.existsSync(file)) { r.writeHead(404); return r.end() }
  const ext = path.extname(file), page = ext === '.html'
  let body = fs.readFileSync(file)
  const head = { 'content-type': types[ext] || 'application/octet-stream', 'cache-control': page ? 'no-cache' : 'public, max-age=31536000, immutable' }
  if (page || ext === '.js' || ext === '.hdr') { body = zlib.gzipSync(body, { level: 6 }); head['content-encoding'] = 'gzip' }
  r.writeHead(200, { ...head, 'content-length': body.length }); r.end(body)
})

async function main() {
  await new Promise(ok => server.listen(0, ok))
  const base = `http://localhost:${server.address().port}/`
  const urls = { original: base + 'original/', ...Object.fromEntries(Object.keys(roots).map(k => [k, `${base}${k}/${code}/index.html`])) }
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const result = {}, problems = []
  for (const [name, url] of [...Object.entries(urls), ['repeat', urls.original]]) {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } }), page = await ctx.newPage()
    page.on('pageerror', e => problems.push(`${name} 脚本错误 ${e.message}`))
    page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) problems.push(`${name} ${r.status()} ${r.url()}`) })
    await page.clock.install({ time: 0 })
    await page.addInitScript(() => { let s = 7; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647 })
    await page.goto(url, { waitUntil: 'load' })
    for (let i = 0; i < 100 && !await page.evaluate(() => !!window.lesson); i++) { await page.clock.runFor(20); await new Promise(r => setTimeout(r, 50)) }
    const n = await page.evaluate(() => document.querySelectorAll('nav button').length)
    result[name] = []
    for (let i = 0; i < n; i++) {
      await page.evaluate(i => { lesson.enter(i, 0, .5) }, i)
      for (let k = 0; k < 6; k++) await page.clock.fastForward(400)
      const s = await page.evaluate(() => ({ read: document.querySelector('#read').textContent.replace(/\s/g, ''), p: lesson.state.p, calls: lesson.state.steps.calls, tri: lesson.state.steps.triangles,
        thumbs: [...document.querySelectorAll('nav img')].filter(x => x.naturalWidth > 1).length }))
      await page.screenshot({ path: path.join(shots, `${code}-${i}-${name}.png`) })
      result[name].push(s)
    }
    await ctx.close()
  }
  for (const name of Object.keys(result)) if (JSON.stringify(result[name]) !== JSON.stringify(result.original)) problems.push(`${name} 状态与原版不同：` + JSON.stringify(result[name].map((s, i) => [s, result.original[i]]).find(([a, b]) => JSON.stringify(a) !== JSON.stringify(b))))
  console.log(JSON.stringify({ code, scenes: result.original.length, thumbs: result.original[0].thumbs, problems }))
  await browser.close(); server.close(); process.exit(problems.length ? 1 : 0)
}
main().catch(e => { console.error(e); process.exit(1) })
