import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { health, publish } from '../../部署/Cloudflare/actions.mjs'

const hex = (bytes = 32) => randomBytes(bytes).toString('hex')
const testName = 'jobs-email-verification-test'

// 每次运行只继承模拟云资源，不接触真实进程凭据、网络或 Wrangler。
function runner(t, cloud = {}, sandbox = false) {
  const name = sandbox ? testName : 'jobs-email-verification'
  const base = '/workers/scripts/' + name
  const origin = 'https://' + name + '.maildemo.workers.dev'
  const env = {
    GITHUB_REPOSITORY: 'JobsKits/JobsEmailVerification', GITHUB_REPOSITORY_ID: '12345678',
    GITHUB_SHA: hex(20), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '120', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_TOKEN: hex(), CLOUDFLARE_ACCOUNT_ID: hex(16), CLOUDFLARE_API_TOKEN: hex(),
    APP_KEYS: JSON.stringify({ client: hex() }), SIGNING_KEY: hex(), ADMIN_PASSWORD: hex(),
    GAS_SECRET: hex(), GAS_URL: 'https://script.google.com/macros/s/fixture/exec'
  }
  if (sandbox) {
    delete env.GAS_SECRET
    delete env.GAS_URL
    Object.assign(env,{JEV_WORKER_NAME:name, JEV_DB_NAME:name, APP_KEYS:JSON.stringify({ JobsEmailVerificationTest:hex() })})
  }
  if (!sandbox && cloud.recovery !== undefined) env.ADMIN_RECOVERY_EMAIL = cloud.recovery
  const events = [], temporary = [], logs = []
  const sensitive = [env.GITHUB_TOKEN, env.CLOUDFLARE_API_TOKEN, env.SIGNING_KEY, env.ADMIN_PASSWORD,
    env.GAS_SECRET, env.GAS_URL, env.ADMIN_RECOVERY_EMAIL, ...Object.values(JSON.parse(env.APP_KEYS))].filter(Boolean)
  t.after(() => {
    for (const file of temporary) assert.ok(!existsSync(file), '临时发布文件未销毁')
    for (const value of sensitive) assert.ok(!logs.join('\n').includes(value), '输出包含私有配置')
  })
  async function api(path, method = 'GET', body) {
    if (method === 'POST' && path === '/d1/database') {
      events.push('create')
      assert.equal(body.name, name)
      assert.ok(!cloud.db)
      cloud.db = { name, uuid: randomUUID() }
      return { ...cloud.db }
    }
    assert.equal(method, 'GET')
    if (path === '/workers/subdomain') return { subdomain: 'maildemo' }
    if (path === '/d1/database?name=' + name) return cloud.db ? [{ ...cloud.db }] : []
    if (path === base + '/settings') {
      if (cloud.next && cloud.lag > 0) {
        cloud.lag -= 1
      } else if (cloud.next) {
        cloud.version = cloud.next
        delete cloud.next
      }
      return cloud.version ? {} : null
    }
    if (path === base + '/deployments') {
      if (cloud.emptyReceipt) {
        cloud.emptyReceipt = false
        return { deployments: [] }
      }
      return { deployments: [{ versions: [{ version_id: cloud.version.id, percentage: 100 }] }] }
    }
    if (path === base + '/versions/' + cloud.version?.id) return structuredClone(cloud.version)
    if (path === '/d1/database/' + cloud.db?.uuid + '/time_travel/bookmark') {
      events.push('bookmark')
      return { bookmark: '00000001-00000002-00000003-00000004' }
    }
    assert.fail('未模拟的 API 路径 ' + path)
  }
  async function run(args) {
    const option = flag => {
      assert.ok(args.includes(flag), '缺少参数 ' + flag)
      return args[args.indexOf(flag) + 1]
    }
    const file = option('--config')
    temporary.push(file)
    const config = JSON.parse(readFileSync(file))
    assert.equal(config.name, name)
    assert.equal(config.vars.JEV_COMMIT, env.GITHUB_SHA)
    assert.equal(config.main, sandbox ? './sandbox.mjs' : '../../代码/项目代码/后端/Worker/index.js')
    assert.equal(config.vars.JEV_SITE_ORIGIN,'https://jobskits.github.io')
    for (const value of sensitive) assert.ok(!JSON.stringify([args, config]).includes(value))
    if (args.includes('--dry-run')) {
      events.push('dry')
      return ''
    }
    assert.equal(config.d1_databases[0].database_id, cloud.db.uuid)
    if (args[0] === 'd1') {
      assert.deepEqual(args.slice(1, 4), ['migrations', 'apply', 'DB'])
      assert.ok(args.includes('--remote'))
      events.push('migrate')
      if (cloud.failMigration) throw Error('migration refused')
      return ''
    }
    assert.equal(args[0], 'deploy')
    const secretsFile = option('--secrets-file')
    temporary.push(secretsFile)
    if (process.platform !== 'win32') assert.equal(statSync(secretsFile).mode & 0o077, 0)
    const secrets = JSON.parse(readFileSync(secretsFile))
    assert.equal(secrets.PUBLIC_ORIGIN, origin)
    for (const key of ['APP_KEYS','ADMIN_PASSWORD','SIGNING_KEY','GAS_URL','GAS_SECRET']) {
      assert.equal(secrets[key], env[key])
    }
    assert.ok(!secrets.CLOUDFLARE_API_TOKEN && !secrets.GITHUB_TOKEN)
    if (sandbox) assert.deepEqual(Object.keys(secrets).sort(), ['ADMIN_PASSWORD','APP_KEYS','PUBLIC_ORIGIN','SIGNING_KEY'])
    else assert.equal(secrets.ADMIN_RECOVERY_EMAIL,env.ADMIN_RECOVERY_EMAIL ?? '')
    assert.equal(option('--tag'), (sandbox ? 'jev-test-' : 'jev-') + env.GITHUB_REPOSITORY_ID)
    events.push('deploy')
    const version = {
      id: randomUUID(),
      annotations: { 'workers/tag': option('--tag'), 'workers/message': option('--message') },
      resources: { bindings: [{ name: 'DB', type: 'd1', id: cloud.db.uuid }] }
    }
    if (cloud.lag) cloud.next = version
    else cloud.version = version
    return 'Current Version ID: ' + (cloud.mismatch ? randomUUID() : version.id)
  }
  const probe = async (url, options) => {
    events.push('probe')
    assert.equal(url, origin)
    assert.equal(options.commit, env.GITHUB_SHA)
    assert.equal(options.sandbox, sandbox)
    if (cloud.failProbe) throw Error('probe failed')
  }
  const execute = (mode = sandbox ? 'sandbox' : 'deploy', extra = {}) => publish({
    mode, env, api, run, probe, current: async () => cloud.head ?? env.GITHUB_SHA,
    log: line => logs.push(line), pause:async () => events.push('wait'), ...extra
  })
  return { env, events, execute, writes: () => events.filter(e => ['create','migrate','deploy'].includes(e)) }
}

