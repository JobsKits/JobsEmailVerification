# 下游接入示例

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、接入生命周期](#flow)
- [二、运行](#run)
- [三、客户端与业务后端](#clients)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

复制 [Client.mjs](./Node/Client.mjs) 到业务后端即可使用，无额外运行依赖。完整示例为 [example.mjs](./Node/example.mjs)，接口见 [v1](../接口契约/README.md)。

## 一、<span id="flow">接入生命周期</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```js
import { EmailVerification } from './Client.mjs'

const client = new EmailVerification({
  origin: process.env.JEV_ORIGIN,
  appId: process.env.JEV_APP_ID,
  apiKey: process.env.JEV_API_KEY
})
const action = { email: 'user@example.com', purpose: 'register', method: 'both' }
const key = crypto.randomUUID()
const { requestId } = await client.send(action, key)
// 将 action、key 和 requestId 记录在服务端，绑定最初的操作会话。
// 数字码路径调用 await client.verify(requestId, code)，链接路径由用户在邮件页确认。
const current = await client.status(requestId)
if (current.status === 'verified') {
  const result = await client.consume(requestId, action)
  if (result.status === 'consumed') {
    // 本业务以 requestId 去重并继续登记账户。
  }
}
```

## 二、<span id="run">运行</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

在受控服务端注入 `JEV_ORIGIN`、`JEV_APP_ID` 和 `JEV_API_KEY`。原点不含尾斜线。每个产品只配置自己的密钥。

```sh
node 代码/接入示例/Node/example.mjs
```

输入邮箱将真实发信并消耗额度，仅填获准收件的邮箱。输入收到的六位数字，或打开邮件并确认后在终端回车。此例只演示领取，不创建账号。离线验证用根目录 `npm test`，不需真实密钥。

## 三、<span id="clients">客户端与业务后端</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[官网 API 参考](https://jobskits.github.io/JobsEmailVerification/#api)提供 15 种平台或语言的示例。先选择「申请验证」「校验数字码」「查询状态」「领取结果」或「确认链接」，再切换平台。复制按钮只复制当前示例。官网不执行请求示例。

1. [Node.js](../../官网/examples.js) 用于服务端直连。客户端示例假设你的业务后端实现了相同路径。请把 `https://api.example.com` 换成自己的业务后端，按实际会话传入 `sessionToken`，替换邮箱、请求编号、验证码和链接令牌等示例数据。
2. 业务后端验证登录或注册会话，将 `requestId` 绑定到该会话、邮箱和用途。按操作白名单组装请求，服务端添加 `X-App-Id` 和业务密钥。不要透传客户端的鉴权头。发送时为本次操作生成唯一的 `idempotencyKey`，重试该操作时复用。
3. 校验或查询后，由业务后端调用 `consume` 并按领取结果完成业务操作。邮件链接默认打开验证服务的确认页。定制页面需要用户主动确认，`confirm` 只向验证服务提交一次性令牌。

| 平台 | 使用条件 |
| --- | --- |
| [iOS](../../官网/mobile.js) | Objective-C 使用 Foundation，Swift 使用异步 URLSession，示例以 iOS 15 及以上为基准 |
| [Android](../../官网/mobile.js) | Java 和 Kotlin 需要 INTERNET 权限。阻塞式网络调用放在后台线程 |
| [鸿蒙](../../官网/harmony.js) | ArkTS 和仓颉需声明 `ohos.permission.INTERNET`。参阅 [Network Kit](https://developer.huawei.com/consumer/cn/doc/doccenter-capabilities/http-request/) 和 [仓颉 API 22+](https://gitcode.com/Cangjie/CangjieCorpus/blob/3573e3daf45a4b1ea904fce3ef34401b8c320729/ohos/zh-cn/application-dev/reference/NetworkKit/cj-apis-net-http.md) |
| 跨端 | React Native 用 fetch，Flutter 用 Dart 的 `dart:io`，适用于原生应用。uni-app 和微信小程序需配置 HTTPS 请求域名 |
| Web | JavaScript、TypeScript、React、Vue 3。按项目配置同源业务入口或受控跨源策略 |

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
