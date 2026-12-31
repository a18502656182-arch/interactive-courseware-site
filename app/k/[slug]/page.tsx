import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card, Tag } from '@/components/Card'
import { Header } from '@/components/Header'
import { Icon } from '@/components/Icon'
import { canOpen } from '@/lib/access'
import { currentUser } from '@/lib/session'
import { access } from '@/lib/shop'
import { Unlock } from '@/components/Forms'
import { cover, coursewares, find, groupOf } from '@/lib/catalog'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = find((await params).slug)
  return c ? { title: c.title, description: c.summary } : {}
}

export default async function Page({ params }: Props) {
  const c = find((await params).slug)
  if (!c) notFound()
  const open = await canOpen(c.slug), group = groupOf(c), user = await currentUser(), credits = user ? access(user.id).credits : 0
  const near = coursewares.filter(x => groupOf(x) === group && x.section === c.section && x.slug !== c.slug).slice(0, 3)
  const link = (o: Record<string, string>) => '/?' + new URLSearchParams(o)
  return <>
    <Header />
    <main className="wrap">
      <p className="crumb"><Link href={link({ group })}>{group}</Link><Icon name="chevron-right" />{c.topic
        ? <Link href="/?topic=1">专题课件</Link>
        : <><Link href={link({ group, volume: c.volume })}>{c.volume}</Link><Icon name="chevron-right" /><Link href={link({ group, volume: c.volume, section: c.section })}>{c.section}</Link></>}</p>
      <div className="intro">
        <img src={cover(c.slug)} width={640} height={400} alt="" />
        <div>
          <Tag c={c} />
          <h1>{c.title}</h1>
          <p>{c.summary}</p>
          <dl><dt>教材</dt><dd>{c.version} {group} {c.volume}</dd><dt>位置</dt><dd>{c.section} · {c.lesson}</dd>{c.scenes.length > 0 && <><dt>内容</dt><dd>{c.scenes.length} 个互动场景</dd></>}</dl>
          {open
            ? <Link className="btn big" href={`/play/${c.slug}`}><Icon name="play" />打开课件</Link>
            : <>{credits > 0 ? <Unlock slug={c.slug} credits={credits} /> : <Link className="btn big" href="/buy"><Icon name="lock" />解锁课件</Link>}{c.scenes.length > 0 && <p className="note">解锁前可以先看下面的场景预览</p>}</>}
        </div>
      </div>
      {c.scenes.length > 0 && <><h2>场景预览</h2>
        <ul className="scenes">{c.scenes.map((x, i) => <li key={x.name}>
          <img src={`/media/${c.slug}/${i + 1}.webp`} width={960} height={600} alt="" loading="lazy" />
          <h3>{x.name}</h3>{x.question && <p>{x.question}</p>}
        </li>)}</ul></>}
      {near.length > 0 && <><h2>{c.topic ? '其他专题' : '同一章的课件'}</h2><div className="cards">{near.map(x => <Card key={x.slug} c={x} inBook />)}</div></>}
    </main>
  </>
}
