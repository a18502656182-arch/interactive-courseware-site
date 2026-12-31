import Link from 'next/link'
import { Header } from '@/components/Header'

export default function NotFound() {
  return <div className="hero full"><Header /><div className="wrap lead one"><div><h1>没有这个页面</h1><p>课件可能已经改名或下架。</p><div className="row"><Link className="btn hot" href="/#catalog">查看全部课件</Link></div></div></div></div>
}
