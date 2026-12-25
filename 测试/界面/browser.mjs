import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { handle } from '../../代码/项目代码/后端/Worker/index.js';
import { openStore } from '../../代码/项目代码/后端/Server/store.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const reports = new URL('./.项目相关报告/', import.meta.url);
const assets = new URL('../../代码/项目代码/前端/Web/', import.meta.url);
const origin = 'https://jev.invalid';
const appKeys = { JobsIM: crypto.randomUUID(), JobsRemote: crypto.randomUUID(), JobsOCR: crypto.randomUUID() };
const env = {
  APP_KEYS: JSON.stringify(appKeys), ADMIN_PASSWORD: crypto.randomUUID(), PUBLIC_ORIGIN: origin,
  SIGNING_KEY: crypto.randomUUID(), DB: openStore(),
  GAS_URL: 'https://script.google.com/macros/s/example/exec', GAS_SECRET: crypto.randomUUID(),
  BREVO_FROM: 'example@example.com', BREVO_API_KEY: crypto.randomUUID(),
  ASSETS: {
    async fetch(request) {
      const name = new URL(request.url).pathname.slice(1);
      const type = name.endsWith('.html') ? 'text/html' : name.endsWith('.js') ? 'text/javascript' : 'text/css';
      return new Response(await readFile(new URL(name, assets)), {
        headers: { 'content-type': type + '; charset=utf-8' }
      });
    }
  }
};

let verificationLink;
const recoveries = [];
let confirmations = 0;
let overviews = 0;
let offline = false;
let interrupt = false;
const options = {
  async deliver(_env, channel, message) {
    if (channel === 'gmail') return { status: 'quota' };
    if (message.adminRecovery) recoveries.push(message);
    else verificationLink = message.link;
    return { status: 'sent' };
  }
};
const faults = [];
const browser = await chromium.launch({ channel: process.env.JEV_BROWSER || 'chrome', headless: true });
const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' });

async function checkEnvelope(home) {
  const button = home.locator('#envelope');
  const canvas = button.locator('canvas');
  await home.locator('.art.in-3d canvas').waitFor();
  assert.ok(await home.locator('.flat-envelope').first().isHidden());
  assert.ok(await canvas.evaluate(c => c.width > 0 && !c.getContext('webgl2').isContextLost()));

  // 减少动态效果时姿态在下一帧到位，直接比较画面，避免只核对按钮文案。
  async function frame() {
    await home.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return canvas.screenshot();
  }
  const label = () => button.getAttribute('aria-label');
  const opened = await frame();
  assert.equal(await label(), '收起验证信封');
  await button.click();
  assert.equal(await label(), '打开验证信封');
  assert.ok(!opened.equals(await frame()), '点击应合上信封');
  await button.press('Enter');
  assert.equal(await label(), '收起验证信封');
  const centered = await frame();
  await button.press('ArrowRight');
  assert.ok(!centered.equals(await frame()), '方向键应旋转信封');
  await button.press('Escape');
  assert.ok(centered.equals(await frame()), 'Escape 应恢复正面');
  const box = await canvas.boundingBox();
  await home.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await home.mouse.down();
  await home.mouse.move(box.x + box.width * .7, box.y + box.height * .6, {steps:4});
  assert.ok(!centered.equals(await frame()), '拖动应改变视角');
  await home.mouse.up();
  assert.equal(await label(), '收起验证信封', '拖动结束不应切换开合');
  await button.tap();
  assert.equal(await label(), '打开验证信封');
  await button.press('Space');
  assert.equal(await label(), '收起验证信封');
}

