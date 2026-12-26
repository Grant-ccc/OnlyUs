# Only Us V1.0 GitHub Issue 拆分清单

更新：2026-12-17（北京时间）。[GitHub 总览](https://github.com/Grant-ccc/OnlyUs/issues/1) 是当前评审入口，[开发路线](Roadmap.md) 记录阶段顺序。本轮仅调整 Issue 和文档。

## 基线与现状

锁定的 [Only Us PRD V1.0](Only_Us_PRD_V1.0.md) 与 [CR-20261210-01](Software-Baseline-Audit.md) 继续适用。头像上传、关键词搜索与按筛选范围导出属首版；Feed、Chat 保持纯文字。AI 决策、记忆策略及内容由 AI 负责人交付，软件负责契约、存储、界面与可靠集成。

当前 49 个开放 Issue，含总览与 48 个任务（P0 11、P1 29、P2 8）。P0 包括当前基础和最终发布准入，按阶段执行；P2 仍属首版。[#13](https://github.com/Grant-ccc/OnlyUs/issues/13)、[#15](https://github.com/Grant-ccc/OnlyUs/issues/15) 的原验收项并入 [#12](https://github.com/Grant-ccc/OnlyUs/issues/12)，关闭原因是重复。[#14](https://github.com/Grant-ccc/OnlyUs/issues/14) 单独验收完成、恢复与心得。

- #9 已完成身份代码和本地隔离验证，交付 [Draft PR #48](https://github.com/Grant-ccc/OnlyUs/pull/48)，待评审与 EasyTier 真机验收；私有头像资源的越权验证归 #40。
- #2、#3、#7、#8 已交付软件侧设计。AI 契约待双方确认；设备激活方向和恢复目标已经确认，云资源与实际恢复验证留到后续阶段。搜索和头像继续按各自待评审项推进。
- 功能以数据、接口和界面的可验收闭环推进；真假 AI、隔离真库和目标真机证据按[验证发布规范](Verification-and-Release.md)分别记录。Issue 正文的阶段解除条件优先于概览中的依赖索引。

## 阶段与范围调整

1. #4 的共同计划数据段先单独评审；#2 并行处理。#10 使用 #9 评审后的身份核心接口，#9 的真机证据进入 #47 的本地联测检查点。
2. #38 跟踪生活状态、事件推进与 Feed；#49 单独跟踪主动私聊。#6 尽早做 vivo 实验，#43 先验收合成的已提交消息，再补验真实回复和主动私聊来源。
3. #51 验证普通记忆自动管理、短中长期分层、重要经历沉淀及删除边界。#52 验证连续事件、用户离线推进、关注事件后续及自然回归。软件与 AI 负责人共同验收。
4. #44 从获评审的旧新映射开始滚动练习迁移及隔离恢复。#46 在获批后验证隔离云运行；#50 在隔离环境演练最终切换、异机恢复和回退。#47 分别登记 EasyTier 联测检查点与 V1.0 完整发布准入。

## 工作站需求覆盖核对

2026-12-21 对照 Only Us 产品工作站的 62 条需求：42 条已确认、10 条待确认、10 条延期、0 条规则冲突。现有 48 个任务继续作为交付／验收单元，需求粒度更细，不另开一套 Issue。新增覆盖如下：

1. 角色对你动态的评论回复属于 #20 的真实回应；其应用内提醒归 #45，实际查看后消除。
2. 工作站里的“回忆补充与版本保留”按记忆更新／冲突处理归 #36，#51 做联合验收。
3. “回忆素材与隐私确认”按记忆内容与隐私归 #35／#40；若后续涉及图片素材，先按 PRD §10 澄清，不把 Feed／Chat 图片自动纳入 V1.0。

## 全量清单

| Issue | 优先级 | 交付结果 | 正式前置及阶段条件 |
| --- | --- | --- | --- |
| [#2](https://github.com/Grant-ccc/OnlyUs/issues/2) | P0 | 联定软件与 AI 的任务、流式、重试和删除契约 | — |
| [#3](https://github.com/Grant-ccc/OnlyUs/issues/3) | P0 | 确定云端认证、运行拓扑与恢复目标 | — |
| [#4](https://github.com/Grant-ccc/OnlyUs/issues/4) | P0 | 评审 V1.0 数据模型、旧新映射与删除事务 | 计划段可先评审；AI 相关数据段看 #2 对应契约 |
| [#5](https://github.com/Grant-ccc/OnlyUs/issues/5) | P0 | 验证 Android 可恢复流式传输并确定协议 | #2、#3 |
| [#6](https://github.com/Grant-ccc/OnlyUs/issues/6) | P0 | 验证目标 vivo 系统通知通道与消息定位 | 目标 vivo／所选通道条件 |
| [#7](https://github.com/Grant-ccc/OnlyUs/issues/7) | P1 | 确定聊天日期、关键词搜索与导出的一致规则 | — |
| [#8](https://github.com/Grant-ccc/OnlyUs/issues/8) | P1 | 确定私有头像上传、安全处理与展示规则 | — |
| [#9](https://github.com/Grant-ccc/OnlyUs/issues/9) | P0 | 建立云端身份与关系隔离的登录闭环 | #3；#3 身份方向已确认；本地闭环已实现 |
| [#10](https://github.com/Grant-ccc/OnlyUs/issues/10) | P1 | 接入正式四 Tab 导航与设置基础入口 | #9；#9 核心接口评审通过即可开始 |
| [#11](https://github.com/Grant-ccc/OnlyUs/issues/11) | P0 | 提供可恢复、幂等的持久任务与事件交付基础 | #2、#4 |
| [#12](https://github.com/Grant-ccc/OnlyUs/issues/12) | P1 | 新增、编辑和删除计划并保持列表一致 | #10、#4；#4 只需计划段；已合并 #13／#15 |
| [#14](https://github.com/Grant-ccc/OnlyUs/issues/14) | P1 | 切换计划完成状态并记录心得 | #12；#12 的记录与详情可用即可开始 |
| [#16](https://github.com/Grant-ccc/OnlyUs/issues/16) | P1 | 发布文字动态并展示共享倒序时间线 | #10、#4、#11 |
| [#17](https://github.com/Grant-ccc/OnlyUs/issues/17) | P1 | 编辑自己的普通动态并保留并发一致性 | #16 |
| [#18](https://github.com/Grant-ccc/OnlyUs/issues/18) | P1 | 对对方动态选择、更换或取消六种表情 | #16、#2 |
| [#19](https://github.com/Grant-ccc/OnlyUs/issues/19) | P1 | 完成行内两轮评论并管理自己的评论 | #16、#2 |
| [#20](https://github.com/Grant-ccc/OnlyUs/issues/20) | P1 | 追踪每条用户动态至真实角色回应 | #16、#18、#19 |
| [#21](https://github.com/Grant-ccc/OnlyUs/issues/21) | P1 | 查看、纠正和删除重要记忆 | #10、#4、#2 |
| [#22](https://github.com/Grant-ccc/OnlyUs/issues/22) | P1 | 删除动态并清除关联长期记忆 | #16、#21、#11 |
| [#23](https://github.com/Grant-ccc/OnlyUs/issues/23) | P2 | 确认精选推荐并按日期浏览已确认内容 | #16、#2 |
| [#24](https://github.com/Grant-ccc/OnlyUs/issues/24) | P1 | 发送文字消息并有序同步历史 | #10、#4、#11 |
| [#25](https://github.com/Grant-ccc/OnlyUs/issues/25) | P1 | 长按复制、引用并发送独立引用消息 | #24 |
| [#26](https://github.com/Grant-ccc/OnlyUs/issues/26) | P1 | 将动态上下文分享至 Chat 继续聊 | #16、#19、#25 |
| [#27](https://github.com/Grant-ccc/OnlyUs/issues/27) | P1 | 将双方进入 Chat 与回复分开处理批量已读 | #24、#2 |
| [#28](https://github.com/Grant-ccc/OnlyUs/issues/28) | P1 | 呈现可恢复流式回复并最终提交一次 | #24、#5 |
| [#29](https://github.com/Grant-ccc/OnlyUs/issues/29) | P1 | 生成中新消息排到下一组且不截断当前回复 | #28、#2 |
| [#30](https://github.com/Grant-ccc/OnlyUs/issues/30) | P1 | 回复失败自动重试一次并支持幂等手动重试 | #28、#11 |
| [#31](https://github.com/Grant-ccc/OnlyUs/issues/31) | P1 | 离线保留草稿和有序待发消息并恢复同步 | #24 |
| [#32](https://github.com/Grant-ccc/OnlyUs/issues/32) | P2 | 按日期与关键词搜索历史并定位目标消息 | #24、#7 |
| [#33](https://github.com/Grant-ccc/OnlyUs/issues/33) | P2 | 将当前筛选范围聊天导出 TXT | #32 |
| [#34](https://github.com/Grant-ccc/OnlyUs/issues/34) | P1 | 二次确认清空 Chat 并阻止旧结果回流 | #24、#28、#21 |
| [#35](https://github.com/Grant-ccc/OnlyUs/issues/35) | P1 | 从聊天或手填指定重要记忆并确认保存 | #21、#24 |
| [#36](https://github.com/Grant-ccc/OnlyUs/issues/36) | P1 | 确认偏好冲突并保存永久或暂时适用范围 | #21 |
| [#37](https://github.com/Grant-ccc/OnlyUs/issues/37) | P2 | 查看已形成的成长记录与重要经历 | #21 |
| [#38](https://github.com/Grant-ccc/OnlyUs/issues/38) | P1 | 接入生活状态、事件推进与 Feed 分享 | #2、#11、#16、#10；真实推进／分享依赖 AI |
| [#39](https://github.com/Grant-ccc/OnlyUs/issues/39) | P2 | 保存昵称、称呼、生日与纪念日资料 | #10、#4 |
| [#40](https://github.com/Grant-ccc/OnlyUs/issues/40) | P2 | 上传双方私有头像并在各页面一致显示 | #39、#8 |
| [#41](https://github.com/Grant-ccc/OnlyUs/issues/41) | P2 | 查看并切换服务端开放的文字模型 | #10、#2、#9 |
| [#42](https://github.com/Grant-ccc/OnlyUs/issues/42) | P2 | 展示关于应用与正确版本信息 | #10 |
| [#43](https://github.com/Grant-ccc/OnlyUs/issues/43) | P1 | 收到私聊系统通知并定位对应消息 | #6、#24、#27；#28／#49 仅挡真实来源验收 |
| [#44](https://github.com/Grant-ccc/OnlyUs/issues/44) | P0 | 滚动演练旧数据映射、迁移和隔离恢复 | #4；#4 按数据段滚动开始 |
| [#45](https://github.com/Grant-ccc/OnlyUs/issues/45) | P1 | 按真实阅读状态显示并清除 Feed 新动态红点 | #16 |
| [#46](https://github.com/Grant-ccc/OnlyUs/issues/46) | P0 | 在获批隔离环境验证云端部署与运行恢复 | #3、#9、#11、#44；#6 仅挡云端通知验证，隔离云须获批 |
| [#47](https://github.com/Grant-ccc/OnlyUs/issues/47) | P0 | 完成 V1.0 软件联合验收与发布评审材料 | #17、#20、#22、#23、#26、#12、#14、#29、#30、#31、#33、#34、#35、#36、#37、#40、#41、#42、#43、#44、#45、#46、#50、#51、#52；完整发布前置；本地检查点见阶段说明 |
| [#49](https://github.com/Grant-ccc/OnlyUs/issues/49) | P1 | 可靠交付角色主动私聊 | #2、#11、#24；真实主动私聊依赖 AI |
| [#50](https://github.com/Grant-ccc/OnlyUs/issues/50) | P0 | 演练最终迁移切换、异机恢复与回退 | #44、#12、#14、#22、#34、#40；隔离最终切换与实际恢复指标 |
| [#51](https://github.com/Grant-ccc/OnlyUs/issues/51) | P1 | 联合验收三层记忆与重要经历沉淀 | #2、#22、#34、#35、#36、#37；真实 AI 记忆联调 |
| [#52](https://github.com/Grant-ccc/OnlyUs/issues/52) | P1 | 联合验收自主生活的连续性与离线回归 | #38、#49；真实 AI 生活联调 |

## 核对记录

2026-12-17 从 GitHub 回读 49 个开放 Issue 和 2 个归并关闭项。48 个开放任务的正式内部依赖均存在、无循环，并全部纳入 #47 的最终验收依赖闭包。未进行应用构建、真实 AI 验收、现用数据迁移或功能开发。

[需求基线](Requirements-Baseline.md) · [开发路线](Roadmap.md) · [返回首页](Home.md)
