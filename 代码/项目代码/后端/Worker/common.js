const text = new TextEncoder()
export const channels = ['gmail', 'brevo', 'resend']
export const slug = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/
export const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/
export const iso = seconds => new Date(seconds * 1000).toISOString()
export const seconds = () => Math.floor(Date.now() / 1000)
export const day = now => Math.floor(now / 86400)
export const sql = (db, query, ...args) => args.length
  ? db.prepare(query).bind(...args)
  : db.prepare(query)

export class Problem extends Error {
  constructor(status, code, retry) {
    super(code)
    this.status = status
    this.code = code
    this.retry = retry
  }
}

export function requireThat(condition, status = 400, code = 'invalid_request', retry) {
  if (!condition) throw new Problem(status, code, retry)
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').slice(0, 43)
}

export function otp() {
  const n = new Uint32Array(1)
  // Reject the incomplete last bucket to keep all six-digit strings equally likely.
  do { crypto.getRandomValues(n) } while (n[0] >= 4294000000)
  return String(n[0] % 1000000).padStart(6, '0')
}

export function signer(secret) {
  const key = crypto.subtle.importKey('raw', text.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return async (...fields) => {
    const buffer = await crypto.subtle.sign('HMAC', await key, text.encode(JSON.stringify(fields)))
    return Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('')
  }
}

export function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  let diff = a.length ^ b.length
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

export function appKeys(env) {
  const keys = JSON.parse(env.APP_KEYS)
  const valid = (v, len) => typeof v === 'string' && v.length >= len && v.length <= 512 && !/\s/.test(v)
  const origin = new URL(env.PUBLIC_ORIGIN)
  if (origin.protocol !== 'https:' || origin.origin !== env.PUBLIC_ORIGIN ||
      !valid(env.SIGNING_KEY, 32) || !valid(env.ADMIN_PASSWORD, 20) ||
      !keys || Array.isArray(keys) || typeof keys !== 'object' ||
      !Object.keys(keys).length || Object.keys(keys).length > 100 ||
      !Object.entries(keys).every(([app, key]) => slug.test(app) && valid(key, 32))) {
    throw new Error('Invalid instance settings')
  }
  const all = [env.ADMIN_PASSWORD, env.SIGNING_KEY, ...Object.values(keys)]
  if (new Set(all).size !== all.length) throw new Error('Credentials must be independent')
  for (const key of [env.GAS_SECRET, env.BREVO_API_KEY, env.RESEND_API_KEY]) {
    if (key && all.includes(key)) throw new Error('Provider credentials must be independent')
  }
  return keys
}

export function mailbox(input) {
  requireThat(typeof input === 'string' && input.length <= 254)
  const [local, domain, extra] = input.trim().split('@')
  requireThat(extra === undefined && domain && local.length <= 64 &&
    /^[a-zA-Z0-9_+%-]+(?:\.[a-zA-Z0-9_+%-]+)*$/.test(local) &&
    domain.includes('.') && domain.split('.').every(label =>
      /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label)))
  return local + '@' + domain.toLowerCase()
}

export async function readBody(request) {
  requireThat(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json',
    415, 'json_required')
  const max = 8192
  requireThat(Number(request.headers.get('content-length') || 0) <= max, 413, 'too_large')
  const reader = request.body?.getReader()
  requireThat(reader)
  const bytes = new Uint8Array(max)
  let length = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    if (length + value.length > max) {
      await reader.cancel()
      throw new Problem(413, 'too_large')
    }
    bytes.set(value, length)
    length += value.length
  }
  let body
  try {
    body = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, length)))
  } catch {
    throw new Problem(400, 'invalid_json')
  }
  requireThat(body && typeof body === 'object' && !Array.isArray(body))
  return body
}

export async function throttle(ctx, name, limit, period = 60) {
  const { db, tag, now } = ctx
  const bucket = await tag('limit', name, Math.floor(now / period))
  const slot = await sql(db, `INSERT INTO throttles VALUES(?,1,?)
    ON CONFLICT(bucket) DO UPDATE SET hits = hits + 1 WHERE hits < ?
    RETURNING hits`, bucket, now + period, limit).first()
  requireThat(slot, 429, 'rate_limited', period - now % period)
}

export const event = ({db, now, app}, type, result, id = null, channel = null) =>
  sql(db, 'INSERT INTO events(at,app,channel,type,result,request_id) VALUES (?,?,?,?,?,?)',
    now, app || null, channel, type, result, id)

// A telemetry failure must never invalidate a delivered challenge or a committed claim.
export async function record(ctx, type, result, id, channel) {
  try {
    await event(ctx, type, result, id, channel).run()
  } catch {
    console.warn('verification_event_unavailable', type)
  }
}

export async function purge(db, now = seconds()) {
  // Bound each sweep to keep the scheduler within the D1 write budget.
  await db.batch([['challenges','created',86400], ['sessions','expires',0], ['admin_recovery','expires',0],
    ['throttles','expires',0], ['events','at',7 * 86400]].map(([table, field, age]) =>
    sql(db, `DELETE FROM ${table} WHERE rowid IN
      (SELECT rowid FROM ${table} WHERE ${field} <= ? LIMIT 2000)`, now - age)))
}
