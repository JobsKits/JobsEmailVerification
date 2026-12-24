// 由 Node 的 HMAC 实现独立核对 Worker 签名，执行真实 Code.gs，仅替身 Google 宿主服务。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { deliver } from '../../代码/项目代码/后端/Mail/index.js';

const source = new URL('../../代码/项目代码/GoogleAppsScript/', import.meta.url);
const script = readFileSync(new URL('Code.gs', source), 'utf8');
const env = {
  PUBLIC_ORIGIN: 'https://mail.example.org',
  GAS_URL: 'https://script.google.com/macros/s/example/exec',
  GAS_SECRET: 'x'.repeat(48)
};
const id = crypto.randomUUID();
const input = {
  id, to: 'test+tag@example.com', app: 'JobsIM', purpose: 'login',
  code: '031824', link: 'https://mail.example.org/verify#token=' + id + '.' + 'x'.repeat(43),
  expiresAt: new Date(Date.now() + 300000).toISOString()
};
const location = 'https://script.googleusercontent.com/macros/echo?user_content_key=opaque&lib=example';

function bridge(options = {}) {
  const sent = [];
  const logs = [];
  const store = new Map([['GAS_SECRET', env.GAS_SECRET]]);
  const properties = {
    getProperty: key => store.get(key),
    setProperty: (key, value) => store.set(key, value),
    getProperties: () => Object.fromEntries(store),
    deleteProperty: key => store.delete(key)
  };
  const lock = {
    held: false,
    tryLock() {
      if (this.held || options.busy) return false;
      this.held = true;
      return true;
    },
    releaseLock() { this.held = false; }
  };
  const context = {
    console: { log: line => logs.push(line) },
    PropertiesService: { getScriptProperties: () => properties },
    LockService: { getScriptLock: () => lock },
    MailApp: {
      getRemainingDailyQuota: () => options.remaining ?? 100,
      sendEmail(mail) {
        sent.push({ ...mail, locked: lock.held });
        if (options.uncertain) throw Error('模拟受理后中断');
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: text => ({ setMimeType: type => ({ type, text }) })
    },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      computeHmacSha256Signature(value, key, charset) {
        return new Int8Array(createHmac('sha256', key).update(value, charset).digest());
      }
    }
  };
  runInNewContext(script, context, { filename: 'Code.gs' });
  const post = (contents, type = 'application/json') => {
    const response = context.doPost({ postData: { type, contents } });
    assert.equal(response.type, 'application/json');
    assert.equal(lock.held, false);
    return JSON.parse(response.text);
  };
  return { post, store, logs, sent, check: context.checkMailAccess };
}

function signed(input, secret = env.GAS_SECRET) {
  const payload = JSON.stringify(input);
  const signature = createHmac('sha256', secret).update('JEV1\n' + payload).digest('hex');
  return JSON.stringify({ payload, signature });
}

test('脚本清单以部署者身份执行，只读体检不发信且只申请发信权限', () => {
  const manifest = JSON.parse(readFileSync(new URL('appsscript.json', source), 'utf8'));
  assert.deepEqual(manifest.webapp, { access: 'ANYONE_ANONYMOUS', executeAs: 'USER_DEPLOYING' });
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/script.send_mail']);
  const app = bridge();
  assert.equal(app.check(), 100);
  assert.equal(app.sent.length, 0);
  assert.deepEqual(app.logs, ['当前账户剩余收件人次 100']);
  app.store.delete('GAS_SECRET');
  assert.throws(app.check, /GAS_SECRET/);
});

test('Worker → GAS → 受控 GET 完整转发，发送前已加锁，响应不暴露凭据', async t => {
  const app = bridge();
  app.store.set('jev:seen:stale', '1');
  app.store.set('other:flag', '1');
  let response;
  const network = t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === env.GAS_URL) {
      response = app.post(options.body, 'application/json; charset=utf-8');
      return new Response(null, { status: 302, headers: { location } });
    }
    return Response.json(response);
  });
  assert.deepEqual(await deliver(env, 'gmail', input), { status: 'sent' });
  assert.equal(network.mock.callCount(), 2);
  const [, post] = network.mock.calls[0].arguments;
  const [target, get] = network.mock.calls[1].arguments;
  assert.equal(post.method, 'POST');
  assert.equal(post.redirect, 'manual');
  assert.ok(!post.body.includes(env.GAS_SECRET));
  assert.equal(target, location);
  assert.deepEqual(get, { method: 'GET', redirect: 'manual', signal: post.signal });
  assert.equal(app.sent.length, 1);
  const [mail] = app.sent;
  assert.equal(mail.locked, true);
  assert.equal(mail.to, input.to);
  assert.equal(mail.subject, '【JobsIM】邮箱验证');
  assert.ok(mail.body.includes(input.code));
  assert.ok(mail.htmlBody.includes(input.link));
  assert.equal(app.store.has('jev:seen:stale'), false);
  assert.equal(app.store.get('other:flag'), '1');
  assert.equal(app.store.size, 3);
  const markers = Array.from(app.store.entries()).filter(([key]) => key.startsWith('jev:seen:'));
  assert.deepEqual(markers, [['jev:seen:' + id, String(Date.parse(input.expiresAt))]]);
  assert.deepEqual(app.logs, []);
  assert.equal(app.post(post.body).status, 'unknown');
  assert.deepEqual(await deliver(env, 'gmail', input), { status: 'unknown' });
  assert.equal(app.sent.length, 1);
});

