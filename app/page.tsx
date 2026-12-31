import Link from 'next/link'
import { Catalog } from '@/components/Catalog'
import { Header } from '@/components/Header'
import { coursewares, featured, subjects } from '@/lib/catalog'

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams, one = (k: string) => typeof q[k] === 'string' ? q[k] as string : ''
  const scenes = coursewares.reduce((n, c) => n + c.scenes.length, 0)
  return <>
    <div className="hero">
      <Header />
      <div className="wrap lead">
        <div>
          <h1><span>点开就能讲的</span><span>3D 实验课件</span></h1>
          <p>拖动器材，改变条件，读数和微观过程跟着变。打开浏览器就能上课，不用安装软件。</p>
          <div className="row">
            <Link className="btn hot" href={`/play/${featured.slug}`}>免费打开《{featured.title}》</Link>
            <Link className="btn line" href="/#catalog">查看全部课件</Link>
          </div>
          <p className="count">现有 {coursewares.length} 个课件，{scenes} 个可操作的场景</p>
        </div>
        <Link className="shot" href={`/k/${featured.slug}`}>
          <img src={`/media/${featured.slug}/1.webp`} width={960} height={600} alt={`${featured.title}：${featured.scenes[0].name}`} />
        </Link>
      </div>
    </div>
    <Catalog items={coursewares} subjects={subjects} start={{ q: one('q'), subject: one('subject'), section: one('section'), free: one('free') === '1' }} />
  </>
}
