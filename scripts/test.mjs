// 启动构建好的网站，检查页面、权限和文件接口。先运行 npm run build。用法：npm test
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// 一律用临时数据库和假的支付配置，绝不碰正式数据
const data = mkdtempSync(join(tmpdir(), 'courseware-site-'))
Object.assign(process.env, { DATA_DIR: data, ZPAY_PID: '1001', ZPAY_KEY: 'test-key', ZPAY_BASE: 'http://127.0.0.1:9', SITE_URL: 'https://example.test' })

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

  // 登录后的权限：会员没过期才能打开
  const { db } = await import('../lib/db.ts'), A = await import('../lib/account.ts'), S = await import('../lib/shop.ts'), Z = await import('../lib/zpay.ts')
  const cookie = t => ({ cookie: 'zy_session=' + t }), p1 = catalog.find(c => !free.includes(c.slug)).slug, fileOf = h => get(`/files/${p1}/index.html`, h)
  const o = S.createOrder(null, 'month', 'x'), notify = x => { const p = { pid: '1001', out_trade_no: o.no, trade_no: 'T', money: '19.80', trade_status: 'TRADE_SUCCESS', ...x }; return get('/pay/notify?' + new URLSearchParams({ ...p, sign: Z.sign(p), sign_type: 'MD5' })) }
  assert.equal((await get(`/pay/notify?pid=1001&out_trade_no=${o.no}&money=19.80&trade_status=TRADE_SUCCESS&sign=${'0'.repeat(32)}`)).body.toString(), 'fail')
  assert.equal((await notify({ money: '0.01' })).body.toString(), 'fail'); assert.equal(S.getOrder(o.no).code, null)
  assert((await get('/pay/' + o.no)).body.toString().includes('等待付款结果'))
  assert.equal((await notify()).body.toString(), 'success'); assert.equal((await notify()).body.toString(), 'success')
  const code = S.getOrder(o.no).code; assert((await get('/pay/' + o.no)).body.toString().includes(S.showCode(code))); assert.equal((await get('/pay/123')).status, 404)
  const t = await A.register('teacher', 'password1', code, 'x')
  assert.equal((await fileOf(cookie(t))).status, 200); assert.equal((await fileOf()).status, 403); assert.equal((await fileOf(cookie('x' + t))).status, 403)
  assert.equal((await get(`/play/${p1}`, cookie(t))).status, 200); assert((await get('/mine', cookie(t))).body.toString().includes('teacher'))
  db().prepare('UPDATE codes SET used_at = 1').run(); assert.equal((await fileOf(cookie(t))).status, 403, '会员过期后仍能打开'); assert.equal((await get(`/play/${p1}`, cookie(t))).status, 307)
  db().prepare('UPDATE codes SET used_at = ?').run(Date.now()); assert.equal((await fileOf(cookie(t))).status, 200)
  S.refund(o.no); assert.equal((await fileOf(cookie(t))).status, 403, '退款后仍能打开')
  assert.equal((await get('/admin', cookie(t))).status, 404); assert.equal((await get('/admin')).status, 404)
  await A.saveAdmin('boss', 'password1'); const boss = cookie(await A.login('boss', 'password1', 'x')); assert.equal((await get('/admin', boss)).status, 200); assert.equal((await fileOf(boss)).status, 200)
  assert.equal((await get('/mine')).status, 307)
  for (const p of ['/buy', '/login', '/login?mode=reset', '/terms']) assert.equal((await get(p)).status, 200, p)
  db().close()

  const shared = readdirSync('storage/files/shared').find(f => f.endsWith('.hdr'))
  assert.match((await get('/files/shared/' + shared)).headers['cache-control'], /immutable/)
  const js = readdirSync('storage/files/' + free[0]).find(f => f.endsWith('.js')), z = await get(`/files/${free[0]}/${js}`, { 'accept-encoding': 'gzip' })
  assert.equal(z.headers['content-encoding'], 'gzip', '程序文件没有压缩')
  console.log(`通过：${catalog.length} 个课件，${free.length} 个免费，程序压缩后 ${(z.body.length / 1e3).toFixed(0)} KB`)
} finally { app.kill(); rmSync(data, { recursive: true, force: true }) }
