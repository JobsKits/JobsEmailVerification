// GitHub 托管 runner 没有上次的本地回执。用线上版本标记和 D1 绑定核对实例。
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { validate } from '../../代码/项目代码/后端/Worker/index.js'
import { configured } from '../../代码/项目代码/后端/Mail/index.js'
import { mailbox } from '../../代码/项目代码/后端/Mail/Message.js'
import { sandboxOnly } from './sandbox.mjs'
import { checkMail } from '../配置/mail-check.mjs'

const folder = dirname(fileURLToPath(import.meta.url))
const root = join(folder, '../..')
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const providers = { gmail: ['GAS_URL','GAS_SECRET'], brevo: ['BREVO_FROM','BREVO_API_KEY'], resend: ['RESEND_FROM','RESEND_API_KEY'] }
const productionOnly = new Set(['ADMIN_RECOVERY_EMAIL',...Object.values(providers).flat()])

class DeploymentError extends Error {}
function check(condition, message) {
  if (!condition) throw new DeploymentError(message)
}

function settings(env, sandbox) {
  const required = ['CLOUDFLARE_API_TOKEN','CLOUDFLARE_ACCOUNT_ID','APP_KEYS','ADMIN_PASSWORD','SIGNING_KEY']
  const missing = required.filter(key => !env[key]?.trim())
  check(!missing.length, (sandbox ? 'sandbox' : 'production') + ' 缺少密钥 ' + missing.join('、'))
  check(/^[0-9a-f]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID), 'Cloudflare 账号 ID 格式无效')
  const config = { APP_KEYS: env.APP_KEYS, ADMIN_PASSWORD: env.ADMIN_PASSWORD, SIGNING_KEY: env.SIGNING_KEY }
  if (sandbox) {
    check(!Object.keys(env).some(key => productionOnly.has(key)), '沙箱禁止注入发信配置或管理员找回邮箱')
    check(sandboxOnly({...config, PUBLIC_ORIGIN:'https://check-test.check.workers.dev'}),
      '沙箱仅允许 JobsEmailVerificationTest 和独立的安全凭据')
    return config
  }
  // Wrangler 合并密钥，故须主动清空已撤销的找回邮箱及通道凭据。
  for (const key of productionOnly) config[key] = env[key] === undefined ? '' : env[key]
  check(config.ADMIN_RECOVERY_EMAIL === '' || mailbox(config.ADMIN_RECOVERY_EMAIL),
    'ADMIN_RECOVERY_EMAIL 仅允许单个邮箱或空字符串')
  for (const [id, keys] of Object.entries(providers)) {
    check(!keys.some(key => config[key]) || configured(config, id), '通道配置不完整或格式错误 ' + id)
  }
  try { validate({ ...config, PUBLIC_ORIGIN: 'https://check.invalid' }) }
  catch { throw new DeploymentError('应用密钥、管理员密码或通道不合规，至少配置一个完整通道') }
  return config
}