test('T10 · 缺凭据、非 main 和过期提交不得写云资源，doctor 只读试打包', async t => {
  for (const change of [{ CLOUDFLARE_API_TOKEN: '' }, { GITHUB_REF: 'refs/heads/topic' }]) {
    const r = runner(t)
    Object.assign(r.env, change)
    await assert.rejects(r.execute())
    assert.deepEqual(r.writes(), [])
  }
  const stale = runner(t, { head: hex(20) })
  await assert.rejects(stale.execute())
  assert.deepEqual(stale.writes(), [])
  const check = runner(t)
  await check.execute('doctor')
  assert.deepEqual(check.events, ['dry'])
})

test('T14 · 仅正式步骤读取找回邮箱，撤销时清空旧绑定，无效配置在发布前阻断', async t => {
  const workflow = readFileSync(new URL('../../.github/workflows/Deploy.yml',import.meta.url),'utf8')
  const production = workflow.slice(workflow.indexOf('\n  production:'),workflow.indexOf('\n  site:'))
  assert.match(production,/ADMIN_RECOVERY_EMAIL: \$\{\{ secrets\.ADMIN_RECOVERY_EMAIL \}\}/)
  assert.ok(!workflow.replace(production,'').includes('ADMIN_RECOVERY_EMAIL'))
  const cloud = { recovery:'owner+admin@example.com' }
  await runner(t,cloud).execute()
  delete cloud.recovery
  await runner(t,cloud).execute()
  for (const recovery of ['invalid','owner@example.com,other@example.com','owner@example.com\r\nBcc:other@example.com']) {
    const r=runner(t,{recovery})
    await assert.rejects(r.execute(),e=>e.message.includes('ADMIN_RECOVERY_EMAIL') && !e.message.includes(recovery))
    assert.deepEqual(r.events,[])
  }
})

