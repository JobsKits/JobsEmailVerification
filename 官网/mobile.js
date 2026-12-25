// 仅生成客户端示例，业务后端负责鉴权、绑定操作会话和转发。
(() => {
  'use strict';

  const title = name => name[0].toUpperCase() + name.slice(1);
  const quote = value => JSON.stringify(String(value));
  const entries = body => Object.entries(body || {});
  const strings = (body, prefix, indent) => entries(body).map(([key, value]) =>
    `${indent}${prefix}${quote(key)}: ${prefix}${quote(value)}`).join(',\n');
  const url = ({path, name, requestId = '11111111-1111-4111-8111-111111111111'}) =>
    'https://api.example.com' + path + (name === 'status' ? '?requestId=' + encodeURIComponent(requestId) : '');

  function objc(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `#import <Foundation/Foundation.h>

void JEV${title(name)}(NSString *sessionToken,${send ? '\n             NSString *idempotencyKey,' : ''}
             void (^completion)(NSData *, NSError *)) {
    NSURL *url = [NSURL URLWithString:@"${url(request)}"];
    NSMutableURLRequest *req = [NSMutableURLRequest requestWithURL:url];
    req.HTTPMethod = @"${method}";
    NSString *bearer = [@"Bearer " stringByAppendingString:sessionToken];
    [req setValue:bearer forHTTPHeaderField:@"Authorization"];${send ? `
    [req setValue:idempotencyKey forHTTPHeaderField:@"Idempotency-Key"];` : ''}${body ? `
    [req setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    NSDictionary *payload = @{
${strings(body, '@', '        ')}
    };
    req.HTTPBody = [NSJSONSerialization dataWithJSONObject:payload options:0 error:NULL];` : ''}
    [[NSURLSession.sharedSession dataTaskWithRequest:req
        completionHandler:^(NSData *data, NSURLResponse *response, NSError *error) {
            NSInteger status = ((NSHTTPURLResponse *)response).statusCode;
            if (!error && (status < 200 || status >= 300)) {
                error = [NSError errorWithDomain:@"HTTP" code:status userInfo:nil];
            }
            completion(data, error);
        }] resume];
}`;
  }

  function swift(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import Foundation

func jev${title(name)}(
    sessionToken: String${send ? ',\n    idempotencyKey: String' : ''}
) async throws -> Data {
    guard let url = URL(string: "${url(request)}") else {
        throw URLError(.badURL)
    }
    var req = URLRequest(url: url)
    req.httpMethod = "${method}"
    req.setValue("Bearer " + sessionToken, forHTTPHeaderField: "Authorization")${send ? `
    req.setValue(idempotencyKey, forHTTPHeaderField: "Idempotency-Key")` : ''}${body ? `
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    let payload = [
${strings(body, '', '        ')}
    ]
    req.httpBody = try JSONEncoder().encode(payload)` : ''}
    let (data, response) = try await URLSession.shared.data(for: req)
    guard let http = response as? HTTPURLResponse,
          (200..<300).contains(http.statusCode) else {
        throw URLError(.badServerResponse)
    }
    return data
}`;
  }

  // Java 与 Kotlin 在 Android 工作线程发起请求，不依赖第三方 HTTP 库。
  const puts = (body, indent) => entries(body).map(([key, value]) =>
    `\n${indent}.put(${quote(key)}, ${quote(value)})`).join('');

  function java(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import java.io.*;
import java.net.*;
import org.json.*;

final class Jev${title(name)} {
    // Call on a worker thread.
    static JSONObject call(String sessionToken${send ? ', String idempotencyKey' : ''})
            throws IOException, JSONException {
        URI uri = URI.create("${url(request)}");
        HttpURLConnection req = (HttpURLConnection) uri.toURL().openConnection();
        try {
            req.setConnectTimeout(10000);
            req.setReadTimeout(15000);
            req.setInstanceFollowRedirects(false);
            req.setRequestMethod("${method}");
            req.setRequestProperty("Authorization", "Bearer " + sessionToken);${send ? `
            req.setRequestProperty("Idempotency-Key", idempotencyKey);` : ''}${body ? `
            req.setRequestProperty("Content-Type", "application/json");
            req.setDoOutput(true);
            JSONObject payload = new JSONObject()${puts(body, '                ')};
            try (OutputStream out = req.getOutputStream()) {
                out.write(payload.toString().getBytes("UTF-8"));
            }` : ''}
            int status = req.getResponseCode();
            if (status < 200 || status >= 300) throw new IOException("HTTP " + status);
            try (Reader in = new InputStreamReader(req.getInputStream(), "UTF-8")) {
                StringWriter text = new StringWriter();
                char[] buf = new char[1024];
                int n;
                while ((n = in.read(buf)) != -1) text.write(buf, 0, n);
                return new JSONObject(text.toString());
            }
        } finally {
            req.disconnect();
        }
    }
}`;
  }

  function kotlin(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import java.net.HttpURLConnection
import java.net.URI
import org.json.JSONObject

// Call on a worker thread.
fun jev${title(name)}(sessionToken: String${send ? ', idempotencyKey: String' : ''}): JSONObject {
    val uri = URI.create("${url(request)}")
    val req = uri.toURL().openConnection() as HttpURLConnection
    try {
        req.connectTimeout = 10_000
        req.readTimeout = 15_000
        req.instanceFollowRedirects = false
        req.requestMethod = "${method}"
        req.setRequestProperty("Authorization", "Bearer " + sessionToken)${send ? `
        req.setRequestProperty("Idempotency-Key", idempotencyKey)` : ''}${body ? `
        req.setRequestProperty("Content-Type", "application/json")
        req.doOutput = true
        val payload = JSONObject()${puts(body, '            ')}
        req.outputStream.use { it.write(payload.toString().toByteArray()) }` : ''}
        val status = req.responseCode
        check(status in 200..299) { "HTTP $status" }
        return req.inputStream.bufferedReader().use { JSONObject(it.readText()) }
    } finally {
        req.disconnect()
    }
}`;
  }

  function dart(request) {
    const {name, method, body} = request;
    const send = name === 'send';
    return `import 'dart:convert';
import 'dart:io';

Future<Map<String, dynamic>> jev${title(name)}({
  required String sessionToken,${send ? '\n  required String idempotencyKey,' : ''}
}) async {
  const timeout = Duration(seconds: 15);
  final client = HttpClient()..connectionTimeout = timeout;
  try {
    final uri = Uri.parse('${url(request)}');
    final req = await client.openUrl('${method}', uri);
    req.followRedirects = false;
    req.headers.set('Authorization', 'Bearer $sessionToken');${send ? `
    req.headers.set('Idempotency-Key', idempotencyKey);` : ''}${body ? `
    req.headers.contentType = ContentType.json;
    final payload = {
${strings(body, '', '      ')},
    };
    req.add(utf8.encode(jsonEncode(payload)));` : ''}
    final res = await req.close().timeout(timeout);
    final text = await utf8.decoder.bind(res).join().timeout(timeout);
    final status = res.statusCode;
    if (status < 200 || status >= 300) {
      throw HttpException('HTTP $status');
    }
    return jsonDecode(text) as Map<String, dynamic>;
  } finally {
    client.close(force: true);
  }
}`;
  }

  window.JevMobile = Object.freeze({objc, swift, java, kotlin, dart});
})();
