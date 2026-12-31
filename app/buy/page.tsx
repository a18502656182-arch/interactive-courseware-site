import type { Metadata } from 'next'
import { Soon } from '@/components/Soon'

export const metadata: Metadata = { title: '购买与兑换', robots: { index: false } }
export default function Page() { return <Soon active="buy" title="购买与兑换" text="购买和兑换码功能还在制作，完成后可以在这里解锁课件。" /> }
