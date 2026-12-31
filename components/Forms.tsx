'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState, useTransition } from 'react'
import { admin, buy, changePassword, checkOrder, mailCode, redeem, signIn, unlock, type Result } from '@/app/actions'
import { Icon } from './Icon'

const Say = ({ r }: { r: Result }) => <div role="status" className="say">{r.error ? <p className="bad">{r.error}</p> : r.ok ? <p className="ok">{r.ok}</p> : null}</div>
const noSave = { autoComplete: 'off' }

export function LoginForm({ next, mail }: { next: string; mail: boolean }) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login')
  const [email, setEmail] = useState(''), [sent, setSent] = useState<Result>({}), [wait, setWait] = useState(0)
  const [r, act, busy] = useActionState(signIn, {}), [sending, start] = useTransition()
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t) }, [wait])
  const go = (m: typeof mode) => { setMode(m); setSent({}) }
  const send = () => start(async () => { const x = await mailCode(email, mode === 'reset' ? 'reset' : 'register'); setSent(x); if (x.ok) setWait(60) })
  const code = mail && mode !== 'login'
  return <div className="sheet narrow">
    {mode === 'reset' ? <h1>重设密码</h1> : <div className="tabs" role="group" aria-label="登录或注册">{([['login', '登录'], ['register', '注册']] as const).map(([m, n]) => <button key={m} aria-pressed={mode === m} onClick={() => go(m)}>{n}</button>)}</div>}
    {mode === 'reset' && !mail
      ? <p>目前还不能自动重设密码，请联系客服处理。</p>
      : <form action={act} key={mode}>
        <input type="hidden" name="mode" value={mode} /><input type="hidden" name="next" value={next} />
        <label htmlFor="email">邮箱</label><input id="email" name="email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        {code && <><label htmlFor="code">邮箱验证码</label><div className="pair"><input id="code" name="code" inputMode="numeric" maxLength={6} required autoComplete="one-time-code" /><button type="button" className="btn soft" disabled={!email || sending || wait > 0} onClick={send}>{wait ? `${wait} 秒后重发` : sending ? '发送中' : '获取验证码'}</button></div><Say r={sent} /></>}
        <label htmlFor="password">{mode === 'reset' ? '新密码' : '密码'}</label><input id="password" name="password" type="password" required minLength={mode === 'login' ? undefined : 8} placeholder={mode === 'login' ? '' : '至少 8 位'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        {r.error && <p className="bad" role="alert">{r.error}</p>}
        <button className="btn big" disabled={busy}>{busy ? '请稍候' : { login: '登录', register: '注册', reset: '重设并登录' }[mode]}</button>
        {mode === 'register' && <p className="fine">注册表示你同意<Link href="/terms">购买与隐私说明</Link>。</p>}
      </form>}
    <p className="fine">{mode === 'login' ? <button className="link" onClick={() => go('reset')}>忘记密码</button> : mode === 'reset' && <button className="link" onClick={() => go('login')}>返回登录</button>}</p>
  </div>
}

export function BuyForm({ plans, can }: { plans: { id: string; name: string; text: string; price: string }[]; can: boolean }) {
  const [plan, setPlan] = useState('five'), [r, act, busy] = useActionState(buy, {})
  return <form action={act}>
    <div className="plans" role="radiogroup" aria-label="套餐">{plans.map(p => <label key={p.id} className="plan"><input type="radio" name="plan" value={p.id} checked={plan === p.id} onChange={() => setPlan(p.id)} /><strong>{p.name}</strong><span className="price-tag"><i>¥</i>{p.price}</span><span>{p.text}</span></label>)}</div>
    {r.error && <p className="bad" role="alert">{r.error}</p>}
    <button className="btn big" disabled={busy || !can}>{busy ? '正在打开付款页' : can ? '用支付宝付款' : '在线付款还没开通'}</button>
  </form>
}

export function RedeemForm() {
  const [r, act, busy] = useActionState(redeem, {})
  return <form action={act}><label htmlFor="redeem">兑换码</label><div className="pair"><input id="redeem" name="code" required maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX" {...noSave} /><button className="btn" disabled={busy}>兑换</button></div><Say r={r} /></form>
}

export function Unlock({ slug, credits }: { slug: string; credits: number }) {
  const [r, act, busy] = useActionState(unlock, {})
  return <form action={act}><input type="hidden" name="slug" value={slug} /><button className="btn big" disabled={busy}><Icon name="lock" />用 1 个名额解锁</button><p className="note">你还有 {credits} 个名额。解锁后长期可用，重复打开不再扣。</p><Say r={r} /></form>
}

export function PasswordForm() {
  const [r, act, busy] = useActionState(changePassword, {})
  return <form action={act}><label htmlFor="old">原密码</label><input id="old" name="old" type="password" required autoComplete="current-password" /><label htmlFor="password">新密码</label><input id="password" name="password" type="password" required minLength={8} placeholder="至少 8 位" autoComplete="new-password" /><Say r={r} /><button className="btn" disabled={busy}>修改密码</button></form>
}

export function WaitPaid({ no }: { no: string }) {
  const router = useRouter(), [late, setLate] = useState(false)
  useEffect(() => {
    let on = true, n = 0
    const ask = async () => {
      const s = await checkOrder(no).catch(() => 'pending')
      if (!on) return
      if (s !== 'pending') return router.refresh()
      if (++n >= 20) setLate(true)
      if (n < 60) setTimeout(ask, n < 20 ? 2500 : 8000)
    }
    ask()
    return () => { on = false }
  }, [no, router])
  return late ? <p>还没有收到付款结果。如果你已经付款，请稍后刷新这一页，不要重复付款；没有付款可以<Link href="/buy">重新选择套餐</Link>。</p> : <p>付款完成后，这里会自动更新，一般几秒钟就好。</p>
}

export function AdminForm({ children, button, className, sure }: { children: React.ReactNode; button: string; className?: string; sure?: string }) {
  const [r, act, busy] = useActionState(admin, {})
  return <form action={act} className={className} onSubmit={e => { if (sure && !confirm(sure)) e.preventDefault() }}>{children}<button className="btn soft" disabled={busy}>{button}</button><Say r={r} />{r.codes && <textarea readOnly aria-label="新生成的兑换码" rows={Math.min(12, r.codes.length + 1)} value={r.codes.join('\n')} onFocus={e => e.target.select()} />}</form>
}
