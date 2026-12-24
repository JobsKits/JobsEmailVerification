# JobsEmailVerification · 项目需求与开发评审

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、原始需求](#source)
- [二、角色、范围与验收追溯](#scope)
- [三、开发评审](#design)
  - [3.1、接口和存储](#jobs-toc-heading-5)
  - [3.2、探针与反馈](#jobs-toc-heading-6)
- [四、部署、交接与边界](#deployment)
- [五、验收与变更](#accept)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

2026-12-24 · v1.0 · 需求方 Jobs。下游业务只需确认某次请求中的邮箱是否由用户控制。每个业务继续保存自己的账户、凭据与登录态。

## 一、<span id="source">原始需求</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

本次对话原文，保留编号。

> 1、所有业务共用一套邮箱验证服务，各自维护独立的用户账户。
>
> 2、邮箱验证需要支持：数字验证码+点击邮件链接验证
>
> 3、暴露出来接口给下游程序对接
>
> 4、写脚本，我未来要进行部署在真实的服务器上，为了未雨绸缪，你需要写对多个平台的部署脚本（先准备环境（环境体检），完毕以后部署代码）。用你推荐的架构：**Cloudflare Workers + D1 + Google Apps Script + Gmail**
>
> 5、项目的README.md里面要写这个的架构
>
> 6、我以后要替换只替换JobsEmailVerification里面的零部件，对外的接口要保持稳定可用
>
> 7、这个写进/Users/jobs/Documents/GitHub/JobsProds里面去
>
> 8、要写JobsEmailVerification总控后台，后面更换渠道（邮件发送通道）就直接在总控后台里面进行手动切换（比如超限了的话，就自动切）
>
> 9、先写需求，再写代码。我不着急，你慢慢写

前序确认先做方案 A，预留方案 B。当前只签发与核对验证请求。未来的统一账户中心可作为独立调用方接入，不根据相同邮箱自动合并账户。

## 二、<span id="scope">角色、范围与验收追溯</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

| 编号 | 权限与结果 | 设计 / 用例 |
| --- | --- | --- |
| R01 | 每个业务后端独立鉴权，仅访问本业务的请求 | T01 同邮箱不同业务、用途与请求互不可替代 |
| R02 | 收件人使用六位数字、邮件链接或同封任选其一 | T02 链接预取无效，必须主动确认，任一成功即废止另一种方式 |
| R03 | 业务可发起、确认、查询并一次性领取结果 | T03 重试、跨业务读取、重复领取、超时与并发 |
| R04 | 运维先体检再部署，默认使用托管计算、数据库与邮件桥 | T04 三系统入口、缺配置阻断、迁移、健康、回退 |
| R05 | 开发者按项目首页的架构和示例接入 | T05 对照接口契约和实测响应 |
| R06 | 更换发件通道和运行环境不改 v1 | T06 相同请求在不同适配器返回同一结构 |
| R07 | JobsProds 内独立工程，保留现有产品改动 | T07 总览、目录与链接 |
| R08 | 管理员可改首选通道、开关自动切换、控制额度及查看原因 | T08 配置持久化、越权、额度耗尽、恢复及全不可用 |
| R09 | 先形成需求基线，再开发、回归和盘点 | T09 资产盘点与三级证据分开记录 |

## 三、<span id="design">开发评审</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

采用 [**Cloudflare Workers**](https://developers.cloudflare.com/workers/) 和 [**D1**](https://developers.cloudflare.com/d1/) 承载服务，主通道用 [**Google Apps Script**](https://developers.google.com/apps-script/reference/mail/mail-app) 调用 [**Gmail**](https://mail.google.com/)。适配器候选为 [**Brevo**](https://developers.brevo.com/) 和 [**Resend**](https://resend.com/docs)。备选通道须独立开通并配置，禁止自动购买或轮换账号绕过限额。为复用 Worker 的 Fetch 处理器，自有服务器选用 [**Node.js**](https://nodejs.org/) 与 [**SQLite**](https://sqlite.org/)，两种部署共享接口和迁移定义，库独立。

按项目默认使用标准 Web。管理后台支持桌面与移动浏览器、登录退出、通道状态、启停与排序、自动切换、额度、业务用量、脱敏事件与空态。密钥由运维注入，不经网页回显。公开确认页不得载入第三方追踪，令牌放 URL 片段，打开后显式确认。管理会话和下游密钥隔离。

```mermaid
sequenceDiagram
    participant A as 业务后端
    participant V as 验证服务
    participant M as 发信通道
    participant U as 用户
    A->>V: 发起带幂等键的验证请求
    V->>M: 预占额度并投递
    M-->>U: 验证码或链接
    V-->>A: 请求编号与有效期
    alt 输入验证码
        A->>V: 提交本次请求的数字码
    else 点击邮件链接
        U->>V: 打开页面后主动确认
    end
    A->>V: 查询状态并领取本次验证结果
    V-->>A: 一次性授权本业务继续
```

### <span id="jobs-toc-heading-5" data-jobs-toc="v2">3.1、接口和存储 <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a></span><!-- jobs-toc:heading-end -->

- 下游后端以独立密钥请求 `/v1` 的 `/email/send`、`/email/verify`、`/email/status`、`/email/consume`。发送支持 `code`、`link`、`both`。下游把请求编号绑定原账户操作，查询仅作展示，领取成功才执行。错误码和结构遵循机器可读契约。v1 仅允许向后兼容扩展，破坏性变动另开版本。
- 验证表保存随机请求编号、业务、用途、邮箱带密钥摘要、验证码和链接摘要、幂等键摘要、尝试数和期限。限额按时间窗计数，通道配置与操作记录独立。条件写入保证单次消费。日志不含邮箱原文、密钥、验证码和令牌。过期数据按保留期清理。
- 初始工程默认值为有效 5 分钟、最多输错 5 次、同业务同邮箱发送间隔 60 秒、每天 5 次，均属实现选择。新请求成功后同用途旧凭证作废。取消或关页不通过，超时后重开。发信结果不明时保留原请求且不跨通道重复发送。已确认额度不足才尝试启用且有额度的替补。无通道则明确失败。
- 首期实施顺序为需求、服务与契约、总控及接入、部署和回归。管理员调整路由不影响已发出的码或链接。首选与实际投递通道分开显示。下游密钥与发件密钥只在服务端。

### <span id="jobs-toc-heading-6" data-jobs-toc="v2">3.2、探针与反馈 <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a></span><!-- jobs-toc:heading-end -->

| 探针 | 对应需求 | 采集与触发 | 定位与恢复 |
| --- | --- | --- | --- |
| P01 | R04 | 部署及巡检请求存活与数据库就绪路径 | 连接、迁移或缺少配置单独复核，成功复测后解除 |
| P02 | R02、R08 | 每次投递记录通道、结果与时间，明确拒绝、超额和未知分开 | 后台显示降级或全部不可用，额度恢复或再次成功后更新 |
| P03 | R01、R03 | 按次记录校验与领取，检查过期、锁定及重复消费 | 业务凭请求编号核对，邮件受理不等同邮箱已验证 |
| P04 | R08 | 后台轮询失败或过期立即标明未知 | 恢复后刷新，保留切换事件，不用演示数据覆盖失败 |

## 四、<span id="deployment">部署、交接与边界</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

**R10 · GitHub Actions 自动化部署**　独立仓库的 main 推送先完成同一提交的自动化验收。生产自动部署由仓库开关控制，未启用时跳过生产部署。支持手动只读体检和发布。分支、拉取请求和源码包流程不得取得生产凭据。部署前核对最新提交、Worker 归属、D1 绑定与恢复点，部署后核验版本及 HTTPS 探针。首次发信账号授权和生产密钥由部署者维护。保留三端人工部署路径和 v1 接口。

**T10 · 验收范围**　验证首次及无本地回执的连续发布，覆盖缺配置、旧提交、未知资源、迁移失败和探测异常。以同一提交的 Actions 运行核实实际执行和跳过项，另行记录真实云端验收。

**R11 · 可移植部署**　用户将同一工程带到新服务器后，双击本机对应入口即可进入部署。缺少必要配置时逐项提示，输入不正确时解释修正方式并在当前步骤重试，可明确退出。已通过的配置保存在部署账户的私有目录，后续可复用。无人值守执行明确报告阻塞项。反部署和归零仍要求单独确认。

**R12 · 发布与可见结果**　主分支推送完成检查后，按实例独立发布测试和正式 API，再将可访问地址、提交版本、健康检查和使用说明展示在官网与 README。发信账号首次由持有人授权。隔离沙箱仅模拟投递，正式实例使用独立的数据库和凭据。部署检查不得自动发信。

MacOS、Linux、WindowsOS 从同一份源码分别进行环境体检、依赖准备、配置校验、数据库迁移、启动或云端部署、冒烟检查。先在隔离环境排练备份、反部署及恢复。管理员保管密钥、备份和渠道权限。首次云发布前校验域名、脚本授权与收件测试。官方 [Apps Script 配额](https://developers.google.com/apps-script/guides/services/quotas)按账号计算，个人版 100 收件人次，多个业务和重发共用。免费额度可能变化，成本以实有套餐为准。

<span style="color:#d32f2f;">【不确定 Q-001】真实服务器的系统版本、架构和公网入口尚未指定。先提供三平台脚本与自托管适配，实际生产组合另验。</span>

| 生产域名 | 预期峰值 | 交付时间 | 告警接收人 | 备份恢复目标 | 费用预算 |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## 五、<span id="accept">验收与变更</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- 一级要求本地跑通签发、两种验证、跨业务隔离、一次性消费及通道故障模拟，核对后台与探针。逐项记录已验范围。
- 二级还要求真实云及自托管 HTTPS、绑定独立账号的管理员、授权的外部邮箱收件与延迟、实际备份恢复和容量回归。
- 三级还要求多环境升级回滚、独立安全复核、故障演练和长期监控证据。目标指标由实际业务量补填。
- 变更时沿用 R / T / P 编号，追踪到测试和资产盘点。云账号、真实邮件、公网暴露和生产数据操作单独授权。本轮交付源码、部署入口与本地验证。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
