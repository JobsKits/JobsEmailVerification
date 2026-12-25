# JobsEmailVerification · 邮箱验证服务

![API v1](https://img.shields.io/badge/API-v1-0756B8) ![Node 24](https://img.shields.io/badge/Node-24%2B-166534) ![Workers and D1](https://img.shields.io/badge/Workers-D1-AC4700)

[![main 推送](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml/badge.svg?branch=main&event=push)](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) [![测试 API](https://jobskits.github.io/JobsEmailVerification/sandbox.svg)](https://jobskits.github.io/JobsEmailVerification/#deploy) [![正式 API](https://jobskits.github.io/JobsEmailVerification/production.svg)](https://jobskits.github.io/JobsEmailVerification/#deploy)

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、快速开始](#quick-start)
- [二、模块与核心流程](#architecture)
  - [2.1、服务端架构](#backend)
  - [2.2、浏览器与账户边界](#frontend)
  - [2.3、投递策略与状态](#policy)
- [三、分平台部署](#deployment)
  - [3.1、MacOS](#deploy-macos)
  - [3.2、Linux](#deploy-linux)
  - [3.3、WindowsOS](#deploy-windowsos)
  - [3.4、GitHub Actions](#deploy-actions)
- [四、后台操作](#admin)
- [五、依赖与运行条件](#dependencies)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

让多个业务共用一套发信与验证服务。每个业务独立管理用户、密码、登录会话和验证后的操作。

- 一封邮件可只发六位验证码、只发确认链接，或同时提供两种方式。任一方式成功后另一种失效。
- 下游按 [v1 接口](./代码/接口契约/README.md) 发起、校验、查询和领取结果。凭证与业务、用途和原请求绑定。
- 总控后台可手动选首选通道、启停备用通道、调整每日上限，并查看业务用量与切换原因。
- 管理和确认页支持桌面、手机浏览器。MacOS、Linux 和 WindowsOS 提供环境体检、部署、反部署与数据库归零入口。
- [GitHub Actions](./部署/README.md#actions) 在 main 推送后验收同一提交，按各自开关发布测试和正式 Worker，并更新官网。首次接入只需为各环境配置一次凭据和权限。
- 主部署为 [**Cloudflare Workers**](https://developers.cloudflare.com/workers/) + [**D1**](https://developers.cloudflare.com/d1/) + [**Google Apps Script**](https://developers.google.com/apps-script/reference/mail/mail-app) + [**Gmail**](https://mail.google.com/)。自有服务器可运行同一个处理器与本地数据库。

[需求及验收](./需求/项目需求与开发评审/README.md) · [接口文件](./代码/接口契约/openapi.json) · [下游示例](./代码/接入示例/README.md) · [部署手册](./部署/README.md) · [验证范围](./测试/README.md) · [上线清单](./TODO/TODO.md)

## 一、<span id="quick-start">快速开始</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

**[打开官网](https://jobskits.github.io/JobsEmailVerification/)** · [多端示例](https://jobskits.github.io/JobsEmailVerification/#api) · [部署记录](https://jobskits.github.io/JobsEmailVerification/deployment.json) · [下载 OpenAPI](https://jobskits.github.io/JobsEmailVerification/openapi.json) · [下载源码](https://github.com/JobsKits/JobsEmailVerification/archive/refs/heads/main.zip)

| 使用场景 | 入口与结果 |
| --- | --- |
| 业务接入 | [正式 API 就绪检查](https://jobs-email-verification.295060456.workers.dev/readyz) · [总控后台](https://jobs-email-verification.295060456.workers.dev/admin)。后端设置 `JEV_ORIGIN=https://jobs-email-verification.295060456.workers.dev`，按 [v1 契约](./代码/接口契约/README.md)带正式业务密钥请求。 |
| 测试接口 | [JobsEmailVerificationTest 健康检查](https://jobs-email-verification-test.295060456.workers.dev/healthz) · [就绪检查](https://jobs-email-verification-test.295060456.workers.dev/readyz)。用独立测试密钥和 `@example.com` 地址验证流程，模拟投递，不寄出邮件。首次创建成功后，按所选方式从响应头 `X-JEV-Sandbox-Code` 或 `X-JEV-Sandbox-Link` 取得模拟内容。 |
| 客户端接入 | 在[官网 API 参考](https://jobskits.github.io/JobsEmailVerification/#api)选择平台和操作，复制当前示例。首页信封可拖动旋转、点击开合，演示不发邮件。[业务后端适配说明](./代码/接入示例/README.md#clients) |
| 自有服务器 | 解压完整源码，打开[对应平台的部署快捷入口](#deployment)，跟随提示补齐缺项。 |
| 更新云端 | 本仓已开启两套 API 的自动发布。推送到 `main` 后，在[工作流](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml)核对同一提交下的测试、正式与官网作业。上方徽章反映官网构建时的检测，官网可重新检查。 |

[官网的部署状态](https://jobskits.github.io/JobsEmailVerification/#deploy)可复制两套地址。移植到其他账号时请改用自己的服务地址和凭据。官网只展示公开信息。请勿把业务密钥、总控密码或脚本密钥放进网页、客户端和仓库。API 就绪表示服务及配置通过检查，实际到信需在收件端确认。

## 二、<span id="architecture">模块与核心流程</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

### 2.1、<span id="backend">服务端架构</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

![独立业务后端经验证服务、数据库和邮件通道向收件人发送邮件](./需求/项目需求与开发评审/图表/backend.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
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
~~~~

</details>

[HTTP 入口](./代码/项目代码/后端/Worker/index.js)与[投递适配器](./代码/项目代码/后端/Mail/index.js)分离。换已有通道只调整后台策略。接入新供应商时在本项目内增加适配器、配置、管理选项和测试。下游继续提交同样的字段，无需识别供应商。统一账户中心未来可以作为一个新业务接入。

### 2.2、<span id="frontend">浏览器与账户边界</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

![总控会话、业务账户和邮件确认页的权限边界](./需求/项目需求与开发评审/图表/frontend.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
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
~~~~

</details>

收件人点击邮件链接后还需按一次「确认邮箱」，邮件预览本身不会通过验证。业务后端保留原操作会话，只在领取成功后继续。邮件链接不会登录其他产品或合并账号。管理密码、业务密钥与发信密钥相互独立。两页直接由验证服务提供，不需要额外开通静态站点。

### 2.3、<span id="policy">投递策略与状态</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

![请求幂等、预占通道额度、冷却切换和一次性领取](./需求/项目需求与开发评审/图表/routing.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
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
~~~~

</details>

首选 Gmail，默认允许自动切换。按首选优先，再依次检查 Gmail、[**Brevo**](https://developers.brevo.com/)、[**Resend**](https://resend.com/docs) 中尚未尝试的通道。跳过未配置、停用、已耗尽和冷却中的通道。配额恢复后新请求重新优先选择首选。当前请求不会因后台改版而无条件重发。

| 约束 | 初始值与含义 |
| --- | --- |
| 验证期限 | 发送申请起 5 分钟，输错 5 次锁定。验证后仍应在原期限内领取 |
| 邮箱频率 | 同业务同邮箱每 60 秒一次，每日 5 次，跨业务合计每日 15 次 |
| 通道日上限 | Gmail 100、Brevo 300、Resend 100。按 UTC 日统计预占尝试，保守计入未明确受理的请求 |
| 供应商拒绝 | 优先使用明确重试间隔，未指定时超额冷却 24 小时，通道不可用冷却 5 分钟 |
| 故障处理 | 收件地址拒绝或投递结果不明时停止切换。没有可用通道时返回失败，已发凭证仍可验证 |

上限是本实例的控制值，不能代表供应商实时余额。个人账号的 [Apps Script 发送额度](https://developers.google.com/apps-script/guides/services/quotas)按收件人次计算，脚本发信前再次检查。只有配置了备用通道才能接替。预留其他业务用量，尤其注意 [Brevo 超额后可能排队](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan) 与 [Resend 的域名要求](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)。确认账户付费上限和发送授权后再启用。

## 三、<span id="deployment">分平台部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

有服务器时直接双击对应系统的部署快捷入口。Linux 文件管理器需允许在终端执行脚本，也可用 Bash 启动。向导先检查环境，按需提示业务编号、HTTPS 证书和[发信配置](./部署/GoogleAppsScript/README.md)。填错会说明原因并允许重试，按 Ctrl+C 可取消。通过校验的[实例配置](./部署/配置/README.md)保存在工程外，后续复用。默认仅本机监听，对外提供服务需配置公网入口、正式证书和进程守护。

无自有服务器时用 [GitHub Actions](#deploy-actions)。也可在本机运行部署入口并传入 `--wizard --target cloud`。自托管 SQLite、联调 D1 与正式 D1 各自独立。反部署与清空数据都需要单独确认。

### 3.1、<span id="deploy-macos">MacOS</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[MacOS 操作说明](./部署/MacOS/README.md) · [部署快捷入口](./部署/MacOS/【MacOS】部署（快捷入口）.command)

![MacOS 部署流程，从 zsh 快捷入口到健康检查](./需求/项目需求与开发评审/图表/macos.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
```mermaid
flowchart TD
    A["MacOS · zsh 快捷入口"] --> B["体检路径与工具，准备依赖"]
    B --> C["复用已有配置，逐项询问缺失内容"]
    C --> D{"证书、端口或云端配置及发信检查通过？"}
    D -->|否| E["说明原因，重试或取消"]
    E -->|重试| C
    D -->|默认自托管| F["确认目标，快照与迁移 SQLite，启动 HTTPS"]
    D -->|指定 cloud| G["核对归属，备份与迁移 D1，发布 Worker"]
    F --> H["检查健康状态，显示入口"]
    G --> H
```
~~~~

</details>

### 3.2、<span id="deploy-linux">Linux</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[Linux 操作说明](./部署/Linux/README.md) · [部署快捷入口](./部署/Linux/部署（快捷入口）.sh)

![Linux 部署流程，从 Bash 快捷入口到健康检查](./需求/项目需求与开发评审/图表/linux.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
```mermaid
flowchart TD
    A["Linux · Bash 快捷入口"] --> B["体检路径与工具，准备依赖"]
    B --> C["复用已有配置，逐项询问缺失内容"]
    C --> D{"证书、端口或云端配置及发信检查通过？"}
    D -->|否| E["说明原因，重试或取消"]
    E -->|重试| C
    D -->|默认自托管| F["确认目标，快照与迁移 SQLite，启动 HTTPS"]
    D -->|指定 cloud| G["核对归属，备份与迁移 D1，发布 Worker"]
    F --> H["检查健康状态，显示入口"]
    G --> H
```
~~~~

</details>

### 3.3、<span id="deploy-windowsos">WindowsOS</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[WindowsOS 操作说明](./部署/WindowsOS/README.md) · [部署快捷入口](./部署/WindowsOS/部署（快捷入口）.cmd)

![WindowsOS 部署流程，从 PowerShell 快捷入口到健康检查](./需求/项目需求与开发评审/图表/windows.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
```mermaid
flowchart TD
    A["WindowsOS · PowerShell 快捷入口"] --> B["体检路径与工具，准备依赖"]
    B --> C["复用已有配置，逐项询问缺失内容"]
    C --> D{"证书、端口或云端配置及发信检查通过？"}
    D -->|否| E["说明原因，重试或取消"]
    E -->|重试| C
    D -->|默认自托管| F["确认目标，快照与迁移 SQLite，启动 HTTPS"]
    D -->|指定 cloud| G["核对归属，备份与迁移 D1，发布 Worker"]
    F --> H["检查健康状态，显示入口"]
    G --> H
```
~~~~

</details>

### 3.4、<span id="deploy-actions">GitHub Actions</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[配置密钥与恢复步骤](./部署/README.md#actions) · [打开 Deploy Cloudflare](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) · [工作流源码](./.github/workflows/Deploy.yml)

![GitHub Actions 验收同一提交、发布两套 API 和官网](./需求/项目需求与开发评审/图表/actions.svg)

<details>
<summary>查看 Mermaid 源码</summary>

~~~~markdown
```mermaid
flowchart TD
    A["main 推送"] --> B{"同一提交通过 CI？"}
    B -->|否| C["停止，保留现有部署"]
    B -->|是| D["按各自开关部署，未开启则跳过"]
    D --> S["sandbox · 独立 Worker 和 D1，模拟邮件"]
    D --> P["production · 检查授权和额度，独立 Worker 和 D1"]
    S --> G["读取两个 API 的实际版本和就绪状态"]
    P --> G
    G --> H["生成官网、公开部署记录与 README 徽章"]
    H --> I{"仍是 main 最新提交？"}
    I -->|是| J["发布 GitHub Pages"]
    I -->|否| C
```
~~~~

</details>

首次配置时，发件账号为专用脚本授予发信权限。脚本只调用 MailApp，不读取收件箱。日常推送执行签名检查，不自动寄出测试邮件。修改 Google 脚本源码后，需单独更新[脚本部署版本](./部署/GoogleAppsScript/README.md)。生产与测试分别使用 `JEV_AUTO_DEPLOY` 和 `JEV_SANDBOX_AUTO_DEPLOY`，值为 `true` 时启用。

## 四、<span id="admin">后台操作</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

访问 [总控后台](https://jobs-email-verification.295060456.workers.dev/admin)，自托管用 `PUBLIC_ORIGIN` 加 `/admin`。账号为 `admin`，初始密码取自私有配置的 `ADMIN_PASSWORD`。

**忘记密码**　点击「忘记密码」，根据脱敏提示输入[预先绑定的管理员邮箱](./部署/README.md#recovery)，在同一页面填写六位找回码并两次输入新密码。找回码五分钟有效，最多尝试五次。新密码需 16～128 个字符。两个密码框末尾可分别清除输入或切换明文显示。重置后所有管理会话失效，请用新密码重新登录。配置文件保留的初始密码随即失效，后续推送不会把密码改回去。

**通道管理**　先核对通道状态，再选择首选和备用，设置上限并保存。两名管理员同时编辑时，旧版本保存会被拒绝，刷新后核对改动。首次增加密钥需通过私有配置发布。切换已配置的通道无需重启。

查看顶部的首选、下一次预计发送和最近一次受理，结合业务编号或请求编号检索最近 100 条事件。后台每 30 秒刷新，失联时显示未知。每小时清理到期数据。存活看 `/healthz`，配置、数据库与通道可用性看 `/readyz`，真实投递另以授权收件测试为准。

## 五、<span id="dependencies">依赖与运行条件</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 依赖 | 版本与用途 | 依据 |
| --- | --- | --- |
| [**Node.js**](https://nodejs.org/) | 24 及以上，部署、测试与自托管。运行代码只用内置 API | [package.json](./package.json) |
| [**Wrangler**](https://developers.cloudflare.com/workers/wrangler/) | 4.177.0，云部署及本地打包 | [依赖锁](./package-lock.json) |
| [**Miniflare**](https://developers.cloudflare.com/workers/testing/miniflare/) | 5.20261217.1，隔离 Worker 联调 | [依赖锁](./package-lock.json) |
| [**qrcode**](https://www.npmjs.com/package/qrcode) | 1.5.4，部署地址二维码 | [依赖锁](./package-lock.json) |
| [**Three.js**](https://threejs.org/) | 0.180.0，仅用于官网首页的信封交互，缺少 WebGL 时保留静态图 | [信封模型](./官网/envelope.js) |
| D1 或 [**SQLite**](https://sqlite.org/) | 云服务由平台维护，自托管随 Node 版本，初始结构 0001、后台找回 0002 | [存储说明](./代码/项目代码/README.md#db) |
| Google Apps Script | V8，发信账号授权 MailApp | [清单](./代码/项目代码/GoogleAppsScript/appsscript.json) |

本机通过离线服务、浏览器、回环 HTTPS 及 Worker 本地运行时测试。真实外部投递、生产云资源和目标系统原生验收见[测试记录](./测试/README.md)。[源码包与校验](./.github/Distribution/README.md)说明如何保留可复验的部署副本。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
