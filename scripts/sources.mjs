// 课件来源。content/settings.json 的 show 写了哪些课件，就只下载、处理、显示哪些；写成空列表 [] 表示全部。
import { readFileSync } from 'node:fs'

const { show } = JSON.parse(readFileSync(new URL('../content/settings.json', import.meta.url)))
export const partial = show.length > 0
export const shown = slug => !partial || show.includes(slug)
export const EM = { slug: 'phys-em-induction', dir: '电磁感应·实验课堂 2.1' }

const ch1 = '第一章 机械运动', ch4 = '第四章 光现象', p8 = { stage: '初中', subject: '物理', version: '人教版', volume: '八年级上册' }
// 网址名、封面、文件、教材、章、节、标题、简介
export const singles = [
  ['phys-8a-measure', 'p81', '八上物理/长度和时间的测量/长度和时间的测量.html', p8, ch1, '第 1 节', '长度和时间的测量', '用刻度尺和停表完成测量任务，学会读数、估读和减小误差。'],
  ['phys-8a-light', 'p41', '八上物理/光的直线传播/01-光的直线传播互动课件.html', p8, ch4, '第 1 节', '光的直线传播', '从光源分类、影子到针孔相机，看懂光沿直线传播。'],
  ['phys-8a-reflection', 'p42', '八上物理/第四章_四课/4.2_光的反射.html', p8, ch4, '第 2 节', '光的反射', '转动镜子把光送到目标位置，测量反射角和入射角。'],
  ['phys-8a-mirror', 'p43', '八上物理/第四章_四课/4.3_平面镜成像.html', p8, ch4, '第 3 节', '平面镜成像', '移动、测量、找证据，弄清像的位置和大小。'],
  ['phys-8a-refraction', 'p44', '八上物理/第四章_四课/4.4_光的折射.html', p8, ch4, '第 4 节', '光的折射', '从水面看物体，解释看到的位置为什么不是实际位置。'],
  ['phys-8a-dispersion', 'p45', '八上物理/第四章_四课/4.5_光的色散.html', p8, ch4, '第 5 节', '光的色散', '用棱镜拆开白光，再调出想要的颜色。'],
  ['math-7a-score', 'm71', '七上数学/球赛积分表问题/01-球赛积分表问题互动课件.html', { stage: '初中', subject: '数学', version: '人教版', volume: '七年级上册' }, '第五章 一元一次方程', '5.3', '球赛积分表问题', '从一张积分榜找出胜负场次与积分的关系。'],
  ['sci-5a-earth', 'k51', '五上科学/地球的表面/01_地球的表面.html', { stage: '小学', subject: '科学', version: '教科版', volume: '五年级上册' }, '第四单元', '第 1 课', '地球的表面', '观察高山、河流和大地，用证据推测地表的变化。']
]

/** 判断课件仓库里的一个文件要不要下载 */
export function wanted(path) {
  if (path === '九下化学/lessons.json') return true
  const chem = /^九下化学\/成品\/(?:.*· )?([JRS]\d\d) .*\.html$/.exec(path)
  if (chem) return shown('chem-9b-' + chem[1].toLowerCase())
  if (path.startsWith(EM.dir + '/')) return shown(EM.slug) && /^[^/]+\/(电磁感应 2\.1\.html|效果图\/.*)$/.test(path)
  if (singles.some(x => x[2] === path)) return shown(singles.find(x => x[2] === path)[0])
  return !partial && (path === '九下化学/选题/全册分配.json' || /^九下化学\/src\/[^/]+\/[^/]+\/data\.json$/.test(path)) // 只在重新生成目录时用到
}
