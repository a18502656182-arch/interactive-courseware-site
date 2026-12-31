// 建立或修改管理员账号。从标准输入读两行：用户名、密码。由 deploy/config.sh 调用。
import { readFileSync } from 'node:fs'
import { saveAdmin } from '../lib/account.ts'
const [name = '', password = ''] = readFileSync(0, 'utf8').split('\n')
try { await saveAdmin(name, password); console.log(`管理员账号：${name.trim().toLowerCase()} 已保存`) } catch (e) { console.log(`管理员账号：没有保存，${e.message}`); process.exitCode = 1 }
process.exit()
