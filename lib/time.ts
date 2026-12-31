const zone = { timeZone: 'Asia/Shanghai' }
export const day = (t: number) => new Date(t).toLocaleDateString('zh-CN', zone)
export const time = (t: number | null) => t ? new Date(t).toLocaleString('zh-CN', { ...zone, dateStyle: 'short', timeStyle: 'short' }) : ''
