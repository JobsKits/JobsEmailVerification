# MacOS · 实施脚本

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、执行边界](#steps)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

通过[平台入口](../README.md)运行 [【MacOS】部署.command](./【MacOS】部署.command)。本包在三端内嵌一致的运行控制代码。按产品根目录相对位置读取业务、配置模板和锁文件，不能单独复制脚本离开工程。

## 一、<span id="steps">执行边界</span> <a href="#前言" style="font-size:17px; color:green;">🔼</a> <a href="#🔚" style="font-size:17px; color:green;">🔽</a>

- 无参数或 `--wizard` 使用[共享向导](../../配置/wizard.mjs)，默认自托管。云端改用 `--wizard --target cloud`。按[配置步骤](../../配置/README.md#wizard)填写缺项，私密内容隐藏输入。体检失败可就地修正，按 Ctrl+C 取消。核对目标并输入大写 `YES` 后部署。
- 再次运行复用工程外的实例配置。反部署和归零必须核对原回执、维护目标及数据处理方式。若使用外部配置，请继续提供同一 `JEV_CONFIG` 并显式指定目标。
- `--check` 仅检查源码清单，`--prepare` 可安装用户工具。`--doctor` 校验运行条件。`--deploy` 在指定环境实际发布。此显式命令默认云端，`--target server` 切换到自托管。依赖和常驻示例见[平台手册](../README.md)。
- 交互按空回车继续，Ctrl+C 停止。运行日志和版本收据位于 `JEV_HOME` 对应实例。脚本会在系统临时目录短暂创建同包运行模块，执行后移除。回滚、卸载及数据处理依照[恢复规则](../../README.md#operations)。检查失败不应继续发布。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
