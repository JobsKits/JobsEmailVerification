import { dispatch } from './routing.js'
import { requireThat, Problem, otp, randomToken, day, iso, sql, record, slug, uuid, mailbox, throttle } from './common.js'

const lifetime = 300
const matchesId = id => typeof id === 'string' && uuid.test(id)
const validPurpose = value => typeof value === 'string' && slug.test(value)
// Keep local parts exact for proof of ownership. Fold case only for abuse prevention.
const addressTag = (ctx, email) => ctx.tag('address', ctx.app, email)

function state(row, now) {
  if (row.expires <= now && ['sending','pending','verified'].includes(row.state)) return 'expired'
  return row.state
}

function view(row, now) {
  return {
    requestId: row.id, purpose: row.purpose, method: row.method,
    status: state(row, now), expiresAt: iso(row.expires)
  }
}

async function find(ctx, id) {
  requireThat(matchesId(id))
  const row = await sql(ctx.db, 'SELECT * FROM challenges WHERE app=? AND id=?', ctx.app, id).first()
  requireThat(row, 404, 'not_found')
  return row
}

function responseForSend(row, now) {
  requireThat(row.state !== 'failed', 503, 'delivery_failed')
  return Response.json(view(row, now), {status:202})
}

async function send(ctx, body) {
  const { db, tag, now, app, env, request } = ctx
  const { purpose, method = 'both' } = body
  const to = mailbox(body.email)
  const key = request.headers.get('idempotency-key')
  requireThat(key && /^[a-zA-Z0-9:_-]{8,128}$/.test(key), 400, 'invalid_idempotency_key')
  requireThat(validPurpose(purpose) && ['code','link','both'].includes(method))
  const idem = await tag('idem', app, key)
  const address = await addressTag(ctx, to)
  const rateTag = await tag('rate', to.toLowerCase())
  const getExisting = () => sql(db, 'SELECT * FROM challenges WHERE app=? AND idem=?', app, idem).first()
  const replay = row => {
    requireThat(row.address_tag === address && row.purpose === purpose && row.method === method,
      409, 'idempotency_conflict')
    return responseForSend(row, now)
  }
  const existing = await getExisting()
  if (existing) return replay(existing)

  await throttle(ctx, ['send', app], 60)
  const id = crypto.randomUUID()
  const code = method === 'link' ? null : otp()
  const secret = method === 'code' ? null : randomToken()
  const link = secret && env.PUBLIC_ORIGIN + '/verify#token=' + id + '.' + secret
  const expiry = now + lifetime
  const midnight = day(now) * 86400
  // A single conditional insert serializes concurrent retries and quota checks on D1.
  const row = await sql(db, `INSERT INTO challenges
    (id, app, purpose, address_tag, throttle_tag, method, idem, code_tag, link_tag, state, created, expires)
    SELECT ?,?,?,?,?,?,?,?,?,'sending',?,?
    WHERE NOT EXISTS (SELECT 1 FROM challenges WHERE app=? AND throttle_tag=? AND created>?)
    AND (SELECT COUNT(*) FROM challenges WHERE app=? AND throttle_tag=? AND created>=?) < 5
    AND (SELECT COUNT(*) FROM challenges WHERE throttle_tag=? AND created>=?) < 15
    ON CONFLICT(app,idem) DO NOTHING RETURNING *`,
    id, app, purpose, address, rateTag, method, idem, code && await tag('code', id, code),
    secret && await tag('link', id, secret), now, expiry,
    app, rateTag, now-60, app, rateTag, midnight, rateTag, midnight).first()
  if (!row) {
    const race = await getExisting()
    if (race) return replay(race)
    const recent = await sql(db, `SELECT MAX(CASE WHEN app=? THEN created END) AS last,
      COUNT(CASE WHEN app=? AND created>=? THEN 1 END) AS local_count,
      COUNT(CASE WHEN created>=? THEN 1 END) AS total_count FROM challenges
      WHERE throttle_tag=? AND created>=?`, app,app,midnight,midnight,rateTag,midnight-60).first()
    const reset = recent.local_count >= 5 || recent.total_count >= 15 ? midnight+86400-now : 0
    throw new Problem(429, 'rate_limited', Math.max(1, reset, (recent.last || 0)+60-now))
  }

  const reason = await dispatch(ctx, {id, to, app, purpose, code, link, expiresAt:iso(expiry)})
  if (reason !== 'sent' && reason !== 'unknown') {
    await sql(db, "UPDATE challenges SET state='failed',code_tag=NULL,link_tag=NULL WHERE id=?", id).run()
    await record(ctx, 'send', 'failed', id)
    throw new Problem(503, 'delivery_failed')
  }

  const results = await db.batch([
    sql(db, `UPDATE challenges SET state='superseded',code_tag=NULL,link_tag=NULL
      WHERE app=? AND address_tag=? AND purpose=? AND created<? AND state IN ('sending','pending','verified')`,
      app, address, purpose, now),
    sql(db, "UPDATE challenges SET state='pending' WHERE id=? AND state='sending'", id),
    sql(db, 'SELECT * FROM challenges WHERE id=?', id)
  ])
  return responseForSend(results[2].results[0], now)
}