test('认证、双向时间偏差、过期、正文大小、签名篡改与多收件人均在发信前阻断', async t => {
  const app = bridge();
  const network = t.mock.method(globalThis, 'fetch', async () => Response.json({ status: 'unavailable' }));
  assert.deepEqual(await deliver(env, 'gmail', input), { status: 'unavailable' });
  const { body } = network.mock.calls[0].arguments[1];
  const data = JSON.parse(JSON.parse(body).payload);
  for (const bad of [
    null, '', '{}', 'x'.repeat(8200), body.replace(input.code, '654321'),
    signed(data, 'invalid'.repeat(6)), signed({ ...data, issuedAt: Date.now() - 125000 }),
    signed({ ...data, issuedAt: Date.now() + 125000 }), signed({ ...data, deadline: Date.now() - 1 }),
    signed({ ...data, issuedAt: null }), signed({ ...data, id: '__proto__' })
  ]) {
    assert.equal(app.post(bad).status, 'unavailable');
  }
  assert.equal(app.post(body, 'text/plain').status, 'unavailable');
  assert.equal(app.post(signed({ ...data, to: 'a@example.org,b@example.org' })).status, 'rejected');
  assert.equal(app.post(signed({ ...data, subject: 'header\nbcc: a@b.com' })).status, 'rejected');
  assert.equal(app.store.size, 1);
  assert.equal(app.sent.length, 0);
});

test('账户超限、脚本锁繁忙与发送后异常按实际受理状态区分', async t => {
  let app;
  const network = t.mock.method(globalThis, 'fetch', async (_, options) =>
    Response.json(app.post(options.body)));
  for (const [options, status, count] of [
    [{ remaining: 0 }, 'quota', 0],
    [{ busy: true }, 'unavailable', 0],
    [{ uncertain: true }, 'unknown', 1]
  ]) {
    app = bridge(options);
    assert.deepEqual(await deliver(env, 'gmail', input), { status });
    if (!options.busy) {
      const body = network.mock.calls.at(-1).arguments[1].body;
      assert.equal(app.post(body).status, 'unknown');
    }
    assert.equal(app.sent.length, count);
  }
});

test('不跟随任意地址、凭据 URL、307、二次跳转，不因回执丢失而补发', async t => {
  let reply;
  const network = t.mock.method(globalThis, 'fetch', async (...args) => reply(...args));
  for (const [status, target] of [
    [302, 'https://script.googleusercontent.com.evil.org/macros/echo'],
    [302, 'https://u:secret@script.googleusercontent.com/macros/echo'],
    [302, 'http://script.googleusercontent.com/macros/echo'],
    [302, 'https://script.googleusercontent.com/other'],
    [302, 'not-a-url'], [307, location]
  ]) {
    reply = () => new Response(null, { status, headers: { location: target } });
    const calls = network.mock.callCount();
    assert.deepEqual(await deliver(env, 'gmail', input), { status: 'unknown' });
    assert.equal(network.mock.callCount(), calls + 1);
  }
  for (const follow of [
    () => new Response(null, { status: 302, headers: { location } }),
    () => new Response(null, { status: 429 }),
    () => Response.json({ status: 'quota', id: crypto.randomUUID() }),
    () => Response.json({ status: 'sent' }),
    () => { throw new TypeError('转发超时'); }
  ]) {
    reply = url => url === env.GAS_URL
      ? new Response(null, { status: 303, headers: { location } })
      : follow();
    const calls = network.mock.callCount();
    assert.deepEqual(await deliver(env, 'gmail', input), { status: 'unknown' });
    assert.equal(network.mock.callCount(), calls + 2);
  }
});

test('R11 只读检查验证真实签名与余额，无收件人、无投递、无去重写入', async t => {
  const { checkMail } = await import('../../部署/配置/mail-check.mjs');
  let api = bridge();
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(url,env.GAS_URL);
    const body=JSON.parse(JSON.parse(opts.body).payload);
    assert.equal(body.operation,'check');
    assert.ok(!body.to);
    return Response.json(api.post(opts.body));
  });
  await checkMail(env);
  assert.equal(api.sent.length,0);
  assert.equal(api.store.size,1);
  await assert.rejects(checkMail({...env,GAS_SECRET:'z'.repeat(40)}),/签名/);
  api=bridge({remaining:0});
  await assert.rejects(checkMail(env),/额度/);
  assert.equal(api.sent.length,0);
  assert.equal(api.store.size,1);
});
