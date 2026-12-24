# JobsEmailVerification · 工程约定

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、同源部署入口](#platforms)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

服务和所有部署目标共用 [v1 需求](./需求/项目需求与开发评审/README.md)。改动时同步产品和上级总览，保持下游契约、业务隔离、资产盘点和测试一致。

## 一、<span id="platforms">同源部署入口</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

- [MacOS](./部署/MacOS/README.md) 使用 zsh，[Linux](./部署/Linux/README.md) 使用 Bash，[WindowsOS](./部署/WindowsOS/README.md) 使用 PowerShell。反部署和归零快捷入口复用本系统部署包，按参数隔离执行。引导程序和脚本包命名按平台保留。
- 同轮修改三端内嵌的业务部署代码，保持内容一致。核对相同的 Worker、服务器、迁移、密钥、管理入口和根锁文件。同步平台 README、配套快捷入口与[测试](./测试/部署/README.md)，分平台登记语法、隔离和原生结果。
- [GitHub Actions](./部署/README.md#actions) 的 main 入口为 [Deploy.yml](./.github/workflows/Deploy.yml)，先复用 CI。维护 Worker、D1 或通道配置时一并核对生产权限、无状态重复发布、故障阻断和本地三端差异。生产凭据仅在受保护的生产步骤引用。沙箱只允许模拟投递。官网只从公开资源清单构建，核对两个环境的实际版本、状态及 README 徽章。三端无参部署共用[配置向导](./部署/配置/wizard.mjs)，交互重试与无人值守退出都需验收。
- 自有服务器采用原生 TLS 与独立 SQLite，云端用 [Worker 模板](./部署/Cloudflare/wrangler.jsonc)和远端 D1。不可把部署回执、凭据、匿名脚本入口、私钥或数据库提交到仓库。云端或真实发信验收单独授权。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
