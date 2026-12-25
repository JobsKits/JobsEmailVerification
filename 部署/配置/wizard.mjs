// 首次双击部署时收集缺项。已有配置和非交互入口继续使用服务器的同一套校验。
import fs from 'node:fs'
import path from 'node:path'
import { isIP } from 'node:net'
import { spawnSync } from 'node:child_process'
import { randomBytes, X509Certificate } from 'node:crypto'
import { createSecureContext } from 'node:tls'
import { Writable } from 'node:stream'
import { createInterface } from 'node:readline'
import { configured } from '../../代码/项目代码/后端/Mail/index.js'
import { mailbox } from '../../代码/项目代码/后端/Mail/Message.js'
import { checkMail } from './mail-check.mjs'

const secret = () => randomBytes(32).toString('base64url')
const check = (value, reason) => { if (!value) throw Error(reason) }
const cancel = () => Object.assign(Error('已取消输入'), { code:'ECANCELED' })

// readline 的终端编辑由空写入流承接。API Token 与桥接密钥不进入 stdout、日志或历史。
export function question(text, masked = false) {
  const input = process.stdin
  check(input.isTTY && process.stdout.isTTY, '向导仅用于交互终端')
  const muted = new Writable({ write(_chunk, _encoding, done) { done() } })
  const color = !('NO_COLOR' in process.env) && process.env.PLAIN_OUTPUT !== '1' &&
    process.env.TERM !== 'dumb' && (process.env.TERM || process.platform === 'win32')
  const label = text + (masked ? '（输入隐藏）' : '') + ' '
  return new Promise((resolve, reject) => {
    const rl = createInterface({input, output:masked ? muted : process.stdout, terminal:true, historySize:0})
    process.stdout.write(color ? '\x1b[1;31m' + label + '\x1b[0m' : label)
    rl.once('SIGINT', () => rl.close())
    rl.once('close', () => {
      if (masked) process.stdout.write('\n')
      reject(cancel())
    })
    rl.question('', result => {
      resolve(result.trim())
      rl.close()
    })
  })
}

export async function repeat(operation, ask = question, info = console.log) {
  for (;;) {
    try { return await operation() }
    catch (e) {
      if (e.code === 'ECANCELED') throw e
      info('✖ ' + (e instanceof SyntaxError ? '配置 JSON 语法错误，请修复。' : e.code || e.message))
      await ask('修复后按回车重新检查，Ctrl+C 取消。')
    }
  }
}

async function field(ask, info, label, valid, error, masked = false) {
  for (;;) {
    const value = await ask(label, masked)
    if (valid(value)) return value
    info(error)
  }
}

function localCertificate(state, tool) {
  const folder = fs.mkdtempSync(path.join(state,'LocalTLS-'))
  const cert = path.join(folder,'localhost.crt')
  const key = path.join(folder,'localhost.key')
  const cnf = path.join(folder,'openssl.cnf')
  fs.writeFileSync(cnf,'[req]\ndistinguished_name=dn\nx509_extensions=v3\nprompt=no\n[dn]\nCN=localhost\n[v3]\nsubjectAltName=IP:127.0.0.1,DNS:localhost\n', {mode:0o600,flag:'wx'})
  const result = spawnSync(tool, ['req','-x509','-newkey','rsa:2048','-nodes','-days','30',
    '-config',cnf,'-keyout',key,'-out',cert], {stdio:'ignore',timeout:30000})
  if (result.status !== 0) {
    for (const file of [cnf,key,cert]) fs.rmSync(file,{force:true})
    fs.rmdirSync(folder)
    throw Error('本机调试证书生成失败。请准备 OpenSSL，或提供已有 HTTPS 证书。')
  }
  if (process.platform !== 'win32') fs.chmodSync(key,0o600)
  return {TLS_CERT:cert,TLS_KEY:key}
}

function validOrigin(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.origin === value && !['0.0.0.0','[::]'].includes(url.hostname)
  } catch { return false }
}

function checkPair(config) {
  const {TLS_KEY:key,TLS_CERT:cert} = config
  for (const f of [key,cert]) check(f && path.isAbsolute(f) && fs.lstatSync(f).isFile(),'需要已有证书和私钥的绝对路径。')
  const st = fs.lstatSync(key)
  check(process.platform === 'win32' || (st.uid===process.getuid() && !(st.mode&0o077)),'私钥须归当前用户，权限为 600。')
  const data = fs.readFileSync(cert)
  const parsed = new X509Certificate(data)
  const host = new URL(config.PUBLIC_ORIGIN).hostname.replace(/^\[|\]$/g,'')
  const matches = parsed.checkHost(host) || parsed.checkIP(host)
  check(matches && Date.parse(parsed.validFrom) <= Date.now() && Date.parse(parsed.validTo) > Date.now(),
    '证书已过期、尚未生效或与公开地址不匹配。')
  createSecureContext({cert:data,key:fs.readFileSync(key)})
}

