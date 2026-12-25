const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const LABEL = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

// 各渠道都只收一个裸邮箱，禁止由字符串拼入额外收件人或邮件头。
export function mailbox(value) {
  if (typeof value !== 'string' || value.length > 254) return false;
  const [local, domain, extra] = value.split('@');
  if (!local || !domain || extra !== undefined || local.length > 64) return false;
  if (!/^[\w!#$%&'*+/=?^{}|~-]+(?:\.[\w!#$%&'*+/=?^{}|~-]+)*$/.test(local)) return false;
  return domain.includes('.') && domain.split('.').every(label => LABEL.test(label));
}

function confirmationLink(link, id, origin) {
  if (typeof link !== 'string' || link.length > 512) return false;
  try {
    const url = new URL(link);
    const prefix = url.origin + '/verify#token=' + id + '.';
    return url.protocol === 'https:' && url.origin === origin && link.startsWith(prefix) &&
      /^[A-Za-z0-9_-]{43}$/.test(link.slice(prefix.length));
  } catch {
    return false;
  }
}

// 只渲染服务生成的字段。业务不能指定邮件正文、链接文案或任意跳转目标。
export function message({ id, to, app, purpose, code, link, expiresAt, adminRecovery }, origin) {
  if (typeof id !== 'string' || !UUID.test(id) ||
      typeof app !== 'string' || !SLUG.test(app) ||
      typeof purpose !== 'string' || !SLUG.test(purpose)) return null;
  if (code === null && link === null) return null;
  if (code !== null && (typeof code !== 'string' || !/^\d{6}$/.test(code))) return null;
  if (link !== null && !confirmationLink(link, id, origin)) return null;
  const deadline = Date.parse(expiresAt);
  if (!Number.isFinite(deadline) || deadline <= Date.now()) return null;

  const subject = '【' + app + '】邮箱验证';
  const lines = adminRecovery
    ? ['你正在重置 JobsEmailVerification 总控后台的管理员密码。', '仅在你发起重置的总控页面输入验证码。任何人向你索取验证码都不要提供。']
    : ['你正在为 ' + app + ' 验证邮箱，用途为 ' + purpose + '。'];
  if (code && link) lines.push('以下两种方式任选其一，验证成功后另一种方式立即失效。');
  if (code) lines.push((adminRecovery ? '总控找回验证码 ' : '请在原应用输入验证码 ') + code + '。');
  if (link) lines.push('打开下方链接，再在页面上确认本次操作。', link);
  lines.push('有效期至 ' + new Date(deadline).toUTCString() + '。',
    '请勿转发此邮件。如果你没有发起验证，请忽略。');
  const text = lines.join('\n\n');
  const html = lines.map(line => {
    const safe = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    if (line === link) return '<p><a href="' + safe + '" rel="noreferrer">前往确认邮箱</a></p>';
    return '<p>' + safe + '</p>';
  }).join('');
  return { id, to, subject, text, html, deadline };
}
