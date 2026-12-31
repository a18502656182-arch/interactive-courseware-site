// 账号和购买规则的测试，用临时数据库，不碰正式数据。用法：node scripts/test-shop.mjs
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'courseware-test-'))
Object.assign(process.env, { DATA_DIR: dir, ZPAY_PID: '1001', ZPAY_KEY: 'test-key', SITE_URL: 'https://example.test' })
const { db } = await import('../lib/db.ts'), A = await import('../lib/account.ts'), S = await import('../lib/shop.ts'), Z = await import('../lib/zpay.ts')
const fails = (f, re) => assert.throws(f, re), failsAsync = (f, re) => assert.rejects(f, re)
const clear = () => db().exec('DELETE FROM hits')

try {
  // 注册与登录
  const code = A.newMailCode(' Teacher@School.cn ', 'register', 'ip')
  assert.match(code, /^\d{6}$/)
  fails(() => A.newMailCode('teacher@school.cn', 'register', 'ip'), /1 分钟/)
  await failsAsync(A.register('teacher@school.cn', 'password1', 'xxxxxx', true, 'ip'), /验证码不对/)
  await failsAsync(A.register('teacher@school.cn', 'short', code, true, 'ip'), /至少 8 位/)
  const t = await A.register('teacher@school.cn', 'password1', code, true, 'ip')
  const u = A.userByToken(t)
  assert.equal(u.id, 1001); assert.equal(u.verified, 1)
  await failsAsync(A.register('teacher@school.cn', 'password1', code, true, 'ip'), /已经注册/)
  assert(!db().prepare('SELECT pass FROM users').get().pass.includes('password1'))
  assert.notEqual(db().prepare('SELECT token FROM sessions').get().token, t, '登录凭证不应明文保存')
  await failsAsync(A.login('teacher@school.cn', 'wrong-pass', 'ip'), /邮箱或密码不对/)
  await failsAsync(A.login('nobody@school.cn', 'wrong-pass', 'ip'), /邮箱或密码不对/)
  for (let i = 0; i < 7; i++) await A.login('teacher@school.cn', 'bad-password', 'ip2').catch(() => {})
  await A.login('teacher@school.cn', 'bad-password', 'ip2').catch(() => {})
  await failsAsync(A.login('teacher@school.cn', 'password1', 'ip2'), /次数太多/)
  // 同时最多 3 台设备
  clear(); const ts = []; for (let i = 0; i < 4; i++) ts.push(await A.login('teacher@school.cn', 'password1', 'ip'))
  assert.equal(A.userByToken(t), null); assert.equal(A.userByToken(ts[0]), null); assert(A.userByToken(ts[1]) && A.userByToken(ts[3]))
  // 验证码猜 5 次就作废
  clear(); const rc = A.newMailCode('teacher@school.cn', 'reset', 'ip')
  for (let i = 0; i < 5; i++) await A.resetPassword('teacher@school.cn', 'nope', 'password2', 'ip').catch(() => {})
  await failsAsync(A.resetPassword('teacher@school.cn', rc, 'password2', 'ip'), /失效/)
  clear(); const rc2 = A.newMailCode('teacher@school.cn', 'reset', 'ip'), t2 = await A.resetPassword('teacher@school.cn', rc2, 'password2', 'ip')
  assert.equal(A.userByToken(ts[3]), null, '重设密码后其他设备要退出'); assert(A.userByToken(t2))
  assert.equal(A.newMailCode('ghost@school.cn', 'reset', 'ip'), null)
  A.endSession(t2); assert.equal(A.userByToken(t2), null)

  // 金额
  assert.deepEqual(['9.9', '9.90', '39', '0.01', '1e3', '9.999', '-1', '', 'abc'].map(S.toCents), [990, 990, 3900, 1, null, null, null, null, null])

  // 下单、签名、付款通知
  const o = S.createOrder(u.id, 'one'), url = new URL(Z.payUrl(o, '单个课件')), q = Object.fromEntries(url.searchParams)
  assert.equal(q.money, '9.90'); assert.equal(q.sign, Z.sign(q)); assert.equal(q.notify_url, 'https://example.test/pay/notify')
  const note = (x = {}, key) => { const p = { pid: '1001', trade_no: 'T1', out_trade_no: o.no, type: 'alipay', name: '单个课件', money: '9.90', trade_status: 'TRADE_SUCCESS', ...x }; return { ...p, sign: Z.sign(p, key), sign_type: 'MD5' } }
  assert.equal(Z.readNotify(note({}, 'wrong-key')), null); assert.equal(Z.readNotify({ ...note(), money: '0.01' }), null); assert.equal(Z.readNotify(note({ pid: '2' })), null); assert.equal(Z.readNotify({}), null)
  const handle = p => { const n = Z.readNotify(p); return n?.success ? S.markPaid(n.no, n.cents, n.tradeNo) : 'ignored' }
  assert.equal(handle(note({ trade_status: 'WAIT' })), 'ignored')
  assert.equal(handle(note({ money: '0.01' })), 'mismatch', '金额不对不能发货'); assert.equal(handle(note({ out_trade_no: '404' })), 'missing')
  assert.equal(S.access(u.id).credits, 0)
  assert.equal(handle(note()), 'paid'); assert.equal(handle(note()), 'already'); assert.equal(handle(note()), 'already')
  assert.equal(S.access(u.id).credits, 1, '重复通知只能发一次')

  // 解锁
  assert(!S.owns(u.id, 'a')); S.unlock(u.id, 'a'); S.unlock(u.id, 'a')
  assert(S.owns(u.id, 'a') && !S.owns(u.id, 'b')); assert.equal(S.access(u.id).credits, 0)
  fails(() => S.unlock(u.id, 'b'), /没有可用的名额/)
  S.refund(o.no); assert(!S.owns(u.id, 'a'), '退款后要收回'); fails(() => S.refund(o.no), /已付款/); assert.equal(handle(note()), 'already')

  // 兑换码
  const [c5, cf, cx] = [S.makeCodes('five', 1, '测试')[0], S.makeCodes('forever', 1, '')[0], S.makeCodes('one', 1, '')[0]]
  assert.match(S.showCode(c5), /^(\w{4}-){3}\w{4}$/)
  assert.equal(S.redeem(u.id, ` ${S.showCode(c5).toLowerCase()} `).credits, 5); fails(() => S.redeem(u.id, c5), /已经用过/)
  const u2 = A.userByToken(await A.register('b@school.cn', 'password1', '', false, 'ip')); assert.equal(u2.verified, 0)
  fails(() => S.redeem(u2.id, c5), /已经被使用/); fails(() => S.redeem(u2.id, 'AAAA'), /无效/)
  S.unlock(u.id, 'a'); S.disableCode(c5); assert(!S.owns(u.id, 'a')); assert.equal(S.access(u.id).credits, 0)
  S.disableCode(cx); fails(() => S.redeem(u2.id, cx), /无效/)
  clear(); S.redeem(u2.id, cf); assert(S.owns(u2.id, 'anything')); fails(() => S.createOrder(u2.id, 'one'), /永久会员/)
  const spare = S.makeCodes('one', 1, '')[0]; fails(() => S.redeem(u2.id, spare), /没有使用/); assert.equal(db().prepare('SELECT used_by FROM codes WHERE code = ?').get(spare).used_by, null)

  // 每天最多解锁 10 个
  clear(); for (const c of S.makeCodes('five', 3, '')) S.redeem(u.id, c)
  db().exec('DELETE FROM unlocks'); for (let i = 0; i < 10; i++) S.unlock(u.id, 's' + i)
  fails(() => S.unlock(u.id, 's10'), /每天最多/); assert.equal(S.access(u.id).credits, 5)

  S.setPrice('one', '12.5'); assert.equal(S.plans()[0].cents, 1250); fails(() => S.setPrice('one', '0'), /格式/); fails(() => S.setPrice('__proto__', '1'), /格式/)
  assert.equal(readdirSync(join(dir, 'backup')).length, 1)
  console.log('通过：账号、付款、解锁、兑换码规则')
} finally { db().close(); rmSync(dir, { recursive: true, force: true }) }
