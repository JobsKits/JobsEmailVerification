# 初始化部署配置

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、生成](#create)
- [二、填入实际参数](#settings)
- [三、只读预检](#inspect)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

在项目根执行。只生成密钥与配置，不调用云服务。先准备仅部署者能读写的独立目录，每个实例独立保存配置。已有文件会拒绝覆盖。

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

## 二、<span id="settings">填入实际参数</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 键 | 作用 |
| --- | --- |
| `PUBLIC_ORIGIN` | 用户能到达的 HTTPS 原点，不加路径或尾斜线。发信链接和同源校验均使用此值。 |
| `APP_KEYS` | 字符串内含 JSON 映射。每个业务只拿自己的编号和密钥。增加业务时向映射中追加独立强随机密钥，不重建文件。 |
| `SIGNING_KEY` | 服务内部摘要密钥，至少 32 位。更换将影响未完成请求、幂等匹配和会话，先停发并等待有效期结束。 |
| `ADMIN_PASSWORD` | 管理员 `admin` 的独立强密码，至少 20 位。轮换后现有会话失效。 |
| `GAS_SECRET`、`GAS_URL` | 按[主通道授权](../GoogleAppsScript/README.md)将生成的独立密钥写入脚本属性，填写以 `/exec` 结尾的部署地址。 |
| `BREVO_API_KEY`、`BREVO_FROM` | 选配，加入已开通事务发信的 API 密钥及已验证裸发件邮箱。 |
| `RESEND_API_KEY`、`RESEND_FROM` | 选配，加入独立发信密钥和已验证域名的裸发件邮箱。 |
| `DB_PATH`、`TLS_CERT`、`TLS_KEY` | 仅自托管，分别指定 SQLite 文件、可信完整证书链和私钥绝对路径。 |
| `HOST`、`PORT` | 仅自托管，默认监听 `127.0.0.1:8443`。反向代理需转发到 HTTPS 源站，验证源站证书，外部域名须与原点一致。 |

- 所有密钥独立随机生成，默认 32 字节。配置中未提供的备选通道不会投递。增加新密钥后重新发布或重启对应实例，后续切换现有通道只需保存后台配置。
- 云端配置所有值均为字符串。云账号 ID、发布令牌只交给部署进程。使用平台密钥管理器传递，保持部署日志和控制台历史不含密钥。自托管备份连同配置均按敏感文件处理。
- 在正式使用前关闭供应商点击跟踪，用获授权的测试邮箱验证链接片段未丢失。备选服务会接收邮箱和验证码内容，按实际授权启用。

## 三、<span id="inspect">只读预检</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

```sh
node 代码/项目代码/后端/Server/main.mjs --check-cloud
```

自托管改用 `--check`。本步验证配置结构与本地证书，不证明云资源、脚本权限和收件可用。下一步见[平台体检及发布](../README.md)。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
