# 脚本入口

所有命令默认从仓库根目录运行。现用脚本路径保留，避免影响登录任务、部署和私人运行配置。

| 用途 | 推荐入口 | 实现或说明 |
| --- | --- | --- |
| 开发与本机配置 | `npm run dev`、`npm run setup:local` | `dev.mjs`、`init-local-env.mjs` |
| 类型、单元与构建 | `npm run check`、`npm test`、`npm run build` | workspace 检查；默认测试跳过 MySQL |
| MySQL | `npm run db:up`、`db:migrate`、`db:check`、`test:db` | `test-db.mjs`；真库检查使用隔离测试环境 |
| 备份与恢复 | `npm run db:backup`、`db:restore`、`test:backup` | `db_backup.py`、`test_backup.py`；恢复前按文档确认目标 |
| 网页检查 | `npm run test:web`、`test:local-chat` | `check-web.cjs`、`check-local-chat.cjs` |
| Only Us V1 交互原型 | `node scripts/check-only-us-interactions.cjs` | 先按 `prototypes/only-us-v1/README.md` 启动 4176 预览服务；仅合成数据，Edge 浏览器检查 |
| Only Us Feed 视觉对照 | `node scripts/check-only-us-feed-visual.cjs` | 共用字体／几何与最新行内交互检查；原稿和交互版对照图、说明及度量输出到 `.local/screenshots/only-us-v1/feed-comparison/` |
| 界面专项 | `node scripts/check-*.cjs` 中的具体文件 | 按其文件头的地址、服务与数据要求单独运行，不用通配符批量执行 |
| 手机连接 | `npm run setup:lan`、`dev:lan`、`test:lan` | `setup-lan.mjs`、`check-lan.mjs` |
| EasyTier | `npm run setup:easytier`、`start:easytier`、`test:easytier` | 当前私人连接方式；软件仅安装至 D 盘 |
| Android | `npm run android:sync`、`android:key`、`android:sign` | `android_sign.py`，签名密钥与 APK 不提交 |
| 图标导出 | `python scripts/export_app_icon.py` | 从品牌源素材导出应用资源 |
| Wiki | `python scripts/sync_wiki.py [--publish]` | 检查、导出，按需发布；不要夹带无关本地文档改动 |
| 历史原型 | `npm run test:prototype` | `prototypes/legacy/检查原型.cjs` |

`setup:tailscale` 等 Tailscale 命令保留为历史兼容入口，当前不使用。`train-persona-pilot.py` 属于本机实验复现工具，未接入正式生成链路，所需环境需独立准备。当前模型与实现状态以项目 Wiki 对应记录为准。

运行专项检查前阅读脚本头部；部分检查需要已启动的服务或隔离数据库，不能将模拟响应结果当作真实服务验收。
