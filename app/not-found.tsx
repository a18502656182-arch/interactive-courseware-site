import Link from 'next/link'
import { Header } from '@/components/Header'

export default function NotFound() {
  return <><Header /><main className="wrap none"><h1>没有这个页面</h1><p>课件可能已经改名或下架。</p><Link className="btn" href="/">查看全部课件</Link></main></>
}
