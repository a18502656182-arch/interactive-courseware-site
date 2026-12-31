import type { Metadata } from 'next'
import Link from 'next/link'
import { signOut } from '@/app/actions'
import { Card } from '@/components/Card'
import { PasswordForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { coursewares } from '@/lib/catalog'
import { isAdmin, needUser } from '@/lib/session'
import { access, myOrders, planName, yuan } from '@/lib/shop'

export const metadata: Metadata = { title: '我的课件', robots: { index: false } }
const day = (t: number) => new Date(t).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' })

export default async function Page() {
  const u = await needUser('/mine'), a = access(u.id), orders = myOrders(u.id)
  const mine = a.slugs.flatMap(s => coursewares.find(c => c.slug === s) ?? [])
  return <><Header active="mine" /><main className="wrap">
    <h1 className="title">我的课件</h1>
    <div className="status"><div><strong>{a.forever ? '永久会员' : `剩余 ${a.credits} 个名额`}</strong><span>{u.email} · 编号 {u.id}</span></div>{!a.forever && <Link className="btn" href="/buy">购买或兑换</Link>}{await isAdmin() && <Link className="btn soft" href="/admin">管理</Link>}<form action={signOut}><button className="btn soft">退出登录</button></form></div>
    <h2>{a.forever ? '全部课件' : '已解锁的课件'}</h2>
    {a.forever ? <p>所有课件都可以直接打开，<Link className="link" href="/">去找课件</Link>。</p> : mine.length ? <div className="cards">{mine.map(c => <Card key={c.slug} c={c} />)}</div> : <p>还没有解锁课件。{a.credits ? '你有名额可用，' : ''}<Link className="link" href="/">去找课件</Link>。</p>}
    {orders.length > 0 && <><h2>购买记录</h2><div className="table"><table><thead><tr><th>日期</th><th>套餐</th><th>金额</th><th>状态</th><th>订单号</th></tr></thead><tbody>{orders.map(o => <tr key={o.no}><td>{day(o.created_at)}</td><td>{planName(o.plan)}</td><td>¥{yuan(o.cents)}</td><td>{o.status === 'paid' ? '已付款' : '已退款'}</td><td>{o.no}</td></tr>)}</tbody></table></div></>}
    <h2>修改密码</h2><div className="sheet narrow left"><PasswordForm /></div>
  </main></>
}
