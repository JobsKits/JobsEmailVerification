# JobsEmailVerification · 服务部署与恢复

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、先准备环境](#prepare)
  - [1.1、双击部署](#wizard)
  - [1.2、分步检查和命令行部署](#manual)
- [二、独立配置与通道](#secrets)
- [三、托管 Worker 与 D1](#cloud)
  - [3.1、GitHub Actions 自动部署](#actions)
    - [3.1.1、首次接入与权限](#actions-setup)
    - [3.1.2、推送自动发布与手动入口](#actions-switches)
    - [3.1.3、官网与 README 的发布结果](#pages)
    - [3.1.4、持续发布与恢复](#actions-recovery)
- [四、自托管服务器](#server)
- [五、恢复、归零与反部署](#operations)
- [六、核验范围](#validation)
- [七、总控管理员找回密码](#recovery)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

在执行发布的电脑上选择 [MacOS](./MacOS/README.md)、[Linux](./Linux/README.md) 或 [WindowsOS](./WindowsOS/README.md)。三个入口都能把验证服务发布到同一套 [**Cloudflare Workers**](https://developers.cloudflare.com/workers/) 和 [**D1**](https://developers.cloudflare.com/d1/)，也能在自有服务器上以前台进程运行同一份业务代码。先做环境准备，确认目标后才发布。

| 目标 | 服务及存储 | 何时使用 |
| --- | --- | --- |
| `--target server`，双击部署默认 | [**Node.js**](https://nodejs.org/) HTTPS 和 [**SQLite**](https://sqlite.org/) | 在真实服务器本机执行。单实例运行，生产用系统服务管理器托管 `--serve` |
| `--target cloud`，显式 `--deploy` 默认 | 托管服务和远端 D1 | 多业务共用一套云端接口。发布机退出不影响运行。希望推送即发布时，按[自动部署](#actions)配置一次即可 |

两种目标的数据库相互独立。切换收件链路只需到总控后台调整通道。迁移服务宿主还需先迁移数据、密钥与入口域名。迁移前暂停签发、等待旧请求结束，同一权威域名同一时刻只指向一个有效数据库。未迁移历史记录时，不能让两个实例同时服务已有验证请求。

## 一、<span id="prepare">先准备环境</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

### 1.1、<span id="wizard">双击部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

复制完整工程，在目标机器双击 [MacOS 入口](./MacOS/【MacOS】部署（快捷入口）.command)、[Linux 桌面入口](./Linux/部署（快捷入口）.desktop) 或 [WindowsOS 入口](./WindowsOS/部署（快捷入口）.cmd)。无图形桌面时在终端运行 [Linux 脚本](./Linux/部署（快捷入口）.sh)。无参数与 `--wizard` 进入同一套[交互向导](./配置/README.md#wizard)。本机手动发布云端改用 `--wizard --target cloud`，原有操作菜单用 `--menu`。

- 按回车开始检查并准备依赖。首次业务编号留空使用 `JobsEmailVerificationTest`。向导自动生成独立业务密钥、签名密钥、管理密码和脚本密钥。仅将对应的业务编号和密钥交给各自的下游后端。
- 自托管地址直接回车会在 `https://127.0.0.1:8443` 调试，用 OpenSSL 生成 30 天自签证书，不修改系统信任。正式服务请填写外部 HTTPS 原点、监听 IP、证书链和私钥绝对路径。详见[正式服务器配置](#server)。云端向导按需询问账户和令牌，检查子域及资源归属。令牌隐藏输入，不写入实例文件。
- 需要 Gmail 时，保持向导窗口开启，另行按[发信授权](./GoogleAppsScript/README.md#setup)操作。回到终端粘贴正式 Web 应用地址和对应密钥。地址、密钥隐藏输入。[签名体检](./GoogleAppsScript/README.md#probe)不会发送邮件。已有外部配置时指定工程外的 `JEV_CONFIG`，校验失败可修正后回车或另填文件路径，保留原文件。
- 输入格式、路径、端口、联网或体检错误可按提示更正并反复重试，Ctrl+C 取消。核对目标、地址和实例后输入全大写 `YES` 才实际部署。云端写入一旦开始，发生异常会停止，先核实线上状态和回执再处理。
- 私有配置保存在 `JEV_HOME/<server 或 cloud>/<JEV_INSTANCE 或 default>/instance.json`，提前退出也可能已生成密钥。请备份并限制访问，再次双击可复用原配置。自托管就绪后在终端查看服务与总控入口，关窗会停止前台服务。常驻托管见各平台说明。

### 1.2、<span id="manual">分步检查和命令行部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 使用可读写部署目录且无多余权限的独立账户。确认具备 [**Node.js**](https://nodejs.org/en/download) 24 以上的原生 x64 或 arm64 版本、内置 `node:sqlite` 和匹配的 [**npm**](https://www.npmjs.com/)，按[源码锁](../package-lock.json)准备工具。终端菜单、双实例目标选择、自托管反部署和归零的交互选项需要 [**fzf**](https://github.com/junegunn/fzf)。
- 先运行平台快捷入口加 `--check`，只审阅路径、源码、架构和清单，不访问账号、不下载、不发布。缺运行时可先用 `--prepare`。它在没有兼容 Node.js 时从[官方发行目录](https://nodejs.org/dist/)按工程要求的最低主版本下载同架构包，校验 SHA-256，再解压至 `JEV_HOME/Runtime`。如果已存在不兼容的私有工具，先核对归属，脚本拒绝覆盖。原生引导需要 Unix 的 curl、tar、shasum 或 sha256sum，Windows 使用 PowerShell。
- `--prepare` 查询 Node.js 最新 LTS、[Wrangler](https://developers.cloudflare.com/workers/wrangler/) 和 [qrcode](https://www.npmjs.com/package/qrcode) 官方版本，再复用 `JEV_TOOLS`、项目根或外置锁定工具目录下匹配的 `node_modules`。未命中则在项目外的 `JEV_HOME/Tools` 下使用 `npm ci --include=dev --ignore-scripts` 准备，不全局升级。受控升级先更新候选锁并回归，再采用新锁。官方查询失败会停止发布，保留旧服务。手工准备的 `JEV_NODE` 应为绝对路径，`JEV_TOOLS` 指向含 `node_modules` 的目录。
- 按下文生成配置、完成[发信脚本部署](./GoogleAppsScript/README.md)，随后执行 `--doctor`。这个阶段会联网体检。云端校验账号、Worker 和 D1 归属并试打包，可能写入本地工具缓存。自托管检查密钥结构、证书有效期、文件权限和端口空闲，要求实例停机。运行中的实例使用 `--status`。
- 若部署机没有可访问官方源的网络，请在获准环境准备后再试。工具安装、错误恢复和日志均限制在当前用户目录或系统临时空间。不创建全局服务、信任配置或防火墙规则。

## 二、<span id="secrets">独立配置与通道</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

使用向导生成配置后可跳过手动初始化。手工配置时在工程外创建受保护的目录。每个环境使用单独文件，在根目录执行 [init.mjs](./配置/init.mjs)。示例中的域名和业务编号必须换成实际值。示例只生成配置，不开通服务或发送邮件。

```shell
mkdir -m 700 "$HOME/JEV-private"
export JEV_CONFIG="$HOME/JEV-private/cloud.json"
node 部署/配置/init.mjs cloud "$JEV_CONFIG" https://jobs-email-verification.example.workers.dev JobsIM JobsOCR
```

- `JEV_CONFIG` 必须是工程外 JSON 文件绝对路径，Unix 限本人读写，Windows 使用仅部署账户可读写的 NTFS ACL。脚本拒绝公开可读的 Unix 私钥与配置。不得将账号令牌放在 URL、命令参数、日志、截图或项目配置中。
- `PUBLIC_ORIGIN` 是签发链接和总控使用的唯一 HTTPS 源，不带尾斜杠或路径。下游只领取自己在 `APP_KEYS` 中的业务 ID 和独立密钥。该项是编码后的 JSON 字符串。管理员首次使用 `admin` 与生成的 `ADMIN_PASSWORD`。妥善保管 `SIGNING_KEY`，轮换会使既有验证请求、会话和重置后的密码摘要失效。
- 将 `GAS_SECRET` 写入[Google Apps Script 脚本属性](./GoogleAppsScript/README.md)，将正式 Web 应用的 `/exec` 地址写入 `GAS_URL`。首次授权和发布由发信账户持有人操作。
- 备选通道分别填写 `BREVO_API_KEY` 和 `BREVO_FROM`、`RESEND_API_KEY` 和 `RESEND_FROM`。正式服务在 Gmail 与备选通道中至少完整配置一个。仅配置备用通道时请同时移除未使用的 `GAS_URL` 和 `GAS_SECRET`。服务器端修改私密凭据后重新发布，再到总控启用。云发布时把本次省略的可选通道密钥置空，避免旧版本绑定继续参与路由。
- 云端和自托管不共享配置文件。修改已有文件前在工程外备份原件，核对实例名、目标库、来源域名和凭据。启用额外发信服务之前，核对服务商的验证、计费及配额。脚本不自动购买服务，也不验证实际收件质量。

## 三、<span id="cloud">托管 Worker 与 D1</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

- 在同一终端安全注入 `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN`。令牌限目标账户 Workers Scripts 编辑、D1 编辑和读取相关部署与子域所必需的权限。勿把令牌写进 `JEV_CONFIG`。确认账号已开通 [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) 子域。生产环境优先自有域名，事先完成受控绑定后设置 `JEV_CUSTOM_ORIGIN=1`，脚本不代改 DNS。
- Worker 默认名 `jobs-email-verification`，可用 `JEV_WORKER_NAME` 更换。库名默认同 Worker，可用 `JEV_DB_NAME` 单独指定。首轮若已存在同名 D1，仅在核对数据库已有备份、用途和 UUID 后设置 `JEV_D1_ID` 绑定。请使用全新或本产品专用数据库。有同名 Worker 却没有本机部署回执时会拒绝接管。
- 运行 `--doctor --target cloud` 核对目标并试打包，随后 `--deploy --target cloud`。脚本在[源模板](./Cloudflare/wrangler.jsonc)同目录生成本轮私有 `*.local.jsonc`，试打包成功后才[创建或绑定 D1](https://developers.cloudflare.com/api/d1/methods/create/)，升级前导出已有受管数据，再执行[远端增量迁移](https://developers.cloudflare.com/workers/wrangler/commands/d1/)，最后通过 [Wrangler 的 --secrets-file](https://developers.cloudflare.com/workers/configuration/secrets/) 同版本发布 Worker、静态页面和凭据。中断后核查本轮临时文件及私有配置残留。
- 逐项验证 `/healthz`、`/readyz` 和 `/admin`，失败后先查回执与云控制台。试打包通过不证明已取得上线权限。实际发出过写请求时，数据库和 Worker 可能已经生效，不自动盲重试。使用[版本记录](https://developers.cloudflare.com/api/workers/deployments/methods/list/)比较实际在线版本与回执。
- 入口处的 `--yes` 仅用于受控自动化的普通发布、准备、体检、备份和查询。它表示已经完成目标复核并授权该次操作。首次绑定已有库、变更管理员秘密、上云以及业务停机均应安排维护窗口。

### 3.1、<span id="actions">GitHub Actions 自动部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[Deploy Cloudflare](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) 在推送到 `main` 后先对同一提交跑 [CI](../.github/workflows/CI.yml)，通过后分别判断联调、正式与官网是否发布。只需联调 API 时，先启用沙箱和官网，无须 Google 授权。准备好发信通道后再打开正式发布。拉取请求、其他分支和 [Release](../.github/workflows/Release.yml) 不触发生产发布。

[工作流源码](../.github/workflows/Deploy.yml) · [运行记录](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) · [官网](https://jobskits.github.io/JobsEmailVerification/) · [最近发布记录](https://jobskits.github.io/JobsEmailVerification/deployment.json) · [公开接口契约](https://jobskits.github.io/JobsEmailVerification/openapi.json)

#### 3.1.1、<span id="actions-setup">首次接入与权限</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 开通 Cloudflare 账户的 workers.dev 子域。只向目标账户授予 [Workers Scripts Edit](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) 和 [D1 Edit](https://developers.cloudflare.com/d1/) 所需的 API 令牌权限。工作流从账户子域和 Worker 名推导实际 HTTPS 原点，不自动配置自定义域名。
- 到 [Settings → Environments](https://github.com/JobsKits/JobsEmailVerification/settings/environments) 按需建立 `sandbox` 和 `production`。选择 Selected branches and tags，只允许 **Branch → main**，可另设审核人。按 [GitHub 环境规则](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)分别保存下表的 Environment secrets 与 variables。两套环境使用独立的 Worker、数据库、业务密钥、签名密钥和管理密码。限制可修改 main 与工作流的人员。
- 按[初始化说明](./配置/README.md#create)分别生成独立配置，仅将对应字段存入下表。沙箱只允许 `JobsEmailVerificationTest`，禁止注入任何发信凭据。正式环境使用 Gmail 时，按[邮件桥说明](./GoogleAppsScript/README.md#setup)授权、保存同值 `GAS_SECRET` 并取得正式 `/exec` 地址。无需把 Google 密码、用户令牌或脚本 ID 放进工作流，Apps Script 变更要单独发布版本。
- 在 [Settings → Pages](https://github.com/JobsKits/JobsEmailVerification/settings/pages) 启用 GitHub Actions 发布源，检查 `github-pages` 环境允许 main。构建官网只读取公开变量。仅发布作业申请 `pages: write` 与 `id-token: write`，不授予仓库内容写权限。

| 环境中的名称 | 作用与填写方式 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN` | 每个 API 环境各设两个 Secret，分别为目标账户 ID 和专用 API 令牌 |
| `APP_KEYS` | 每个环境各设一个 Secret，填一层 JSON 对象，键是业务编号，值是业务独立密钥。取生成文件中 APP_KEYS 的字符串内容，去掉外层 JSON 编码。不要粘贴整份配置 |
| `SIGNING_KEY`、`ADMIN_PASSWORD` | 每个环境各设两个 Secret，沿用同一实例的签名密钥与管理密码，保持稳定 |
| `ADMIN_RECOVERY_EMAIL` | 仅 production 的可选 Secret。填一个管理员本人可收信的邮箱。删除后重新部署会清空旧绑定，关闭[邮件找回](#recovery) |
| `GAS_URL`、`GAS_SECRET` | 仅 production。Gmail 的两个 Secret 必须成对配置 |
| `BREVO_FROM`、`BREVO_API_KEY`、`RESEND_FROM`、`RESEND_API_KEY` | 仅 production。按通道成对设置 Secret。正式环境至少完整配置一个通道。删除一对并重新部署将清空该通道在 Worker 的旧值 |
| `JEV_WORKER_NAME`、`JEV_DB_NAME` | 可选 Environment variables。沙箱 Worker 默认 `jobs-email-verification-test`，正式默认 `jobs-email-verification`，各自的专用库默认同名。沙箱两项必须以 `-test` 结尾，正式两项禁止该后缀。同一实例后续保持不变 |
| `JEV_D1_ID` | 可选 Secret。首次部署若无同名库留空，由工作流创建。已有同名专用库且暂无 Worker 时，须核对库归属和数据，指定完整 UUID |
| `JEV_INITIAL_VERSION` | 仅限迁移带 `jev-sandbox-<13 位时间戳>` 标记的既有联调沙箱。核对当前 Worker 版本 UUID 和绑定库后，与 `JEV_D1_ID` 成对设置 Secret。成功迁移后移除这个临时版本值。新建实例和生产环境不填 |

#### 3.1.2、<span id="actions-switches">推送自动发布与手动入口</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

在[仓库 Actions 变量](https://github.com/JobsKits/JobsEmailVerification/settings/variables/actions)填写以下 **Repository variables**。开关与公开地址分开设置，填写地址只影响官网探测与展示。删除对应 API 开关或设为 `false` 可停止后续自动发布，不取消正在运行的部署。

| 仓库变量 | 作用 |
| --- | --- |
| `JEV_SANDBOX_AUTO_DEPLOY` | 设为小写 `true` 后，main 推送通过验收即发布无发信沙箱 |
| `JEV_AUTO_DEPLOY` | 设为小写 `true` 后，main 推送通过验收即部署正式 Worker 并迁移正式 D1。两套 API 开关互不依赖 |
| `JEV_PAGES_ENABLED` | `JobsKits/JobsEmailVerification` 自带官网构建条件。迁移到其他仓库时须设为小写 `true` 并启用 Pages。此变量不能关闭原仓库的官网作业 |
| `JEV_SANDBOX_ORIGIN` | 联调的公开原点，格式为 `https://<名称-test>.<账户子域>.workers.dev` |
| `JEV_PRODUCTION_ORIGIN` | 正式的公开原点，格式为 `https://<名称>.<账户子域>.workers.dev`。两项均不带路径或尾斜线，不附加密钥。留空时构建记录标为未配置 |

首次可在 **Actions → Deploy Cloudflare → Run workflow** 选择 main 手动验证。手动模式仅执行所选任务，不受两项 API 自动开关影响。除 `verify` 外均限 main。无人值守的 Actions 遇到缺项会失败，按日志更正 GitHub 环境或仓库配置，再选择对应模式重跑。

| 手动模式 | 验收通过后的行为 |
| --- | --- |
| `verify` | 仅无部署密钥的 CI 和发布条件检查 |
| `sandbox` | 发布[独立沙箱](./Cloudflare/sandbox.mjs)并按官网条件更新站点。只用 `@example.com` 测试地址。首次鉴权创建成功时，按验证方式从 `X-JEV-Sandbox-Code`、`X-JEV-Sandbox-Link` 取得模拟结果。禁止当作真实邮箱归属证明 |
| `doctor` | 只读体检生产配置、账号、资源归属与打包。配置 Gmail 时做[签名无发信检查](./GoogleAppsScript/README.md#probe)。不建库、不迁移、不发布官网或 Worker |
| `deploy` | 重新体检后部署生产 Worker、应用 D1 迁移并按官网条件更新站点。不会自动向收件人发信 |
| `site` | 按官网条件单独刷新页面与部署记录，保持两套 API 原版本 |

#### 3.1.3、<span id="pages">官网与 README 的发布结果</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- [官网构建脚本](./Cloudflare/pages.mjs)在 main 推送或手动 `site`、`deploy`、`sandbox` 后运行。CI 和发布条件检查须成功，工作流未取消，且仓库满足上表的官网条件。即使某套 API 作业失败或跳过，也能更新官网，显示本次作业结果与线上实际状态。发布前复查 main，旧提交不再覆盖新站点。
- 官网构建使用 `npm ci --include=dev --ignore-scripts` 安装锁定依赖。九份官网源码、两个 Three.js 浏览器模块和原版许可同源发布。浏览器无需访问第三方 CDN。
- 公开制品只导出[官网静态资源](../官网/index.html)、[接口契约](../代码/接口契约/openapi.json)、`deployment.json` 与[联调](https://jobskits.github.io/JobsEmailVerification/sandbox.svg)、[正式](https://jobskits.github.io/JobsEmailVerification/production.svg)状态徽标。[项目 README](../README.md)通过链接与徽标展示结果，工作流不会向仓库回写提交。移植时同步核对站点路径、仓库链接和状态徽标地址。
- 对照运行摘要、官网记录的构建提交和两套 API 各自的线上提交。探测使用 `/healthz` 和 `/readyz`。网络失败时显示未知，旧版本仍可健康运行。正式发布另验 `/admin`。沙箱应显示 `realMail=false`、`delivery=simulated`，管理页返回 404，匿名状态查询返回 401。真实收件、数字码、链接与消费只在另行授权后人工验收。

#### 3.1.4、<span id="actions-recovery">持续发布与恢复</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- [部署工作流](../.github/workflows/Deploy.yml)按沙箱、生产、官网分别串行发布，不取消正在迁移的作业。[执行脚本](./Cloudflare/actions.mjs)在写入前复查 main 的最新提交和在线版本。已发布的 Worker 必须是单版本全量流量、带本仓库对应环境标记且 DB 绑定一致。除上表明确支持的旧沙箱迁移，已有本地部署回执的 Worker 请继续走原入口，切换管理方式前另行规划迁移。不要用两套发布器同时维护一个目标。
- 对已有库，先核实 [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 恢复点并记录 UTC 时间，再执行增量迁移。公开日志和制品不保存数据库导出、回执密钥、配置文件或书签。迁移须向后兼容。首次建库后如中断，先核对库的 UUID，再配置 `JEV_D1_ID` 重试。
- 迁移失败会阻止 Worker 发布。发布后的版本、绑定或 HTTPS 检查失败会使作业失败，线上资源可能已变化。先关闭自动发布，核对 Cloudflare 的实际版本和数据库状态。优先修复代码后重新发布或回滚至兼容的已知版本。需恢复数据库时先停止写入、确认恢复窗口及数据损失，再按下文人工恢复。工作流没有删除、归零、强制接管或自动回退数据库的入口。
- 工作流负责 Cloudflare 与 GitHub Pages。三平台自托管、脚本授权、撤销失效令牌及生产数据操作保留人工入口。健康检查不会向真实收件人发信。

## 四、<span id="server">自托管服务器</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

手工部署时，从根目录生成另一份独立配置。

```shell
export JEV_CONFIG="$HOME/JEV-private/server.json"
node 部署/配置/init.mjs server "$JEV_CONFIG" https://verify.example.com JobsIM JobsOCR
```

- 除发信配置外，提供 `TLS_CERT`、`TLS_KEY` 和 `DB_PATH` 绝对路径。默认与 JSON 同目录的 `server.crt`、`server.key` 和 `jev.sqlite`。证书 SAN 须覆盖 PUBLIC_ORIGIN 主机名。探针以公开域名发出 SNI 和 Host，直连本机 HOST 与 PORT 校验证书，无需额外签发回环地址证书。内网私有 CA 用 `JEV_CA` 指定公开证书绝对路径，客户端和代理也应单独验证链、主机名和有效期。不要关闭证书校验。
- 默认 HTTPS 只监听 `127.0.0.1:8443`。发布至局域网时设置 `HOST` 为实际网卡地址并选用匹配证书，先落实防火墙。正式域名前的受管入口须保留 HTTPS 并设置准确的 `PUBLIC_ORIGIN`。菜单与二维码按 PUBLIC_ORIGIN 展示。源站通过后另验公网 DNS 与网关，浏览器用公开源进入总控。临时公网调试默认关闭，需要明确授权后将单独的 [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/troubleshooting/https-origins/) 指向受信 HTTPS 源站，指定 `caPool` 与 `originServerName`，独立配置访问控制并核验域名，结束即撤销。该步骤由环境管理员执行。当前入口不自动开放公网隧道。
- `--deploy --target server` 将 [业务源](../代码/项目代码/) 和 [迁移](./Cloudflare/Migrations/0001_init.sql) 封存到实例 `Releases`，在启动时自动迁移。HTTPS 核验成功才登记新版本。仅在数据库就绪而通道全不可用时，启动器告警并保留总控与已发请求的验证能力，独立状态检查仍返回非零码。前台终端结束时服务退出，再次发布会按同一工程会话身份交接。进程占用端口或实例锁来源未知时拒绝抢占。先停机再用 `--serve --target server` 运行已登记的不可变版本，不重新发布也不查官方版本。各平台说明提供常驻托管示例。
- 自托管不是多副本集群。请在独立受控目录提供同机持久磁盘，预留主库、日志、版本与备份空间。吞吐、CPU、内存、带宽、可用空间与公网延迟需按业务负载另验。运行版本由根清单与 Node.js 内置 SQLite 决定，可用 `node -p process.versions.sqlite` 查看。

## 五、<span id="operations">恢复、归零与反部署</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

双击反部署或归零时，使用原账户和同一实例目录。未指定外部配置或目标时，脚本识别已保存的向导配置，同时找到云端和本机配置会先让你选择目标。使用外部配置时，沿用原来的 `JEV_HOME`、`JEV_INSTANCE`、`JEV_CONFIG` 并显式指定 `--target server` 或 `--target cloud`。反部署、归零和回滚都要核对原回执、明确输入大写 `YES`，不接受 `--yes`。仅使用 Actions 发布的资源请遵循[持续发布与恢复](#actions-recovery)。

`JEV_HOME` 选取项目外、当前用户私有的绝对目录，按 `目标/JEV_INSTANCE` 隔离部署回执、运行日志、二维码和备份。实例内 Configurations 按摘要保存对应版本的私有 JSON 快照。这里及备份目录均含明文凭据，必须用独立账户和加密磁盘保护。备份取已部署凭据，云端回滚时切换到对应版本摘要。旧版本退役后由运维核对保留策略再处置。实例名默认 `default`。不同目标与账号不要复用回执。每次操作核对实例和当前版本，变更期间停用其它写入者。不要直接删除锁来解决正在运行的会话。

| 操作 | 行为和失败边界 |
| --- | --- |
| `--status` | 严格验证 HTTPS、服务标识、数据库就绪及总控页面。运行时没有受信 CA、证书不匹配或无可用通道会失败 |
| `--stop --target server` | 仅向同工程、本实例的已登记前台进程发送本轮停止请求。常驻实例使用实际服务管理器停机 |
| `--backup` | 停机后执行自托管备份。云端使用远程导出。校验 SQLite 完整性，保留清单、数据和配置。文件内含凭据，只保存到私有位置，尽快加密转存。TLS 证书与私钥须另行保管 |
| `--restore --target server` | 指定 `JEV_RESTORE_DIR` 为可信备份目录。检查摘要、版本、配置、实例和 WAL 文件，备份当前数据后才替换。仅适用于同机同版恢复 |
| `--rollback` | 切回上一已登记应用版本，先确认数据库向后兼容。云端版本绑定可能包含旧凭据。回滚后重新核对通道、管理员、签名和业务密钥 |
| `--undeploy` | 云端先备份再移除当前受管 Worker，保留 D1。自托管先停止受管前台服务，可备份、归零或保留数据，仅清理匹配收据的版本。私有配置、备份、共享 SDK 和外部服务保留 |
| `--reset` | 默认选择先备份，桌面为首选，也可填绝对路径。输入精确大写 `YES` 才可执行，[归零脚本](./Cloudflare/reset.sql)保留表结构和迁移记录，重置通道、额度和首选项，同时作废全部验证请求、找回码与管理员会话，保留管理员当前密码。自托管需在卸载运行快照前执行，云端需先移除 Worker 并确认数据库无其它写入者 |

- 恢复 D1 先冻结写入，核对导出 SQL 的清单和摘要，优先使用 [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 恢复已确认时间点。也可将导出文件导入新建的隔离库，检查迁移、数据和密钥，核验成功后用全新的实例、库名、UUID 与 Worker 名部署，再切换流量。脚本不会把备份强行导回在线 D1。
- 数据恢复可能让旧会话和待验证请求恢复可用。开放流量前检查并撤销旧会话、核对业务消费记录、等待未完成请求过期。更换机器时携带匹配的私有配置、备份清单、TLS 材料及可信的云端版本凭据，先在隔离环境演练。备份频率、轮转与异地加密存储由运维按实际恢复目标制定。
- 异常退出后，先核查云端或系统进程、`receipt.json`、`lease.json` 和本轮日志。云端发布后回执不匹配、遗锁或不完整工具目录将阻止再次接管。人工对账后把失效状态移至隔离目录，保留原件再恢复。未经确认不清理他人资源。

## 六、<span id="validation">核验范围</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

按[隔离测试](../测试/部署/README.md)验证入口、前台切换、备份和云端调用顺序。版本与原生系统范围以实际报告为准。平台命令行能运行不等于线上环境可用。公网、原生双击、真实账号、实际收件、备份异地恢复与系统级常驻仍需上线前另验。

## 七、<span id="recovery">总控管理员找回密码</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 正式环境在 `production` 的 Environment secrets 设置 `ADMIN_RECOVERY_EMAIL`。自托管或本机发布在工程外的私有 JSON 配置设置同名字段。只接受一个完整邮箱，未填时关闭。重新部署前核实该地址仍由管理员控制，确认至少有一个通道可用。
- 在 `/admin` 选择「忘记密码」，按提示输入完整绑定邮箱，保留当前页面。该提示对未登录访客可见，域名完整显示，邮箱名前最多保留三位，至少遮住一位。每个星号对应一个隐藏字符。若匹配，服务向绑定地址发六位找回码。为避免泄露绑定关系，申请结果不会提示邮箱是否匹配。发送间隔 60 秒，每小时最多 6 次，单个 IP 每 15 分钟最多申请 6 次。
- 在五分钟内填写找回码和两遍新密码。新密码 16 至 128 个字符，不能全为空白、复用当前密码或初始密码。每份找回码最多尝试五次。成功后旧会话及未用找回码全部失效，管理员重新登录，业务账户和密钥不变。
- [迁移 0002](./Cloudflare/Migrations/0002_admin_recovery.sql)只在首次创建凭据记录时允许初始密码。重置后数据库保存带盐和服务端密钥保护的摘要，后续部署不改写。保留数据库和 `SIGNING_KEY` 的独立备份。轮换签名密钥后需经绑定邮箱重新设置密码。恢复历史备份会恢复当时的凭据，应立即重新重置。不要回滚到只识别初始密码的旧版程序。
- 邮箱不可用时，由拥有部署权限的人修改私有绑定并重新部署，再从登录页申请。不要使用数据库归零找回密码。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
