import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto'
import { db, limit, tx, UserError } from './db.ts'

export type User = { id: number; email: string; verified: number }
export const SESSION_DAYS = 30
const MAX_DEVICES = 3
const DAY = 24 * 3600_000

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)))

async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`
}
async function checkPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':')
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'))
}
const DUMMY = `${'0'.repeat(32)}:${'0'.repeat(64)}`

export function cleanEmail(email: string) {
  const e = email.trim().toLowerCase()
  if (e.length > 120 || !/^[^\s@<>,;"']+@[^\s@<>,;"']+\.[a-z]{2,}$/.test(e)) throw new UserError('邮箱格式不对')
  return e
}
function cleanPassword(p: string) {
  if (p.length < 8) throw new UserError('密码至少 8 位')
  if (p.length > 100) throw new UserError('密码太长')
  return p
}

type Purpose = 'register' | 'reset'

/** 生成 6 位验证码。返回 null 表示不需要发送（找回密码时邮箱没注册过，不告诉对方）。 */
export function newMailCode(email: string, purpose: Purpose, ip: string): string | null {
  const e = cleanEmail(email)
  limit(`mail1:${e}`, 1, 1, '验证码刚发过，请 1 分钟后再试')
  limit(`mail:${e}`, 5, 60); limit(`mailip:${ip}`, 20, 60)
  const exists = !!db().prepare('SELECT 1 FROM users WHERE email = ?').get(e)
  if (purpose === 'register' && exists) throw new UserError('这个邮箱已经注册过，请直接登录')
  if (purpose === 'reset' && !exists) return null
  const code = String(randomInt(1_000_000)).padStart(6, '0')
  db().prepare('INSERT OR REPLACE INTO mail_codes (email, purpose, hash, tries, expires_at) VALUES (?, ?, ?, 0, ?)').run(e, purpose, sha(`${e}:${purpose}:${code}`), Date.now() + 10 * 60_000)
  return code
}

function useMailCode(email: string, purpose: Purpose, code: string) {
  const row = db().prepare('SELECT hash, tries, expires_at FROM mail_codes WHERE email = ? AND purpose = ?').get(email, purpose) as { hash: string; tries: number; expires_at: number } | undefined
  if (!row || row.expires_at < Date.now() || row.tries >= 5) throw new UserError('验证码已失效，请重新获取')
  if (row.hash !== sha(`${email}:${purpose}:${code.trim()}`)) {
    db().prepare('UPDATE mail_codes SET tries = tries + 1 WHERE email = ? AND purpose = ?').run(email, purpose)
    throw new UserError('验证码不对')
  }
  db().prepare('DELETE FROM mail_codes WHERE email = ? AND purpose = ?').run(email, purpose)
}

/** 登录凭证只把哈希存进数据库，数据库泄露也不能直接拿来登录。超过 3 台设备时最久没用的那台退出。 */
export function newSession(userId: number) {
  const token = randomBytes(32).toString('base64url'), now = Date.now()
  tx(() => {
    db().prepare('INSERT INTO sessions (token, user_id, created_at, seen_at) VALUES (?, ?, ?, ?)').run(sha(token), userId, now, now)
    db().prepare('DELETE FROM sessions WHERE user_id = ? AND token NOT IN (SELECT token FROM sessions WHERE user_id = ? ORDER BY seen_at DESC, rowid DESC LIMIT ?)').run(userId, userId, MAX_DEVICES)
  })
  return token
}

export function userByToken(token: string | undefined): User | null {
  if (!token) return null
  const h = sha(token), now = Date.now()
  const row = db().prepare('SELECT u.id, u.email, u.verified, s.seen_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.seen_at > ?').get(h, now - SESSION_DAYS * DAY) as (User & { seen_at: number }) | undefined
  if (!row) return null
  if (now - row.seen_at > 3600_000) db().prepare('UPDATE sessions SET seen_at = ? WHERE token = ?').run(now, h)
  return { id: row.id, email: row.email, verified: row.verified }
}

export const endSession = (token: string) => { db().prepare('DELETE FROM sessions WHERE token = ?').run(sha(token)) }

/** needCode：配置了发信邮箱时必须验证 */
export async function register(email: string, password: string, code: string, needCode: boolean, ip: string) {
  const e = cleanEmail(email); cleanPassword(password)
  limit(`regip:${ip}`, 20, 60)
  if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(e)) throw new UserError('这个邮箱已经注册过，请直接登录')
  if (needCode) useMailCode(e, 'register', code)
  const pass = await hashPassword(password)
  const r = db().prepare('INSERT OR IGNORE INTO users (email, pass, verified, created_at) VALUES (?, ?, ?, ?)').run(e, pass, needCode ? 1 : 0, Date.now())
  if (!r.changes) throw new UserError('这个邮箱已经注册过，请直接登录')
  return newSession(Number(r.lastInsertRowid))
}

export async function login(email: string, password: string, ip: string) {
  const e = cleanEmail(email)
  limit(`login:${e}:${ip}`, 8, 15, '尝试次数太多，请 15 分钟后再试'); limit(`loginall:${e}`, 40, 60, '尝试次数太多，请稍后再试'); limit(`loginip:${ip}`, 60, 15)
  const row = db().prepare('SELECT id, pass FROM users WHERE email = ?').get(e) as { id: number; pass: string } | undefined
  const ok = await checkPassword(password, row?.pass ?? DUMMY)
  if (!row || !ok) throw new UserError('邮箱或密码不对')
  db().prepare('DELETE FROM hits WHERE key = ?').run(`login:${e}:${ip}`)
  return newSession(row.id)
}

export async function resetPassword(email: string, code: string, password: string, ip: string) {
  const e = cleanEmail(email); cleanPassword(password)
  limit(`reset:${ip}`, 20, 60)
  useMailCode(e, 'reset', code)
  const pass = await hashPassword(password)
  const { id } = db().prepare('UPDATE users SET pass = ?, verified = 1 WHERE email = ? RETURNING id').get(pass, e) as { id: number }
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
  return newSession(id)
}

export async function changePassword(userId: number, old: string, password: string) {
  cleanPassword(password); limit(`chpass:${userId}`, 8, 15)
  const row = db().prepare('SELECT pass FROM users WHERE id = ?').get(userId) as { pass: string }
  if (!await checkPassword(old, row.pass)) throw new UserError('原密码不对')
  const pass = await hashPassword(password)
  db().prepare('UPDATE users SET pass = ? WHERE id = ?').run(pass, userId)
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
  return newSession(userId)
}
