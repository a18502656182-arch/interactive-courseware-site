import { randomInt } from 'node:crypto'
import { db, limit, tx, UserError } from './db.ts'

const PLANS = {
  one: { name: '单个课件', credits: 1, cents: 990 },
  five: { name: '五个课件', credits: 5, cents: 3990 },
  forever: { name: '永久会员', credits: 0, cents: 14990 }
}
export type PlanId = keyof typeof PLANS
export type Plan = { id: PlanId; name: string; credits: number; cents: number }
export type Order = { no: string; user_id: number; plan: PlanId; cents: number; status: 'pending' | 'paid' | 'refunded'; trade_no: string | null; created_at: number; paid_at: number | null }

export const DAILY_UNLOCKS = 10
export const yuan = (cents: number) => (cents / 100).toFixed(2)
/** "9.90" → 990。只接受最多两位小数，避免浮点误差。 */
export function toCents(s: string) {
  const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(String(s).trim())
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null
}
const isPlan = (id: string): id is PlanId => Object.hasOwn(PLANS, id)
export const planName = (id: string) => isPlan(id) ? PLANS[id].name : id

export function plans(): Plan[] {
  const saved = new Map((db().prepare("SELECT key, value FROM settings WHERE key LIKE 'price:%'").all() as { key: string; value: string }[]).map(r => [r.key.slice(6), Number(r.value)]))
  return (Object.keys(PLANS) as PlanId[]).map(id => ({ id, ...PLANS[id], cents: saved.get(id) ?? PLANS[id].cents }))
}
export function setPrice(id: string, price: string) {
  const cents = toCents(price)
  if (!isPlan(id) || !cents) throw new UserError('价格格式不对，例如 39.90')
  db().prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(`price:${id}`, String(cents))
}

export function access(userId: number) {
  const e = db().prepare('SELECT coalesce(max(forever), 0) forever, coalesce(sum(total - used), 0) credits FROM entitlements WHERE user_id = ? AND revoked_at IS NULL').get(userId) as { forever: number; credits: number }
  const slugs = (db().prepare('SELECT DISTINCT u.slug, max(u.created_at) t FROM unlocks u JOIN entitlements e ON e.id = u.entitlement_id WHERE u.user_id = ? AND e.revoked_at IS NULL GROUP BY u.slug ORDER BY t DESC').all(userId) as { slug: string }[]).map(r => r.slug)
  return { forever: !!e.forever, credits: e.credits, slugs }
}
export type Access = ReturnType<typeof access>

export function owns(userId: number, slug: string) {
  return !!db().prepare('SELECT 1 FROM entitlements WHERE user_id = ? AND forever = 1 AND revoked_at IS NULL UNION ALL SELECT 1 FROM unlocks u JOIN entitlements e ON e.id = u.entitlement_id WHERE u.user_id = ? AND u.slug = ? AND e.revoked_at IS NULL LIMIT 1').get(userId, userId, slug)
}

