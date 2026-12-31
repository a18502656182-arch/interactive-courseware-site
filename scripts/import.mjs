#!/usr/bin/env node
// 从课件仓库导入：拆成在线版、生成封面预览图、写出目录 content/catalog.json。
// 用法：npm run import -- <html-interactive-lessons 目录>
// 产物在 storage/（不进 Git），可以反复运行。免费课件在 content/settings.json 里改，不用重新导入。
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, copyFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { split } from '../tools/courseware/split.mjs'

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

const chem = join(repo, '九下化学'), topics = json(join(chem, '选题/全册分配.json')).课题
for (const l of json(join(chem, 'lessons.json'))) {
  const slug = 'chem-9b-' + l.code.toLowerCase()
  const r = split(join(chem, '成品', l.filename), files, { name: slug })
  const head = /人教版([^<]*)</.exec(readFileSync(join(r.dir, 'index.html'), 'utf8'))[1].split(/[／/·\s]+/).filter(Boolean)
  const src = readdirSync(join(chem, 'src')).map(d => join(chem, 'src', d, l.code, 'data.json')).find(existsSync)
  const data = src ? json(src) : []
  await pictures(slug, l.scenes.map((_, i) => ({ file: join(r.dir, r.stills[`${i}-0`]) })), COVER[l.code])
  const unit = UNITS[head[0]]
  catalog.push({
    slug, title: l.title, stage: '初中', subject: '化学', version: '人教版', volume: '九年级下册', topic: !unit, section: unit || '工业专题', lesson: unit ? head.slice(1).join(' ') : '专题',
    summary: topics[l.code].范围.split(/\s*(?:补充|共用)互动/)[0], // 后半段是制作备注
    scenes: l.scenes.map((name, i) => ({ name, question: data.find(d => d.name === name)?.q || '' }))
  })
}

{
  const dir = join(repo, '电磁感应·实验课堂 2.1'), slug = 'phys-em-induction'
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
const later = catalog.splice(catalog.findIndex(c => c.slug === 'phys-em-induction'), 1)
const ch1 = '第一章 机械运动', ch4 = '第四章 光现象', p8 = { stage: '初中', subject: '物理', version: '人教版', volume: '八年级上册' }
for (const [slug, cover, file, book, section, lesson, title, summary] of [
  ['phys-8a-measure', 'p81', '八上物理/长度和时间的测量/长度和时间的测量.html', p8, ch1, '第 1 节', '长度和时间的测量', '用刻度尺和停表完成测量任务，学会读数、估读和减小误差。'],
  ['phys-8a-light', 'p41', '八上物理/光的直线传播/01-光的直线传播互动课件.html', p8, ch4, '第 1 节', '光的直线传播', '从光源分类、影子到针孔相机，看懂光沿直线传播。'],
  ['phys-8a-reflection', 'p42', '八上物理/第四章_四课/4.2_光的反射.html', p8, ch4, '第 2 节', '光的反射', '转动镜子把光送到目标位置，测量反射角和入射角。'],
  ['phys-8a-mirror', 'p43', '八上物理/第四章_四课/4.3_平面镜成像.html', p8, ch4, '第 3 节', '平面镜成像', '移动、测量、找证据，弄清像的位置和大小。'],
  ['phys-8a-refraction', 'p44', '八上物理/第四章_四课/4.4_光的折射.html', p8, ch4, '第 4 节', '光的折射', '从水面看物体，解释看到的位置为什么不是实际位置。'],
  ['phys-8a-dispersion', 'p45', '八上物理/第四章_四课/4.5_光的色散.html', p8, ch4, '第 5 节', '光的色散', '用棱镜拆开白光，再调出想要的颜色。'],
  ['math-7a-score', 'm71', '七上数学/球赛积分表问题/01-球赛积分表问题互动课件.html', { stage: '初中', subject: '数学', version: '人教版', volume: '七年级上册' }, '第五章 一元一次方程', '5.3', '球赛积分表问题', '从一张积分榜找出胜负场次与积分的关系。'],
  ['sci-5a-earth', 'k51', '五上科学/地球的表面/01_地球的表面.html', { stage: '小学', subject: '科学', version: '教科版', volume: '五年级上册' }, '第四单元', '第 1 课', '地球的表面', '观察高山、河流和大地，用证据推测地表的变化。']
]) {
  mkdirSync(join(files, slug), { recursive: true }); mkdirSync(join(media, slug), { recursive: true })
  copyFileSync(join(repo, file), join(files, slug, 'index.html'))
  copyFileSync(join(root, 'content/covers', cover + '.webp'), join(media, slug, 'cover.webp'))
  later.splice(slug.startsWith('phys') ? -1 : later.length, 0, { slug, title, ...book, topic: false, section, lesson, summary, scenes: [] })
}

// 专题放在各单元后面，其余保持课本顺序
const order = [...Object.values(UNITS), '工业专题']
catalog.sort((a, b) => order.indexOf(a.section) - order.indexOf(b.section))
catalog.push(...later)
writeFileSync(join(root, 'content/catalog.json'), JSON.stringify(catalog, null, 1) + '\n')
console.log(`已导入 ${catalog.length} 个课件，共 ${catalog.reduce((n, c) => n + c.scenes.length, 0)} 幕`)
