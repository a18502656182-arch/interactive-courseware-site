import { createHash, timingSafeEqual } from 'node:crypto'
import { toCents, yuan, type Order } from './shop.ts'

const env = () => ({ pid: process.env.ZPAY_PID ?? '', key: process.env.ZPAY_KEY ?? '', base: process.env.ZPAY_BASE || 'https://zpayz.cn', site: process.env.SITE_URL || 'https://kj.nailaobao.top' })
export const canPay = () => !!(env().pid && env().key)

type Params = Record<string, string>
export function sign(params: Params, key = env().key) {
  const text = Object.keys(params).filter(k => k !== 'sign' && k !== 'sign_type' && params[k] !== '').sort().map(k => `${k}=${params[k]}`).join('&')
  return createHash('md5').update(text + key).digest('hex')
}

export function payUrl(order: Order, name: string) {
  const { pid, base, site } = env()
  const p: Params = { pid, type: 'alipay', out_trade_no: order.no, notify_url: `${site}/pay/notify`, return_url: `${site}/pay/${order.no}`, name, money: yuan(order.cents) }
  return `${base}/submit.php?${new URLSearchParams({ ...p, sign: sign(p), sign_type: 'MD5' })}`
}

/** 核对支付平台发来的通知。签名、商户号都对才返回内容。 */
export function readNotify(params: Params) {
  const { pid, key } = env()
  if (!pid || !key) return null
  const a = Buffer.from(sign(params)), b = Buffer.from(String(params.sign ?? '').toLowerCase())
  if (a.length !== b.length || !timingSafeEqual(a, b) || params.pid !== pid) return null
  return { no: params.out_trade_no ?? '', cents: toCents(params.money ?? ''), tradeNo: params.trade_no ?? '', success: params.trade_status === 'TRADE_SUCCESS' }
}

/** 通知没送到时，主动问支付平台这笔订单付了没有 */
export async function askPaid(no: string) {
  const { pid, key, base } = env()
  if (!pid || !key) return null
  try {
    const r = await fetch(`${base}/api.php?${new URLSearchParams({ act: 'order', pid, key, out_trade_no: no })}`, { signal: AbortSignal.timeout(6000), cache: 'no-store' })
    const d = await r.json() as Record<string, unknown>
    if (String(d.code) !== '1' || String(d.status) !== '1' || String(d.out_trade_no) !== no) return null
    return { cents: toCents(String(d.money)), tradeNo: String(d.trade_no ?? '') }
  } catch { return null }
}
