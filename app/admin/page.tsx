import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { db } from '@/lib/db'
import { isAdmin } from '@/lib/session'
import { membership, planName, plans, showCode, yuan, type Order } from '@/lib/shop'
import { day, time } from '@/lib/time'

export const metadata: Metadata = { title: '管理', robots: { index: false } }
type Code = { code: string; plan: string; days: number; note: string; created_at: number; used_at: number | null; disabled: number; name: string | null }

export default async function Page({ searchParams }: { searchParams: Promise<{ find?: string }> }) {
  if (!await isAdmin()) notFound()
  const find = String((await searchParams).find ?? '').trim().slice(0, 100), like = `%${find.replace(/[%_\\]/g, '')}%`, bare = `%${find.toUpperCase().replace(/[^A-Z0-9]/g, '') || '-'}%`
  const sum = db().prepare("SELECT (SELECT count(*) FROM users WHERE admin = 0) users, (SELECT count(*) FROM orders WHERE status = 'paid') paid, (SELECT coalesce(sum(cents), 0) FROM orders WHERE status = 'paid') cents").get() as { users: number; paid: number; cents: number }
  const orders = db().prepare("SELECT o.*, u.name FROM orders o LEFT JOIN codes c ON c.code = o.code LEFT JOIN users u ON u.id = coalesce(c.used_by, o.user_id) WHERE o.status != 'pending' AND (u.name LIKE ? OR o.no LIKE ? OR o.trade_no LIKE ? OR o.code LIKE ?) ORDER BY o.created_at DESC LIMIT 100").all(like, like, like, bare) as (Order & { name: string | null })[]
  const codes = db().prepare("SELECT c.*, u.name FROM codes c LEFT JOIN users u ON u.id = c.used_by WHERE ? = '' OR c.code LIKE ? OR c.note LIKE ? OR u.name LIKE ? ORDER BY c.created_at DESC, c.rowid DESC LIMIT 200").all(find, bare, like, like) as Code[]
  const users = db().prepare('SELECT id, name, created_at FROM users WHERE admin = 0 AND (name LIKE ? OR id = ?) ORDER BY id DESC LIMIT 50').all(like, Number(find) || 0) as { id: number; name: string; created_at: number }[]
  const state = (id: number) => { const m = membership(id); return m.forever ? '永久会员' : m.until ? `${m.active ? '会员到' : '已到期'} ${day(m.until)}` : '没有会员' }
  return <><Header /><main className="wrap">
    <h1 className="title">管理</h1><p className="under">{sum.users} 个用户，{sum.paid} 笔已付款订单，共 ¥{yuan(sum.cents)}</p>
    <div className="two">
      <section className="sheet"><h2>生成兑换码</h2><AdminForm button="生成"><input type="hidden" name="do" value="codes" /><label htmlFor="cplan">卡种</label><select id="cplan" name="plan">{plans().map(p => <option key={p.id} value={p.id}>{p.name}{p.days ? `（${p.days} 天）` : ''}</option>)}<option value="trial">试用卡（天数在下面填）</option></select><div className="pair even"><div><label htmlFor="count">数量</label><input id="count" name="count" type="number" min={1} max={500} defaultValue={10} required /></div><div><label htmlFor="days">试用天数</label><input id="days" name="days" type="number" min={1} max={29} defaultValue={3} /></div></div><label htmlFor="note">备注</label><input id="note" name="note" maxLength={60} placeholder="例如 淘宝 1 月" /></AdminForm></section>
      <section className="sheet"><h2>会员价格</h2>{plans().map(p => <AdminForm key={p.id} button="保存" className="line"><input type="hidden" name="do" value="price" /><input type="hidden" name="plan" value={p.id} /><label htmlFor={`price-${p.id}`}>{p.name}</label><input id={`price-${p.id}`} name="price" inputMode="decimal" defaultValue={yuan(p.cents)} /></AdminForm>)}<p className="fine">改完立刻生效，已经下的订单不变。</p></section>
    </div>
    <form className="pair seek"><label className="sr" htmlFor="find">查找</label><input id="find" name="find" type="search" defaultValue={find} placeholder="用户名、编号、订单号、兑换码或备注" /><button className="btn">查找</button></form>
    <h2>订单</h2><p className="fine">退款要先在 ZPay 后台把钱退给用户，再点“收回”，这笔订单的兑换码会作废，会员时间一起扣掉。</p>
    <div className="table"><table><thead><tr><th>付款时间</th><th>用户</th><th>会员</th><th>金额</th><th>订单号</th><th></th></tr></thead><tbody>{orders.map(o => <tr key={o.no}><td>{time(o.paid_at)}</td><td>{o.name ?? '还没注册'}</td><td>{planName(o.plan)}</td><td>¥{yuan(o.cents)}</td><td>{o.no}</td><td>{o.status === 'paid' ? <AdminForm button="收回" sure={`确定收回 ${o.name ?? '这位买家'} 这笔 ¥${yuan(o.cents)} 订单的会员吗？请先在 ZPay 后台退款。`}><input type="hidden" name="do" value="refund" /><input type="hidden" name="no" value={o.no} /></AdminForm> : '已退款'}</td></tr>)}</tbody></table>{!orders.length && <p>没有已付款的订单。</p>}</div>
    <h2>用户</h2><div className="table"><table><thead><tr><th>编号</th><th>用户名</th><th>注册</th><th>会员</th><th></th></tr></thead><tbody>{users.map(x => <tr key={x.id}><td>{x.id}</td><td>{x.name}</td><td>{time(x.created_at)}</td><td>{state(x.id)}</td><td><AdminForm button="重设密码" sure={`确定给 ${x.name} 重设密码吗？原密码会失效。`}><input type="hidden" name="do" value="password" /><input type="hidden" name="name" value={x.name} /></AdminForm></td></tr>)}</tbody></table>{!users.length && <p>没有用户。</p>}</div>
    <h2>兑换码</h2><div className="table"><table><thead><tr><th>兑换码</th><th>卡种</th><th>备注</th><th>生成</th><th>使用者</th><th></th></tr></thead><tbody>{codes.map(c => <tr key={c.code}><td>{showCode(c.code)}</td><td>{planName(c.plan)}{c.plan === 'trial' ? ` ${c.days} 天` : ''}</td><td>{c.note}</td><td>{time(c.created_at)}</td><td>{c.name}</td><td>{c.disabled ? '已作废' : <AdminForm button="作废" sure={c.name ? `${c.name} 已经用了这个兑换码。作废会同时扣掉对应的会员时间，确定吗？` : '确定作废这个兑换码吗？'}><input type="hidden" name="do" value="disable" /><input type="hidden" name="code" value={c.code} /></AdminForm>}</td></tr>)}</tbody></table>{!codes.length && <p>没有兑换码。</p>}</div>
  </main></>
}
