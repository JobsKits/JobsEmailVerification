import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { publish } from '../../部署/Cloudflare/actions.mjs'

const name = 'jobs-email-verification'
const base = '/workers/scripts/' + name
const origin = 'https://' + name + '.maildemo.workers.dev'
const hex = (bytes = 32) => randomBytes(bytes).toString('hex')

// 每次运行只继承模拟云资源，不接触真实进程凭据、网络或 Wrangler。
function runner(t, cloud = {}) {
  const env = {
    GITHUB_REPOSITORY: 'JobsKits/JobsEmailVerification', GITHUB_REPOSITORY_ID: '12345678',
    GITHUB_SHA: hex(20), GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '120', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_TOKEN: hex(), CLOUDFLARE_ACCOUNT_ID: hex(16), CLOUDFLARE_API_TOKEN: hex(),
    APP_KEYS: JSON.stringify({ client: hex() }), SIGNING_KEY: hex(), ADMIN_PASSWORD: hex(),
    GAS_SECRET: hex(), GAS_URL: 'https://script.google.com/macros/s/fixture/exec'
  }
  const events = [], temporary = [], logs = []
  const sensitive = [env.GITHUB_TOKEN, env.CLOUDFLARE_API_TOKEN, env.SIGNING_KEY, env.ADMIN_PASSWORD,
    env.GAS_SECRET, env.GAS_URL, JSON.parse(env.APP_KEYS).client]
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
    if (path === base + '/settings') return cloud.version ? {} : null
    if (path === base + '/deployments') {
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
    assert.equal(option('--tag'), 'jev-' + env.GITHUB_REPOSITORY_ID)
    events.push('deploy')
    cloud.version = {
      id: randomUUID(),
      annotations: { 'workers/tag': option('--tag'), 'workers/message': option('--message') },
      resources: { bindings: [{ name: 'DB', type: 'd1', id: cloud.db.uuid }] }
    }
    return 'Current Version ID: ' + (cloud.mismatch ? randomUUID() : cloud.version.id)
  }
  const probe = async url => {
    events.push('probe')
    assert.equal(url, origin)
    if (cloud.failProbe) throw Error('probe failed')
  }
  const execute = (mode = 'deploy') => publish({
    mode, env, api, run, probe, current: async () => cloud.head ?? env.GITHUB_SHA,
    log: line => logs.push(line)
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