export async function publish({ mode, env, api, run, current, probe, log, checkMail, pause = wait }) {
  check(['doctor','deploy','sandbox'].includes(mode) && env.GITHUB_REF === 'refs/heads/main', '仅支持 main 的体检和部署')
  check(/^[0-9a-f]{40}$/.test(env.GITHUB_SHA) && [env.GITHUB_REPOSITORY_ID,env.GITHUB_RUN_ID,env.GITHUB_RUN_ATTEMPT].every(v=>/^\d+$/.test(v)), '缺少 Actions 运行标识')
  const sandbox = mode === 'sandbox'
  const name = env.JEV_WORKER_NAME || (sandbox ? 'jobs-email-verification-test' : 'jobs-email-verification')
  const dbName = env.JEV_DB_NAME || name
  check([name,dbName].every(n => /^[a-z][a-z0-9-]{0,60}[a-z0-9]$/.test(n)), '资源名无效')
  check([name,dbName].every(n => n.endsWith('-test') === sandbox), '仅沙箱 Worker 和 D1 使用 -test 后缀')
  check(!env.JEV_INITIAL_VERSION || (sandbox && uuid.test(env.JEV_INITIAL_VERSION) && uuid.test(env.JEV_D1_ID)),
    '首次迁移旧沙箱需要同时确认 Worker 版本和 D1 标识')
  const config = settings(env, sandbox)
  const tag = (sandbox ? 'jev-test-' : 'jev-') + env.GITHUB_REPOSITORY_ID
  const message = env.GITHUB_SHA + ' run ' + env.GITHUB_RUN_ID + '.' + env.GITHUB_RUN_ATTEMPT
  const script = '/workers/scripts/' + name
  async function latest() {
    check(await current() === env.GITHUB_SHA, 'main 已更新，拒绝用旧提交发布')
  }
  async function inspect(published = false) {
    if (await api(script + '/settings') === null) return null
    const { deployments } = await api(script + '/deployments')
    if (published && deployments?.length === 0) return null
    const versions = deployments?.[0]?.versions
    const id = versions?.[0]?.version_id
    check(versions?.length === 1 && versions[0].percentage === 100 && uuid.test(id), 'Worker 版本缺失或正在分流')
    const v = await api(script + '/versions/' + id)
    const bindings = v.resources?.bindings || []
    const binding = bindings.find(b => b.name === 'DB' && b.type === 'd1')
    const actualTag = v.annotations?.['workers/tag']
    const legacy = sandbox && id === env.JEV_INITIAL_VERSION && binding?.id === env.JEV_D1_ID &&
      /^jev-sandbox-\d{13}$/.test(actualTag)
    check(v.id === id && (actualTag === tag || legacy) && uuid.test(binding?.id), 'Worker 不属于本仓库或 D1 绑定异常')
    if (sandbox) {
      check(!bindings.some(b => productionOnly.has(b.name)), '沙箱中发现遗留发信配置或管理员找回邮箱')
    }
    return { id, db: binding.id, message: v.annotations['workers/message'], tag:actualTag }
  }
  await latest()
  const { subdomain } = await api('/workers/subdomain')
  check(/^[a-z0-9][a-z0-9-]{0,62}$/.test(subdomain), '请先开通 workers.dev 子域')
  config.PUBLIC_ORIGIN = 'https://' + name + '.' + subdomain + '.workers.dev'
  const before = await inspect()
  check(before || !env.JEV_INITIAL_VERSION, '待迁移的旧沙箱不存在，停止创建资源')
  const databases = await api('/d1/database?name=' + dbName)
  const existing = databases.filter(row => row.name === dbName)
  let db = existing[0]
  check(existing.length <= 1 && (!db || uuid.test(db.uuid)), 'D1 标识不唯一或无效')
  if (before) check(before.db === db?.uuid, 'D1 与已发布的 Worker 绑定不匹配')
  if (env.JEV_D1_ID || (db && !before)) {
    check(db && env.JEV_D1_ID === db.uuid, '已有专用库需要精确匹配 JEV_D1_ID')
  }
  async function unchanged() {
    check((await inspect())?.id === before?.id, '线上版本已变化，停止操作')
    await latest()
  }
  const template = JSON.parse(readFileSync(join(folder,'wrangler.jsonc'),'utf8'))
  const binding = template.d1_databases[0]
  template.name = name
  template.vars = { JEV_COMMIT:env.GITHUB_SHA }
  const owner = env.GITHUB_REPOSITORY?.split('/')[0]?.toLowerCase()
  check(owner && /^[a-z0-9][a-z0-9-]{0,38}$/.test(owner), '无法确定仓库的 GitHub Pages 来源')
  template.vars.JEV_SITE_ORIGIN = 'https://' + owner + '.github.io'
  if (sandbox) template.main = './sandbox.mjs'
  binding.database_name = dbName
  if (db) binding.database_id = db.uuid
  const candidate = join(folder, 'wrangler.' + randomUUID() + '.local.jsonc')
  const temp = mkdtempSync(join(tmpdir(), 'jev-deploy-'))
  const secrets = join(temp, sandbox ? 'sandbox.json' : 'production.json')
  const wrangler = (...args) => run([...args, '--config', candidate])
  try {
    writeFileSync(candidate, JSON.stringify(template), {flag:'wx',mode:0o600})
    await wrangler('deploy','--no-autoconfig','--dry-run')
    log('通过配置、目标归属与试打包检查。' + (db ? '已定位专用 D1。' : '正式发布时将新建专用 D1。'))
    if (!sandbox && checkMail && config.GAS_URL) await checkMail(config)
    if (mode === 'doctor') return
    await unchanged()
    if (!db) {
      db = await api('/d1/database','POST',{ name:dbName })
      check(db.name === dbName && uuid.test(db.uuid), '创建专用 D1 后未取得有效标识')
      binding.database_id = db.uuid
      writeFileSync(candidate, JSON.stringify(template))
      log('已创建 D1。若首次发布中断，核对控制台后用 JEV_D1_ID 重新关联。')
    } else {
      // 备份留在 Cloudflare，公开仓库的日志与制品不保存 SQL 或书签原值。
      const timestamp = new Date().toISOString()
      const point = await api('/d1/database/' + db.uuid + '/time_travel/bookmark')
      check(typeof point.bookmark === 'string' && point.bookmark.trim(), '缺少 D1 Time Travel 恢复点')
      log('已核对 D1 Time Travel。迁移前 UTC 时间 ' + timestamp)
    }
    await unchanged()
    log('应用 D1 增量迁移')
    await wrangler('d1','migrations','apply','DB','--remote','--force')
    await unchanged()
    writeFileSync(secrets, JSON.stringify(config), {flag:'wx',mode:0o600})
    log('发布 Worker 与密钥')
    const output = await wrangler('deploy','--no-autoconfig','--secrets-file',secrets,'--tag',tag,'--message',message)
    // 已提交后只轮询只读回执。绝不因传播延迟重复迁移或发布。
    let after
    for (let i=0; i<6; i++) {
      if (i) await pause(1000 * i)
      after = await inspect(true)
      if (after && after.id !== before?.id) break
    }
    check(after && after.tag === tag && after.id !== before?.id && output.includes(after.id) && after.db === db.uuid &&
          after.message === message, '发布后版本或绑定不符，请核对 Cloudflare 部署记录')
    await probe(config.PUBLIC_ORIGIN, {sandbox, commit:env.GITHUB_SHA, site:template.vars.JEV_SITE_ORIGIN})
    log(sandbox ? '已核验沙箱版本、D1、模拟投递标志、管理端隔离和匿名请求拒绝。' :
      '已核验本次 Worker 版本、D1、/healthz、/readyz 和 /admin。')
    return config.PUBLIC_ORIGIN
  } finally {
    rmSync(candidate,{force:true})
    rmSync(temp,{recursive:true,force:true})
  }
}

