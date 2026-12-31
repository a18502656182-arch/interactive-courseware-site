import type { NextRequest } from 'next/server'
import { markPaid } from '@/lib/shop'
import { readNotify } from '@/lib/zpay'

const reply = (s: string) => new Response(s, { headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' } })

function handle(params: Record<string, string>) {
  const n = readNotify(params)
  if (!n) { console.error('[付款通知] 签名或商户号不对'); return reply('fail') }
  if (!n.success) return reply('success')
  const r = markPaid(n.no, n.cents, n.tradeNo)
  console.log('[付款通知]', n.no, r)
  return reply(r === 'paid' || r === 'already' ? 'success' : 'fail')
}

export const GET = (r: NextRequest) => handle(Object.fromEntries(r.nextUrl.searchParams))
export async function POST(r: NextRequest) {
  const body = (await r.text()).slice(0, 10_000)
  return handle(Object.fromEntries(new URLSearchParams(body)))
}
