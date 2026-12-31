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

export async function needUser(next: string) {
  return await currentUser() ?? redirect(`/login?next=${encodeURIComponent(next)}`)
}

/** 管理员：邮箱在服务器配置的名单里，并且用验证码验证过。没验证过的不算，防止别人抢先用你的邮箱注册。 */
export async function isAdmin() {
  const u = await currentUser()
  return !!u?.verified && (process.env.ADMIN_EMAILS ?? '').toLowerCase().split(/[,\s]+/).filter(Boolean).includes(u.email)
}

/** Nginx 会用访客的真实地址覆盖 X-Real-IP */
export const clientIp = async () => (await headers()).get('x-real-ip') ?? 'local'

/** 只允许跳回本站页面 */
export const safeNext = (s: unknown) => typeof s === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(s) ? s : '/mine'

export const message = (e: unknown) => {
  if (e instanceof UserError) return e.message
  console.error('[出错]', e)
  return '出了点问题，请稍后再试'
}
