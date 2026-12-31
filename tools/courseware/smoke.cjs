// 打开在线版课件，逐幕进入，检查有无报错或缺文件。用法：node smoke.cjs <在线版目录> [课号...]
const { chromium } = require('playwright')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
const root = path.resolve(process.argv[2])
const codes = process.argv.length > 3 ? process.argv.slice(3) : fs.readdirSync(root).filter(d => fs.existsSync(path.join(root, d, 'index.html')))
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const server = http.createServer((q, r) => {
  const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])))
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=3600' }); fs.createReadStream(f).pipe(r)
})
async function main() {
  await new Promise(ok => server.listen(0, ok))
  const base = `http://localhost:${server.address().port}/`
  const gl = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  let bad = 0
  const open = async (browser, code, prep) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 400 } }), errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => { if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(r.status() + ' ' + r.url()) })
    if (prep) await prep(page)
    await page.goto(base + code + '/index.html')
    return { page, errors }
  }
  for (const code of codes) {
    const { page, errors } = await open(gl, code)
    let scenes = 0
    try {
      await page.waitForFunction(() => window.lesson?.state?.steps?.calls > 0, null, { timeout: 20000 })
      scenes = await page.evaluate(async () => {
        const n = document.querySelectorAll('nav button').length
        for (let i = 0; i < n; i++) {
          lesson.enter(i, 0, .5); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
          if (lesson.state.k !== i || !(lesson.state.steps.calls > 0)) throw new Error('第 ' + (i + 1) + ' 幕没有画面')
        }
        if (document.getElementById('boot')) throw new Error('加载提示没有消失')
        return n
      })
    } catch (e) { errors.push(e.message.split('\n')[0]) }
    if (errors.length) bad++
    console.log(code, scenes + ' 幕', errors.length ? '有问题 ' + errors.join(' | ') : '正常')
    await page.close()
  }
  await gl.close()
  // 旧设备：没有 WebGL 2 时应显示静态图模式，且不下载光照图
  const old = await chromium.launch({ args: ['--disable-gpu', '--disable-3d-apis'] })
  const asked = [], a = await open(old, codes[0], p => p.on('request', r => asked.push(r.url())))
  await a.page.waitForFunction(() => !document.getElementById('boot') && [...document.images].some(i => i.naturalWidth > 1), null, { timeout: 10000 }).catch(e => a.errors.push('静态图没有出现'))
  if (asked.some(u => u.endsWith('.hdr'))) a.errors.push('多下载了光照图')
  if (a.errors.length) bad++
  console.log('旧设备模式', codes[0], a.errors.length ? a.errors.join(' | ') : '正常')
  // 素材下载失败时应给出提示和重试按钮
  const b = await open(old, codes[0], p => p.route('**/app-*.js', r => r.abort()))
  const retry = await b.page.locator('#boot button').waitFor({ timeout: 8000 }).then(() => true, () => false)
  if (!retry) bad++
  console.log('下载失败提示', retry ? '正常' : '没有出现')
  await old.close(); server.close(); process.exit(bad ? 1 : 0)
}
main().catch(e => { console.error(e); process.exit(1) })
