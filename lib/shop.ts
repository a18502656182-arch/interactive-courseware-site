import { randomInt } from 'node:crypto'
import { db, limit, tx, UserError } from './db.ts'

/** 会员卡种，和英语网站一致。days = 0 表示永久；试用卡只能由管理员生成，天数自定。 */
const PLANS = {
  month: { name: '月卡', days: 30, cents: 1980 },
  quarter: { name: '季卡', days: 90, cents: 3880 },
  year: { name: '年卡', days: 365, cents: 6680 },
  forever: { name: '永久卡', days: 0, cents: 16880 }
}
export type PlanId = keyof typeof PLANS
export type Plan = { id: PlanId; name: string; days: number; cents: number }
export type Order = { no: string; user_id: number | null; plan: PlanId; cents: number; status: 'pending' | 'paid' | 'refunded'; code: string | null; trade_no: string | null; created_at: number; paid_at: number | null }
type Code = { code: string; plan: string; days: number; used_by: number | null; disabled: number }

const DAY = 24 * 3600_000
export const yuan = (cents: number) => (cents / 100).toFixed(2)
/** "9.90" → 990。只接受最多两位小数，避免浮点误差。 */
export function toCents(s: string) {
  const m = /^(\d{1,6})(?:\.(\d{1,2}))?$/.exec(String(s).trim())
  return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : null
}
const isPlan = (id: string): id is PlanId => Object.hasOwn(PLANS, id)
export const planName = (id: string) => isPlan(id) ? PLANS[id].name : id === 'trial' ? '试用卡' : id

export function plans(): Plan[] {
  const saved = new Map((db().prepare("SELECT key, value FROM settings WHERE key LIKE 'price:%'").all() as { key: string; value: string }[]).map(r => [r.key.slice(6), Number(r.value)]))
  return (Object.keys(PLANS) as PlanId[]).map(id => ({ id, ...PLANS[id], cents: saved.get(id) ?? PLANS[id].cents }))
}
export function setPrice(id: string, price: string) {
  const cents = toCents(price)
  if (!isPlan(id) || !cents) throw new UserError('价格格式不对，例如 39.90')
  db().prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(`price:${id}`, String(cents))
}

