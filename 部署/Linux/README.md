# JobsEmailVerification · [**Linux**](https://kernel.org/) 部署

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、环境与操作](#steps)
- [二、流程与回收](#flow)
- [三、托管已登记的自有服务器版本](#managed)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

使用[部署快捷入口](./部署（快捷入口）.sh)，它只转交[唯一实施脚本](./【Linux】部署.sh/【Linux】部署.sh)。[反部署](./反部署（快捷入口）.sh)和[数据库数据归零](./数据库数据归零（快捷入口）.sh)分别传入独立动作。双击部署默认在这台机器上自托管。需要部署到云端时，给同一入口传入 `--wizard --target cloud`。

使用 Bash，面向 Debian 13、Ubuntu 24.04 LTS、RHEL 9、Alibaba Cloud Linux 3 与 CentOS Stream 10 的原生 x64 或 arm64。CentOS Stream 10 的 x64 要求 x86-64-v3。分别检查 Node.js 和 Wrangler 原生依赖。默认状态根为 `$XDG_DATA_HOME/JobsEmailVerification`，未定义时为 `~/.local/share/JobsEmailVerification`。图形桌面可选[双击入口](./部署（快捷入口）.desktop)，先确认来源可信并允许启动。无桌面时用 SSH 终端。 上述均为脚本面向的目标，原生实测范围另见[部署回归](../../测试/部署/README.md)。

## 一、<span id="steps">环境与操作</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

双击后按回车开始[配置向导](../配置/README.md#wizard)。向导先体检并准备用户级 [**Node.js**](https://nodejs.org/) 24 以上版本、npm 和[锁定工具](../../package-lock.json)，需要访问官方下载源。遇到错误按提示修正后重试，Ctrl+C 取消。仅使用菜单或交互维护时，另备 [**fzf**](https://github.com/junegunn/fzf)，用 ↑↓ 选择、回车确认、Esc 取消。

- 首次部署按提示填写业务编号、服务地址及[发信授权](../GoogleAppsScript/README.md)。地址留空仅供本机调试，自动用 OpenSSL 生成短期自签证书。正式域名需准备对应证书链和私钥。
- 在隐藏输入提示中填写管理员独享的[找回邮箱](../配置/README.md#settings)，按回车跳过即关闭密码找回。更换或取消绑定时修改私有配置中的 `ADMIN_RECOVERY_EMAIL` 并重新部署。
- 核对目标和实例后输入大写 `YES` 才执行部署。通过就绪检查后可从终端复制入口。自托管默认前台运行，保持窗口开启。再次双击会复用私有配置。
- 反部署和数据归零会核对部署回执。默认实例同时有云端和本机配置时先选目标，再确认大写 `YES` 和数据处理策略。明确指定过 `JEV_HOME`、`JEV_INSTANCE` 或 `JEV_CONFIG` 的实例请沿用原设置并显式指定目标。

以下为分步命令，显式 `--deploy` 默认指向云端，自托管加 `--target server`。

从产品根目录运行，按[密钥生成步骤](../README.md#secrets)准备私有文件。 先执行检查与准备，按[云端配置](../README.md#cloud)完成账号授权与 Gmail 绑定后，再执行体检和部署。示例分步执行，失败时先排查。

```shell
export JEV_CONFIG="$HOME/JEV-private/cloud.json"
entry="./部署/Linux/部署（快捷入口）.sh"
"$entry" --check
"$entry" --prepare --target cloud
"$entry" --doctor --target cloud
"$entry" --deploy --target cloud
```

自有服务器将生成命令、配置路径中的 `cloud` 换为 `server`，域名使用实际 HTTPS 源，所有 `--target` 均选择 `server`。按[自托管说明](../README.md#server)配置 TLS、主机、监听端口和数据库。关闭运行终端会停止前台实例，长期托管改用本页最后一节。


## 二、<span id="flow">流程与回收</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

```mermaid
flowchart TD
  A["Linux 快捷入口"] --> B{"操作"}
  B -->|双击部署| N["准备依赖，复用配置或询问缺项"]
  N --> O{"体检与确认"}
  O -->|修正后重试| N
  O -->|确认部署| E
  O -->|取消| X
  B -->|静态检查| C["只读返回"]
  B -->|准备| D["检查或安装用户级 Node 和锁定工具"]
  B -->|发布| E["审阅目标、配置与依赖"]
  D -->|失败| X["停止，记录原因"]
  E -->|取消或失败| X
  E -->|云端| F["核对账号、版本和 D1"]
  F --> G["试打包、新建或绑定、迁移、一次发布"]
  E -->|服务器| H["交接旧实例、备份与快照"]
  H --> I["启动 HTTPS 并迁移 SQLite"]
  G --> J{"健康、就绪与管理端"}
  I --> J
  J -->|失败| X
  J -->|通过| K["显示入口与回执"]
  B -->|反部署或归零| L{"核对归属及确认"}
  L -->|取消| X
  L -->|通过| M["按策略备份和处理，保留共享资源"]
```

升级可再次双击，或用 `--deploy` 显式指定原目标。查询使用 `--status --target server` 或 `--status --target cloud`。核对[完整参数与恢复手册](../README.md#operations)再执行 `--backup`、`--rollback`、`--reset` 或 `--undeploy`。回滚不降级数据库。保留 `JEV_HOME` 里的日志、备份、回执及单独保管的密钥。TLS 失败时检查证书、SAN 和 CA，端口冲突先确认进程归属。公网探测、服务单元和真实发信需各自验证。

## 三、<span id="managed">托管已登记的自有服务器版本</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

将下列样例保存为独立运行账户的 `systemd --user` 服务，替换本机绝对路径。使用具有独立家目录、只读源码和私有状态目录的账户。确认环境允许长期用户服务，再由管理员决定是否启用开机托管。

```ini
[Unit]
Description=JobsEmailVerification
After=network-online.target

[Service]
Type=simple
Environment=JEV_CONFIG=/etc/jev/server.json
Environment=JEV_HOME=/var/lib/jev
Environment=JEV_NODE=/usr/bin/node
ExecStart=/bin/bash "/srv/JobsEmailVerification/部署/Linux/部署（快捷入口）.sh" --target server --serve
Restart=on-failure
RestartSec=5
KillMode=control-group
UMask=0077

[Install]
WantedBy=default.target
```

将服务文件命名为 `jev.service`。确认部署与服务使用同一个 `JEV_HOME` 和账户后执行 `systemctl --user daemon-reload`、`systemctl --user start jev`、`systemctl --user status jev`。按需执行 `systemctl --user restart jev`、`systemctl --user stop jev`。修改配置后先停止托管实例，再重新部署。移除时先停用该单元，再清理专属文件并执行 `daemon-reload`。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
