import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.mjs'

function routePlan({revision,primary,auto,channels}) {
  return {revision,primary,auto,channels:channels.map(({id,enabled,limit})=>({id,enabled,limit}))}
}

test('T08 管理鉴权、防跨源、修订冲突、手动切换、退出和过期', async t => {
  const f = fixture(t)
  assert.equal((await f.call('/admin/api/overview')).status,401)
  assert.equal((await f.call('/admin/api/login',{username:'admin',password:'short'})).status,401)
  const result = await f.login()
  assert.equal(result.status,200)
  assert.match(result.headers.get('set-cookie'),/HttpOnly; Secure; Path=\/; SameSite=Strict/)
  const route = routePlan(await f.overview())
  assert.equal(route.primary,'gmail')
  route.primary='resend'
  assert.equal((await f.call('/admin/api/routing',route,null,{origin:'https://other.example'},'PUT')).status,403)
  assert.equal((await f.update(route)).data.revision,2)
  route.channels[0].limit = 8
  assert.equal((await f.update(route)).status,409)
  assert.equal((await f.overview()).channels[0].limit,100)
  await f.send()
  assert.equal(f.calls[0].provider,'resend')
  const summary = await f.overview()
  assert.equal(summary.primary,'resend')
  assert.equal(summary.apps[0].requests,1)
  for (const value of [f.env.ADMIN_PASSWORD, f.env.BREVO_API_KEY, f.env.GAS_URL, f.calls[0].to, f.calls[0].link]) {
    assert.ok(!JSON.stringify(summary).includes(value))
  }
  assert.equal((await f.call('/admin/api/logout',{},null)).status,200)
  assert.equal((await f.call('/admin/api/overview')).status,401)
  await f.login()
  f.now += 3601
  assert.equal((await f.call('/admin/api/overview')).status,401)
})

test('T08 同一策略并发竞争最后一个名额，仅一个走首选，次日自动恢复', async t => {
  const f=fixture(t)
  await f.login()
  const plan=routePlan(await f.overview())
  plan.channels[0].limit=1
  assert.equal((await f.update(plan)).status,200)
  const results = await Promise.all(['one','two'].map(name => f.send({email:name+'@example.com'})))
  assert.ok(results.every(x=>x.status===202))
  assert.deepEqual(f.calls.map(c=>c.provider).sort(),['brevo','gmail'])
  assert.equal((await f.overview()).channels[0].used,1)
  assert.ok((await f.overview()).events.some(e=>e.type==='switch' && e.channel==='brevo'))
  f.now+=86400
  assert.equal((await f.send()).status,202)
  assert.equal(f.calls.at(-1).provider,'gmail')
})

test('T08 明确超限按冷却自动切换，停用自动模式后不再走备用', async t => {
  const f=fixture(t)
  await f.login()
  const providers = []
  f.dispatch = async (_, channel) => {
    providers.push(channel)
    return providers.length===1 ? {status:'quota',retryAfter:90} : {status:'sent'}
  }
  const first=await f.send()
  assert.equal(first.status,202)
  assert.deepEqual(providers,['gmail','brevo'])
  const plan=routePlan(await f.overview())
  plan.auto=false
  await f.update(plan)
  assert.equal((await f.send({email:'two@example.com'})).status,503)
  assert.equal((await f.call('/readyz')).status,503)
  f.now+=91
  assert.equal((await f.call('/readyz')).status,200)
  assert.equal((await f.send({email:'some@example.com'})).status,202)
  assert.deepEqual(providers,['gmail','brevo','gmail'])
})

test('T08 结果未知和收件拒绝不重复投递，明确失败不废止旧码', async t => {
  const f=fixture(t)
  let calls=0
  let mail
  f.dispatch = async (_,channel,data) => {
    calls++
    if (!mail) mail=data
    return {status:calls===1?'unknown':'rejected'}
  }
  const first = await f.send({},'first-idempotency')
  assert.equal(first.data.status,'pending')
  await f.send({},'first-idempotency')
  assert.equal(calls,1)
  f.now+=61
  assert.equal((await f.send()).status,503)
  assert.equal(calls,2)
  assert.equal((await f.verify(first.data.requestId,mail.code)).status,200)
})

test('T04 凭据缺失、端点配置、禁用和暴力登录限制',async t=>{
  const f=fixture(t)
  assert.equal((await f.call('/healthz')).status,200)
  delete f.env.BREVO_API_KEY
  delete f.env.RESEND_FROM
  await f.login()
  const plan=routePlan(await f.overview())
  plan.primary='brevo'
  assert.equal((await f.update(plan)).status,422)
  plan.primary='gmail'
  plan.channels[0].enabled=false
  assert.equal((await f.update(plan)).status,422)
  for (let i=0;i<8;i++) await f.call('/admin/api/login',{},null)
  assert.equal((await f.login()).status,429)
  delete f.env.GAS_SECRET
  assert.equal((await f.call('/readyz')).status,503)
  assert.equal((await f.send()).status,503)
  assert.equal(f.calls.length,0)
})

test('P02 投递日志写入中断时，已受理凭证仍可核验，拒投有稳定的失败状态',async t=>{
  const f=fixture(t)
  const warning=t.mock.method(console,'warn',()=>{})
  f.env.DB.prepare(`CREATE TRIGGER outage BEFORE INSERT ON events
    BEGIN SELECT RAISE(ABORT, 'test outage'); END`).run()
  const sent=await f.send({},'repeat-success')
  assert.equal(sent.data.status,'pending')
  assert.equal((await f.send({},'repeat-success')).data.requestId,sent.data.requestId)
  assert.equal(f.calls.length,1)
  assert.equal((await f.confirm(f.calls[0].link)).status,200)
  assert.equal((await f.consume(sent.data.requestId)).status,200)
  f.dispatch=async()=>({status:'rejected'})
  const failure=()=>f.send({email:'second@example.com'},'repeat-failure')
  assert.equal((await failure()).data.error.code,'delivery_failed')
  assert.equal((await failure()).data.error.code,'delivery_failed')
  assert.ok(warning.mock.callCount()>=4)
  f.env.DB.prepare('DROP TRIGGER outage').run()
})
