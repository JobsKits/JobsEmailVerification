# JobsEmailVerification · 源码包验收

![Jobs出品，必属精品](https://picsum.photos/1500/400)

<!-- jobs-toc:start -->
<!-- jobs-toc:source {"v":2,"token":"[toc]"} -->
<details>
<summary>📚 目录（点击展开 / 收起）</summary>

- [🔥 前言](#%E5%89%8D%E8%A8%80)
- [一、本地复验](#verify)
- [二、工作流与下载](#workflows)

</details>
<!-- jobs-toc:end -->

---

## 🔥 <span id="前言">前言</span>

[打包器](./build.mjs)按[文件清单](./files.json)生成同一份跨平台源码包。使用前须核对来源和摘要，部署时再按[配置说明](../../部署/配置/README.md)生成私有凭据。

## 一、<span id="verify">本地复验</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

在本文件所在目录执行，建议使用独立的干净工作树。需要 [**Node.js**](https://nodejs.org/) 24、npm、tar、[**OpenSSL**](https://openssl-library.org/) 与基础系统工具。安装将按锁文件重建依赖，测试使用临时数据、短暂的环回 HTTPS 服务和模拟邮件。Worker 联调先在本机构建，再通过 Miniflare 运行，不访问真实邮件通道或发布云端。

```sh
cd ../..
npm ci
npm test
npm run test:worker
node .github/Distribution/build.mjs
```

- [分发清单](./files.json)的 `required` 和 `documents` 每项都须存在，打包前核对文档中的相对链接。保留[官网源码](../../官网/index.html)、应用源码、接入示例、OpenAPI、Apps Script、公开配置模板、全部数据库迁移、归零脚本、三端部署入口、测试和本地复验工具。系统托管模板见各平台说明。
- [根文档](../../README.md#architecture)的架构图和部署图直接引用随包提供的 SVG，展开图下的折叠区即可复制 Mermaid 源码。修改流程时一并核对图中文字和连线。
- 源码包保留官网源码及依赖锁。构建 Pages 时由锁文件提供 Three.js 的两个浏览器模块和许可，源码包不夹带 `node_modules`。
- 只按清单读取普通文件。禁止目录和符号链接，拒绝重复清单项、空源码、未登记的 SQL 迁移和写入实例数据的 Worker 模板。打包后在独立临时目录解压，逐项比对文件总数、路径及内容摘要。不要把敏感值粘贴到清单内的源码或文档，有限的凭据特征检查无法代替人工审核。
- 默认清理本轮临时文件。需要保留源码包时，从产品根执行下列命令。输出参数可以使用绝对路径，或相对于产品根的路径。目标目录已存在时拒绝覆盖。命令失败请依据终端中的首个错误修正后重新验收。

```sh
node .github/Distribution/build.mjs 发布包/本地验收
```

## 二、<span id="workflows">工作流与下载</span> <a href="#前言" style="font-size:17px; color:green;"><b>🔼</b></a> <a href="#🔚" style="font-size:17px; color:green;"><b>🔽</b></a>

- [独立仓库](https://github.com/JobsKits/JobsEmailVerification)已启用工作流。[Deploy.yml](../workflows/Deploy.yml) 承接 main 推送与手动云端任务，先调用同一提交的 CI。测试与正式 API 按各自开关更新，官网独立构建公开资源。环境权限和变量见[部署操作](../../部署/README.md#actions)。
- [CI.yml](../workflows/CI.yml) 接受 main 以外的分支推送、拉取请求、手动运行及工作流调用，在 Ubuntu 24.04 上依次安装锁定依赖、跑自动测试、Worker 联调与解包验收。失败即阻断后续步骤。浏览器测试按[单独说明](../../测试/界面/README.md)运行。托管 Linux 结果仅代表该环境。
- [Release.yml](../workflows/Release.yml) 只接受手动运行，选择所需分支或标签。它[复用同一提交的 CI](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)，成功后上传名含提交号及运行尝试编号的 Actions 制品，申请保留 7 天。CI 与 Release 不接收生产密钥，不创建标签、公开发行版或线上部署。
- 在对应运行页核对提交号和各项结果，下载并解开 Actions 制品的外层压缩文件。在含 `SHA256SUMS` 和 `JobsEmailVerification-v版本号-source.tar.gz` 的目录内执行下列命令之一。摘要不符立即停用。核验通过后再将源码包整体解到新目录，保留子目录结构与启动文件权限。

```sh
# Linux
sha256sum -c SHA256SUMS

# MacOS
shasum -a 256 -c SHA256SUMS
```

Windows PowerShell 在同一目录运行以下命令核对唯一的源码包。

```powershell
$Package = @(Get-ChildItem -File -Filter 'JobsEmailVerification-v*-source.tar.gz')
if ($Package.Count -ne 1) { throw '请确认只有一份源码包' }
$Digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $Package[0].FullName).Hash
if ((Get-Content -Raw SHA256SUMS).Trim() -ne "$Digest  $($Package[0].Name)") { throw '摘要不一致' }
```

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