async function serverSettings(config, options) {
  const {ask,info,state,env,available} = options
  config.HOST ||= '127.0.0.1'
  config.DB_PATH ||= path.join(state, 'jev.sqlite')
  if (!validOrigin(config.PUBLIC_ORIGIN)) {
    const value = await field(ask, info,
      '对外 HTTPS 原点（不带路径，回车仅本机 https://127.0.0.1:8443）',
      v => !v || validOrigin(v),'格式应为 https://verify.example.com 或含端口的 HTTPS 原点，不能有尾斜线。')
    config.PUBLIC_ORIGIN = value || 'https://127.0.0.1:8443'
  }
  const host = new URL(config.PUBLIC_ORIGIN)
  const local = host.hostname === '127.0.0.1'
  config.PORT ||= Number(host.port || 8443)
  if (!local && !config.TLS_CERT) {
    info('默认在 127.0.0.1 监听，供本机反向代理访问。请自行核对外部域名、端口及防火墙。')
    config.HOST = await field(ask,info,'监听 IP（回车用 127.0.0.1，对外监听请明确输入 IP）',
      v=>!v || isIP(v),'请输入可用的本机 IP 地址。') || '127.0.0.1'
  }
  for (;;) {
    try {
      check(Number.isInteger(+config.PORT) && +config.PORT>=1 && +config.PORT<=65535,'端口须为 1 至 65535。')
      await available(config)
      break
    } catch (e) {
      info('本机监听地址或端口不可用。' + (e.code || e.message))
      if (!local) config.HOST = await field(ask, info, '调整监听 IP，回车重试当前 IP', v=>!v || isIP(v),'IP 格式有误。') || config.HOST
      const port = await field(ask,info,'新监听端口（回车重试当前端口）',v=>!v || (/^\d+$/.test(v) && +v>=1 && +v<=65535),'端口须为 1 至 65535。')
      if (port) config.PORT = Number(port)
      if (local) config.PUBLIC_ORIGIN = new URL('https://127.0.0.1:'+config.PORT).origin
    }
  }
  if (local) info('仅本机 HTTPS 调试。自签证书有效 30 天，不会修改系统信任，不能用于公网服务。')
  let generate = local
  for (;;) {
    if (config.TLS_CERT && config.TLS_KEY) {
      try { checkPair(config); break }
      catch { info('证书或私钥不可用，请检查路径、有效期、域名、权限和密钥配对。') }
    }
    if (generate) {
      try { Object.assign(config, localCertificate(state,env.JEV_OPENSSL || 'openssl')); generate=false; continue }
      catch (e) {
        info(e.message)
        const tool = await ask('输入 OpenSSL 可执行文件绝对路径，或回车提供本机证书。')
        if (tool) {
          if (path.isAbsolute(tool)) env.JEV_OPENSSL = tool
          else info('需要绝对路径。')
          continue
        }
        generate=false
      }
    }
    for (const [k,label] of [['TLS_CERT','证书链 PEM 文件'],['TLS_KEY','私钥 PEM 文件']]) {
      config[k]=await field(ask, info, label + '绝对路径', v=>path.isAbsolute(v) && fs.existsSync(v),'指定的文件不存在。')
    }
  }
  if (local) env.JEV_CA = config.TLS_CERT
}

export async function cloudSettings({env,ask,info,cloudOrigin}) {
  let id=env.CLOUDFLARE_ACCOUNT_ID
  let token=env.CLOUDFLARE_API_TOKEN
  info('使用限当前账户的 Workers Scripts 和 D1 编辑令牌。令牌只用于本进程，不保存到配置。')
  for (;;) {
    if (!/^[a-f0-9]{32}$/i.test(id)) id=await field(ask,info,'Cloudflare 账户 ID',v=>/^[a-f0-9]{32}$/i.test(v),'账户 ID 应为 32 位十六进制。')
    if (!token || /\s/.test(token)) token=await field(ask,info,'Cloudflare API Token',v=>/^\S+$/.test(v),'请输入有效令牌。',true)
    env.CLOUDFLARE_ACCOUNT_ID=id
    env.CLOUDFLARE_API_TOKEN=token
    try {
      const origin=await cloudOrigin(id)
      // 维护已有实例只核对账户与回执，无须为已撤下的服务解析子域。
      if (origin !== null) check(validOrigin(origin),'账户需先开通 workers.dev 子域。')
      return origin
    } catch (e) {
      info('云端只读体检未通过，请检查令牌权限、账户、workers.dev 子域和网络。')
      id=await field(ask,info,'更正账户 ID（回车保留）',v=>!v || /^[a-f0-9]{32}$/i.test(v),'账户 ID 应为 32 位十六进制。') || id
      token=await ask('更正 API Token（回车保留）',true) || token
    }
  }
}

