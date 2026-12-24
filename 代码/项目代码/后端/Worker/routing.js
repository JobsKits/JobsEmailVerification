import { channels, sql, day, record, requireThat, iso } from './common.js'
import { configured, deliver } from '../Mail/index.js'

export async function routing(ctx) {
  const {db, now, env} = ctx
  const [settings, rows] = await db.batch([
    sql(db, 'SELECT * FROM routing WHERE singleton=1'),
    sql(db, 'SELECT * FROM channels')
  ])
  const flags = settings.results[0]
  return {
    revision: flags.revision,
    primary: flags.preferred,
    auto: Boolean(flags.automatic),
    channels: channels.map(id => {
      const row = rows.results.find(c => c.id === id)
      return {
        id, configured: configured(env, id), enabled: Boolean(row.enabled),
        limit: row.daily_limit, used: day(now) === row.usage_day ? row.used : 0,
        blockedUntil: row.blocked_until > now ? iso(row.blocked_until) : null,
        lastResult: row.last_result
      }
    })
  }
}

export function candidates(policy) {
  const order = [policy.primary]
  if (policy.auto) order.push(...channels.filter(id => id !== policy.primary))
  return order.map(id => policy.channels.find(c => c.id === id))
    .filter(c => c.enabled && c.configured && !c.blockedUntil && c.used < c.limit)
}

export async function updateRouting(ctx, input) {
  const { db, env } = ctx
  const { primary, auto, revision, channels: list } = input
  requireThat(channels.includes(primary) && typeof auto === 'boolean' &&
    Number.isSafeInteger(revision) && Array.isArray(list) && list.length === channels.length)
  const changes = channels.map(id => {
    const c = list.find(row => row?.id === id)
    requireThat(c && Number.isInteger(c.limit) && c.limit >= 1 && c.limit <= 100000 &&
      typeof c.enabled === 'boolean')
    if (id === primary) requireThat(c.enabled && configured(env, id), 422, 'invalid_primary')
    return sql(db, `UPDATE channels SET enabled=?, daily_limit=? WHERE id=? AND
      (SELECT revision FROM routing WHERE singleton=1)=?`, Number(c.enabled), c.limit, id, revision)
  })
  // All statements see the same revision, including the audit record.
  changes.push(sql(db, `INSERT INTO events(at,type,result,channel)
    SELECT ?, 'routing', 'updated', ? FROM routing WHERE singleton=1 AND revision=?`,
    ctx.now, primary, revision))
  changes.push(sql(db, `UPDATE routing SET revision=revision+1, preferred=?, automatic=?
    WHERE singleton=1 AND revision=? RETURNING revision`, primary, Number(auto), revision))
  const results = await db.batch(changes)
  requireThat(results.at(-1).results.length, 409, 'stale_revision')
}

export async function dispatch(ctx, message) {
  const {now, db, env} = ctx
  const policy = await routing(ctx)
  for (const channel of candidates(policy)) {
    // Reserve before network I/O. A timeout must not release a potentially used slot.
    const reserved = await sql(db, `UPDATE channels
      SET used=CASE WHEN usage_day=? THEN used+1 ELSE 1 END, usage_day=?
      WHERE id=? AND enabled=1 AND blocked_until<=? AND (usage_day<>? OR used<daily_limit)
      AND (SELECT revision FROM routing WHERE singleton=1)=? RETURNING used`,
      day(now), day(now), channel.id, now, day(now), policy.revision).first()
    if (!reserved) continue
    const result = await (ctx.deliver || deliver)(env, channel.id, message)
    const reason = result.status
    const retryable = reason === 'quota' || reason === 'unavailable'
    const delay = reason === 'quota' ? 86400 : 300
    const until = retryable ? now + Math.max(1, Math.min(result.retryAfter || delay, 86400)) : 0
    await sql(db, 'UPDATE channels SET last_result=?, blocked_until=max(blocked_until,?) WHERE id=?',
      reason, until, channel.id).run()
    await record(ctx, 'send', reason, message.id, channel.id)
    if (channel.id !== policy.primary) {
      await record(ctx, 'switch', 'fallback', message.id, channel.id)
    }
    if (!retryable) return reason
  }
  return 'failed'
}