async function checkExamples(home) {
  const expected = ['node','objc','swift','java','kotlin','arkts','cangjie','rn','dart','js','ts','react','vue','uni','wx'];
  const methods = ['send','verify','status','consume','confirm'];
  const platform = home.locator('#platform');
  const code = home.locator('#snippet');
  const values = await platform.locator('option').evaluateAll(items => items.map(item => item.value));
  assert.deepEqual(values.sort(), [...expected].sort());
  assert.equal(await platform.inputValue(), 'node');
  assert.equal(await home.locator('#methods [role=tab]').count(), methods.length);
  for (const method of methods) {
    const tab = home.locator('#tab-' + method);
    const icon = tab.locator('svg[aria-hidden=true]:first-child');
    assert.equal(await icon.locator('use').getAttribute('href'), '#op-' + method);
    assert.ok(await icon.evaluate(svg => svg.getBBox().width > 0 && svg.getBBox().height > 0));
    assert.ok(await tab.locator('strong').textContent());
    assert.equal(await tab.locator('code').textContent(), (method === 'status' ? 'GET' : 'POST') + ' /v1/email/' + method);
  }
  // 所有操作均通过真实控件切换。复制仅在页面内存中验证，不触碰系统剪贴板。
  assert.ok(await home.evaluate(() => navigator.clipboard === window.mockClipboard && !!window.mockClipboard));
  for (const key of expected) {
    await platform.selectOption(key);
    for (const method of methods) {
      const name = key + '/' + method;
      const tab = home.locator('#tab-' + method);
      await tab.click();
      assert.equal(await tab.getAttribute('aria-selected'), 'true', name);
      assert.equal(await home.locator('#example').getAttribute('aria-labelledby'), 'tab-' + method);
      const text = await code.textContent();
      assert.ok(text.includes('/v1/email/' + method), name);
      assert.equal(text.includes('Idempotency-Key'), method === 'send', name);
      assert.equal(text.includes('JEV_API_KEY'), key === 'node' && method !== 'confirm', name);
      if (key !== 'node') {
        assert.ok(text.includes('https://api.example.com/') && text.includes('sessionToken'), name);
        assert.ok(!text.includes('X-App-Id'), name);
      }
      await home.locator('#copy-code').click();
      assert.equal(await home.evaluate(() => window.mockClipboard.value), text, name);
    }
  }
  await home.locator('#tab-confirm').press('ArrowDown');
  assert.equal(await home.locator('#tab-send').getAttribute('aria-selected'), 'true');
  await home.locator('#tab-send').press('End');
  await platform.selectOption('cangjie');
  assert.equal(await home.locator('#tab-confirm').getAttribute('aria-selected'), 'true');
  const source = await code.textContent();
  for (const lang of ['en','zh-Hant','bo','ja','fr','es','de','ru','ko','zh-Hans']) {
    await home.locator('#language').click();
    await home.locator('#picker button[lang="' + lang + '"]').click();
    assert.equal(await home.locator('html').getAttribute('lang'), lang);
    assert.equal(await platform.inputValue(), 'cangjie');
    assert.equal(await code.textContent(), source);
    assert.equal(await home.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, lang);
    if (lang === 'en') {
      assert.equal(await platform.getAttribute('aria-label'), 'Platform and language');
      assert.equal(await home.locator('#envelope').getAttribute('aria-label'), 'Close verification envelope');
    }
  }
  await home.locator('#theme').click();
  await home.locator('#picker button').nth(1).click();
  assert.equal(await home.locator('html').getAttribute('data-scheme'), 'dark');
  assert.equal(await code.textContent(), source);
}