async function mailSettings(config,{ask,info,mail,location}) {
  const ready = () => ['gmail','brevo','resend'].some(id=>configured(config,id))
  while (true) {
    if (ready()) {
      try { await mail(config); return }
      catch (e) {
        info('发信体检未通过。' + e.message)
        if (!config.GAS_URL) throw e
      }
    }
    info('请在 Google Apps Script 运行 checkMailAccess 并授权发信。脚本属性 GAS_SECRET 必须与本机一致。')
    info('首次生成的 GAS_SECRET 位于私有文件 '+location+'。不要将密钥发到聊天或提交仓库。')
    const url = await field(ask, info,'正式 Web 应用 /exec 地址（已填时回车重试）',
      v=>configured({...config,GAS_URL:v||config.GAS_URL,GAS_SECRET:'x'.repeat(32)},'gmail'),'请输入正式的 https://script.google.com/macros/s/…/exec 地址。',true)
    config.GAS_URL=url||config.GAS_URL
    config.GAS_SECRET=await field(ask,info,'已有脚本的 GAS_SECRET（回车保留本地密钥）',
      v=>/^\S{32,}$/.test(v||config.GAS_SECRET) && ![config.ADMIN_PASSWORD,config.SIGNING_KEY,...Object.values(JSON.parse(config.APP_KEYS))].includes(v||config.GAS_SECRET),
      '密钥至少 32 位，不能有空白或复用业务、管理和签名密钥。',true) || config.GAS_SECRET
  }
}

export async function configure(options) {
  const opts={ask:question,info:console.log,mail:checkMail,...options}
  const {state,target,env,info,ask,inspect,save}=opts
  const location=path.join(state,'instance.json')
  const explicit=env.JEV_CONFIG && env.JEV_CONFIG!==location
  const cloudOrigin=target==='cloud'?await cloudSettings(opts):null
  if (target==='cloud') check(validOrigin(cloudOrigin),'云端部署需要完整的 HTTPS 原点。')
  if (explicit) {
    let file=env.JEV_CONFIG
    for (;;) {
      try {
        const config=await inspect(file)
        await opts.mail(config)
        if (target==='server') await opts.available(config)
        return file
      } catch(e) {
        if (e.code==='ECANCELED') throw e
        info('外部配置未通过，原文件不作改动。'+(e.code||e.message))
        file=await ask('修正后回车重试，或输入其它配置文件的绝对路径。') || file
      }
    }
  }
  const config=await repeat(async()=>{
    if (fs.existsSync(location)) {
      const meta=fs.lstatSync(location)
      check(meta.isFile() && (process.platform==='win32'||(!(meta.mode&0o077)&&meta.uid===process.getuid())),'配置文件类型、权限或归属不符。')
      const data=JSON.parse(fs.readFileSync(location,'utf8'))
      check(data.ADMIN_PASSWORD && data.SIGNING_KEY && data.APP_KEYS,'已有配置缺少核心凭据，请修复原文件。')
      return data
    }
    check(!fs.existsSync(path.join(state,'receipt.json')),'已有部署回执，须先恢复配套的 instance.json 或指定 JEV_CONFIG。')
    const ids=await field(ask,info,'首次接入的业务编号，多个用空格分隔（回车用 JobsEmailVerificationTest）',value=>{
      const list=value.split(/\s+/)
      return !value || (list.length<=100 && new Set(list).size===list.length && list.every(v=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(v)))
    },'请使用独立的 1 至 64 位字母数字编号，可含下划线、连字符。')
    const data={
      APP_KEYS:JSON.stringify(Object.fromEntries((ids||'JobsEmailVerificationTest').split(/\s+/).map(v=>[v,secret()]))),
      SIGNING_KEY:secret(), ADMIN_PASSWORD:secret(), GAS_SECRET:secret()
    }
    fs.writeFileSync(location,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600})
    return data
  },ask,info)
  const baseline=fs.readFileSync(location,'utf8')
  if (target==='server') await serverSettings(config,opts)
  else {
    check(!config.PUBLIC_ORIGIN || config.PUBLIC_ORIGIN===cloudOrigin,'已有配置与账户不匹配，拒绝改绑。')
    config.PUBLIC_ORIGIN=cloudOrigin
  }
  if (config.ADMIN_RECOVERY_EMAIL !== '' && !mailbox(config.ADMIN_RECOVERY_EMAIL)) {
    config.ADMIN_RECOVERY_EMAIL = await field(ask, info,
      '管理员找回邮箱（可选，回车关闭密码找回）',
      value => value === '' || mailbox(value), '请输入单个邮箱地址，或按回车关闭找回。', true)
  }
  await mailSettings(config,{...opts,location})
  check(fs.readFileSync(location,'utf8')===baseline,'配置已在另一会话修改，未覆盖原文件。')
  if (JSON.stringify(config)!==JSON.stringify(JSON.parse(baseline))) save(location,config)
  await inspect(location)
  info('业务密钥和管理员 admin 的初始密码保存在 '+location+'。重置后请使用新密码。请限制文件访问权限。')
  return location
}
