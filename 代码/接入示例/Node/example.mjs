import { createInterface } from 'node:readline/promises'
import { EmailVerification } from './Client.mjs'

const ui = createInterface({input:process.stdin,output:process.stdout})
try {
  const { JEV_ORIGIN:origin, JEV_APP_ID:appId, JEV_API_KEY:apiKey } = process.env
  const client = new EmailVerification({origin, appId, apiKey})
  const email = (await ui.question('接收测试邮件的本人邮箱（留空退出） ')).trim()
  if (email) {
    const action = { email, purpose:'register', method:'both' }
    const {requestId} = await client.send(action,crypto.randomUUID())
    const code = (await ui.question('输入收到的六位验证码，或点击邮件链接确认后直接回车 ')).trim()
    if (code) await client.verify(requestId,code)
    const {status} = await client.status(requestId)
    if (status === 'verified') {
      const result = await client.consume(requestId,action)
      console.log(result.status === 'consumed' ? '已领取，可继续原注册操作。' : '未领取。')
    } else {
      console.log('未执行注册，当前验证状态',status)
    }
  }
} catch (error) {
  console.error('操作未完成',error.status || '',error.message)
  process.exitCode = 1
} finally {
  ui.close()
}
