import Link from 'next/link'
import { cover, groupOf, type Courseware } from '@/lib/catalog'
import { Icon } from './Icon'

export const Tag = ({ free }: { free: boolean }) => <span className={free ? 'tag free' : 'tag paid'}>{free ? '免费' : '付费'}</span>

/** inBook：已经选了某一科时，不再重复教材名，改为显示单元和课题 */
export function Card({ c, inBook }: { c: Courseware; inBook?: boolean }) {
  return <Link className="card" href={`/k/${c.slug}`}>
    <span className="im"><img src={cover(c.slug)} width={640} height={360} alt="" loading="lazy" /></span>
    <span className="tx">
      <strong>{c.title}</strong><Tag free={c.free} />
      <small>{inBook ? `${c.section.split(' ')[0]} · ${c.lesson}` : `${groupOf(c)} · ${c.topic ? '专题' : c.volume}`}</small><Icon name="arrow-up-right" />
    </span>
  </Link>
}
