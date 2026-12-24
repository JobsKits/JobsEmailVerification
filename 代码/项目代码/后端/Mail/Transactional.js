function requestFor(env, channel, mail) {
  const { id, to, subject, text, html } = mail;
  if (channel === 'brevo') {
    return {
      url: 'https://api.brevo.com/v3/smtp/email',
      credentials: { 'api-key': env.BREVO_API_KEY },
      payload: {
        sender: { email: env.BREVO_FROM },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
        headers: { IdempotencyKey: id }
      },
      receipt: 'messageId'
    };
  }
  return {
    url: 'https://api.resend.com/emails',
    credentials: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Idempotency-Key': id
    },
    payload: { from: env.RESEND_FROM, to: [to], subject, text, html },
    receipt: 'id'
  };
}

function quota(headers) {
  const delay = headers.get('retry-after') || headers.get('x-sib-ratelimit-reset');
  const seconds = /^\d+$/.test(delay) ? Number(delay) : Math.ceil((Date.parse(delay) - Date.now()) / 1000);
  return Number.isSafeInteger(seconds) && seconds > 0
    ? { status: 'quota', retryAfter: seconds }
    : { status: 'quota' };
}

export async function sendTransactional(env, channel, mail, signal) {
  const { url, credentials, payload, receipt } = requestFor(env, channel, mail);
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'manual',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'JobsEmailVerification/1.0',
      ...credentials
    },
    body: JSON.stringify(payload)
  });
  const { status, headers } = response;
  if (status === 429) return quota(headers);
  if (status === 401 || status === 403 || status === 404) return { status: 'unavailable' };
  if (response.ok) {
    const value = (await response.json())?.[receipt];
    return { status: typeof value === 'string' && value.trim() ? 'sent' : 'unknown' };
  }
  // 仅处理明确未接收的客户端错误。超时、重定向、幂等冲突和 5xx 都不能证明未受理。
  if (![400, 402, 422].includes(status)) return { status: 'unknown' };
  const error = await response.json();
  if (error?.code === 'duplicate_parameter') return { status: 'unknown' };
  if (error?.code === 'not_enough_credits') return quota(headers);
  if (/\b(?:recipient|recipients|to|email address)\b/i.test(error?.message ?? '') &&
      !/\b(?:sender|from|api key|domain verification)\b/i.test(error.message)) {
    return { status: 'rejected' };
  }
  return { status: 'unavailable' };
}
