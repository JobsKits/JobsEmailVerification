// 两种鸿蒙示例都要求 ohos.permission.INTERNET，只向业务后端传递用户会话。
(() => {
  'use strict';

  const title = name => name[0].toUpperCase() + name.slice(1);
  const url = ({path, name, requestId = '11111111-1111-4111-8111-111111111111'}) =>
    'https://api.example.com' + path + (name === 'status' ? '?requestId=' + encodeURIComponent(requestId) : '');

  function arkts(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import { http } from '@kit.NetworkKit'

// ohos.permission.INTERNET
export async function jev${title(name)}(sessionToken: string${send ? ', idempotencyKey: string' : ''}): Promise<string> {
  const url = "${url(request)}"
  const headers: Record<string, string> = {
    "Authorization": "Bearer " + sessionToken${body ? ',\n    "Content-Type": "application/json"' : ''}${send ? ',\n    "Idempotency-Key": idempotencyKey' : ''}
  }${body ? `
  const payload: Record<string, string> = ${JSON.stringify(body, null, 2).replaceAll('\n', '\n  ')}` : ''}
  const client = http.createHttp()
  try {
    const res = await client.request(url, {
      method: http.RequestMethod.${method},
      header: headers,${body ? '\n      extraData: JSON.stringify(payload),' : ''}
      usingCache: false,
      expectDataType: http.HttpDataType.STRING
    })
    if (res.responseCode < 200 || res.responseCode >= 300) {
      throw new Error('HTTP ' + res.responseCode.toString())
    }
    return res.result as string
  } catch (error) {
    if (error instanceof Error) throw error
    throw new Error('Network request failed')
  } finally {
    client.destroy()
  }
}`;
  }

  function cangjie(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import kit.NetworkKit.*
import std.collection.HashMap

// API 22+ · ohos.permission.INTERNET
func jev${title(name)}(sessionToken: String,${send ? ' idempotencyKey: String,' : ''}
    done: (Bool, ?HttpResponse) -> Unit): Unit {
    let url = "${url(request)}"
    let headers = HashMap<String, String>([
        ("Authorization", "Bearer " + sessionToken)${body ? ',\n        ("Content-Type", "application/json")' : ''}${send ? ',\n        ("Idempotency-Key", idempotencyKey)' : ''}
    ])
    let options = HttpRequestOptions(
        method: RequestMethod.${method === 'GET' ? 'Get' : 'Post'},
        header: headers,${body ? `
        extraData: HttpData.StringData(#"${JSON.stringify(body)}"#),` : ''}
        usingCache: false,
        expectDataType: HttpDataType.StringValue
    )
    let client = createHttp()
    try {
        client.request(url, options, { err, response =>
            client.destroy()
            if (let Some(r) <- response) {
                done(err.isNone() && r.responseCode >= 200 && r.responseCode < 300, response)
            } else {
                done(false, None)
            }
        })
    } catch (e: Exception) {
        client.destroy()
        throw e
    }
}`;
  }

  window.JevHarmony = Object.freeze({ arkts, cangjie });
})();