// 官网与后台分属不同来源。拦截全部外部请求，确认只有公开探针可跨域。
async function checkPublicSite() {
  const site = 'https://docs.invalid/';
  const root = new URL('../../官网/', import.meta.url);
  const address = ['https://example-test.demo.workers.dev', 'https://example.demo.workers.dev'];
  const sha = 'a'.repeat(40);
  const checked = [];
  const assets = new Set(['index.html','mark.svg','style.css','main.js','locale.js',
    'mobile.js','harmony.js','examples.js','envelope.js']);
  const three = new URL('../../node_modules/three/build/', import.meta.url);
  // 单独使用离线测试进程，软件 WebGL 不影响其它浏览器上下文。
  const demo = await chromium.launch({ channel:process.env.JEV_BROWSER || 'chrome', headless:true,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'] });
  const context = await demo.newContext({ locale:'zh-CN', hasTouch:true, reducedMotion:'reduce', serviceWorkers:'block' });
  try {
    const home = await context.newPage();
    home.setDefaultTimeout(10000);
    await home.addInitScript(() => {
      window.mockClipboard = {async writeText(text) { this.value = text; }};
      Object.defineProperty(navigator, 'clipboard', {value:window.mockClipboard});
    });
    home.on('pageerror', error => faults.push(error.message));
    await context.route('**/*', async route => {
      const req = route.request();
      const u = new URL(req.url());
      const file = u.pathname.slice(1) || 'index.html';
      const index = address.indexOf(u.origin);
      if (req.method() === 'GET' && !req.headers().authorization && !req.headers().cookie) {
        if (u.origin + '/' === site) {
          if (file === 'three.module.min.js' || file === 'three.core.min.js') {
            return route.fulfill({ path:fileURLToPath(new URL(file, three)) });
          }
          if (assets.has(file)) {
            return route.fulfill({ path:fileURLToPath(new URL(file, root)) });
          }
          if (file === 'deployment.json') {
            const instance = origin => ({ origin, healthy:true, deployedSha:sha });
            return route.fulfill({ json:{ sha, builtAt:new Date().toISOString(),
              sandbox:instance(address[0]), production:instance(address[1]) } });
          }
        } else if (index >= 0 && ['healthz','readyz'].includes(file)) {
          checked.push(req.url());
          return route.fulfill({ headers:{ 'access-control-allow-origin':new URL(site).origin },
            json:{ ok:true, service:'JobsEmailVerification', database:'ready',
              sandbox:index === 0, realMail:index !== 0, delivery:index === 0 ? 'simulated' : 'configured' } });
        }
      }
      faults.push('官网请求超出只读公开资源范围');
      return route.abort();
    });
    await home.goto(site);
    await home.locator('#revision').waitFor();
    assert.equal(await home.locator('.external a[href$="/admin"]').getAttribute('href'), address[1] + '/admin');
    await checkEnvelope(home);
    assert.deepEqual(checked, []);
    await home.locator('#check').click();
    await home.locator('.now[data-state=good]').nth(1).waitFor();
    assert.deepEqual(checked.sort(), address.flatMap(a => [a+'/healthz',a+'/readyz']).sort());
    for (const width of [1280, 390, 320]) {
      await home.setViewportSize({ width, height:844 });
      await home.locator('nav a[href="#deploy"]').click();
      await home.waitForFunction(() => window.scrollY > 0);
      assert.equal(await home.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await checkExamples(home);
    await home.locator('#end').click();
    await home.locator('#end:disabled').waitFor();
    await home.locator('#start').click();
    await home.locator('#start:disabled').waitFor();
    // 无 WebGL 时仍能阅读文档、切换代码，并恢复保存的平台偏好。
    await home.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith('webgl') ? null : get.call(this, type, ...args);
      };
    });
    await home.reload();
    await home.locator('#revision').waitFor();
    assert.ok(await home.locator('#envelope').isHidden());
    assert.ok(await home.locator('.flat-envelope').first().isVisible());
    assert.equal(await home.locator('#platform').inputValue(), 'cangjie');
    await home.locator('#tab-status').click();
    assert.match(await home.locator('#snippet').textContent(), /\/v1\/email\/status/);
    assert.deepEqual(checked.sort(), address.flatMap(a => [a+'/healthz',a+'/readyz']).sort());
  } finally {
    await demo.close();
  }
}

// Intercept the entire browser context, including assets. Never forward a request to the network.
await ctx.route('**/*', async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== origin || url.search || url.hash) {
    faults.push('Unexpected browser URL');
    return route.abort();
  }
  if (url.pathname === '/admin/api/overview') {
    overviews++;
    if (offline) return route.fulfill({ status: 503, json: {} });
  }
  if (url.pathname === '/v1/email/confirm') {
    confirmations++;
    assert.equal(request.method(), 'POST');
    if (interrupt) return route.fulfill({ status: 503, json: {} });
  }
  const response = await handle(new Request(request.url(), {
    method: request.method(), headers: await request.allHeaders(), body: request.postDataBuffer()
  }), env, options);
  await route.fulfill({
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: Buffer.from(await response.arrayBuffer())
  });
});
const page = await ctx.newPage();
page.setDefaultTimeout(5000);
page.on('pageerror', error => faults.push(error.name + ' ' + error.message));
page.on('console', message => {
  if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) faults.push('CSP');
});
const at = selector => page.locator(selector);
async function capture(name) {
  await page.screenshot({ path: fileURLToPath(new URL(name + '.png', reports)), fullPage: true, animations: 'disabled' });
}
async function checkWidth() {
  const sizes = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(sizes[0] <= sizes[1], 'Horizontal overflow ' + sizes);
}
async function inLanguage(lang) {
  await at('#language').click();
  await at('#picker button[lang="' + lang + '"]').click();
  assert.equal(await at('html').getAttribute('lang'), lang);
}
async function login(password = env.ADMIN_PASSWORD) {
  await at('#login [name=password]').fill(password);
  await at('#login button').click();
  await at('#console').waitFor();
}
async function issue(app) {
  const response = await handle(new Request(origin + '/v1/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-App-Id': app,
      Authorization: 'Bearer ' + appKeys[app], 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ purpose: 'register', method: 'both', email: crypto.randomUUID() + '@example.com' })
  }), env, options);
  assert.equal(response.status, 202);
}
async function assertNoSecrets(...extra) {
  assert.ok(await page.evaluate(() => !sessionStorage.length &&
    Object.keys(localStorage).every(key => ['jev.theme', 'jev.language'].includes(key)) && !document.cookie));
  const html = await page.content();
  for (const value of [env.ADMIN_PASSWORD, env.SIGNING_KEY, env.GAS_SECRET, ...Object.values(appKeys), ...extra]) {
    assert.ok(!html.includes(value));
  }
}

