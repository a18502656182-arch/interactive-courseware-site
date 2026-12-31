import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { currentUser, safeNext } from '@/lib/session'
import { getOrder, showCode } from '@/lib/shop'

export const metadata: Metadata = { title: '登录 / 注册', robots: { index: false } }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string; order?: string }> }) {
  const q = await searchParams, next = safeNext(q.next)
  // 重设密码时允许已登录的人进来
  if (q.mode !== 'reset' && await currentUser()) redirect(next)
  const code = typeof q.order === 'string' ? getOrder(q.order)?.code : null
  return <><Header /><main className="wrap"><LoginForm next={next} code={code ? showCode(code) : ''} start={q.mode === 'reset' ? 'reset' : q.mode === 'register' || code ? 'register' : 'login'} /></main></>
}
