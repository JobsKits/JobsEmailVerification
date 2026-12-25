import { equal, iso, otp, randomToken, requireThat, sql, throttle, uuid } from './common.js'
import { mailbox } from '../Mail/Message.js'
import { dispatch } from './routing.js'

const lifetime = 300
const encode = value => new TextEncoder().encode(value)

// Only the configured address can be hinted. Hide at least one character, even for short names.
export function recoveryHint(address) {
  if (!mailbox(address)) return null
  const [name, domain] = address.split('@')
  const visible = Math.min(3, name.length - 1)
  const hint = name.slice(0, visible) + '*'.repeat(name.length - visible) + '@' + domain
  return hint === address ? null : hint
}

export async function credential(db) {
  const account = await sql(db, 'SELECT salt,digest FROM admin_credential WHERE singleton=1').first()
  // A missing row must never reactivate the initial password.
  requireThat(account, 503, 'configuration_required')
  return account
}

async function digest(ctx, salt, password) {
  const key = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({
    name:'PBKDF2', salt:encode(salt), iterations:100000, hash:'SHA-256'
  }, key, 256)
  // The database alone does not contain the signing key used as a pepper.
  return ctx.tag('admin-password-v1', salt, Array.from(new Uint8Array(bits)))
}

export async function matches(ctx, account, password) {
  if (typeof password !== 'string' || password.length > 512) return false
  if (account.salt === '' && account.digest === null) return equal(ctx.env.ADMIN_PASSWORD, password)
  return equal(account.digest, await digest(ctx, account.salt, password))
}

const codeTag = (ctx, id, code) => ctx.tag('admin-recovery-v1',
  ctx.env.ADMIN_RECOVERY_EMAIL, ctx.env.ADMIN_PASSWORD, id, code)

async function issue(ctx, id, supplied) {
  const { db, now, env } = ctx
  const to = env.ADMIN_RECOVERY_EMAIL
  if (!equal(to.toLowerCase(), supplied.toLowerCase())) return
  const code = otp()
  const expires = now + lifetime
  const tag = await codeTag(ctx, id, code)
  // Atomic sliding cooldown across devices. An older pending code stays bound to its own form.
  const slot = await sql(db, `INSERT INTO admin_recovery(id,code_tag,expires)
    SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM admin_recovery WHERE expires>?)
    RETURNING id`, id, tag, expires, expires-60).first()
  if (!slot) return
  try {
    await throttle(ctx, ['recovery-mail'], 6, 3600)
    const result = await dispatch(ctx, {
      id, to, app:'JobsEmailVerification', purpose:'admin-password-reset',
      code, link:null, expiresAt:iso(expires), adminRecovery:true
    })
    if (['sent','unknown'].includes(result)) return
  } catch {
    // No address, request body, provider exception or credential in logs.
  }
  await sql(db, 'DELETE FROM admin_recovery WHERE id=?', id).run()
}

export async function forgot(ctx, body) {
  requireThat(ctx.env.ADMIN_RECOVERY_EMAIL, 503, 'recovery_unavailable')
  await throttle(ctx, ['forgot',ctx.ip], 6, 900)
  requireThat(mailbox(body.email))
  const requestId = crypto.randomUUID()
  // Keep network latency and delivery status out of the response, even for a non-match.
  const work = issue(ctx, requestId, body.email).catch(() => console.warn('recovery_unavailable'))
  if (ctx.waitUntil) ctx.waitUntil(work)
  else await work
  return Response.json({requestId}, {status:202})
}

export async function resetPassword(ctx, body) {
  const { db, now, env } = ctx
  requireThat(env.ADMIN_RECOVERY_EMAIL, 503, 'recovery_unavailable')
  await throttle(ctx, ['reset-password',ctx.ip], 20, 300)
  const {requestId, code, password} = body
  requireThat(typeof requestId === 'string' && uuid.test(requestId) &&
    typeof code === 'string' && /^\d{6}$/.test(code), 401, 'invalid_reset')
  requireThat(typeof password === 'string' && password.trim() && password.length >= 16 &&
    password.length <= 128, 400, 'invalid_password')
  const tag = await codeTag(ctx, requestId, code)
  const attempt = await sql(db, `UPDATE admin_recovery SET attempts=attempts+1
    WHERE id=? AND expires>? AND attempts<5 RETURNING code_tag`, requestId, now).first()
  requireThat(attempt && equal(attempt.code_tag, tag), 401, 'invalid_reset')
  const current = await credential(db)
  requireThat(!equal(password, env.ADMIN_PASSWORD) && !await matches(ctx, current, password),
    400, 'invalid_password')
  const salt = randomToken()
  const next = await digest(ctx, salt, password)
  // The new random salt gates every side effect in this one transaction. Only one reset wins.
  const won = 'EXISTS (SELECT 1 FROM admin_credential WHERE singleton=1 AND salt=?)'
  const [changed] = await db.batch([
    sql(db, `UPDATE admin_credential SET salt=?, digest=? WHERE singleton=1 AND salt=? AND
      EXISTS (SELECT 1 FROM admin_recovery WHERE id=? AND expires>? AND code_tag=?)
      RETURNING singleton`, salt, next, current.salt, requestId, now, tag),
    sql(db, 'DELETE FROM admin_recovery WHERE ' + won, salt),
    sql(db, 'DELETE FROM sessions WHERE ' + won, salt),
    sql(db, "INSERT INTO events(at,type,result) SELECT ?, 'password_reset', 'updated' WHERE " + won,
      now, salt)
  ])
  requireThat(changed.results.length, 401, 'invalid_reset')
}
