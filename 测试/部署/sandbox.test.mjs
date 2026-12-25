import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { openStore } from '../../代码/项目代码/后端/Server/store.mjs'
import worker from '../../部署/Cloudflare/sandbox.mjs'
import { health } from '../../部署/Cloudflare/actions.mjs'

const app = 'JobsEmailVerificationTest'
const site = 'https://sample-owner.github.io'
const api = '/v1/email/'
const token = () => randomBytes(32).toString('hex')

function setup(t) {
  const key = token()
  const env = {
    PUBLIC_ORIGIN:'https://sample-test.demo.workers.dev',
    JEV_COMMIT:randomBytes(20).toString('hex'), JEV_SITE_ORIGIN:site,
    APP_KEYS:JSON.stringify({[app]:key}), SIGNING_KEY:token(), ADMIN_PASSWORD:token(),
    DB:openStore(), ASSETS:{fetch:async()=>new Response('verify')}
  }
  t.after(()=>env.DB.close())
  const fetch = (url,options) => worker.fetch(new Request(url,options),env)
  const call = async (path, status, body, extras = {}) => {
    const headers = {
      'X-App-Id':app, Authorization:'Bearer '+key, 'Content-Type':'application/json',
      'Idempotency-Key':randomUUID(), ...extras
    }
    const response = await fetch(env.PUBLIC_ORIGIN+path,{
      method:body?'POST':'GET',headers,body:body && JSON.stringify(body)
    })
    assert.equal(response.status,status,path)
    assert.equal(response.headers.get('x-jev-sandbox'),'no-mail')
    assert.equal(response.headers.get('cache-control'),'no-store')
    return response
  }
  return {env,call,fetch}
}

test('独立沙箱跑通数字码及链接，包含错误鉴权、幂等、互斥和重复领取的 19 次请求', async t => {
  const {call,env} = setup(t)
  t.mock.method(globalThis, 'fetch', async()=>{ throw Error('outbound blocked') })
  for (const path of ['/healthz','/readyz']) {
    const result = await (await call(path,200)).json()
    assert.equal(result.realMail,false)
    assert.equal(result.delivery,'simulated')
    assert.equal(result.deployment,env.JEV_COMMIT)
  }
  await call(api+'status?requestId='+randomUUID(),401,undefined,{Authorization:'Bearer '+token()})
  for (const method of ['code','link']) {
    const data = {email:method+'@example.com',purpose:'register'}
    const input = {...data,method:'both'}
    const headers = {'Idempotency-Key':randomUUID()}
    const first = await call(api+'send',202,input,headers)
    const code = first.headers.get('x-jev-sandbox-code')
    const link = first.headers.get('x-jev-sandbox-link')
    const {requestId} = await first.json()
    assert.match(code,/^\d{6}$/)
    assert.ok(link.startsWith(env.PUBLIC_ORIGIN+'/verify#token='+requestId+'.'))
    const replay = await call(api+'send',202,input,headers)
    assert.equal((await replay.json()).requestId,requestId)
    assert.ok(!replay.headers.has('x-jev-sandbox-code') && !replay.headers.has('x-jev-sandbox-link'))
    const query = api+'status?requestId='+requestId
    assert.equal((await (await call(query,200)).json()).status,'pending')
    const verify = status => call(api+'verify',status,{requestId,code})
    const confirm = status => call(api+'confirm',status,{token:link.split('#token=')[1]},{Authorization:''})
    await (method==='code'?verify(200):confirm(200))
    assert.equal((await (await call(query,200)).json()).status,'verified')
    await (method==='code'?confirm(410):verify(409))
    const content = {...data,requestId}
    assert.equal((await (await call(api+'consume',200,content)).json()).status,'consumed')
    await call(api+'consume',409,content)
  }
  assert.equal(globalThis.fetch.mock.callCount(),0)
})

test('沙箱拒绝管理员入口、非保留地址、其他实例与遗留发件绑定', async t => {
  const {call,env,fetch} = setup(t)
  for (const path of ['/','/admin','/admin.js','/admin/api/login','/admin/api/recovery-hint']) await call(path,404)
  for (const path of ['/admin/api/forgot','/admin/api/reset-password']) await call(path,404,{email:'owner@example.com'})
  const data = {email:'user@other.invalid',purpose:'register'}
  const blocked = await call(api+'send',422,data)
  assert.equal((await blocked.json()).error.code,'sandbox_example_com_only')
  assert.ok(!blocked.headers.has('x-jev-sandbox-code') && !blocked.headers.has('x-jev-sandbox-link'))
  assert.equal((await fetch('https://another-test.demo.workers.dev/healthz')).status,503)
  for (const change of [
    {APP_KEYS:'bad-json'}, {APP_KEYS:JSON.stringify({[app]:token(),other:token()})},
    {PUBLIC_ORIGIN:'https://production.demo.workers.dev'},
    {ADMIN_RECOVERY_EMAIL:'owner@example.com'}, {ADMIN_RECOVERY_EMAIL:''},
    {GAS_URL:'https://script.google.com/macros/s/invalid/exec'}, {GAS_SECRET:token()},
    {BREVO_API_KEY:token()}, {RESEND_API_KEY:token()}
  ]) {
    const url = (change.PUBLIC_ORIGIN || env.PUBLIC_ORIGIN)+'/healthz'
    const result = await worker.fetch(new Request(url),{...env,...change})
    assert.equal(result.status,503)
  }
})

test('仅官网 GET 健康与就绪可跨域，其他来源和业务路由不开放 CORS', async t => {
  const {call,env} = setup(t)
  for (const endpoint of ['/healthz','/readyz']) {
    for (const origin of [site,'https://jobskits.github.io','https://other.github.io','https://jobskits.github.io.invalid']) {
      const response = await call(endpoint,200,undefined,{Origin:origin})
      const allowed = origin===site || origin==='https://jobskits.github.io'
      assert.equal(response.headers.get('access-control-allow-origin'),allowed ? origin : null)
      assert.ok(!response.headers.has('access-control-allow-credentials'))
    }
  }
  const post = await call('/healthz',404,{}, {Origin:site})
  assert.ok(!post.headers.has('access-control-allow-origin'))
  const business = await call(api+'send',403,{email:'test@example.com',purpose:'register'},{Origin:site})
  assert.ok(!business.headers.has('access-control-allow-origin'))
  env.JEV_SITE_ORIGIN = 'https://other.invalid'
  const unknown = await call('/healthz',200,undefined,{Origin:env.JEV_SITE_ORIGIN})
  assert.ok(!unknown.headers.has('access-control-allow-origin'))
})

test('公网探针核实实际沙箱响应，版本不符、允许匿名、真实发信或开放管理端均失败', async t => {
  const {fetch,env} = setup(t)
  const probe = request => health(env.PUBLIC_ORIGIN,{sandbox:true,site,commit:env.JEV_COMMIT},request,async()=>{})
  await probe(fetch)
  for (const [path,change] of [
    ['/healthz',{deployment:token()}], ['/readyz',{realMail:true}], ['/healthz',{delivery:'configured'}],
    ['/admin',null], ['/v1/email/status',null]
  ]) {
    const altered = async (url,options) => {
      const response = await fetch(url,options)
      if (new URL(url).pathname !== path) return response
      if (!change) return Response.json({ok:true})
      return Response.json({...await response.json(), ...change},{headers:response.headers})
    }
    await assert.rejects(probe(altered),/探测/)
  }
})
