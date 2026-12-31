'use client'
import Link from 'next/link'
import { Icon } from './Icon'
import { useEffect, useRef, useState } from 'react'

export function Player({ slug, title, mark }: { slug: string; title: string; mark?: string }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null)
  const [can, setCan] = useState(false)
  useEffect(() => { setCan(!!document.fullscreenEnabled); frame.current?.focus() }, [])
  // 全屏后隐藏顶栏，课件占满屏幕，按 Esc 退出
  const full = () => { box.current?.requestFullscreen().then(() => frame.current?.focus()).catch(() => setCan(false)) }
  return <div className="play">
    <div className="bar"><Link href={`/k/${slug}`}><Icon name="arrow-left" />返回</Link><h1>{title}</h1>{can && <button onClick={full}><Icon name="maximize" />全屏上课</button>}</div>
    <div className="stage" ref={box}><iframe ref={frame} src={`/files/${slug}/index.html`} title={title} allow="fullscreen" />{mark && <span className="mark">{mark}</span>}</div>
  </div>
}
