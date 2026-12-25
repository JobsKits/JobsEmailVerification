// Generate unique credentials outside the source tree. Never log the result.
import { closeSync, writeFileSync, openSync, realpathSync, statSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { dirname, join, relative, isAbsolute, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
const secret = () => randomBytes(32).toString('base64url')
const [target,path,origin,...apps] = process.argv.slice(2)

function create() {
  if (!['cloud','server'].includes(target) || !path || !isAbsolute(path) ||
      !path.endsWith('.json') || !origin?.startsWith('https://') || new URL(origin).origin !== origin ||
      !apps.length || apps.length > 100 || apps.some(id=>!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id)) ||
      new Set(apps).size !== apps.length) throw Error('invalid arguments')
  const parent = realpathSync(dirname(path))
  const project = realpathSync(fileURLToPath(new URL('../../',import.meta.url)))
  const rel = relative(project,parent)
  if (!isAbsolute(rel) && rel !== '..' && !rel.startsWith('..'+sep)) throw Error('inside project')
  const config = {
    PUBLIC_ORIGIN:origin, APP_KEYS:JSON.stringify(Object.fromEntries(apps.map(id=>[id,secret()]))),
    ADMIN_PASSWORD:secret(), ADMIN_RECOVERY_EMAIL:'', SIGNING_KEY:secret(), GAS_SECRET:secret(), GAS_URL:''
  }
  if (target === 'server') {
    Object.assign(config,{DB_PATH:join(parent,'jev.sqlite'), TLS_CERT:join(parent,'server.crt'),
      TLS_KEY:join(parent,'server.key'),HOST:'127.0.0.1',PORT:8443})
  }
  const file=openSync(path,'wx',0o600)
  try { writeFileSync(file, JSON.stringify(config,null,2)+'\n') } finally { closeSync(file) }
  if (process.platform !== 'win32' && (statSync(path).mode & 0o077)) throw Error('permissions')
  console.log('已在指定位置创建配置，未发信、未部署。请绑定 GAS_SECRET 并填写 GAS_URL。')
  console.log('如需通过邮件找回总控密码，请在私有配置中填写 ADMIN_RECOVERY_EMAIL，留空关闭找回。')
  if (process.platform === 'win32') console.log('请将文件 ACL 限制为当前部署账户。')
}

try { create() } catch (err) {
  console.error('未完成。请检查外置私有目录、必填参数和写入权限。不会覆盖已有文件。',err.code || '')
  console.error('用法  node 部署/配置/init.mjs cloud|server <工程外新文件绝对路径.json> <HTTPS原点> <业务编号> [其他编号...]')
  process.exitCode=1
}
