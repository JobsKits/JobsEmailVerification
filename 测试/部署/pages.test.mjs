import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {buildSite} from '../../部署/Cloudflare/pages.mjs'

const sha='a'.repeat(40)
const env={GITHUB_SHA:sha,GITHUB_REPOSITORY:'JobsKits/JobsEmailVerification',GITHUB_RUN_ID:'4400',
  JEV_SANDBOX_ORIGIN:'https://jev-test.example.workers.dev',SANDBOX_RESULT:'success',APP_KEYS:'never-export-secret'}

test('R12 官网只导出公开资源，记录线上提交、构建来源及未配置的正式实例',async t=>{
  const base=mkdtempSync(join(tmpdir(),'jev-pages-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const out=join(base,'site')
  const example=async url=>Response.json(url.endsWith('/healthz')?
    {ok:true,service:'JobsEmailVerification',sandbox:true,realMail:false,deployment:sha}:
    {ok:true,database:'ready',delivery:'simulated'})
  const data=await buildSite(out,env,example)
  assert.equal(data.sandbox.current,true)
  assert.equal(data.sandbox.healthy,true)
  assert.equal(data.production.origin,null)
  assert.equal(data.production.healthy,null)
  assert.equal(data.runUrl,'https://github.com/JobsKits/JobsEmailVerification/actions/runs/4400')
  assert.deepEqual(readdirSync(out).sort(),['deployment.json','index.html','locale.js','main.js','mark.svg','openapi.json','production.svg','sandbox.svg','style.css'])
  for(const file of readdirSync(out)) assert.ok(!readFileSync(join(out,file),'utf8').includes(env.APP_KEYS))
  await assert.rejects(buildSite(out,env,example))
})

test('R12 拒绝错误域名、非独立沙箱与未绑定提交，断网保留未知状态',async t=>{
  const base=mkdtempSync(join(tmpdir(),'jev-no-network-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const out=join(base,'site')
  let calls=0
  const offline=async()=>{calls++;throw Error('offline')}
  for (const change of [{JEV_SANDBOX_ORIGIN:'https://example.com'}, {JEV_SANDBOX_ORIGIN:'https://jev.example.workers.dev'}, {GITHUB_SHA:'bad'}]) {
    await assert.rejects(buildSite(out,{...env,...change},offline))
  }
  assert.equal(calls,0)
  const result=await buildSite(out,env,offline)
  assert.equal(result.sandbox.healthy,null)
  assert.equal(result.sandbox.current,false)
})
