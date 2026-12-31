import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Player } from '@/components/Player'
import { canOpen } from '@/lib/access'
import { find } from '@/lib/catalog'
import { currentUser } from '@/lib/session'
import { saw } from '@/lib/shop'

type Props = { params: Promise<{ slug: string }> }
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: find((await params).slug)?.title, robots: { index: false } }
}

export default async function Page({ params }: Props) {
  const c = find((await params).slug)
  if (!c) notFound()
  if (!await canOpen(c.slug)) redirect(`/k/${c.slug}`)
  // 付费课件带上用户编号，截图或录屏外传时能查到来源
  const u = await currentUser()
  if (u) saw(u.id, c.slug)
  return <Player slug={c.slug} title={c.title} mark={u && !c.free ? `编号 ${u.id}` : undefined} />
}
