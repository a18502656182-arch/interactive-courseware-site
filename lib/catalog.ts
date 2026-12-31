import catalog from '@/content/catalog.json'
import settings from '@/content/settings.json'

export type Courseware = {
  slug: string; title: string; subject: string; section: string; lesson: string; summary: string
  scenes: { name: string; question: string }[]
  free: boolean
}

export const siteName = settings.siteName

/** 目录里显示的学科。还没有课件的教材先不列。 */
export const subjects = [
  { id: 'chem-9b', name: '初中化学', book: '人教版九年级下册' },
  { id: 'phys-high', name: '高中物理', book: '专题实验' }
]

export const coursewares: Courseware[] = catalog.map(c => ({ ...c, free: settings.free.includes(c.slug) }))
export const find = (slug: string) => coursewares.find(c => c.slug === slug)
export const featured = find(settings.featured) ?? coursewares[0]
export const subjectOf = (c: Courseware) => subjects.find(s => s.id === c.subject)!
export const cover = (slug: string) => `/media/${slug}/cover.webp`
