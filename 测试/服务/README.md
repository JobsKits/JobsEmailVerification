# 服务与接口回归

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

在工程根目录执行 `node --test "测试/服务/*.test.mjs"`。测试使用独立内存库和随机测试凭据，通过实际 Fetch 入口调用业务层。供应商的模拟响应仅从测试入口注入。

- [验证状态](./verification.test.mjs)覆盖原业务、会话、用途、过期与并发。
- [管理员找回](./recovery.test.mjs)使用内存库和临时 SQLite 文件，覆盖预绑定、等长脱敏提示、跨源请求、错码锁定、有效期、并发重置、会话注销、重启和数据归零。
- [通道路由](./routing.test.mjs)检查管理鉴权、降级和恢复、受理未知、投递日志写失败与额度保护。
- [合同检查](./contract.test.mjs)以 [v1 文件](../../代码/接口契约/openapi.json)和[下游客户端](../../代码/接入示例/Node/Client.mjs)验证三种内部投递路径的公共行为。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
