import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { CopyCode, WaitPaid } from '@/components/Forms'
import { Header } from '@/components/Header'
import { getOrder, planName, showCode, yuan } from '@/lib/shop'

export const metadata: Metadata = { title: '付款结果', robots: { index: false }, referrer: 'no-referrer' }

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const o = getOrder((await params).no)
  if (!o) notFound()
  return <><Header active="buy" /><main className="wrap"><div className="sheet narrow center">
    <h1>{{ pending: '等待付款结果', paid: '付款成功', refunded: '已退款' }[o.status]}</h1>
    {o.status === 'pending' ? <WaitPaid no={o.no} /> : o.status === 'refunded' ? <p>这笔订单已经退款，兑换码已作废。</p> : <>
      <p>{o.user_id ? '会员已经开通。下面是这笔订单的兑换码，请截图或复制保存，忘记密码时用它重设。' : '这是你的兑换码，请马上截图或复制保存。'}</p>
      <CopyCode code={showCode(o.code!)} />
      {o.user_id ? <Link className="btn big" href="/">去找课件</Link> : <><Link className="btn big" href={`/login?mode=register&order=${o.no}`}>用它注册并开通</Link><p className="fine">已有账号？<Link className="link" href="/login?next=/buy">登录后兑换</Link></p></>}
    </>}
    <p className="fine">{planName(o.plan)} · ¥{yuan(o.cents)}<br />订单号 {o.no}</p>
  </div></main></>
}
