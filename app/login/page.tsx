import type { Metadata } from 'next'
import { Soon } from '@/components/Soon'

export const metadata: Metadata = { title: '登录 / 注册', robots: { index: false } }
export default function Page() { return <Soon title="登录 / 注册" text="登录功能还在制作。免费课件不用登录就能打开。" /> }
