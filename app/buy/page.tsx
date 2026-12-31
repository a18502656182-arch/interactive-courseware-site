import type { Metadata } from 'next'
import Link from 'next/link'
import { BuyForm, FindOrder, RedeemForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { currentUser, lastOrder } from '@/lib/session'
import { getOrder, membership, plans, yuan } from '@/lib/shop'
import { day } from '@/lib/time'
import { canPay } from '@/lib/zpay'

export const metadata: Metadata = { title: '购买与兑换' }

export default async function Page() {
  const u = await currentUser(), m = u && membership(u.id), last = getOrder(await lastOrder() ?? '')
  return <><Header active="buy" /><main className="wrap">
    <h1 className="title">购买与兑换</h1>
    <p className="under">{m?.forever ? '你已经是永久会员，全部课件都能打开。' : m?.active ? `你的会员到 ${day(m.until)}，续费会在这之后顺延。` : u ? '你现在不是会员，购买或兑换后可以打开全部课件。' : '开通会员后，全部课件都能打开。标着“免费”的不用开通。'}</p>
    <div className="two">
      <section className="sheet"><h2>选择会员</h2>
        {m?.forever ? <p>不用再买了，<Link className="link" href="/">去找课件</Link>。</p> : <>
          <BuyForm can={canPay()} plans={plans().map(p => ({ id: p.id, name: p.name, price: yuan(p.cents), text: p.days ? `${p.days} 天，全部课件` : '长期有效，含以后新增' }))} />
          <ul className="fine dots">{u ? <li>付款后会员时间自动加到账号 {u.name}。</li> : <li>不用先注册。付款后会给你一个兑换码，用它注册账号并开通会员。已有账号请先<Link className="link" href="/login?next=/buy">登录</Link>。</li>}<li>请保存好兑换码，忘记密码时要用它重设。</li><li>付款前请看<Link className="link" href="/terms">购买与隐私说明</Link>。</li></ul></>}
      </section>
      <div className="stack">
        <section className="sheet"><h2>使用兑换码</h2>{u ? <RedeemForm /> : <><p>没有账号，用兑换码注册就会开通。已有账号，登录后再兑换。</p><div className="row"><Link className="btn" href="/login?mode=register">注册</Link><Link className="btn soft" href="/login?next=/buy">登录</Link></div></>}</section>
        <section className="sheet"><h2>找回兑换码</h2>{last && last.status !== 'pending' && <p className="tip">这台设备上次买的是 {day(last.created_at)} 的订单，<Link className="link" href={`/pay/${last.no}`}>查看兑换码</Link>。</p>}<FindOrder /></section>
      </div>
    </div>
  </main></>
}
