import { configured } from '../../代码/项目代码/后端/Mail/index.js'
import { probeGmail } from '../../代码/项目代码/后端/Mail/Gmail.js'

// 不测试投递到任何收件人。Gmail 的只读请求会验证实际密钥、授权和剩余额度。
export async function checkMail(config) {
  const optional = [['brevo','BREVO_FROM','BREVO_API_KEY'],['resend','RESEND_FROM','RESEND_API_KEY']]
  let fallback = false
  for (const [id,from,key] of optional) {
    if (!config[from] && !config[key]) continue
    if (!configured(config,id)) throw Error(id + ' 发件地址与 API Key 需要成对配置')
    fallback = true
  }
  if (!config.GAS_URL && !config.GAS_SECRET && fallback) return
  if (!configured(config,'gmail')) throw Error('需填写 Google Apps Script 正式 /exec 地址与至少 32 位的脚本密钥')
  let result
  try {
    result = await probeGmail(config,AbortSignal.timeout(20000))
  } catch {
    throw Error('邮件桥无法访问。检查服务器网络、Web 应用地址和脚本访问权限')
  }
  if (result.status === 'quota') {
    if (fallback) return
    throw Error('Gmail 当日额度已用完。请等待恢复或配置备用通道')
  }
  if (result.status !== 'ready') {
    throw Error('邮件桥签名或授权检查未通过。核对 GAS_SECRET、脚本版本、Google 发信授权、主机时钟及 Web 应用访问权限')
  }
}
