// Exercise the compiled Worker in workerd. No request can escape the test transport.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { credentials } from '../服务/support.mjs'
const { Miniflare, Response, convertV4MiniflareOptions } = createRequire(import.meta.url)('miniflare')
const cfg = new URL('../../部署/Cloudflare/', import.meta.url)
const env = {...credentials(), ADMIN_RECOVERY_EMAIL:'owner@example.com'}
const outbox = []
const mf = new Miniflare(convertV4MiniflareOptions({
  modules:true, scriptPath:fileURLToPath(new URL('.build/index.js', cfg)),
  compatibilityDate: JSON.parse(readFileSync(new URL('wrangler.jsonc',cfg),'utf8')).compatibility_date,
  bindings:env, d1Databases:['DB'],
  serviceBindings:{ASSETS: async request => {
    const path = new URL(request.url).pathname
    return new Response(readFileSync(new URL('../../代码/项目代码/前端/Web'+path,import.meta.url)))
  }},
  outboundService: async request => {
    if (request.url === env.GAS_URL) {
      const payload = JSON.parse((await request.json()).payload)
      outbox.push({channel:'gmail',text:payload.text})
      return Response.json({id:payload.id,status:outbox.length===2?'quota':'sent'})
    }
    if (request.url === 'https://api.brevo.com/v3/smtp/email') {
      outbox.push({channel:'brevo',text:(await request.json()).textContent})
      return Response.json({messageId:'accepted'})
    }
    throw Error('Unexpected external destination')
  }
}))

async function call(path,body,status=200,method=body?'POST':'GET',extra={}) {
  const resp = await mf.dispatchFetch(env.PUBLIC_ORIGIN+path,{
    method, body:body ? JSON.stringify(body) : undefined,
    headers:{'content-type':'application/json','x-app-id':'alpha',
      authorization:'Bearer '+JSON.parse(env.APP_KEYS).alpha,...extra}
  })
  const data=await resp.json()
  assert.equal(resp.status,status,path+' '+JSON.stringify(data))
  return {data,headers:resp.headers}
}

try {
  const db = await mf.getD1Database('DB')
  const folder = new URL('Migrations/',cfg)
  for (const file of readdirSync(folder).filter(name=>/^\d+_.*\.sql$/.test(name)).sort()) {
    const migration = readFileSync(new URL(file,folder),'utf8')
    const queries = migration.replace(/^--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean)
    await db.batch(queries.map(q=>db.prepare(q)))
  }
  await call('/readyz')
  const page=await mf.dispatchFetch(env.PUBLIC_ORIGIN+'/admin')
  assert.match(await page.text(),/JobsEmailVerification/)
  const hint=await call('/admin/api/recovery-hint')
  assert.deepEqual(hint.data,{hint:'own**@example.com'})
  assert.equal(outbox.length,0)
  const login=await call('/admin/api/login',{username:'admin',password:env.ADMIN_PASSWORD})
  const session={cookie:login.headers.get('set-cookie').split(';')[0]}
  const initial=(await call('/admin/api/overview',null,200,'GET',session)).data
  const {primary,auto,channels,revision}=initial
  await call('/admin/api/routing',{primary,auto,channels,revision},200,'PUT',session)
  for(const method of ['code','link']) {
    const input={email:method+'@example.com',purpose:'register'}
    const sent=await call('/v1/email/send',{...input,method},202,'POST',{'idempotency-key':crypto.randomUUID()})
    const {requestId}=sent.data
    const {text}=outbox.at(-1)
    if(method==='code') {
      const code=text.match(/验证码 (\d{6})/)[1]
      await call('/v1/email/verify',{requestId,code})
    } else {
      const token=text.match(/#token=([A-Za-z0-9._-]+)/)[1]
      await call('/v1/email/confirm',{token})
    }
    assert.equal((await call('/v1/email/status?requestId='+requestId)).data.status,'verified')
    await call('/v1/email/consume',{requestId,...input})
    await call('/v1/email/consume',{requestId,...input},409)
  }
  assert.deepEqual(outbox.map(m=>m.channel),['gmail','gmail','brevo'])
  const summary=await call('/admin/api/overview',null,200,'GET',session)
  assert.equal(summary.data.apps[0].verified,2)
  assert.ok(summary.data.events.some(e=>e.type==='switch'))
  const {requestId} = (await call('/admin/api/forgot',{email:env.ADMIN_RECOVERY_EMAIL},202)).data
  for (let i=0; i<80 && outbox.length<4; i++) await new Promise(resolve=>setTimeout(resolve,25))
  const code = outbox.at(-1).text.match(/总控找回验证码 (\d{6})/)[1]
  const password = crypto.randomUUID()
  await call('/admin/api/reset-password',{requestId,code,password})
  await call('/admin/api/reset-password',{requestId,code,password},401)
  await call('/admin/api/overview',null,401,'GET',session)
  await call('/admin/api/login',{username:'admin',password:env.ADMIN_PASSWORD},401)
  await call('/admin/api/login',{username:'admin',password})
  console.log('PASS workerd + local D1 + admin recovery + OTP + link + fallback + single-use')
} finally {
  await mf.dispose()
}
