import type { Metadata } from 'next'
import { Header } from '@/components/Header'
import settings from '@/content/settings.json'
import { DAILY_UNLOCKS } from '@/lib/shop'

export const metadata: Metadata = { title: '购买与隐私说明' }

export default function Page() {
  return <><Header /><main className="wrap prose"><h1>购买与隐私说明</h1><p>请在注册和付款前阅读。</p>
    <section><h2>你买到的是什么</h2><p>购买后得到的是课件的使用权，绑定在你的账号上。按数量购买的名额不会过期，解锁后的课件长期可用。永久会员可以使用网站上的全部课件，包括以后新增的。</p><p>每天最多新解锁 {DAILY_UNLOCKS} 个课件，同一账号最多同时在 3 台设备上登录。</p></section>
    <section><h2>可以怎么用</h2><p>可以用于你自己的备课和课堂教学。请不要把课件转卖、公开传播，或把账号分给多人使用。付费课件的画面上会显示你的用户编号。</p></section>
    <section><h2>退款</h2><p>如果课件打不开或和介绍明显不符，请联系我们处理。退款后，这笔订单解锁的课件会一起收回。</p></section>
    {settings.contact && <section><h2>联系我们</h2><p>{settings.contact}</p></section>}
    <section><h2>我们保存哪些信息</h2><p>你的邮箱、加密后的密码、登录记录、购买和解锁记录。这些信息只用来提供登录、购买和客服服务，不会卖给别人。</p><p>付款由第三方支付平台完成，我们只收到订单号、金额和付款结果，看不到你的支付宝账号和密码。</p><p>想删除账号和相关信息，可以联系我们。</p></section>
  </main></>
}
