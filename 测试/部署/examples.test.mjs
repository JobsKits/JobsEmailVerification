import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source = file => readFileSync(new URL('../../官网/' + file, import.meta.url), 'utf8')
const site = {window: {}}
for (const file of ['mobile.js', 'harmony.js', 'examples.js']) {
  runInNewContext(source(file), site, {filename: file})
}
const {platforms, snippet} = site.window.JevExamples
const requestId = '11111111-1111-4111-8111-111111111111'
const bodies = {
  send: {email: 'test@example.com', purpose: 'register', method: 'both'},
  verify: {requestId, code: '123456'},
  status: null,
  consume: {requestId, email: 'test@example.com', purpose: 'register'},
  confirm: {token: requestId + '.' + 'A'.repeat(43)}
}
const path = name => '/v1/email/' + name + (name === 'status' ? '?requestId=' + requestId : '')
const client = 'https://api.example.com'
const server = 'https://service.invalid'

test('R13 15 个平台 × 5 个接口的代码、参数、幂等和凭据边界', () => {
  const markers = {
    node: 'process.env', objc: 'NSMutableURLRequest', swift: 'URLSession.shared',
    java: 'HttpURLConnection', kotlin: 'fun jev', arkts: '@kit.NetworkKit',
    cangjie: 'kit.NetworkKit.*', dart: 'dart:io', rn: 'export async function',
    js: 'export async function', ts: 'sessionToken: string', react: 'useState',
    vue: 'shallowRef', uni: 'uni.request', wx: 'wx.request'
  }
  assert.deepEqual(Object.keys(platforms).sort(), Object.keys(markers).sort())
  for (const [platform, marker] of Object.entries(markers)) {
    for (const [name, body] of Object.entries(bodies)) {
      const label = platform + '/' + name
      const code = snippet(platform, name)
      assert.ok(code.includes(marker), label)
      assert.match(code, body ? /\bPOST\b/i : /\bGET\b/i, label)
      assert.equal(/Idempotency-Key/i.test(code), name === 'send', label)
      assert.equal(/application\/json|ContentType\.json/.test(code), !!body, label)
      if (platform === 'node') {
        assert.match(code, /env\.JEV_ORIGIN/, label)
        for (const field of ['X-App-Id', 'JEV_APP_ID', 'JEV_API_KEY', 'Authorization']) {
          assert.equal(code.includes(field), name !== 'confirm', label + ' ' + field)
        }
        continue
      }
      assert.doesNotMatch(code, /JEV_API_KEY|JEV_APP_ID|X-App-Id|process\.env|workers\.dev/i, label)
      assert.deepEqual(code.match(/https?:\/\/[^'"\s]+/g), [client + path(name)], label)
      for (const field of ['Authorization', 'Bearer ', 'sessionToken']) {
        assert.ok(code.includes(field), label + ' ' + field)
      }
      assert.equal(code.includes('idempotencyKey'), name === 'send', label)
      // 同时覆盖字典、JSON 字符串及 Android 的 JSONObject.put(key, value)。
      const entries = code.matchAll(/"(email|purpose|method|requestId|code|token)"\s*[:,]\s*@?"([^"]*)"/g)
      assert.deepEqual(Object.fromEntries(Array.from(entries, ([, key, value]) => [key, value])), body ?? {}, label)
    }
  }
  assert.throws(() => snippet('__proto__', 'send'), /Unknown example/)
  assert.throws(() => snippet('node', 'constructor'), /Unknown example/)
})

// 仅在隔离上下文执行示例，所有网络接口和环境变量由测试提供。
async function execute(platform, name, status) {
  const calls = []
  const response = {requestId}
  const env = {
    JEV_ORIGIN: server, JEV_APP_ID: 'stub-app', JEV_API_KEY: 'stub-key',
    IDEMPOTENCY_KEY: 'retry-id', REQUEST_ID: requestId, CODE: '012345', TOKEN: 'stub-token'
  }
  let logged
  const context = {
    process: {env}, URL, console: {log(value) { logged = value }},
    useState: value => [value, () => {}], shallowRef: value => ({value}),
    async fetch(url, {method, headers, body}) {
      calls.push({url: String(url), method, headers, body: body && JSON.parse(body)})
      return {ok: status >= 200 && status < 300, status, json: async () => response}
    }
  }
  if (platform === 'uni' || platform === 'wx') {
    context[platform] = {request({url, method, header, data, success}) {
      calls.push({url, method, headers: header, body: data})
      success({statusCode: status, data: response})
    }}
  }
  const node = platform === 'node'
  let script = snippet(platform, name)
  if (!node) {
    const title = name[0].toUpperCase() + name.slice(1)
    const fn = ['vue', 'react'].includes(platform) ? 'useEmail' + title + '().submit' : 'jev' + title
    script = script.replace(/^import .*$/m, '').replace(/^export /m, '') +
      '\nreturn ' + fn + '("stub-session", "retry-id")'
  }
  const result = await runInNewContext('(async () => {\n' + script + '\n})()', context, {timeout: 1000})
  assert.deepEqual(node ? logged : result, response)
  const headers = {}
  if (!node) headers.Authorization = 'Bearer stub-session'
  else if (name !== 'confirm') Object.assign(headers, {'X-App-Id': 'stub-app', Authorization: 'Bearer stub-key'})
  if (name === 'send') headers['Idempotency-Key'] = 'retry-id'
  if (name !== 'status') headers['Content-Type'] = 'application/json'
  let body = bodies[name] ?? undefined
  if (node && name === 'verify') body = {requestId, code: env.CODE}
  if (node && name === 'confirm') body = {token: env.TOKEN}
  assert.deepEqual(structuredClone(calls), [{
    url: (node ? server : client) + path(name), method: body ? 'POST' : 'GET', headers, body
  }], platform + '/' + name)
}

for (const platform of ['node', 'js', 'rn', 'react', 'vue', 'uni', 'wx']) {
  test('R13 离线执行 ' + platform + ' 的五个请求并校验错误处理', async () => {
    for (const name of Object.keys(bodies)) {
      await execute(platform, name, name === 'send' ? 202 : 200)
      await assert.rejects(execute(platform, name, 403), /403/)
    }
  })
}

test('R13 十种界面语言均提供信封交互、平台分组及接入说明', () => {
  const locale = source('locale.js')
  for (const lang of ['zh-Hans', 'zh-Hant', 'bo', 'en', 'ja', 'fr', 'es', 'de', 'ru', 'ko']) {
    const window = {addEventListener() {}, dispatchEvent() {}}
    const document = {
      documentElement: {dataset: {}}, querySelectorAll: () => [], getElementById: () => null,
      addEventListener() {}
    }
    runInNewContext(locale, {
      window, document, Event, navigator: {language: 'en'},
      localStorage: {getItem: key => key === 'jev.language' ? lang : null},
      matchMedia: () => ({addEventListener() {}})
    })
    const {t} = window.JobsUI
    assert.equal(document.documentElement.lang, lang)
    const labels = ['gesture', 'closeEnvelope', 'openEnvelope', 'platform', 'backend', 'native',
      'hybrid', 'web', 'gateway', 'server', ...Object.keys(bodies)]
    for (const key of labels) {
      assert.ok(t(key)?.trim() && t(key) !== key, lang + '/' + key)
    }
    assert.match(t('gateway'), /api\.example\.com/)
    assert.notEqual(t('closeEnvelope'), t('openEnvelope'))
  }
})
