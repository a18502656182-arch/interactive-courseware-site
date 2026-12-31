import nodemailer from 'nodemailer'
import settings from '../content/settings.json'
import { UserError } from './db'

export const canMail = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS)

export async function sendCode(to: string, code: string, purpose: 'register' | 'reset') {
  const port = Number(process.env.SMTP_PORT || 465)
  const t = nodemailer.createTransport({ host: process.env.SMTP_HOST || 'smtp.qq.com', port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 10_000, socketTimeout: 15_000 })
  const what = purpose === 'register' ? '注册账号' : '重设密码'
  try {
    await t.sendMail({
      from: { name: settings.siteName, address: process.env.SMTP_FROM || process.env.SMTP_USER! }, to: { name: '', address: to },
      subject: `${code} 是你的${settings.siteName}验证码`,
      text: `你正在${settings.siteName}${what}，验证码是：\n\n${code}\n\n10 分钟内有效。如果不是你本人操作，忽略这封邮件即可。`
    })
  } catch (e) {
    console.error('[邮件发送失败]', e)
    throw new UserError('验证码邮件没有发出去，请检查邮箱，或稍后再试')
  }
}
