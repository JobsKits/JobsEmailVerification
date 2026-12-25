# JobsEmailVerification · [**MacOS**](https://www.apple.com/macos/) 部署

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

使用[部署快捷入口](./【MacOS】部署（快捷入口）.command)，它只转交[唯一实施脚本](./【MacOS】部署.command/【MacOS】部署.command)。[反部署](./【MacOS】反部署（快捷入口）.command)和[数据库数据归零](./【MacOS】数据库数据归零（快捷入口）.command)分别传入独立动作。双击部署默认在这台机器上自托管。需要部署到云端时，给同一入口传入 `--wizard --target cloud`。

以 zsh 运行，面向原生 arm64、x64。默认状态根为 `~/Library/Application Support/JobsEmailVerification`。双击前检查文件来源与执行位。 上述均为脚本面向的目标，原生实测范围另见[部署回归](../../测试/部署/README.md)。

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
entry="./部署/MacOS/【MacOS】部署（快捷入口）.command"
"$entry" --check
"$entry" --prepare --target cloud
"$entry" --doctor --target cloud
"$entry" --deploy --target cloud
```

自有服务器将生成命令、配置路径中的 `cloud` 换为 `server`，域名使用实际 HTTPS 源，所有 `--target` 均选择 `server`。按[自托管说明](../README.md#server)配置 TLS、主机、监听端口和数据库。关闭运行终端会停止前台实例，长期托管改用本页最后一节。


## 二、<span id="flow">流程与回收</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

```mermaid
flowchart TD
  A["MacOS 快捷入口"] --> B{"操作"}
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

本机调试直接用前台模式。需要在用户登录后运行时，根据下列样例编写独立的 `launchd` 用户代理，替换全部路径，位置为 `~/Library/LaunchAgents/org.jobskits.jev.plist`。文件只包含配置路径，不含凭据。示例要求与前台部署使用相同的运行账户与实例目录。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>Label</key><string>org.jobskits.jev</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>/opt/JobsEmailVerification/部署/MacOS/【MacOS】部署（快捷入口）.command</string>
    <string>--target</string><string>server</string><string>--serve</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>JEV_CONFIG</key><string>/private/etc/jev/server.json</string>
    <key>JEV_NODE</key><string>/opt/homebrew/bin/node</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
</dict>
</plist>
```

先用 `plutil -lint` 检查文件，再用 `launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/org.jobskits.jev.plist"` 加载。用 `launchctl print "gui/$(id -u)/org.jobskits.jev"` 查看，`launchctl bootout "gui/$(id -u)/org.jobskits.jev"` 停止并卸载。注销后此代理结束。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
