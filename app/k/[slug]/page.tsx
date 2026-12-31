import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Header } from '@/components/Header'
import { canOpen } from '@/lib/access'
import { cover, coursewares, find, subjectOf } from '@/lib/catalog'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = find((await params).slug)
  return c ? { title: c.title, description: c.summary } : {}
}

export default async function Page({ params }: Props) {
  const c = find((await params).slug)
  if (!c) notFound()
  const open = await canOpen(c.slug), subject = subjectOf(c)
  const near = coursewares.filter(x => x.section === c.section && x.slug !== c.slug).slice(0, 4)
  return <>
    <div className="hero slim"><Header />
      <div className="wrap lead">
        <div>
          <p className="crumb"><Link href={`/?subject=${c.subject}#catalog`}>{subject.name}</Link><span>/</span><Link href={`/?subject=${c.subject}&section=${encodeURIComponent(c.section)}#catalog`}>{c.section}</Link><span>/</span>{c.lesson}</p>
          <h1>{c.title}</h1>
          <p>{c.summary}</p>
          {open
            ? <div className="row"><Link className="btn hot" href={`/play/${c.slug}`}>打开课件</Link><span className="note">免费，不用登录</span></div>
            : <div className="row"><span className="btn off">购买功能准备中</span><span className="note">付费课件，现在可以看下面的场景预览</span></div>}
        </div>
        <div className="shot"><img src={`/media/${c.slug}/1.webp`} width={960} height={600} alt={c.scenes[0].name} /></div>
      </div>
    </div>
    <main className="wrap detail">
      <h2>这个课件里有 {c.scenes.length} 个场景</h2>
      <ul className="scenes">{c.scenes.map((x, i) => <li key={x.name}>
        <img src={`/media/${c.slug}/${i + 1}.webp`} width={960} height={600} alt="" loading="lazy" />
        <h3>{x.name}</h3>{x.question && <p>{x.question}</p>}
      </li>)}</ul>
      {near.length > 0 && <><h2>同一章的课件</h2>
        <ul className="cards four">{near.map(x => <li key={x.slug}><Link href={`/k/${x.slug}`}>
          <img src={cover(x.slug)} width={640} height={400} alt="" loading="lazy" />
          <div><h3>{x.title}</h3><p>{x.lesson} · {x.scenes.length} 个场景{x.free && <b>免费</b>}</p></div>
        </Link></li>)}</ul></>}
    </main>
  </>
}
