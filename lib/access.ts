import { find } from './catalog'
import { currentUser } from './session'
import { owns } from './shop'

/** 能不能打开某个课件。所有入口（上课页、课件文件）都只问这一个函数。 */
export async function canOpen(slug: string): Promise<boolean> {
  const c = find(slug)
  if (!c) return false
  if (c.free) return true
  const u = await currentUser()
  return !!u && owns(u.id, slug)
}