async function cloud(path,method='GET',body) {
  const result = await fetch('https://api.cloudflare.com/client/v4/accounts/' + process.env.CLOUDFLARE_ACCOUNT_ID + path, {
    method, redirect:'error', signal:AbortSignal.timeout(30000),
    headers: { Authorization:'Bearer ' + process.env.CLOUDFLARE_API_TOKEN, 'Content-Type':'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const data = await result.json()
  const code = data.errors?.[0]?.code
  if (result.status === 404 && path.endsWith('/settings') && [10007,10090,10013].includes(code)) return null
  check(result.ok && data.success && data.result != null, 'Cloudflare ' + method + ' HTTP ' + result.status +
    (Number.isInteger(code) ? ' 错误码 ' + code : ''))
  return data.result
}

async function mainHead() {
  const r = await fetch('https://api.github.com/repos/' + process.env.GITHUB_REPOSITORY + '/git/ref/heads/main', {
    headers: { Authorization:'Bearer ' + process.env.GITHUB_TOKEN },
    redirect:'error', signal:AbortSignal.timeout(15000)
  })
  check(r.ok, '读取 main 失败，HTTP ' + r.status)
  return (await r.json()).object.sha
}

function command(args) {
  const { PATH, HOME, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN } = process.env
  const executable = join(root,'node_modules/wrangler/bin/wrangler.js')
  const child = spawnSync(process.execPath,[executable,...args], {
    cwd:root, timeout:300000, encoding:'utf8', killSignal:'SIGKILL',
    env:{ PATH, HOME, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, CI:'true', WRANGLER_SEND_METRICS:'false', NO_COLOR:'1' }
  })
  // Wrangler 的输出可能含资源标识与凭据路径，公开日志仅记录阶段和退出状态。
  check(child.status === 0, 'Wrangler ' + args[0] + ' 失败，退出状态 ' + (child.status ?? child.signal ?? '异常'))
  return child.stdout
}

export async function health(origin, {sandbox, commit, site}, request = fetch, pause = wait) {
  const get = (path, cors = false) => request(origin+path, {
    redirect:'error', signal:AbortSignal.timeout(6000), headers:cors ? {Origin:site} : {}
  })
  for (let i=0; i<8; i++) {
    if (i) await pause(i * 1000)
    try {
      const [live, ready, admin] = await Promise.all([get('/healthz',sandbox),get('/readyz',sandbox),get('/admin')])
      if (!live.ok || !ready.ok) continue
      const l = await live.json()
      const r = await ready.json()
      if (!l.ok || l.service !== 'JobsEmailVerification' || l.deployment !== commit || !r.ok || r.database !== 'ready') continue
      if (sandbox) {
        if (admin.status !== 404 || ![l,r].every(v => v.sandbox === true && v.realMail === false &&
            v.delivery === 'simulated' && v.deployment === commit)) continue
        if (![live,ready].every(resp => resp.headers.get('x-jev-sandbox') === 'no-mail' &&
            resp.headers.get('access-control-allow-origin') === site)) continue
        const anonymous = await get('/v1/email/status?requestId='+randomUUID())
        if (anonymous.status === 401 && (await anonymous.json()).error?.code === 'unauthorized') return
      } else if (!l.sandbox && !r.sandbox && admin.ok && r.delivery === 'configured' &&
          (await admin.text()).includes('admin.js')) return
    } catch { /* 容忍发布后的短时传播延迟 */ }
  }
  throw new DeploymentError('部署已提交，公网探测未通过。请核对版本、DNS 与发信额度')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const log = line => {
    console.log(line)
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n\n')
  }
  try {
    await publish({mode:process.env.JEV_MODE, env:process.env, api:cloud, run:command, current:mainHead, probe:health, log, checkMail})
  } catch (error) {
    console.error(error instanceof DeploymentError ? error.message : '执行中断，请核对最后成功阶段、网络与平台状态')
    process.exitCode = 1
  }
}
