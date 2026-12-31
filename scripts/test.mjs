// 启动构建好的网站，检查页面、权限和文件接口。先运行 npm run build。用法：npm test
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const PORT = 3099, base = `http://127.0.0.1:${PORT}`
const { free, show } = JSON.parse(readFileSync('content/settings.json')), all = JSON.parse(readFileSync('content/catalog.json'))
const catalog = all.filter(c => !show.length || show.includes(c.slug)), hidden = all.filter(c => !catalog.includes(c))
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { stdio: 'ignore' })
// 不用 fetch，避免它提前把 ../ 这类路径整理掉
const get = (path, headers = {}) => new Promise((ok, no) => request(base + '/', { path, headers }, r => {
  const parts = []; r.on('data', d => parts.push(d)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }))
}).on('error', no).end())

try {
  for (let i = 0; ; i++) try { await get('/help'); break } catch (e) { if (i > 60) throw e; await new Promise(r => setTimeout(r, 150)) }

  for (const s of show) assert(all.some(c => c.slug === s), '上架名单里有不存在的课件 ' + s)
  const slugs = new Set(catalog.map(c => c.slug))
  assert.equal(slugs.size, catalog.length, '网址名称重复')
  for (const s of free) assert(slugs.has(s), '免费名单里有不存在的课件 ' + s)

  const home = (await get('/')).body.toString()
  const css = /href="([^"]+\.css[^"]*)"/.exec(home)?.[1]
  assert(css && (await get(css)).status === 200, '样式文件打不开')
  await Promise.all(catalog.map(async c => {
    assert(home.includes(`/k/${c.slug}`), '首页缺少 ' + c.slug)
    const isFree = free.includes(c.slug)
    const [page, play, file, cover, ...shots] = await Promise.all([get(`/k/${c.slug}`), get(`/play/${c.slug}`), get(`/files/${c.slug}/index.html`), get(`/media/${c.slug}/cover.webp`), ...c.scenes.map((_, i) => get(`/media/${c.slug}/${i + 1}.webp`))])
    assert.equal(page.status, 200); assert(page.body.toString().includes(c.title))
    for (const m of [cover, ...shots]) assert.equal(m.status, 200, c.slug + ' 缺预览图')
    assert.equal(file.status, isFree ? 200 : 403, c.slug + ' 课件文件权限不对')
    assert.equal(play.status, isFree ? 200 : 307, c.slug + ' 上课页权限不对')
    if (!isFree) {
      const inside = readdirSync(`storage/files/${c.slug}`).filter(f => f.endsWith('.js'))
      for (const f of inside) assert.equal((await get(`/files/${c.slug}/${f}`)).status, 403, '付费课件的程序可以直接下载')
      assert(!page.body.toString().includes(`/files/${c.slug}`), '介绍页泄露了课件地址')
    }
  }))

  for (const c of hidden) {
    assert(!home.includes(`/k/${c.slug}`), '首页出现了没上架的 ' + c.slug)
    assert.equal((await get(`/k/${c.slug}`)).status, 404); assert.notEqual((await get(`/files/${c.slug}/index.html`)).status, 200)
  }

  const paid = catalog.find(c => !free.includes(c.slug)).slug
  for (const p of [`/files/shared/../${paid}/index.html`, `/files/shared/..%2f${paid}/index.html`, `/files/shared/%2e%2e/${paid}/index.html`, `/files/${paid.toUpperCase()}/index.html`, `/files//${paid}/index.html`, `/media/../files/${paid}/index.html`, `/media/..%2ffiles%2f${paid}/index.html`, '/files/..%2f..%2fpackage.json', '/media/..%5c..%5cpackage.json', '/files/shared', '/files/%00/index.html', '/k/none', '/play/none']) {
    const r = await get(p); assert.notEqual(r.status, 200, p + ' 不应能打开'); assert(r.status < 500, p + ' 引起服务器错误')
  }

  const shared = readdirSync('storage/files/shared').find(f => f.endsWith('.hdr'))
  assert.match((await get('/files/shared/' + shared)).headers['cache-control'], /immutable/)
  const js = readdirSync('storage/files/' + free[0]).find(f => f.endsWith('.js')), z = await get(`/files/${free[0]}/${js}`, { 'accept-encoding': 'gzip' })
  assert.equal(z.headers['content-encoding'], 'gzip', '程序文件没有压缩')
  console.log(`通过：${catalog.length} 个课件，${free.length} 个免费，程序压缩后 ${(z.body.length / 1e3).toFixed(0)} KB`)
} finally { app.kill() }
