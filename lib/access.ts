import { find } from './catalog'

/**
 * 能不能打开某个课件。所有入口（上课页、课件文件）都只问这一个函数。
 * 现在只放行免费课件，登录和购买做好后在这里加上「已解锁」的判断。
 */
export async function canOpen(slug: string): Promise<boolean> {
  return find(slug)?.free ?? false
}
