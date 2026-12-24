# JobsEmailVerification · 邮箱验证服务

![API v1](https://img.shields.io/badge/API-v1-0756B8) ![Node 24](https://img.shields.io/badge/Node-24%2B-166534) ![Workers and D1](https://img.shields.io/badge/Workers-D1-AC4700)

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、模块与核心流程](#architecture)
  - [1.1、服务端架构](#backend)
  - [1.2、浏览器与账户边界](#frontend)
  - [1.3、投递策略与状态](#policy)
- [二、分平台部署](#deployment)
  - [2.1、MacOS](#deploy-macos)
  - [2.2、Linux](#deploy-linux)
  - [2.3、WindowsOS](#deploy-windowsos)
  - [2.4、GitHub Actions](#deploy-actions)
- [三、后台操作](#admin)
- [四、依赖与运行条件](#dependencies)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

让多个业务共用一套发信与验证服务。每个业务独立管理用户、密码、登录会话和验证后的操作。

- 一封邮件可只发六位验证码、只发确认链接，或同时提供两种方式。任一方式成功后另一种失效。
- 下游按 [v1 接口](./代码/接口契约/README.md) 发起、校验、查询和领取结果。凭证与业务、用途和原请求绑定。
- 总控后台可手动选首选通道、启停备用通道、调整每日上限，并查看业务用量与切换原因。
- 管理和确认页支持桌面、手机浏览器。MacOS、Linux 和 WindowsOS 提供环境体检、部署、反部署与数据库归零入口。
- [GitHub Actions](./部署/README.md#actions) 支持 main 推送验收、手动体检与自动部署。首次接入需配置 production 环境并开启发布开关。
- 主部署为 [**Cloudflare Workers**](https://developers.cloudflare.com/workers/) + [**D1**](https://developers.cloudflare.com/d1/) + [**Google Apps Script**](https://developers.google.com/apps-script/reference/mail/mail-app) + [**Gmail**](https://mail.google.com/)。自有服务器可运行同一个处理器与本地数据库。

[需求及验收](./需求/项目需求与开发评审/README.md) · [接口文件](./代码/接口契约/openapi.json) · [下游示例](./代码/接入示例/README.md) · [部署手册](./部署/README.md) · [验证范围](./测试/README.md) · [上线清单](./TODO/TODO.md)

## 一、<span id="architecture">模块与核心流程</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

### 1.1、<span id="backend">服务端架构</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```mermaid
flowchart TB
    A["业务 A 后端 · 账户库 A"] --> V["HTTPS /v1/email"]
    B["业务 B 后端 · 账户库 B"] --> V
    V --> E["验证核心 · 鉴权、幂等、期限、单次领取"]
    O["总控 /admin"] --> P["管理 API · 会话、策略、事件"]
    E --> R["通道路由 · 首选、预占额度与冷却"]
    E --> D[("云端 D1 或自托管 SQLite")]
    P --> D
    R --> D
    R --> G["Google Apps Script · 签名与防重放"]
    G --> M["Gmail"]
    R --> S["可选 Brevo / Resend"]
    M --> U["收件人"]
    S --> U
```

[HTTP 入口](./代码/项目代码/后端/Worker/index.js)与[投递适配器](./代码/项目代码/后端/Mail/index.js)分离。换已有通道只调整后台策略。接入新供应商时在本项目内增加适配器、配置、管理选项和测试。下游继续提交同样的字段，无需识别供应商。统一账户中心未来可以作为一个新业务接入。

### 1.2、<span id="frontend">浏览器与账户边界</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```mermaid
flowchart LR
    M["运营人员"] --> A["/admin 管理页"]
    A -->|"受保护的会话 Cookie"| C["管理 API"]
    A --> L["本地偏好 · 语言和主题"]
    U["用户"] --> Web["原业务 App 或网页"]
    Web --> S["原业务服务端绑定操作会话"]
    S --> V["v1 业务接口"]
    U --> K["/verify 主动确认"]
    K -->|"一次性令牌"| T["确认接口"]
    T --> X["同一条验证记录"]
    V --> X
```

收件人点击邮件链接后还需按一次「确认邮箱」，邮件预览本身不会通过验证。业务后端保留原操作会话，只在领取成功后继续。邮件链接不会登录其他产品或合并账号。管理密码、业务密钥与发信密钥相互独立。两页直接由验证服务提供，不需要额外开通静态站点。

### 1.3、<span id="policy">投递策略与状态</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```mermaid
flowchart TD
    A["下游提交邮箱、用途和幂等键"] --> B{"已受理过相同请求？"}
    B -->|是| C["返回同一编号或原失败"]
    B -->|否| D{"有可预占的通道？"}
    D -->|否| I["请求失败，总控显示告警"]
    D -->|是| E["预占名额后提交邮件"]
    E -->|明确超额或通道拒绝服务| F{"已开启自动切换？"}
    F -->|是| G["冷却当前通道，继续检查下一路"]
    G --> D
    F -->|否| I
    E -->|收件人被拒| I
    E -->|已受理或投递结果未知| H["等待验证，不自动重复投递"]
    H --> J["数字码或主动确认成功"]
    J --> K["原业务在有效期内领取一次"]
```

首选 Gmail，默认允许自动切换。按首选优先，再依次检查 Gmail、[**Brevo**](https://developers.brevo.com/)、[**Resend**](https://resend.com/docs) 中尚未尝试的通道。跳过未配置、停用、已耗尽和冷却中的通道。配额恢复后新请求重新优先选择首选。当前请求不会因后台改版而无条件重发。

| 约束 | 初始值与含义 |
| --- | --- |
| 验证期限 | 发送申请起 5 分钟，输错 5 次锁定。验证后仍应在原期限内领取 |
| 邮箱频率 | 同业务同邮箱每 60 秒一次，每日 5 次，跨业务合计每日 15 次 |
| 通道日上限 | Gmail 100、Brevo 300、Resend 100。按 UTC 日统计预占尝试，保守计入未明确受理的请求 |
| 供应商拒绝 | 优先使用明确重试间隔，未指定时超额冷却 24 小时，通道不可用冷却 5 分钟 |
| 故障处理 | 收件地址拒绝或投递结果不明时停止切换。没有可用通道时返回失败，已发凭证仍可验证 |

上限是本实例的控制值，不能代表供应商实时余额。个人账号的 [Apps Script 发送额度](https://developers.google.com/apps-script/guides/services/quotas)按收件人次计算，脚本发信前再次检查。只有配置了备用通道才能接替。预留其他业务用量，尤其注意 [Brevo 超额后可能排队](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) 与 [Resend 的域名要求](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)。确认账户付费上限和发送授权后再启用。

## 二、<span id="deployment">分平台部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

在工程外[生成独立配置](./部署/配置/README.md)，用发件账号[授权并发布脚本桥](./部署/GoogleAppsScript/README.md)，再按目标选择 `--target cloud` 或 `--target server`。先 `--check`、`--prepare`、`--doctor`，核对目标后再 `--deploy`。云端由 Worker 托管。服务器版运行 HTTPS 进程，默认回环监听，须另配正式证书、网络入口及守护进程。两套数据库相互独立。

### 2.1、<span id="deploy-macos">MacOS</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[MacOS 操作说明](./部署/MacOS/README.md) · [部署快捷入口](./部署/MacOS/【MacOS】部署（快捷入口）.command)

```mermaid
flowchart TD
    A["MacOS · zsh 快捷入口"] --> B["--check 核对路径、架构和锁文件"]
    B --> C["--prepare 准备工具与依赖"]
    C --> D{"--doctor 检查目标和凭据"}
    D -->|失败| E["保留原实例，查明原因"]
    D -->|cloud| F["--deploy 备份已有数据、迁移 D1、发布 Worker"]
    D -->|server| G["--deploy 生成快照、迁移 SQLite、启动 HTTPS"]
    F --> H{"检查健康与后台入口"}
    G --> H
    H -->|通过| I["显示访问地址和二维码"]
    H -->|异常| J["检查回执与日志，核对目标后回滚"]
```

### 2.2、<span id="deploy-linux">Linux</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[Linux 操作说明](./部署/Linux/README.md) · [部署快捷入口](./部署/Linux/部署（快捷入口）.sh)

```mermaid
flowchart TD
    A["Linux · Bash 快捷入口"] --> B["--check 核对路径、架构和锁文件"]
    B --> C["--prepare 准备工具与依赖"]
    C --> D{"--doctor 检查目标和凭据"}
    D -->|失败| E["保留原实例，查明原因"]
    D -->|cloud| F["--deploy 备份已有数据、迁移 D1、发布 Worker"]
    D -->|server| G["--deploy 生成快照、迁移 SQLite、启动 HTTPS"]
    F --> H{"检查健康与后台入口"}
    G --> H
    H -->|通过| I["显示访问地址和二维码"]
    H -->|异常| J["检查回执与日志，核对目标后回滚"]
```

### 2.3、<span id="deploy-windowsos">WindowsOS</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[WindowsOS 操作说明](./部署/WindowsOS/README.md) · [部署快捷入口](./部署/WindowsOS/部署（快捷入口）.cmd)

```mermaid
flowchart TD
    A["WindowsOS · PowerShell 快捷入口"] --> B["--check 核对路径、架构和锁文件"]
    B --> C["--prepare 准备工具与依赖"]
    C --> D{"--doctor 检查目标和凭据"}
    D -->|失败| E["保留原实例，查明原因"]
    D -->|cloud| F["--deploy 备份已有数据、迁移 D1、发布 Worker"]
    D -->|server| G["--deploy 生成快照、迁移 SQLite、启动 HTTPS"]
    F --> H{"检查健康与后台入口"}
    G --> H
    H -->|通过| I["显示访问地址和二维码"]
    H -->|异常| J["检查回执与日志，核对目标后回滚"]
```

### 2.4、<span id="deploy-actions">GitHub Actions</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[配置密钥与恢复步骤](./部署/README.md#actions) · [打开 Deploy Cloudflare](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) · [工作流源码](./.github/workflows/Deploy.yml)

```mermaid
flowchart TD
    A["main 推送或手动运行"] --> B{"同一提交通过 CI"}
    B -->|否| C["停止，修复后重新验收"]
    B -->|是| D{"运行模式"}
    D -->|未开启自动部署或 verify| E["仅验收"]
    D -->|doctor 或 deploy| F["核对 main、生产配置、Worker 与 D1，试打包"]
    F -->|体检通过| G["doctor 结束"]
    F -->|正式发布| H["新建专用库或核对恢复点"]
    H --> I["增量迁移，发布 Worker 与凭据"]
    I --> J{"版本、绑定和 HTTPS 探针通过"}
    J -->|是| K["发布完成"]
    J -->|否| L["停止后续发布，核对版本并人工恢复"]
    F -->|检查失败| C
```

## 三、<span id="admin">后台操作</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

用配置中的 `PUBLIC_ORIGIN` 加 `/admin` 打开总控，以 `admin` 和 `ADMIN_PASSWORD` 登录。先核对通道状态，再选择首选和备用，设置上限并保存。两名管理员同时编辑时，旧版本保存会被拒绝，刷新后核对改动。首次增加密钥需通过私有配置发布。切换已配置的通道无需重启。

查看顶部的首选、下一次预计发送和最近一次受理，结合业务编号或请求编号检索最近 100 条事件。后台每 30 秒刷新，失联时显示未知。每小时清理到期数据。存活看 `/healthz`，配置、数据库与通道可用性看 `/readyz`，真实投递另以授权收件测试为准。

## 四、<span id="dependencies">依赖与运行条件</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 依赖 | 版本与用途 | 依据 |
| --- | --- | --- |
| [**Node.js**](https://nodejs.org/) | 24 及以上，部署、测试与自托管。运行代码只用内置 API | [package.json](./package.json) |
| [**Wrangler**](https://developers.cloudflare.com/workers/wrangler/) | 4.177.0，云部署及本地打包 | [依赖锁](./package-lock.json) |
| [**Miniflare**](https://developers.cloudflare.com/workers/testing/miniflare/) | 5.20261217.1，隔离 Worker 联调 | [依赖锁](./package-lock.json) |
| [**qrcode**](https://www.npmjs.com/package/qrcode) | 1.5.4，部署地址二维码 | [依赖锁](./package-lock.json) |
| D1 或 [**SQLite**](https://sqlite.org/) | 云服务由平台维护，自托管随 Node 版本，初始结构 0001 | [存储说明](./代码/项目代码/README.md#db) |
| Google Apps Script | V8，发信账号授权 MailApp | [清单](./代码/项目代码/GoogleAppsScript/appsscript.json) |

本机通过离线服务、浏览器、回环 HTTPS 及 Worker 本地运行时测试。真实外部投递、生产云资源和目标系统原生验收见[测试记录](./测试/README.md)。[源码包与校验](./.github/Distribution/README.md)说明如何保留可复验的部署副本。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
