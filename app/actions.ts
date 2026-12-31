'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import * as account from '@/lib/account'
import { find } from '@/lib/catalog'
import { canMail, sendCode } from '@/lib/mail'
import { clearSession, clientIp, currentUser, isAdmin, message, needUser, safeNext, sessionToken, setSession } from '@/lib/session'
import * as shop from '@/lib/shop'
import { askPaid, canPay, payUrl } from '@/lib/zpay'

export type Result = { error?: string; ok?: string; codes?: string[] }
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.slice(0, 500) : '' }

export async function mailCode(email: string, purpose: 'register' | 'reset'): Promise<Result> {
  try {
    if (!canMail() || (purpose !== 'register' && purpose !== 'reset') || typeof email !== 'string') return { error: '邮件功能还没开通' }
    const code = account.newMailCode(email, purpose, await clientIp())
    if (code) await sendCode(account.cleanEmail(email), code, purpose)
    return { ok: purpose === 'reset' ? '如果这个邮箱注册过，验证码已经发出' : '验证码已发到你的邮箱' }
  } catch (e) { return { error: message(e) } }
}

export async function signIn(_: Result, f: FormData): Promise<Result> {
  try {
    const mode = text(f, 'mode'), ip = await clientIp(), args = [text(f, 'email'), text(f, 'password')] as const
    const token = mode === 'register' ? await account.register(...args, text(f, 'code'), canMail(), ip)
      : mode === 'reset' ? await account.resetPassword(args[0], text(f, 'code'), args[1], ip)
      : await account.login(...args, ip)
    await setSession(token)
  } catch (e) { return { error: message(e) } }
  revalidatePath('/', 'layout')
  redirect(safeNext(text(f, 'next')))
}

export async function signOut() {
  const t = await sessionToken()
  if (t) account.endSession(t)
  await clearSession()
  revalidatePath('/', 'layout')
  redirect('/')
}

export async function changePassword(_: Result, f: FormData): Promise<Result> {
  const u = await needUser('/mine')
  try { await setSession(await account.changePassword(u.id, text(f, 'old'), text(f, 'password'))); return { ok: '密码已修改，其他设备已退出登录' } } catch (e) { return { error: message(e) } }
}

export async function buy(_: Result, f: FormData): Promise<Result> {
  const u = await needUser('/buy')
  let url
  try {
    if (!canPay()) return { error: '在线付款还没开通，可以先使用兑换码' }
    const o = shop.createOrder(u.id, text(f, 'plan'))
    url = payUrl(o, shop.planName(o.plan))
  } catch (e) { return { error: message(e) } }
  redirect(url)
}

/** 付款结果页轮询用。通知没到时会主动去支付平台查。 */
export async function checkOrder(no: string): Promise<'pending' | 'paid' | 'refunded' | 'missing'> {
  const u = await currentUser(), o = typeof no === 'string' ? shop.getOrder(no) : undefined
  if (!u || !o || o.user_id !== u.id) return 'missing'
  if (o.status !== 'pending') return o.status
  const r = await askPaid(no)
  if (!r) return 'pending'
  const done = shop.markPaid(no, r.cents, r.tradeNo)
  if (done === 'mismatch') { console.error('[付款金额不一致]', no, r); return 'pending' }
  return 'paid'
}

export async function redeem(_: Result, f: FormData): Promise<Result> {
  const u = await needUser('/buy')
  try {
    const p = shop.redeem(u.id, text(f, 'code'))
    revalidatePath('/', 'layout')
    return { ok: p.id === 'forever' ? '兑换成功，你已是永久会员，全部课件都能打开' : `兑换成功，增加了 ${p.credits} 个课件名额` }
  } catch (e) { return { error: message(e) } }
}

export async function unlock(_: Result, f: FormData): Promise<Result> {
  const slug = text(f, 'slug'), u = await needUser(`/k/${slug}`)
  try {
    if (!find(slug)) return { error: '没有这个课件' }
    shop.unlock(u.id, slug)
  } catch (e) { return { error: message(e) } }
  revalidatePath('/', 'layout')
  redirect(`/play/${slug}`)
}

export async function admin(_: Result, f: FormData): Promise<Result> {
  if (!await isAdmin()) return { error: '没有权限' }
  try {
    const what = text(f, 'do')
    if (what === 'codes') { const codes = shop.makeCodes(text(f, 'plan'), Number(text(f, 'count')), text(f, 'note')); revalidatePath('/admin'); return { ok: `已生成 ${codes.length} 个`, codes: codes.map(shop.showCode) } }
    if (what === 'price') shop.setPrice(text(f, 'plan'), text(f, 'price'))
    else if (what === 'refund') shop.refund(text(f, 'no').trim())
    else if (what === 'disable') shop.disableCode(text(f, 'code'))
    else return { error: '不支持的操作' }
    revalidatePath('/', 'layout')
    return { ok: '已完成' }
  } catch (e) { return { error: message(e) } }
}
