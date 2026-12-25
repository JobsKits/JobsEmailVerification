// 独立的无发信入口。联调结果不能用作真实邮箱归属证明。
import { handle } from '../../代码/项目代码/后端/Worker/index.js'
import { appKeys, purge } from '../../代码/项目代码/后端/Worker/common.js'
import { message } from '../../代码/项目代码/后端/Mail/Message.js'

const client = 'JobsEmailVerificationTest'
const mark = 'X-JEV-Sandbox'
const allowed = new Set(['/verify', '/verify.js', '/console.css', '/locale.js', '/healthz', '/readyz'])
const productionOnly = ['ADMIN_RECOVERY_EMAIL','GAS_URL','GAS_SECRET','BREVO_API_KEY','BREVO_FROM','RESEND_API_KEY','RESEND_FROM']
const originPattern = /^https:\/\/[a-z][a-z0-9-]{0,56}-test\.[a-z0-9][a-z0-9-]{0,62}\.workers\.dev$/

function failure(code, status = 403) {
  return Response.json({error:{code}}, {status,headers:{[mark]:'no-mail','cache-control':'no-store'}})
}

export function sandboxOnly(env) {
  try {
    const keys = Object.keys(appKeys(env))
    return keys.length === 1 && keys[0] === client && originPattern.test(env.PUBLIC_ORIGIN) &&
      !productionOnly.some(key => key in env)
  } catch {
    return false
  }
}

function allowSite(request, env, headers) {
  const origin = request.headers.get('origin')
  headers.set('Vary', 'Origin')
  headers.delete('Access-Control-Allow-Origin')
  if (origin === 'https://jobskits.github.io' ||
      (origin && origin === env.JEV_SITE_ORIGIN && /^https:\/\/[a-z0-9][a-z0-9-]{0,38}\.github\.io$/.test(origin))) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Expose-Headers', mark)
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.origin !== env.PUBLIC_ORIGIN || !sandboxOnly(env)) return failure('sandbox_only',503)
    const path = url.pathname
    if (!path.startsWith('/v1/email/') && !allowed.has(path)) return failure('not_found',404)

    // 路由沿用主服务的额度、幂等与锁定策略。仅在内存中标记通道，投递始终由下方回调截获。
    const bindings = {
      DB:env.DB, ASSETS:env.ASSETS, PUBLIC_ORIGIN:env.PUBLIC_ORIGIN, APP_KEYS:env.APP_KEYS,
      SIGNING_KEY:env.SIGNING_KEY, ADMIN_PASSWORD:env.ADMIN_PASSWORD, JEV_COMMIT:env.JEV_COMMIT,
      GAS_URL:'https://script.google.com/macros/s/no_mail_sandbox/exec', GAS_SECRET:'x'.repeat(42)
    }
    let letter, denied = false
    const result = await handle(request, bindings, {
      async deliver(_env, _channel, input) {
        if (input.app !== client || !/^[a-zA-Z0-9._+-]+@example\.com$/.test(input.to) ||
            !message(input, env.PUBLIC_ORIGIN)) {
          denied = true
          return {status:'rejected'}
        }
        letter = input
        return {status:'sent'}
      }
    })
    if (denied) return failure('sandbox_example_com_only',422)
    const headers = new Headers(result.headers)
    headers.set(mark,'no-mail')
    // 每次请求独立保存模拟投递内容。只有首次创建时的鉴权请求会收到它。
    if (path === '/v1/email/send' && result.status === 202 && letter) {
      if (letter.code) headers.set('X-JEV-Sandbox-Code',letter.code)
      if (letter.link) headers.set('X-JEV-Sandbox-Link',letter.link)
    }
    if (request.method === 'GET' && (path === '/healthz' || path === '/readyz')) {
      allowSite(request, env, headers)
      if (result.ok) {
        const detail = await result.json()
        return Response.json({...detail, deployment:env.JEV_COMMIT, sandbox:true, delivery:'simulated', realMail:false}, {headers})
      }
    }
    return new Response(result.body, {status:result.status,headers})
  },
  scheduled(_event, env, ctx) {
    if (sandboxOnly(env)) ctx.waitUntil(purge(env.DB))
  }
}
