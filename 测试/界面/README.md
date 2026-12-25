# JobsEmailVerification · 总控后台、邮件确认与官网回归

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、运行方法](#run)
- [二、测试范围](#matrix)
- [三、实现与证据边界](#review)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

[浏览器用例](./browser.mjs)用隔离的 [**Playwright**](https://playwright.dev/) 上下文访问测试域名。后台与确认页请求通过进程内的 [服务入口](../../代码/项目代码/后端/Worker/index.js) 处理，沿用真实请求校验、会话、路由、响应安全策略和内存 [**SQLite**](https://sqlite.org/) 数据库。测试随机生成凭据，模拟邮件投递与故障，不读取部署配置，不发送外部邮件。

[官网](../../官网/index.html)使用独立浏览器上下文和本地静态资源，模拟两套 API。验证只有正式卡片提供总控入口，手动检测只读两端的存活与就绪状态，不携带鉴权头和 Cookie。覆盖 15 种平台的五个接口示例、操作图标、Three.js 信封开合与键盘交互、静态回退、页面跳转与 320、390、1280 宽度。

找回流程只使用测试邮箱和内存拦截的邮件。验证未配置提示、等长邮箱掩码、返回登录、两处密码独立显隐与清除、短密码提示、确认不一致、错码、重置成功和新旧凭据。官网的复制操作用测试页内存模拟，避免改写系统剪贴板。

## 一、<span id="run">运行方法</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

使用 [**Node.js**](https://nodejs.org/) 24 或更新版本，测试环境需能解析 `playwright-core`，默认使用本机已安装的 [**Google Chrome**](https://www.google.com/chrome/)。可用 `JEV_BROWSER` 指定可用的浏览器通道。测试依赖与生产包分离。在产品根目录执行以下命令。

```sh
node 测试/界面/browser.mjs
```

如果当前测试机尚未安装该模块，以下命令会在工程外的临时目录安装本次核验版本。仅在需要时执行。浏览器本体需另行准备。

```sh
PLAYWRIGHT_DIR="$(mktemp -d)"
npm install \
  --prefix "$PLAYWRIGHT_DIR" \
  --ignore-scripts \
  playwright-core@1.59.1
NODE_PATH="$PLAYWRIGHT_DIR/node_modules" node 测试/界面/browser.mjs
```

通过时终端显示 `PASS` 和版本，失败时返回非零状态。每次运行在当前测试目录的 `.项目相关报告/` 下更新同名截图。截图只含测试数据，不纳入 [**Git**](https://git-scm.com/)。业务测试之外的浏览器用例需单独运行。

## 二、<span id="matrix">测试范围</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

> 按 [需求与评审](../../需求/项目需求与开发评审/README.md) 对应 R02、R08、P02 和 P04。页面以路由为单位，`/admin` 与 `/verify` 共 2 页、0 个子页面。根路径是后台别名。登录、会话过期、确认结果和菜单属于页内状态。

| 页面或操作 | 运行时检查 |
| --- | --- |
| [总控后台](../../代码/项目代码/前端/Web/admin.html) | 无预设密码，登录失败后恢复、退出和会话失效。检查渲染内容与浏览器存储不含测试凭据 |
| [通道配置与总览](../../代码/项目代码/前端/Web/admin.js) | 模拟 [**Gmail**](https://mail.google.com/) 超限、[**Brevo**](https://www.brevo.com/) 接替、[**Resend**](https://resend.com/) 未配置。区分首选、预计使用和最近受理。检查手动切换、启停、日限额、保存后刷新、全不可用、版本冲突与撤销 |
| 业务和事件 | 空态、业务筛选、清空、请求编号展开。快进 31 秒触发轮询，检查网络异常时标示未知、恢复后更新、草稿与展开项保留 |
| [主题与语言](../../代码/项目代码/前端/Web/locale.js) | 白天、黑夜、跟随系统。校验旧偏好降级、语言与主题刷新恢复、键盘选择、菜单定位、十种语言切换。只有 `jev.theme`、`jev.language` 属于本地偏好 |
| [邮件确认](../../代码/项目代码/前端/Web/verify.js) | 缺失、格式错误及有效片段。打开链接不提交，清除地址栏片段后才允许点击。确认失败可重试，成功后旧链接失效。页面不读取管理员会话 |
| [响应式布局](../../代码/项目代码/前端/Web/console.css) | 1440、799、390、320 像素视口检查页面横向溢出。截图文件为 `desktop.png`、`mobile.png`、`english.png`、`login.png` 和 `verify.png` |

## 三、<span id="review">实现与证据边界</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

标准 Web 使用本地脚本、系统字体和原生表单控件。桌面先比较发信通道，再并排查看业务与事件。窄屏改为逐通道编辑，事件保留字段标题。确认页只保留本次确认操作。后台未授权或失联时禁止用样例数据代替实时状态。

设计与复查使用 `ui-ux-pro-max`、`frontend-design` 和 `impeccable` 划分通道、当前状态与修改区，按 `motion-design` 对菜单开合、开关反馈和减弱动效分级，按 `web-design-guidelines` 核对键盘焦点、标签与表单。版本与恢复入口见 Jobs 全局公约「外源用户级 Skills 现用清单」。这些工具不属于页面运行依赖。

本地核验使用 Chromium 159.0.8154.113 与 `playwright-core` 1.59.1。真实手机、其他浏览器、各语言母语审校、生产证书、真实云端登录与外部邮件送达需分别验证。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
