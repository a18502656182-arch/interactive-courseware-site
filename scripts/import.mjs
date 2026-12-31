#!/usr/bin/env node
// 从课件仓库导入：拆成在线版、生成封面预览图、写出目录 content/catalog.json。
// 用法：npm run import -- <html-interactive-lessons 目录>
// 产物在 storage/（不进 Git），可以反复运行。
// 上架哪些、哪些免费，都在 content/settings.json 里改；改了上架名单要重新导入。
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { split } from '../tools/courseware/split.mjs'
import { EM, partial, shown, singles } from './sources.mjs'

const root = resolve(fileURLToPath(import.meta.url), '../..')
const repo = process.argv[2] && resolve(process.argv[2])
if (!repo || !existsSync(join(repo, '九下化学/lessons.json'))) {
  console.error('用法：npm run import -- <html-interactive-lessons 目录>')
  process.exit(2)
}
const files = join(root, 'storage/files'), media = join(root, 'storage/media')
rmSync(files, { recursive: true, force: true }); rmSync(media, { recursive: true, force: true })
mkdirSync(files, { recursive: true })
const json = f => JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))

async function pictures(slug, sources, best = 0) {
  mkdirSync(join(media, slug), { recursive: true })
  await Promise.all(sources.map(async (src, i) => {
    const image = () => { const s = sharp(src.file); return src.crop ? s.extract(src.crop) : s }
    await image().resize({ width: 960, height: 600, fit: 'cover' }).webp({ quality: 80 }).toFile(join(media, slug, `${i + 1}.webp`))
    if (i === best) await image().resize({ width: 640, height: 400, fit: 'cover' }).webp({ quality: 78 }).toFile(join(media, slug, 'cover.webp'))
  }))
}

const UNITS = { 第八单元: '第八单元 金属和金属材料', 第九单元: '第九单元 溶液', 第十单元: '第十单元 常见的酸、碱、盐', 第十一单元: '第十一单元 化学与社会' }
const catalog = []
// 每个课件用第几幕当封面（从 0 数），没写的用第一幕
const COVER = { J09: 2, J10: 5, J12: 0, J13: 0, J27: 5, J29: 3, R01: 3 }

const chem = join(repo, '九下化学'), topics = partial ? {} : json(join(chem, '选题/全册分配.json')).课题
let done = 0
for (const l of json(join(chem, 'lessons.json'))) {
  const slug = 'chem-9b-' + l.code.toLowerCase()
  if (!shown(slug)) continue
  done++
  const r = split(join(chem, '成品', l.filename), files, { name: slug })
  const head = /人教版([^<]*)</.exec(readFileSync(join(r.dir, 'index.html'), 'utf8'))[1].split(/[／/·\s]+/).filter(Boolean)
  const src = readdirSync(join(chem, 'src')).map(d => join(chem, 'src', d, l.code, 'data.json')).find(existsSync)
  const data = src ? json(src) : []
  await pictures(slug, l.scenes.map((_, i) => ({ file: join(r.dir, r.stills[`${i}-0`]) })), COVER[l.code])
  if (partial) continue
  const unit = UNITS[head[0]]
  catalog.push({
    slug, title: l.title, stage: '初中', subject: '化学', version: '人教版', volume: '九年级下册', topic: !unit, section: unit || '工业专题', lesson: unit ? head.slice(1).join(' ') : '专题',
    summary: topics[l.code].范围.split(/\s*(?:补充|共用)互动/)[0], // 后半段是制作备注
    scenes: l.scenes.map((name, i) => ({ name, question: data.find(d => d.name === name)?.q || '' }))
  })
}

if (shown(EM.slug)) {
  const dir = join(repo, EM.dir), slug = EM.slug
  done++
  mkdirSync(join(files, slug), { recursive: true })
  copyFileSync(join(dir, '电磁感应 2.1.html'), join(files, slug, 'index.html'))
  const shots = readdirSync(join(dir, '效果图')).filter(f => /^\d+ .+\.png$/.test(f)).sort()
  await pictures(slug, shots.map(f => ({ file: join(dir, '效果图', f), crop: { left: 80, top: 130, width: 1216, height: 760 } })))
  const ask = ['磁铁不动，还有电动势吗？']
  catalog.push({
    slug, title: '电磁感应实验课堂', stage: '高中', subject: '物理', version: '人教版', volume: '选择性必修第二册', topic: false, section: '第二章 电磁感应', lesson: '综合实验',
    summary: '六组电磁感应实验，按猜、做、看、讲、练的顺序进行。可以改变磁场、速度、电阻等条件，读数、磁感线和图像同步变化。',
    scenes: shots.map((f, i) => ({ name: f.replace(/^\d+ |\.png$/g, ''), question: ask[i] || '' }))
  })
}

// 其他单文件课件：整份放入，封面在 content/covers
const later = catalog.splice(catalog.findIndex(c => c.slug === EM.slug), 1)
for (const [slug, cover, file, book, section, lesson, title, summary] of singles) {
  if (!shown(slug)) continue
  done++
  mkdirSync(join(files, slug), { recursive: true }); mkdirSync(join(media, slug), { recursive: true })
  copyFileSync(join(repo, file), join(files, slug, 'index.html'))
  copyFileSync(join(root, 'content/covers', cover + '.webp'), join(media, slug, 'cover.webp'))
  later.splice(slug.startsWith('phys') ? -1 : later.length, 0, { slug, title, ...book, topic: false, section, lesson, summary, scenes: [] })
}

// 只上架一部分时，目录沿用已有的 content/catalog.json，不重写
if (!partial) {
  // 专题放在各单元后面，其余保持课本顺序
  const order = [...Object.values(UNITS), '工业专题']
  catalog.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section))
  catalog.push(...later)
  writeFileSync(join(root, 'content/catalog.json'), JSON.stringify(catalog, null, 1) + '\n')
}
console.log(`已导入 ${done} 个课件`)
