import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { EmailVerification } from '../../代码/接入示例/Node/Client.mjs'
import { fixture } from './support.mjs'
import { handle } from '../../代码/项目代码/后端/Worker/index.js'

const api = JSON.parse(readFileSync(new URL('../../代码/接口契约/openapi.json',import.meta.url)))
const schemas = api.components.schemas
const expected = ['requestId','purpose','method','expiresAt','status']

test('T05 v1 公开路径、鉴权、必填字段和状态不回退', () => {
  assert.equal(api.openapi,'3.1.0')
  assert.deepEqual(api.security,[{application:[],secret:[]}])
  for (const action of ['send','verify','status','consume','confirm']) {
    const verb = action === 'status' ? 'get':'post'
    const op = api.paths['/v1/email/'+action][verb]
    assert.equal(op.operationId,action)
    assert.deepEqual(op.security,action==='confirm'?[]:undefined)
    assert.ok(op.responses[action==='send'?202:200])
  }
  assert.deepEqual(schemas.Send.required,['email','purpose'])
  assert.deepEqual(schemas.Verify.required,['requestId','code'])
  assert.deepEqual(schemas.Consume.required,['requestId','email','purpose'])
  assert.deepEqual(schemas.Challenge.required.toSorted(),expected.toSorted())
  assert.deepEqual(schemas.Challenge.properties.status.enum,
    ['sending','pending','verified','consumed','expired','locked','superseded','failed'])
})

test('T06 下游示例在不同内部通道下保持同一调用及错误合同', async t=>{
  for(const primary of ['gmail','brevo','resend']) {
    const f=fixture(t)
    await f.login()
    const {auto,channels,revision}=await f.overview()
    await f.update({primary,auto,channels,revision})
    const client=new EmailVerification({
      origin:f.env.PUBLIC_ORIGIN,appId:'alpha',apiKey:JSON.parse(f.env.APP_KEYS).alpha,
      transport:(url,init)=>handle(new Request(url,init),f.env,{now:f.now,deliver:f.dispatch})
    })
    const action={email:'test+tag@example.org',purpose:'register'}
    const output = await client.send(action,crypto.randomUUID())
    assert.equal(output.status,'pending')
    assert.equal(f.calls[0].provider,primary)
    const id=output.requestId
    const verified=await client.verify(id,f.calls[0].code)
    const status=await client.status(id)
    const consumed=await client.consume(id,action)
    for (const response of [output,verified,status,consumed]) {
      assert.deepEqual(Object.keys(response).sort(),expected.toSorted())
      assert.match(response.requestId,new RegExp(schemas.Challenge.properties.requestId.pattern))
      assert.equal(response.method,'both')
      assert.ok(Number.isFinite(Date.parse(response.expiresAt)))
      assert.equal(response.purpose,action.purpose)
    }
    await assert.rejects(client.consume(id,action),{status:409,message:'not_consumable'})
  }
})
