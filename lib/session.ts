import 'server-only'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { SESSION_DAYS, userByToken } from './account'
import { UserError } from './db'

const COOKIE = 'zy_session'
const secure = !process.env.SITE_URL?.startsWith('http://')

export const currentUser = cache(async () => userByToken((await cookies()).get(COOKIE)?.value))
export const sessionToken = async () => (await cookies()).get(COOKIE)?.value
export async function setSession(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: SESSION_DAYS * 86400 })
}
export async function clearSession() { (await cookies()).delete(COOKIE) }

/** 记住这台设备上最近一笔订单，没登录的人关掉页面后还能找回兑换码 */
export async function rememberOrder(no: string) {
  (await cookies()).set('zy_order', no, { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 30 * 86400 })
}
export const lastOrder = async () => (await cookies()).get('zy_order')?.value

export async function needUser(next: string) {
  return await currentUser() ?? redirect(`/login?next=${encodeURIComponent(next)}`)
}

export const isAdmin = async () => !!(await currentUser())?.admin

/** Nginx 会用访客的真实地址覆盖 X-Real-IP */
export const clientIp = async () => (await headers()).get('x-real-ip') ?? 'local'

/** 只允许跳回本站页面 */
export const safeNext = (s: unknown) => typeof s === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(s) ? s : '/mine'

export const message = (e: unknown) => {
  if (e instanceof UserError) return e.message
  console.error('[出错]', e)
  return '出了点问题，请稍后再试'
}
