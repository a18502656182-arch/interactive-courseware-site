import type { Metadata } from 'next'
import { siteName } from '@/lib/catalog'
import './globals.css'

export const metadata: Metadata = {
  title: { default: `${siteName} · 教材同步互动课件`, template: `%s · ${siteName}` },
  description: '和教材同步的互动课件，打开浏览器就能上课。覆盖初中化学、物理等科目，可以拖动器材、改变条件、逐步讲解。'
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>
}