async function confirm(ctx, token) {
  requireThat(typeof token === 'string')
  const [id, secret, extra] = token.split('.')
  requireThat(matchesId(id) && secret?.length === 43 && /^[a-zA-Z0-9_-]+$/.test(secret) && extra === undefined)
  await throttle(ctx, ['confirm',ctx.ip], 120)
  const proof = await ctx.tag('link', id, secret)
  const row = await sql(ctx.db, `UPDATE challenges SET state='verified',verified=?,code_tag=NULL,link_tag=NULL
    WHERE id=? AND state='pending' AND expires>? AND link_tag=? RETURNING app`,
    ctx.now, id, ctx.now, proof).first()
  requireThat(row, 410, 'invalid_or_expired')
  ctx.app = row.app
  await record(ctx, 'verify', 'verified', id)
  return Response.json({status:'verified'})
}

async function verify(ctx, body) {
  const { requestId:id, code } = body
  requireThat(matchesId(id) && typeof code === 'string' && /^\d{6}$/.test(code))
  const proof = await ctx.tag('code', id, code)
  const row = await sql(ctx.db, `UPDATE challenges SET
    attempts=attempts+(code_tag<>?),
    state=CASE WHEN code_tag=? THEN 'verified' WHEN attempts>=4 THEN 'locked' ELSE 'pending' END,
    verified=CASE WHEN code_tag=? THEN ? ELSE NULL END,
    link_tag=CASE WHEN code_tag=? OR attempts>=4 THEN NULL ELSE link_tag END,
    code_tag=CASE WHEN code_tag=? OR attempts>=4 THEN NULL ELSE code_tag END
    WHERE id=? AND app=? AND state='pending' AND code_tag IS NOT NULL AND expires>?
    RETURNING *`, proof,proof,proof,ctx.now,proof,proof,id,ctx.app,ctx.now).first()
  if (!row) {
    const current = await find(ctx, id)
    const expired = state(current, ctx.now) === 'expired'
    throw new Problem(expired ? 410 : 409, expired ? 'expired' : 'not_pending')
  }
  if (row.state === 'locked') {
    await record(ctx, 'verify', 'locked', id)
    throw new Problem(423, 'locked')
  }
  requireThat(row.state === 'verified', 422, 'invalid_code')
  await record(ctx, 'verify', 'verified', id)
  return Response.json(view(row, ctx.now))
}

async function consume(ctx, body) {
  const {requestId:id, purpose} = body
  requireThat(matchesId(id) && validPurpose(purpose))
  const address = await addressTag(ctx, mailbox(body.email))
  const row = await sql(ctx.db, `UPDATE challenges SET state='consumed',consumed=?
    WHERE id=? AND app=? AND purpose=? AND address_tag=? AND state='verified' AND expires>?
    RETURNING *`, ctx.now,id,ctx.app,purpose,address,ctx.now).first()
  requireThat(row, 409, 'not_consumable')
  await record(ctx, 'consume', 'consumed', id)
  return Response.json(view(row, ctx.now))
}

export async function email(ctx, action, body, url) {
  switch (action) {
    case 'send': return send(ctx, body)
    case 'verify': return verify(ctx, body)
    case 'confirm': return confirm(ctx, body.token)
    case 'consume': return consume(ctx, body)
    case 'status': return Response.json(view(await find(ctx, url.searchParams.get('requestId')), ctx.now))
  }
}
