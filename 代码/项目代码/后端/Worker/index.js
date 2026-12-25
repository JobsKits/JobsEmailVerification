import { appKeys, channels, equal, Problem, purge, readBody, requireThat, seconds, signer, throttle } from './common.js'
import { routing, candidates } from './routing.js'
import { mailbox } from '../Mail/Message.js'
import { configured } from '../Mail/index.js'
import { email } from './verification.js'
import { admin } from './admin.js'

const methods = new Map(Object.entries({
  '/v1/email/send':'POST', '/v1/email/status':'GET', '/v1/email/verify':'POST',
  '/v1/email/consume':'POST', '/v1/email/confirm':'POST',
  '/admin/api/recovery-hint':'GET',
  '/admin/api/forgot':'POST', '/admin/api/reset-password':'POST',
  '/admin/api/login':'POST', '/admin/api/logout':'POST',
  '/admin/api/overview':'GET', '/admin/api/routing':'PUT'
}))

const files = new Map(Object.entries({
  '/':'admin.html', '/admin':'admin.html', '/verify':'verify.html',
  '/console.css':'console.css', '/locale.js':'locale.js',
  '/admin.js':'admin.js', '/verify.js':'verify.js'
}))

export function validate(env) {
  const keys = appKeys(env)
  if (env.ADMIN_RECOVERY_EMAIL !== undefined && env.ADMIN_RECOVERY_EMAIL !== '' &&
      !mailbox(env.ADMIN_RECOVERY_EMAIL)) throw new Error('Invalid recovery mailbox')
  if (!channels.some(id => configured(env, id))) throw new Error('No mail channel')
  return keys
}

function headers(response) {
  const h = new Headers(response.headers)
  h.set('cache-control', 'no-store')
  h.set('content-security-policy', "default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
  h.set('referrer-policy', 'no-referrer')
  h.set('x-content-type-options', 'nosniff')
  h.set('x-frame-options', 'DENY')
  h.set('strict-transport-security','max-age=31536000')
  return new Response(response.body, {status:response.status,headers:h})
}

async function route(ctx) {
  const {request, env} = ctx
  const url = new URL(request.url)
  const path = url.pathname
  const get = request.method === 'GET'
  // 只有公开探针允许官网跨源读取，管理和业务接口仍沿用原来的同源检查。
  const probeHeaders = { Vary:'Origin' }
  const site = env.JEV_SITE_ORIGIN || 'https://jobskits.github.io'
  if (request.headers.get('origin') === site && /^https:\/\/[a-z0-9][a-z0-9-]{0,38}\.github\.io$/.test(site)) {
    probeHeaders['Access-Control-Allow-Origin'] = site
  }
  if (path === '/healthz' && get) {
    return Response.json({ok:true,service:'JobsEmailVerification',version:'1.0.0',
      deployment:env.JEV_COMMIT || undefined},{headers:probeHeaders})
  }
  if (get && files.has(path)) {
    return env.ASSETS.fetch(new Request(new URL('/' + files.get(path), url)))
  }
  try {
    ctx.keys = validate(env)
  } catch {
    throw new Problem(503, 'configuration_required')
  }
  if (path === '/readyz' && get) {
    const config = await routing(ctx)
    const ready = candidates(config).length > 0
    return Response.json({ok:ready,database:'ready',delivery:ready ? 'configured':'unavailable'},
      {status:ready ? 200 : 503,headers:probeHeaders})
  }
  requireThat(methods.has(path), 404, 'not_found')
  requireThat(methods.get(path) === request.method, 405, 'method_not_allowed')
  const origin = request.headers.get('origin')
  requireThat(!origin || origin === env.PUBLIC_ORIGIN, 403, 'origin_denied')
  ctx.tag = signer(env.SIGNING_KEY)
  const action = path.split('/').at(-1)
  const management = path.startsWith('/admin/')
  if (!management && action !== 'confirm') {
    const app = request.headers.get('x-app-id')
    const auth = request.headers.get('authorization')
    requireThat(app && Object.hasOwn(ctx.keys, app) && equal('Bearer ' + ctx.keys[app], auth),
      401, 'unauthorized')
    ctx.app = app
    await throttle(ctx, ['api',app], 600)
  }
  const body = get ? null : await readBody(request)
  return management ? admin(ctx, action, body) : email(ctx, action, body, url)
}

export async function handle(request, env, options = {}) {
  try {
    return headers(await route({
      request, env, db:env.DB, now:seconds(),
      ip:request.headers.get('cf-connecting-ip') || 'unknown', ...options
    }))
  } catch (err) {
    const fail = err instanceof Problem ? err : new Problem(503,'service_unavailable')
    if (err !== fail) console.error('verification_service_unavailable', err?.name)
    const extra = fail.retry ? {'retry-after':String(fail.retry)} : {}
    return headers(Response.json({error:{code:fail.code, message:fail.code.replaceAll('_',' ')}},
      {status:fail.status, headers:extra}))
  }
}

export default {
  fetch(request, env, execution) {
    return handle(request, env, {waitUntil: task => execution.waitUntil(task)})
  },
  scheduled(_event, env, execution) { execution.waitUntil(purge(env.DB)) }
}
