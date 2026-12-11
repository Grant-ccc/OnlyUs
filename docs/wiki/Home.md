# 在你身边 · 项目文档

2026-12-11：[#9 身份与关系隔离实现／验证](Device-Identity-Implementation.md)已进入代码交付阶段，分支实现新版激活入口和独立 API；本地隔离闭环通过，真机仍待验收。下方设计／未开工描述按其原阶段保留。

更新时间：2026-12-06。面向项目所有者与后续开发者。

最新评审入口：[首批技术设计一页评审单](Design-Review-One-Page.md)，汇总建议、理由、仅需所有者答复的四项及分批开发启动条件；尚未授权功能开发。

2026-12-10 最新：#2／#3／#7／#8 软件侧设计已交付待评审：[AI 接口](AI-Interface-Design.md)、[云端认证与恢复](Cloud-Auth-Design.md)、[搜索／导出](Chat-Search-Export-Design.md)、[头像](Avatar-Upload-Design.md)及 [AI 负责人确认清单](AI-Review-Questions.md)。没有开始功能开发，Issues 保持 open，其他任务未启动；下方为此前阶段记录。

2026-12-10 Issues 阶段：[GitHub 总览 #1](https://github.com/Grant-ccc/OnlyUs/issues/1)及[全量任务／验收／优先级／依赖清单](Issue-Plan-V1.md)已创建并回读核对，当前待所有者评审／未开工。下段为此前规范准备阶段记录，不表示仍未拆分。

2026-12-10 软件准备入口：[PRD／UX／代码核对及已确认需求变更](Software-Baseline-Audit.md) · [软件范围与设计](Software-Design.md) · [AI 协作契约草案](Software-AI-Contract.md) · [Issue／PR 规范](Engineering-Workflow.md) · [测试发布规范](Verification-and-Release.md)。本轮只交付核对与规范；下一阶段拆 Issues，拆完停止，不自动开发。头像上传及聊天历史关键词搜索已增量确认纳入首版。下方旧产品描述、运行与实现记录按原日期保留，以当前基线和增量确认为准。

**当前需求基线：[Only Us PRD V1.0](Only_Us_PRD_V1.0.md)**，已由所有者锁定。后续所有原型设计、技术设计以它为基础，同时沿用原对话中更详细的已确认业务规则。适用规则、旧版差异和工作状态见[需求基线说明](Requirements-Baseline.md)。下文保留旧版实现与验证记录，不能替代新基线或作为 V1.0 已完成的依据。

目标是一个角色陪伴安卓应用：文字聊天、角色日常、主动留言、可纠正的记忆、共同约定、出行物品与相册。采用暖酒红配色和可爱的示意美术。

**当前优先级于 2026-11-29 调整为日常陪伴**：以可查看的作息、持续发生的动态、简单回应和物品影响见闻为主线，聊天作为一个入口。当前范围与 C01—C07 见[日常陪伴](Daily-Companion.md)。同一 Wi-Fi、电脑运行后端的条件保留；[v0.1 聊天与 T01—T09](Trial-Scope.md)继续作为回归和待验收记录。

## 从这里开始

**2026-11-30 新版已认可并接入真实存储**：[真实手账与安卓更新](Journal-Release.md)记录正式入口、保存规则和验证。固定签名 APK **1044** 已生成并验证可覆盖旧固定签名版，vivo 安装与互通待确认；原独立预览保留，历史预览状态不再代表正式入口。

**正在校正交互动线**：依据所有者重新提供的录屏，把“此时此刻”的内容与回复、“最新动态”的状态流水及出行准备分开。已新增[独立交互预览与差异清单](Interaction-Flow.md)，待所有者审阅后接回真实数据；既有技术检查不代表动线已被认可。

| 页面 | 内容 |
| --- | --- |
| [Only Us PRD V1.0](Only_Us_PRD_V1.0.md) | 当前需求基线原文 |
| [项目结构](Project-Structure.md) | 目录职责、历史资料归档和脚本入口 |
| [需求基线说明](Requirements-Baseline.md) | 与已确认决策的关系、旧版差异和后续状态 |
| [12 月 4 日手机反馈](Mobile-Feedback-20261204.md) | 表情即时反馈、连续发送、红点隔离与分享去重 |
| [12 月 1 日手机修订](Mobile-Feedback-20261201.md) | 固定头像、统一底栏、冷却与已读、十分钟会话分段及物品待选 |
| [产品与范围](Product.md) | 完整产品目标及与近期小版本的区别 |
| [日常陪伴](Daily-Companion.md) | 当前主线、运行规则、已实现与后续边界、C01—C07 验收 |
| [生活内容初版](Daily-Life-V1.md) | 弹性活动、选择性瞬间分享及购物／阅读后续 |
| [日常交互动线](Interaction-Flow.md) | 参考路径、现有偏差、独立可点击预览与接入顺序 |
| [真实手账与安卓更新](Journal-Release.md) | 新版正式入口、心情／习惯／约定存储、打包与真实能力边界 |
| [v0.1 手机聊天试用版](Trial-Scope.md) | 近期必须做、暂不做、完成条件与待定项 |
| [安卓局域网连接](Android-LAN.md) | HTTPS 配对方案、安装准备和实测边界 |
| [技术架构](Architecture.md) | React、TypeScript、MySQL，以及前后端职责 |
| [开发路线](Roadmap.md) | 当前状态、里程碑、下一步与完成条件 |
| [数据模型](Data-Model.md) | 消息、记忆、日程、任务、预算之间的关系 |
| [接口草案](API-Design.md) | 主要接口、消息处理与同步约定 |
| [开发与交付](Development.md) | 现有项目运行方法、未来目录、检查与文档维护 |
| [DeepSeek 聊天配置](AI-Setup.md) | 本机密钥、文字预算、失败与验证边界 |
| [当前角色提示词](Character-Prompt.md) | 所有者 Word 人设替换、日程事实边界及生效方式 |
| [私人聊天世界书](Chat-Worldbook.md) | 聊天表达、条件触发、去重与私人配置维护 |
| [李泽言人设样本](Character-Samples.md) | 日常对话摘记、官方情境、回看入口 |
| [李泽言大型样本来源](Character-Sources.md) | 大型合集、短信直达分集与可筛选的来源索引 |
| [通知与成本](Notifications-and-Costs.md) | vivo 通知验证、生成费用与预算限制 |
| [决策与待定项](Decisions.md) | 已决定、建议、未验证事项 |

## 当前实现状态

已完成：需求、静态视觉与交互原型；React/TypeScript 正式工程起步、Fastify 后端、共享校验、MySQL 迁移文件与消息接口、依赖锁文件。类型检查、生产构建、六项接口测试和浏览器流程检查通过。

真实数据库验证：GitHub Actions 的临时 MySQL 已通过迁移、重复迁移、并发去重、分页及重连读取检查。[验证记录](https://github.com/Grant-ccc/by-your-side/actions/runs/38720279819)，对应代码提交 `58c4323`。

本机验证：Docker 已恢复，真实 MySQL 的迁移、重复迁移、并发去重与重连读取通过；实际浏览器已验证 React → API → MySQL 保存消息，并在刷新后读取。测试不调用 AI。

DeepSeek文字适配、角色提示词、回复持久化与文字预算已实现；模拟响应、真库事务和浏览器模拟流程已验证，首次真实 DeepSeek 调用、历史读取与重复请求去重也已通过，人物语气仍需多场景校准。日常新增持久计划和到期推进，见[日常陪伴](Daily-Companion.md)。未完成：自动记忆、共同约定执行、忙后批次、安卓真机连通验收、真实通知、图片生成、云端同步与正式身份验证。

旧原型采用 HTML/CSS/JavaScript 和示例数据，仍保留。新工程通过 API 访问 MySQL，数据库故障时不假报成功，不自动使用内存代替。浏览器成功流程测试使用明确的测试数据，不能代替真库验证。

## 本轮技术方向

React、TypeScript、MySQL 已选定；后端采用 Node.js + Fastify，数据访问使用 mysql2 与版本化 SQL。文字模型选用DeepSeek 官方 Flash；Capacitor 8.4.3 工程与 APK 编译已通过，真机连通、托管和推送尚待验证。

日常主线已新增独立的持久化日计划、到期动态、回应和基础物品分支；当前状态和聊天共享已发布事件。事件先使用有限的原创文案，不冒充模型生成。主动通知、共同约定执行、长期记忆和图片仍为后续能力。目标手机连接与体验验收继续单独记录。

## 文档来源与维护

- [项目仓库](https://github.com/Grant-ccc/by-your-side)
- [人物辅助资料](https://github.com/Grant-ccc/by-your-side/blob/main/docs/reference/李泽言角色辅助资料.md)
- [交互原型目录](https://github.com/Grant-ccc/by-your-side/tree/main/prototypes/legacy)
- [暖红效果图](https://github.com/Grant-ccc/by-your-side/tree/main/design/mockups/warm-red)

`docs/wiki/` 是公开技术与产品文档源，GitHub Wiki 是发布副本。只描述应用能力，不收录个人身份、真实日程、私聊、个人外貌或私人关系经历。修改先进入主仓库，再同步 Wiki，避免两份各自演进。已实现内容与后续规划按当前状态分别标明。

- [分批已读与忙闲回复](Read-Reply-Timing.md)

- [最小记忆与日常互动](Minimal-Memory.md)
