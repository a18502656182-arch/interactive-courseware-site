#!/usr/bin/env node
// 把「九下化学」单文件课件拆成在线版文件夹。原文件只读，不改动。
// 用法：node split.mjs [--env=1k|2k] <输出目录> <课件.html>...
//   输出目录/shared/<内容哈希>.*        所有课件共用的素材，可长期缓存
//   输出目录/<课号>/index.html、app.js、stills/*
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { halveHdr } from './hdr.mjs'

const halved = new Map()
const IMAGES = ['warm', 'wall', 'works', 'forge']
const sum = b => createHash('sha256').update(b).digest('hex').slice(0, 16)

function share(out, buf, ext) {
  const name = sum(buf) + ext, file = join(out, 'shared', name)
  mkdirSync(join(out, 'shared'), { recursive: true })
  if (!existsSync(file)) writeFileSync(file, buf)
  return { url: '../shared/' + name, size: buf.length }
}

// 每处替换都必须恰好命中一次。命中数不对就停下，避免产出能打开但缺素材的课件。
function replaceOnce(text, pattern, value, what) {
  const hits = text.match(new RegExp(pattern.source, pattern.flags + 'g')) || []
  if (hits.length !== 1) throw new Error(`${what}：应命中 1 处，实际 ${hits.length} 处`)
  return text.replace(pattern, value)
}

// name 是输出文件夹名，不填时用课号
export function split(file, out, { envSize = '1k', name } = {}) {
  let html = readFileSync(file, 'utf8')
  const code = /<body data-j="(\w+)"/.exec(html)?.[1]
  if (!code) throw new Error('找不到课号，不是支持的课件格式')

  const blob = {}
  html = html.replace(/<script id="(\w+)" type="[^"]*">([\s\S]*?)<\/script>/g, (all, id, body) => {
    if (id !== 'env' && id !== 'stills' && !IMAGES.includes(id)) return all // 例如内嵌的「原课」，原样保留
    blob[id] = body
    return ''
  })
  if (!blob.env || !blob.stills) throw new Error('缺少 env 或 stills')

  const at = html.lastIndexOf('<script>'), end = html.lastIndexOf('</script>')
  let js = html.slice(at + 8, end)

  let hdr = Buffer.from(blob.env, 'base64')
  if (envSize === '1k') {
    const key = sum(hdr)
    if (!halved.has(key)) halved.set(key, halveHdr(hdr))
    hdr = halved.get(key)
  }
  const env = share(out, hdr, '.hdr')
  js = replaceOnce(js, /Uint8Array\.from\(atob\([\w$]+\(["'`]#env["'`]\)\.textContent\),([\w$]+)=>\1\.charCodeAt\(0\)\)\.buffer/, () => 'window.__env', '光照图')

  const shared = [env]
  for (const id of IMAGES) if (blob[id]) {
    const f = share(out, Buffer.from(blob[id], 'base64'), '.webp')
    js = replaceOnce(js, new RegExp(`"data:image/webp;base64,"\\+[\\w$]+\\("${id}"\\)\\.textContent`), () => JSON.stringify(f.url), `图片 ${id}`)
    shared.push(f)
  }

  const dir = join(out, name || code)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, 'stills'), { recursive: true })
  const stills = {}
  for (const [key, b64] of Object.entries(JSON.parse(blob.stills))) {
    if (!/^\d+-\d+$/.test(key)) throw new Error('步骤图编号异常：' + key)
    const buf = Buffer.from(b64, 'base64'), still = `stills/${key}-${sum(buf).slice(0, 8)}.jpg`
    writeFileSync(join(dir, still), buf)
    stills[key] = still
  }
  const before = js.split('data:image/jpeg;base64,').length - 1
  if (before !== 2) throw new Error(`步骤图：应命中 2 处，实际 ${before} 处`)
  js = js.replaceAll('data:image/jpeg;base64,', '')

  const app = `app-${sum(js).slice(0, 8)}.js`
  writeFileSync(join(dir, app), js)

  // 没有 WebGL 2 时课件会走静态图模式，不需要下载光照图。
  const boot = `<div id="boot" role="status" style="position:fixed;inset:0;z-index:9999;display:grid;place-content:center;gap:12px;text-align:center;background:#12303f;color:#fff;font:18px/1.6 system-ui,sans-serif"><span>正在打开课件</span></div>
<script id="stills" type="application/json">${JSON.stringify(stills)}</script>
<script>(async()=>{const box=document.getElementById('boot');try{
if(document.createElement('canvas').getContext('webgl2')){const r=await fetch(${JSON.stringify(env.url)});if(!r.ok)throw new Error(r.status);window.__env=await r.arrayBuffer()}
await new Promise((ok,no)=>{const s=document.createElement('script');s.src=${JSON.stringify(app)};s.onload=ok;s.onerror=no;document.body.append(s)});delete window.__env;box.remove()
}catch(e){console.error(e);box.innerHTML='<span>课件没有加载成功，请检查网络</span><button style="font:inherit;padding:8px 20px" onclick="location.reload()">重新加载</button>'}})()</script>`
  const page = html.slice(0, at) + boot + html.slice(end + 9)
  writeFileSync(join(dir, 'index.html'), page)
  return { code, stills, dir, original: readFileSync(file).length, html: Buffer.byteLength(page), js: Buffer.byteLength(js), shared: shared.reduce((a, f) => a + f.size, 0) }
}

function main() {
  const args = process.argv.slice(2)
  const flag = args.find(a => a.startsWith('--'))
  const envSize = flag ? flag.replace('--env=', '') : '1k'
  const [out, ...files] = args.filter(a => !a.startsWith('--'))
  if (!out || !files.length || !['1k', '2k'].includes(envSize)) {
    console.error('用法：node split.mjs [--env=1k|2k] <输出目录> <课件.html>...')
    process.exit(2)
  }
  let failed = 0
  for (const file of files) {
    try {
      const r = split(file, out, { envSize }), mb = n => (n / 1e6).toFixed(2)
      console.log(`${r.code}  原 ${mb(r.original)} MB  页面 ${mb(r.html)}  程序 ${mb(r.js)}  共用 ${mb(r.shared)}`)
    } catch (e) { failed++; console.error(`失败 ${basename(file)}：${e.message}`) }
  }
  process.exit(failed ? 1 : 0)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
