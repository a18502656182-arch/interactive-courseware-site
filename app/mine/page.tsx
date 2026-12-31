import type { Metadata } from 'next'
import { Soon } from '@/components/Soon'

export const metadata: Metadata = { title: '我的课件', robots: { index: false } }
export default function Page() { return <Soon active="mine" title="我的课件" text="登录后，买过的课件和剩余次数会显示在这里。功能还在制作。" /> }
