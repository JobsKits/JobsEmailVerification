# JobsEmailVerification · Gmail 发信部署

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、体检与部署](#setup)
  - [1.1、可选的跨平台脚本发布](#api-deploy)
  - [1.2、签名体检，不发送邮件](#probe)
- [二、验收与额度](#delivery)
- [三、备用通道与隐私](#alternates)
- [四、升级、轮换与撤销](#rollback)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

[**Google Apps Script**](https://developers.google.com/apps-script/guides/web) 以部署者身份代发验证码和确认链接。云端与自托管服务都调用同一个邮件接口。不同环境使用独立的脚本项目和密钥。

**只想先调 API** 时，使用[无发信联调沙箱](../README.md#actions-switches)，无需登录 Google。使用 Gmail 真实发信时，发件账户持有人要在 Google 编辑器里亲自确认一次发信权限。此项目只请求 `script.send_mail`，不需要提供 Google 密码、验证码或收件箱访问权限。后续推送会复用已配置的脚本地址和签名密钥。变更脚本源码时要[单独更新已部署版本](#rollback)。

## 一、<span id="setup">体检与部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 先在[邮件测试目录](../../测试/邮件/README.md)跑离线回归，再用计划发信的专用账户进入[脚本编辑器](https://script.google.com/home)。确认组织允许以部署者身份运行、允许未登录访问的 Web 应用。若组织明确禁止，停用此通道并选择获准的备用通道。
- 新建独立项目。将 [Code.gs](../../代码/项目代码/GoogleAppsScript/Code.gs) 放入同名编辑文件。打开项目设置，启用“在编辑器中显示 appsscript.json 清单文件”，将 [appsscript.json](../../代码/项目代码/GoogleAppsScript/appsscript.json) 填入清单。保存后核对 V8、UTC 和唯一授权范围 `script.send_mail`。本脚本无须读取收件箱。
- 用[双击向导](../配置/README.md#wizard)时，保留终端窗口，打开它提示的私有 `instance.json`。手动初始化则按[配置说明](../配置/README.md#create)生成实例密钥。在项目设置的[脚本属性](https://developers.google.com/apps-script/guides/properties)中添加 `GAS_SECRET`，使用私有文件中的同名值。手工配置时使用独立的强随机密钥，至少 32 个非空白字符。只给受信任运维人员项目编辑权，避免密钥写入源码、终端历史或工单。
- 在编辑器中选中并运行 `checkMailAccess`，核对申请权限并授权。执行日志只输出剩余收件人次，函数不发邮件。若未成功或余额为零，先查账户与[配额](https://developers.google.com/apps-script/guides/services/quotas)。
- 在“部署 → 新建部署 → Web 应用”选择以本人执行、任何人可访问，复核[清单的访问与执行身份](https://developers.google.com/apps-script/manifest/web-app-api-executable)并部署。公开入口会收到匿名请求，由脚本核验签名。保管部署地址，匿名请求仍可能消耗脚本执行资源。
- 将正式地址 `https://script.google.com/macros/s/<部署ID>/exec` 写入服务端 `GAS_URL`，将脚本属性同值写入服务端密钥 `GAS_SECRET`。不要使用 `/dev` 测试地址。服务端须能通过 HTTPS 访问 `script.google.com` 和 `script.googleusercontent.com`。按[部署说明](../README.md)部署服务，打开总控，检查 Gmail 已配置、启用且可用。
- 双击部署时返回向导粘贴正式地址。若脚本属性用了向导生成的密钥，密钥提示时直接回车。已有独立脚本时可隐藏输入原密钥。体检失败按提示修正地址、密钥或脚本部署后重试，直接回车可沿用已填值，Ctrl+C 取消。通过后核对实例，输入大写 `YES` 才部署。
- 用 [GitHub Actions](../README.md#actions) 时，在 `production` 环境的 Secrets 中分别填写 `GAS_URL`、`GAS_SECRET`。在 main 运行 `doctor`，通过后选 `deploy`。需要每次推送自动发布时再按[开关说明](../README.md#actions-switches)启用 `JEV_AUTO_DEPLOY`。沙箱和官网均不接收这些凭据。不要把脚本地址和密钥写进仓库变量或公开页面。

```mermaid
flowchart TD
  A[检查脚本属性与账户权限] --> B[查询剩余收件人次]
  B --> C[发布带版本的 Web 应用]
  C --> D[向服务端注入地址和密钥]
  D --> J{签名体检通过}
  J -->|否| K[核对授权、密钥、版本和额度]
  K --> D
  J -->|是| E[发布并核对总控及就绪状态]
  E --> F[另获授权后用测试收件箱人工验收]
  F --> G{验证码与链接均可用}
  G -->|是| H[保留版本和验收记录]
  G -->|否| I[停用通道并回退]
```

### 1.1、<span id="api-deploy">可选的跨平台脚本发布</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

若已[启用 Apps Script API](https://developers.google.com/apps-script/api/how-tos/enable)，可用 [publish.mjs](./publish.mjs) 代替上文的手工建项、复制源码和首次发布。三个平台使用同一命令。需要发信账户的临时用户 OAuth 访问令牌，包含 [script.projects](https://developers.google.com/apps-script/api/reference/rest/v1/projects/create) 和 [script.deployments](https://developers.google.com/apps-script/api/reference/rest/v1/projects.deployments/create) 权限。令牌仅在控制终端通过受保护环境注入 `JEV_GOOGLE_ACCESS_TOKEN`，不写入运行配置、日志或工作流。无 API 授权可用前面的编辑器流程。

```sh
node 部署/GoogleAppsScript/publish.mjs --check
node 部署/GoogleAppsScript/publish.mjs --create
```

- 先离线检查清单和最小发信权限。创建时不设置 `JEV_GAS_SCRIPT_ID`，确认目标账号并输入 `YES` 后，只向本次新项目写入两个源文件，再回读比对。项目若已建立但回读失败，到编辑器核对，避免重复创建。
- 打开输出的编辑器地址，设置脚本属性并亲自运行 `checkMailAccess`。把该项目的脚本 ID 通过环境变量 `JEV_GAS_SCRIPT_ID` 提供给发布步骤。核对项目、访问权限和授权结果后输入 `YES`。此步[创建固定版本](https://developers.google.com/apps-script/api/reference/rest/v1/projects.versions/create)，再次核对源码，再新建公开部署。仅在首次发布时执行，更新已有入口沿用下方升级流程。

```sh
node 部署/GoogleAppsScript/publish.mjs --publish
```

从编辑器核对并复制正式地址填入 `GAS_URL`。清除本次临时用户令牌与脚本 ID。发布不发测试邮件，真实授权和投递需单独验收。离线模拟见[发布用例](../../测试/邮件/publish.test.mjs)。

### 1.2、<span id="probe">签名体检，不发送邮件</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 入口 | 实际检查内容 |
| --- | --- |
| Google 编辑器运行 `checkMailAccess` | 确认脚本属性中的密钥格式，触发账户授权并查询剩余收件人次。此时尚未验证 Web 应用地址和两端密钥是否一致 |
| [部署向导](../配置/wizard.mjs)和 [Actions 生产体检及发布](../Cloudflare/actions.mjs) | 配置 Gmail 时调用[发信体检](../配置/mail-check.mjs)，核对正式地址、签名、部署者授权和剩余额度。Actions 在写入 D1 或 Worker 前完成检查 |
| 平台脚本 `--check`、`--doctor` 及服务 `/readyz` | 分别用于源码静态检查、平台运行条件检查、服务就绪检查。它们不会发起这次签名体检。浏览器直接访问脚本地址使用 GET，邮件桥只实现 POST |

- [服务端适配器](../../代码/项目代码/后端/Mail/Gmail.js)构造带 `operation=check`、请求编号、签发时间和 60 秒截止时间的签名 POST，等待回执最多 20 秒。体检请求不含收件人、验证码、链接或正文。[脚本](../../代码/项目代码/GoogleAppsScript/Code.gs)先验签并检查有效期，只读取 `MailApp.getRemainingDailyQuota()`，不调用 `sendEmail`，也不创建投递去重标记。
- 回执的请求编号必须匹配。余额充足返回 `ready`。返回 `quota` 时，若已成对配置合规的备用通道，可继续部署，否则等待额度恢复或补齐备用通道。Brevo、Resend 在此阶段只检查配置格式，仍需单独验收发件资格和送达效果。
- 其它错误会阻止部署。检查正式 `/exec` 地址、两端密钥、脚本权限、部署版本、主机时钟、网络及重定向。旧版脚本缺少体检分支时，先更新原部署的版本再重试。无人值守的 Actions 不会交互询问，请在环境配置修正后重新运行。体检通过只说明本次检查成功，实际收件需要单独授权测试。

## 二、<span id="delivery">验收与额度</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 在隔离环境对获准的测试邮箱调用 `POST /v1/email/send`，分别选择 `code`、`link` 和 `both`。同一邮箱需遵守发送间隔。检查实际发件人、收件延迟、垃圾邮件箱、前导零、邮件有效期和投递通道。确认链接保留 `/verify#token=…`，单纯打开不会通过验证。点击确认后回到业务，确认只能领取一次。双方式同封时用其中一种成功后，另一种应失效。真实调用会发送邮件、占用额度并写入业务记录。
- 普通个人账户当前[每日 100 收件人次](https://developers.google.com/apps-script/guides/services/quotas)，包含同一账户下其他脚本与重发。Google 按首次请求起 24 小时重置，服务端按 UTC 自然日计数，二者可能不同。每次投递前使用 [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app) 查询账户余量。用量已满会返回 `quota`，开启自动切换时可尝试可用的备用通道。
- 实际发信使用[邮件适配器](../../代码/项目代码/后端/Mail/index.js)的中文纯文本和 HTML 模板。业务仅能传入已校验的用途和邮箱等字段。服务通过 HMAC-SHA256 签名，脚本允许时钟偏差 120 秒，锁内复查时效并把请求编号与失效时间写入脚本属性。下一笔有效投递请求清理到期标记。保留标记可防止多次投递，不要手工移除未过期标记。
- [**ContentService**](https://developers.google.com/apps-script/guides/content#redirects) 将回执重定向到一次性地址。服务只允许一次到 `script.googleusercontent.com/macros/echo` 的 GET，不转交签名或原始正文。单次投递上限 10 秒，含回执读取。服务日志不保留邮件正文，发件账户及外部邮件平台仍可能按其政策保留邮件与日志。

| 总控状态 | 排查与恢复 |
| --- | --- |
| `sent` | 通道已受理。未收件先查投递记录和垃圾邮件，再检查验证有效期。 |
| `quota` | 核对账户真实余额及其他系统用量，必要时调低该通道日限。 |
| `unavailable` | 核对正式部署地址、密钥是否一致、时钟偏差、脚本锁和授权。修复后等待冷却结束。 |
| `rejected` | 核对单一裸邮箱、有效期和模板字段，拒绝当前请求。 |
| `unknown` | 发送结果无法确认，保留原请求。先查邮箱及验证状态，避免立即切到其他通道重复发送。 |

## 三、<span id="alternates">备用通道与隐私</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 通道 | 服务端配置 | 启用条件 |
| --- | --- | --- |
| [**Brevo**](https://developers.brevo.com/reference/send-transac-email) | `BREVO_API_KEY`、`BREVO_FROM` | 激活事务邮件权限并核验发件人。按[邮件预览保留设置](https://help.brevo.com/hc/en-us/articles/4415743225746-Configure-a-custom-retention-period-for-your-transactional-logs-and-email-previews)关闭敏感正文留存。 |
| [**Resend**](https://resend.com/docs/api-reference/emails/send-email) | `RESEND_API_KEY`、`RESEND_FROM` | 完成发件域名验证，授予发信权限，检查[域名跟踪配置](https://resend.com/blog/open-and-click-tracking)。 |

- 两个 `FROM` 均填单个裸邮箱。每个通道独立申请和计费，配置齐备后再在总控选择主通道、自动切换和限额。准备密钥前先停用尚未验收的备用通道，防止自动路由误用。
- 关闭可用的点击跟踪、打开跟踪和链接重写。用授权邮箱确认链接直达服务且完整保留片段，未达标的通道保持停用。[Brevo 超出日限可能排队](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan)，设置日限须为同账户其他应用预留用量，避免过期验证码延迟送达。

## 四、<span id="rollback">升级、轮换与撤销</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 记录项目、原部署 ID、版本号、授权账户和配置来源。更新时按[版本部署管理](https://developers.google.com/apps-script/concepts/deployments)在现有部署中选择新版本，复测只读体检与授权收件。失败时切回原版本并复测。脚本属性在版本间共享，版本回退不会恢复旧密钥。
- 轮换密钥前先切到已验收的备用通道或暂停签发。等待在途请求结束后，同步替换脚本属性和服务端密钥并复验。密钥泄露时不得恢复旧值。
- 撤销时先停用通道，按部署 ID 归档本实例的 Web 应用部署，确认原地址失效。删除本实例服务端凭据。项目完全退役后清理专属脚本属性并撤回账户授权。保留其他应用的项目、密钥和数据。撤销不会召回已发送的邮件。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
