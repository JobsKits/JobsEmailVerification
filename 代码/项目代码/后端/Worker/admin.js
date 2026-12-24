import { sql, requireThat, randomToken, day, iso, throttle, equal } from './common.js'
import { routing, updateRouting } from './routing.js'

const cookieName = '__Host-jev'
const lifetime = 3600
const cookie = (value, age) => ({
  'set-cookie': cookieName + '=' + value + '; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age=' + age
})

async function overview(ctx) {
  const [policy, counts, events] = await Promise.all([
    routing(ctx),
    sql(ctx.db, `SELECT app,COUNT(*) AS requests,COUNT(verified) AS verified FROM challenges
      WHERE created>=? GROUP BY app`, day(ctx.now) * 86400).all(),
    sql(ctx.db, `SELECT at,app,channel,type,result,request_id AS requestId FROM events
      ORDER BY seq DESC LIMIT 100`).all()
  ])
  const apps = Object.keys(ctx.keys).sort().map(id => {
    const count = counts.results.find(r => r.app === id)
    return { id, requests: count?.requests ?? 0, verified: count?.verified ?? 0 }
  })
  return { ...policy, apps, events: events.results.map(e => ({ ...e, at: iso(e.at) })), now: iso(ctx.now) }
}

export async function admin(ctx, path, body) {
  const { request, env, db, now, tag } = ctx
  const sessionTag = value => tag('session', env.ADMIN_PASSWORD, value)
  const raw = request.headers.get('cookie')?.split(';').map(v => v.trim())
    .find(v => v.startsWith(cookieName + '='))?.slice(cookieName.length + 1)
  const old = await sessionTag(raw || '')
  if (path === 'login') {
    await throttle(ctx, ['login',ctx.ip], 8, 300)
    requireThat(body.username === 'admin' && equal(env.ADMIN_PASSWORD, body.password),
      401, 'unauthorized')
    const token = randomToken()
    await db.batch([
      sql(db, 'DELETE FROM sessions WHERE tag=?', old),
      sql(db, 'INSERT INTO sessions(tag,expires) VALUES (?,?)', await sessionTag(token), now+lifetime)
    ])
    return Response.json({ok:true}, {headers:cookie(token, lifetime)})
  }
  const found = raw && await sql(db, 'SELECT 1 FROM sessions WHERE tag=? AND expires>?', old, now).first()
  requireThat(found, 401, 'unauthorized')
  if (path === 'logout') {
    await sql(db, 'DELETE FROM sessions WHERE tag=?', old).run()
    return Response.json({ok:true}, {headers:cookie('', 0)})
  }
  if (path === 'routing') await updateRouting(ctx, body)
  return Response.json(await overview(ctx))
}