test('T10 · 首次发布并更换 runner，复核 Worker 归属和恢复点后复用 D1', async t => {
  const cloud = {}
  const first = runner(t, cloud)
  await first.execute()
  assert.deepEqual(first.writes(), ['create','migrate','deploy'])
  assert.ok(first.events.indexOf('dry') >= 0 && first.events.indexOf('dry') < first.events.indexOf('create'))
  assert.equal(first.events.at(-1), 'probe')
  const previous = cloud.version.id
  const next = runner(t, cloud)
  next.env.CLOUDFLARE_ACCOUNT_ID = first.env.CLOUDFLARE_ACCOUNT_ID
  next.env.GITHUB_RUN_ID = '121'
  await next.execute()
  assert.deepEqual(next.writes(), ['migrate','deploy'])
  assert.ok(next.events.indexOf('bookmark') >= 0 && next.events.indexOf('bookmark') < next.events.indexOf('migrate'))
  assert.equal(next.events.at(-1), 'probe')
  assert.notEqual(cloud.version.id, previous)
})

test('T10 · 未确认的同名库、其他仓库的 Worker 和漂移的绑定均不可接管', async t => {
  const cloud = {}
  await runner(t, cloud).execute()
  for (const mutate of [
    state => { delete state.version },
    state => { state.version.annotations['workers/tag'] = 'jev-9999' },
    state => { state.version.resources.bindings[0].id = randomUUID() }
  ]) {
    const state = structuredClone(cloud)
    mutate(state)
    const r = runner(t, state)
    await assert.rejects(r.execute())
    assert.deepEqual(r.writes(), [])
  }
})

test('T10 · 迁移失败不发布，版本不符或探针失败不能报成功', async t => {
  const migration = runner(t, { failMigration: true })
  await assert.rejects(migration.execute(), /migration refused/)
  assert.deepEqual(migration.writes(), ['create','migrate'])
  const version = runner(t, { mismatch: true })
  await assert.rejects(version.execute())
  assert.equal(version.events.at(-1), 'deploy')
  const probe = runner(t, { failProbe: true })
  await assert.rejects(probe.execute(), /probe failed/)
  assert.equal(probe.events.at(-1), 'probe')
})

function oldSandbox() {
  const db = {name:testName, uuid:randomUUID()}
  return {db,version:{
    id:randomUUID(),
    annotations:{'workers/tag':'jev-sandbox-1798130000000'},
    resources:{bindings:[{name:'DB',type:'d1',id:db.uuid}]}
  }}
}

function adopt(t, cloud) {
  const r = runner(t, cloud, true)
  r.env.JEV_INITIAL_VERSION = cloud.version.id
  r.env.JEV_D1_ID = cloud.db.uuid
  return r
}

