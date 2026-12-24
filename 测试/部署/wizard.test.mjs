// 真实提示和终端输出另在 PTY 验收。这里只注入输入、体检和云端读取，不发邮件、不写线上。
import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { configure, repeat } from '../../部署/配置/wizard.mjs'
import { validate } from '../../代码/项目代码/后端/Worker/index.js'

const secret = () => randomBytes(32).toString('hex')
const gas='https://script.google.com/macros/s/fixture/exec'
const read=file=>JSON.parse(readFileSync(file,'utf8'))

function fixture(t, inputs) {
  const state=mkdtempSync(join(tmpdir(),'JEV Wizard 隔离-'))
  t.after(()=>rmSync(state,{recursive:true,force:true}))
  const logs=[]
  const opts={
    state,target:'server',env:{JEV_OPENSSL:process.env.JEV_TEST_OPENSSL||'openssl'},
    ask:async(label,masked=false)=>{
      const value=inputs.shift()
      if (value===undefined) throw Object.assign(Error('unexpected prompt '+label),{code:'ECANCELED'})
      if (value instanceof Error) throw value
      if (typeof value==='object') {
        assert.equal(masked,true)
        return value.hidden
      }
      return value
    },
    info:line=>logs.push(line),
    available:async()=>{},
    save:(file,data)=>writeFileSync(file,JSON.stringify(data),{mode:0o600}),
    inspect:async file=>{
      const cfg=read(file)
      validate(cfg)
      return cfg
    },
    mail:async cfg=>assert.equal(cfg.GAS_URL,gas)
  }
  return {opts,inputs,logs,location:join(state,'instance.json')}
}

test('首次引导定点重试错误输入和邮件体检，密钥不进入日志，再启动复用同一实例',async t=>{
  const tool=spawnSync(process.env.JEV_TEST_OPENSSL||'openssl',['version'])
  if(tool.status!==0) return t.skip('本机缺少 OpenSSL')
  const key=secret()
  const f=fixture(t,['bad!','one one','one two','http://bad','', '0','9443',
    {hidden:'bad-url'},{hidden:gas},{hidden:'short'},{hidden:key},{hidden:''},{hidden:''}])
  let checked=0, ports=0
  f.opts.available=async()=>{if (!ports++) throw Error('busy')}
  f.opts.mail=async cfg=>{
    assert.equal(cfg.GAS_SECRET,key)
    assert.equal(cfg.GAS_URL,gas)
    if (!checked++) throw Error('网络临时不可达')
  }
  assert.equal(await configure(f.opts),f.location)
  const config=read(f.location)
  assert.equal(config.PUBLIC_ORIGIN,'https://127.0.0.1:9443')
  assert.equal(config.TLS_CERT,f.opts.env.JEV_CA)
  assert.deepEqual(Object.keys(JSON.parse(config.APP_KEYS)),['one','two'])
  assert.equal(checked,2)
  assert.equal(f.inputs.length,0)
  const again={...f.opts,env:{}}
  await configure(again)
  assert.deepEqual(read(f.location),config)
  assert.equal(again.env.JEV_CA,config.TLS_CERT)
  for (const item of [key,gas,config.SIGNING_KEY,config.ADMIN_PASSWORD,...Object.values(JSON.parse(config.APP_KEYS))]) {
    assert.ok(!f.logs.join('\n').includes(item))
  }
})

test('云端体检凭据错误时重复询问，账户 Token 不落入服务配置',async t=>{
  const token=secret(),id='1'.repeat(32)
  const f=fixture(t,['bad',id,{hidden:'bad'},'',{hidden:token},'',{hidden:gas},{hidden:''}])
  f.opts.target='cloud'
  let checked=0
  f.opts.cloudOrigin=async account=>{
    assert.equal(account,id)
    if (++checked===1) throw Error('unauthorized')
    return 'https://mail.verify.workers.dev'
  }
  await configure(f.opts)
  assert.equal(checked,2)
  assert.equal(f.opts.env.CLOUDFLARE_API_TOKEN,token)
  assert.equal(f.inputs.length,0)
  assert.ok(!readFileSync(f.location,'utf8').includes(token))
  assert.ok(!f.logs.join('\n').includes(token))
  assert.deepEqual(Object.keys(JSON.parse(read(f.location).APP_KEYS)),['JobsEmailVerificationTest'])
})

test('取消输入和外部配置校验失败不可自动覆盖现有文件',async t=>{
  const cancelled=Object.assign(Error('cancel'),{code:'ECANCELED'})
  const f=fixture(t,[cancelled])
  await assert.rejects(configure(f.opts),{code:'ECANCELED'})
  assert.ok(!existsSync(f.location))
  const external=join(f.opts.state,'external.json')
  writeFileSync(external,'invalid',{mode:0o600})
  f.opts.env.JEV_CONFIG=external
  f.inputs.push(cancelled)
  await assert.rejects(configure(f.opts),{code:'ECANCELED'})
  assert.equal(readFileSync(external,'utf8'),'invalid')
  let attempts=0
  const result=await repeat(()=>{
    if(++attempts<4) throw Error('blocked')
    return 'ready'
  },async()=>'',()=>{})
  assert.equal(result,'ready')
  assert.equal(attempts,4)
})
