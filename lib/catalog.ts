import catalog from '@/content/catalog.json'
import settings from '@/content/settings.json'

export type Courseware = {
  slug: string; title: string; stage: string; subject: string; version: string; volume: string
  topic: boolean; section: string; lesson: string; summary: string
  scenes: { name: string; question: string }[]
  free: boolean
}

export const siteName = settings.siteName
/** 只显示 settings.json 里 show 列出的课件，空列表表示全部 */
export const coursewares: Courseware[] = catalog.filter(c => !settings.show.length || settings.show.includes(c.slug)).map(c => ({ ...c, free: settings.free.includes(c.slug) }))
export const find = (slug: string) => coursewares.find(c => c.slug === slug)
export const cover = (slug: string) => `/media/${slug}/cover.webp`
/** 左侧栏的一组，例如「初中化学」 */
export const groupOf = (c: Courseware) => c.stage + c.subject
