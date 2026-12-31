import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { Player } from '@/components/Player'
import { canOpen } from '@/lib/access'
import { find } from '@/lib/catalog'

type Props = { params: Promise<{ slug: string }> }
export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: find((await params).slug)?.title, robots: { index: false } }
}

export default async function Page({ params }: Props) {
  const c = find((await params).slug)
  if (!c) notFound()
  if (!await canOpen(c.slug)) redirect(`/k/${c.slug}`)
  return <Player slug={c.slug} title={c.title} />
}
