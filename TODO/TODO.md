# 生产验收清单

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

下列项目依赖实际部署环境，当前保留为上线检查。完成时记录操作者、实例、版本与脱敏证据。

- [x] 分开建立 sandbox 和 production 环境，限制只接受 main，配置 GitHub Pages 使用 Actions 发布。
- [ ] 按 [Actions 部署说明](../部署/README.md#actions) 配置正式密钥，先体检再发布。核对第二次发布、恢复点和通道状态后开启自动部署。
- [ ] 确认正式域名、账户隔离、来源限流、管理入口访问范围和证书更新方式。
- [ ] 由发件账号完成脚本授权，配置安全存储，使用已授权收件地址验证到达率、时延和链接片段保留。
- [ ] 验证备选发信服务的独立额度和计费上限，演练限额、切换、恢复和停发。
- [ ] 在目标 Linux、WindowsOS 和 MacOS 上核对原生快捷入口、升级、备份恢复、反部署、服务托管及权限。
- [ ] 在实际 Cloudflare 账户核对最小权限、D1 迁移、Workers 版本回退和定时清理。只在专用测试库排练归零。
- [ ] 核对手机真机、不同浏览器、多语言母语审校和无障碍。
- [ ] 确认容量、探针失联告警、数据保留、恢复目标与责任人。统一账户中心留作未来独立项目。

<a id="🔚" href="#前言" style="font-size:17px; color:green; font-weight:bold;">我是有底线的➤点我回到首页</a>
