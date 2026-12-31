import Link from 'next/link'
import { Header } from './Header'

/** 还没做好的页面 */
export function Soon({ title, text, active }: { title: string; text: string; active?: 'mine' | 'buy' }) {
  return <><Header active={active} /><main className="wrap none"><h1>{title}</h1><p>{text}</p><Link className="btn" href="/?price=free">看看免费课件</Link></main></>
}
