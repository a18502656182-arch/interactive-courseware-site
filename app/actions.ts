'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import * as account from '@/lib/account'
import { limit } from '@/lib/db'
import { clearSession, clientIp, currentUser, isAdmin, message, needUser, rememberOrder, safeNext, sessionToken, setSession } from '@/lib/session'
import * as shop from '@/lib/shop'
import { askPaid, canPay, payUrl } from '@/lib/zpay'

export type Result = { error?: string; ok?: string; name?: string; codes?: string[] }
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.slice(0, 500) : '' }

export async function signIn(_: Result, f: FormData): Promise<Result> {
  try {
    const ip = await clientIp(), name = text(f, 'name'), password = text(f, 'password')
    await setSession(text(f, 'mode') === 'register' ? await account.register(name, password, text(f, 'code'), ip) : await account.login(name, password, ip))
  } catch (e) { return { error: message(e) } }
  revalidatePath('/', 'layout')
  redirect(safeNext(text(f, 'next')))
}

/** 忘记密码或想改密码，都用兑换码重设 */
export async function resetPassword(_: Result, f: FormData): Promise<Result> {
  try {
    if (text(f, 'password') !== text(f, 'again')) return { error: '两次输入的新密码不一样' }
    return { name: await account.resetByCode(text(f, 'code'), text(f, 'password'), await clientIp()) }
  } catch (e) { return { error: message(e) } }
}

export async function signOut() {
  const t = await sessionToken()
  if (t) account.endSession(t)
  await clearSession()
  revalidatePath('/', 'layout')
  redirect('/')
}

/** 不登录也能买，付款后凭兑换码注册 */
export async function buy(_: Result, f: FormData): Promise<Result> {
  const u = await currentUser()
  let url
  try {
    if (!canPay()) return { error: '在线付款还没开通，可以先使用兑换码' }
    const o = shop.createOrder(u?.id ?? null, text(f, 'plan'), await clientIp())
    await rememberOrder(o.no)
    url = payUrl(o, `${shop.planName(o.plan)}会员`)
  } catch (e) { return { error: message(e) } }
  redirect(url)
}

export async function findOrder(_: Result, f: FormData): Promise<Result> {
  const no = text(f, 'no').replace(/\D/g, '')
  try {
    limit(`find:${await clientIp()}`, 10, 15)
    if (!shop.getOrder(no)) return { error: '没有查到这笔订单，请核对订单号' }
  } catch (e) { return { error: message(e) } }
  redirect(`/pay/${no}`)
}

/** 付款结果页轮询用。通知没到时会主动去支付平台查。 */
export async function checkOrder(no: string): Promise<'pending' | 'paid' | 'refunded' | 'missing'> {
  const o = typeof no === 'string' ? shop.getOrder(no) : undefined
  if (!o) return 'missing'
  if (o.status !== 'pending') return o.status
  try { limit(`ask:${no}`, 90, 10) } catch { return 'pending' }
  const r = await askPaid(no)
  if (!r) return 'pending'
  const done = shop.markPaid(no, r.cents, r.tradeNo)
  if (done === 'mismatch') { console.error('[付款金额不一致]', no, r); return 'pending' }
  revalidatePath('/', 'layout')
  return 'paid'
}

export async function redeem(_: Result, f: FormData): Promise<Result> {
  const u = await needUser('/buy')
  try {
    shop.redeem(u.id, text(f, 'code'))
    revalidatePath('/', 'layout')
    return { ok: '兑换成功，会员时间已更新' }
  } catch (e) { return { error: message(e) } }
}

export async function admin(_: Result, f: FormData): Promise<Result> {
  if (!await isAdmin()) return { error: '没有权限' }
  try {
    const what = text(f, 'do')
    if (what === 'codes') { const codes = shop.makeCodes(text(f, 'plan'), Number(text(f, 'count')), text(f, 'note'), Number(text(f, 'days') || 3)); revalidatePath('/admin'); return { ok: `已生成 ${codes.length} 个`, codes: codes.map(shop.showCode) } }
    if (what === 'password') return { ok: `新密码：${await account.resetByAdmin(text(f, 'name'))}` }
    if (what === 'price') shop.setPrice(text(f, 'plan'), text(f, 'price'))
    else if (what === 'refund') shop.refund(text(f, 'no').trim())
    else if (what === 'disable') shop.disableCode(text(f, 'code'))
    else return { error: '不支持的操作' }
    revalidatePath('/', 'layout')
    return { ok: '已完成' }
  } catch (e) { return { error: message(e) } }
}