function grant(userId: number, plan: PlanId, source: string) {
  db().prepare('INSERT INTO entitlements (user_id, plan, forever, total, source, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(userId, plan, plan === 'forever' ? 1 : 0, PLANS[plan].credits, source, Date.now())
}

/** 用一个名额解锁。扣名额和解锁一起成功或一起失败，连点不会多扣。 */
export function unlock(userId: number, slug: string) {
  tx(() => {
    if (owns(userId, slug)) return
    const day = Math.floor((Date.now() + 8 * 3600_000) / 86400_000) * 86400_000 - 8 * 3600_000
    const { n } = db().prepare('SELECT count(*) n FROM unlocks WHERE user_id = ? AND created_at >= ?').get(userId, day) as { n: number }
    if (n >= DAILY_UNLOCKS) throw new UserError(`每天最多解锁 ${DAILY_UNLOCKS} 个新课件，请明天再来`)
    const e = db().prepare('UPDATE entitlements SET used = used + 1 WHERE id = (SELECT id FROM entitlements WHERE user_id = ? AND revoked_at IS NULL AND used < total ORDER BY id LIMIT 1) RETURNING id').get(userId) as { id: number } | undefined
    if (!e) throw new UserError('没有可用的名额了，请先购买')
    db().prepare('INSERT INTO unlocks (user_id, slug, entitlement_id, created_at) VALUES (?, ?, ?, ?)').run(userId, slug, e.id, Date.now())
  })
}

export function createOrder(userId: number, plan: string): Order {
  const p = plans().find(x => x.id === plan)
  if (!p) throw new UserError('没有这个套餐')
  if (access(userId).forever) throw new UserError('你已经是永久会员，不用再买')
  limit(`order:${userId}`, 15, 60)
  const no = new Date(Date.now() + 8 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14) + String(randomInt(1_000_000)).padStart(6, '0')
  db().prepare('INSERT INTO orders (no, user_id, plan, cents, created_at) VALUES (?, ?, ?, ?, ?)').run(no, userId, p.id, p.cents, Date.now())
  return getOrder(no)!
}
export const getOrder = (no: string) => db().prepare('SELECT * FROM orders WHERE no = ?').get(no) as Order | undefined
export const myOrders = (userId: number) => db().prepare("SELECT * FROM orders WHERE user_id = ? AND status != 'pending' ORDER BY created_at DESC LIMIT 50").all(userId) as Order[]

/** 确认收款并发放权益。只能由核对过签名或主动查询过支付平台的代码调用。 */
export function markPaid(no: string, cents: number | null, tradeNo: string): 'paid' | 'already' | 'missing' | 'mismatch' {
  return tx(() => {
    const o = getOrder(no)
    if (!o) return 'missing'
    if (o.cents !== cents) return 'mismatch'
    if (o.status !== 'pending') return 'already'
    db().prepare("UPDATE orders SET status = 'paid', trade_no = ?, paid_at = ? WHERE no = ? AND status = 'pending'").run(tradeNo, Date.now(), no)
    grant(o.user_id, o.plan, `order:${no}`)
    return 'paid'
  })
}

/** 退款后收回这笔订单给的全部权益。钱要在支付平台后台退。 */
export function refund(no: string) {
  tx(() => {
    if (!db().prepare("UPDATE orders SET status = 'refunded' WHERE no = ? AND status = 'paid'").run(no).changes) throw new UserError('只能处理已付款的订单')
    db().prepare('UPDATE entitlements SET revoked_at = ? WHERE source = ?').run(Date.now(), `order:${no}`)
  })
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const showCode = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-')

export function makeCodes(plan: string, count: number, note: string) {
  if (!isPlan(plan)) throw new UserError('没有这个套餐')
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new UserError('一次可以生成 1 到 500 个')
  return tx(() => Array.from({ length: count }, () => {
    const code = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    db().prepare('INSERT INTO codes (code, plan, note, created_at) VALUES (?, ?, ?, ?)').run(code, plan, note.slice(0, 60), Date.now())
    return code
  }))
}

export function redeem(userId: number, input: string): Plan {
  limit(`redeem:${userId}`, 10, 15, '输错次数太多，请 15 分钟后再试')
  const code = cleanCode(input)
  return tx(() => {
    const c = db().prepare('SELECT plan, used_by, disabled FROM codes WHERE code = ?').get(code) as { plan: PlanId; used_by: number | null; disabled: number } | undefined
    if (!c || c.disabled) throw new UserError('兑换码无效，请检查有没有输错')
    if (c.used_by) throw new UserError(c.used_by === userId ? '这个兑换码你已经用过了' : '这个兑换码已经被使用')
    if (access(userId).forever) throw new UserError('你已经是永久会员，兑换码没有使用，可以留给别人')
    db().prepare('UPDATE codes SET used_by = ?, used_at = ? WHERE code = ?').run(userId, Date.now(), code)
    grant(userId, c.plan, `code:${code}`)
    return plans().find(p => p.id === c.plan)!
  })
}

/** 作废兑换码；已经用掉的，连同它给的权益一起收回 */
export function disableCode(input: string) {
  const code = cleanCode(input)
  tx(() => {
    if (!db().prepare('UPDATE codes SET disabled = 1 WHERE code = ?').run(code).changes) throw new UserError('没有这个兑换码')
    db().prepare('UPDATE entitlements SET revoked_at = ? WHERE source = ? AND revoked_at IS NULL').run(Date.now(), `code:${code}`)
  })
}
