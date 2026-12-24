const encoder = new TextEncoder();

async function sign(payload, secret) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode('JEV1\n' + payload));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function sendGmail(env, mail, signal) {
  return signedRequest(env, mail, signal, ['sent', 'quota', 'rejected']);
}

export function probeGmail(env, signal) {
  const request = {operation:'check',id:crypto.randomUUID(),deadline:Date.now()+60000};
  return signedRequest(env, request, signal, ['ready','quota']);
}

async function signedRequest(env, mail, signal, allowed) {
  const payload = JSON.stringify({ ...mail, issuedAt: Date.now() });
  const signature = await sign(payload, env.GAS_SECRET);
  let response = await fetch(env.GAS_URL, {
    method: 'POST',
    redirect: 'manual',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, signature })
  });

  if ([401, 403, 404].includes(response.status)) return { status: 'unavailable' };
  // ContentService 使用一次性取件地址。只取回 JSON，禁止转交原始 POST 和签名。
  if (response.status === 302 || response.status === 303) {
    const target = new URL(response.headers.get('location'));
    if (target.origin !== 'https://script.googleusercontent.com' || target.username ||
        target.password || target.pathname !== '/macros/echo') return { status: 'unknown' };
    response = await fetch(target.href, { method: 'GET', redirect: 'manual', signal });
  }
  if (!response.ok) return { status: 'unknown' };
  const result = await response.json();
  if (result?.status === 'unavailable') return { status: 'unavailable' };
  if (result?.id !== mail.id || !allowed.includes(result.status)) {
    return { status: 'unknown' };
  }
  return { status: result.status };
}
