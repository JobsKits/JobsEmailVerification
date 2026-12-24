// 使用内存响应核对真实适配器输出，不连接外部邮件服务。
import test from 'node:test';
import assert from 'node:assert/strict';
import { configured, deliver } from '../../代码/项目代码/后端/Mail/index.js';

const env = {
  PUBLIC_ORIGIN: 'https://mail.example.org:8443',
  GAS_URL: 'https://script.google.com/macros/s/example/exec',
  GAS_SECRET: 'a'.repeat(32),
  BREVO_API_KEY: 'fake:brevo',
  BREVO_FROM: 'sender@example.org',
  RESEND_API_KEY: 'fake:resend',
  RESEND_FROM: 'sender@example.org'
};
const id = crypto.randomUUID();
const input = {
  id, to: 'test+tag@example.com', app: 'JobsIM', purpose: 'sign_up',
  code: '001012', link: 'https://mail.example.org:8443/verify#token=' + id + '.' + 'x'.repeat(43),
  expiresAt: new Date(Date.now() + 300000).toISOString()
};

test('配置检查只允许 HTTPS 正式脚本地址、独立非空白密钥与单一发件邮箱', () => {
  for (const channel of ['gmail', 'brevo', 'resend']) {
    assert.equal(configured(env, channel), true);
    assert.equal(configured({}, channel), false);
  }
  assert.equal(configured(env, 'unknown'), false);
  for (const url of [env.GAS_URL + '?url=https://example.org',
    env.GAS_URL.replace('/exec', '/dev'), env.GAS_URL.replace('.com', '.com.evil.org'),
    env.GAS_URL.replace('https:', 'http:'), env.GAS_URL.replace('.com', '.com@evil.org')]) {
    assert.equal(configured({ ...env, GAS_URL: url }, 'gmail'), false);
  }
  assert.equal(configured({ ...env, GAS_SECRET: 'x'.repeat(31) }, 'gmail'), false);
  assert.equal(configured({ ...env, GAS_SECRET: ' '.repeat(64) }, 'gmail'), false);
  assert.equal(configured({ ...env, BREVO_API_KEY: 'key\nBcc: x' }, 'brevo'), false);
  assert.equal(configured({ ...env, RESEND_FROM: 'a@b.com,xx@y.com' }, 'resend'), false);
});

test('不向供应商提交危险字段、过期凭据、其他请求的链接或空模板', async t => {
  const network = t.mock.method(globalThis, 'fetch', async () => assert.fail('不得发信'));
  assert.deepEqual(await deliver({}, 'gmail', input), { status: 'unavailable' });
  for (const invalid of [
    { to: 'x@example.org\nBcc: y@example.org' }, { to: 'a@b.com,y@example.org' },
    { to: 'a@-example.com' }, { to: 'a..b@example.org' }, { app: 'x\r\nSubject: y' },
    { purpose: '<img>' }, { code: 123456 }, { code: '12' }, { id: '../' },
    { code: null, link: null }, { link: 'javascript:alert(1)' },
    { link: input.link.replace(id, crypto.randomUUID()) },
    { link: input.link.replace('mail.example.org', 'evil.example.org') },
    { link: input.link.replace('https:', 'http:') },
    { link: input.link.replace('mail.', 'user:pass@mail.') },
    { link: input.link + '" onerror="x' }, { link: input.link.replace('/verify', '/redirect') },
    { expiresAt: 'yesterday' }, { expiresAt: new Date(0).toISOString() }
  ]) {
    assert.deepEqual(await deliver(env, 'brevo', { ...input, ...invalid }), { status: 'rejected' });
  }
  assert.equal(network.mock.callCount(), 0);
});

