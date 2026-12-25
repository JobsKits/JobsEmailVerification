# 初始化部署配置

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、生成](#create)
  - [1.1、双击部署向导](#wizard)
- [二、填入实际参数](#settings)
- [三、只读预检](#inspect)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

首次部署可直接用[双击向导](#wizard)。手动生成时在项目根执行 [init.mjs](./init.mjs)，此命令只生成密钥与配置，不调用云服务。先准备仅部署者能读写的独立目录，每个实例独立保存配置。已有文件会拒绝覆盖。

## 一、<span id="create">生成</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

下列示例使用已有的私有目录。把域名和业务编号换成实际值。配置文件中有全部密钥，禁止发给下游或纳入版本库。MacOS 与 Linux 示例使用 [**Node.js**](https://nodejs.org/) 24 以上版本。

```sh
export JEV_CONFIG="$HOME/.config/jev/production.json"
node 部署/配置/init.mjs cloud "$JEV_CONFIG" https://jobs-email-verification.example.workers.dev JobsIM JobsOCR
```

Windows PowerShell 自托管示例。文件 ACL 限制为部署账号。首次生成后将证书、私钥放入同一受保护目录或修改对应的绝对路径。

```powershell
$env:JEV_CONFIG = Join-Path $env:LOCALAPPDATA 'JEV\production.json'
node 部署/配置/init.mjs server $env:JEV_CONFIG https://verify.example.com JobsIM JobsOCR
```

### 1.1、<span id="wizard">双击部署向导</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

保留完整工程目录，选用 [MacOS](../MacOS/README.md)、[Linux](../Linux/README.md) 或 [WindowsOS](../WindowsOS/README.md) 的部署快捷入口。无参数时进入[同一向导](./wizard.mjs)，按回车开始。先检查源码和工具链，缺少依赖时按提示准备，工具与运行配置保存在工程外。自动化调用要显式传入 `--deploy --target server --yes` 或 `--deploy --target cloud --yes` 并提前备好配置。

- 首次运行时可输入多个用空格分隔的业务编号，直接回车使用 `JobsEmailVerificationTest`。向导生成独立业务密钥、签名密钥、管理员 `admin` 的密码和脚本密钥。凭据保存在终端提示的 `JEV_HOME/<server 或 cloud>/<JEV_INSTANCE 或 default>/instance.json`，请单独备份。下游只领自己的业务密钥。
- 首次部署或升级旧配置时，向导会隐藏输入管理员找回邮箱。仅填写管理员独享的单个地址，格式错误可重新输入，直接回车关闭找回。向导会保存这一选择。使用外部 `JEV_CONFIG` 时请自行修改私有配置。
- 自托管默认仅在 `https://127.0.0.1:8443` 联调。向导用 [**OpenSSL**](https://www.openssl.org/) 生成有效期 30 天的自签证书，不改系统信任。缺少工具时可指定可执行文件绝对路径或提供本机证书。访问端须单独信任该证书。正式使用请填写可达的 HTTPS 原点、监听 IP 和证书链、私钥的 PEM 文件绝对路径。默认监听回环地址，前置网关、防火墙、域名解析和公网连通性需另行核对。
- 若要手动发布云端，向同一入口传入 `--wizard --target cloud`，按[云端步骤](../README.md#cloud)准备账户和权限。令牌隐藏输入，只供当前进程和部署工具使用。向导只读检查账户、子域和资源归属，遇到未登记的专用数据库须自行核对其 ID。需要更换账户时，请用独立实例。
- 根据[发信授权步骤](../GoogleAppsScript/README.md#setup)把私有文件中的 `GAS_SECRET` 填入同名脚本属性，使用发件账户运行 `checkMailAccess` 并授权。返回向导粘贴正式 `/exec` 地址，密钥提示时按回车。已有脚本也可在此隐藏输入其原密钥。[发信体检](./mail-check.mjs)签名检查 Gmail 授权和配额，不给任何收件人发信。若已另配备用通道，仅校验备用通道配置格式。
- 输入不合规、端口冲突、体检或网络失败时，按提示更正或修复后回车重试。Ctrl+C 取消。取消前已创建的私有文件会保留。设置了外部 `JEV_CONFIG` 时，修复原文件或另填配置绝对路径，向导不会重写外部文件。
- 最后核对目标和实例，输入大写 `YES` 才部署。写入阶段出错会停止，先检查日志、回执及实际状态再操作。就绪后终端显示访问入口。自托管在前台运行，关窗会停服。再部署会复用同一实例的配置。
- [反部署、回滚与归零](../README.md#operations)均需匹配原部署回执并手动确认，不能使用 `--yes`。双击维护入口时若同一实例有两套向导配置，先选择目标。自托管按提示选择数据策略。云端反部署会先备份再移除 Worker，保留 D1，另行归零前须确认写入者已停。使用外部配置时请指定原路径和目标。

## 二、<span id="settings">填入实际参数</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 键 | 作用 |
| --- | --- |
| `PUBLIC_ORIGIN` | 用户能到达的 HTTPS 原点，不加路径或尾斜线。发信链接和同源校验均使用此值。 |
| `APP_KEYS` | 字符串内含 JSON 映射。每个业务只拿自己的编号和密钥。增加业务时向映射中追加独立强随机密钥，不重建文件。 |
| `SIGNING_KEY` | 服务内部摘要密钥，至少 32 位。更换将影响未完成请求、幂等匹配和会话，先停发并等待有效期结束。 |
| `ADMIN_PASSWORD` | 管理员 `admin` 的初始密码，至少 20 位。通过邮件重置后使用新密码，原配置仍须保留，重新部署不会恢复初始密码。 |
| `ADMIN_RECOVERY_EMAIL` | 可选，填一个由管理员控制的邮箱。省略或设为 `""` 关闭密码找回。仅供正式实例使用，禁止配置到沙箱。 |
| `GAS_SECRET`、`GAS_URL` | 按[主通道授权](../GoogleAppsScript/README.md)将生成的独立密钥写入脚本属性，填写以 `/exec` 结尾的部署地址。 |
| `BREVO_API_KEY`、`BREVO_FROM` | 选配，加入已开通事务发信的 API 密钥及已验证裸发件邮箱。 |
| `RESEND_API_KEY`、`RESEND_FROM` | 选配，加入独立发信密钥和已验证域名的裸发件邮箱。 |
| `DB_PATH`、`TLS_CERT`、`TLS_KEY` | 仅自托管，分别指定 SQLite 文件、可信完整证书链和私钥绝对路径。 |
| `HOST`、`PORT` | 仅自托管，默认监听 `127.0.0.1:8443`。反向代理需转发到 HTTPS 源站，验证源站证书，外部域名须与原点一致。 |

- 所有密钥独立随机生成，默认 32 字节。配置中未提供的备选通道不会投递。增加新密钥后重新发布或重启对应实例，后续切换现有通道只需保存后台配置。
- [init.mjs](./init.mjs) 默认将找回邮箱置空。手动部署时在工程外的私有配置中修改该字段。通过 [GitHub Actions](../README.md#actions) 部署时，仅在 `production` 环境的 Secrets 设置或删除同名密钥。变更后重新部署。登录页的找回码只发往绑定邮箱，有效期为五分钟。重置成功后原会话失效，请重新登录。
- 云端配置所有值均为字符串。云账号 ID、发布令牌只交给部署进程。使用平台密钥管理器传递，保持部署日志和控制台历史不含密钥。自托管备份连同配置均按敏感文件处理。
- 在正式使用前关闭供应商点击跟踪，用获授权的测试邮箱验证链接片段未丢失。备选服务会接收邮箱和验证码内容，按实际授权启用。

## 三、<span id="inspect">只读预检</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```sh
node 代码/项目代码/后端/Server/main.mjs --check-cloud
```

自托管改用 `--check`。本步验证配置结构与本地证书，不证明云资源、脚本权限和收件可用。下一步见[平台体检及发布](../README.md)。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
