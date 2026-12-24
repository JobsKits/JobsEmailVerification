# 下游接入示例

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、接入生命周期](#flow)
- [二、运行](#run)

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

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
