# 持久任务与事件投递基础（#11）

## 首轮评审 R02、R03（#58）

升级前执行 015_task_event_locks.sql 并切换所有事件写入者。事务在事件插入前锁定关系对应的独立行，持续到提交或回滚。读取按原始数值列排序，游标仍为十进制字符串。同一尝试只有取得运行权的一方执行适配器，重复调用返回已有状态。等待后重新领取仍可执行。MySQL 8.4 的 5 项任务测试通过，覆盖 105 条小页遍历、双连接提交与回滚、并发执行与结果应用。

更新：2026-12-26（北京时间）。关联 [Issue #11](https://github.com/Grant-ccc/OnlyUs/issues/11)、[软件设计](Software-Design.md)、[AI 接口设计](AI-Interface-Design.md) 与 [测试发布规范](Verification-and-Release.md)。

## 范围与状态

本轮交付 #11 的可复用任务与事件基础设施，不开发 AI 调度、人物策略或真实模型调用。#2 的完整 AI 协议与 #4 的全领域数据设计仍未关闭；本实现依据已提交的 `only-us.ai/0.1` 软件侧契约提供数据库、状态机、租约、重试和合成适配器接口约束。

`feed_response_jobs` 是 #16 已交付的 Feed 专用表，本轮保留且不做破坏性迁移。新功能统一使用通用 `durable_tasks`；后续接入 Feed 真实执行器时可在独立迁移中切换或投影，不把未经评审的数据搬迁混入 #11。

## 数据表

迁移 `014_durable_tasks.sql`：

`durable_tasks`

- 主键 `(relationship_id, id)`，关系外键指向 `relationships`。
- `kind`、`source_type`、`source_id`、`source_version` 记录任务能力与不可变来源版本；唯一键 `(relationship_id, kind, source_type, source_id, source_version)` 防止同一来源版本重复建任务。
- 状态：`queued / claimed / waiting / running / succeeded / failed / unknown / invalidated`。
- `available_at`、`max_attempts`、`attempt_count`、`lease_owner`、`lease_expires_at`、`attempt_id`、`result_id`、`last_error_code`、`finished_at` 与 `version` 全部持久化。
- 领取索引按 `(relationship_id, state, available_at, created_at, id)`；租约索引按 `(relationship_id, state, lease_expires_at)`。

`durable_task_events`

- 自增 `sequence` 为关系内事件游标，`event_id` 唯一；外键关联任务。
- 事件只包含任务、尝试与状态所需的追踪字段／结果 ID／错误码，不写私人正文、模型输入或异常消息。
- 事件与对应任务状态转换在同一数据库事务提交；读取采用至少一次语义，消费方按 `event_id` 去重，游标用十进制字符串避免大整数精度丢失。

共享校验和类型位于 `packages/shared/src/tasks.ts`。

## 并发领取与租约

- `enqueue`／`enqueueWith(connection, input)` 在事务内写入 `queued` 任务和 `task.queued` 事件。业务数据可复用同一连接，一起提交或一起回滚。
- `claimNext` 使用 `READ COMMITTED`，分别查询单状态 `queued`、`waiting` 索引，配合 `FOR UPDATE SKIP LOCKED` 领取一条；多个 worker 并发时不会拿到同一任务。
- 首次领取生成 `attempt_id` 并递增 `attempt_count`；`waiting` 到点恢复时沿用同一 `attempt_id`。
- `markRunning` 将 `claimed` 转 `running` 并更新租约；`defer` 写 `waiting`、释放租约并设置 `available_at`。
- `recoverExpiredLeases` 将到期仍处于 `claimed/running` 的任务转 `unknown`，记录 `LEASE_EXPIRED` 与 `task.lease_expired` 事件。它不会把任务直接重新排队，因此不会在结果未知时盲目重复调用。

## 结果、失败与失效

- `complete(taskId, attemptId, resultId, applyResult)` 只接受当前尝试或已转 `unknown` 的同一尝试。任务状态、`task.succeeded` 事件、业务结果回调在同一事务中提交；回调失败则全部回滚。
- 同一 `resultId` 重复提交返回 `duplicate: true`，业务回调不会再次执行；同一任务提交不同 `resultId` 返回 `RESULT_CONFLICT`。
- `fail` 记录错误码与 `task.failed`／`task.requeued` 事件；仅当可重试且 `attempt_count < max_attempts` 时重新排队，达到上限后进入 `failed`，不会伪装成功。
- `markUnknown` 用于提供方结果不确定或适配器异常；任务保留同一尝试等待查询／对账。
- `invalidate` 用于来源删除或版本失效；之后旧尝试提交结果返回 `STALE_ATTEMPT`，不会复活业务数据。

## 合成适配器契约

`apps/server/src/task-store.ts` 导出 `DurableTaskAdapter` 与 `executeClaimedTask`。适配器只返回类型化结果：

- `succeeded(resultId)`：由执行器调用 `complete`，业务结果回调在事务中提交。
- `failed(errorCode, retryable)`：由执行器调用 `fail`，最多按任务 `max_attempts` 重试。
- `waiting(nextEligibleAt, reasonCode?)`：进入等待并从租约队列释放。
- `unknown(reasonCode)`：进入待核对，不自动重试。

适配器抛异常映射为 `ADAPTER_OUTCOME_UNKNOWN`，返回不符合共享 Schema 的结果映射为 `INVALID_ADAPTER_RESULT`；异常文本不进入任务事件。该接口只约束软件侧执行器与适配器边界，不代表任何真实 AI 提供方已经接入或接受协议。

## 验证结果（2026-12-26）

- 隔离 MySQL `only_us_tasks11_test` 从 `001` 至 `014` 全量迁移成功，重复执行全部返回已应用。
- `npm run test:db` 的 13 项数据库专项全部通过；其中 3 项 #11 专项覆盖：
  - 同一连接中业务记录、任务与事件一起回滚／提交；同来源版本幂等；两 worker 并发领取不同任务；事件游标重放；双关系隔离。
  - 租约过期转 `unknown` 且不能直接被领取；同一尝试断连后完成；重复结果只应用一次；来源失效拒绝旧结果；业务回调抛错时任务、事件和业务记录整体回滚。
  - 合成适配器 `waiting → resumed → retryable failure → requeued → retry limit failed`、异常／非法结果转 `unknown`、成功结果回调；异常正文不进入事件。
- `npm test`：59 项中 46 项常规通过、13 项数据库专项按环境跳过；`npm run check` 与 `npm run build` 通过。
- 未调用真实模型，未操作现用数据库；不包含新的前端入口或手机 APK 变化。

[开发路线](Roadmap.md) · [返回首页](Home.md)
