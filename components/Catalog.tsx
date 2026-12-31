'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import type { Courseware } from '@/lib/catalog'

type Subject = { id: string; name: string; book: string }
type State = { q: string; subject: string; section: string; free: boolean }

const plain = (s: string) => s.toLowerCase().replace(/[\s·、，。？《》（）()]/g, '')

export function Catalog({ items, subjects, start }: { items: Courseware[]; subjects: Subject[]; start: State }) {
  const [s, set] = useState<State>(start)
  const change = (part: Partial<State>) => set(old => ({ ...old, ...part }))

  // 筛选条件写进网址，刷新、收藏、发给同事都能还原
  useEffect(() => {
    const p = new URLSearchParams()
    if (s.q.trim()) p.set('q', s.q.trim())
    if (s.subject) p.set('subject', s.subject)
    if (s.section) p.set('section', s.section)
    if (s.free) p.set('free', '1')
    const url = p.size ? `/?${p}` : '/'
    if (url !== location.pathname + location.search) history.replaceState(history.state, '', url + location.hash)
  }, [s])

  const index = useMemo(() => items.map(c => plain([c.title, c.section, c.lesson, c.summary, subjects.find(x => x.id === c.subject)?.name, ...c.scenes.flatMap(x => [x.name, x.question])].join(' '))), [items, subjects])
  const words = s.q.split(/\s+/).map(plain).filter(Boolean)
  const base = items.filter((c, i) => (!s.free || c.free) && words.every(w => index[i].includes(w)))
  const shown = base.filter(c => (!s.subject || c.subject === s.subject) && (!s.section || c.section === s.section))
  const sections = [...new Set(items.filter(c => !s.subject || c.subject === s.subject).map(c => c.section))]
  const groups = sections.map(name => ({ name, list: shown.filter(c => c.section === name) })).filter(g => g.list.length)
  const count = (f: (c: Courseware) => boolean) => base.filter(f).length

  return <main id="catalog" className="wrap catalog">
    <div className="search">
      <label htmlFor="q" className="sr">搜索课件</label>
      <input id="q" type="search" value={s.q} placeholder="搜课题、实验或问题，例如 溶解度、酸碱" onChange={e => change({ q: e.target.value })} />
      <label className="check" htmlFor="free"><input id="free" type="checkbox" checked={s.free} onChange={e => change({ free: e.target.checked })} />只看免费</label>
    </div>

    <div className="tabs" role="group" aria-label="学科">
      <button aria-pressed={!s.subject} onClick={() => change({ subject: '', section: '' })}>全部学科<small>{base.length}</small></button>
      {subjects.map(x => <button key={x.id} aria-pressed={s.subject === x.id} onClick={() => change({ subject: x.id, section: '' })}>{x.name}<small>{count(c => c.subject === x.id)}</small></button>)}
    </div>

    <div className="body">
      <aside aria-label="章节">
        <button aria-pressed={!s.section} onClick={() => change({ section: '' })}>全部章节</button>
        {sections.map(x => <button key={x} aria-pressed={s.section === x} onClick={() => change({ section: x })}><span>{x}</span><small>{count(c => c.section === x)}</small></button>)}
      </aside>
      <div>
        <p className="sr" role="status">找到 {shown.length} 个课件</p>
        {groups.map(g => {
          const subject = subjects.find(x => x.id === g.list[0].subject)
          return <section key={g.name}>
            <h2>{g.name}<small>{subject?.name} · {subject?.book}</small></h2>
            <ul className="cards">{g.list.map(c => <li key={c.slug}><Link href={`/k/${c.slug}`}>
              <img src={`/media/${c.slug}/cover.webp`} width={640} height={400} alt="" loading="lazy" />
              <div><h3>{c.title}</h3><p>{c.lesson} · {c.scenes.length} 个场景{c.free && <b>免费</b>}</p></div>
            </Link></li>)}</ul>
          </section>
        })}
        {!shown.length && <div className="none"><h2>没有找到课件</h2><p>换个说法试试，或者清除筛选条件。</p><button className="btn dark" onClick={() => set({ q: '', subject: '', section: '', free: false })}>清除筛选</button></div>}
        {s.subject === 'phys-high' && shown.length > 0 && <p className="soon">高中物理的其他章节还在整理，完成后会加到这里。</p>}
      </div>
    </div>
  </main>
}
