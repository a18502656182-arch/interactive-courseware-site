'use client'
import Link from 'next/link'
import { siteName } from '@/lib/catalog'
import { Icon } from './Icon'
import { useMe } from './User'

type Props = { active?: 'find' | 'topic' | 'mine' | 'buy' | 'help'; search?: React.ReactNode; onTopic?: (topic: boolean) => void }
const links = [['find', '/', '找课件'], ['topic', '/?topic=1', '专题课件'], ['mine', '/mine', '我的课件'], ['buy', '/buy', '购买与兑换']] as const

/** 目录页自己传入搜索框，边输边筛；其他页面用普通表单跳回目录页。 */
export function Header({ active, search, onTopic }: Props) {
  const me = useMe()
  return <header className="top">
    <Link href="/" className="logo" onClick={onTopic && (() => onTopic(false))}><i><Icon name="book-open" /></i>{siteName}</Link>
    <nav>{links.map(([id, href, name]) => <Link key={id} href={href} aria-current={active === id ? 'page' : undefined}
      onClick={onTopic && (id === 'find' || id === 'topic') ? () => onTopic(id === 'topic') : undefined}>{name}</Link>)}</nav>
    {search ?? <form className="find" action="/" role="search"><Icon name="search" /><input id="q" name="q" type="search" aria-label="搜索课件" placeholder="搜索课件、知识点或教材" /></form>}
    <Link href="/help" className="help" aria-current={active === 'help' ? 'page' : undefined}><Icon name="headphones" /><span>帮助</span></Link>
    {me ? <Link href="/mine" className="btn soft" title={me.email}>{me.forever ? '永久会员' : `剩 ${me.credits} 个名额`}</Link> : <Link href="/login" className="btn">登录 / 注册</Link>}
  </header>
}
