import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { Readable } from 'node:stream'

const root = process.env.STORAGE_DIR || join(/*turbopackIgnore: true*/ process.cwd(), 'storage')
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream'
}

/** 每一段只允许字母、数字、点、横线、下划线，且不能以点开头，因此无法跳出目录。 */
export const safe = (parts: string[]) => parts.length > 0 && parts.every(p => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(p))

export async function sendFile(area: 'files' | 'media', parts: string[], cache: string) {
  const type = types[extname(parts.at(-1) ?? '')]
  if (!safe(parts) || !type) return notFound()
  const file = join(root, area, ...parts)
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return notFound()
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: { 'Content-Type': type, 'Content-Length': String(info.size), 'Cache-Control': cache }
  })
}

export const notFound = () => new Response('没有找到文件', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
