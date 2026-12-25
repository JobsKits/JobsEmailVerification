# 运行模块与存储

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、模块边界](#modules)
- [二、数据库与版本](#db)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

业务后端保管各自的密钥和登录会话。验证服务只关心一次邮箱归属证明，内部接口与下游 [v1 合同](../接口契约/README.md) 分开维护。

## 一、<span id="modules">模块边界</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 模块 | 入口 | 责任 |
| --- | --- | --- |
| Web | [总控](./前端/Web/admin.html)、[确认页](./前端/Web/verify.html) | 通过服务端访问。没有演示凭据或本地放行逻辑 |
| HTTP | [Worker](./后端/Worker/index.js)、[管理](./后端/Worker/admin.js)、[密码找回](./后端/Worker/recovery.js) | 同源限制、鉴权、会话、版本路由、响应头和健康探针 |
| 业务 | [验证](./后端/Worker/verification.js)、[通道](./后端/Worker/routing.js) | 状态转换、原子预占、额度、自动切换与审计 |
| 投递 | [Mail](./后端/Mail/index.js)、[脚本桥](./GoogleAppsScript/Code.gs) | 模板、请求签名、配额、去重和响应分类 |
| 自有服务器 | [HTTPS 入口](./后端/Server/main.mjs)、[存储适配](./后端/Server/store.mjs) | 仅适配 TLS、文件资源、迁移和 SQLite，复用原 HTTP 处理器 |

替换已有邮件供应商时保持内部 `configured(env,id)` 和 `deliver(env,id,message)` 边界。投递结果为受理、明确超限、通道不可用、收件被拒或未知。新增一种通道需同步配置校验、数据库迁移、控制台、部署白名单和回归用例。下游不接收通道字段。统一账户中心未来可独立接入，现有服务不签发跨产品登录态。

## 二、<span id="db">数据库与版本</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[初始迁移 0001](../../部署/Cloudflare/Migrations/0001_init.sql) 是两个适配器的共同定义。云端使用 [**D1**](https://developers.cloudflare.com/d1/) 的托管引擎与绑定 API，不锁定平台内部引擎。自有服务器用 [**Node.js**](https://nodejs.org/api/sqlite.html) 24 以上提供的 `node:sqlite` 和 WAL，按文件名顺序在事务中执行未应用的迁移。已部署的迁移不可覆盖，新增编号推进。自有实例与云实例之间没有自动复制或热切换。换运行环境时先停发，等待旧请求过期，再迁移配置、用量和记录，最后切换同一域名。

| 表 | 主要约束与用途 | 生命周期 |
| --- | --- | --- |
| `challenges` | 随机请求主键、业务与幂等摘要唯一，保存状态、用途、带密钥的收件地址及凭证摘要 | 5 分钟有效，创建满 24 小时进入清理 |
| `channels`、`routing` | 渠道日上限、使用量、冷却截止及策略版本，条件更新保护竞争 | 跨重启保留，日界线 UTC |
| `events` | 业务编号、请求编号、通道、动作与结果 | 7 天，后台展示最近 100 条 |
| `admin_credential`、`admin_recovery` | [迁移 0002](../../部署/Cloudflare/Migrations/0002_admin_recovery.sql)增加单管理员凭据、找回码摘要和尝试计数，独立于业务请求 | 凭据跨发布保留，找回码五分钟内有效，重置时全部作废 |
| `sessions`、`throttles` | 管理会话摘要、限流摘要 | 会话 1 小时，限流按窗口到期 |

每小时分批清理，每表每轮最多 2000 行，数据多时保留时间会延长。业务有效期按服务器时间即时判定。时间以 Unix 秒存储，外部响应使用 UTC 格式。Gmail 桥短期保存请求编号与到期毫秒数，收到新请求时清理。发件平台仍会处理收件地址和邮件内容，应按实际账号的留存政策管理。

浏览器只把主题和语言偏好保存在本地，登录使用 Secure、HttpOnly、SameSite=Strict Cookie。脚本无法读取 Cookie，收件令牌从页面地址移除后仅保留在当前页面内存。运维配置、TLS 和备份在工程外。数据归零会重建默认路由并清空验证、找回码、用量、事件和会话，保留管理员当前凭据。真实供应商配额不随之重置。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
