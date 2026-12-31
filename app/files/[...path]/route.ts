import { canOpen } from '@/lib/access'
import { sendFile } from '@/lib/storage'

/** 课件本体。shared 是公用素材，不检查权限；其余先确认能不能打开。 */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  if (path[0] === 'shared') return sendFile('files', path, 'public, max-age=31536000, immutable')
  if (!await canOpen(path[0])) {
    return new Response('这个课件需要解锁后才能打开', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
  }
  return sendFile('files', path, path.at(-1) === 'index.html' ? 'private, no-cache' : 'private, max-age=86400')
}
