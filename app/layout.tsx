import type { Metadata } from 'next'
import { siteName } from '@/lib/catalog'
import './globals.css'

export const metadata: Metadata = {
  title: { default: `${siteName} · 初中化学与高中物理 3D 课件`, template: `%s · ${siteName}` },
  description: '打开浏览器就能上课的 3D 互动课件，覆盖人教版九年级下册化学，可拖动、可改条件、可逐步讲解。'
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>
}
