import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {buildSite} from '../../部署/Cloudflare/pages.mjs'

const sha='a'.repeat(40)
const env={GITHUB_SHA:sha,GITHUB_REPOSITORY:'JobsKits/JobsEmailVerification',GITHUB_RUN_ID:'4400',
  JEV_SANDBOX_ORIGIN:'https://jev-test.example.workers.dev',SANDBOX_RESULT:'success',APP_KEYS:'never-export-secret',
  ADMIN_RECOVERY_EMAIL:'never-publish-admin@example.com'}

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
  assert.deepEqual(readdirSync(out).sort(),[
    'deployment.json','envelope.js','examples.js','harmony.js','index.html','locale.js','main.js',
    'mark.svg','mobile.js','openapi.json','production.svg','sandbox.svg','style.css',
    'three.LICENSE.txt','three.core.min.js','three.module.min.js'
  ])
  for (const file of readdirSync(out)) {
    const contents=readFileSync(join(out,file),'utf8')
    for (const value of [env.APP_KEYS,env.ADMIN_RECOVERY_EMAIL]) assert.ok(!contents.includes(value))
  }
  await assert.rejects(buildSite(out,env,example))
})

test('R13 公开制品能独立加载 Three.js 模块并附上原始许可',async t=>{
  const base=mkdtempSync(join(tmpdir(),'jev-three-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const out=join(base,'site')
  await buildSite(out,{...env,JEV_SANDBOX_ORIGIN:''})
  const {REVISION,WebGLRenderer}=await import(pathToFileURL(join(out,'three.module.min.js')).href)
  const {devDependencies}=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url),'utf8'))
  assert.equal(REVISION,devDependencies.three.split('.')[1])
  assert.equal(typeof WebGLRenderer,'function')
  assert.deepEqual(readFileSync(join(out,'three.LICENSE.txt')),
    readFileSync(new URL('../../node_modules/three/LICENSE',import.meta.url)))
  const html=readFileSync(join(out,'index.html'),'utf8')
  for (const name of ['envelope.js','examples.js','mobile.js','harmony.js']) {
    assert.ok(html.includes('src="./'+name+'"'),name)
  }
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
