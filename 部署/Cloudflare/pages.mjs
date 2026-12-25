// 官网只从固定清单取文件，不接触任何部署密钥、实例配置或构建缓存。
import { readFileSync, writeFileSync, mkdirSync, lstatSync, realpathSync, appendFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('../../',import.meta.url))
const files = [
  'index.html','main.js','style.css','locale.js','mark.svg',
  'envelope.js','examples.js','mobile.js','harmony.js'
]
const validSha = v => /^[a-f0-9]{40}$/.test(v)
const origins = /^https:\/\/[a-z][a-z0-9-]{0,61}[a-z0-9]\.[a-z0-9-]{1,63}\.workers\.dev$/
const statuses = ['success','failure','cancelled','skipped']
async function inspect(origin, sandbox, job, sha, get) {
  if (!origin) return {origin:null,healthy:null,job}
  if (!origins.test(origin) || new URL(origin).hostname.split('.')[0].endsWith('-test')!==sandbox) {
    throw Error('公开 Worker 地址无效或实例类型不匹配')
  }
  let healthy=null, deployedSha=null
  try {
    const fetchProbe=path=>get(origin+path,{signal:AbortSignal.timeout(10000),redirect:'error'})
    const [live,ready]=await Promise.all(['/healthz','/readyz'].map(fetchProbe))
    const [l,r]=await Promise.all([live.json(),ready.json()])
    const identity = l.service==='JobsEmailVerification' && (sandbox ?
      l.sandbox===true && l.realMail===false && r.delivery==='simulated' :
      !l.sandbox && r.delivery==='configured')
    healthy=Boolean(live.ok && ready.ok && l.ok && r.ok && identity && r.database==='ready')
    if (identity && validSha(l.deployment)) deployedSha=l.deployment
  } catch { /* 临时网络失败保留未知状态。 */ }
  return {origin,healthy,job,deployedSha,current:deployedSha===sha}
}

export async function buildSite(destination,env,get=fetch) {
  const { GITHUB_SHA:sha,GITHUB_REPOSITORY:repo,GITHUB_RUN_ID:run }=env
  if (!validSha(sha) || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d+$/.test(run)) throw Error('缺少提交或运行来源')
  const job=v=>statuses.includes(v)?v:'skipped'
  const [sandbox,production]=await Promise.all([
    inspect(env.JEV_SANDBOX_ORIGIN,true,job(env.SANDBOX_RESULT),sha,get),
    inspect(env.JEV_PRODUCTION_ORIGIN,false,job(env.PRODUCTION_RESULT),sha,get)
  ])
  const meta={sha,builtAt:new Date().toISOString(),runUrl:'https://github.com/'+repo+'/actions/runs/'+run,sandbox,production}
  const sources=files.map(name=>[name,join(root,'官网',name)])
  sources.push(['openapi.json',join(root,'代码','接口契约','openapi.json')])
  // Three.js 的浏览器入口相对导入 core，两个模块和原始许可随站点同源分发。
  const three=join(root,'node_modules','three')
  for (const name of ['three.module.min.js','three.core.min.js']) {
    sources.push([name,join(three,'build',name)])
  }
  sources.push(['three.LICENSE.txt',join(three,'LICENSE')])
  const out=resolve(destination)
  mkdirSync(out)
  for(const [name,path] of sources){
    if(!lstatSync(path).isFile() || realpathSync(path)!==path) throw Error('仅接受普通文件 '+name)
    const text=readFileSync(path,'utf8')
    if(!text.trim() || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) throw Error('公开文件不合规 '+name)
    const content = ['index.html','main.js'].includes(name)
      ? text.replaceAll('https://github.com/JobsKits/JobsEmailVerification','https://github.com/'+repo) : text
    writeFileSync(join(out,name),content,{flag:'wx'})
  }
  writeFileSync(join(out,'deployment.json'),JSON.stringify(meta,null,2)+'\n',{flag:'wx'})
  for(const [key,state] of Object.entries({sandbox,production})){
    const label=key==='sandbox'?'Sandbox':'Production'
    const [value,color]=state.job==='failure'?['deploy failed','b33b2e']:!state.origin?['not configured','657188']:
      state.healthy===true?[state.current?'ready '+sha.slice(0,7):'ready','13785e']:
      state.healthy===false?['not ready','b33b2e']:['unknown','657188']
    const badge='<svg xmlns="http://www.w3.org/2000/svg" width="204" height="22" role="img" aria-label="'+label+' '+value+'"><rect width="204" height="22" rx="4" fill="#'+color+'"/><path fill="#354259" d="M0 0h90v22H0z"/><g fill="white" font-family="Verdana, sans-serif" font-size="11" text-anchor="middle"><text x="45" y="15">'+label+'</text><text x="147" y="15">'+value+'</text></g></svg>'
    writeFileSync(join(out,key+'.svg'),badge,{flag:'wx'})
  }
  if(env.GITHUB_STEP_SUMMARY) {
    const describe=s=>[s.job,s.origin||'未配置',s.healthy===null?'未知':s.healthy?'就绪':'未就绪',s.deployedSha?.slice(0,7)||'未知'].join(' | ')
    appendFileSync(env.GITHUB_STEP_SUMMARY,'| 环境 | 本次 API 发布 | 地址 | 探测 | 线上提交 |\n| --- | --- | --- | --- | --- |\n| 测试 | '+describe(sandbox)+' |\n| 正式 | '+describe(production)+' |\n')
  }
  return meta
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  await buildSite(process.argv[2],process.env)
}
