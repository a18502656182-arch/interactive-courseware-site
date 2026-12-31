import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { WaitPaid } from '@/components/Forms'
import { Header } from '@/components/Header'
import { needUser } from '@/lib/session'
import { access, getOrder, planName, yuan } from '@/lib/shop'

export const metadata: Metadata = { title: '付款结果', robots: { index: false } }

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params, u = await needUser(`/pay/${encodeURIComponent(no)}`), o = getOrder(no)
  if (!o || o.user_id !== u.id) notFound()
  const a = access(u.id)
  return <><Header active="buy" /><main className="wrap"><div className="sheet narrow center">
    <h1>{{ pending: '等待付款结果', paid: '付款成功', refunded: '已退款' }[o.status]}</h1>
    {o.status === 'pending' ? <WaitPaid no={no} /> : o.status === 'paid' ? <><p>{a.forever ? '全部课件都可以打开了。' : `你现在有 ${a.credits} 个课件名额，选好课件后点解锁就能用。`}</p><Link className="btn big" href="/">去找课件</Link></> : <p>这笔订单已经退款。</p>}
    <p className="fine">{planName(o.plan)} · ¥{yuan(o.cents)}<br />订单号 {o.no}</p>
  </div></main></>
}
