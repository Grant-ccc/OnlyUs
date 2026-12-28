# Feed 数据设计与 #16 软件侧交付

## 首轮评审 R05、R07（#57）

编辑或发布失败后返回可选择继续编辑，保留全文与请求 ID。首页、发布回执与分页按 ID 去重，保留较新版本，按创建时间和 ID 倒序排列。首页请求提供分页游标。首页失败后发布成功会重新加载首页，保留已发布内容和读取重试入口。Edge 已覆盖迟到首页、分页重复、失败恢复和草稿重试。

更新：2026-12-26（北京时间）。关联 [PRD §3](Only_Us_PRD_V1.0.md)、[软件设计](Software-Design.md)、[AI 接口设计](AI-Interface-Design.md) 与 [Issue #16](https://github.com/Grant-ccc/OnlyUs/issues/16)。

## 范围与依赖

本轮实现 #16 的软件侧最小闭环：用户发布文字动态、双方共享倒序时间线、服务端校验、重复提交去重、分页、刷新恢复，以及每条用户动态对应一条持久待回应任务。角色动态通过服务端内部写入能力进入同一时间线；真实 AI 生成和回应仍由后续联调完成。

#10 已通过真机验收。本页同时交付 #4 的 Feed 与待回应任务数据段。#11 的通用任务基础与 #2 的 AI 协议仍未关闭；#16 使用 Feed 专用持久任务表完成软件侧切片，不把 #11、#2 或真实 AI 联调标记为完成。

## 数据模型

迁移 `013_feed_posts.sql` 新增两张关系隔离表。

`feed_posts`：

- 主键 `(relationship_id, id)`，`relationship_id` 外键指向 `relationships`。
- `author_type` 为 `user` 或 `character`，由服务端决定；客户端发布接口只能创建 `user` 动态。
- `text` 保存去除首尾空白后的 1–2000 字符正文；客户端和服务端使用同一共享校验。
- `version`、`created_at`、`updated_at`、`deleted_at` 为后续编辑、删除和并发控制预留；当前发布只写首版记录。
- 时间线索引按 `(relationship_id, deleted_at, created_at DESC, id DESC)` 排序，发布时间相同时以 UUID 稳定倒序。

`feed_response_jobs`：

- 每一条用户动态在同一关系下唯一对应一条任务，唯一键 `(relationship_id, post_id)`；任务主键为 `(relationship_id, id)`。
- `kind = feed.respond`，`post_version` 记录来源动态版本。
- 状态预留 `queued / claimed / waiting / running / succeeded / failed / unknown / invalidated`；当前发布写入 `queued`。
- 预留 `available_at`、租约所有者／到期时间、`attempt_id`、尝试次数、`result_id` 与错误码，供后续执行器接管、核对和恢复。
- 角色动态不创建待回应任务。真实 AI 何时领取、重试、回应形式与交付结果仍受 #2／#11 及后续联调约束。

## 接口契约

`GET /api/v1/feed?limit=20&cursor=...`

- 仅使用当前认证会话绑定的关系。
- `limit` 为 1–50，默认 20；游标编码上一页最后一条的 `createdAt + id`。
- 查询按 `created_at DESC, id DESC` 做 keyset 分页，返回 `{ posts, nextCursor, hasMore }`。
- 翻页期间插入新动态不会使较早页面重复或遗漏；非法游标返回 400。

`POST /api/v1/feed`

- 请求严格为 `{ id: UUID, text: 1–2000 字符 }`，拒绝分类、隐私范围等额外字段。
- 第一次发布在同一数据库事务中写入动态和 `feed.respond` 任务；任一步失败整体回滚。
- 同一 `id`、同一正文重试返回已有动态和 `duplicate: true`，不会多写动态或任务。
- 同一 `id` 对应不同正文返回 409；其他关系不能读取或写入当前关系的记录。

## 正式页面

Feed 不再显示“暂未接入”。页面沿用确认原型的时间线卡片、作者／北京时间、圆头像、正文行高和底部导航：

- 初次加载、空白列表、加载失败分别呈现；失败可重试。
- 顶部加号打开居中发布浮窗；未保存内容关闭时二次确认，发布失败保留正文和同一请求标识可重试。
- 发布成功关闭浮窗并显示在共享时间线；重开 App 从服务端恢复。
- 有更早记录时显示“加载更早动态”；加载更多失败保留已显示内容并可重试。
- 表情、评论、分享与自有动态管理入口保持禁用，分别留给 #18、#19、#26 与 #17；本项不伪装已完成后续互动。
- 390px 与 320×568 已检查无横向溢出，发布浮窗保持在视口内。

## 设置内开发开关

所有者完成 #16 手机验收后追加要求：设置页提供“开发”按钮，用来体验一组展示数据；默认关闭，展示数据不得预先写入正式页面。

- “开发”作为设置页最后一行，以 `role="switch"` 提供明确开关状态，默认 `aria-checked="false"`，文案区分“展示数据 · 已关闭／已开启”。
- 开关状态只保存在当前设备 WebView 的 localStorage；服务端没有接口、字段或迁移，不跨设备同步。
- 开启后，Feed 顶部显示“开发展示 · 以下内容仅用于界面预览，不会保存”，时间线展示 6 条内存合成动态，混合用户与角色内容及多行正文；发布按钮禁用，避免意外写入真实动态。
- 关闭后退出展示态并重新加载真实 API 时间线；合成动态不写入 MySQL，也不与真实内容混合。
- 开发态下 Feed 不显示真实分页入口；关闭时恢复正常分页、空白和失败状态。

## 验证结果

- 隔离 MySQL `only_us_feed16_test`：013 迁移成功；`npm run test:db` 的全部 10 项数据库专项通过。
- Feed 数据库专项覆盖：发布与任务原子提交（注入冲突任务 ID 使任务写入失败时动态回滚）、同标识幂等与冲突、非法输入、关系隔离、角色动态无任务、45 条以上稳定 keyset 分页及翻页期间插入新动态无重复遗漏。
- `npm test`：46 项常规通过，10 项数据库专项按环境跳过；`npm run build` 前后端生产构建通过。
- 浏览器通过真实身份 API、隔离 MySQL 与正式页面验证：激活、空状态、发布失败保留草稿、重试成功、刷新恢复、用户与角色共享时间线、加载失败与空状态区分、分页及 320px 布局通过；设置内“开发”默认关闭，开启后仅显示 6 条内存动态且真实库条数不变，关闭后恢复真实时间线，轨道颜色／滑块位移计算样式和重开保持通过。截图保存在本机忽略目录 `.local/feed16-worktree/.local/screenshots/feed16/`。
- 提交 `bd3c095` 的 [Build and MySQL integration](https://github.com/Grant-ccc/OnlyUs/actions/runs/51919429760) 与 [Android trial APK](https://github.com/Grant-ccc/OnlyUs/actions/runs/51919429759) 均通过。
- 固定签名成品为 `.local/android/signed-1102-a000df7/在你身边.apk`，版本 1102，SHA-256 `602cd63db572baa01f17a1266bbb1ae0e31ad9e666944c27ddbc3fc908d0fddd`，与既有 APK 使用同一证书。包内已核对包含“写一条动态／还没有动态／加载更早动态”等正式 Feed 资源，未发现私有配置文件。
- 手机验收后端已切到本轮代码，EasyTier HTTPS、证书指纹与隔离 MySQL 健康检查通过；隔离手机库先单独追加已验证的 013 SQL 并记录迁移项，因为库内既有 012 摘要存在历史漂移。未调用真实模型，未操作现用旧数据。
- 所有者确认 1102 手机真机验收通过，并追加设置内默认关闭的“开发”展示开关。追加功能的提交 `651bd7b` 的 [Build and MySQL integration](https://github.com/Grant-ccc/OnlyUs/actions/runs/51927349110) 与 [Android trial APK](https://github.com/Grant-ccc/OnlyUs/actions/runs/51927349047) 均通过。
- 含开发开关的最终固定签名包为 `.local/android/signed-1106-56b5e8e/在你身边.apk`，版本 1106，大小 4,040,620 字节，SHA-256 `7fd7c6493dbf9114e412ff52ac99344f9b0b83aeca68dcff67b87b1691f1bfb3`，证书仍为 `02a84d84db02db4a168470eb1a455cc9b8fcb22e36ef19bf1543bea2aa4032f5`。已核对包内包含“开发／开发展示／展示数据 · 已关闭／已开启”和展示动态文案。

所有者确认 #16 手机验收通过；含追加开发开关的 1106 包作为后续体验更新交付。

[开发路线](Roadmap.md) · [返回首页](Home.md)
