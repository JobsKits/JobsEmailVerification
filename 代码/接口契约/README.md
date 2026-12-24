# 下游服务端接口 v1

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、接入前提](#auth)
- [二、操作](#api)
- [三、错误和兼容性](#errors)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

[OpenAPI 3.1](./openapi.json) · [可运行客户端](../接入示例/README.md) · [服务架构](../../README.md)

## 一、<span id="auth">接入前提</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

主机使用部署配置中的 `PUBLIC_ORIGIN`。每次从业务后端携带 `X-App-Id` 和 `Authorization: Bearer <独立密钥>`。前端只接触本业务的会话，严禁把服务端密钥下发到网页或 App。POST 使用 `Content-Type: application/json`，正文上限 8192 字节。确认页只提交一次性令牌。

业务端保存请求编号与当前操作、邮箱、用途、用户会话的映射。重新发送后替换原编号。最终领取时从映射取值，忽略用户自行替换的编号、邮箱或用途。邮箱只证明当前可访问，敏感操作仍需业务端已有的身份验证和授权。

## 二、<span id="api">操作</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 请求 | 输入 | 成功 |
| --- | --- | --- |
| `POST /v1/email/send` | 必带 `Idempotency-Key` 头及 `email`、`purpose`，可选 `method` | 202，保留 `requestId` |
| `POST /v1/email/verify` | `requestId`、`code` 六位数字字符串，保留前导零 | 200，`verified` |
| `GET /v1/email/status?requestId=…` | 当前业务保存的请求编号 | 200，只读状态 |
| `POST /v1/email/consume` | `requestId`、原始 `email` 和 `purpose` | 200，`consumed`，仅一个调用成功 |
| `POST /v1/email/confirm` | 内置确认页用 `token` 提交，普通业务无需调用 | 200，仅返回 `{"status":"verified"}` |

发送示例，选择 `code` 只发数字、`link` 只发链接、`both` 同封任选，默认 `both`。不允许自定义跳转地址。邮箱为单个 ASCII 地址。域名转小写，本地部分保留大小写。业务编号与用途为 1 至 64 位 ASCII 字母、数字、下划线、短横线，首位为字母或数字。

```json
{"email":"user@example.com","purpose":"register","method":"both"}
```

下游四个接口返回同一形状的记录。示例中时间和编号仅用于展示。

```json
{
  "requestId": "325ad95d-0147-4373-b7ac-8ab71cce96e2",
  "purpose": "register",
  "method": "both",
  "status": "pending",
  "expiresAt": "2026-12-24T12:05:00.000Z"
}
```

- 每次新操作生成独立的随机 UUID 作为幂等键，允许 8 至 128 位字母、数字及 `:_-`。发送超时用原键和原参数重试。相同键在记录保留期内返回同一编号的当前状态，不重发。失败键仍返回失败。用户主动重发才使用新键。
- `sending` 表示占位中，`pending` 表示等待验证，其中可能包含通道受理结果未知。202 不保证送达。查询可每隔 3 至 5 秒一次，达到期限即停止。只在原操作仍有效时领取。
- `verified` 允许领取，领取截止仍是签发后 5 分钟。只有本次 `consume` 返回 200 与 `consumed` 才执行原操作，业务侧以请求编号去重。若领取响应丢失，查询结果仅供对账，未经业务端确认不得重复授权，必要时重新验证。
- `expired`、`locked`、`superseded`、`failed` 均需新请求。输错 5 次锁定整条请求。链接由邮件页面主动确认，扫描器的 GET 不消耗凭证。
- 业务 API 每分钟 600 次，创建请求每业务每分钟 60 次。每业务同邮箱间隔 60 秒、每日 5 次，跨业务同邮箱每日 15 次。含投递失败的占位，每日按 UTC 归零。业务仍需按终端来源和操作会话限制刷信。

## 三、<span id="errors">错误和兼容性</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

按 `error.code` 分支，不依赖提示文本。未知错误保守拒绝。下游不要根据通道、邮件样式或 URL 片段内部格式做判断。

| HTTP | 常见错误码 | 处理 |
| --- | --- | --- |
| 400 / 413 / 415 | `invalid_request`、`invalid_json`、`invalid_idempotency_key`、`too_large`、`json_required` | 修正格式或请求体 |
| 401 / 403 | `unauthorized`、`origin_denied` | 检查业务密钥或访问原点 |
| 404 / 405 | `not_found`、`method_not_allowed` | 查询权限与方法，其他业务编号不披露 |
| 409 | `idempotency_conflict`、`not_pending`、`not_consumable` | 检查幂等参数和当前状态，不重复授权 |
| 410 / 422 / 423 | `expired`、`invalid_or_expired`、`invalid_code`、`locked` | 仅输错且未锁时可继续尝试 |
| 429 | `rate_limited` | 遵守 `Retry-After` 秒数 |
| 503 | `delivery_failed`、`configuration_required`、`service_unavailable` | 查总控、服务探针及原幂等请求。禁止盲目循环发信 |

v1 保持必填字段、状态含义和身份边界稳定。新增可选返回字段时调用方忽略未知字段。破坏性变更另开版本，旧版本先并行验证再协商迁移。管理 API 和内部通道协议独立演进。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
