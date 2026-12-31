import type { Metadata } from 'next'
import { UserProvider } from '@/components/User'
import { siteName } from '@/lib/catalog'
import { currentUser } from '@/lib/session'
import { membership } from '@/lib/shop'
import { day } from '@/lib/time'
import './globals.css'

export const metadata: Metadata = {
  title: { default: `${siteName} · 教材同步互动课件`, template: `%s · ${siteName}` },
  description: '和教材同步的互动课件，打开浏览器就能上课。覆盖初中化学、物理等科目，可以拖动器材、改变条件、逐步讲解。'
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await currentUser(), m = u && membership(u.id)
  return <html lang="zh-CN"><body><UserProvider me={u && m && { name: u.name, member: !!u.admin || m.active, label: u.admin ? '管理员' : m.forever ? '永久会员' : m.active ? `会员到 ${day(m.until)}` : '会员已到期' }}>{children}</UserProvider></body></html>
}