test('沙箱创建、精确迁移旧版本与后续发布不依赖生产发信权限，传播延迟不重复写', async t => {
  const fresh = runner(t, {emptyReceipt:true}, true)
  await fresh.execute('sandbox',{checkMail:async()=>assert.fail('沙箱不应联系发信端')})
  assert.deepEqual(fresh.writes(), ['create','migrate','deploy'])
  assert.equal(fresh.events.filter(e => e === 'wait').length,1)
  const cloud = oldSandbox()
  cloud.lag = 2
  const transfer = adopt(t,cloud)
  await transfer.execute()
  assert.deepEqual(transfer.writes(), ['migrate','deploy'])
  assert.equal(transfer.events.filter(e => e === 'wait').length, 2)
  assert.equal(cloud.version.annotations['workers/tag'], 'jev-test-' + transfer.env.GITHUB_REPOSITORY_ID)
  assert.equal(cloud.db.uuid, transfer.env.JEV_D1_ID)
  const repeat = runner(t, cloud, true)
  repeat.env.JEV_D1_ID = cloud.db.uuid
  await repeat.execute()
  assert.deepEqual(repeat.writes(), ['migrate','deploy'])
})

test('沙箱拒绝错误授权、生产环境标记、遗留通道、跨业务及非测试库', async t => {
  for (const mutate of [
    env => { delete env.JEV_D1_ID },
    env => { delete env.JEV_INITIAL_VERSION },
    env => { env.JEV_INITIAL_VERSION = randomUUID() },
    env => { env.JEV_D1_ID = randomUUID() },
    env => { env.JEV_DB_NAME = 'production-db' },
    env => { env.JEV_WORKER_NAME = 'jobs-email-verification' },
    env => { env.APP_KEYS = JSON.stringify({default:hex()}) },
    env => { env.GAS_SECRET = hex() },
    env => { env.ADMIN_RECOVERY_EMAIL = 'owner@example.com' },
    env => { env.BREVO_FROM = 'other@example.com' },
    env => { env.RESEND_API_KEY = hex() },
    (env,cloud) => { cloud.version.annotations['workers/tag'] = 'jev-' + env.GITHUB_REPOSITORY_ID },
    (env,cloud) => { cloud.version.annotations['workers/tag'] = 'jev-test-111111' },
    (env,cloud) => { cloud.emptyReceipt = true },
    (env,cloud) => { cloud.version.resources.bindings.push({name:'GAS_SECRET',type:'secret_text'}) },
    (env,cloud) => { cloud.version.resources.bindings.push({name:'ADMIN_RECOVERY_EMAIL',type:'secret_text'}) },
    (env,cloud) => { delete cloud.version }
  ]) {
    const cloud = oldSandbox()
    const r = adopt(t,cloud)
    mutate(r.env,cloud)
    await assert.rejects(r.execute())
    assert.deepEqual(r.writes(), [])
  }
})

test('正式环境不能认领测试 Worker 或 D1，发信体检出错时停止云端写入', async t => {
  for (const change of [{JEV_DB_NAME:testName},{JEV_WORKER_NAME:testName},{JEV_INITIAL_VERSION:randomUUID()}]) {
    const r = runner(t)
    Object.assign(r.env,change)
    await assert.rejects(r.execute(),/沙箱/)
    assert.deepEqual(r.writes(), [])
  }
  const r = runner(t)
  await assert.rejects(r.execute('deploy',{checkMail:async()=>{throw Error('mail check failed')}}), /mail check failed/)
  assert.deepEqual(r.events,['dry'])
})

test('正式探针要求同一提交的健康响应，拒绝将模拟投递当作生产可用', async () => {
  const commit = hex(20)
  const target = 'https://jobs-email-verification.demo.workers.dev'
  let sandbox = false, deployment = commit
  const request = async url => {
    if (url === target + '/admin') return new Response('<script src="admin.js"></script>')
    if (url === target + '/healthz') return Response.json({ok:true,service:'JobsEmailVerification',sandbox,deployment})
    return Response.json({ok:true,database:'ready',delivery:'configured'})
  }
  const run = () => health(target,{commit,sandbox:false},request,async()=>{})
  await run()
  sandbox = true
  await assert.rejects(run(),/探测/)
  sandbox = false
  deployment = hex(20)
  await assert.rejects(run(),/探测/)
})
