import type { Metadata } from 'next'
import { Header } from '@/components/Header'
import settings from '@/content/settings.json'

export const metadata: Metadata = { title: '购买与隐私说明' }

export default function Page() {
  return <><Header /><main className="wrap prose"><h1>购买与隐私说明</h1><p>请在注册和付款前阅读。</p>
    <section><h2>你买到的是什么</h2><p>购买的是会员资格。会员有效期内可以打开网站上的全部课件，包括新增的。月卡 30 天，季卡 90 天，年卡 365 天，永久卡长期有效。没到期时续费，时间会顺延。</p><p>付款后会得到一个兑换码，一个兑换码只能用一次。它也是找回密码的凭证，请妥善保存，不要发给别人。</p><p>同一账号最多同时在 3 台设备上登录。</p></section>
    <section><h2>可以怎么用</h2><p>可以用于你自己的备课和课堂教学。请不要把课件转卖、公开传播，或把账号分给多人使用。付费课件的画面上会显示你的用户编号。</p></section>
    <section><h2>退款</h2><p>如果课件打不开或和介绍明显不符，请联系我们处理。退款后，这笔订单对应的会员时间会一起收回。</p></section>
    {settings.contact && <section><h2>联系我们</h2><p>{settings.contact}</p></section>}
    <section><h2>我们保存哪些信息</h2><p>你的用户名、加密后的密码、登录记录、购买记录和最近打开的课件。这些信息只用来提供登录、购买和客服服务，不会卖给别人。</p><p>付款由第三方支付平台完成，我们只收到订单号、金额和付款结果，看不到你的支付宝账号和密码。</p><p>想删除账号和相关信息，可以联系我们。</p></section>
  </main></>
}
