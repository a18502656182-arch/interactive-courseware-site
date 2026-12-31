// 账号、会员和付款规则的测试，用临时数据库，不碰正式数据。
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'courseware-test-')), DAY = 86400_000
Object.assign(process.env, { DATA_DIR: dir, ZPAY_PID: '1001', ZPAY_KEY: 'test-key', SITE_URL: 'https://example.test' })
const { db } = await import('../lib/db.ts'), A = await import('../lib/account.ts'), S = await import('../lib/shop.ts'), Z = await import('../lib/zpay.ts')
const fails = (f, re) => assert.throws(f, re), failsAsync = (f, re) => assert.rejects(f, re)
const clear = () => db().exec('DELETE FROM hits'), one = (plan, d) => S.makeCodes(plan, 1, '测试', d)[0]
const near = (t, days) => assert(Math.abs(t - Date.now() - days * DAY) < 60_000, `应剩约 ${days} 天，实际 ${(t - Date.now()) / DAY}`)

try {
  // 注册必须有兑换码，并立即开通
  const c1 = one('month')
  await failsAsync(A.register('teacher', 'password1', '', 'ip'), /无效/); await failsAsync(A.register('teacher', 'password1', 'AAAA-BBBB', 'ip'), /无效/)
  await failsAsync(A.register('老师', 'password1', c1, 'ip'), /用户名/); await failsAsync(A.register('teacher', 'short', c1, 'ip'), /至少 8 位/)
  const t = await A.register(' Teacher ', 'password1', ` ${S.showCode(c1).toLowerCase()} `, 'ip'), u = A.userByToken(t)
  assert.deepEqual({ ...u }, { id: 1001, name: 'teacher', admin: 0 }); near(S.membership(u.id).until, 30)
  await failsAsync(A.register('other', 'password1', c1, 'ip'), /已经用过/)
  // 用户名重复时兑换码不能被消耗
  const c2 = one('quarter'); await failsAsync(A.register('teacher', 'password1', c2, 'ip'), /占用/); assert.equal(S.usableCode(c2).used_by, null)
  assert(!db().prepare('SELECT pass FROM users').get().pass.includes('password1')); assert.notEqual(db().prepare('SELECT token FROM sessions').get().token, t)
  // 同一个码两人同时抢注，只有一个成功
  const race = one('month'), won = (await Promise.allSettled([A.register('race1', 'password1', race, 'ip'), A.register('race2', 'password1', race, 'ip')])).filter(r => r.status === 'fulfilled')
  assert.equal(won.length, 1); assert.equal(db().prepare("SELECT count(*) n FROM users WHERE name LIKE 'race%'").get().n, 1)

  // 登录
  await failsAsync(A.login('teacher', 'wrong-pass', 'ip'), /用户名或密码不对/); await failsAsync(A.login('nobody', 'wrong-pass', 'ip'), /用户名或密码不对/)
  for (let i = 0; i < 8; i++) await A.login('teacher', 'bad', 'ip2').catch(() => {})
  await failsAsync(A.login('teacher', 'password1', 'ip2'), /次数太多/)
  clear(); const ts = []; for (let i = 0; i < 4; i++) ts.push(await A.login('TEACHER', 'password1', 'ip'))
  assert.equal(A.userByToken(ts[0]), null, '最多 3 台设备'); assert(A.userByToken(ts[1]) && A.userByToken(ts[3]))

  // 续费顺延，过期后从兑换当天算
  S.redeem(u.id, c2); near(S.membership(u.id).until, 120); fails(() => S.redeem(u.id, c2), /已经用过/)
  db().prepare('UPDATE codes SET used_at = ? WHERE used_by = ?').run(Date.now() - 400 * DAY, u.id); assert.equal(S.membership(u.id).active, false)
  clear(); S.redeem(u.id, one('year')); near(S.membership(u.id).until, 365)
  // 试用卡每人一次
  S.redeem(u.id, one('trial', 5)); near(S.membership(u.id).until, 370); fails(() => S.redeem(u.id, one('trial')), /一次试用/); fails(() => S.makeCodes('trial', 1, '', 60), /1 到 29/)

  // 用兑换码重设密码
  clear(); const r = await A.resetByCode(S.showCode(c1), 'password2', 'ip'); assert.equal(r, 'teacher'); assert.equal(A.userByToken(ts[3]), null, '重设后其他设备要退出')
  await failsAsync(A.login('teacher', 'password1', 'ip'), /不对/); await A.login('teacher', 'password2', 'ip')
  await failsAsync(A.resetByCode(one('month'), 'password3', 'ip'), /没有绑定账号/); await failsAsync(A.resetByCode('NOPE', 'password3', 'ip'), /无效/)
  S.disableCode(c1); await failsAsync(A.resetByCode(c1, 'password3', 'ip'), /联系客服/)
  for (let i = 0; i < 8; i++) await A.resetByCode('NOPE' + i, 'password3', 'ip').catch(() => {})
  await failsAsync(A.resetByCode(c2, 'password3', 'ip'), /次数太多/)

  assert.deepEqual(['9.9', '9.90', '39', '0.01', '1e3', '9.999', '-1', '', 'abc'].map(S.toCents), [990, 990, 3900, 1, null, null, null, null, null])

  // 没登录下单 → 付款 → 拿兑换码 → 注册
  clear(); const o = S.createOrder(null, 'month', 'ip'), q = Object.fromEntries(new URL(Z.payUrl(o, '月卡')).searchParams)
  assert.match(o.no, /^\d{26}$/); assert.equal(q.money, '19.80'); assert.equal(q.sign, Z.sign(q))
  const note = (no, x = {}, key) => { const p = { pid: '1001', trade_no: 'T1', out_trade_no: no, type: 'alipay', name: '月卡', money: '19.80', trade_status: 'TRADE_SUCCESS', ...x }; return { ...p, sign: Z.sign(p, key), sign_type: 'MD5' } }
  const handle = p => { const n = Z.readNotify(p); return n?.success ? S.markPaid(n.no, n.cents, n.tradeNo) : 'ignored' }
  for (const bad of [note(o.no, {}, 'wrong-key'), { ...note(o.no), money: '0.01' }, note(o.no, { pid: '2' }), {}]) assert.equal(Z.readNotify(bad), null)
  assert.equal(handle(note(o.no, { trade_status: 'WAIT' })), 'ignored'); assert.equal(handle(note(o.no, { money: '0.01' })), 'mismatch', '金额不对不能发货'); assert.equal(handle(note('404')), 'missing')
  assert.equal(S.getOrder(o.no).code, null)
  assert.equal(handle(note(o.no)), 'paid'); const paid = S.getOrder(o.no).code; assert.equal(handle(note(o.no)), 'already'); assert.equal(S.getOrder(o.no).code, paid)
  assert.equal(db().prepare('SELECT count(*) n FROM codes WHERE note LIKE ?').get(`%${o.no}`).n, 1, '重复通知只能发一个码')
  const b = A.userByToken(await A.register('buyer@school.cn', 'password1', paid, 'ip')); near(S.membership(b.id).until, 30); assert.equal(S.myOrders(b.id).length, 1)
  // 登录后买：直接续到账号上
  const o2 = S.createOrder(b.id, 'month', 'ip'); assert.equal(handle(note(o2.no)), 'paid'); near(S.membership(b.id).until, 60); assert(S.getOrder(o2.no).code)
  // 退款收回对应时长
  S.refund(o2.no); near(S.membership(b.id).until, 30); fails(() => S.refund(o2.no), /已付款/); assert.equal(handle(note(o2.no)), 'already')
  S.refund(o.no); assert.equal(S.membership(b.id).active, false)

  // 永久会员不能被月卡降级
  S.redeem(b.id, one('forever')); assert(S.membership(b.id).forever); const spare = one('month'); fails(() => S.redeem(b.id, spare), /没有使用/); assert.equal(S.usableCode(spare).used_by, null)
  fails(() => S.createOrder(b.id, 'month', 'ip'), /永久会员/)

  // 管理员
  await A.saveAdmin('boss', 'password1'); assert.equal(A.userByToken(await A.login('boss', 'password1', 'ip')).admin, 1); await failsAsync(A.saveAdmin('teacher', 'password1'), /普通用户/)
  const tmp = await A.resetByAdmin('teacher'); await A.login('teacher', tmp, 'ip'); await failsAsync(A.resetByAdmin('boss'), /服务器/)
  S.setPrice('month', '12.5'); assert.equal(S.plans()[0].cents, 1250); fails(() => S.setPrice('month', '0'), /格式/); fails(() => S.setPrice('__proto__', '1'), /格式/)
  assert.equal(readdirSync(join(dir, 'backup')).length, 1)
  console.log('通过：账号、会员、付款、兑换码规则')
} finally { db().close(); rmSync(dir, { recursive: true, force: true }) }
