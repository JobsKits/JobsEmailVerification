# 邮件通道离线测试

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、执行与定位](#run)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

用 [**Node.js**](https://nodejs.org/) 24 或更高版本执行 [T02、T04、T06、T08](../../需求/项目需求与开发评审/README.md#scope) 中的邮件通道检查。测试使用内存响应和虚构地址，无需邮件账户、外部依赖或网络。

## 一、<span id="run">执行与定位</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

在本目录运行全组测试，通常数秒内结束。取消用 Ctrl+C。终端显示用例名、断言和堆栈，失败时进程返回非零值，不输出文件。

```shell
node --version
node --test "./*.test.mjs"
```

- [publish.test.mjs](./publish.test.mjs) 用内存模拟 Google 项目创建、上传与版本发布，核对取消与源码不一致时停止。
- [providers.test.mjs](./providers.test.mjs) 核对单地址、模板、签名以外的通道凭据、幂等键、限额、错误分类和收件拒绝。
- [gmail.test.mjs](./gmail.test.mjs) 运行真实 [Code.gs](../../代码/项目代码/GoogleAppsScript/Code.gs)，用内存对象模拟 Google 宿主，核对部署清单、权限、签名、过期、锁、重放、配额、回执跳转和发送中断。只复现该组可运行 `node --test ./gmail.test.mjs`。
- 若出现超时，先核对运行时版本和失败行的模拟响应。不要把真实发件密钥放进测试。账户授权、云端并发、真实延迟与收件率按[部署验收](../../部署/GoogleAppsScript/README.md#delivery)单独核对。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
