# JobsEmailVerification · 验收与复现

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、复现](#test)
- [二、2026-12-24 验证范围](#evidence)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

从工程根目录执行。默认运行隔离数据、模拟发件和本机回环测试。没有依赖生产邮箱、用户账户、云端数据库或部署密钥。测试网络与真实生产验收分别记录。

## 一、<span id="test">复现</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

使用 [**Node.js**](https://nodejs.org/) 24 或更高版本。工具按[依赖锁](../package-lock.json)准备。在一次性工程副本中可执行以下命令。若复用外置工具目录，将其 `node_modules/.bin` 和 `node_modules` 分别加入当前进程的 PATH 和 NODE_PATH。

```sh
npm ci
npm test
npm run test:worker
```

- `npm test` 覆盖[服务与接口](./服务/README.md)、[邮件桥](./邮件/README.md)、[部署与恢复](./部署/README.md)。平台可执行文件按测试机实际能力选取，HTTPS 用例需要支持 SAN 的 OpenSSL。
- `npm run test:worker` 先离线打包，再运行 [workerd 和本地 D1](./联调/README.md)。`npm run db:local` 可另行检查本地迁移。
- 浏览器回归单独执行，见[总控与确认页](./界面/README.md)。测试报告和脱敏截图仅写在本机隐藏报告目录。

## 二、<span id="evidence">2026-12-24 验证范围</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 编号 | 已验证 | 证据边界 |
| --- | --- | --- |
| R01–R03 | 跨业务隔离、数字码、确认链接、同封任选、并发领取、幂等冲突、有效期与错误锁定 | 内存 SQLite 和本地 Worker，模拟外部供应商 |
| R04 | 三端入口结构与隔离运行、模拟云端发布顺序、回环 HTTPS 启停及升级前备份 | 本机 MacOS。WindowsOS、Linux 原生环境与远端账号未验 |
| R05–R06 | OpenAPI 3.1 解析、v1 字段与客户端跨三通道调用、Worker 试打包 | 生产 DNS、邮件真实投递与账号收件策略未验 |
| R07、R09 | 需求先行，代码、接入和部署文档分层，父目录登记 | 仅验本文档和产品目录，不触发其他产品发布 |
| R08 | 策略并发冲突、手动切换、额度切换、故障恢复、遥测中断、浏览器会话与确认页 | 桌面浏览器和手机宽度模拟，手机实机另验 |
| R10 | GitHub 托管环境的首次及重复部署模拟，过期提交、版本漂移和失败阻断 | 使用受控替身。生产发布、D1 恢复和正式邮件仍需独立验收 |
| R11 | 三端部署共用同一向导，缺项、错误输入、取消与重试、已有实例保护 | [向导用例](./部署/wizard.test.mjs)与本机解释器测试。目标系统的原生双击需另验 |
| R12 | [隔离投递](./部署/sandbox.test.mjs)、[官网清单与状态](./部署/pages.test.mjs)、签名只读检查 | 线上结果见[官网](https://jobskits.github.io/JobsEmailVerification/#deploy)及对应提交的 Actions 作业。就绪检查不能证明实际收件 |

独立仓已启用 [Actions](https://github.com/JobsKits/JobsEmailVerification/actions)。按实际提交核对 CI、发布条件和生产作业各自结果。若生产作业跳过，仅说明执行了验收。[正式版第一次发布](https://github.com/JobsKits/JobsEmailVerification/actions/runs/51607214178)已在同一提交的[只读体检](https://github.com/JobsKits/JobsEmailVerification/actions/runs/51606711616)通过后完成。核对了 Worker 版本、独立 D1、总控登录及 Gmail 签名检查。外部邮箱实际送达和原生服务器覆盖范围继续按[待办](../TODO/TODO.md)分别记录。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
