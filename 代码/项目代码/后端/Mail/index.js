import { mailbox, message } from './Message.js';
import { sendGmail } from './Gmail.js';
import { sendTransactional } from './Transactional.js';

function apiKey(value) {
  return typeof value === 'string' && /^[!-~]+$/.test(value);
}

export function configured(env, channel) {
  switch (channel) {
    case 'gmail':
      return typeof env?.GAS_URL === 'string' &&
        /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.GAS_URL) &&
        typeof env.GAS_SECRET === 'string' && /^\S{32,}$/.test(env.GAS_SECRET);
    case 'brevo':
      return apiKey(env?.BREVO_API_KEY) && mailbox(env.BREVO_FROM);
    case 'resend':
      return apiKey(env?.RESEND_API_KEY) && mailbox(env.RESEND_FROM);
    default:
      return false;
  }
}

// 路由和额度由上层统一管理。投递开始后出现通信异常，保留原请求并禁止补发。
export async function deliver(env, channel, input) {
  if (!configured(env, channel)) return { status: 'unavailable' };
  if (!mailbox(input?.to)) return { status: 'rejected' };
  const mail = message(input, env.PUBLIC_ORIGIN);
  if (!mail) return { status: 'rejected' };
  try {
    const signal = AbortSignal.timeout(10_000);
    return channel === 'gmail'
      ? await sendGmail(env, mail, signal)
      : await sendTransactional(env, channel, mail, signal);
  } catch {
    return { status: 'unknown' };
  }
}
