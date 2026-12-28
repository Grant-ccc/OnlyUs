# #10 正式四 Tab 与设置入口

## 首轮评审 R05（#53、#54、#55、#57）

共享返回处理在 #54 集成。Plan 新增、编辑、心得和 Feed 发布在编辑期间占用一条同路由历史记录。返回时先处理浮层，继续编辑保留原文和请求 ID，明确放弃后返回。Android 系统返回接入 WebView 历史。浏览器后退与普通子页前进后退回归通过，Android 系统返回待真机验收。

2026-12-19：#9 真实手机验收通过后，所有者授权推进 #10。新版正式入口 `/only-us.html` 激活后直接进入 Feed／Plan／Chat／Settings。复用已确认稿的字标、图标路径、米白酒红配色和设置卡片结构，主 Tab 有选中状态，子页隐藏主导航，支持浏览器刷新／历史后退及显式返回。

设置提供个性化、记忆管理中心、文字模型和关于应用；记忆可进入成长记录，Chat 可进入历史，Feed 可进入精选。当前业务数据接口尚未完成的页面显示未接入状态，不注入示例数据。发布、添加计划和发送消息暂禁用。设置底部提供 #9 检查连接与退出入口。无新增数据库迁移、AI 调用或云资源。

隔离 MySQL 与真实 API 的 Edge 验证通过：继承 #9 激活、失效、恢复和退出，核对 320／390／430px 与 520px 短屏、四项导航和选中态、设置各子页返回、成长记录刷新与历史后退，无横向溢出或页面异常。类型和生产构建通过。Android CI 与 #10 目标手机体验另行记录。当前 Draft PR，尚未替换手机现用 #9 测试包。

[回到身份实现记录](Device-Identity-Implementation.md) · [#10 Issue](https://github.com/Grant-ccc/OnlyUs/issues/10)

2026-12-20 交付复核：远端 [Draft PR #53](https://github.com/Grant-ccc/OnlyUs/pull/53) 的源码树与本地 `d613c9d` 完全一致。[MySQL CI](https://github.com/Grant-ccc/OnlyUs/actions/runs/50529250304) 和 [Android CI](https://github.com/Grant-ccc/OnlyUs/actions/runs/50529250301) 均通过。合并构建 `67c1f93` 的 1082 测试 APK 已用原固定证书签名，版本、文件摘要和新版启动入口核对通过。电脑 EasyTier 身份测试后端健康通过；等待所有者安装并完成 #10 四 Tab 与子页的真机验收。
