'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState } from 'react'
import { admin, buy, checkOrder, findOrder, redeem, resetPassword, signIn, type Result } from '@/app/actions'

const Say = ({ r }: { r: Result }) => <div role="status" className="say">{r.error ? <p className="bad">{r.error}</p> : r.ok ? <p className="ok">{r.ok}</p> : null}</div>
const noSave = { autoComplete: 'off' }

export function LoginForm({ next, start, code }: { next: string; start: 'login' | 'register' | 'reset'; code: string }) {
  const [mode, setMode] = useState(start), [name, setName] = useState('')
  const [r, act, busy] = useActionState(signIn, {}), [x, reset, busy2] = useActionState(resetPassword, {})
  const back = () => { if (x.name) setName(x.name); setMode('login') }
  if (mode === 'reset') return <div className="sheet narrow"><h1>用兑换码重设密码</h1>
    {x.name ? <><p className="ok" role="status">密码已重设。你的用户名是 <strong>{x.name}</strong>。</p><button className="btn big" onClick={back}>去登录</button></> : <form action={reset}>
      <p>输入这个账号用过的任意一个兑换码。</p>
      <label htmlFor="code">兑换码</label><input id="code" name="code" required maxLength={40} placeholder="XXXX-XXXX-XXXX-XXXX" {...noSave} />
      <label htmlFor="password">新密码</label><input id="password" name="password" type="password" required minLength={8} placeholder="至少 8 位" autoComplete="new-password" />
      <label htmlFor="again">再输入一次</label><input id="again" name="again" type="password" required minLength={8} autoComplete="new-password" />
      {x.error && <p className="bad" role="alert">{x.error}</p>}
      <button className="btn big" disabled={busy2}>{busy2 ? '请稍候' : '重设密码'}</button>
    </form>}
    <p className="fine"><button className="link" onClick={back}>返回登录</button></p></div>
  const reg = mode === 'register'
  return <div className="sheet narrow">
    <div className="tabs" role="group" aria-label="登录或注册">{([['login', '登录'], ['register', '注册']] as const).map(([m, n]) => <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{n}</button>)}</div>
    <form action={act} key={mode}>
      <input type="hidden" name="mode" value={mode} /><input type="hidden" name="next" value={next} />
      <label htmlFor="name">用户名</label><input id="name" name="name" required maxLength={100} autoCapitalize="none" autoComplete="username" placeholder={reg ? '英文字母、数字，也可以用邮箱' : ''} value={name} onChange={e => setName(e.target.value)} />
      <label htmlFor="password">密码</label><input id="password" name="password" type="password" required minLength={reg ? 8 : undefined} placeholder={reg ? '至少 8 位' : ''} autoComplete={reg ? 'new-password' : 'current-password'} />
      {reg && <><label htmlFor="code">兑换码</label><input id="code" name="code" required maxLength={40} defaultValue={code} placeholder="XXXX-XXXX-XXXX-XXXX" {...noSave} /><p className="fine">注册后立刻开通会员。请把兑换码存好，忘记密码时要用它重设。还没有兑换码？<Link className="link" href="/buy">去购买</Link></p></>}
      {r.error && <p className="bad" role="alert">{r.error}</p>}
      <button className="btn big" disabled={busy}>{busy ? '请稍候' : reg ? '注册并开通' : '登录'}</button>
      {reg && <p className="fine">注册表示你同意<Link className="link" href="/terms">购买与隐私说明</Link>。</p>}
    </form>
    {!reg && <p className="fine"><button className="link" onClick={() => setMode('reset')}>忘记密码</button></p>}
  </div>
}

export function BuyForm({ plans, can }: { plans: { id: string; name: string; text: string; price: string }[]; can: boolean }) {
  const [plan, setPlan] = useState('year'), [r, act, busy] = useActionState(buy, {})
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

export function FindOrder() {
  const [r, act, busy] = useActionState(findOrder, {})
  return <form action={act}><label htmlFor="no">商家订单号</label><div className="pair"><input id="no" name="no" required inputMode="numeric" maxLength={40} {...noSave} /><button className="btn soft" disabled={busy}>查询</button></div><Say r={r} /><p className="fine">在支付宝账单详情里可以看到，共 26 位数字。</p></form>
}

export function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false)
  return <div className="code"><strong>{code}</strong><button className="btn soft" onClick={() => navigator.clipboard.writeText(code).then(() => setDone(true), () => {})}>{done ? '已复制' : '复制'}</button></div>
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
