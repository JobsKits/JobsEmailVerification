#requires -Version 5.1
# JobsEmailVerification · 先体检，再安装私有部署工具和发布。Ctrl+C 取消。
# 只在当前进程修改环境，不变更执行策略。--check 静态审阅不写文件。
function Show-JobsIntro {
    param([string[]]$Options)
    $interactive = ![Console]::IsInputRedirected -and ![Console]::IsOutputRedirected
    $useColor = $interactive -and !(Test-Path Env:NO_COLOR) -and $env:TERM -ne 'dumb'
    $info='JobsEmailVerification · WindowsOS 部署、反部署与归零。先体检，按授权准备工具并发布。日志位于实例私有目录，Ctrl+C 取消。'
    if ($useColor) { Write-Host $info -ForegroundColor Green } else { Write-Output $info }
    if (!($Options | Where-Object {$_ -in @('--yes','--plan','--check','--help','--doctor','--serve','--status')})) {
        $env:JEV_INTRO="1"
        if (!$interactive) { throw '无交互确认，已取消。' }
        do {
            if ($useColor) { Write-Host '按空回车继续，Ctrl+C 取消。' -ForegroundColor Red -NoNewline }
            else { Write-Host '按空回车继续，Ctrl+C 取消。' -NoNewline }
            $answer=[Console]::ReadLine()
            if ($null -eq $answer) { throw '输入已结束' }
        } until ($answer -ceq '')
    }
}
# 下载官方制品并核对摘要，绝不修改已有安装。
function Install-JobsNode {
    $manifest=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot '../../../package.json') | ConvertFrom-Json
    if ($manifest.engines.node -notmatch '^>=(\d+)\.') { throw '最低版本格式错误' }
    $source="https://nodejs.org/dist/latest-v$($Matches[1]).x"
    $cpu=if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } elseif ($env:PROCESSOR_ARCHITECTURE -eq 'AMD64') { 'x64' } else { throw '需要原生 x64 或 ARM64 宿主' }
    $dest=Join-Path $env:JEV_HOME 'Runtime'
    if (Test-Path -LiteralPath $dest) { throw '保留现有 Runtime，不覆盖' }
    Write-Host "从 $source 下载并核验 Node.js 到 $dest"
    $folder=[IO.Directory]::CreateDirectory((Join-Path $env:JEV_HOME ('Node-'+[Guid]::NewGuid()))).FullName
    $zip=Join-Path $folder 'node.zip'
    $list=Invoke-RestMethod -Uri "$source/SHASUMS256.txt" -TimeoutSec 40
    if ($list -notmatch "(?m)^([0-9a-f]{64})  (node-v[0-9.]+-win-$cpu\.zip)\r?$") { throw '无合适的安装包' }
    $sha=$Matches[1]
    $archive=$Matches[2]
    Invoke-WebRequest -UseBasicParsing -Uri "$source/$archive" -OutFile $zip -TimeoutSec 300
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ine $sha) { throw '摘要不符' }
    Expand-Archive -LiteralPath $zip -DestinationPath $folder
    $unpacked=Join-Path $folder ([IO.Path]::GetFileNameWithoutExtension($archive))
    & (Join-Path $unpacked 'node.exe') --version
    if ($LASTEXITCODE -ne 0) { throw 'Node.js 复检失败' }
    [IO.Directory]::Move($unpacked,$dest)
    [IO.File]::Delete($zip)
    [IO.Directory]::Delete($folder)
}
# 原生 PowerShell 维护用户级引导工具和子进程边界。
function Invoke-JobsDeployment {
    param([string[]]$Options)
    $ErrorActionPreference='Stop'
    $env:JEV_SCRIPT_DIR=$PSScriptRoot
    if (!$env:JEV_HOME) { $env:JEV_HOME=Join-Path $env:LOCALAPPDATA 'JobsEmailVerification' }
    if (![IO.Path]::IsPathRooted($env:JEV_HOME)) { throw 'JEV_HOME 必须为绝对路径' }
    $engine=$env:JEV_NODE
    $wizard=(!$Options.Count -or $Options -contains '--wizard') -and $env:JEV_INTRO -eq '1'
    while ($wizard -and $engine) {
        if (Test-Path -LiteralPath $engine -PathType Leaf) {
            $version=& $engine --version
            if ($LASTEXITCODE -eq 0 -and $version -match '^v(\d+)\.' -and [int]$Matches[1] -ge 24) { break }
        }
        Write-Host 'JEV_NODE 不可用，请输入 Node.js 24+ 可执行文件路径，回车自动检测，Ctrl+C 取消。'
        $engine=[Console]::ReadLine()
        if ($null -eq $engine) { throw '输入已结束' }
    }
    if (!$engine) {
        $managed=Join-Path $env:JEV_HOME 'Runtime/node.exe'
        $system=(Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
        foreach($candidate in @($managed,$system)) {
            if ($candidate -and $candidate -notmatch 'WindowsApps' -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                $version=& $candidate --version
                if ($LASTEXITCODE -eq 0 -and $version -match '^v(\d+)\.' -and [int]$Matches[1] -ge 24) { $engine=$candidate; break }
            }
        }
        if (!$engine -and $wizard) {
            while (!$engine) {
                try {
                    Install-JobsNode
                    $engine=$managed
                } catch {
                    Write-Host 'Node.js 未就绪，请检查网络与私有目录，修复后回车重试，Ctrl+C 取消。' -ForegroundColor Red
                    if ($null -eq [Console]::ReadLine()) { throw '已取消' }
                }
            }
        }
        if (!$engine -and $Options -contains '--prepare' -and !($Options | Where-Object {$_ -in @('--check','--plan','--help')})) {
            Install-JobsNode
            $engine=$managed
        }
    }
    if (!$engine) { throw '需要 Node.js 24+，使用 --prepare 进行准备' }
    $env:PATH="$(Split-Path -LiteralPath $engine)$([IO.Path]::PathSeparator)$env:PATH"
    $content=@'
// JobsEmailVerification · 仅与本项目随包交付，按目标准备、探测、发布和恢复。
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import https from 'node:https';
import {checkServerIdentity} from 'node:tls';
import {createHash, randomUUID, X509Certificate} from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {setTimeout as wait} from 'node:timers/promises';
import {createInterface} from 'node:readline/promises';

const env = process.env;
const {join, isAbsolute, dirname, resolve, relative} = path;
const {existsSync: exists, readFileSync: read, lstatSync: stat} = fs;
const root = fs.realpathSync(join(env.JEV_SCRIPT_DIR, '../../..'));
const entry = '代码/项目代码/后端/Server/main.mjs';
const cf = '部署/Cloudflare';
const commands = ['wizard','menu','check','plan','doctor','prepare','deploy','serve','status','stop','backup','restore','rollback','reset','undeploy','help'];
const tty = process.stdin.isTTY && process.stdout.isTTY;
const color = Boolean(tty && !('NO_COLOR' in env) && env.TERM !== 'dumb' && (env.TERM || process.platform === 'win32') && env.PLAIN_OUTPUT !== '1');
const paint = (n, s) => color ? '\x1b['+ n +'m'+s+'\x1b[0m' : s;
const windows = process.platform === 'win32';
const base = windows ? env.LOCALAPPDATA : process.platform === 'darwin' ? join(os.homedir(),'Library','Application Support') : env.XDG_DATA_HOME || join(os.homedir(),'.local/share');
const home = env.JEV_HOME || join(base || os.homedir(),'JobsEmailVerification');
let configuration = env.JEV_CONFIG;
const text = file => read(file,'utf8').replace(/^\uFEFF/,'');
const digest = raw => createHash('sha256').update(raw).digest('hex');
const phaseId = randomUUID();
let logFile, spinner, active, closed, owner, configId, config, state, receipt, audit, target, task, nonInteractive;
const name = env.JEV_WORKER_NAME || 'jobs-email-verification';
const dbName = env.JEV_DB_NAME || name;
let account = env.CLOUDFLARE_ACCOUNT_ID;
const apiPath = '/workers/scripts/'+name;
const required = (valid, message) => { if (!valid) throw new Error(message) };
const ordinal = d => new Date(d).toISOString().replace(/[.:]/g,'-');
const under = (base, file) => { const p=relative(base,file); return !isAbsolute(p) && p!=='..' && !p.startsWith('..'+path.sep) };
function message(s,n=0) {
  if (spinner) process.stdout.write('\r\x1b[K');
  console.log(n?paint(n,s):s);
  if (logFile) fs.appendFileSync(logFile,new Date().toISOString()+' '+s+'\n');
}
async function phase(label, fn) {
  const start=Date.now();
  message('➤ '+label);
  if (color) {
    let frame=0;
    spinner=setInterval(()=>process.stdout.write('\r\x1b[K'+label.slice(0,Math.max(5,((process.stdout.columns||80)-16)/2))+' '+Math.floor((Date.now()-start)/1000)+'s '+'|/-\\'[frame++%4]),220);
  }
  let result;
  try { result=await fn() } finally {
    if (spinner) { clearInterval(spinner); process.stdout.write('\r\x1b[K'); spinner=null }
  }
  message('✔ '+label+' 完成 ('+((Date.now()-start)/1000).toFixed(1)+'s)',32);
  return result;
}
function assertFile(file, secure=false) {
  required(file && isAbsolute(file) && exists(file) && stat(file).isFile(),'需要普通文件 '+(file||'JEV_CONFIG'));
  if (secure && !windows) required((stat(file).mode&0o077)===0 && stat(file).uid===process.getuid(),'配置应归当前用户且权限为 600');
}
function directory(dir) {
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  required(stat(dir).isDirectory() && (windows || ((stat(dir).mode&0o077)===0 && stat(dir).uid===process.getuid())),'运行目录必须私有且不是符号链接 '+dir);
}
function json(file) {
  try { return JSON.parse(text(file)) } catch { throw new Error('无法读取合法 JSON '+file) }
}
function atomic(file, data) {
  if (exists(file)) assertFile(file);
  const temp=file+'.new-'+randomUUID();
  fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
  fs.renameSync(temp,file);
}
function checkSnapshot() {
  required(configId===digest(read(configuration)),'操作期间配置发生变化，重新确认后重试');
}
// 配置轮换前后分别绑定摘要。备份严格复制对应版本，不把新凭据写入旧版清单。
function credentials(id=configId) {
  required(/^[a-f0-9]{64}$/.test(id),'缺少已发布凭据的摘要');
  const folder=join(state,'Configurations');
  directory(folder);
  const location=join(folder,id+'.json');
  if(!exists(location) && id===configId){
    checkSnapshot();
    fs.copyFileSync(configuration,location,fs.constants.COPYFILE_EXCL);
  }
  assertFile(location,true);
  required(digest(read(location))===id,'部署配置快照不匹配，停止操作');
  return location;
}
function persist(changes) {
  audit={...audit,...changes,updated:new Date().toISOString()};
  atomic(receipt,audit);
}
async function parse() {
  let action;
  const args=process.argv.slice(2);
  while(args.length) {
    const arg=args.shift();
    if (arg==='--target' && !target) { target=args.shift(); required(['cloud','server'].includes(target),'--target 只支持 cloud、server') }
    else if (arg==='--yes' && !nonInteractive) nonInteractive=true;
    else if (commands.includes(arg.slice(2)) && arg.startsWith('--') && !action) action=arg.slice(2);
    else throw new Error('操作冲突或参数无效，见 --help');
  }
  task=action||'wizard';
  if(!target && !configuration && tty && ['undeploy','reset'].includes(task)){
    const saved=t=>exists(join(home,t,env.JEV_INSTANCE||'default','instance.json'));
    if (saved('cloud') && saved('server')) {
      const {repeat,question}=await import(pathToFileURL(join(root,'部署/配置/wizard.mjs')));
      await repeat(requireSelector,question,message);
      target=choose('选择要维护的实例',['自托管 Node.js + SQLite','Cloudflare Workers + D1'])===0?'server':'cloud';
    } else target=saved('cloud')?'cloud':'server';
  }
  target ||= task==='wizard'?'server':'cloud';
  required(!nonInteractive || ['deploy','prepare','doctor','backup','status'].includes(task),'此操作不接受 --yes');
  required(!['serve','stop','restore'].includes(task) || target==='server','此操作需要 --target server');
}
async function prompt(question) {
  required(tty,'需要交互终端，已保留原状态');
  const terminal=createInterface({input:process.stdin,output:process.stdout});
  try { return await terminal.question(paint('1;31',question+' ')) } finally { terminal.close() }
}
async function confirm(subject) {
  while(await prompt(subject+'。输入全大写 YES 继续，Ctrl+C 取消')!=='YES') {
    message('没有确认。请按提示重新输入，Ctrl+C 可取消。',33);
  }
}
function requireSelector() {
  const probe=spawnSync('fzf',['--version'],{encoding:'utf8',timeout:5000});
  required(probe.status===0,'需要 fzf 进行安全选择，请在本机安装 fzf 后重试');
}
function choose(title,items) {
  required(tty,'请选择带参数的终端入口');
  const fzfEnv={...env,FZF_DEFAULT_OPTS:'',FZF_DEFAULT_COMMAND:'',FZF_DEFAULT_OPTS_FILE:''};
  const run=spawnSync('fzf',['--no-multi','--no-sort','--layout=reverse','--height=60%','--bind=left:abort','--prompt='+title+'  ↑↓ 选择，回车确认，Esc 取消 > ',color?'--color=prompt:bold:red':'--no-color'],{input:items.join('\n')+'\n',encoding:'utf8',env:fzfEnv,stdio:['pipe','pipe','inherit']});
  if(run.error) throw new Error('交互选择需要 fzf，请先安装，操作未执行');
  const answer=run.stdout?.trim();
  required(run.status===0 && items.includes(answer),'已取消选择或 fzf 不可用');
  return items.indexOf(answer);
}
function sourceChecks() {
  required(isAbsolute(home) && !under(root,home),'JEV_HOME 需要在工程外指定绝对路径');
  for (const file of ['package.json','package-lock.json',entry,cf+'/wrangler.jsonc',cf+'/reset.sql',cf+'/Migrations/0001_init.sql',cf+'/Migrations/0002_admin_recovery.sql']) assertFile(join(root,file));
  const template=json(join(root,cf,'wrangler.jsonc'));
  required(template.d1_databases?.[0]?.binding==='DB','Wrangler 配置缺少 DB 绑定');
  const lock=json(join(root,'package-lock.json'));
  for (const tool of ['wrangler','qrcode']) {
    const item=lock.packages['node_modules/'+tool];
    required(item?.integrity?.startsWith('sha512-') && /^\d+\.\d+\.\d+$/.test(item.version),'缺少工具锁 '+tool);
  }
  required(['arm64','x64'].includes(process.arch) && +process.versions.node.split('.')[0]>=24,'要求原生 Node.js 24+ arm64 或 x64');
  required(!env.JEV_INSTANCE || /^[a-zA-Z0-9][\w-]{0,48}$/.test(env.JEV_INSTANCE),'JEV_INSTANCE 名称无效');
  state=join(home,target,env.JEV_INSTANCE||'default');
  receipt=join(state,'receipt.json');
  const saved=join(state,'instance.json');
  if (!configuration && exists(saved)) configuration=env.JEV_CONFIG=saved;
  message('源码 '+root+' · '+process.platform+' / '+process.arch+' · Node.js '+process.version);
  message('目标 '+target+' · 运行目录 '+state);
}
function configurationChecks() {
  assertFile(configuration,true);
  required(!under(root,fs.realpathSync(configuration)),'请把配置放在工程外');
  required(configuration.endsWith('.json'),'配置必须使用 .json 后缀，避免密钥被错误解析');
  configId=digest(read(configuration));
  config=json(configuration);
  if (target==='cloud') {
    required(/^[a-f0-9]{32}$/i.test(account) && !!env.CLOUDFLARE_API_TOKEN,'缺少 CLOUDFLARE_ACCOUNT_ID 或 CLOUDFLARE_API_TOKEN');
    for (const s of [name,dbName]) required(/^[a-z][a-z0-9-]{0,60}[a-z0-9]$/.test(s),'资源名称无效');
    required(!config.ADMIN_RECOVERY_EMAIL || ![name,dbName].some(s=>s.endsWith('-test')),'禁止为沙箱配置管理员找回邮箱');
    required(Object.values(config).every(v=>typeof v==='string'),'云端 secrets 每项必须是字符串');
    const allow=new Set(['PUBLIC_ORIGIN','APP_KEYS','SIGNING_KEY','ADMIN_PASSWORD','ADMIN_RECOVERY_EMAIL','GAS_URL','GAS_SECRET','BREVO_API_KEY','BREVO_FROM','RESEND_API_KEY','RESEND_FROM']);
    required(Object.keys(config).every(key=>allow.has(key)),'云端配置含未声明的密钥名，请将服务器与云端配置分开');
  } else {
    required(isAbsolute(config.DB_PATH) && !under(root,config.DB_PATH) && !under(join(state,'Releases'),config.DB_PATH),'DB_PATH 需要在工程和版本目录外');
    required(stat(dirname(config.DB_PATH)).isDirectory(),'请先建立数据库父目录');
    if (exists(config.DB_PATH)) assertFile(config.DB_PATH);
    assertFile(config.TLS_KEY,true); assertFile(config.TLS_CERT);
    if(!env.JEV_CA && configuration===join(state,'instance.json') && new URL(config.PUBLIC_ORIGIN).hostname==='127.0.0.1') env.JEV_CA=config.TLS_CERT;
    if (env.JEV_CA) assertFile(env.JEV_CA);
    const cert=new X509Certificate(read(config.TLS_CERT));
    const end=Date.parse(cert.validTo);
    required(Date.now()>=Date.parse(cert.validFrom) && end>Date.now(),'TLS 证书未生效或已到期');
    message('TLS 到期 '+cert.validTo+' · SHA-256 '+cert.fingerprint256);
  }
  const child=spawnSync(process.execPath,[join(root,entry),target==='cloud'?'--check-cloud':'--check'],{cwd:root,encoding:'utf8',timeout:20000,env:childEnv()});
  required(child.status===0,'项目配置校验失败，检查地址、TLS、业务密钥、管理员密码、找回邮箱和通道配置');
  const endpoint=new URL(config.PUBLIC_ORIGIN);
  required(endpoint.protocol==='https:' && endpoint.origin===config.PUBLIC_ORIGIN,'PUBLIC_ORIGIN 必须为 HTTPS 源');
  message('公开服务 '+endpoint.origin+'；'+(target==='cloud'?name+' / '+dbName:'数据库 '+config.DB_PATH));
}
function childEnv(auth=false) {
  const out={...env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1',CI:'true'};
  if (!auth) delete out.CLOUDFLARE_API_TOKEN;
  delete out.NODE_OPTIONS;
  return out;
}
async function call(file,args,options={}) {
  const {cwd=root,auth=false,ms=120000}=options;
  const child=spawn(file,args,{cwd,env:childEnv(auth),stdio:['ignore','pipe','pipe'],windowsHide:true});
  const timer=setTimeout(()=>child.kill(),ms);
  let stdout='',stderr='';
  child.stdout.on('data',s=>stdout=(stdout+s).slice(-204800));
  child.stderr.on('data',s=>stderr=(stderr+s).slice(-10240));
  active=child;
  try {
    await new Promise((ok,no)=>{
      child.once('error',e=>no(new Error(path.basename(file)+' 启动失败 '+e.code)));
      child.once('close',n=>{
        if(n===0) ok();
        else {
          const issues=(stderr+stdout).match(/(?:code: |\bE)[A-Z0-9]{3,12}\b/gi)||[];
          no(new Error(path.basename(file)+' '+path.basename(args[0]||'')+' 返回 '+n+' '+issues.slice(0,3).join(' ')+'。检查网络、权限、配额和依赖'));
        }
      });
    });
    return stdout;
  } finally { clearTimeout(timer); active=null }
}
async function official(url) {
  let cause;
  for(let n=0;n<2;n++){
    try {
      const r=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'});
      if(r.ok) return await r.json();
      cause='HTTP '+r.status;
    } catch { cause='网络或响应格式异常' }
    await wait(350);
  }
  throw new Error('官方版本查询未完成 '+url+' '+cause);
}
async function versions() {
  const [nodes,wr,qr]=await Promise.all(['https://nodejs.org/dist/index.json','https://registry.npmjs.org/wrangler/latest','https://registry.npmjs.org/qrcode/latest'].map(official));
  const node=nodes.find(n=>n.lts && /^v\d+\.\d+\.\d+$/.test(n.version));
  const lock=json(join(root,'package-lock.json')).packages;
  required(node && [wr,qr].every(v=>/^\d+\.\d+\.\d+$/.test(v.version)),'官方稳定版格式异常');
  message('当前 Node.js '+process.version+' · 最新 LTS '+node.version+' · '+process.execPath);
  for(const [tool,actual] of [['wrangler',wr],['qrcode',qr]]) {
    const pin=lock['node_modules/'+tool].version;
    message(tool+' · 采用源码锁 '+pin+' · 官方最新 '+actual.version+(pin!==actual.version?'，升级须复验并更新锁':''));
  }
}
function npmCli() {
  const bin=dirname(process.execPath);
  const list=[env.npm_execpath,join(bin,'node_modules/npm/bin/npm-cli.js'),join(bin,'../lib/node_modules/npm/bin/npm-cli.js'),join(bin,'npm'),join(bin,'../../lib/node_modules/npm/bin/npm-cli.js')];
  if (!windows) for(const p of env.PATH.split(':')) list.push(join(p,'npm'));
  for(const file of list) if(file && exists(file) && path.basename(fs.realpathSync(file))==='npm-cli.js') return fs.realpathSync(file);
  throw new Error('需要 Node.js 附带的 npm-cli.js');
}
async function tools(install) {
  const lock=json(join(root,'package-lock.json')).packages;
  const cache=join(home,'Tools',digest(read(join(root,'package-lock.json'))).slice(0,20)+'-'+process.platform+'-'+process.arch);
  const locations=[...(env.JEV_TOOLS?[env.JEV_TOOLS]:[]),root,cache];
  const has=dir=>['wrangler','qrcode'].every(n=>{
    const p=join(dir,'node_modules',n,'package.json');
    return exists(p) && json(p).version===lock['node_modules/'+n].version;
  });
  let found=locations.find(has);
  if(!found && install){
    message('npm 官方源 https://registry.npmjs.org/ → '+cache);
    directory(cache);
    for(const file of ['package.json','package-lock.json']) {
      const p=join(cache,file);
      if(exists(p)) required(digest(read(p))===digest(read(join(root,file))),'外置工具清单冲突，保留原目录');
      else fs.copyFileSync(join(root,file),p,fs.constants.COPYFILE_EXCL);
    }
    required(!exists(join(cache,'node_modules')),'外置工具不完整，请先检查 '+cache);
    await call(process.execPath,[npmCli(),'ci','--include=dev','--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org/'],{cwd:cache,ms:300000});
    if(has(cache)) found=cache;
  }
  if(!found && target==='server'){
    message('⚠ 二维码工具未准备，仍可使用 HTTPS 地址',33);
    return {};
  }
  required(found,'未发现锁定的部署工具，运行 --prepare');
  const wrangler=join(found,'node_modules/wrangler/bin/wrangler.js');
  if(target==='cloud'){
    const result=await call(process.execPath,[wrangler,'--version'],{cwd:found,ms:20000});
    required(result.includes(lock['node_modules/wrangler'].version),'Wrangler 实际版本与锁文件不一致');
  }
  return {wrangler,qr:createRequire(join(found,'package.json'))('qrcode')};
}
// 互斥与会话交接只借助带本轮随机标识的停止请求，绝不按端口或旧 PID 结束进程。
async function acquire() {
  directory(state);
  const handle=join(state,'lease.json');
  const who={id:phaseId,pid:process.pid,root,task,created:Date.now(),serving:false};
  const candidate=join(state,'lease-'+phaseId);
  atomic(candidate,who);
  let requested;
  try {
    for(let n=0;n<120;n++){
      try { fs.linkSync(candidate,handle); owner=who; break } catch(e){ if(e.code!=='EEXIST') throw e }
      const old=json(handle);
      required(!requested||requested===old.id,'已有另一轮接手，请稍后重试');
      required(old.root===root && old.serving && ['stop','deploy','undeploy','rollback','reset','restore'].includes(task) && /^[a-f\d-]{36}$/.test(old.id),'检测到活动事务或未知锁，请先核查 '+handle);
      if(!requested){
        required(old.task!=='serve','托管实例须先用服务管理器停机');
        message('通知同一工程的旧会话有序退出');
        requested=old.id;
        atomic(join(state,'stop-'+old.id),{session:old.id});
      }
      await wait(100);
    }
  } finally { fs.unlinkSync(candidate) }
  required(owner,'旧进程未确认退出，未启动第二个实例');
  if(task==='stop') message(requested?'原运行会话已结束':'没有活动前台会话');
}
function release() {
  if(!owner) return;
  const handle=join(state,'lease.json');
  if(exists(handle) && json(handle).id===owner.id) fs.unlinkSync(handle);
  const signal=join(state,'stop-'+owner.id);
  if(exists(signal)) fs.unlinkSync(signal);
  owner=null;
}
function originKey() {
  return target==='server'?config.DB_PATH:account+'/'+name+'/'+dbName;
}
function readReceipt() {
  audit=exists(receipt)?json(receipt):{origin:originKey(),product:'JobsEmailVerification'};
  required(audit.product==='JobsEmailVerification' && audit.origin===originKey(),'实例目标已改变，请改用独立 JEV_INSTANCE');
}
function request(url,ca) {
  return new Promise((yes,no)=>{
    const opts={ca,signal:AbortSignal.timeout(6000),rejectUnauthorized:true};
    // 连接监听端，但使用和邮件、管理入口完全相同的域名验证 TLS。
    if(target==='server'){
      const origin=new URL(config.PUBLIC_ORIGIN);
      const hostname=origin.hostname.replace(/^\[|\]$/g,'');
      const host=config.HOST||'127.0.0.1';
      opts.hostname=host==='0.0.0.0'?'127.0.0.1':host==='::'?'::1':host;
      opts.headers={host:origin.host};
      opts.port=Number(config.PORT||8443);
      opts.servername=net.isIP(hostname)?'':hostname;
      opts.checkServerIdentity=(_,cert)=>checkServerIdentity(hostname,cert);
      opts.agent=false;
    }
    const req=https.get(url,opts,r=>{
      let raw='';
      r.on('data',chunk=>{raw=(raw+chunk).slice(0,150000)});
      r.on('end',()=>{
        if(r.statusCode===503 && url.endsWith('/readyz')) {
          try {
            const body=JSON.parse(raw);
            if(body.ok===false && body.database==='ready' && body.delivery==='unavailable') return yes('unavailable');
          } catch {}
        }
        if(r.statusCode!==200) return no(new Error('HTTP '+r.statusCode));
        if(url.endsWith('/admin')) return /<html/i.test(raw)?yes():no(new Error('管理端内容不匹配'));
        try {
          const body=JSON.parse(raw);
          if(body.ok && (url.endsWith('/healthz')?body.service==='JobsEmailVerification':body.database==='ready')) return yes();
        } catch {}
        no(new Error('健康响应不匹配'));
      });
    });
    req.on('error',no);
  });
}
async function probes(origin,ca,attempts=6,child) {
  let last;
  for(let n=1;n<=attempts;n++){
    required(!closed && (!child || child.exitCode===null && !child.signalCode),'进程提前结束，请核对端口、配置和运行日志');
    try {
      const results=await Promise.all(['/healthz','/readyz','/admin'].map(page=>request(origin+page,ca)));
      if(results.includes('unavailable')){
        message('⚠ 暂无可用发信通道。数据库正常，保留总控与已发请求的验证能力。请检查额度和通道状态。',33);
        if(task==='status') throw new Error('暂无可用发信通道');
      }
      required(!child||child.exitCode===null && !child.signalCode,'实例启动失败');
      return;
    } catch(e){ last=e; if(n<attempts) await wait(n*400) }
  }
  throw new Error('HTTPS 探测未通过 '+origin+' '+last.message);
}

const ca=()=>env.JEV_CA?read(env.JEV_CA):undefined;
async function display(origin,qr) {
  for(const [label,endpoint] of [['总控后台','/admin'],['就绪探针','/readyz']]){
    const url=origin+endpoint;
    message(label);
    message(url,'4;32');
    if(qr){
      try {
        const svg=await qr.toString(url,{type:'svg',margin:4});
        const dest=join(state,label+'.svg');
        if(exists(dest)) assertFile(dest);
        fs.writeFileSync(dest,svg,{mode:0o600});
        message('离线二维码 '+dest);
        if(color && process.stdout.columns>=92) console.log(await qr.toString(url,{type:'terminal',small:true,margin:4}));
      } catch { message('⚠ 二维码未生成，请使用上方地址',33) }
    }
  }
  if(target==='server') message('以上为配置的访问入口。探针仅直连本机源站，公网 DNS 与网关尚未验证 '+config.PUBLIC_ORIGIN);
}
async function freePort(candidate=config) {
  await new Promise((ok,no)=>{
    const s=net.createServer();
    s.once('error',e=>no(new Error('地址或端口不可用 '+e.code)));
    s.listen(Number(candidate.PORT||8443),candidate.HOST||'127.0.0.1',()=>s.close(ok));
  });
}
function inventory(dir) {
  const out={};
  for(const file of fs.readdirSync(dir,{recursive:true}).sort()){
    const filePath=join(dir,file);
    const st=stat(filePath);
    if(st.isDirectory()) continue;
    required(st.isFile(),'快照中有链接或特殊文件，停止');
    out[file]=digest(read(filePath));
  }
  return out;
}
function releaseDir(item) {
  required(item && /^[\da-f-]{36}$/.test(item.id),'没有对应版本收据');
  const dir=join(state,'Releases',item.id);
  required(stat(dir).isDirectory() && digest(JSON.stringify(inventory(dir)))===item.hash,'版本内容已改变，拒绝继续');
  return dir;
}
function snapshot() {
  const dir=join(state,'Releases',phaseId);
  directory(dir);
  message('复制 '+root+' → '+dir);
  for(const file of ['package.json','代码/项目代码',cf+'/Migrations',cf+'/reset.sql']) {
    fs.cpSync(join(root,file),join(dir,file),{
      recursive:true,force:false,errorOnExist:true,
      filter:source=>{
        const leaf=path.basename(source);
        if(leaf.startsWith('.')||['node_modules','Pods','build','DerivedData'].includes(leaf)) return false;
        const st=stat(source);
        required(st.isDirectory()||st.isFile(),'源码包含链接或特殊文件，已停止');
        return true;
      }
    });
  }
  return {id:phaseId,hash:digest(JSON.stringify(inventory(dir)))};
}
function cleanup(item) {
  if(!item) return;
  const dir=releaseDir(item);
  for(const file of fs.readdirSync(dir,{recursive:true}).sort((a,b)=>b.length-a.length)){
    const p=join(dir,file);
    if(stat(p).isDirectory()) fs.rmdirSync(p);
    else fs.unlinkSync(p);
  }
  fs.rmdirSync(dir);
}
function serverCall(args) {
  const dir=releaseDir(audit.active);
  return call(process.execPath,[join(dir,entry),...args],{cwd:dir});
}
async function backupServer(dest) {
  const db=config.DB_PATH;
  assertFile(db);
  required(audit.deployedConfig,'缺少上一次部署凭据记录');
  const sourceConfig=credentials(audit.deployedConfig);
  const folder=join(dest,'JobsEmailVerification-'+ordinal(Date.now())+'-'+randomUUID());
  directory(folder);
  const copy=join(folder,'store.sqlite');
  await serverCall(['--backup',copy]);
  const {DatabaseSync}=await import('node:sqlite');
  const sqlite=new DatabaseSync(copy,{readOnly:true});
  try {
    required(sqlite.prepare('PRAGMA integrity_check').get().integrity_check==='ok' && sqlite.prepare('SELECT COUNT(*) AS n FROM routing').get().n===1,'备份完整性核验失败');
  } finally { sqlite.close() }
  checkSnapshot();
  fs.copyFileSync(sourceConfig,join(folder,'config.json'),fs.constants.COPYFILE_EXCL);
  atomic(join(folder,'manifest.json'),{origin:audit.origin,version:audit.active.hash,config:audit.deployedConfig,hash:digest(read(copy))});
  message('已备份 SQLite 与私有配置，请单独保护 TLS 私钥及加密存储 '+folder);
  return folder;
}
function chooseBackup() {
  if(choose('备份位置',['系统桌面','自定义目录'])===0) {
    const desktop=env.JEV_DESKTOP||join(os.homedir(),'Desktop');
    required(exists(desktop) && stat(desktop).isDirectory(),'桌面不可用，可用 JEV_DESKTOP 指定位置');
    return desktop;
  }
  return prompt('输入绝对路径').then(p=>{required(isAbsolute(p),'路径无效'); return p});
}
async function resetData(backup,erase) {
  const safe=choose('数据库数据归零',['备份后归零','不备份直接归零'])===0;
  const dest=safe?await chooseBackup():null;
  await confirm('将删除 '+originKey()+' 的全部验证记录、会话、路由及配额，已发凭证将失效');
  if(safe) await backup(dest);
  checkSnapshot();
  await erase();
  message('已按迁移基线归零，请复核管理后台与业务密钥');
}
async function restoreServer() {
  const source=env.JEV_RESTORE_DIR;
  required(source && isAbsolute(source) && stat(source).isDirectory(),'JEV_RESTORE_DIR 应指向受信任的备份目录');
  const proof=json(join(source,'manifest.json'));
  const db=join(source,'store.sqlite');
  assertFile(db);
  required(proof.origin===audit.origin && proof.config===configId && proof.version===audit.active?.hash && digest(read(db))===proof.hash,'备份、目标、密钥或版本不匹配');
  const file=config.DB_PATH;
  if(exists(file)){
    await confirm('将备份现有库并恢复 '+source+'，原时间点之后的记录将从活动库移除');
    await backupServer(join(state,'Backups'));
  } else {
    await confirm('原数据库不存在，将从受保护备份恢复 '+file);
  }
  for (const suffix of ['-wal','-shm','-journal']) required(!exists(file+suffix),'SQLite 日志仍在，先确认其它连接已完全退出');
  const candidate=file+'.restore-'+phaseId;
  fs.copyFileSync(db,candidate,fs.constants.COPYFILE_EXCL);
  required(digest(read(candidate))===proof.hash,'恢复候选摘要不符');
  checkSnapshot();
  fs.renameSync(candidate,file);
  message('恢复成功。上线前检查旧验证记录与会话是否应失效');
}
async function serve(version,qr,swap) {
  const cwd=releaseDir(version);
  await freePort();
  checkSnapshot();
  const foreground=task!=='serve';
  if(foreground) message('关闭此运行终端，服务将结束','1;31');
  const watchdog='process.on("disconnect",()=>process.exit(0));process.channel.unref();';
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(watchdog),join(cwd,entry)],{
    cwd,env:childEnv(),stdio:['ignore','ignore','ignore','ipc'],windowsHide:true
  });
  active=child;
  const done=new Promise((done,no)=>{
    child.once('close',n=>done(n));
    child.once('error',no);
  });
  let intentional=false;
  const parent=process.ppid;
  const watch=setInterval(()=>{
    if(exists(join(state,'stop-'+phaseId)) || (foreground && process.ppid!==parent)){
      intentional=true;
      child.kill();
    }
  },350);
  try {
    await phase('HTTPS、数据库与管理页探测',()=>probes(config.PUBLIC_ORIGIN,ca(),5,child));
    if(swap) {
      credentials();
      const previous=audit.active;
      const retired=audit.previous;
      if(retired && retired.id!==version.id){
        try { cleanup(retired) } catch { message('⚠ 历史快照内容已变化，已保留',33) }
      }
      persist({active:version,previous,pending:null,deployedConfig:configId});
    }
    owner.serving=true;
    atomic(join(state,'lease.json'),owner);
    await display(config.PUBLIC_ORIGIN,qr);
    const result=await done;
    required(closed||intentional||result===0,'服务进程异常退出');
  } finally {
    clearInterval(watch);
    if(child.exitCode===null && !child.signalCode) child.kill();
    await done;
    active=null;
  }
}
async function server(tools) {
  readReceipt();

  if(task==='backup') return backupServer(join(state,'Backups'));
  if(task==='serve') {
    required(audit.deployedConfig===configId,'配置已改变，请重新执行部署');
    return serve(audit.active,tools.qr,false);
  }
  await freePort();
  if(task==='restore') return restoreServer();
  if(task==='reset') {
    required(audit.deployedConfig===configId,'配置已改变，不允许清空');
    return resetData(backupServer,()=>serverCall(['--reset','--yes']));
  }
  if(task==='undeploy'){
    releaseDir(audit.active);
    if(audit.previous) releaseDir(audit.previous);
    await confirm('将卸载已验证的运行快照，保留数据库、外部配置、备份和共享工具');
    const policy=choose('卸载时处理数据',['备份，保留原库','数据库数据归零','保留原库']);
    if(policy===0) await backupServer(await chooseBackup());
    if(policy===1) {
      required(audit.deployedConfig===configId,'配置已改变，不允许清空');
      await resetData(backupServer,()=>serverCall(['--reset','--yes']));
    }
    const {active,previous}=audit;
    if(previous) { cleanup(previous); persist({previous:null}) }
    cleanup(active); persist({active:null,deployedConfig:null});
    return;
  }
  if(task==='rollback'){
    releaseDir(audit.previous);
    await confirm('仅回滚应用版本，数据库不会自动降级');
    await backupServer(join(state,'Backups'));
    return serve(audit.previous,tools.qr,true);
  }
  if(audit.active) {
    releaseDir(audit.active);
    if(exists(config.DB_PATH)){
      if(configId!==audit.deployedConfig) {
        await confirm('检测到配置轮换，已部署凭据将随对应数据库备份');
      }
      await backupServer(join(state,'Backups'));
    }
  } else if(exists(config.DB_PATH)) {
    await confirm('检测到同名数据库，请先独立备份。将接管并按项目迁移 '+config.DB_PATH);
  }
  const version=snapshot();
  persist({pending:version});
  await serve(version,tools.qr,true);
}
// 只接受指定账户的 Cloudflare SDK 响应。未知资源、流量分割、手动替换版本均阻止覆盖。
async function cfRequest(endpoint,method='GET',body,missing=false) {
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+endpoint,{
    method,redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+env.CLOUDFLARE_API_TOKEN,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  const data=await r.json();
  if(missing && r.status===404 && data.errors?.some(e=>[10007,10090,10013].includes(e.code))) return null;
  required(r.ok && data.success,'Cloudflare '+method+' '+endpoint+' HTTP '+r.status+' · '+(data.errors?.[0]?.code||'未知错误'));
  return data.result;
}
async function liveVersion(){
  const script=await cfRequest(apiPath+'/settings','GET',null,true);
  if(!script) return null;
  const result=await cfRequest(apiPath+'/deployments');
  const live=result.deployments?.[0]?.versions;
  required(live?.length===1 && live[0].percentage===100,'版本流量不唯一，停止');
  return live[0].version_id;
}
async function cloud({wrangler,qr},ask) {
  readReceipt();

  const candidate=join(root,cf,'wrangler.'+phaseId+'.local.jsonc');
  const template=json(join(root,cf,'wrangler.jsonc'));
  template.name=name;
  template.account_id=account;
  const binding=template.d1_databases[0];
  binding.database_name=dbName;
  const run=(...args)=>call(process.execPath,[wrangler,...args,'--config',candidate],{auth:true,ms:300000});
  const actual=await liveVersion();
  required((audit.current||null)===actual,'未知 Worker 或已由其他人改版，拒绝接管。请选择独立名称或恢复匹配回执');
  const dbs=await cfRequest('/d1/database?name='+encodeURIComponent(dbName));
  let db=dbs.find(d=>d.name===dbName);
  if(audit.db) required(db?.uuid===audit.db,'D1 目标与回执不符');
  if(ask && db && !audit.db){
    while(env.JEV_D1_ID!==db.uuid){
      message('同名 D1 已存在，必须是本项目的专用库。请在 Cloudflare 控制台独立核对库名与归属。',33);
      env.JEV_D1_ID=await ask('输入已确认的 D1 UUID，Ctrl+C 取消。',true);
    }
  }
  if(db && !audit.db) required(env.JEV_D1_ID===db.uuid,'已有 D1 需要 JEV_D1_ID 与真实 UUID 精确匹配，并且只能使用专用数据库');
  if(env.JEV_D1_ID) required(env.JEV_D1_ID===db?.uuid,'JEV_D1_ID 与指定数据库不符');
  if(task==='deploy' || task==='doctor') {
    required(new URL(config.PUBLIC_ORIGIN).hostname.endsWith('.workers.dev') || env.JEV_CUSTOM_ORIGIN==='1','自定义域名需要已绑定并显式设置 JEV_CUSTOM_ORIGIN=1');
    if(new URL(config.PUBLIC_ORIGIN).hostname.endsWith('.workers.dev')){
      const zone=await cfRequest('/workers/subdomain');
      required(config.PUBLIC_ORIGIN==='https://'+name+'.'+zone.subdomain+'.workers.dev','PUBLIC_ORIGIN 与实际 workers.dev 子域不符');
    }
  }
  const backup=async where=>{
    required(audit.deployedConfig,'未登记旧版凭据，请在控制台执行独立备份');
    const dir=join(where,'D1-'+dbName+'-'+randomUUID());
    directory(dir);
    const dest=join(dir,'backup.sql');
    await run('d1','export','DB','--remote','--output',dest,'--skip-confirmation');
    required(stat(dest).isFile() && stat(dest).size>0,'未得到有效备份，操作中止');
    const body=read(dest);
    const {DatabaseSync}=await import('node:sqlite');
    const trial=new DatabaseSync(':memory:');
    try {
      trial.exec(body.toString('utf8'));
      required(trial.prepare('PRAGMA integrity_check').get().integrity_check==='ok','D1 导出校验失败');
    } finally { trial.close() }
    checkSnapshot();
    fs.copyFileSync(credentials(audit.deployedConfig),join(dir,'config.json'),fs.constants.COPYFILE_EXCL);
    atomic(join(dir,'manifest.json'),{origin:audit.origin,db:audit.db,config:audit.deployedConfig,wrappedVersion:audit.current,hash:digest(body)});
    message('D1 已导出并在临时 SQLite 核验 '+dir+'，请加密保管');
  };
  const unchanged=async()=>{
    checkSnapshot();
    required(await liveVersion()===actual,'云端 Worker 已变化，停止');
  };
  try {
    if(db) binding.database_id=db.uuid;
    atomic(candidate,template);
    if(task==='deploy'||task==='doctor'){
      await phase('Worker 离线试打包',()=>run('deploy','--dry-run','--no-autoconfig'));
      if(task==='doctor') {
        message(db?'D1 存在，未修改':'仅检查，部署时将创建 D1');
        return;
      }
      if(!db){
        db=await phase('创建专用 D1',()=>cfRequest('/d1/database','POST',{name:dbName}));
        required(db.name===dbName && db.uuid,'新建 D1 后未取得有效回执');
        persist({db:db.uuid,created:true});
        binding.database_id=db.uuid;
        atomic(candidate,template);
      } else {
        if(!audit.db) persist({db:db.uuid,created:false});
        if(audit.current) await phase('升级前备份 D1',()=>backup(join(state,'Backups')));
      }
      await unchanged();
      await phase('应用 D1 增量迁移',()=>run('d1','migrations','apply','DB','--remote','--force'));
      await unchanged();
      credentials();
      const prior=audit.current;
      persist({pending:phaseId});
      const secrets=join(state,'cloud-'+phaseId+'.json');
      // Wrangler 增量合并密钥，主动清空已撤销的找回邮箱及通道凭据。
      const empty=Object.fromEntries(['ADMIN_RECOVERY_EMAIL','GAS_URL','GAS_SECRET','BREVO_API_KEY','BREVO_FROM','RESEND_API_KEY','RESEND_FROM'].map(k=>[k,'']));
      checkSnapshot();
      atomic(secrets,{...empty,...config});
      let out;
      try {
        out=await phase('发布 Worker 和凭据',()=>run('deploy','--no-autoconfig','--secrets-file',secrets,'--tag',phaseId));
      } finally { fs.unlinkSync(secrets) }
      const next=await liveVersion();
      required(next && next!==actual && out.includes(next),'Worker 已提交，但版本未核实，请核对控制台');
      persist({current:next,previous:prior||null,pending:null,deployedConfig:configId,previousConfig:prior?audit.deployedConfig:null});
      await phase('公网 HTTPS 探测',()=>probes(config.PUBLIC_ORIGIN));
      return display(config.PUBLIC_ORIGIN,qr);
    }
    required(audit.db && audit.db===db?.uuid,'需要本实例自己的 D1 归属回执');
    if(task==='backup') return backup(join(state,'Backups'));
    if(task==='reset') {
      required(!actual && !audit.current,'必须先成功反部署并确认没有其它写入者');
      required(audit.deployedConfig===configId,'配置已改变，不允许清空');
      return resetData(backup,async()=>{
        await unchanged();
        await run('d1','execute','DB','--remote','--file',join(root,cf,'reset.sql'),'--yes');
      });
    }
    required(actual,'没有可管理的 Worker');
    if(task==='rollback'){
      required(audit.previous,'没有上一次部署版本');
      const previousOrigin=json(credentials(audit.previousConfig)).PUBLIC_ORIGIN;
      await confirm('将回滚 '+name+' 的代码及版本绑定，保留当前 D1');
      await unchanged();
      await run('rollback',audit.previous,'--yes');
      required(await liveVersion()===audit.previous,'回滚未得到确认');
      persist({current:audit.previous,previous:actual,deployedConfig:audit.previousConfig,previousConfig:audit.deployedConfig});
      if(configId!==audit.deployedConfig) message('⚠ 请将 JEV_CONFIG 切回已恢复的版本快照 '+credentials(audit.deployedConfig),33);
      await probes(previousOrigin);
      return display(previousOrigin,qr);
    }
    required(task==='undeploy','未知操作');
    await confirm('将撤销 Worker '+name+' 和对应的在线接口，保留 D1、授权及恢复材料');
    await backup(join(state,'Backups'));
    await unchanged();
    await cfRequest(apiPath,'DELETE');
    required(!await liveVersion(),'云端删除状态未确认，保留收据');
    persist({current:null,previous:null,previousConfig:null});
    message('Worker 已移除。保留 D1 '+dbName+'，清空需独立归零入口');
  } finally {
    if(exists(candidate)) fs.unlinkSync(candidate);
  }
}
// 向导只重试无副作用的配置检查和准备。云端写入由原发布器执行一次。
async function guidedDeploy() {
  const {configure,repeat,question} = await import(pathToFileURL(join(root,'部署/配置/wizard.mjs')));
  const retry = fn => repeat(fn,question,message);
  required(tty,'双击部署向导需要交互终端，自动化请显式使用 --deploy --yes 和 JEV_CONFIG');
  await retry(sourceChecks);
  if (!windows) process.umask(0o077);
  await retry(()=>{directory(home);directory(state)});
  logFile=join(state,'run-'+phaseId+'.log');
  message('日志 '+logFile);
  await retry(()=>phase('查询官方稳定版',versions));
  const sdk=await retry(()=>phase('准备并核对锁定工具链',()=>tools(true)));
  const inspect=file=>{
    configuration=env.JEV_CONFIG=file;
    configurationChecks();
    readReceipt();
    return config;
  };
  const available=async candidate=>{
    const handle=join(state,'lease.json');
    if(exists(handle)){
      const old=json(handle);
      if(old.serving && old.root===root && old.task==='deploy') return;
    }
    await freePort(candidate);
  };
  const cloudOrigin=async id=>{
    account=id;
    const zone=await cfRequest('/workers/subdomain');
    required(zone?.subdomain,'需先开通 workers.dev 子域');
    return 'https://'+name+'.'+zone.subdomain+'.workers.dev';
  };
  await retry(async()=>{
    await configure({target,state,env,inspect,available,cloudOrigin,save:atomic,info:message});
    if(target==='cloud'){
      task='doctor';
      try { await cloud(sdk,question) }
      catch(e) {
        if (/HTTP (401|403)/.test(e.message)) delete env.CLOUDFLARE_API_TOKEN;
        throw e;
      } finally { task='wizard' }
    }
  });
  task='deploy';
  await confirm('请核对上面的服务和实例，即将部署到 '+target);
  await acquire();
  if(target==='cloud') await cloud(sdk);
  else await server(sdk);
}

async function main() {
  await parse();

  if(task==='help'){
    message('双击或 --wizard 默认部署到 server。--wizard --target cloud 部署到云端。--menu 打开操作菜单。');
    message('--target cloud|server  --check / --doctor / --prepare / --deploy / --status / --backup / --rollback / --reset / --undeploy');
    message('仅 server · --serve / --stop / --restore。静态审阅 --check 与 --plan 不联网、不写入。');
    return;
  }
  if(task==='wizard') return guidedDeploy();
  if(task==='menu'){
    required(tty,'非交互请显式传参，首次使用 --check');

    target=choose('选择运行目标',['Cloudflare Workers + D1','自托管 Node.js + SQLite'])===0?'cloud':'server';
    task=['doctor','prepare','deploy','status','backup','rollback'][choose('选择操作',['环境体检','准备依赖','部署','查询状态','备份','回滚'])];
  }
  sourceChecks();
  if(['check','plan'].includes(task)) return message('✔ 源码与清单静态检查通过，未检查线上账号及运行能力',32);
  const safe=['status','serve','doctor'].includes(task);
  if(!safe && !nonInteractive && !env.JEV_INTRO){
    required(tty,'未确认执行，使用交互终端。自动化发布需已核对目标并显式 --yes');
    while(await prompt('按回车继续，Ctrl+C 取消')!=='') { /* 不接受误触 */ }
  }
  if(tty && !nonInteractive && ['undeploy','reset','rollback'].includes(task)){
    const {question,repeat,cloudSettings}=await import(pathToFileURL(join(root,'部署/配置/wizard.mjs')));
    if(target==='cloud') await cloudSettings({env,ask:question,info:message,cloudOrigin:async id=>{
      account=id;
      await cfRequest(apiPath+'/settings','GET',null,true);
      readReceipt();
      return null;
    }});
    await repeat(()=>{
      configurationChecks();
      readReceipt();
      required(exists(receipt),'没有本机部署回执，拒绝维护');
      if(task==='reset' || (task==='undeploy' && target==='server')) requireSelector();
    },question,message);
  }else if(task!=='prepare' && task!=='stop') configurationChecks();
  if(!['stop','status','backup','reset','undeploy','serve','restore','rollback'].includes(task)) {
    await phase('查询官方稳定版',versions);
  }
  if(task==='doctor' && target==='server'){
    await phase('端口可用性',freePort);
    return;
  }
  if(task==='status') {
    await phase('HTTPS 就绪',()=>probes(config.PUBLIC_ORIGIN,target==='cloud'?undefined:ca(),1));
    return;
  }
  if(task==='doctor') return cloud(await tools(false));
  directory(home);
  if(!windows) process.umask(0o077);
  directory(state);
  logFile=join(state,'run-'+phaseId+'.log');
  message('日志 '+logFile);
  const prepared=task==='prepare'||task==='deploy';
  const sdk=target==='cloud'||prepared?await phase('核对锁定工具链',()=>tools(prepared)):{};
  if(task==='prepare') return;
  if(task!=='stop') {
    readReceipt();
    if(['rollback','reset','restore','undeploy'].includes(task)) required(exists(receipt),'没有本机部署回执，拒绝维护');
  }
  if(task!=='stop' && !nonInteractive && ['deploy','reset','rollback','restore','undeploy'].includes(task)) {
    await confirm('请核对上面的目标。操作会变更运行服务或数据');
  }
  await acquire();
  if(task==='stop') return;
  if(target==='cloud') await cloud(sdk);
  else await server(sdk);
}
for(const kind of ['SIGINT','SIGTERM','SIGHUP']) {
  process.once(kind,()=>{
    closed=true;
    process.exitCode=130;
    if(active) active.kill();
    else { release(); process.exit(130) }
  });
}
try {
  await main();
} catch(e){
  message('✖ '+(e.code||e.message)+'。若云端操作已提交，请核查回执，不自动重试写入。','1;31');
  process.exitCode=process.exitCode||1;
} finally {
  release();
}
'@
    $utf8=New-Object System.Text.UTF8Encoding($false)
    if ($Options | Where-Object {$_ -in @('--check','--plan','--help')}) {
        $OutputEncoding=$utf8
        $content | & $engine --input-type=module - @Options
        exit $LASTEXITCODE
    }
    $temp=Join-Path ([IO.Path]::GetTempPath()) ('JobsEmailVerification-'+[Guid]::NewGuid()+'.mjs')
    try {
        $stream=[IO.File]::Open($temp,'CreateNew','Write','None')
        try { $bytes=$utf8.GetBytes($content); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
        & $engine $temp @Options
        $result=$LASTEXITCODE
    } finally {
        if ($stream) { [IO.File]::Delete($temp) }
    }
    exit $result
}
# 脚本只通过此入口运行。
function Main {
    Show-JobsIntro -Options $args # 展示和确认
    Invoke-JobsDeployment -Options $args # 体检与发布
}
Main @args
