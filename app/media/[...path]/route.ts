import { sendFile } from '@/lib/storage'

/** 封面和预览图，所有人可看。 */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return sendFile('media', (await params).path, 'public, max-age=86400')
}
