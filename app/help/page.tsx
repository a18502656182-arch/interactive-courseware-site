import type { Metadata } from 'next'
import { Header } from '@/components/Header'
import settings from '@/content/settings.json'
import { DeviceCheck } from '@/components/DeviceCheck'

export const metadata: Metadata = { title: '使用帮助' }

export default function Help() {
  return <>
    <Header active="help" />
    <main className="wrap prose">
      <h1>使用帮助</h1><p>上课前先用教室里的电脑或大屏打开这一页，检查能不能流畅运行。</p>
      <section><h2>检测这台设备</h2><DeviceCheck /></section>
      <section><h2>需要什么设备</h2>
        <p>建议使用 Chrome、Edge 或其他内核较新的浏览器，版本在 110 以上。360、QQ 等浏览器请切换到极速模式。</p>
        <p>设备不支持 3D 时，化学课件会改用静态图，仍可逐步讲解，但不能旋转和拖动。</p></section>
      <section><h2>在 PPT 或白板里使用</h2>
        <ol><li>打开课件，复制浏览器地址栏里的网址。</li><li>在 PPT 里选中一张图片或一段文字，插入超链接，粘贴网址。白板软件可以用「插入网页」或「插入链接」。</li><li>放映时点它，课件会在浏览器里打开。</li></ol>
        <p>这种方式需要教室能上网。</p></section>
      <section><h2>画面卡顿怎么办</h2>
        <ol><li>关掉其他网页和正在播放的视频。</li><li>确认浏览器设置里已经打开「使用硬件加速」。</li><li>接了高分辨率大屏时，把屏幕分辨率调到 1920 × 1080。</li></ol></section>
      {settings.contact && <section><h2>联系我们</h2><p>{settings.contact}</p></section>}
    </main>
  </>
}
