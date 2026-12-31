import { Catalog } from '@/components/Catalog'
import { coursewares } from '@/lib/catalog'

// 按网址里的筛选条件逐次渲染，不预先生成静态页
export const dynamic = 'force-dynamic'

export default function Home() {
  return <Catalog items={coursewares} />
}
