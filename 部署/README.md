# JobsEmailVerification · 服务部署与恢复

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、先准备环境](#prepare)
- [二、独立配置与通道](#secrets)
- [三、托管 Worker 与 D1](#cloud)
  - [3.1、GitHub Actions 自动部署](#actions)
- [四、自托管服务器](#server)
- [五、恢复、归零与反部署](#operations)
- [六、核验范围](#validation)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

在执行发布的电脑上选择 [MacOS](./MacOS/README.md)、[Linux](./Linux/README.md) 或 [WindowsOS](./WindowsOS/README.md)。三个入口都能把验证服务发布到同一套 [**Cloudflare Workers**](https://developers.cloudflare.com/workers/) 和 [**D1**](https://developers.cloudflare.com/d1/)，也能在自有服务器上以前台进程运行同一份业务代码。先做环境准备，确认目标后才发布。

| 目标 | 服务及存储 | 何时使用 |
| --- | --- | --- |
| `--target cloud`，默认 | 托管服务和远端 D1 | 多业务共用一套云端接口。发布机退出不影响运行 |
| `--target server` | [**Node.js**](https://nodejs.org/) HTTPS 和 [**SQLite**](https://sqlite.org/) | 在真实服务器本机执行。单实例运行，生产用系统服务管理器托管 `--serve` |

两种目标的数据库相互独立。切换收件链路只需到总控后台调整通道。迁移服务宿主还需先迁移数据、密钥与入口域名。迁移前暂停签发、等待旧请求结束，同一权威域名同一时刻只指向一个有效数据库。未迁移历史记录时，不能让两个实例同时服务已有验证请求。

## 一、<span id="prepare">先准备环境</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

- 复制完整工程。使用可读写部署目录且无多余权限的独立账户。确认具备 [**Node.js**](https://nodejs.org/en/download) 24 以上的原生 x64 或 arm64 版本、内置 `node:sqlite` 和匹配的 [**npm**](https://www.npmjs.com/)，按[源码锁](../package-lock.json)准备工具。终端选择和删除类操作需要 [**fzf**](https://github.com/junegunn/fzf)，未安装时可用下列显式参数执行普通步骤，危险操作保持关闭。
- 先运行平台快捷入口加 `--check`，只审阅路径、源码、架构和清单，不访问账号、不下载、不发布。缺运行时可先用 `--prepare`。它在没有兼容 Node.js 时从[官方发行目录](https://nodejs.org/dist/)按工程要求的最低主版本下载同架构包，校验 SHA-256，再解压至 `JEV_HOME/Runtime`。如果已存在不兼容的私有工具，先核对归属，脚本拒绝覆盖。原生引导需要 Unix 的 curl、tar、shasum 或 sha256sum，Windows 使用 PowerShell。
- `--prepare` 查询 Node.js 最新 LTS、[Wrangler](https://developers.cloudflare.com/workers/wrangler/) 和 [qrcode](https://www.npmjs.com/package/qrcode) 官方版本，再复用 `JEV_TOOLS`、项目根或外置锁定工具目录下匹配的 `node_modules`。未命中则在项目外的 `JEV_HOME/Tools` 下使用 `npm ci --include=dev --ignore-scripts` 准备，不全局升级。受控升级先更新候选锁并回归，再采用新锁。官方查询失败会停止发布，保留旧服务。手工准备的 `JEV_NODE` 应为绝对路径，`JEV_TOOLS` 指向含 `node_modules` 的目录。
- 按下文生成配置、完成[发信脚本部署](./GoogleAppsScript/README.md)，随后执行 `--doctor`。这个阶段会联网体检。云端校验账号、Worker 和 D1 归属并试打包，可能写入本地工具缓存。自托管检查密钥结构、证书有效期、文件权限和端口空闲，要求实例停机。运行中的实例使用 `--status`。
- 若部署机没有可访问官方源的网络，请在获准环境准备后再试。工具安装、错误恢复和日志均限制在当前用户目录或系统临时空间。不创建全局服务、信任配置或防火墙规则。

## 二、<span id="secrets">独立配置与通道</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

在工程外创建受保护的目录。每个环境使用单独文件，在根目录执行 [init.mjs](./配置/init.mjs)。示例中的域名和业务编号必须换成实际值。示例只生成配置，不开通服务或发送邮件。

```shell
mkdir -m 700 "$HOME/JEV-private"
export JEV_CONFIG="$HOME/JEV-private/cloud.json"
node 部署/配置/init.mjs cloud "$JEV_CONFIG" https://jobs-email-verification.example.workers.dev JobsIM JobsOCR
```

- `JEV_CONFIG` 必须是工程外 JSON 文件绝对路径，Unix 限本人读写，Windows 使用仅部署账户可读写的 NTFS ACL。脚本拒绝公开可读的 Unix 私钥与配置。不得将账号令牌放在 URL、命令参数、日志、截图或项目配置中。
- `PUBLIC_ORIGIN` 是签发链接和总控使用的唯一 HTTPS 源，不带尾斜杠或路径。下游只领取自己在 `APP_KEYS` 中的业务 ID 和独立密钥。该项是编码后的 JSON 字符串。管理员使用 `admin` 与生成的 `ADMIN_PASSWORD`。另行保管 `SIGNING_KEY`，轮换前须考虑现有验证请求和会话失效。
- 将 `GAS_SECRET` 写入[Google Apps Script 脚本属性](./GoogleAppsScript/README.md)，将正式 Web 应用的 `/exec` 地址写入 `GAS_URL`。首次授权和发布由发信账户持有人操作。
- 备选通道分别填写 `BREVO_API_KEY` 和 `BREVO_FROM`、`RESEND_API_KEY` 和 `RESEND_FROM`。至少一对可用。未开通的通道不用填。服务器端修改私密凭据后重新发布，再到总控启用。云发布时把本次省略的可选通道密钥置空，避免旧版本绑定继续参与路由。
- 云端和自托管不共享配置文件。修改已有文件前在工程外备份原件，核对实例名、目标库、来源域名和凭据。启用额外发信服务之前，核对服务商的验证、计费及配额。脚本不自动购买服务，也不验证实际收件质量。

## 三、<span id="cloud">托管 Worker 与 D1</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

- 在同一终端安全注入 `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN`。令牌限目标账户 Workers Scripts 编辑、D1 编辑和读取相关部署与子域所必需的权限。勿把令牌写进 `JEV_CONFIG`。确认账号已开通 [workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) 子域。生产环境优先自有域名，事先完成受控绑定后设置 `JEV_CUSTOM_ORIGIN=1`，脚本不代改 DNS。
- Worker 默认名 `jobs-email-verification`，可用 `JEV_WORKER_NAME` 更换。库名默认同 Worker，可用 `JEV_DB_NAME` 单独指定。首轮若已存在同名 D1，仅在核对数据库已有备份、用途和 UUID 后设置 `JEV_D1_ID` 绑定。请使用全新或本产品专用数据库。有同名 Worker 却没有本机部署回执时会拒绝接管。
- 运行 `--doctor --target cloud` 核对目标并试打包，随后 `--deploy --target cloud`。脚本在[源模板](./Cloudflare/wrangler.jsonc)同目录生成本轮私有 `*.local.jsonc`，试打包成功后才[创建或绑定 D1](https://developers.cloudflare.com/api/d1/methods/create/)，升级前导出已有受管数据，再执行[远端增量迁移](https://developers.cloudflare.com/workers/wrangler/commands/d1/)，最后通过 [Wrangler 的 --secrets-file](https://developers.cloudflare.com/workers/configuration/secrets/) 同版本发布 Worker、静态页面和凭据。中断后核查本轮临时文件及私有配置残留。
- 逐项验证 `/healthz`、`/readyz` 和 `/admin`，失败后先查回执与云控制台。试打包通过不证明已取得上线权限。实际发出过写请求时，数据库和 Worker 可能已经生效，不自动盲重试。使用[版本记录](https://developers.cloudflare.com/api/workers/deployments/methods/list/)比较实际在线版本与回执。
- 入口处的 `--yes` 仅用于受控自动化的普通发布、准备、体检、备份和查询。它表示已经完成目标复核并授权该次操作。首次绑定已有库、变更管理员秘密、上云以及业务停机均应安排维护窗口。

### 3.1、<span id="actions">GitHub Actions 自动部署</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

[Deploy Cloudflare](https://github.com/JobsKits/JobsEmailVerification/actions/workflows/Deploy.yml) 使用独立仓库的 main 和同一份 Worker、Web 静态文件、D1 迁移。每次推送先跑 [CI](../.github/workflows/CI.yml)。默认仅验收，自动发布需在本仓显式开启。拉取请求、其他分支与 [Release](../.github/workflows/Release.yml) 不走生产作业。

**首次接入**

1. 在 Cloudflare 开通 workers.dev 子域。默认 Worker 和专用库均叫 `jobs-email-verification`。只向本次目标账户授予 [Workers Scripts Edit](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) 和 [D1 Edit](https://developers.cloudflare.com/d1/) 所需的 API 令牌权限。由工作流从账户子域推导 HTTPS 地址，暂不自动配置自定义域名。
2. 按[初始化说明](./配置/README.md#create)在工程外生成配置。按[邮件桥说明](./GoogleAppsScript/README.md)授权 Gmail、设置相同的 `GAS_SECRET` 并取得正式 `/exec` 地址。GitHub 不持有 Google 用户令牌，变更 Apps Script 代码后单独发布脚本版本。
3. 到 [Settings → Environments](https://github.com/JobsKits/JobsEmailVerification/settings/environments) 新建或检查 `production`。选择 Selected branches and tags，只允许 **Branch → main**，可另设审核人。按 [GitHub 环境规则](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)存入下表各项 Environment secrets。只让可信维护者修改 main 和工作流。
4. 在 Actions → Deploy Cloudflare → Run workflow 中选 main，先选 `doctor`。这会检查配置、归属和打包，不创建库、不迁移、不发布。确认目标后选 `deploy` 正式部署。选 `verify` 时只运行无密钥验收。
5. 核对 Worker 版本、`/healthz`、`/readyz` 和 `/admin`。用已授权收件箱走通数字码、链接和消费。在[仓库 Actions 变量](https://github.com/JobsKits/JobsEmailVerification/settings/variables/actions)中将 **Repository variable** `JEV_AUTO_DEPLOY` 设为小写 `true`，以后 main 推送验收通过即自动部署。删除或置为 `false` 停止后续自动发布，已在执行的发布不受影响。

| production 中的名称 | 类型与填写方式 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN` | 两个 Secret，分别为目标账户 ID 和专用 API 令牌 |
| `APP_KEYS` | Secret，填一层 JSON 对象，键是业务编号，值是独立密钥。从生成文件读取 APP_KEYS 的字符串内容，去掉外层 JSON 编码。不要粘贴整份配置 |
| `SIGNING_KEY`、`ADMIN_PASSWORD` | 两个 Secret，沿用同一实例的摘要密钥与管理密码，保持稳定 |
| `GAS_URL`、`GAS_SECRET` | Gmail 主通道的两个 Secret，必须成对配置 |
| `BREVO_FROM`、`BREVO_API_KEY`、`RESEND_FROM`、`RESEND_API_KEY` | 可选，按通道成对设置 Secret。总计至少配置一个完整通道。删除一对并重新部署将清空该通道在 Worker 的旧值 |
| `JEV_WORKER_NAME`、`JEV_DB_NAME` | 可选 Environment variables。建议在首次部署前决定名称，同一实例后续保持不变 |
| `JEV_D1_ID` | 可选 Secret。首次部署若无同名库则留空，自动创建。已有同名专用库且暂无 Worker 时，须先核对库归属和数据，再指定完整 UUID |

**持续发布与恢复**

- [部署工作流](../.github/workflows/Deploy.yml)按生产环境串行执行，不取消正在迁移的发布。[执行脚本](./Cloudflare/actions.mjs)在写入前复查 main 的最新提交和在线版本。已发布的 Worker 必须是单版本全量流量、带本仓库标记且 DB 绑定一致。已有本地部署回执的 Worker 请继续走原入口，切换管理方式前另行规划迁移。不要用两套发布器同时维护一个目标。
- 对已有库，先核实 [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 恢复点并记录 UTC 时间，再执行增量迁移。公开日志和制品不保存数据库导出、回执密钥、配置文件或书签。迁移须向后兼容。首次建库后如中断，先核对库的 UUID，再配置 `JEV_D1_ID` 重试。
- 迁移失败会阻止 Worker 发布。发布后的版本、绑定或 HTTPS 检查失败会使作业失败，线上资源可能已变化。先关闭自动发布，核对 Cloudflare 的实际版本和数据库状态。优先修复代码后重新发布或回滚至兼容的已知版本。需恢复数据库时先停止写入、确认恢复窗口及数据损失，再按下文人工恢复。工作流没有删除、归零、强制接管或自动回退数据库的入口。
- 工作流仅部署 Cloudflare 侧。三平台自托管、脚本授权、撤销失效令牌及生产数据操作保留人工入口。健康检查不会向真实收件人发信。

## 四、<span id="server">自托管服务器</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

从根目录生成另一份独立配置，例如

```shell
export JEV_CONFIG="$HOME/JEV-private/server.json"
node 部署/配置/init.mjs server "$JEV_CONFIG" https://verify.example.com JobsIM JobsOCR
```

- 除发信配置外，提供 `TLS_CERT`、`TLS_KEY` 和 `DB_PATH` 绝对路径。默认与 JSON 同目录的 `server.crt`、`server.key` 和 `jev.sqlite`。证书 SAN 须覆盖 PUBLIC_ORIGIN 主机名。探针以公开域名发出 SNI 和 Host，直连本机 HOST 与 PORT 校验证书，无需额外签发回环地址证书。内网私有 CA 用 `JEV_CA` 指定公开证书绝对路径，客户端和代理也应单独验证链、主机名和有效期。不要关闭证书校验。
- 默认 HTTPS 只监听 `127.0.0.1:8443`。发布至局域网时设置 `HOST` 为实际网卡地址并选用匹配证书，先落实防火墙。正式域名前的受管入口须保留 HTTPS 并设置准确的 `PUBLIC_ORIGIN`。菜单与二维码按 PUBLIC_ORIGIN 展示。源站通过后另验公网 DNS 与网关，浏览器用公开源进入总控。临时公网调试默认关闭，需要明确授权后将单独的 [Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/troubleshooting/https-origins/) 指向受信 HTTPS 源站，指定 `caPool` 与 `originServerName`，独立配置访问控制并核验域名，结束即撤销。该步骤由环境管理员执行。当前入口不自动开放公网隧道。
- `--deploy --target server` 将 [业务源](../代码/项目代码/) 和 [迁移](./Cloudflare/Migrations/0001_init.sql) 封存到实例 `Releases`，在启动时自动迁移。HTTPS 核验成功才登记新版本。仅在数据库就绪而通道全不可用时，启动器告警并保留总控与已发请求的验证能力，独立状态检查仍返回非零码。前台终端结束时服务退出，再次发布会按同一工程会话身份交接。进程占用端口或实例锁来源未知时拒绝抢占。先停机再用 `--serve --target server` 运行已登记的不可变版本，不重新发布也不查官方版本。各平台说明提供常驻托管示例。
- 自托管不是多副本集群。请在独立受控目录提供同机持久磁盘，预留主库、日志、版本与备份空间。吞吐、CPU、内存、带宽、可用空间与公网延迟需按业务负载另验。运行版本由根清单与 Node.js 内置 SQLite 决定，可用 `node -p process.versions.sqlite` 查看。

## 五、<span id="operations">恢复、归零与反部署</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

`JEV_HOME` 选取项目外、当前用户私有的绝对目录，按 `目标/JEV_INSTANCE` 隔离部署回执、运行日志、二维码和备份。实例内 Configurations 按摘要保存对应版本的私有 JSON 快照。这里及备份目录均含明文凭据，必须用独立账户和加密磁盘保护。备份取已部署凭据，云端回滚时切换到对应版本摘要。旧版本退役后由运维核对保留策略再处置。实例名默认 `default`。不同目标与账号不要复用回执。每次操作核对实例和当前版本，变更期间停用其它写入者。不要直接删除锁来解决正在运行的会话。

| 操作 | 行为和失败边界 |
| --- | --- |
| `--status` | 严格验证 HTTPS、服务标识、数据库就绪及总控页面。运行时没有受信 CA、证书不匹配或无可用通道会失败 |
| `--stop --target server` | 仅向同工程、本实例的已登记前台进程发送本轮停止请求。常驻实例使用实际服务管理器停机 |
| `--backup` | 停机后执行自托管备份。云端使用远程导出。校验 SQLite 完整性，保留清单、数据和配置。文件内含凭据，只保存到私有位置，尽快加密转存。TLS 证书与私钥须另行保管 |
| `--restore --target server` | 指定 `JEV_RESTORE_DIR` 为可信备份目录。检查摘要、版本、配置、实例和 WAL 文件，备份当前数据后才替换。仅适用于同机同版恢复 |
| `--rollback` | 切回上一已登记应用版本，先确认数据库向后兼容。云端版本绑定可能包含旧凭据。回滚后重新核对通道、管理员、签名和业务密钥 |
| `--undeploy` | 云端先备份再移除当前受管 Worker，保留 D1。自托管先停止受管前台服务，可备份、归零或保留数据，仅清理匹配收据的版本。私有配置、备份、共享 SDK 和外部服务保留 |
| `--reset` | 默认选择先备份，桌面为首选，也可填绝对路径。输入精确大写 `YES` 才可执行，[归零脚本](./Cloudflare/reset.sql)保留表结构和迁移记录，重置通道、额度和首选项，同时作废全部验证请求与管理员会话。自托管需在卸载运行快照前执行，云端需先移除 Worker 并确认数据库无其它写入者 |

- 恢复 D1 先冻结写入，核对导出 SQL 的清单和摘要，优先使用 [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) 恢复已确认时间点。也可将导出文件导入新建的隔离库，检查迁移、数据和密钥，核验成功后用全新的实例、库名、UUID 与 Worker 名部署，再切换流量。脚本不会把备份强行导回在线 D1。
- 数据恢复可能让旧会话和待验证请求恢复可用。开放流量前检查并撤销旧会话、核对业务消费记录、等待未完成请求过期。更换机器时携带匹配的私有配置、备份清单、TLS 材料及可信的云端版本凭据，先在隔离环境演练。备份频率、轮转与异地加密存储由运维按实际恢复目标制定。
- 异常退出后，先核查云端或系统进程、`receipt.json`、`lease.json` 和本轮日志。云端发布后回执不匹配、遗锁或不完整工具目录将阻止再次接管。人工对账后把失效状态移至隔离目录，保留原件再恢复。未经确认不清理他人资源。

## 六、<span id="validation">核验范围</span> <a href="#前言">🔼</a> <a href="#🔚">🔽</a>

按[隔离测试](../测试/部署/README.md)验证入口、前台切换、备份和云端调用顺序。版本与原生系统范围以实际报告为准。平台命令行能运行不等于线上环境可用。公网、原生双击、真实账号、实际收件、备份异地恢复与系统级常驻仍需上线前另验。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
