// 仅下游服务端使用。每个业务的密钥独立，不打进网页或客户端。
export class EmailVerification {
  #base
  #headers
  #transport

  constructor({ origin, appId, apiKey, transport = fetch }) {
    const url = new URL(origin)
    if (url.protocol !== 'https:' || origin !== url.origin || !appId || !apiKey) {
      throw Error('请提供 HTTPS 原点、业务编号与服务端密钥')
    }
    this.#base = origin + '/v1/email/'
    this.#headers = { 'X-App-Id': appId, Authorization: 'Bearer ' + apiKey }
    this.#transport = transport
  }

  async #call(path, body, extra = {}) {
    const response = await this.#transport(this.#base + path,{
      method:body ? 'POST':'GET', headers:{...this.#headers,'Content-Type':'application/json',...extra},
      body:body && JSON.stringify(body), signal:AbortSignal.timeout(40000), redirect:'error'
    })
    const result = await response.json()
    if (!response.ok) {
      throw Object.assign(Error(result.error?.code || 'invalid_response'), {
        status:response.status, retryAfter:response.headers.get('retry-after')
      })
    }
    return result
  }

  send({email,purpose,method='both'}, idempotencyKey) {
    if (!idempotencyKey) throw Error('请在业务端生成并保存本次操作的幂等键')
    return this.#call('send',{email,purpose,method},{'Idempotency-Key':idempotencyKey})
  }

  status(requestId) { return this.#call('status?requestId='+encodeURIComponent(requestId)) }
  verify(requestId,code) { return this.#call('verify',{requestId,code}) }
  consume(requestId,{email,purpose}) { return this.#call('consume',{requestId,email,purpose}) }
}
