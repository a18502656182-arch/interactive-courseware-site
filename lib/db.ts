import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** 可以直接给用户看的错误 */
export class UserError extends Error {}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS mail_codes (email TEXT NOT NULL, purpose TEXT NOT NULL, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL, PRIMARY KEY (email, purpose)) STRICT;
CREATE TABLE IF NOT EXISTS hits (key TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
CREATE INDEX IF NOT EXISTS hits_key ON hits(key, at);
CREATE TABLE IF NOT EXISTS orders (no TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), plan TEXT NOT NULL, cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','refunded')), trade_no TEXT, created_at INTEGER NOT NULL, paid_at INTEGER) STRICT;
CREATE INDEX IF NOT EXISTS orders_user ON orders(user_id, created_at);
CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, plan TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, used_by INTEGER REFERENCES users(id), used_at INTEGER, disabled INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE TABLE IF NOT EXISTS entitlements (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), plan TEXT NOT NULL, forever INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, revoked_at INTEGER, CHECK (used <= total)) STRICT;
CREATE INDEX IF NOT EXISTS entitlements_user ON entitlements(user_id);
CREATE TABLE IF NOT EXISTS unlocks (user_id INTEGER NOT NULL REFERENCES users(id), slug TEXT NOT NULL, entitlement_id INTEGER NOT NULL REFERENCES entitlements(id), created_at INTEGER NOT NULL, PRIMARY KEY (user_id, slug, entitlement_id)) STRICT;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
INSERT INTO sqlite_sequence (name, seq) SELECT 'users', 1000 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name = 'users');
`

const shared = globalThis as { __coursewareDb?: DatabaseSync }

export function db(): DatabaseSync {
  if (shared.__coursewareDb) return shared.__coursewareDb
  const dir = resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || 'data')
  mkdirSync(join(dir, 'backup'), { recursive: true, mode: 0o700 })
  const d = new DatabaseSync(join(dir, 'app.db'))
  d.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000')
  d.exec(SCHEMA)
  shared.__coursewareDb = d
  const run = () => { try { backup(d, join(dir, 'backup')) } catch (e) { console.error('[备份失败]', e) } }
  run()
  setInterval(run, 3600_000).unref()
  return d
}

/** 每天备份一份，留最近 14 份 */
function backup(d: DatabaseSync, dir: string) {
  const file = join(dir, `app-${new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10)}.db`)
  if (existsSync(file)) return
  d.prepare('VACUUM INTO ?').run(file)
  readdirSync(dir).filter(f => /^app-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -14).forEach(f => unlinkSync(join(dir, f)))
}

/** 要么全部成功，要么全部不生效。fn 必须是同步函数。 */
export function tx<T>(fn: () => T): T {
  const d = db()
  d.exec('BEGIN IMMEDIATE')
  try { const r = fn(); d.exec('COMMIT'); return r } catch (e) { d.exec('ROLLBACK'); throw e }
}

/** 限制次数：窗口内超过 max 次就拒绝 */
export function limit(key: string, max: number, minutes: number, message = '操作太频繁，请稍后再试') {
  const d = db(), now = Date.now()
  d.prepare('DELETE FROM hits WHERE at < ?').run(now - 24 * 3600_000)
  const { n } = d.prepare('SELECT count(*) n FROM hits WHERE key = ? AND at > ?').get(key, now - minutes * 60_000) as { n: number }
  if (n >= max) throw new UserError(message)
  d.prepare('INSERT INTO hits (key, at) VALUES (?, ?)').run(key, now)
}
