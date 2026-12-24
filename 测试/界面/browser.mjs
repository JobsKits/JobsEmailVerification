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
let confirmations = 0;
let overviews = 0;
let offline = false;
let interrupt = false;
const options = {
  async deliver(_env, channel, message) {
    if (channel === 'gmail') return { status: 'quota' };
    verificationLink = message.link;
    return { status: 'sent' };
  }
};
const faults = [];
const browser = await chromium.launch({ channel: process.env.JEV_BROWSER || 'chrome', headless: true });
const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' });

// 官网与后台分属不同来源。拦截全部外部请求，确认只有公开探针可跨域。
async function checkPublicSite() {
  const site = 'https://docs.invalid/';
  const root = new URL('../../官网/', import.meta.url);
  const address = ['https://example-test.demo.workers.dev', 'https://example.demo.workers.dev'];
  const sha = 'a'.repeat(40);
  const checked = [];
  const context = await browser.newContext({ locale:'zh-CN', serviceWorkers:'block' });
  try {
    const home = await context.newPage();
    home.setDefaultTimeout(5000);
    home.on('pageerror', error => faults.push(error.message));
    await context.route('**/*', async route => {
      const req = route.request();
      const u = new URL(req.url());
      const file = u.pathname.slice(1) || 'index.html';
      const index = address.indexOf(u.origin);
      if (req.method() === 'GET' && !req.headers().authorization && !req.headers().cookie) {
        if (u.origin + '/' === site) {
          if (['index.html','mark.svg','style.css','main.js','locale.js'].includes(file)) {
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
    for (const method of ['send','verify','status','consume','confirm']) {
      await home.locator('#tab-' + method).click();
      assert.ok((await home.locator('#snippet').textContent()).includes('/v1/email/' + method));
    }
    await home.locator('#end').click();
    await home.locator('#end:disabled').waitFor();
    await home.locator('#start').click();
    await home.locator('#start:disabled').waitFor();
  } finally {
    await context.close();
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
async function login() {
  await at('#login [name=password]').fill(env.ADMIN_PASSWORD);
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
async function assertNoSecrets() {
  assert.ok(await page.evaluate(() => !sessionStorage.length &&
    Object.keys(localStorage).every(key => ['jev.theme', 'jev.language'].includes(key)) && !document.cookie));
  const html = await page.content();
  for (const value of [env.ADMIN_PASSWORD, env.SIGNING_KEY, env.GAS_SECRET, ...Object.values(appKeys)]) {
    assert.ok(!html.includes(value));
  }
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
  await checkPublicSite();
  assert.deepEqual(faults, []);
  console.log('PASS · Chromium ' + browser.version() + ' · login / session / routing / revision / polling / search / locales / themes / mobile / confirmation / public site');
} finally {
  if (faults.length) console.error(faults);
  await browser.close();
  env.DB.close();
}
