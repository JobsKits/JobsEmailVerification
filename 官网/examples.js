// 生成可复制的请求示例。官网不执行示例，不收集密钥或令牌。
(() => {
  'use strict';
  const platforms = {
    node: 'Node.js · 24+',
    objc: 'iOS · Objective-C', swift: 'iOS · Swift',
    java: 'Android · Java', kotlin: 'Android · Kotlin',
    arkts: 'HarmonyOS · ArkTS', cangjie: 'HarmonyOS · Cangjie',
    rn: 'React Native', dart: 'Flutter · Dart',
    js: 'Web · JavaScript', ts: 'Web · TypeScript',
    react: 'React', vue: 'Vue 3', uni: 'uni-app', wx: 'Weixin · JS'
  };
  const requestId='11111111-1111-4111-8111-111111111111';
  const data={
    send:{email:'test@example.com',purpose:'register',method:'both'},
    verify:{requestId,code:'123456'},
    status:null,
    consume:{requestId,email:'test@example.com',purpose:'register'},
    confirm:{token:requestId+'.'+'A'.repeat(43)}
  };

  function serverSample({name}) {
    const get = name === 'status';
    const body = {
      send: '{ email: "test@example.com", purpose: "register", method: "both" }',
      verify: '{ requestId: env.REQUEST_ID, code: env.CODE }',
      consume: '{ requestId: env.REQUEST_ID, email: "test@example.com", purpose: "register" }',
      confirm: '{ token: env.TOKEN }'
    };
    const headers = [];
    if (!get) headers.push('"Content-Type": "application/json"');
    if (name !== 'confirm') headers.push('"X-App-Id": env.JEV_APP_ID', 'Authorization: "Bearer " + env.JEV_API_KEY');
    if (name === 'send') headers.push('"Idempotency-Key": env.IDEMPOTENCY_KEY');
    return [
      'const env = process.env',
      'const url = new URL("/v1/email/' + name + '", env.JEV_ORIGIN)',
      ...(get ? ['url.searchParams.set("requestId", env.REQUEST_ID)'] : []),
      'const res = await fetch(url, {',
      '  method: "' + (get ? 'GET' : 'POST') + '",',
      '  headers: {',
      '    ' + headers.join(',\n    '),
      '  },',
      ...(get ? [] : ['  body: JSON.stringify(' + body[name] + '),']),
      '  redirect: "error"',
      '})',
      'if (!res.ok) throw Error(String(res.status))',
      'console.log(await res.json())'
    ].join('\n');
  }

  function clientSample({name,path,method,body},platform) {
    const url='https://api.example.com'+path+(body?'':'?requestId='+encodeURIComponent(requestId));
    const send=name==='send';
    const mini=platform==='wx'||platform==='uni';
    const ts=platform==='ts';
    const args=['sessionToken',...(send?['idempotencyKey']:[])]
      .map(arg=>ts?arg+': string':arg).join(', ');
    const title=name[0].toUpperCase()+name.slice(1);
    const headers=[
      'Authorization: "Bearer " + sessionToken',
      ...(body?['"Content-Type": "application/json"']:[]),
      ...(send?['"Idempotency-Key": idempotencyKey']:[])
    ];
    const payload=body ? JSON.stringify(body,null,2) : '';
    const prefix=s=>s.replaceAll('\n','\n    ');
    if(mini) {
      return [
        'function jev'+title+'('+args+') {',
        '  return new Promise((resolve, reject) => {',
        '    '+platform+'.request({',
        '      url: "'+url+'",',
        '      method: "'+method+'",',
        '      header: {',
        '        '+headers.join(',\n        '),
        '      },',
        ...(body?['      data: '+payload.replaceAll('\n','\n      ')+',']:[]),
        '      success({ statusCode, data }) {',
        '        if (statusCode >= 200 && statusCode < 300) resolve(data)',
        '        else reject(new Error("HTTP " + statusCode))',
        '      },',
        '      fail: reject',
        '    })',
        '  })',
        '}'
      ].join('\n');
    }

    const lines=[
      'async function jev'+title+'('+args+') {',
      '  const url = "'+url+'"',
      '  const res = await fetch(url, {',
      '    method: "'+method+'",',
      '    headers: {',
      '      '+headers.join(',\n      '),
      '    },',
      ...(body?['    body: JSON.stringify('+prefix(payload)+'),']:[]),
      ...(platform==='rn'?[]:['    redirect: "error"']),
      '  })',
      '  if (!res.ok) throw new Error("HTTP " + res.status)',
      '  return res.json()',
      '}'
    ];
    if(platform==='vue') return [
      'import { shallowRef } from "vue"','',...lines,'',
      'export function useEmail'+title+'() {',
      '  const result = shallowRef(null)',
      '  async function submit('+args+') {',
      '    result.value = await jev'+title+'('+args+')',
      '    return result.value',
      '  }',
      '  return { result, submit }',
      '}'
    ].join('\n');
    if(platform==='react') return [
      'import { useState } from "react"','',...lines,'',
      'export function useEmail'+title+'() {',
      '  const [result, setResult] = useState(null)',
      '  async function submit('+args+') {',
      '    const data = await jev'+title+'('+args+')',
      '    setResult(data)',
      '    return data',
      '  }',
      '  return { result, submit }',
      '}'
    ].join('\n');
    return 'export '+lines.join('\n');
  }

  const drivers={node:serverSample,...window.JevMobile,...window.JevHarmony};
  for (const key of ['rn','js','ts','react','vue','uni','wx']) drivers[key]=clientSample;
  for (const key of Object.keys(platforms)) {
    if (typeof drivers[key] !== 'function') delete platforms[key];
  }
  function snippet(platform,name) {
    if (!Object.hasOwn(platforms,platform)||!Object.hasOwn(data,name)) throw Error('Unknown example');
    const request={name,path:'/v1/email/'+name,method:name==='status'?'GET':'POST',body:data[name],requestId};
    return drivers[platform](request,platform);
  }
  window.JevExamples=Object.freeze({platforms:Object.freeze(platforms),snippet});
})();