async function checkRecovery() {
  const owner = 'own' + crypto.randomUUID().slice(0, 2) + '@example.com';
  const masked = 'own**@example.com';
  const password = crypto.randomUUID();
  const hintURL = origin + '/admin/api/recovery-hint';
  const hint = at('#recoveryHint');
  const mailbox = at('#recoveryEmail');
  const first = at('#newPassword');
  const second = at('#confirmPassword');
  const show = at('.toggle-password[aria-controls=newPassword]');
  const repeat = at('.toggle-password[aria-controls=confirmPassword]');
  let hintRequests = 0;
  let resetAttempts = 0;
  page.on('request', request => {
    if (request.url() === hintURL) hintRequests++;
    if (request.url() === origin + '/admin/api/reset-password') resetAttempts++;
  });
  async function submit(button, action, status) {
    const [response] = await Promise.all([
      page.waitForResponse(origin + '/admin/api/' + action), at(button).click()
    ]);
    assert.equal(response.request().method(), 'POST');
    assert.equal(response.status(), status, action);
    return response.json();
  }
  async function openForm(expected = masked, status = 200) {
    const [response] = await Promise.all([page.waitForResponse(hintURL), at('#forgotPassword').click()]);
    assert.equal(response.request().method(), 'GET');
    assert.equal(response.status(), status);
    await response.finished();
    await at('#forgot').waitFor();
    if (expected) {
      await hint.waitFor();
      assert.equal(await hint.textContent(), expected);
      const label = await at('label[for=recoveryEmail]').boundingBox();
      const box = await hint.boundingBox();
      assert.ok(label.y + label.height <= box.y && box.y + box.height <= (await mailbox.boundingBox()).y);
    } else {
      assert.equal(await hint.textContent(), '');
      assert.ok(await hint.isHidden());
    }
    assert.equal(await mailbox.inputValue(), '');
    assert.ok(await mailbox.evaluate(input => document.activeElement === input));
    await assertNoSecrets(owner);
  }
  async function checkMasked() {
    for (const field of [first, second]) assert.equal(await field.getAttribute('type'), 'password');
    for (const button of [show, repeat]) assert.equal(await button.getAttribute('aria-pressed'), 'false');
  }
  async function send(address) {
    await at('#recoveryEmail').fill(address);
    const reply = await submit('#sendCode', 'forgot', 202);
    assert.deepEqual(Object.keys(reply), ['requestId']);
    await at('#resetPassword').waitFor();
    assert.equal(await hint.textContent(), '');
    assert.ok(await at('#resendCode').isDisabled());
    await assertNoSecrets(owner, address, reply.requestId, masked);
    await checkMasked();
  }
  async function enter(code, confirmation = password) {
    await at('#recoveryCode').fill(code);
    await at('#newPassword').fill(password);
    await at('#confirmPassword').fill(confirmation);
  }

  await page.setViewportSize({ width:320, height:710 });
  await page.goto(origin + '/admin');
  await at('#login').waitFor();
  assert.equal(hintRequests, 0);
  await openForm(null);
  await checkWidth();
  await at('#recoveryEmail').fill(owner);
  await submit('#sendCode', 'forgot', 503);
  await at('#recoveryError:not(:empty)').waitFor();
  assert.match(await at('#recoveryError').textContent(), /联系部署者/);
  await at('#backToLogin').click();
  await at('#login').waitFor();
  assert.equal(recoveries.length, 0);

  // 异常或未脱敏的响应都不能阻止手填，也不能写入页面。
  for (const status of [503, 200]) {
    await page.route(hintURL, route => route.fulfill({status, json:{hint:owner}}), {times:1});
    await openForm(null, status);
    await mailbox.fill('manual@example.com');
    assert.equal(await mailbox.inputValue(), 'manual@example.com');
    assert.equal(await hint.textContent(), '');
    await at('#backToLogin').click();
  }

  const domain = 'x'.repeat(60) + '.example.com';
  env.ADMIN_RECOVERY_EMAIL = 'abc' + 'd'.repeat(61) + '@' + domain;
  await openForm('abc' + '*'.repeat(61) + '@' + domain);
  await checkWidth();
  await at('#backToLogin').click();
  assert.equal(await hint.textContent(), '');

  // 离开再进入后，前一次请求的迟到响应不应覆盖当前提示或手填内容。
  const delayed = Promise.withResolvers();
  await page.route(hintURL, route => delayed.resolve(route), {times:1});
  await at('#forgotPassword').click();
  const oldRequest = await delayed.promise;
  await at('#backToLogin').click();
  env.ADMIN_RECOVERY_EMAIL = 'a@example.com';
  await openForm('*@example.com');
  await mailbox.fill('manual@example.com');
  await oldRequest.fulfill({json:{hint:'old***@example.com'}});
  await inLanguage('en');
  await inLanguage('zh-Hans');
  assert.equal(await hint.textContent(), '*@example.com');
  assert.equal(await mailbox.inputValue(), 'manual@example.com');
  await at('#backToLogin').click();

  // 未绑定的地址看到相同的下一步，只有预设地址收到模拟邮件。
  env.ADMIN_RECOVERY_EMAIL = owner;
  await openForm();
  await send('unknown@example.com');
  assert.equal(recoveries.length, 0);
  await enter('000000');
  await repeat.click();
  await page.clock.fastForward(301000);
  await at('#submitPassword:disabled').waitFor();
  await at('#recoveryError:not(:empty)').waitFor();
  await checkMasked();
  assert.equal(await second.inputValue(), '');
  await at('#backToLogin').click();
  await openForm();
  await send('unknown@example.com');
  for (let n = 0; n < 5; n++) {
    await enter('000000');
    await show.click();
    await submit('#submitPassword', 'reset-password', 401);
    await page.waitForFunction(() => !document.getElementById('recoveryCode').value);
  }
  await at('#submitPassword:disabled').waitFor();
  await checkMasked();
  assert.equal(await first.inputValue(), '');
  await page.clock.fastForward(61000);
  await at('#backToLogin').click();
  await openForm();
  await send(owner);
  assert.equal(recoveries.length, 1);

  const attempts = resetAttempts;
  await enter(recoveries[0].code);
  assert.equal(await at('#login .toggle-password, #login .clear-password').count(), 0);
  assert.equal(await at('#resetPassword .password-field button[type=button]').count(), 4);
  assert.ok(await at('.password-field').evaluateAll(fields => fields.every(field => {
    const [input, clear, eye] = [...field.children].map(node => node.getBoundingClientRect());
    return clear.x > input.x && clear.right <= eye.x && eye.right <= input.right &&
      clear.width >= 44 && eye.width >= 44 && eye.y >= input.y && eye.bottom <= input.bottom;
  })));
  await show.press('Space');
  assert.equal(await first.getAttribute('type'), 'text');
  assert.equal(await second.getAttribute('type'), 'password');
  assert.ok(await show.locator('.eye-open').isVisible());
  assert.ok(await repeat.locator('.eye-closed').isVisible());
  await repeat.click();
  await show.press('Enter');
  assert.equal(await first.getAttribute('type'), 'password');
  assert.equal(await second.getAttribute('type'), 'text');
  assert.ok(await first.inputValue() === password && await second.inputValue() === password);
  await at('.clear-password[aria-controls=confirmPassword]').press('Space');
  await checkMasked();
  assert.equal(await second.inputValue(), '');
  assert.ok(await second.evaluate(input => document.activeElement === input));
  assert.ok(await first.inputValue() === password);
  await second.fill(password);
  await show.click();
  await at('.clear-password[aria-controls=newPassword]').click();
  await checkMasked();
  assert.equal(await first.inputValue(), '');
  assert.ok(await first.evaluate(input => document.activeElement === input));
  assert.ok(await second.inputValue() === password);
  await first.fill(password.slice(0, 15));
  await show.click();
  await page.emulateMedia({ colorScheme:'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'dark');
  for (const lang of ['zh-Hant', 'bo', 'ja', 'fr', 'es', 'de', 'ru', 'ko', 'en', 'zh-Hans']) {
    await inLanguage(lang);
    await checkWidth();
    assert.ok(await at('#resetPassword [data-text]').evaluateAll(nodes =>
      nodes.every(node => node.textContent && node.textContent !== node.dataset.text)), lang);
    assert.ok(await at('.password-field button').evaluateAll(buttons => buttons.every(button => {
      const { t } = window.JobsUI;
      const key = button.classList.contains('clear-password') ? 'clearField' :
        button.getAttribute('aria-pressed') === 'true' ? 'hideField' : 'showField';
      return t(key) !== key && button.getAttribute('aria-label') === t(key) + ' · ' + t(button.getAttribute('aria-controls'));
    })), lang);
    assert.equal(await first.getAttribute('type'), 'text');
    assert.ok(await first.inputValue() === password.slice(0, 15));
    assert.equal(await at('#passwordLength').textContent(),
      await page.evaluate(() => window.JobsUI.t('passwordShort').replace('{n}', (1).toLocaleString(document.documentElement.lang))));
  }
  await page.emulateMedia({ colorScheme:'light' });
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'light');
  assert.match(await at('#passwordLength').textContent(), /还差 1 个/);
  assert.equal(resetAttempts, attempts);

  // 浏览器与 Worker 使用同一段模拟冷却时间，不等待真实的一分钟。
  await page.clock.fastForward(61000);
  options.now = Math.floor(Date.now() / 1000) + 61;
  const reply = await submit('#resendCode', 'forgot', 202);
  await checkMasked();
  assert.equal(recoveries.length, 2);
  assert.ok(recoveries.every(mail => mail.to === owner && mail.link === null));
  const { code, id } = recoveries[1];
  assert.equal(reply.requestId, id);
  assert.ok(/^\d{6}$/.test(code));
  await at('#recoveryCode').fill(code);
  await first.fill(password.slice(0, 5));
  assert.match(await at('#passwordLength').textContent(), /还差 11 个/);
  await at('#submitPassword').click();
  assert.equal(await at('#newPassword').getAttribute('aria-invalid'), 'true');
  assert.match(await at('#recoveryError').textContent(), /至少需要 16 个字符，还差 11 个/);
  assert.ok(await first.evaluate(input => document.activeElement === input));
  await first.fill(password.slice(0, 16));
  assert.equal(await at('#passwordLength').textContent(), '');
  assert.equal(await at('#recoveryError').textContent(), '');
  assert.equal(resetAttempts, attempts);
  await enter(code, crypto.randomUUID());
  await at('#submitPassword').click();
  assert.equal(await at('#confirmPassword').getAttribute('aria-invalid'), 'true');
  await enter(code === '000000' ? '111111' : '000000');
  await submit('#submitPassword', 'reset-password', 401);
  await at('#recoveryCode[aria-invalid=true]').waitFor();
  await enter(code);
  await repeat.click();
  await submit('#submitPassword', 'reset-password', 200);
  await at('#login').waitFor();
  await checkMasked();
  await at('#resetSuccess:not(:empty)').waitFor();
  assert.ok(await at('#console').isHidden());
  for (const field of ['#recoveryEmail', '#recoveryCode', '#newPassword', '#confirmPassword', '#login [name=password]']) {
    assert.ok((await at(field).inputValue()) === '', field);
  }
  await assertNoSecrets(owner, password, id, code);
  await at('#login [name=password]').fill(env.ADMIN_PASSWORD);
  await submit('#login button', 'login', 401);
  await at('#loginError:not(:empty)').waitFor();
  await login(password);
  await assertNoSecrets(owner, password);
  delete options.now;
}
try {
  await mkdir(reports, { recursive: true });
  await page.clock.install();
  await page.goto(origin + '/admin');
  await at('#login').waitFor();
  assert.equal(await at('#login [name=password]').inputValue(), '');
  await capture('login');
  await at('#login [name=password]').fill('wrong');
  await at('#login button').click();
  await at('#loginError:not(:empty)').waitFor();
  await login();
  await at('#events .empty').waitFor();
  assert.ok(await at('[name=resend-enabled]').isDisabled());
  await assertNoSecrets();
  for (const app of Object.keys(appKeys)) await issue(app);

  const n = overviews;
  await page.clock.fastForward(31000);
  await at('#events tbody').waitFor();
  assert.ok(overviews > n);
  assert.equal(await at('#next').textContent(), 'Brevo');
  assert.ok((await at('#latest').textContent()).startsWith('Brevo'));
  assert.equal(await at('#preferred').textContent(), 'Gmail');
  await capture('desktop');
  await checkWidth();
  await at('#events summary').first().click();
  await at('#refresh').click();
  await at('#refresh:enabled').waitFor();
  assert.equal(await at('#events details[open]').count(), 1);
  await at('#search').fill('JobsIM');
  assert.equal(await at('#events tbody tr').count(), 3);
  await at('#search').fill('nonexistent');
  await at('#events .empty button').click();
  assert.equal(await at('#search').inputValue(), '');
  await at('[name=gmail-enabled]').uncheck();
  await at('#save').click();
  await at('#feedback.bad').waitFor();
  await at('[name=brevo-limit]').fill('0');
  assert.equal(await at('[name=brevo-limit]').evaluate(input => input.checkValidity()), false);
  await at('[name=brevo-limit]').fill('180');
  await at('[value=brevo]').check();
  await at('#auto').uncheck();
  await at('#refresh').click();
  await at('#refresh:enabled').waitFor();
  assert.equal(await at('[name=brevo-limit]').inputValue(), '180');
  await at('#save').click();
  await page.waitForFunction(() => document.getElementById('preferred').textContent === 'Brevo');
  await page.reload();
  await at('#console').waitFor();
  assert.equal(await at('[name=brevo-limit]').inputValue(), '180');
  assert.equal(await at('#auto').isChecked(), false);
  assert.equal(await at('[name=gmail-enabled]').isChecked(), false);
  await at('[name=brevo-limit]').fill('2');
  await at('#save').click();
  await page.waitForFunction(() => document.getElementById('next').textContent === '暂无可用通道');
  await at('[name=brevo-limit]').fill('180');
  await at('#save').click();
  await page.waitForFunction(() => document.getElementById('next').textContent === 'Brevo');
  assert.equal(await at('#preferred').textContent(), 'Brevo');
  await at('[name=gmail-limit]').fill('79');
  env.DB.prepare('UPDATE routing SET revision=revision+1').run();
  await at('#save').click();
  await at('#feedback.bad').waitFor();
  assert.equal(await at('[name=gmail-limit]').inputValue(), '79');
  await at('#reset').click();
  await page.waitForFunction(() => document.querySelector('[name=gmail-limit]').value === '100');
  assert.equal(await at('[name=gmail-limit]').inputValue(), '100');
  offline = true;
  await at('#refresh').click();
  await at('#warning:not(:empty)').waitFor();
  assert.equal(await at('#next').textContent(), '未知');
  offline = false;
  await at('#refresh').click();
  await page.waitForFunction(() => !document.getElementById('warning').textContent);
  await page.setViewportSize({ width: 390, height: 844 });
  await at('#theme').click();
  const menuBox = await at('#picker').boundingBox();
  const toggleBox = await at('#theme').boundingBox();
  assert.ok(Math.abs(menuBox.y - toggleBox.y - toggleBox.height) < 1);
  assert.ok(menuBox.x >= 0 && menuBox.x + menuBox.width <= 390);
  await at('#picker button').nth(0).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await at('html').getAttribute('data-scheme'), 'light');
  await at('#theme').click();
  assert.equal(await at('#picker button').count(), 3);
  await at('#picker button').nth(1).click();
  await page.reload();
  await at('#console').waitFor();
  assert.equal(await at('html').getAttribute('data-theme'), 'dark');
  await checkWidth();
  await capture('mobile');
  await page.setViewportSize({ width: 320, height: 710 });
  await at('#language').click();
  assert.equal(await at('#picker button').count(), 11);
  await page.keyboard.press('Escape');
  await at('#picker[inert]').waitFor({ state: 'attached' });
  for (const lang of ['zh-Hant', 'bo', 'ja', 'fr', 'es', 'de', 'ru', 'ko', 'zh-Hans', 'en']) {
    await inLanguage(lang);
    await checkWidth();
  }
  assert.equal(await at('#console h1').textContent(), 'Email verification');
  await capture('english');
  await page.evaluate(() => localStorage.setItem('jev.theme','glass'));
  await page.reload();
  await at('#console').waitFor();
  assert.equal(await at('html').getAttribute('lang'), 'en');
  assert.equal(await at('html').getAttribute('data-theme'), 'system');
  await page.setViewportSize({ width: 799, height: 940 });
  await checkWidth();
  await at('#theme').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'light');
  const light = await at('body').evaluate(n => getComputedStyle(n).color);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.scheme === 'dark');
  assert.notEqual(await at('body').evaluate(n => getComputedStyle(n).color), light);
  await page.emulateMedia({ colorScheme: 'light' });
  await inLanguage('zh-Hans');
  await at('#logout').click();
  await at('#login').waitFor();
  assert.equal(await at('#events').textContent(), '');
  await login();
  env.DB.prepare('DELETE FROM sessions').run();
  await at('#refresh').click();
  await at('#loginError:not(:empty)').waitFor();
  await assertNoSecrets();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + '/verify');
  assert.ok(await at('#submit').isHidden());
  assert.equal(confirmations, 0);
  await page.goto(origin + '/verify#token=not-valid');
  assert.ok(await at('#submit').isHidden());
  await page.goto(verificationLink);
  await at('#submit').waitFor();
  assert.equal(page.url(), origin + '/verify');
  assert.equal(confirmations, 0);
  await assertNoSecrets();
  assert.ok(!(await page.content()).includes(verificationLink.split('#token=')[1]));
  await capture('verify');
  interrupt = true;
  await at('#submit').click();
  await at('#submit:enabled').waitFor();
  interrupt = false;
  await at('#submit').click();
  await at('#submit').waitFor({ state: 'hidden' });
  assert.equal(await at('#title').textContent(), '邮箱已验证');
  assert.equal(confirmations, 2);
  await page.goto(origin + '/admin');
  await page.goto(verificationLink);
  await at('#submit').click();
  await at('#submit').waitFor({ state: 'hidden' });
  assert.equal(await at('#title').textContent(), '链接已失效或不完整');
  await checkRecovery();
  await checkPublicSite();
  assert.deepEqual(faults, []);
  console.log('PASS · Chromium ' + browser.version() + ' · login / session / routing / revision / polling / search / locales / themes / mobile / confirmation / recovery / public site');
} finally {
  if (faults.length) console.error(faults);
  await browser.close();
  env.DB.close();
}
