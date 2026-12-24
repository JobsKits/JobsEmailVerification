import test from 'node:test'
import assert from 'node:assert/strict'
import { publish } from '../../部署/GoogleAppsScript/publish.mjs'

test('T04 Google 脚本发布前核对源码和版本，取消或不一致均停止，不向已有项目写源码',async()=>{
  const project='new_script_id'
  const token=crypto.randomUUID()
  const trace=[]
  let content
  const mock=async(url,init)=>{
    assert.equal(init.redirect,'error')
    assert.equal(init.headers.Authorization,'Bearer '+token)
    const suffix=url.split('https://script.googleapis.com/v1/projects')[1]
    assert.notEqual(suffix,undefined)
    trace.push([init.method,suffix])
    if(suffix==='') return Response.json({scriptId:project})
    if(init.method==='PUT') content=JSON.parse(init.body)
    if(suffix.endsWith('/versions')) return Response.json({versionNumber:2})
    if(suffix.endsWith('/deployments')) return Response.json({
      deploymentConfig:{versionNumber:2},
      entryPoints:[{webApp:{url:'https://script.google.com/macros/s/fixture/exec',
        entryPointConfig:{access:'ANYONE_ANONYMOUS',executeAs:'USER_DEPLOYING'}}}]
    })
    return Response.json(content)
  }
  const settings={token,transport:mock,log:msg=>assert.ok(!msg.includes(token)),confirm:async()=>true}
  await publish({...settings,mode:'--check'})
  await assert.rejects(publish({...settings,mode:'--create',project}))
  await assert.rejects(publish({...settings,mode:'--create',confirm:async()=>false}))
  assert.equal(trace.length,0)
  await publish({...settings,mode:'--create'})
  await publish({...settings,mode:'--publish',project})
  assert.deepEqual(trace.map(x=>x[0]),['POST','PUT','GET','GET','POST','GET','POST'])
  assert.equal(trace.at(-2)[1],'/'+project+'/content?versionNumber=2')
  content.files[0].source+='malformed'
  await assert.rejects(publish({...settings,mode:'--publish',project}),/不一致/)
  assert.equal(trace.length,8)
})
