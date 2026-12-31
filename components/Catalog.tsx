'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { groupOf, type Courseware } from '@/lib/catalog'
import { Card } from './Card'
import { Header } from './Header'
import { Icon, type IconName } from './Icon'

type State = { q: string; topic: boolean; stage: string; group: string; volume: string; section: string; price: string; view: string }
const icons: Record<string, IconName> = { 化学: 'flask-conical', 物理: 'atom', 数学: 'pi', 科学: 'microscope' }
const plain = (s: string) => s.toLowerCase().replace(/[\s·、，。？《》（）()]/g, '')
const uniq = <T,>(a: T[]) => [...new Set(a)]
const none = { topic: false, group: '', volume: '', section: '' }

export function Catalog({ items }: { items: Courseware[] }) {
  // 直接读网址，从课件页返回时才能还原刚才的筛选
  const query = useSearchParams(), get = (k: string) => query.get(k) ?? ''
  const [s, set] = useState<State>(() => ({ q: get('q'), topic: get('topic') === '1', stage: get('stage'), group: get('group'), volume: get('volume'), section: get('section'), price: get('price'), view: get('view') }))
  const [filter, setFilter] = useState(false) // 手机上筛选区默认收起
  const change = (part: Partial<State>) => set(old => ({ ...old, ...part }))

  // 筛选条件写进网址，刷新、返回、发给同事都能还原
  useEffect(() => {
    const p = new URLSearchParams()
    for (const k of ['q', 'stage', 'group', 'volume', 'section', 'price', 'view'] as const) if (s[k].trim()) p.set(k, s[k].trim())
    if (s.topic) p.set('topic', '1')
    const url = p.size ? `/?${p}` : '/'
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url)
  }, [s])

  const groups = useMemo(() => uniq(items.map(groupOf)).map(name => {
    const all = items.filter(c => groupOf(c) === name)
    return { name, stage: all[0].stage, subject: all[0].subject, count: all.length, volumes: uniq(all.map(c => c.volume)).map(v => {
      const l = all.filter(c => c.volume === v)
      return { name: v, version: l[0].version, sections: uniq(l.filter(c => !c.topic).map(c => c.section)) }
    }) }
  }), [items])
  // 科目少时默认全部展开；多了以后只展开前两个和正在看的那个
  const [open, setOpen] = useState<string[]>(() => uniq([...groups.slice(0, 2).map(g => g.name), s.group]))
  const toggle = (name: string) => setOpen(o => o.includes(name) ? o.filter(x => x !== name) : [...o, name])

  const index = useMemo(() => new Map(items.map(c => [c.slug, plain([c.title, groupOf(c), c.version, c.volume, c.section, c.lesson, c.summary, ...c.scenes.flatMap(x => [x.name, x.question])].join(' '))])), [items])
  const words = s.q.split(/\s+/).map(plain).filter(Boolean)
  const shown = items.filter(c => words.every(w => index.get(c.slug)!.includes(w))
    && (!s.price || c.free === (s.price === 'free')) && (!s.stage || c.stage === s.stage) && (!s.topic || c.topic)
    && (!s.group || groupOf(c) === s.group) && (!s.volume || c.volume === s.volume) && (!s.section || c.section === s.section))
  if (!s.group && !words.length) shown.sort((a, b) => Number(b.free) - Number(a.free))

  const stages = uniq(items.map(c => c.stage)).sort((a, b) => '小初高'.indexOf(a[0]) - '小初高'.indexOf(b[0]))
  const title = s.section || (s.group ? `${s.group}${s.volume ? ' ' + s.volume : ''}` : s.topic ? '专题课件' : s.stage ? `${s.stage}课件` : '全部课件')

  return <>
    <Header active={s.topic ? 'topic' : 'find'} onTopic={topic => change({ ...none, stage: '', q: '', price: '', topic })}
      search={<div className="find" role="search"><Icon name="search" /><input id="q" type="search" value={s.q} aria-label="搜索课件" placeholder="搜索课件、知识点或教材" onChange={e => change({ q: e.target.value, ...none, stage: '' })} /></div>} />
    <div className="shell">
      <button className="filter" aria-expanded={filter} onClick={() => setFilter(!filter)}><Icon name="library" /><span>{s.group || s.topic || s.stage ? title : '按教材筛选'}</span><Icon name="chevron-down" /></button>
      <aside aria-label="按教材筛选" className={filter ? 'show' : undefined}>
        <button className="all" aria-pressed={!s.group && !s.topic && !s.stage} onClick={() => change({ ...none, stage: '' })}><Icon name="library" /><span>全部课件</span><small>{items.length}</small></button>
        <div className="seg" role="group" aria-label="学段">{['', ...stages].map(x => <button key={x} aria-pressed={s.stage === x} onClick={() => change({ ...none, stage: x })}>{x || '全部'}</button>)}</div>
        {groups.filter(g => !s.stage || g.stage === s.stage).map(g => {
          const on = s.group === g.name, isOpen = open.includes(g.name)
          const volume = g.volumes.find(v => on && v.name === s.volume) ?? g.volumes[0]
          return <div className="group" key={g.name}>
            <div className="name">
              <button aria-pressed={on && !s.section} onClick={() => { change({ ...none, group: g.name }); if (!isOpen) toggle(g.name) }}><Icon name={icons[g.subject] ?? 'book-marked'} /><span>{g.name}</span><small>{g.count}</small></button>
              <button className="fold" aria-expanded={isOpen} aria-label={`${isOpen ? '收起' : '展开'}${g.name}`} onClick={() => toggle(g.name)}><Icon name="chevron-down" /></button>
            </div>
            {isOpen && <>
              {g.volumes.length > 1
                ? <label className="vol"><span className="sr">{g.name}的教材</span><select id={`vol-${g.name}`} value={volume.name} onChange={e => change({ ...none, group: g.name, volume: e.target.value })}>{g.volumes.map(v => <option key={v.name} value={v.name}>{v.version} · {v.name}</option>)}</select></label>
                : <p>{volume.version} · {volume.name}</p>}
              <ul>{volume.sections.map(x => { const [no, ...rest] = x.split(' '); return <li key={x}><button aria-pressed={on && s.section === x} onClick={() => { change({ ...none, group: g.name, volume: volume.name, section: x }); setFilter(false) }}>{rest.length ? <><i>{no}</i>{rest.join(' ')}</> : no}</button></li> })}</ul>
            </>}
          </div>
        })}
        <button className="topic" aria-pressed={s.topic} onClick={() => change({ ...none, stage: '', topic: true })}><Icon name="folders" /><span>专题课件</span><Icon name="chevron-right" /></button>
      </aside>
      <main>
        <div className="bar">
          <h1>{title}</h1><p role="status">共 {shown.length} 个课件</p>
          <div className="price" role="group" aria-label="价格">{[['', '全部'], ['free', '免费'], ['paid', '付费']].map(([v, n]) => <button key={v} aria-pressed={s.price === v} onClick={() => change({ price: v })}>{n}</button>)}</div>
          <div className="view" role="group" aria-label="显示方式">
            <button aria-pressed={!s.view} aria-label="卡片" title="卡片" onClick={() => change({ view: '' })}><Icon name="layout-grid" /></button>
            <button aria-pressed={s.view === 'list'} aria-label="列表" title="列表" onClick={() => change({ view: 'list' })}><Icon name="list" /></button>
          </div>
        </div>
        {shown.length
          ? <div className={s.view === 'list' ? 'cards rows' : 'cards'}>{shown.map(c => <Card key={c.slug} c={c} inBook={!!s.group} />)}</div>
          : <div className="none"><h2>没有找到课件</h2><p>换个说法试试，或者清除筛选条件。</p><button className="btn" onClick={() => set({ ...none, q: '', stage: '', price: '', view: s.view })}>清除筛选</button></div>}
      </main>
    </div>
  </>
}
