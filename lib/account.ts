import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { db, limit, tx, UserError } from './db.ts'
import { bindCode, cleanCode, usableCode } from './shop.ts'

export type User = { id: number; name: string; admin: number }
export const SESSION_DAYS = 30
const MAX_DEVICES = 3
const DAY = 24 * 3600_000

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const derive = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(password.normalize('NFKC'), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k)))

async function hashPassword(password: string) {
  if (password.length < 8) throw new UserError('密码至少 8 位')
  if (password.length > 100) throw new UserError('密码太长')
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await derive(password, salt)).toString('hex')}`
}
async function checkPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':')
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'hex')), Buffer.from(key, 'hex'))
}
const DUMMY = `${'0'.repeat(32)}:${'0'.repeat(64)}`

/** 用户名或邮箱都可以当账号，邮箱不验证，只是个名字 */
export function cleanName(input: string) {
  const n = input.normalize('NFKC').trim().toLowerCase()
  if (/^[a-z0-9_]{3,32}$/.test(n) || (n.length <= 100 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(n))) return n
  throw new UserError('用户名用 3 到 32 位英文字母、数字或下划线，也可以直接用邮箱')
}

/** 登录凭证只把哈希存进数据库，数据库泄露也不能直接拿来登录。超过 3 台设备时最久没用的那台退出。 */
function newSession(userId: number) {
  const token = randomBytes(32).toString('base64url'), now = Date.now()
  db().prepare('INSERT INTO sessions (token, user_id, created_at, seen_at) VALUES (?, ?, ?, ?)').run(sha(token), userId, now, now)
  db().prepare('DELETE FROM sessions WHERE user_id = ? AND token NOT IN (SELECT token FROM sessions WHERE user_id = ? ORDER BY seen_at DESC, rowid DESC LIMIT ?)').run(userId, userId, MAX_DEVICES)
  return token
}

export function userByToken(token: string | undefined): User | null {
  if (!token) return null
  const h = sha(token), now = Date.now()
  const row = db().prepare('SELECT u.id, u.name, u.admin, s.seen_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.seen_at > ?').get(h, now - SESSION_DAYS * DAY) as (User & { seen_at: number }) | undefined
  if (!row) return null
  if (now - row.seen_at > 3600_000) db().prepare('UPDATE sessions SET seen_at = ? WHERE token = ?').run(now, h)
  return { id: row.id, name: row.name, admin: row.admin }
}
export const endSession = (token: string) => { db().prepare('DELETE FROM sessions WHERE token = ?').run(sha(token)) }

/** 注册必须有兑换码。建账号和用兑换码一起成功或一起失败，不会出现码用掉了账号却没建成。 */
export async function register(name: string, password: string, code: string, ip: string) {
  const n = cleanName(name)
  limit(`regip:${ip}`, 20, 60)
  usableCode(code)
  const pass = await hashPassword(password)
  return tx(() => {
    const r = db().prepare('INSERT OR IGNORE INTO users (name, pass, created_at) VALUES (?, ?, ?)').run(n, pass, Date.now())
    if (!r.changes) throw new UserError('这个用户名已经被占用')
    const id = Number(r.lastInsertRowid)
    bindCode(id, code)
    return newSession(id)
  })
}

export async function login(name: string, password: string, ip: string) {
  const n = name.normalize('NFKC').trim().toLowerCase().slice(0, 100)
  limit(`login:${n}:${ip}`, 8, 15, '尝试次数太多，请 15 分钟后再试'); limit(`loginall:${n}`, 40, 60, '尝试次数太多，请稍后再试'); limit(`loginip:${ip}`, 60, 15)
  const row = db().prepare('SELECT id, pass FROM users WHERE name = ?').get(n) as { id: number; pass: string } | undefined
  const ok = await checkPassword(password, row?.pass ?? DUMMY)
  if (!row || !ok) throw new UserError('用户名或密码不对')
  db().prepare('DELETE FROM hits WHERE key = ?').run(`login:${n}:${ip}`)
  return tx(() => newSession(row.id))
}

/** 忘记密码：用这个账号用过的任意一个兑换码重设。返回用户名，方便忘了用户名的人。 */
export async function resetByCode(code: string, password: string, ip: string) {
  limit(`reset:${ip}`, 8, 15, '尝试次数太多，请 15 分钟后再试')
  const c = db().prepare('SELECT u.id, u.name, u.admin, c.used_by, c.disabled FROM codes c LEFT JOIN users u ON u.id = c.used_by WHERE c.code = ?').get(cleanCode(code)) as { id: number | null; name: string; admin: number; used_by: number | null; disabled: number } | undefined
  if (!c) throw new UserError('兑换码无效，请检查有没有输错')
  if (c.disabled || c.admin) throw new UserError('这个兑换码不能用来找回密码，请联系客服')
  if (!c.used_by) throw new UserError('这个兑换码还没有绑定账号，可以直接用它注册')
  const pass = await hashPassword(password), id = c.used_by
  tx(() => setPass(id, pass))
  return c.name
}

function setPass(id: number, pass: string) {
  db().prepare('UPDATE users SET pass = ? WHERE id = ?').run(pass, id)
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
}

/** 客服帮用户重设，返回临时密码 */
export async function resetByAdmin(name: string) {
  const u = db().prepare('SELECT id, admin FROM users WHERE name = ?').get(name.trim().toLowerCase()) as { id: number; admin: number } | undefined
  if (!u) throw new UserError('没有这个用户')
  if (u.admin) throw new UserError('管理员密码请在服务器上修改')
  const password = randomBytes(8).toString('hex').slice(0, 10), pass = await hashPassword(password)
  tx(() => setPass(u.id, pass))
  return password
}

/** 建立或更新管理员账号，只由服务器上的脚本调用 */
export async function saveAdmin(name: string, password: string) {
  const n = cleanName(name), pass = await hashPassword(password)
  tx(() => {
    const u = db().prepare('SELECT id, admin FROM users WHERE name = ?').get(n) as { id: number; admin: number } | undefined
    if (u && !u.admin) throw new UserError('这个用户名已经被普通用户注册，请换一个')
    db().prepare('UPDATE users SET admin = 0 WHERE name != ?').run(n)
    if (u) setPass(u.id, pass)
    else db().prepare('INSERT INTO users (name, pass, admin, created_at) VALUES (?, ?, 1, ?)').run(n, pass, Date.now())
  })
}
