import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fixture } from './support.mjs'
import { handle, validate } from '../../代码/项目代码/后端/Worker/index.js'
import { purge, randomToken } from '../../代码/项目代码/后端/Worker/common.js'
import { openStore } from '../../代码/项目代码/后端/Server/store.mjs'
import { message } from '../../代码/项目代码/后端/Mail/Message.js'

const address = 'owner@example.com'
const path = '/admin/api/'
const api = (f, action, body, headers) => f.call(path + action, body, null, headers)
const forgot = (f, email = address, headers) => api(f, 'forgot', {email}, headers)
const reset = (f, token, password = randomToken()) => api(f, 'reset-password', {...token, password})
const login = (f, password) => api(f, 'login', {username:'admin', password})
const count = (f, table) => f.env.DB.prepare('SELECT COUNT(*) AS n FROM ' + table).first().n
function setup(t) {
  const f = fixture(t)
  f.env.ADMIN_RECOVERY_EMAIL = address
  return f
}
async function issue(f) {
  const result = await forgot(f)
  assert.equal(result.status, 202)
  const {requestId} = result.data
  const sent = f.calls.find(mail => mail.id === requestId)
  assert.equal(sent.to, address)
  assert.equal(sent.link, null)
  assert.match(sent.code, /^\d{6}$/)
  return {requestId,code:sent.code}
}

test('T15 未登录只返回等长掩码，短地址也隐藏，不发信也不接受候选邮箱',async t=>{
  const f = fixture(t)
  const read = () => api(f,'recovery-hint')
  for (const [name, masked] of [
    ['a','*'], ['ab','a*'], ['abc','ab*'], ['abcd','abc*'],
    ['owner','own**'], ['kit12345678','kit********'], ['n'.repeat(64),'nnn'+'*'.repeat(61)]
  ]) {
    f.env.ADMIN_RECOVERY_EMAIL = name+'@example.com'
    const result = await read()
    assert.equal(result.status,200)
    assert.deepEqual(result.data,{hint:masked+'@example.com'})
    assert.equal(result.data.hint.length,f.env.ADMIN_RECOVERY_EMAIL.length)
    assert.equal(result.headers.get('cache-control'),'no-store')
    assert.equal(result.headers.has('access-control-allow-origin'),false)
    assert.equal(result.headers.has('set-cookie'),false)
  }
  f.env.ADMIN_RECOVERY_EMAIL = address
  assert.equal((await api(f,'recovery-hint?email=other@example.com')).data.hint,'own**@example.com')
  assert.equal((await api(f,'recovery-hint',null,{origin:'https://untrusted.example'})).status,403)
  assert.equal((await api(f,'recovery-hint',{email:address})).status,405)
  for (const value of [undefined,'','***@example.com']) {
    f.env.ADMIN_RECOVERY_EMAIL = value
    assert.deepEqual((await read()).data,{hint:null})
  }
  assert.equal(f.calls.length,0)
  for (const table of ['sessions','events','throttles','admin_recovery']) assert.equal(count(f,table),0)
})

test('T14 仅使用预绑定邮箱，未配置拒绝找回，跨源阻断，申请结果不披露匹配状态', async t => {
  const f = fixture(t)
  assert.equal((await forgot(f)).status,503)
  f.env.ADMIN_RECOVERY_EMAIL = ''
  assert.equal((await forgot(f)).status,503)
  for (const email of [null, ' ', 'a@b', address+',other@example.com', address+'\nCc:bad@example.com']) {
    assert.throws(() => validate({...f.env,ADMIN_RECOVERY_EMAIL:email}))
  }
  f.env.ADMIN_RECOVERY_EMAIL = address
  assert.equal((await forgot(f,address,{origin:'https://other.example'})).status,403)
  assert.equal((await api(f,'reset-password',{}, {origin:'https://other.example'})).status,403)
  const miss = await forgot(f,'other@example.com')
  assert.equal(miss.status,202)
  assert.equal(f.calls.length,0)
  const sent = await forgot(f,address.toUpperCase())
  assert.equal(sent.status,miss.status)
  for (const data of [miss.data,sent.data]) {
    assert.deepEqual(Object.keys(data),['requestId'])
    assert.match(data.requestId,/^[a-f0-9-]{36}$/)
  }
  assert.equal(f.calls.length,1)
  const mail = f.calls[0]
  assert.equal(mail.to,address)
  assert.match(message({...mail,expiresAt:new Date(Date.now()+60000).toISOString()}).text,/总控找回验证码/)
  const missing = {requestId:miss.data.requestId,code:mail.code}
  assert.equal((await reset(f,missing)).status,401)
  assert.equal((await reset(f,missing,f.env.ADMIN_PASSWORD)).status,401)
  assert.equal(count(f,'challenges'),0)
  assert.equal((await f.verify(mail.id,mail.code)).status,404)
  const sentBusiness = await f.send({email:address,purpose:'admin-password-reset'})
  assert.equal((await reset(f,{requestId:sentBusiness.data.requestId,code:f.calls.at(-1).code})).status,401)
})

