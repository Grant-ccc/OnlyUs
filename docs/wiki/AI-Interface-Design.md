# #2 软件与 AI 接口设计 v0.1

日期：2026-12-10。状态：**软件侧方案已交付，待双方评审；未实现／未联调**。关联 [Issue #2](https://github.com/Grant-ccc/OnlyUs/issues/2)、[原契约边界](Software-AI-Contract.md)。本页是供应商无关的内部协议设计，不规定模型 SDK，不开发 AI 算法。

## 责任与选定的软件侧提案

软件 API 是用户操作及正式 Feed／Chat／重要记忆投影的唯一写入口。软件持久化任务、执行租约、重试预算、用量台账与事件发件箱；AI 单次执行适配器负责模型调用和算法，并维护可查询的执行结果。**建议由软件任务执行器唯一决定是否开始下一次 attempt，AI 不额外自动重试。** 对方如已有完整执行器，可替换归属，但只能保留一套计数，必须在评审中明确。

业务逻辑模块与执行器可分进程部署，首版不要求独立 AI 公网服务。HTTP 路径仅为候选：`POST /internal/ai/tasks`、`GET /internal/ai/tasks/{taskId}`、`GET /internal/ai/tasks/{taskId}/events?after=...`，软件接收命令入口 `POST /internal/software/commands`。也可用等价进程内接口；语义不随传输改变。#5 才验证终端流式传输；本页未指定已可用的 SSE／WebSocket。

内部凭据与用户凭据隔离、能力白名单及关系范围由服务端绑定；AI 不可任意选择 userId、写数据库或访问其他关系。请求体、提示词和流增量不进入普通日志。

## 信封及类型约束

协议版本 `only-us.ai/0.1`；下列为设计 schema，字段名和容量是软件建议，待共同冻结。时间为 UTC ISO 8601，日程另带 `timezone=Asia/Shanghai`；数据库 BIGINT 序号以十进制字符串传递，避免 JavaScript 精度丢失。

| 对象 | 必填字段与类型 | 校验／归属 |
| --- | --- | --- |
| TaskRequest | contractVersion:string；taskId:UUID；operationId:UUID；attemptId:UUID；kind:枚举；scope:{relationshipId:UUID, conversationId?:UUID}；snapshot:对象；input:对象 | `(scope,taskId,attemptId)` 唯一；相同 ID 不同 payload 摘要为 409 |
| snapshot | source:{type,id,version}；conversationEpoch:非负整数（聊天任务必填）；inputThroughSequence:十进制字符串（聊天必填）；memoryRevision:非负整数；deletionRevision:非负整数；capturedAt:时间 | 软件生成；AI 返回时原样关联，不能扩大来源范围 |
| input | messageIds:UUID[]／eventIds:UUID[]；contextRef:不透明标识；modelSelectionVersion:整数；timezone:string | 正文通过受权的上下文快照提供；能力专属字段按下表定义，不能用任意指令替代类型 |
| TaskReceipt | taskId；attemptId；state:accepted/running/waiting/succeeded/failed/unknown/invalidated；lastEventSequence:string | 202 表示已持久接受，不等于成功；waiting 带 reason 与可空 nextEligibleAt，不计失败 |
| StreamEvent | taskId；attemptId；eventId:UUID；eventSequence:string；type:started/delta/completed/failed；payload:类型对应对象 | 每 attempt 内严格递增；delta 含 outputPartId、offset、text；相同序号不同内容是协议错误 |
| FinalResult | resultId:UUID；taskId；attemptId；snapshot；outputs:类型化数组；usage:对象；completedAt | delta 不是正式结果；completed 关联此 resultId；最终正文是权威，不能靠客户端拼接决定持久事实 |
| Failure | code:string；category:retryable/not_retryable/outcome_unknown；providerRequestId?:string；usage:对象 | 错误分类与实际请求事实由 AI 提供，软件决定重试；错误消息不返回私密上下文 |
| Usage | status:known/unknown/not_started；inputTokens?:整数；outputTokens?:整数；amount?:十进制字符串；currency?:string；providerRequestId?:string | 未知金额不可记为零；软件台账按 attemptId 幂等结算，预算策略不在本轮改动 |

所有网络对象还包含 contractVersion，包括 receipt、event 和 final。未知主版本拒绝；兼容新增字段需声明能力并保持旧语义；不兼容改动升级版本。建议单请求正文上限 256 KiB、每任务输入最多 100 条来源，超限返回结构化错误并由任务分批策略处理，不截断而不告知。具体上下文容量和批次上限必须由 AI 确认，不能借此覆盖旧 20 条／12000 字节等运行限制。

另附可机器检查的 [Chat 协议 JSON Schema（设计工件）](https://github.com/Grant-ccc/OnlyUs/blob/main/docs/reference/contracts/chat-contract-v0.1.schema.json)，覆盖 chat.respond 请求、查询回执、事件和最终结果；其他能力的专属结构本轮先以字段表交付，待 A07—A11 答复后细化。Schema 不是运行代码，不包含排序、权限、幂等及跨服务删除的动态验证。0.1 严格拒绝未知字段；未来 extensions 必须先定义并升兼容版本，当前文件未开放任意扩展。候选每次最终回复最多 20 个分条输出须与 AI 一并确认，不新增用户侧强制条数。

delta 的 offset 定义为该 part 已接受文本的 UTF-8 字节数，text 必须是完整 Unicode 文本；适配器先缓冲不完整字节再发事件。AI 事件序号仅在 attempt 内排序，软件对客户端暴露的同步游标由软件持久事件层分配，两者不可混用。默认只接受已声明字段和能力，不能任意扩大副作用。

## 能力专属输入／输出 schema

| kind | 专属输入 | 允许输出／副作用边界 |
| --- | --- | --- |
| chat.respond | 已提交 messageIds、序号边界、引用快照、角色状态版本 | `chat.message`：partId、text、inReplyToMessageIds；本组语义分组计划须覆盖明确输入集，新消息不加入当前快照 |
| feed.respond | postId、postVersion、已用轮次、允许的回应形式 | `feed.reaction`：固定六表情之一；或 `feed.comment`：text、threadVersion、turnToken；软件校验额度后写入 |
| feed.recommend | sourceId、sourceVersion | 推荐候选与原因，不直接生成正式精选 |
| life.advance | timeWindow、已提交事件游标、角色状态版本、上线／离线事实 | 生活状态投影、稳定 eventId、发生时间、可选 publishIntent（Feed／Chat／不公开）；软件校验并持久化 |
| memory.project | 已批准事件、用户修订事件与删除水位 | 普通记忆由 AI 管理，输出可管理重要记忆投影、冲突候选和来源 ID／版本；不得覆盖更新的用户修订 |
| growth.project | 授权经历／修订边界 | 只读成长记录 ID、正文、时间、来源；无亲密度数值 |
| models.list | 当前主体允许的能力范围 | modelId、displayName、available、selectionVersion；不返回厂商密钥 |

`turnToken` 由软件为允许的评论步骤签发或以等价版本锁校验，AI 不能自己增加两轮额度。A–F 内容维度需 AI 负责人提供已确认来源，不新造标签给用户选择。

## 任务、已读和恢复顺序

1. 用户消息／动态与待处理任务在软件数据库事务内提交；outbox 投递可重复，AI 接收按任务键去重。
2. AI 若决定进入 Chat，发送 `chat.enter.request`（commandId、conversationId、epoch）。**软件接受命令时**事务读取当前最高已提交用户序号并推进角色读取水位，返回 readThroughSequence；重复 commandId 返回原边界。晚到命令不按客户端时间倒算已读。AI 决策时点与接受时点区别需共同确认。
3. AI 输入分组计划明确本轮来源 messageIds。软件校验归属、未消费状态和输入上界，锁定后执行；新消息进入下一组，不能取消当前正常生成。
4. AI 接受 attempt 后保存查询凭据；增量带稳定 eventSequence。断连查询同一 attempt，不新建付费调用。恢复游标失效时返回 `RESYNC_REQUIRED` 和当前状态／最终结果，不无条件补造中间文字。
5. final 返回时软件重新检查来源版本、epoch、memoryRevision 与 deletionRevision。按 `(scope,resultId,partId)` 唯一约束保存正式结果和用量、投递事件；应答丢失再次提交只返回原结果。
6. 来源失效时不提交旧正文，但记录实际用量。清空只改变可见／生成边界，不因旧任务迟到而复活消息；AI 是否能安全取消已失效任务须确认，不能擅自重复生成。

状态转换：queued → claimed → accepted／waiting → running → succeeded／failed／unknown／invalidated。租约过期先 query attempt，`not_found` 仅在对方确认“请求未被接受且没有外部调用”时才可重新投递；查询暂不可达不等于 not_found。暂定租约 60 秒、心跳 15 秒，等待／长生成可续约；这不是付费调用超时，实际执行期限按能力协商。

## 重试和费用账本

自动重试计数绑定 taskId：第一次明确失败可创建第二个 attempt，第二次失败展示可手动重试。AI 适配器／HTTP SDK 自带重试若无法关闭，必须把实际调用次数暴露并纳入同一预算，不能再叠加一层重试。

| 故障 | 软件动作 | 是否新模型调用 |
| --- | --- | --- |
| 未开始且可恢复失败 | 原 attempt 标记失败，唯一执行方创建下一 attempt | 首次自动重试最多一次 |
| 已成功但回执丢失 | 查询 resultId 并重复提交同结果 | 否 |
| 流断开，执行仍在继续 | 查询状态／恢复事件；最终结果校验提交 | 否 |
| 提供方结果或计费未知 | unknown，冻结重复生成，查询／对账；可核对后恢复 | 不盲重试；必须联定产品如何满足 §5.6 |
| 用户手动重试 | operationId 去重、先查已有结果；明确失败才新 attempt | 不绕过 unknown／预算边界 |

`unknown` 不是成功，也不是已满足 PRD 自动重试的结论。若 AI 无查询能力，必须提供其他可验证解决方案并经所有者确认，#2 不关闭。软件记录 usage 状态及预留／实际差额，但本轮不选择模型或改变预算。

## 记忆存储与删除屏障

建议正式来源与用户重要记忆投影由软件保存；AI 内部摘要／检索索引另有存储时，必须同步 `source.invalidated`／`memory.corrected`／`chat.cleared`，每条含 operationId、scope、sourceId、revision。软件在本地删除事务内写出事件；AI 回传已应用 deletionRevision。

删除 Feed 后，软件立即阻止该来源用于新上下文；AI 生成／检索需证明使用不低于请求的删除水位，并过滤已删除来源，不能仅在最终文字生成后尝试删除引用。AI 水位落后或无法证实时暂停依赖该记忆的任务，不允许偷偷继续召回。用户修订同理，旧候选不能覆盖新值。清空 Chat 不发送“删除全部长期记忆”。

跨服务物理清理用确认＋重放／核对，不声称单机事务可跨库原子提交。删除屏障必须随备份恢复重放；业务去重墓碑和费用审计只保留必要标识，不保留已删除正文。

## 合成协议样例（设计夹具，不是运行测试）

```json
{
  "contractVersion": "only-us.ai/0.1",
  "taskId": "10000000-0000-4000-8000-000000000001",
  "operationId": "10000000-0000-4000-8000-000000000002",
  "attemptId": "10000000-0000-4000-8000-000000000003",
  "kind": "chat.respond",
  "scope": {"relationshipId": "10000000-0000-4000-8000-000000000004", "conversationId": "10000000-0000-4000-8000-000000000005"},
  "snapshot": {"source": {"type": "message_group", "id": "10000000-0000-4000-8000-000000000006", "version": 1}, "conversationEpoch": 3, "inputThroughSequence": "42", "memoryRevision": 7, "deletionRevision": 2, "capturedAt": "2026-12-10T12:00:00Z"},
  "input": {"messageIds": ["10000000-0000-4000-8000-000000000007"], "contextRef": "synthetic-context-1", "modelSelectionVersion": 1, "timezone": "Asia/Shanghai"}
}
```

与该请求关联的增量：`eventSequence="1", type=started`；`"2", type=delta, payload={outputPartId:"p1",offset:0,text:"收到"}`；`"3", type=completed, payload={resultId:"10000000-0000-4000-8000-000000000008"}`。每条事件还需携带信封中的 taskId、attemptId、eventId。最终正文可以补齐末尾标点，以完整结果为准。

```json
{
  "resultId": "10000000-0000-4000-8000-000000000008",
  "contractVersion": "only-us.ai/0.1",
  "taskId": "10000000-0000-4000-8000-000000000001",
  "attemptId": "10000000-0000-4000-8000-000000000003",
  "snapshot": {"source": {"type": "message_group", "id": "10000000-0000-4000-8000-000000000006", "version": 1}, "conversationEpoch": 3, "inputThroughSequence": "42", "memoryRevision": 7, "deletionRevision": 2, "capturedAt": "2026-12-10T12:00:00Z"},
  "outputs": [{"type": "chat.message", "partId": "p1", "text": "收到。", "inReplyToMessageIds": ["10000000-0000-4000-8000-000000000007"]}],
  "usage": {"status": "known", "inputTokens": 10, "outputTokens": 3, "amount": "0.000001", "currency": "CNY"},
  "completedAt": "2026-12-10T12:00:02Z"
}
```

`GET task` 的成功响应需返回 receipt 和上述 final 或其可授权查询引用，不能仅返回 succeeded 而无可恢复结果。失败响应同时携带表中的 Failure／Usage。下列恢复例说明断言：

| 夹具 | 变化 | 预期 |
| --- | --- | --- |
| C01 正常 | 同请求→accepted→delta→final | 一条正式结果、一次用量结算 |
| C02 重复／乱序 | final 重复；事件 2→1→2 | 依序恢复，最终结果只落库一次；同 eventSequence 不同内容拒绝 |
| C03 接受超时 | POST 未收到回执，query 返回 running | 继续查询，不创建下一 attempt |
| C04 明确失败 | 第一 attempt retryable，第二成功／失败 | 仅一次自动重试；再失败允许手动 |
| C05 未知 | query 暂不可达／provider outcome_unknown | 状态未知，不当未接收，不重复调用 |
| C06 来源删除 | source.version 或 deletionRevision 已过期 | 正文不落库，实际用量仍记录，关联记忆不重建 |
| C07 清空 | epoch 从 3 变 4，旧 final／enter 命令返回 | 旧输出不显示、旧进入事件不标新会话已读 |
| C08 外部索引落后 | 请求删除水位 2，AI 仅应用到 1 | 拒绝使用落后索引并要求同步；不能声称删除一致性通过 |

完整确认问题、答复模板与阻塞项见 [AI 负责人确认清单](AI-Review-Questions.md)。这些设计夹具尚未执行，没有替代 #11／#28 等后续实现和测试。
