import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn, spawnSync} from 'node:child_process'
import {createServer} from 'node:net'
import {randomBytes} from 'node:crypto'
import {join, dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import fs from 'node:fs'

const base = join(import.meta.dirname, '../..')
const entries = {
  MacOS:'MacOS/【MacOS】部署.command/【MacOS】部署.command',
  Linux:'Linux/【Linux】部署.sh/【Linux】部署.sh',
  WindowsOS:'WindowsOS/Deploy.ps1/Deploy.ps1'
}
const platforms = process.platform === 'win32' ? ['WindowsOS'] : ['Linux',...(process.platform==='darwin'?['MacOS']:[])]
const powershell = process.platform === 'win32' ? 'powershell.exe':'pwsh'
if(process.platform !== 'win32' && spawnSync('which',[powershell]).status===0) platforms.push('WindowsOS')
const token = () => randomBytes(32).toString('hex')
const names = ['--check','--plan','--doctor','--prepare','--deploy','--status','--reset','--backup','--undeploy','--serve']
const version = JSON.parse(fs.readFileSync(join(base,'package.json'))).devDependencies
function fixture(t) {
  const folder = fs.mkdtempSync(join(tmpdir(),'JEV 隔离 安装-'))
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
  const root = join(folder,'产品 副本')
  for (const f of ['package.json','package-lock.json','部署','代码/项目代码']) fs.cpSync(join(base,f),join(root,f),{
    recursive:true,
    filter:file=>!/(^|[/\\])(?:\.[^/\\]*|node_modules|build|Pods|DerivedData)$|\.local\.jsonc$/.test(file)
  })
  const env = {
    PATH:process.env.PATH,HOME:folder,TMPDIR:folder,LOCALAPPDATA:join(folder,'User'),
    NO_COLOR:'1',JEV_CONFIG:join(folder,'secrets.json'),JEV_NODE:process.execPath,
    JEV_HOME:join(folder,'State'),JEV_TOOLS:join(folder,'Tools'),JEV_CA:join(folder,'cert.pem')
  }
  for(const k of ['SystemRoot','WINDIR','TEMP','TMP','USERPROFILE','PATHEXT','ComSpec','ProgramFiles']) if(process.env[k]) env[k]=process.env[k]
  const cmd=(os,args,shortcut=false)=>{
    const file=join(root,'部署',shortcut?(os==='MacOS'?'MacOS/【MacOS】部署（快捷入口）.command':'Linux/部署（快捷入口）.sh'):entries[os])
    const params=os==='WindowsOS'?[powershell,'-NoProfile','-File']:[os==='MacOS'?'/bin/zsh':'/bin/bash']
    return [params[0],[...params.slice(1),file,...args],{env,cwd:folder,encoding:'utf8',timeout:20000}]
  }
  const run=(os,args,shortcut)=>spawnSync(...cmd(os,args,shortcut))
  const config={APP_KEYS:JSON.stringify({client:token()}),ADMIN_PASSWORD:token(),SIGNING_KEY:token(),GAS_URL:'https://script.google.com/macros/s/fixture/exec',GAS_SECRET:token()}
  const setup = additions=>fs.writeFileSync(env.JEV_CONFIG,JSON.stringify({...config,...additions}),{mode:0o600})
  return {folder,root,env,run,cmd,config,setup}
}
function write(path,data){
  fs.mkdirSync(dirname(path),{recursive:true})
  fs.writeFileSync(path,data)
}
test('T04 · 三端内嵌部署协议逐字相同，快捷入口不会分叉',()=>{
  const modules=Object.values(entries).map(file=>{
    const source=fs.readFileSync(join(base,'部署',file),'utf8').replaceAll('\r\n','\n')
    const module=source.match(/(\/\/ JobsEmailVerification · 仅与本项目[\s\S]*?\n})\n(?:__JEV_MODULE__|'@)/)?.[1]
    assert.ok(module)
    for(const name of names) assert.ok(source.includes(name),name)
    return module
  })
  assert.equal(new Set(modules).size,1)
})
for(const os of platforms) test('T04 · '+os+' 工作树改名、非工程目录、缺配置和拒绝写入',t=>{
  const {run,env,root}=fixture(t)
  const result=run(os,['--check','--target','server'],os!=='WindowsOS')
  assert.equal(result.status,0,result.stderr+result.stdout)
  assert.ok(!fs.existsSync(env.JEV_HOME))
  assert.ok(!result.stdout.includes('\x1b'))
  assert.notEqual(run(os,['--doctor','--target','cloud']).status,0)
  assert.notEqual(run(os,['--reset','--yes','--target','server']).status,0)
  assert.notEqual(run(os,['--undeploy','--target','cloud']).status,0)
  assert.ok(!fs.existsSync(env.JEV_HOME))
  const migration=join(root,'部署/Cloudflare/Migrations/0002_admin_recovery.sql')
  fs.renameSync(migration,migration+'.off')
  assert.notEqual(run(os,['--check','--target','server']).status,0)
  assert.ok(!fs.existsSync(env.JEV_HOME))
  fs.renameSync(migration+'.off',migration)
  if(os!=='WindowsOS'){
    const file=join(root,'部署',entries[os])
    fs.renameSync(file,file+'.off')
    assert.notEqual(run(os,['--check'],true).status,0)
  }
})
// 完全隔离替身，不回退到真实网络、Wrangler 或现有用户配置。
function fakeTools({folder,env}) {
  for(const name of ['qrcode','wrangler']){
    const dir=join(env.JEV_TOOLS,'node_modules',name)
    write(join(dir,'package.json'),JSON.stringify({name,version:version[name]}))
    if(name==='qrcode') write(join(dir,'index.js'),'exports.toString=async()=>"<svg/>"')
    else write(join(dir,'bin/wrangler.js'),`
      const fs=require('node:fs'),args=process.argv.slice(2)
      const record=process.env.HOME+'/calls'
      if (args[0]==='--version') { console.log('${version.wrangler}');process.exit(0) }
      const cfg=JSON.parse(fs.readFileSync(args[args.indexOf('--config')+1]))
      if(args.includes('--dry-run')) fs.appendFileSync(record,'package\\n')
      else if(args.includes('apply') && args.includes('--remote') && cfg.d1_databases[0].database_id==='fixture') fs.appendFileSync(record,'migrate\\n')
      else if(args.includes('--secrets-file') && args.includes('--tag')){
        const data=JSON.parse(fs.readFileSync(args[args.indexOf('--secrets-file')+1]))
        const expected=JSON.parse(fs.readFileSync(process.env.JEV_CONFIG)).ADMIN_RECOVERY_EMAIL ?? ''
        if (data.ADMIN_RECOVERY_EMAIL!==expected) process.exit(4)
        if(data.APP_KEYS && data.GAS_SECRET) { fs.appendFileSync(record,'release\\n'); console.log('fixture-version') }
      } else process.exit(3)
    `)
  }
  const stub=join(folder,'mock.mjs')
  write(stub,`
    import {existsSync,readFileSync,appendFileSync} from 'node:fs';
    import https from 'node:https';
    import {Readable} from 'node:stream';
    const calls=process.env.HOME+'/calls';
    const released=()=>existsSync(calls)&&readFileSync(calls,'utf8').includes('release');
    globalThis.fetch=async(url,options={})=>{
      if(url.includes('nodejs.org')) return Response.json([{lts:'current',version:process.version}])
      if(url.includes('registry.npmjs.org')) return Response.json({version:'1.0.1'})
      if(!url.startsWith('https://api.cloudflare.com/')) throw Error('no network')
      function ok(result){return Response.json({success:true,result})}
      if(url.endsWith('/settings')) return released()?ok({}):Response.json({errors:[{code:10007}]},{status:404})
      if(url.endsWith('/deployments')) return ok({deployments:[{versions:[{version_id:'fixture-version',percentage:100}]}]})
      if(url.endsWith('/subdomain')) return ok({subdomain:'test'})
      if(url.includes('/d1/database?')) return ok([])
      if(url.endsWith('/d1/database') && options.method==='POST'){
        appendFileSync(calls,'create\\n')
        return ok({name:'jobs-email-verification',uuid:'fixture'})
      }
      throw Error('unsupported')
    }
    if(process.env.CLOUDFLARE_API_TOKEN) https.get=(url,_,fn)=>{
      const body=url.endsWith('/admin')?'<html>':JSON.stringify({ok:true,service:'JobsEmailVerification',database:'ready'})
      const input=Readable.from([body])
      input.statusCode=200
      fn(input)
      return input
    }
  `)
  env.NODE_OPTIONS='--import='+pathToFileURL(stub).href
}
for (const recovery of [undefined,'owner@example.com']) test('T04 · 模拟新 Worker 和专用 D1，先试打包、再迁移、最后一次发布密钥，'+(recovery?'绑定':'关闭')+'总控找回',t=>{
  const f=fixture(t)
  fakeTools(f)
  const {folder,env,setup,run,config}=f
  env.CLOUDFLARE_ACCOUNT_ID='a'.repeat(32)
  env.CLOUDFLARE_API_TOKEN=token()
  const origin='https://jobs-email-verification.test.workers.dev'
  if (recovery) {
    setup({PUBLIC_ORIGIN:origin,ADMIN_RECOVERY_EMAIL:'owner@example.com,other@example.com'})
    const rejected=run(platforms[0],['--target','cloud','--deploy','--yes'])
    assert.notEqual(rejected.status,0)
    assert.ok(!fs.existsSync(join(folder,'calls')))
    assert.ok(!(rejected.stdout+rejected.stderr).includes(recovery))
  }
  setup({PUBLIC_ORIGIN:origin,ADMIN_RECOVERY_EMAIL:recovery})
  if (recovery) {
    env.JEV_DB_NAME='jev-test'
    const blocked=run(platforms[0],['--target','cloud','--deploy','--yes'])
    assert.notEqual(blocked.status,0)
    assert.ok(!fs.existsSync(join(folder,'calls')))
    delete env.JEV_DB_NAME
  }
  const res=run(platforms[0],['--target','cloud','--deploy','--yes'])
  assert.equal(res.status,0,res.stdout+res.stderr)
  assert.equal(fs.readFileSync(join(folder,'calls'),'utf8'),'package\ncreate\nmigrate\nrelease\n')
  assert.ok(!res.stdout.includes(config.GAS_SECRET))
  if (recovery) assert.ok(!(res.stdout+res.stderr).includes(recovery))
  assert.ok(!res.stdout.includes(env.CLOUDFLARE_API_TOKEN))
  assert.ok(!fs.readdirSync(join(env.JEV_HOME,'cloud','default')).some(v=>v.startsWith('cloud-')))
  env.JEV_INSTANCE='another'
  assert.notEqual(run(platforms[0],['--target','cloud','--deploy','--yes']).status,0)
  assert.equal(fs.readFileSync(join(folder,'calls'),'utf8'),'package\ncreate\nmigrate\nrelease\n')
})
test('T04 · 自托管 HTTPS、SQLite 实例、前台进程退出和重复启动', {timeout:35000}, async t=>{
  const executable=process.env.JEV_TEST_OPENSSL||'openssl'
  const tool=spawnSync(executable,['version'],{encoding:'utf8'})
  if(!tool.stdout?.includes('OpenSSL')) { t.skip('需要支持 -addext 的 OpenSSL'); return }
  const f=fixture(t)
  fakeTools(f)
  const {folder,env,cmd,setup,run}=f
  const socket=createServer()
  await new Promise((resolve,reject)=>socket.once('error',reject).listen(0,'127.0.0.1',resolve))
  const port=socket.address().port
  await new Promise(resolve=>socket.close(resolve))
  const key=join(folder,'key.pem')
  const cert=spawnSync(executable,['req','-x509','-newkey','rsa:2048','-days','1','-nodes','-keyout',key,'-out',env.JEV_CA,'-subj','/CN=localhost','-addext','subjectAltName=DNS:verify.example.test'],{encoding:'utf8'})
  assert.equal(cert.status,0,cert.stderr)
  fs.chmodSync(key,0o600)
  setup({PUBLIC_ORIGIN:'https://verify.example.test',TLS_CERT:env.JEV_CA,TLS_KEY:key,DB_PATH:join(folder,'test.sqlite'),PORT:port,
    ADMIN_RECOVERY_EMAIL:'owner@example.com'})
  const os=platforms[0]
  const start=async()=>{
    const child=spawn(...cmd(os,['--deploy','--target','server','--yes']))
    let output=''
    child.stdout.on('data',s=>output+=s)
    child.stderr.on('data',s=>output+=s)
    const closed=new Promise(resolve=>child.once('exit',resolve))
    t.after(async()=>{ if(child.exitCode===null && !child.signalCode) child.kill();await closed })
    for(let n=0;n<100 && !output.includes('/readyz') && child.exitCode===null;n++) await wait(100)
    assert.ok(output.includes('/readyz'),output)
    assert.ok(output.includes('https://verify.example.test/admin'),output)
    assert.ok(!output.includes('https://127.0.0.1:'),output)
    assert.ok(!output.includes('owner@example.com'))
    return {child,closed,output}
  }
  const first=await start()
  assert.equal(run(os,['--status','--target','server']).status,0)
  const {DatabaseSync}=await import('node:sqlite')
  const db=new DatabaseSync(join(folder,'test.sqlite'))
  assert.equal(db.prepare('SELECT count(*) AS n FROM admin_credential').get().n,1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM admin_recovery').get().n,0)
  db.exec('UPDATE channels SET blocked_until=2147483647')
  db.close()
  const second=await start()
  assert.ok(second.output.includes('暂无可用发信通道'),second.output)
  const unavailable=run(os,['--status','--target','server'])
  assert.notEqual(unavailable.status,0)
  assert.ok(unavailable.stdout.includes('暂无可用发信通道'),unavailable.stdout)
  assert.equal(await first.closed,0)
  assert.equal(fs.readdirSync(join(env.JEV_HOME,'server','default','Backups')).length,1)
  second.child.kill()
  await second.closed
  if(process.platform!=='win32') assert.ok(!fs.existsSync(join(env.JEV_HOME,'server','default','lease.json')))
})
