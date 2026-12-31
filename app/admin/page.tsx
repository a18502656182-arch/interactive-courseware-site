import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { db } from '@/lib/db'
import { isAdmin } from '@/lib/session'
import { planName, plans, showCode, yuan, type Order } from '@/lib/shop'

export const metadata: Metadata = { title: '管理', robots: { index: false } }
const time = (t: number | null) => t ? new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short' }) : ''

export default async function Page({ searchParams }: { searchParams: Promise<{ find?: string }> }) {
  if (!await isAdmin()) notFound()
  const find = String((await searchParams).find ?? '').trim().slice(0, 100), like = `%${find.replace(/[%_\\]/g, '')}%`, bare = `%${find.toUpperCase().replace(/[^A-Z0-9]/g, '') || '-'}%`
  const sum = db().prepare("SELECT (SELECT count(*) FROM users) users, (SELECT count(*) FROM orders WHERE status = 'paid') paid, (SELECT coalesce(sum(cents), 0) FROM orders WHERE status = 'paid') cents").get() as { users: number; paid: number; cents: number }
  const orders = db().prepare("SELECT o.*, u.email FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status != 'pending' AND (u.email LIKE ? OR o.no LIKE ? OR o.trade_no LIKE ?) ORDER BY o.created_at DESC LIMIT 100").all(like, like, like) as (Order & { email: string })[]
  const codes = db().prepare('SELECT c.*, u.email FROM codes c LEFT JOIN users u ON u.id = c.used_by WHERE ? = \'\' OR c.code LIKE ? OR c.note LIKE ? OR u.email LIKE ? ORDER BY c.created_at DESC, c.rowid DESC LIMIT 100').all(find, bare, like, like) as { code: string; plan: string; note: string; created_at: number; used_at: number | null; disabled: number; email: string | null }[]
  const users = find ? db().prepare('SELECT u.id, u.email, u.created_at, (SELECT max(forever) FROM entitlements e WHERE e.user_id = u.id AND revoked_at IS NULL) forever, (SELECT coalesce(sum(total - used), 0) FROM entitlements e WHERE e.user_id = u.id AND revoked_at IS NULL) credits FROM users u WHERE u.email LIKE ? OR u.id = ? LIMIT 20').all(like, Number(find) || 0) as { id: number; email: string; created_at: number; forever: number | null; credits: number }[] : []
  return <><Header /><main className="wrap">
    <h1 className="title">管理</h1><p className="under">{sum.users} 个用户，{sum.paid} 笔已付款订单，共 ¥{yuan(sum.cents)}</p>
    <div className="two">
      <section className="sheet"><h2>生成兑换码</h2><AdminForm button="生成"><input type="hidden" name="do" value="codes" /><label htmlFor="cplan">套餐</label><select id="cplan" name="plan">{plans().map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select><label htmlFor="count">数量</label><input id="count" name="count" type="number" min={1} max={500} defaultValue={10} required /><label htmlFor="note">备注</label><input id="note" name="note" maxLength={60} placeholder="例如 淘宝 1 月" /></AdminForm></section>
      <section className="sheet"><h2>套餐价格</h2>{plans().map(p => <AdminForm key={p.id} button="保存" className="line"><input type="hidden" name="do" value="price" /><input type="hidden" name="plan" value={p.id} /><label htmlFor={`price-${p.id}`}>{p.name}</label><input id={`price-${p.id}`} name="price" inputMode="decimal" defaultValue={yuan(p.cents)} /></AdminForm>)}<p className="fine">改完立刻生效，已经下的订单不变。</p></section>
    </div>
    <form className="pair seek"><label className="sr" htmlFor="find">查找</label><input id="find" name="find" type="search" defaultValue={find} placeholder="邮箱、用户编号、订单号或兑换码" /><button className="btn">查找</button></form>
    {users.length > 0 && <><h2>用户</h2><div className="table"><table><thead><tr><th>编号</th><th>邮箱</th><th>注册</th><th>权益</th></tr></thead><tbody>{users.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.email}</td><td>{time(x.created_at)}</td><td>{x.forever ? '永久会员' : `${x.credits} 个名额`}</td></tr>)}</tbody></table></div></>}
    <h2>订单</h2><p className="fine">退款要先在 ZPay 后台把钱退给用户，再点“收回”，这笔订单解锁的课件会一起收回。</p>
    <div className="table"><table><thead><tr><th>付款时间</th><th>邮箱</th><th>套餐</th><th>金额</th><th>订单号</th><th></th></tr></thead><tbody>{orders.map(o => <tr key={o.no}><td>{time(o.paid_at)}</td><td>{o.email}</td><td>{planName(o.plan)}</td><td>¥{yuan(o.cents)}</td><td>{o.no}</td><td>{o.status === 'paid' ? <AdminForm button="收回" sure={`确定收回 ${o.email} 这笔 ¥${yuan(o.cents)} 订单的全部权益吗？请先在 ZPay 后台退款。`}><input type="hidden" name="do" value="refund" /><input type="hidden" name="no" value={o.no} /></AdminForm> : '已退款'}</td></tr>)}</tbody></table>{!orders.length && <p>还没有已付款的订单。</p>}</div>
    <h2>兑换码</h2><div className="table"><table><thead><tr><th>兑换码</th><th>套餐</th><th>备注</th><th>生成</th><th>使用者</th><th></th></tr></thead><tbody>{codes.map(c => <tr key={c.code}><td>{showCode(c.code)}</td><td>{planName(c.plan)}</td><td>{c.note}</td><td>{time(c.created_at)}</td><td>{c.email}</td><td>{c.disabled ? '已作废' : <AdminForm button="作废" sure={c.email ? `${c.email} 已经用了这个兑换码。作废会同时收回对应的权益，确定吗？` : '确定作废这个兑换码吗？'}><input type="hidden" name="do" value="disable" /><input type="hidden" name="code" value={c.code} /></AdminForm>}</td></tr>)}</tbody></table>{!codes.length && <p>还没有兑换码。</p>}</div>
  </main></>
}
