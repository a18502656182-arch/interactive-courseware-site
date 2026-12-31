import type { Metadata } from 'next'
import Link from 'next/link'
import { BuyForm, RedeemForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { currentUser } from '@/lib/session'
import { access, DAILY_UNLOCKS, plans, yuan } from '@/lib/shop'
import { canPay } from '@/lib/zpay'

export const metadata: Metadata = { title: '购买与兑换' }
export const dynamic = 'force-dynamic'
const about = { one: '任选 1 个付费课件，长期可用', five: '任选 5 个付费课件，长期可用', forever: '全部课件都能用，包括以后新增的' }

export default async function Page() {
  const u = await currentUser(), a = u && access(u.id)
  return <><Header active="buy" /><main className="wrap">
    <h1 className="title">购买与兑换</h1>
    <p className="under">{a ? a.forever ? '你已经是永久会员，全部课件都能打开。' : `你现在有 ${a.credits} 个课件名额。` : '免费课件不用购买，直接打开就能用。'}</p>
    <div className="two">
      <section className="sheet"><h2>选择套餐</h2>
        {a?.forever ? <p>不用再买了，<Link className="link" href="/">去找课件</Link>。</p> : <>
          {!u && <p className="tip">购买前请先<Link className="link" href="/login?next=/buy">登录或注册</Link>，买到的课件会绑定到你的账号。</p>}
          <BuyForm can={canPay()} plans={plans().map(p => ({ id: p.id, name: p.name, price: yuan(p.cents), text: about[p.id] }))} />
          <ul className="fine dots"><li>名额可以累加，不会过期。解锁过的课件重复打开不再扣名额。</li><li>为防止批量搬运，每天最多新解锁 {DAILY_UNLOCKS} 个课件。</li><li>付款前请看<Link className="link" href="/terms">购买与隐私说明</Link>。</li></ul></>}
      </section>
      <section className="sheet"><h2>使用兑换码</h2>{u ? <RedeemForm /> : <p>请先<Link className="link" href="/login?next=/buy">登录或注册</Link>，再输入兑换码。</p>}</section>
    </div>
  </main></>
}
