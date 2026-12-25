import { createServer } from 'node:https'
import { createSecureContext } from 'node:tls'
import { isAbsolute, extname } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { openStore } from './store.mjs'
import { handle, validate } from '../Worker/index.js'
import { purge } from '../Worker/common.js'

const options = new Set(['APP_KEYS','PUBLIC_ORIGIN','ADMIN_PASSWORD','ADMIN_RECOVERY_EMAIL','SIGNING_KEY',
  'GAS_URL','GAS_SECRET','BREVO_API_KEY','BREVO_FROM','RESEND_API_KEY','RESEND_FROM'])
const assets = new URL('../../前端/Web/',import.meta.url)
const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html'}

const ASSETS = {
  async fetch(request) {
    const name = new URL(request.url).pathname.slice(1)
    if (!/^[a-z]+\.(?:html|js|css)$/.test(name)) return new Response(null,{status:404})
    const data = await readFile(new URL(name,assets))
    return new Response(data,{headers:{'content-type':types[extname(name)] + '; charset=utf-8'}})
  }
}

function load(cloud) {
  const file = process.env.JEV_CONFIG
  if (!file || !isAbsolute(file)) throw Error('config')
  const env = JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  const extra = cloud ? [] : ['PORT','HOST','TLS_CERT','TLS_KEY','DB_PATH']
  for (const [key, value] of Object.entries(env)) {
    if (!options.has(key) && !extra.includes(key)) throw Error('field')
    if (typeof value !== 'string' && !(key === 'PORT' && Number.isInteger(value))) throw Error('value')
  }
  validate(env)
  if (cloud) return {env}
  const { TLS_KEY, TLS_CERT, DB_PATH, HOST='127.0.0.1', PORT=8443 } = env
  if (![TLS_KEY,TLS_CERT,DB_PATH].every(p => p && isAbsolute(p)) ||
      !Number.isInteger(+PORT) || +PORT < 1 || +PORT > 65535 || !HOST) throw Error('paths')
  const tls = {key:readFileSync(TLS_KEY), cert:readFileSync(TLS_CERT), minVersion:'TLSv1.2'}
  createSecureContext(tls)
  return {env, tls, host:HOST, port:Number(PORT)}
}

function serve({env, tls, host, port}, db) {
  const bindings = {...env, DB:db, ASSETS}
  // Let accepted recovery mail finish before closing SQLite on a graceful shutdown.
  const pending = new Set()
  function waitUntil(task) {
    pending.add(task)
    const release = () => pending.delete(task)
    task.then(release, release)
  }
  const server = createServer(tls, async (incoming, outgoing) => {
    try {
      // Never trust a caller-provided forwarded client IP or Host to construct a link.
      if (!incoming.url?.startsWith('/') || incoming.url.startsWith('//')) {
        outgoing.writeHead(400).end()
        return
      }
      const headers = new Headers(incoming.headers)
      headers.set('cf-connecting-ip', incoming.socket.remoteAddress)
      const init = {method:incoming.method, headers}
      if (!['GET','HEAD'].includes(incoming.method)) {
        init.body = Readable.toWeb(incoming)
        init.duplex = 'half'
      }
      const result = await handle(new Request(env.PUBLIC_ORIGIN + incoming.url, init), bindings, {waitUntil})
      outgoing.writeHead(result.status,Object.fromEntries(result.headers))
      if (result.body) await pipeline(Readable.fromWeb(result.body), outgoing)
      else outgoing.end()
    } catch {
      if (!outgoing.headersSent) outgoing.writeHead(400)
      outgoing.end()
    }
  })
  server.requestTimeout = 45000
  server.headersTimeout = 15000
  server.on('error', () => {
    console.error('HTTPS 监听失败，请检查端口占用和权限')
    process.exitCode = 1
  })
  const sweep = () => purge(db).catch(() => console.error('保留期清理失败'))
  const timer = setInterval(sweep,3600000)
  timer.unref()
  server.once('close', async () => {
    clearInterval(timer)
    await Promise.allSettled(pending)
    db.close()
  })
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => server.close())
  server.listen(port, host, () => {
    console.log('JobsEmailVerification HTTPS ready', env.PUBLIC_ORIGIN + '/admin')
    sweep()
  })
}

async function main() {
  process.umask(0o077)
  const [cmd,arg,...other] = process.argv.slice(2)
  if (other.length || ![undefined,'--check','--check-cloud','--backup','--reset'].includes(cmd) ||
      (cmd === '--reset' ? arg !== '--yes' : cmd === '--backup' ? !arg : arg !== undefined)) {
    console.error('支持 --check、--check-cloud、--backup <全新备份绝对路径>、--reset --yes')
    process.exitCode = 2
    return
  }
  const settings = load(cmd === '--check-cloud')
  if (cmd === '--check' || cmd === '--check-cloud') {
    console.log('配置结构检查通过，未连接外部服务')
    return
  }
  if (cmd && !existsSync(settings.env.DB_PATH)) throw Error('missing db')
  const db = openStore(settings.env.DB_PATH)
  if (!cmd) return serve(settings,db)
  try {
    if (cmd === '--backup') await db.backup(arg)
    else db.reset()
    console.log('数据库操作完成')
  } finally {
    db.close()
  }
}
main().catch(err => {
  console.error('操作失败。检查 JEV_CONFIG、证书、数据库、目标路径或权限。', err.code || err.name)
  process.exitCode = 1
})
