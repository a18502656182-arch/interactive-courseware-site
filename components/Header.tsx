import Link from 'next/link'
import { siteName } from '@/lib/catalog'

export function Header() {
  return <header className="top wrap">
    <Link href="/" className="logo"><i aria-hidden />{siteName}</Link>
    <nav><Link href="/#catalog">全部课件</Link><Link href="/help">使用帮助</Link></nav>
  </header>
}
