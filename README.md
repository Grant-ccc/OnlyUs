# Only Us · 在你身边

李泽言主题的个人安卓陪伴应用。当前工程使用 React、TypeScript、Fastify、MySQL 与 Capacitor；仓库名称和现有应用标识仍为 `by-your-side`。

**当前需求基线：[Only Us PRD V1.0](docs/wiki/Only_Us_PRD_V1.0.md)**。后续原型与技术设计以它为基础，原对话中已确认的详细业务规则继续有效。适用规则见[需求基线说明](docs/wiki/Requirements-Baseline.md)。现有实现与旧原型不代表 V1.0 已完成。

## 从这里开始

- #9 开发交付：[身份与关系隔离实现／测试／启动说明](docs/wiki/Device-Identity-Implementation.md)，新版入口 `/only-us.html`；本地隔离验证通过，真机验收待完成。

- 设计评审：[一页建议、待决定事项与开工条件](docs/wiki/Design-Review-One-Page.md)。当前仅评审，尚未授权功能开发。

- 产品需求：[PRD V1.0](docs/wiki/Only_Us_PRD_V1.0.md)与[基线说明](docs/wiki/Requirements-Baseline.md)。
- V1.0 软件开发准备：[核对与需求增量](docs/wiki/Software-Baseline-Audit.md)、[软件设计](docs/wiki/Software-Design.md)、[AI 协作契约草案](docs/wiki/Software-AI-Contract.md)、[Issue 规范](docs/wiki/Engineering-Workflow.md)、[测试发布规范](docs/wiki/Verification-and-Release.md)。[GitHub Issues 清单](docs/wiki/Issue-Plan-V1.md)已创建并核对，最新设计进度见下项。
- 首批设计：[#2 AI 接口](docs/wiki/AI-Interface-Design.md)、[#3 云端认证](docs/wiki/Cloud-Auth-Design.md)、[#7 搜索导出](docs/wiki/Chat-Search-Export-Design.md)、[#8 头像](docs/wiki/Avatar-Upload-Design.md)及 [AI 确认问题](docs/wiki/AI-Review-Questions.md)已形成软件侧方案，待评审；其他功能未开工。
- 开发导航：[项目结构](docs/wiki/Project-Structure.md)、[开发与交付](docs/wiki/Development.md)、[开发路线](docs/wiki/Roadmap.md)。
- 当前验证与交付：[最小记忆与日常互动](docs/wiki/Minimal-Memory.md)、[安卓连接](docs/wiki/Android-LAN.md)。
- 历史参考：[旧需求文档](docs/archive/README.md)、[旧交互原型](prototypes/README.md)、[视觉设计](design/README.md)。

## 目录

```text
apps/
  web/                 React 客户端、Android 工程与现有交互参考页
  server/              Fastify API、生活推进、AI 与持久化；test/ 为后端测试
packages/shared/       共享类型、Zod 校验与业务数据结构
database/migrations/   按编号执行的 SQL 迁移
docs/
  wiki/                当前 PRD、基线、技术文档与 GitHub Wiki 发布源
  reference/           公开角色辅助资料与来源索引
  archive/             旧需求、早期体验样例与旧项目说明
prototypes/legacy/     独立 HTML 历史原型及其检查、打包脚本
design/                视觉方向、历史效果图与绘图脚本
assets/branding/       应用图标的源素材
scripts/               开发、验证、数据库、连接与发布工具
.github/workflows/     构建及隔离 MySQL CI
.local/                私人配置、备份、安装包与本机产物（不提交）
```

新增文件的归属与脚本入口见[项目结构说明](docs/wiki/Project-Structure.md)和[脚本索引](scripts/README.md)。

## 本地开发

需要 Node.js 22.12+。MySQL 可使用 Docker 开发服务，也可配置已有 MySQL 实例。私有配置仅在本机 `.env.local` 与 `.local/` 中保存。

```sh
npm ci
npm run setup:local
npm run db:up
npm run db:migrate
npm run dev
```

`setup:local` 不覆盖已有配置。默认开发页面为 `http://127.0.0.1:17400`，API 为 `http://127.0.0.1:17401`，开发 MySQL 绑定本机 3307。已有 MySQL 时配置 `.env.local` 并跳过 `db:up`；勿改用其他项目的数据库。正式服务的启动和停止见[开发与交付](docs/wiki/Development.md#平时启动检查和停止)。

文字模型密钥只在服务端读取，配置方式见[模型配置](docs/wiki/AI-Setup.md)。模拟检查不证明真实人物语气已经验收。

## 验证

```sh
npm run check
npm test
npm run build
# 隔离 MySQL 环境：
npm run test:db
# 历史原型，无真实 API 或模型调用：
npm run test:prototype
```

`npm test` 默认跳过真库用例；`test:db` 执行真实数据库检查。网页、安卓和备份专项命令见[脚本索引](scripts/README.md)。真实通知、云部署和其他 V1.0 目标应按开发路线分别实现与验收。

## 文档与历史设计

`docs/wiki/` 为版本化文档源，[GitHub Wiki](https://github.com/Grant-ccc/by-your-side/wiki)为发布副本。运行 `python scripts/sync_wiki.py` 检查和导出，`python scripts/sync_wiki.py --publish` 发布；只发布已核对、适合公开的内容。

旧原型可打开 [独立 HTML](prototypes/legacy/在你身边-原型.html)，或在仓库根目录运行 `python -m http.server 8000 --bind 127.0.0.1` 后访问 `http://127.0.0.1:8000/prototypes/legacy/`。它使用示例数据，未接入真实 AI；不作为 V1.0 新原型。

角色来自《恋与制作人》，本项目为个人非官方应用，不对第三方角色主张所有权。私人 prompt、真实私聊、密钥、配对信息和备份均不上传。
