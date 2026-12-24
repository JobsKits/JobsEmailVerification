import { openStore } from '../../代码/项目代码/后端/Server/store.mjs'
import { handle } from '../../代码/项目代码/后端/Worker/index.js'
import { randomToken } from '../../代码/项目代码/后端/Worker/common.js'

export function credentials() {
  return {
    APP_KEYS:JSON.stringify({ alpha:randomToken(), beta:randomToken() }),
    SIGNING_KEY:randomToken(), ADMIN_PASSWORD:randomToken(), PUBLIC_ORIGIN:'https://verification.example',
    GAS_URL:'https://script.google.com/macros/s/mock/exec', GAS_SECRET:randomToken(),
    RESEND_API_KEY:randomToken(), RESEND_FROM:'test@example.com',
    BREVO_API_KEY:randomToken(), BREVO_FROM:'test@example.com'
  }
}

export function fixture(t) {
  const env = {...credentials(), DB:openStore(), ASSETS:{fetch:() => new Response('confirm page')}}
  t.after(() => env.DB.close())
  const calls = []
  const now = 2060010000
  const f = {
    env, calls, now, cookie:'',
    dispatch: async (_, provider, input) => {
      calls.push({provider,...input})
      return {status:'sent'}
    },
    async call(path, body, app='alpha', headers={}, method=body ? 'POST':'GET') {
      const h = { 'content-type':'application/json', cookie:f.cookie }
      if (app) {
        h['x-app-id'] = app
        h.authorization = 'Bearer ' + JSON.parse(env.APP_KEYS)[app]
      }
      const request = new Request(env.PUBLIC_ORIGIN + path, {
        method, headers:{ ...h,...headers }, body:body ? JSON.stringify(body):undefined
      })
      const raw = await handle(request,env,{deliver:f.dispatch,now:f.now})
      const data = raw.headers.get('content-type').includes('json') ? await raw.json() : await raw.text()
      return {status:raw.status, data, headers:raw.headers}
    },
    send: (args={}, key=crypto.randomUUID(), app='alpha') => f.call('/v1/email/send',
      {email:'user@example.com',purpose:'register',...args}, app, {'idempotency-key':key}),
    status: (requestId,app) => f.call('/v1/email/status?requestId='+requestId,null,app),
    verify: (requestId, code, app) => f.call('/v1/email/verify',{requestId,code},app),
    confirm: link => f.call('/v1/email/confirm',{token:link.split('#token=')[1]}, null),
    consume: (requestId,args={},app) => f.call('/v1/email/consume',
      {requestId,purpose:'register',email:'user@example.com',...args},app),
    login: async () => {
      const result = await f.call('/admin/api/login',{username:'admin',password:env.ADMIN_PASSWORD},null)
      f.cookie = result.headers.get('set-cookie')?.split(';')[0]
      return result
    },
    overview: async () => (await f.call('/admin/api/overview',null,null)).data,
    update: data => f.call('/admin/api/routing',data,null,{},'PUT')
  }
  return f
}
