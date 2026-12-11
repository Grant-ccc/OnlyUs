# Only Us V1.0 GitHub Issue 拆分清单

2026-12-11 更新：#9 已获授权并完成开工核对，身份闭环代码及本地隔离验证见[实现记录](Device-Identity-Implementation.md)，交付 Draft PR／待真机验收。不是所有任务仍处未开工；其余模块按依赖推进，AI 由另一负责人开发。

日期：2026-12-10（北京时间）。清单已创建并回读核对，最新设计进度见下段；没有开发功能、修改数据库、部署或调用模型。

后续状态：所有者已授权 **#2、#3、#7、#8 设计工作**，四项软件方案已交付待评审，Issues 均保持 open；其他实现／验证任务未启动。下文“全部未开工”是创建阶段的历史记录。设计入口分别为 [AI 接口](AI-Interface-Design.md)、[云端认证](Cloud-Auth-Design.md)、[搜索导出](Chat-Search-Export-Design.md)、[头像上传](Avatar-Upload-Design.md)，跨方答复见 [AI 确认清单](AI-Review-Questions.md)。

## 评审入口与拆分依据

[总览 Issue #1](https://github.com/Grant-ccc/OnlyUs/issues/1)是主评审入口，下表提供同一清单的文档副本。已创建 46 个任务加 1 个总览，共 47 个 open Issues。依赖以正文中的实际编号链接记录；没有配置 GitHub 原生 blocking／sub-issue 关系、Projects、里程碑或分支保护，也没有替外部负责人分配 GitHub 账号。

依据为 [PRD](Only_Us_PRD_V1.0.md)、[需求基线及增量](Requirements-Baseline.md)、[核对差异与 CR-20261210-01](Software-Baseline-Audit.md)、[确认 UX/UI](Local-UI-Prototype.md)、[软件设计](Software-Design.md)、[协作流程](Engineering-Workflow.md)和[测试发布规范](Verification-and-Release.md)。Issues 引用准备阶段提交 `6b0a8ae` 固定快照，后续需求变化另记确认依据。

按所有者图片标准，功能任务以数据→接口→界面／原生能力的可验收闭环拆分。公共设计、验证、任务基础、迁移及发布验收作为明确产物的技术任务；各功能仍包含自己的迁移与校验，不把所有前端／后端／数据库各拆成一个大任务。

每项已有目标行为、验收复选项、范围及不包含项、PRD／UX 依据、优先级、前置编号及解除条件、验证证据要求；有 AI／真机／云资源依赖的任务另写外部条件。AI 系统算法仍由另一负责人开发，软件任务仅负责契约、存储、展示和工程集成。

## 优先级

| 优先级 | 数量 | 含义 |
| --- | --- | --- |
| P0 | 10 | 阻塞性基础／设计，或数据安全与交付门槛；仍按依赖顺序执行，不等于全部立即先做 |
| P1 | 28 | 首版核心用户闭环 |
| P2 | 8 | 首版顺序靠后的完整能力；仍属 V1.0，不表示延期 |

优先级写入标题与正文，类型复用仓库已有 documentation／enhancement 标签。本轮未另建标签分类。

## 全量清单

| Issue | 优先级 | 模块／类型 | 可验收结果 | 内部前置 |
| --- | --- | --- | --- | --- |
| [#2](https://github.com/Grant-ccc/OnlyUs/issues/2) | P0 | 跨系统／设计 | 联定软件与 AI 的任务、流式、重试和删除契约 | 无内部前置；外部条件见正文 |
| [#3](https://github.com/Grant-ccc/OnlyUs/issues/3) | P0 | 平台／设计 | 确定云端认证、运行拓扑与恢复目标 | 无内部前置 |
| [#4](https://github.com/Grant-ccc/OnlyUs/issues/4) | P0 | 平台／设计 | 评审 V1.0 数据模型、旧新映射与删除事务 | [#2](https://github.com/Grant-ccc/OnlyUs/issues/2) |
| [#5](https://github.com/Grant-ccc/OnlyUs/issues/5) | P0 | Chat／验证 | 验证 Android 可恢复流式传输并确定协议 | [#2](https://github.com/Grant-ccc/OnlyUs/issues/2)、[#3](https://github.com/Grant-ccc/OnlyUs/issues/3) |
| [#6](https://github.com/Grant-ccc/OnlyUs/issues/6) | P0 | 通知／验证 | 验证目标 vivo 系统通知通道与消息定位 | [#3](https://github.com/Grant-ccc/OnlyUs/issues/3)；外部条件见正文 |
| [#7](https://github.com/Grant-ccc/OnlyUs/issues/7) | P1 | Chat／设计 | 确定聊天日期、关键词搜索与导出的一致规则 | 无内部前置 |
| [#8](https://github.com/Grant-ccc/OnlyUs/issues/8) | P1 | Settings／设计 | 确定私有头像上传、安全处理与展示规则 | 无内部前置 |
| [#9](https://github.com/Grant-ccc/OnlyUs/issues/9) | P0 | 平台／功能 | 建立云端身份与关系隔离的登录闭环 | [#3](https://github.com/Grant-ccc/OnlyUs/issues/3) |
| [#10](https://github.com/Grant-ccc/OnlyUs/issues/10) | P1 | 平台／功能 | 接入正式四 Tab 导航与设置基础入口 | [#9](https://github.com/Grant-ccc/OnlyUs/issues/9) |
| [#11](https://github.com/Grant-ccc/OnlyUs/issues/11) | P0 | 平台／技术 | 提供可恢复、幂等的持久任务与事件交付基础 | [#2](https://github.com/Grant-ccc/OnlyUs/issues/2)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4) |
| [#12](https://github.com/Grant-ccc/OnlyUs/issues/12) | P1 | Plan／功能 | 添加计划并在列表和重开后保留 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4) |
| [#13](https://github.com/Grant-ccc/OnlyUs/issues/13) | P1 | Plan／功能 | 编辑计划资料并保留完成状态与心得 | [#12](https://github.com/Grant-ccc/OnlyUs/issues/12) |
| [#14](https://github.com/Grant-ccc/OnlyUs/issues/14) | P1 | Plan／功能 | 切换计划完成状态并记录心得 | [#12](https://github.com/Grant-ccc/OnlyUs/issues/12) |
| [#15](https://github.com/Grant-ccc/OnlyUs/issues/15) | P1 | Plan／功能 | 二次确认删除计划并更新列表 | [#12](https://github.com/Grant-ccc/OnlyUs/issues/12) |
| [#16](https://github.com/Grant-ccc/OnlyUs/issues/16) | P1 | Feed／功能 | 发布文字动态并展示共享倒序时间线 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11) |
| [#17](https://github.com/Grant-ccc/OnlyUs/issues/17) | P1 | Feed／功能 | 编辑自己的普通动态并保留并发一致性 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16) |
| [#18](https://github.com/Grant-ccc/OnlyUs/issues/18) | P1 | Feed／功能 | 对对方动态选择、更换或取消六种表情 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2) |
| [#19](https://github.com/Grant-ccc/OnlyUs/issues/19) | P1 | Feed／功能 | 完成行内两轮评论并管理自己的评论 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2) |
| [#20](https://github.com/Grant-ccc/OnlyUs/issues/20) | P1 | Feed／功能 | 追踪每条用户动态至真实角色回应 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#18](https://github.com/Grant-ccc/OnlyUs/issues/18)、[#19](https://github.com/Grant-ccc/OnlyUs/issues/19)；外部条件见正文 |
| [#21](https://github.com/Grant-ccc/OnlyUs/issues/21) | P1 | 记忆／功能 | 查看、纠正和删除重要记忆 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2)；外部条件见正文 |
| [#22](https://github.com/Grant-ccc/OnlyUs/issues/22) | P1 | Feed／功能 | 删除动态并清除关联长期记忆 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#21](https://github.com/Grant-ccc/OnlyUs/issues/21)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11) |
| [#23](https://github.com/Grant-ccc/OnlyUs/issues/23) | P2 | Feed／功能 | 确认精选推荐并按日期浏览已确认内容 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2)；外部条件见正文 |
| [#24](https://github.com/Grant-ccc/OnlyUs/issues/24) | P1 | Chat／功能 | 发送文字消息并有序同步历史 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11) |
| [#25](https://github.com/Grant-ccc/OnlyUs/issues/25) | P1 | Chat／功能 | 长按复制、引用并发送独立引用消息 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24) |
| [#26](https://github.com/Grant-ccc/OnlyUs/issues/26) | P1 | Feed／功能 | 将动态上下文分享至 Chat 继续聊 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#19](https://github.com/Grant-ccc/OnlyUs/issues/19)、[#25](https://github.com/Grant-ccc/OnlyUs/issues/25) |
| [#27](https://github.com/Grant-ccc/OnlyUs/issues/27) | P1 | Chat／功能 | 将双方进入 Chat 与回复分开处理批量已读 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2)；外部条件见正文 |
| [#28](https://github.com/Grant-ccc/OnlyUs/issues/28) | P1 | Chat／功能 | 呈现可恢复流式回复并最终提交一次 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24)、[#5](https://github.com/Grant-ccc/OnlyUs/issues/5)；外部条件见正文 |
| [#29](https://github.com/Grant-ccc/OnlyUs/issues/29) | P1 | Chat／功能 | 生成中新消息排到下一组且不截断当前回复 | [#28](https://github.com/Grant-ccc/OnlyUs/issues/28)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2)；外部条件见正文 |
| [#30](https://github.com/Grant-ccc/OnlyUs/issues/30) | P1 | Chat／功能 | 回复失败自动重试一次并支持幂等手动重试 | [#28](https://github.com/Grant-ccc/OnlyUs/issues/28)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11) |
| [#31](https://github.com/Grant-ccc/OnlyUs/issues/31) | P1 | Chat／功能 | 离线保留草稿和有序待发消息并恢复同步 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24) |
| [#32](https://github.com/Grant-ccc/OnlyUs/issues/32) | P2 | Chat／功能 | 按日期与关键词搜索历史并定位目标消息 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24)、[#7](https://github.com/Grant-ccc/OnlyUs/issues/7) |
| [#33](https://github.com/Grant-ccc/OnlyUs/issues/33) | P2 | Chat／功能 | 将当前筛选范围聊天导出 TXT | [#32](https://github.com/Grant-ccc/OnlyUs/issues/32) |
| [#34](https://github.com/Grant-ccc/OnlyUs/issues/34) | P1 | Chat／功能 | 二次确认清空 Chat 并阻止旧结果回流 | [#24](https://github.com/Grant-ccc/OnlyUs/issues/24)、[#28](https://github.com/Grant-ccc/OnlyUs/issues/28)、[#21](https://github.com/Grant-ccc/OnlyUs/issues/21) |
| [#35](https://github.com/Grant-ccc/OnlyUs/issues/35) | P1 | 记忆／功能 | 从聊天或手填指定重要记忆并确认保存 | [#21](https://github.com/Grant-ccc/OnlyUs/issues/21)、[#24](https://github.com/Grant-ccc/OnlyUs/issues/24) |
| [#36](https://github.com/Grant-ccc/OnlyUs/issues/36) | P1 | 记忆／功能 | 确认偏好冲突并保存永久或暂时适用范围 | [#21](https://github.com/Grant-ccc/OnlyUs/issues/21)；外部条件见正文 |
| [#37](https://github.com/Grant-ccc/OnlyUs/issues/37) | P2 | 记忆／功能 | 查看已形成的成长记录与重要经历 | [#21](https://github.com/Grant-ccc/OnlyUs/issues/21)；外部条件见正文 |
| [#38](https://github.com/Grant-ccc/OnlyUs/issues/38) | P1 | 跨系统／功能 | 接收生活状态、事件和主动私聊并可靠发布 | [#2](https://github.com/Grant-ccc/OnlyUs/issues/2)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11)、[#16](https://github.com/Grant-ccc/OnlyUs/issues/16)、[#24](https://github.com/Grant-ccc/OnlyUs/issues/24)；外部条件见正文 |
| [#39](https://github.com/Grant-ccc/OnlyUs/issues/39) | P2 | Settings／功能 | 保存昵称、称呼、生日与纪念日资料 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#4](https://github.com/Grant-ccc/OnlyUs/issues/4) |
| [#40](https://github.com/Grant-ccc/OnlyUs/issues/40) | P2 | Settings／功能 | 上传双方私有头像并在各页面一致显示 | [#39](https://github.com/Grant-ccc/OnlyUs/issues/39)、[#8](https://github.com/Grant-ccc/OnlyUs/issues/8) |
| [#41](https://github.com/Grant-ccc/OnlyUs/issues/41) | P2 | Settings／功能 | 查看并切换服务端开放的文字模型 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10)、[#2](https://github.com/Grant-ccc/OnlyUs/issues/2)、[#9](https://github.com/Grant-ccc/OnlyUs/issues/9)；外部条件见正文 |
| [#42](https://github.com/Grant-ccc/OnlyUs/issues/42) | P2 | Settings／功能 | 展示关于应用与正确版本信息 | [#10](https://github.com/Grant-ccc/OnlyUs/issues/10) |
| [#43](https://github.com/Grant-ccc/OnlyUs/issues/43) | P1 | 通知／功能 | 收到私聊系统通知并定位对应消息 | [#6](https://github.com/Grant-ccc/OnlyUs/issues/6)、[#27](https://github.com/Grant-ccc/OnlyUs/issues/27)、[#38](https://github.com/Grant-ccc/OnlyUs/issues/38)、[#28](https://github.com/Grant-ccc/OnlyUs/issues/28) |
| [#44](https://github.com/Grant-ccc/OnlyUs/issues/44) | P0 | 平台／技术 | 演练旧数据迁移、版本兼容与备份恢复 | [#4](https://github.com/Grant-ccc/OnlyUs/issues/4)、[#22](https://github.com/Grant-ccc/OnlyUs/issues/22)、[#34](https://github.com/Grant-ccc/OnlyUs/issues/34)、[#14](https://github.com/Grant-ccc/OnlyUs/issues/14)、[#40](https://github.com/Grant-ccc/OnlyUs/issues/40) |
| [#45](https://github.com/Grant-ccc/OnlyUs/issues/45) | P1 | Feed／功能 | 按真实阅读状态显示并清除 Feed 新动态红点 | [#16](https://github.com/Grant-ccc/OnlyUs/issues/16) |
| [#46](https://github.com/Grant-ccc/OnlyUs/issues/46) | P0 | 平台／技术 | 在获批隔离环境验证云端部署与运行恢复 | [#3](https://github.com/Grant-ccc/OnlyUs/issues/3)、[#9](https://github.com/Grant-ccc/OnlyUs/issues/9)、[#11](https://github.com/Grant-ccc/OnlyUs/issues/11)、[#44](https://github.com/Grant-ccc/OnlyUs/issues/44)、[#6](https://github.com/Grant-ccc/OnlyUs/issues/6)；外部条件见正文 |
| [#47](https://github.com/Grant-ccc/OnlyUs/issues/47) | P0 | 交付／验收 | 完成 V1.0 软件联合验收与发布评审材料 | [#17](https://github.com/Grant-ccc/OnlyUs/issues/17)、[#20](https://github.com/Grant-ccc/OnlyUs/issues/20)、[#22](https://github.com/Grant-ccc/OnlyUs/issues/22)、[#23](https://github.com/Grant-ccc/OnlyUs/issues/23)、[#26](https://github.com/Grant-ccc/OnlyUs/issues/26)、[#13](https://github.com/Grant-ccc/OnlyUs/issues/13)、[#14](https://github.com/Grant-ccc/OnlyUs/issues/14)、[#15](https://github.com/Grant-ccc/OnlyUs/issues/15)、[#29](https://github.com/Grant-ccc/OnlyUs/issues/29)、[#30](https://github.com/Grant-ccc/OnlyUs/issues/30)、[#31](https://github.com/Grant-ccc/OnlyUs/issues/31)、[#33](https://github.com/Grant-ccc/OnlyUs/issues/33)、[#34](https://github.com/Grant-ccc/OnlyUs/issues/34)、[#35](https://github.com/Grant-ccc/OnlyUs/issues/35)、[#36](https://github.com/Grant-ccc/OnlyUs/issues/36)、[#37](https://github.com/Grant-ccc/OnlyUs/issues/37)、[#40](https://github.com/Grant-ccc/OnlyUs/issues/40)、[#41](https://github.com/Grant-ccc/OnlyUs/issues/41)、[#42](https://github.com/Grant-ccc/OnlyUs/issues/42)、[#43](https://github.com/Grant-ccc/OnlyUs/issues/43)、[#44](https://github.com/Grant-ccc/OnlyUs/issues/44)、[#45](https://github.com/Grant-ccc/OnlyUs/issues/45)、[#46](https://github.com/Grant-ccc/OnlyUs/issues/46)；外部条件见正文 |

## 需求覆盖与外部边界

| 范围 | 主要 Issues | 边界 |
| --- | --- | --- |
| 信息架构与正式入口 §2 | #9、#10、#42 | 移除旧导航不删除旧数据 |
| Feed §3／4 | #16—#20、#22、#23、#26、#45 | 自有管理、两轮互动、最终回应、精选、转 Chat 与红点分别验收 |
| Chat §5 | #24、#25、#27—#34 | 已读与回复独立，流式恢复、排队、重试、离线、搜索／导出及清空边界 |
| Plan §6 | #12—#15 | 添加、编辑、完成／未完成与心得、删除，不接自动履约 |
| 自主生活 §7／主动私聊 | #2、#11、#38 | 软件接收并保存决策、可靠交付；生活推进与表达策略归 AI |
| 记忆与成长 §8／9 | #21、#22、#35—#37 | 软件管理及来源一致性；自动记忆三层、召回、冲突识别与成长算法归 AI |
| 图片范围 §10＋增量 | #8、#39、#40 | 仅个性化资料头像上传，Feed／Chat 图片、相册、生图仍排除 |
| 通知 §11 | #6、#27、#43、#45 | 系统通知须真机验证；Feed 仅 App 内提醒 |
| 模型设置 §12 | #2、#41 | 软件选择／保存和能力展示；模型适配由 AI 开发 |
| 非功能／技术设计 §13／16 | #2—#11、#44、#46 | 认证、数据、安全、消息可靠性、隔离迁移、云运行；未定项先评审 |
| 首版验收 §14 | #47 | 所有 46 个任务均位于最终验收依赖闭包；真实 AI 与真机证据不可用合成替代 |
| 后续版本 §15 | 各项范围约束 | 除已确认头像与关键词搜索外，其他延期项不自动纳入 |

## 创建阶段的建议推进顺序与停点（历史记录）

1. 所有者评审总览和各项验收／依赖。**本轮停在这里，不启动设计任务的实施、验证实验或代码开发。**
2. 明确启动后，可先推进无内部前置的 #2（AI 契约）、#3（云方案）、#7（搜索规则）、#8（头像规则）。这些任务完成相关评审后，再按图谱解锁后续项。
3. AI 负责人未确认的协议、目标真机条件和云资源审批按外部阻塞记录；可以分别记录软件合成验证，但不得关闭真实联调验收。
4. 迁移只在隔离库演练；云运行验证须事先取得具体测试环境授权。上线／现用数据切换不因 Issue 创建而获得授权。

## Issue 创建阶段核对结果（历史记录）

- 从 GitHub 分页回读全部 47 项，核对 46 个任务的标题、正文和 open 状态与发布清单一致，没有重复创建。
- 校验所有内部依赖均存在且无循环；46 个任务全部可从最终验收 #47 的依赖闭包追踪。
- 功能验收复选框全部未勾选，未把创建任务当作功能完成；总览仅登记创建与依赖核对完成，所有者评审仍待完成。
- 现有 `AI-Setup.md` 未提交草稿不属于本轮内容；文档同步从本次提交快照发布，避免混入草稿。
- 本轮仅检查任务与文档，没有运行应用构建、业务测试、数据库迁移或真机实验。

[总览 Issue](https://github.com/Grant-ccc/OnlyUs/issues/1) · [开发路线](Roadmap.md) · [返回首页](Home.md)
