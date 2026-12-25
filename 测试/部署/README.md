# JobsEmailVerification · 部署隔离回归

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、核验条件](#conditions)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

在项目根执行 `node --test "测试/部署/deployments.test.mjs"`。用例[源码](./deployments.test.mjs)仅使用临时目录和测试生成的独立材料，不需要提供任何线上凭据。

## 一、<span id="conditions">核验条件</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

- 使用 Node.js 24 以上。支持系统按本机能力执行 Bash、zsh、PowerShell 入口。PowerShell 7 未安装时不在 Unix 上运行该项。自托管测试需要支持 `-addext` 的 OpenSSL，可用 `JEV_TEST_OPENSSL` 指定可执行路径。
- 比对内嵌发布逻辑，验证中文空格目录、非工程工作目录、缺配置、未知目标和只读模式。临时工具模拟 Cloudflare API、Wrangler 与版本服务。检查试打包、D1 创建、迁移、一次带密钥发布和拒绝接管。真实自托管测试使用回环 HTTPS、临时证书和 SQLite，核对关停旧进程、备份及新进程就绪。
- `node --test 测试/部署/wizard.test.mjs` 验证[双击向导](../../部署/配置/README.md#wizard)。[向导用例](./wizard.test.mjs)模拟输入、授权和网络，检查错误输入和端口重试、密钥隐藏、凭据复用、外部文件保护、取消及云端令牌不落盘。
- [说明文档插图测试](./readme.test.mjs)核对根文档七张 SVG 的分发清单、节点、连线和折叠的 Mermaid 源码。
- [官网示例测试](./examples.test.mjs)离线核对 15 种平台与五项操作的请求字段、会话边界和十种语言。可执行的 JS 示例使用模拟传输。另检查官网同源 Three.js 模块、许可与公开资源清单。
- 验证正式环境可设置、清空或省略 `ADMIN_RECOVERY_EMAIL`，非法地址和沙箱注入会被阻止。三端部署均检查找回迁移。
- `node --test 测试/部署/actions.test.mjs` 验证 [Actions 部署器](../../部署/Cloudflare/actions.mjs)。隔离 API 与 Wrangler，保持模拟资源、丢弃本地回执后再次发布，核对版本、数据库关联、失败阻断和凭据清理。
- `node --test 测试/部署/sandbox.test.mjs 测试/部署/pages.test.mjs` 核对测试端模拟投递、官网输出清单、环境地址、版本及失联状态。用 [Actions 的联调运行](https://github.com/JobsKits/JobsEmailVerification/actions/runs/51598417097)核对真实发布。公开的[部署记录](https://jobskits.github.io/JobsEmailVerification/deployment.json)可与两套 API 的 `/healthz` 比对。只有正式地址提供 `/admin`。
- 本机 MacOS 已执行三个脚本宿主的隔离回归。另在伪终端用 Bash、zsh 与 PowerShell 模拟交互输入，网络体检使用替身，验证了本机 HTTPS 启动、就绪和停止。未调用真实云端，未实测 Windows 系统、Linux 发行版、桌面图形快捷入口、系统常驻、生产证书及外部邮件。按[部署手册](../../部署/README.md)分环境验收。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