/** 会员状态由用过的兑换码依次推算：没到期就顺延，到期了从兑换那天算起。作废某个码后自动重算。 */
export function membership(userId: number): { active: boolean; forever: boolean; until: number } {
  const rows = db().prepare('SELECT days, used_at FROM codes WHERE used_by = ? AND disabled = 0 ORDER BY used_at, rowid').all(userId) as { days: number; used_at: number }[]
  if (rows.some(r => r.days === 0)) return { active: true, forever: true, until: 0 }
  const until = rows.reduce((end, r) => Math.max(end, r.used_at) + r.days * DAY, 0)
  return { active: until > Date.now(), forever: false, until }
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
export const showCode = (s: string) => s.replace(/(.{4})(?=.)/g, '$1-')
const find = (code: string) => db().prepare('SELECT code, plan, days, used_by, disabled FROM codes WHERE code = ?').get(cleanCode(code)) as Code | undefined

function newCode(plan: string, days: number, note: string) {
  const code = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  db().prepare('INSERT INTO codes (code, plan, days, note, created_at) VALUES (?, ?, ?, ?, ?)').run(code, plan, days, note.slice(0, 60), Date.now())
  return code
}
export function makeCodes(plan: string, count: number, note: string, trialDays = 3) {
  if (!isPlan(plan) && plan !== 'trial') throw new UserError('没有这个卡种')
  if (!Number.isInteger(count) || count < 1 || count > 500) throw new UserError('一次可以生成 1 到 500 个')
  if (plan === 'trial' && (!Number.isInteger(trialDays) || trialDays < 1 || trialDays > 29)) throw new UserError('试用天数填 1 到 29')
  return tx(() => Array.from({ length: count }, () => newCode(plan, isPlan(plan) ? PLANS[plan].days : trialDays, note)))
}

/** 兑换码现在能不能用。不能用时直接报出原因。 */
export function usableCode(code: string): Code {
  const c = find(code)
  if (!c || c.disabled) throw new UserError('兑换码无效，请检查有没有输错')
  if (c.used_by) throw new UserError('这个兑换码已经用过了')
  return c
}
/** 把兑换码用到账号上。必须在 tx 里调用。 */
export function bindCode(userId: number, code: string): Code {
  const c = usableCode(code)
  if (membership(userId).forever) throw new UserError('你已经是永久会员，兑换码没有使用，可以留给别人')
  if (c.plan === 'trial' && db().prepare("SELECT 1 FROM codes WHERE used_by = ? AND plan = 'trial'").get(userId)) throw new UserError('每个账号只能用一次试用卡')
  db().prepare('UPDATE codes SET used_by = ?, used_at = ? WHERE code = ?').run(userId, Date.now(), c.code)
  return c
}
export function redeem(userId: number, code: string) {
  limit(`redeem:${userId}`, 10, 15, '输错次数太多，请 15 分钟后再试')
  return tx(() => bindCode(userId, code))
}
/** 作废兑换码；已经用掉的，会员时间一起收回 */
export function disableCode(code: string) {
  if (!db().prepare('UPDATE codes SET disabled = 1 WHERE code = ?').run(cleanCode(code)).changes) throw new UserError('没有这个兑换码')
}

/** 不登录也能买。订单号里有 12 位随机数字，别人猜不到，因为凭它能看到兑换码。 */
export function createOrder(userId: number | null, plan: string, ip: string): Order {
  const p = plans().find(x => x.id === plan)
  if (!p) throw new UserError('没有这个套餐')
  if (userId && membership(userId).forever) throw new UserError('你已经是永久会员，不用再买')
  limit(`order:${userId ?? ip}`, 20, 60)
  const no = new Date(Date.now() + 8 * 3600_000).toISOString().replace(/\D/g, '').slice(0, 14) + String(randomInt(1e6)).padStart(6, '0') + String(randomInt(1e6)).padStart(6, '0')
  db().prepare('INSERT INTO orders (no, user_id, plan, cents, created_at) VALUES (?, ?, ?, ?, ?)').run(no, userId, p.id, p.cents, Date.now())
  return getOrder(no)!
}
export const getOrder = (no: string) => db().prepare('SELECT * FROM orders WHERE no = ?').get(no) as Order | undefined
export const myOrders = (userId: number) => db().prepare("SELECT o.* FROM orders o LEFT JOIN codes c ON c.code = o.code WHERE o.status != 'pending' AND (o.user_id = ? OR c.used_by = ?) ORDER BY o.created_at DESC LIMIT 50").all(userId, userId) as Order[]

/** 确认收款：生成兑换码，登录后买的直接用到账号上。只能由核对过签名或主动查询过支付平台的代码调用。 */
export function markPaid(no: string, cents: number | null, tradeNo: string): 'paid' | 'already' | 'missing' | 'mismatch' {
  return tx(() => {
    const o = getOrder(no)
    if (!o) return 'missing'
    if (o.cents !== cents) return 'mismatch'
    if (o.status !== 'pending') return 'already'
    const code = newCode(o.plan, PLANS[o.plan].days, `订单 ${no}`)
    db().prepare("UPDATE orders SET status = 'paid', code = ?, trade_no = ?, paid_at = ? WHERE no = ?").run(code, tradeNo, Date.now(), no)
    if (o.user_id && !membership(o.user_id).forever) bindCode(o.user_id, code)
    return 'paid'
  })
}

/** 退款后作废这笔订单的兑换码。钱要在支付平台后台退。 */
export function refund(no: string) {
  tx(() => {
    const o = db().prepare("UPDATE orders SET status = 'refunded' WHERE no = ? AND status = 'paid' RETURNING code").get(no) as { code: string } | undefined
    if (!o) throw new UserError('只能处理已付款的订单')
    disableCode(o.code)
  })
}

export const saw = (userId: number, slug: string) => { db().prepare('INSERT OR REPLACE INTO views (user_id, slug, at) VALUES (?, ?, ?)').run(userId, slug, Date.now()) }
export const recent = (userId: number) => (db().prepare('SELECT slug FROM views WHERE user_id = ? ORDER BY at DESC LIMIT 12').all(userId) as { slug: string }[]).map(r => r.slug)
