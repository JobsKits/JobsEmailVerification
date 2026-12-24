// JobsEmailVerification 邮件桥。独立脚本项目以部署者身份运行，只需发信权限。
// GAS_SECRET 存在脚本属性。请求正文、签名、邮件地址和验证码不进入日志或属性。
const WINDOW_MS = 120000;
const SEEN_PREFIX = 'jev:seen:';

function result_(status, id) {
  const text = JSON.stringify({ status, id });
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}

function authenticated_(payload, signature, secret) {
  if (typeof secret !== 'string' || !/^\S{32,}$/.test(secret)) return false;
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = Utilities.computeHmacSha256Signature(
    'JEV1\n' + payload, secret, Utilities.Charset.UTF_8
  );
  let different = 0;
  for (let i = 0; i < expected.length; i++) {
    different |= (expected[i] & 255) ^ parseInt(signature.slice(i * 2, i * 2 + 2), 16);
  }
  return different === 0;
}

function current_(mail, now) {
  return Number.isSafeInteger(mail.issuedAt) &&
    Math.abs(now - mail.issuedAt) <= WINDOW_MS &&
    Number.isSafeInteger(mail.deadline) && mail.deadline > now;
}

function validMail_(mail) {
  return typeof mail.to === 'string' && mail.to.length <= 254 &&
    /^[a-zA-Z0-9.!#$%&'*+/=?^_{}|~-]+@[a-zA-Z0-9.-]+$/.test(mail.to) &&
    typeof mail.subject === 'string' && /^【[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}】邮箱验证$/.test(mail.subject) &&
    typeof mail.text === 'string' && mail.text.length > 0 && mail.text.length <= 2048 &&
    typeof mail.html === 'string' && mail.html.length > 0 && mail.html.length <= 3072;
}

function deliverOnce_(store, mail) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(2000)) return result_('unavailable');
  try {
    const now = Date.now();
    if (!current_(mail, now)) return result_('unavailable');
    const key = SEEN_PREFIX + mail.id;
    const values = store.getProperties();
    if (Number(values[key]) >= now) return result_('unknown', mail.id);
    for (const name of Object.keys(values)) {
      if (name.startsWith(SEEN_PREFIX) && Number(values[name]) < now) {
        store.deleteProperty(name);
      }
    }
    // 先在锁内占用编号，异常或达到配额也不允许原始签名被再次利用。
    store.setProperty(key, String(Math.max(mail.deadline, mail.issuedAt + WINDOW_MS)));
    const remaining = MailApp.getRemainingDailyQuota();
    if (!Number.isInteger(remaining)) return result_('unavailable');
    if (remaining <= 0) return result_('quota', mail.id);
    try {
      MailApp.sendEmail({
        to: mail.to,
        subject: mail.subject,
        body: mail.text,
        htmlBody: mail.html
      });
    } catch (_) {
      // 调用后异常不能证明未发出，不触发其他通道补发。
      return result_('unknown', mail.id);
    }
    return result_('sent', mail.id);
  } finally {
    lock.releaseLock();
  }
}

function doPost(event) {
  let mail;
  let store;
  try {
    const post = event && event.postData;
    if (!post || !/^application\/json(?:;|$)/i.test(post.type) ||
        typeof post.contents !== 'string' || post.contents.length > 8192) {
      return result_('unavailable');
    }
    const request = JSON.parse(post.contents);
    if (!request || typeof request.payload !== 'string') return result_('unavailable');
    store = PropertiesService.getScriptProperties();
    if (!authenticated_(request.payload, request.signature, store.getProperty('GAS_SECRET'))) {
      return result_('unavailable');
    }
    mail = JSON.parse(request.payload);
    if (typeof mail.id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(mail.id) ||
        !current_(mail, Date.now())) return result_('unavailable');
    // 只读体检同样要求有效签名与有效期，永不进入投递分支。
    if (mail.operation === 'check') {
      const quota = MailApp.getRemainingDailyQuota();
      if (!Number.isInteger(quota)) return result_('unavailable');
      return result_(quota > 0 ? 'ready' : 'quota', mail.id);
    }
    if (!validMail_(mail)) return result_('rejected', mail.id);
  } catch (_) {
    return result_('unavailable');
  }
  try {
    return deliverOnce_(store, mail);
  } catch (_) {
    return result_('unknown');
  }
}

// 部署者在编辑器运行此函数完成授权及只读体检。该函数不会发送邮件。
function checkMailAccess() {
  const secret = PropertiesService.getScriptProperties().getProperty('GAS_SECRET');
  if (!secret || !/^\S{32,}$/.test(secret)) throw new Error('请先设置 GAS_SECRET 脚本属性。');
  const remaining = MailApp.getRemainingDailyQuota();
  console.log('当前账户剩余收件人次 ' + remaining);
  return remaining;
}
