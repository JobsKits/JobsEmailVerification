// Apps Script 项目只允许全新创建。发布前复查远端快照，避免覆盖已有代码。
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { pathToFileURL } from 'node:url'
import { createInterface } from 'node:readline/promises'

const folder = new URL('../../代码/项目代码/GoogleAppsScript/',import.meta.url)
const title = 'JobsEmailVerification'
function check(value, reason) {
  if (!value) throw new Error(reason)
}
function inputs() {
  const code = readFileSync(new URL('Code.gs',folder),'utf8')
  const manifest = readFileSync(new URL('appsscript.json',folder),'utf8')
  const m = JSON.parse(manifest)
  check(m.runtimeVersion==='V8' && m.webapp?.executeAs==='USER_DEPLOYING' &&
    m.webapp?.access==='ANYONE_ANONYMOUS' &&
    isDeepStrictEqual(m.oauthScopes,['https://www.googleapis.com/auth/script.send_mail']) &&
    code.includes('function doPost(') && code.includes('function checkMailAccess('),'清单、权限或入口不匹配')
  return [{name:'Code',type:'SERVER_JS',source:code},{name:'appsscript',type:'JSON',source:manifest}]
}
function matches(files,remote) {
  check(remote.files?.length === files.length && files.every(f=>{
    const actual = remote.files.find(item=>item.name===f.name && item.type===f.type)
    if (!actual?.source) return false
    if (f.type==='JSON') return isDeepStrictEqual(JSON.parse(f.source),JSON.parse(actual.source))
    return f.source.replaceAll('\r\n','\n').trim()===actual.source.replaceAll('\r\n','\n').trim()
  }),'目标内容和本地不一致，停止。请在编辑器核对项目。')
}

export async function publish({mode,token,project,transport=fetch,confirm,log=console.log}) {
  check(['--check','--create','--publish'].includes(mode),'请选择 --check、--create 或 --publish')
  const files=inputs()
  if(mode==='--check') return log('脚本、运行时和最小邮件权限检查通过，未访问 Google')
  check(token && /^\S+$/.test(token),'缺少临时 JEV_GOOGLE_ACCESS_TOKEN')
  const idOk=id=>typeof id==='string' && /^[\w-]{8,256}$/.test(id)
  async function api(path, method='GET', input) {
    const response=await transport('https://script.googleapis.com/v1/projects'+path,{
      method,redirect:'error',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:input && JSON.stringify(input)
    })
    check(response.ok,'Google API 返回 HTTP '+response.status+'，核对账户、权限与项目记录')
    return response.json()
  }

  if(mode==='--create') {
    check(!project,'已有项目编号。不会覆盖现有脚本。')
    check(await confirm('即将在当前授权账号中新建独立脚本并上传两个源文件'),'已取消')
    const {scriptId}=await api('','POST',{title})
    check(idOk(scriptId),'新项目编号无法核对，请进入脚本编辑器查验')
    log('新项目已创建，编辑器 https://script.google.com/home/projects/'+scriptId+'/edit')
    await api('/'+scriptId+'/content','PUT',{files})
    matches(files,await api('/'+scriptId+'/content'))
    log('源码回读一致。设置 GAS_SECRET 并运行 checkMailAccess 后再执行 --publish。')
    return
  }
  check(idOk(project),'请设置本次新项目的 JEV_GAS_SCRIPT_ID')
  const base='/'+project
  matches(files,await api(base+'/content'))
  check(await confirm('将发布项目 '+project+' 为匿名可访问、以本人身份运行的 Web 应用。请确认已设置脚本密钥并完成发信授权'),'已取消')
  const {versionNumber}=await api(base+'/versions','POST',{description:title})
  check(Number.isSafeInteger(versionNumber) && versionNumber>0,'版本编号无效')
  matches(files,await api(base+'/content?versionNumber='+versionNumber))
  const result=await api(base+'/deployments','POST',{versionNumber,manifestFileName:'appsscript',description:title})
  const web=result.entryPoints?.find(p=>p.webApp)?.webApp
  check(result.deploymentConfig?.versionNumber===versionNumber &&
    web?.entryPointConfig?.access==='ANYONE_ANONYMOUS' && web.entryPointConfig.executeAs==='USER_DEPLOYING' &&
    /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(web.url),
    '部署回执未核实。请到管理部署检查，勿直接重复发布')
  log('已核实版本 '+versionNumber+'。从编辑器的管理部署复制对应 /exec 地址至外置配置的 GAS_URL。')
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const confirm=async text=>{
    if(!process.stdin.isTTY || !process.stdout.isTTY) return false
    const ui=createInterface({input:process.stdin,output:process.stdout})
    const prompt=text+'，输入 YES 继续，其他输入退出 '
    try { return await ui.question(process.env.NO_COLOR ? prompt : '\x1b[1;31m'+prompt+'\x1b[0m')==='YES' }
    finally { ui.close() }
  }
  publish({mode:process.argv[2],token:process.env.JEV_GOOGLE_ACCESS_TOKEN,
    project:process.env.JEV_GAS_SCRIPT_ID,confirm}).catch(err=>{
    console.error(err.message.startsWith('Google API') || /^[\u4e00-\u9fa5]/.test(err.message) ?
      err.message:'操作未确认，请核对网络、授权与编辑器内的结果。')
    process.exitCode=1
  })
}