test('Brevo 与 Resend 使用相同的三种模板、不同的鉴权与幂等字段', async t => {
  const network = t.mock.method(globalThis, 'fetch', async url =>
    url.startsWith('https://api.brevo.com/')
      ? Response.json({ messageId: '<private@example.org>' }, { status: 201 })
      : Response.json({ id: 'private' }));
  for (const template of [input, { ...input, link: null }, { ...input, code: null }]) {
    for (const channel of ['brevo', 'resend']) {
      assert.deepEqual(await deliver(env, channel, template), { status: 'sent' });
      const [url, { method, headers, redirect, signal, body }] = network.mock.calls.at(-1).arguments;
      assert.equal(method, 'POST');
      assert.equal(redirect, 'manual');
      assert.ok(signal instanceof AbortSignal);
      const data = JSON.parse(body);
      assert.ok(!body.includes('fake:'));
      if (channel === 'brevo') {
        assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
        assert.equal(headers['api-key'], env.BREVO_API_KEY);
        assert.equal(data.headers.IdempotencyKey, id);
        assert.deepEqual(data.to, [{ email: input.to }]);
        assert.deepEqual(data.sender, { email: env.BREVO_FROM });
      } else {
        assert.equal(url, 'https://api.resend.com/emails');
        assert.equal(headers.Authorization, 'Bearer ' + env.RESEND_API_KEY);
        assert.equal(headers['Idempotency-Key'], id);
        assert.deepEqual(data.to, [input.to]);
        assert.equal(data.from, env.RESEND_FROM);
      }
      assert.equal(data.subject, '【JobsIM】邮箱验证');
      for (const content of [data.text ?? data.textContent, data.html ?? data.htmlContent]) {
        assert.equal(content.includes(input.code), !!template.code);
        assert.equal(content.includes(input.link), !!template.link);
        assert.ok(content.includes(input.purpose));
        assert.ok(content.includes(new Date(input.expiresAt).toUTCString()));
      }
      const html = data.html ?? data.htmlContent;
      assert.equal(html.includes('href="' + input.link + '"'), !!template.link);
    }
  }
  assert.equal(network.mock.callCount(), 6);
});

test('明确超额、通道权限、收件拒绝和结果未知独立返回，不透传供应商正文', async t => {
  let reply;
  const network = t.mock.method(globalThis, 'fetch', async () => reply());
  const cases = [
    ['brevo', 400, { code: 'not_enough_credits' }, 'quota'],
    ['brevo', 402, { code: 'not_enough_credits' }, 'quota'],
    ['brevo', 402, { code: 'account_not_activated' }, 'unavailable'],
    ['brevo', 400, { code: 'invalid_parameter', message: 'Invalid recipient' }, 'rejected'],
    ['brevo', 400, { code: 'invalid_parameter', message: 'Invalid sender email address' }, 'unavailable'],
    ['resend', 422, { message: 'Invalid "to" field' }, 'rejected'],
    ['resend', 400, { message: 'API key is invalid' }, 'unavailable'],
    ['resend', 401, {}, 'unavailable'],
    ['resend', 403, { message: 'Domain not verified' }, 'unavailable'],
    ['brevo', 429, {}, 'quota', { 'x-sib-ratelimit-reset': '19' }, 19],
    ['resend', 429, {}, 'quota', { 'Retry-After': '7' }, 7],
    ['resend', 429, {}, 'quota', { 'Retry-After': '-1' }],
    ['brevo', 400, { code: 'duplicate_parameter' }, 'unknown'],
    ['resend', 409, {}, 'unknown'],
    ['brevo', 200, { messageId: '' }, 'unknown'],
    ['resend', 201, { error: 'unexpected' }, 'unknown'],
    ['brevo', 503, { messageId: 'invalid' }, 'unknown'],
    ['resend', 302, {}, 'unknown', { location: 'https://evil.example/' }]
  ];
  for (const [channel, status, data, expected, headers, seconds] of cases) {
    reply = () => Response.json({ ...data, private: input.to }, { status, headers });
    const result = await deliver(env, channel, input);
    assert.deepEqual(result, seconds ? { status: expected, retryAfter: seconds } : { status: expected });
  }
  reply = () => new Response('<html>unexpected</html>');
  assert.deepEqual(await deliver(env, 'brevo', input), { status: 'unknown' });
  reply = () => { throw new DOMException('timeout', 'TimeoutError'); };
  assert.deepEqual(await deliver(env, 'resend', input), { status: 'unknown' });
  assert.equal(network.mock.callCount(), cases.length + 2);
});
