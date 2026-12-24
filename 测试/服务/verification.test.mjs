import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './support.mjs'
import { purge } from '../../代码/项目代码/后端/Worker/common.js'

test('T01 业务、邮箱、用途与会话绑定，其他租户不能窥探或领取', async t => {
  const f = fixture(t)
  const first = await f.send()
  assert.equal(first.status,202)
  const {requestId:id} = first.data
  assert.equal((await f.send({}, 'other-tenant', 'beta')).status,202)
  assert.equal((await f.status(id,'beta')).status,404)
  assert.equal((await f.verify(id,f.calls[0].code,'beta')).status,404)
  assert.equal((await f.consume(id)).status,409)
  assert.equal((await f.verify(id,f.calls[0].code)).data.status,'verified')
  assert.equal((await f.consume(id,{},'beta')).status,409)
  assert.equal((await f.consume(id,{purpose:'reset'})).status,409)
  assert.equal((await f.consume(id,{email:'other@example.com'})).status,409)
  assert.equal((await f.consume(id,{email:'User@example.com'})).status,409)
  assert.equal((await f.send({email:'User@EXAMPLE.com'})).status,429)
  assert.equal((await f.consume(id)).data.status,'consumed')
  assert.equal((await f.consume(id)).status,409)
})

test('T02 同封双通道，浏览器预取无副作用，任一方式成功即失效', async t => {
  const f = fixture(t)
  const {requestId:id} = (await f.send()).data
  const {link,code} = f.calls[0]
  assert.match(code,/^\d{6}$/)
  assert.ok(link.startsWith(f.env.PUBLIC_ORIGIN + '/verify#token=' + id + '.'))
  assert.equal((await f.call('/verify',null,null)).status,200)
  assert.equal((await f.status(id)).data.status,'pending')
  assert.equal((await f.confirm(link)).data.status,'verified')
  assert.equal((await f.confirm(link)).status,410)
  assert.equal((await f.verify(id,code)).status,409)
  assert.equal((await f.consume(id)).status,200)
  const next = (await f.send({email:'second@example.com'})).data
  assert.equal((await f.verify(next.requestId,f.calls[1].code)).status,200)
  assert.equal((await f.confirm(f.calls[1].link)).status,410)
})

test('T02 单通道、错误码锁定、五分钟过期与重发废止', async t => {
  const f = fixture(t)
  const a = (await f.send({method:'code'})).data
  assert.equal(f.calls[0].link,null)
  const wrong = f.calls[0].code === '123456' ? '111111':'123456'
  for (let i=0;i<5;i++) assert.equal((await f.verify(a.requestId,wrong)).status, i===4 ? 423:422)
  assert.equal((await f.status(a.requestId)).data.status,'locked')
  f.now+=60
  const b = (await f.send({method:'link'})).data
  assert.equal(f.calls[1].code,null)
  assert.equal((await f.verify(b.requestId,'123456')).status,409)
  f.now+=60
  const c = (await f.send()).data
  assert.equal((await f.status(b.requestId)).data.status,'superseded')
  assert.equal((await f.confirm(f.calls[1].link)).status,410)
  f.now+=300
  assert.equal((await f.status(c.requestId)).data.status,'expired')
  assert.equal((await f.confirm(f.calls[2].link)).status,410)
  assert.equal((await f.verify(c.requestId,f.calls[2].code)).status,410)
  assert.equal((await f.consume(c.requestId)).status,409)
})

test('T03 并发幂等、冲突、限流、竞争校验与领取仅一次', async t => {
  const f = fixture(t)
  const key = crypto.randomUUID()
  const calls = await Promise.all(Array.from({length:8},() => f.send({},key)))
  const id = calls[0].data.requestId
  assert.ok(id && calls.every(x=>x.status===202 && x.data.requestId===id))
  assert.equal(f.calls.length,1)
  assert.equal((await f.send({method:'link'},key)).status,409)
  const busy = await f.send()
  assert.equal(busy.status,429)
  assert.equal(busy.headers.get('retry-after'),'60')
  const checks = await Promise.all([f.verify(id,f.calls[0].code),f.confirm(f.calls[0].link)])
  assert.equal(checks.filter(x=>x.status===200).length,1)
  const consumes = await Promise.all([f.consume(id),f.consume(id)])
  assert.equal(consumes.filter(x=>x.status===200).length,1)
  for(let i=0;i<4;i++) { f.now+=60; assert.equal((await f.send()).status,202) }
  assert.equal((await f.send()).headers.get('retry-after'),String(86400 - f.now%86400))
  f.now+=60
  assert.equal((await f.send()).status,429)
})

test('T03 限定输入、请求大小、认证和过期清理，原始秘密不落库', async t => {
  const f = fixture(t)
  assert.equal((await f.call('/v1/email/send',{},null)).status,401)
  assert.equal((await f.call('/v1/email/send',{},'alpha',{authorization:'Bearer wrong'})).status,401)
  assert.equal((await f.call('/v1/email/send',{},'alpha',{'content-type':'text/html'})).status,415)
  assert.equal((await f.call('/v1/email/send',{a:'a'.repeat(8200)})).status,413)
  for(const email of ['bad','a@example.com, b@example.org','a@example.com\r\nBcc:xxx@example.com','@','a@b']) {
    assert.equal((await f.send({email})).status,400)
  }
  assert.equal((await f.send({purpose:'a/b'})).status,400)
  assert.equal((await f.send({method:'sms'})).status,400)
  assert.equal((await f.send({},'short')).status,400)
  const id = (await f.send()).data.requestId
  const db = f.env.DB
  const row = db.prepare('SELECT * FROM challenges').first()
  assert.notEqual(row.code_tag,f.calls[0].code)
  assert.equal(row.code_tag.length,64)
  for (const raw of [f.calls[0].to,f.calls[0].link.split('.')[0] + '.example/verify',f.env.SIGNING_KEY]) {
    assert.ok(!JSON.stringify(row).includes(raw))
  }
  await purge(db,f.now+86401)
  assert.equal((await f.status(id)).status,404)
  assert.ok(db.prepare('SELECT * FROM events').first())
  await purge(db,f.now+8*86400)
  assert.equal(db.prepare('SELECT * FROM events').first(),null)
})
