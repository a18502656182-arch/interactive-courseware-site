import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { LoginForm } from '@/components/Forms'
import { Header } from '@/components/Header'
import { canMail } from '@/lib/mail'
import { currentUser, safeNext } from '@/lib/session'

export const metadata: Metadata = { title: '登录 / 注册', robots: { index: false } }

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next)
  if (await currentUser()) redirect(next)
  return <><Header /><main className="wrap"><LoginForm next={next} mail={canMail()} /></main></>
}
