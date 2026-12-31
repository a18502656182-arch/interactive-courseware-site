'use client'
import Link from 'next/link'
import { cover, groupOf, type Courseware } from '@/lib/catalog'
import { Icon } from './Icon'
import { useMe } from './User'

export function Tag({ c }: { c: Courseware }) {
  const me = useMe()
  if (!c.free && me?.member) return <span className="tag free">会员可用</span>
  return <span className={c.free ? 'tag free' : 'tag paid'}>{c.free ? '免费' : '会员'}</span>
}

/** inBook：已经选了某一科时，不再重复教材名，改为显示单元和课题 */
export function Card({ c, inBook }: { c: Courseware; inBook?: boolean }) {
  return <Link className="card" href={`/k/${c.slug}`}>
    <span className="im"><img src={cover(c.slug)} width={640} height={360} alt="" loading="lazy" /></span>
    <span className="tx">
      <strong>{c.title}</strong><Tag c={c} />
      <small>{inBook ? `${c.section.split(' ')[0]} · ${c.lesson}` : `${groupOf(c)} · ${c.topic ? '专题' : c.volume}`}</small><Icon name="arrow-up-right" />
    </span>
  </Link>
}