test('T14 发送冷却、并发、过频与投递失败，不触发重复邮件', async t => {
  const f = setup(t)
  const requests = await Promise.all(Array.from({length:6}, () => forgot(f)))
  assert.ok(requests.every(r=>r.status===202))
  assert.equal(f.calls.length,1)
  assert.equal((await forgot(f)).status,429)
  f.now+=901
  f.dispatch = async () => ({status:'rejected'})
  assert.equal((await forgot(f)).status,202)
  await purge(f.env.DB,f.now)
  assert.equal(count(f,'admin_recovery'),0)
  assert.equal((await f.login()).status,200)
})

test('T14 找回码错误五次锁定、五分钟过期、改绑失效',async t=>{
  const f = setup(t)
  const code = await issue(f)
  for (let i=0; i<5; i++) {
    assert.equal((await reset(f,{...code,code:code.code==='000000'?'000001':'000000'})).status,401)
  }
  assert.equal((await reset(f,code)).status,401)
  f.now+=60
  const later = await issue(f)
  f.now+=300
  assert.equal((await reset(f,later)).status,401)
  const third = await issue(f)
  f.env.ADMIN_RECOVERY_EMAIL = 'other@example.com'
  assert.equal((await reset(f,third)).status,401)
  assert.equal((await f.login()).status,200)
})

test('T14 重置原子性、旧会话、重放、凭据持久化、业务隔离与数据归零',async t=>{
  const f = setup(t)
  const dir = mkdtempSync(join(tmpdir(),'jev-admin-'))
  const file = join(dir,'db.sqlite')
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  f.env.DB.close()
  const before = new DatabaseSync(file)
  before.exec(readFileSync(new URL('../../部署/Cloudflare/Migrations/0001_init.sql', import.meta.url), 'utf8'))
  before.exec(`CREATE TABLE jev_migrations (name TEXT PRIMARY KEY);
    INSERT INTO jev_migrations VALUES ('0001_init.sql');
    UPDATE routing SET revision=9`)
  before.close()
  f.env.DB = openStore(file)
  assert.equal(f.env.DB.prepare('SELECT revision FROM routing').first().revision,9)
  const bootstrap = f.env.ADMIN_PASSWORD
  const active = (await f.login()).headers.get('set-cookie').split(';')[0]
  f.cookie = ''
  await f.login()
  assert.equal(count(f,'sessions'),2)
  const first = await issue(f)
  f.now+=61
  const second = await issue(f)
  for (const bad of [bootstrap, 'short', ' '.repeat(16), 'x'.repeat(129)]) {
    assert.equal((await reset(f,second,bad)).status,400)
  }
  const password = randomToken()
  const results = await Promise.all([reset(f,second,password),reset(f,second,password)])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,401])
  assert.match(results.find(r=>r.status===200).headers.get('set-cookie'),/Max-Age=0/)
  assert.equal(count(f,'admin_recovery'),0)
  assert.equal(count(f,'sessions'),0)
  assert.equal((await reset(f,first)).status,401)
  assert.equal((await reset(f,second)).status,401)
  assert.equal((await api(f,'overview',null,{cookie:active})).status,401)
  assert.equal((await api(f,'overview')).status,401)
  assert.equal((await login(f,bootstrap)).status,401)
  assert.equal((await login(f,password)).status,200)
  const entries = f.env.DB.prepare('SELECT * FROM events').all().results
  assert.equal(entries.filter(e=>e.type==='password_reset').length,1)
  const stored = JSON.stringify([entries,f.env.DB.prepare('SELECT * FROM admin_credential').first()])
  for (const secret of [address,password,bootstrap]) assert.ok(!stored.includes(secret))
  f.env.DB.close()
  f.env.DB = openStore(file)
  f.env.ADMIN_PASSWORD = randomToken()
  assert.equal((await f.login()).status,401)
  assert.equal((await login(f,password)).status,200)
  f.now+=61
  const more = await issue(f)
  assert.equal((await reset(f,more,password)).status,400)
  f.env.DB.reset()
  assert.equal(count(f,'admin_recovery'),0)
  assert.equal((await f.login()).status,401)
  assert.equal((await login(f,password)).status,200)
})

test('T14 投递在请求之外完成，响应不等待邮件服务',async t=>{
  const f = setup(t)
  let done, task
  const delivery = new Promise(resolve=>{done=resolve})
  const request = new Request(f.env.PUBLIC_ORIGIN+path+'forgot',{
    method:'POST', headers:{'content-type':'application/json'},body:JSON.stringify({email:address})
  })
  const response = await handle(request,f.env,{waitUntil:p=>{task=p},deliver:()=>delivery})
  assert.equal(response.status,202)
  assert.ok(task)
  done({status:'sent'})
  await task
  assert.equal(count(f,'admin_recovery'),1)
})
