# Worker 与 D1 隔离联调

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

从工程根执行 `npm run test:worker`。脚本调用锁定版本的 Wrangler 试打包，然后在本地 workerd 载入编译产物、静态文件和隔离 D1。外部发信全部由 [测试出站处理器](./worker.mjs)接管。

用例先登录和保存策略，再跑数字验证、邮件链接、模拟主通道超限、备用受理和一次性领取。每次运行销毁隔离实例。数据库迁移文件布局变化时同步用例与 [Worker 模板](../../部署/Cloudflare/wrangler.jsonc)，不使用远端数据。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
