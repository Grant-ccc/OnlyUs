# 项目结构与文件归属

更新时间：2026-12-06。当前需求基线为 [Only Us PRD V1.0](Only_Us_PRD_V1.0.md)，此前已确认的详细业务规则继续有效，见[需求基线说明](Requirements-Baseline.md)。

## 目录职责

| 目录 | 内容与维护约定 |
| --- | --- |
| `apps/web/` | React 客户端、Android 容器与现有 React 参考页；运行素材放 `public/` |
| `apps/server/` | API、AI 调用、生活推进、消息与记忆存储；测试在 `test/` |
| `packages/shared/` | 前后端共用类型、校验与数据结构 |
| `database/migrations/` | 已发布迁移保留编号与正文，新增迁移按顺序追加 |
| `docs/wiki/` | 当前需求、技术设计、开发路线和验证记录；GitHub Wiki 的版本化源 |
| `docs/reference/` | 适合公开的角色辅助资料和来源索引 |
| `docs/archive/` | 旧需求、体验样例和早期项目说明；不作为当前需求入口 |
| `prototypes/legacy/` | 独立 HTML 历史原型、打包与检查工具、原始预览图 |
| `design/` | 视觉方向、效果图绘制脚本；`mockups/original/` 与 `mockups/warm-red/` 分别保存两版历史效果图 |
| `assets/branding/` | 应用品牌与图标源素材 |
| `scripts/` | 开发、验证、备份、连接、打包和 Wiki 工具；分类入口见仓库 `scripts/README.md` |
| `.github/workflows/` | Android 构建与隔离 MySQL CI |
| `.local/` | 私人配置、配对、备份、实验、APK 与检查产物，不提交 |

根目录保留 README、AGENTS、npm workspace 配置、Compose、TypeScript 与格式化配置。`.env.local`、`node_modules/`、各应用 `dist/` 和 Wiki 工作副本保留现有用途与位置，不公开私人数据。

## 本次路径整理

| 原位置 | 新位置 |
| --- | --- |
| `原型/` | `prototypes/legacy/` |
| `效果图/` | `design/mockups/original/` |
| `效果图_暖红版/` | `design/mockups/warm-red/` |
| `绘制效果图.py` | `design/render_mockups.py` |
| `视觉方向.md` | `design/视觉方向.md` |
| 根目录旧需求、样例与项目说明 | `docs/archive/` |
| `李泽言角色辅助资料.md` | `docs/reference/李泽言角色辅助资料.md` |

`npm run check`、`npm run test:prototype` 及相关文档同步使用新路径。历史原型打包改从根目录运行 `python prototypes/legacy/打包原型.py`；暖红效果图改运行 `python design/render_mockups.py`。原型检查的截图和测试备份统一写入 `.local/screenshots/legacy-prototype/`，避免覆盖版本化的预览素材。

## 后续新增文件

- 产品和技术设计放 `docs/wiki/`，引用 PRD 对应章节与已确认决策；原文基线保持固定。
- V1.0 新原型在 `prototypes/` 使用独立命名目录，避免混入 `legacy/`；现有 React 参考页仍随客户端保留。
- 正式功能按现有应用职责组织，跨端共用定义放 `packages/shared/`；本轮不提前拆分业务模块或改动接口。
- 新检查产物进入 `.local/` 或已有被忽略的测试输出目录；不把真实运行数据变成测试夹具。

本次仅整理文件归属、入口和引用。现用服务、数据库、配对、模型配置及 Android 标识保持现状；后续云端迁移另按 PRD 进行技术设计和实施。

## 验证记录

2026-12-06：`npm run check`、`npm run build` 与 `npm run test:prototype` 通过，后者验证迁移后的历史原型入口、页面交互、导出恢复和 390 像素布局；检查仅使用示例数据。文档相对链接及 Wiki 导出检查通过。迁移的效果图、HTML／CSS／JS 素材与原型打包脚本逐字节核对一致；PRD 原文、已有未提交文档修改及本机环境文件摘要保持一致。本次未改业务逻辑，未运行真库迁移或模型调用。

[开发与交付](Development.md) · [开发路线](Roadmap.md) · [返回首页](Home.md)
