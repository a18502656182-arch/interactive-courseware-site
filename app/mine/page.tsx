import type { Metadata } from 'next'
import Link from 'next/link'
import { signOut } from '@/app/actions'
import { Card } from '@/components/Card'
import { RedeemForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { coursewares } from '@/lib/catalog'
import { needUser } from '@/lib/session'
import { membership, myOrders, planName, recent, yuan } from '@/lib/shop'
import { day } from '@/lib/time'

export const metadata: Metadata = { title: '我的课件', robots: { index: false } }

export default async function Page() {
  const u = await needUser('/mine'), m = membership(u.id), orders = myOrders(u.id)
  const seen = recent(u.id).flatMap(s => coursewares.find(c => c.slug === s) ?? [])
  return <><Header active="mine" /><main className="wrap">
    <h1 className="title">我的课件</h1>
    <div className="status"><div><strong>{u.admin ? '管理员' : m.forever ? '永久会员' : m.active ? `会员到 ${day(m.until)}` : m.until ? `会员已在 ${day(m.until)} 到期` : '还不是会员'}</strong><span>{u.name} · 编号 {u.id}</span></div>{!u.admin && !m.forever && <Link className="btn" href="/buy">{m.until ? '续费' : '开通会员'}</Link>}{!!u.admin && <Link className="btn" href="/admin">管理</Link>}<form action={signOut}><button className="btn soft">退出登录</button></form></div>
    <h2>最近打开</h2>
    {seen.length ? <div className="cards">{seen.map(c => <Card key={c.slug} c={c} />)}</div> : <p>还没有打开过课件，<Link className="link" href="/">去找课件</Link>。</p>}
    {!u.admin && <div className="two equal">{!m.forever && <section className="sheet"><h2>使用兑换码</h2><RedeemForm /></section>}<section className="sheet"><h2>修改密码</h2><p>用这个账号用过的兑换码重设密码，重设后其他设备会退出登录。</p><Link className="btn soft gap" href="/login?mode=reset">重设密码</Link></section></div>}
    {orders.length > 0 && <><h2>购买记录</h2><div className="table"><table><thead><tr><th>日期</th><th>会员</th><th>金额</th><th>状态</th><th>订单号</th></tr></thead><tbody>{orders.map(o => <tr key={o.no}><td>{day(o.created_at)}</td><td>{planName(o.plan)}</td><td>¥{yuan(o.cents)}</td><td>{o.status === 'paid' ? '已付款' : '已退款'}</td><td><Link className="link" href={`/pay/${o.no}`}>{o.no}</Link></td></tr>)}</tbody></table></div></>}
  </main></>
}
