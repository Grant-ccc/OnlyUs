import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';
import {
  TaskAdapterOutcomeSchema,
  TaskEnqueueSchema,
  TaskEventPageSchema,
  TaskSnapshotSchema,
  type TaskAdapterOutcome,
  type TaskEnqueueInput,
  type TaskEventPage,
  type TaskSnapshot,
} from '@bys/shared';

export class TaskError extends Error {
  constructor(
    public code:
      'NOT_FOUND' | 'REQUEST_CONFLICT' | 'INVALID_REQUEST' | 'STALE_ATTEMPT' | 'RESULT_CONFLICT',
    message: string,
  ) {
    super(message);
  }
}

const taskFields = `relationship_id,id,kind,source_type,source_id,source_version,state,
  available_at,max_attempts,attempt_count,lease_owner,lease_expires_at,attempt_id,result_id,
  last_error_code,created_at,updated_at,finished_at,version`;
const eventFields = `CAST(sequence AS CHAR) AS sequence,event_id,task_id,attempt_id,type,payload,created_at`;
const ownerSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/);
const leaseSchema = z.object({
  owner: ownerSchema,
  leaseMs: z.number().int().min(100).max(86_400_000),
});
const codeSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/);
const failureSchema = z.object({
  errorCode: codeSchema,
  retryable: z.boolean(),
  retryDelayMs: z.number().int().min(0).max(3_600_000).default(0),
});
const deferSchema = z.object({
  nextEligibleAt: z.iso.datetime(),
  reasonCode: codeSchema.optional(),
});
const eventCursorSchema = z.string().regex(/^\d{1,20}$/);
const eventLimitSchema = z.number().int().min(1).max(100);
const idSchema = z.uuid();

type Queryable = Pool | PoolConnection;
export type TaskResultApplier = (connection: PoolConnection, task: TaskSnapshot) => Promise<void>;

function isDuplicate(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ER_DUP_ENTRY';
}

function iso(value: Date | string) {
  return new Date(value).toISOString();
}

function toTask(row: RowDataPacket): TaskSnapshot {
  return {
    relationshipId: row.relationship_id,
    id: row.id,
    kind: row.kind,
    source: {
      type: row.source_type,
      id: row.source_id,
      version: row.source_version,
    },
    state: row.state,
    availableAt: iso(row.available_at),
    maxAttempts: row.max_attempts,
    attemptCount: row.attempt_count,
    leaseOwner: row.lease_owner,
    leaseExpiresAt: row.lease_expires_at ? iso(row.lease_expires_at) : null,
    attemptId: row.attempt_id,
    resultId: row.result_id,
    lastErrorCode: row.last_error_code,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    finishedAt: row.finished_at ? iso(row.finished_at) : null,
    version: row.version,
  };
}

function taskResult(task: TaskSnapshot) {
  return TaskSnapshotSchema.parse(task);
}

export class MysqlTaskStore {
  constructor(
    private pool: Pool,
    private relationship: string,
    private clock: () => Date = () => new Date(),
  ) {}

  private async transaction<T>(
    work: (connection: PoolConnection) => Promise<T>,
    isolation?: 'READ COMMITTED',
  ) {
    const connection = await this.pool.getConnection();
    try {
      if (isolation) await connection.query(`SET TRANSACTION ISOLATION LEVEL ${isolation}`);
      await connection.beginTransaction();
      const result = await work(connection);
      await connection.commit();
      return result;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  private async taskOn(connection: Queryable, id: string) {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT ${taskFields} FROM durable_tasks WHERE relationship_id=? AND id=?`,
      [this.relationship, id],
    );
    if (!rows[0]) throw new TaskError('NOT_FOUND', '任务不存在。');
    return taskResult(toTask(rows[0]));
  }

  private async lockedTask(connection: PoolConnection, id: string) {
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT ${taskFields} FROM durable_tasks
       WHERE relationship_id=? AND id=? FOR UPDATE`,
      [this.relationship, id],
    );
    if (!rows[0]) throw new TaskError('NOT_FOUND', '任务不存在。');
    return taskResult(toTask(rows[0]));
  }

  private async appendEvent(
    connection: PoolConnection,
    taskId: string,
    attemptId: string | null,
    type: string,
    payload: Record<string, unknown>,
  ) {
    // Serialize sequence allocation until commit without upgrading shared parent FK locks.
    await connection.execute(
      'INSERT INTO task_event_locks (relationship_id) VALUES (?) ON DUPLICATE KEY UPDATE relationship_id=relationship_id',
      [this.relationship],
    );
    await connection.execute(
      `INSERT INTO durable_task_events(
         event_id,relationship_id,task_id,attempt_id,type,payload,created_at
       ) VALUES (?,?,?,?,?,?,?)`,
      [
        randomUUID(),
        this.relationship,
        taskId,
        attemptId,
        codeSchema.parse(type),
        JSON.stringify(payload),
        this.clock(),
      ],
    );
  }

  private async enqueueOn(connection: PoolConnection, raw: TaskEnqueueInput) {
    const input = TaskEnqueueSchema.parse(raw);
    const now = this.clock();
    const [sourceRows] = await connection.execute<RowDataPacket[]>(
      `SELECT ${taskFields} FROM durable_tasks
       WHERE relationship_id=? AND kind=? AND source_type=? AND source_id=? AND source_version=?
       FOR UPDATE`,
      [this.relationship, input.kind, input.source.type, input.source.id, input.source.version],
    );
    if (sourceRows[0]) return { task: taskResult(toTask(sourceRows[0])), duplicate: true };
    const [idRows] = await connection.execute<RowDataPacket[]>(
      `SELECT id FROM durable_tasks WHERE relationship_id=? AND id=? FOR UPDATE`,
      [this.relationship, input.id],
    );
    if (idRows[0]) throw new TaskError('REQUEST_CONFLICT', '任务标识已用于其他任务。');
    await connection.execute(
      `INSERT INTO durable_tasks(
         relationship_id,id,kind,source_type,source_id,source_version,state,
         available_at,max_attempts,created_at,updated_at
       ) VALUES (?,?,?,?,?,?,'queued',?,?,?,?)`,
      [
        this.relationship,
        input.id,
        input.kind,
        input.source.type,
        input.source.id,
        input.source.version,
        input.availableAt ? new Date(input.availableAt) : now,
        input.maxAttempts,
        now,
        now,
      ],
    );
    const task = await this.taskOn(connection, input.id);
    await this.appendEvent(connection, task.id, null, 'task.queued', {
      source: task.source,
      availableAt: task.availableAt,
    });
    return { task, duplicate: false };
  }

  async enqueueWith(connection: PoolConnection, input: TaskEnqueueInput) {
    return this.enqueueOn(connection, input);
  }

  async enqueue(input: TaskEnqueueInput) {
    try {
      return await this.transaction((connection) => this.enqueueOn(connection, input));
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      const parsed = TaskEnqueueSchema.parse(input);
      const [rows] = await this.pool.execute<RowDataPacket[]>(
        `SELECT ${taskFields} FROM durable_tasks
         WHERE relationship_id=? AND kind=? AND source_type=? AND source_id=? AND source_version=?`,
        [
          this.relationship,
          parsed.kind,
          parsed.source.type,
          parsed.source.id,
          parsed.source.version,
        ],
      );
      if (!rows[0]) throw error;
      return { task: taskResult(toTask(rows[0])), duplicate: true };
    }
  }

  async get(taskId: string) {
    return this.taskOn(this.pool, idSchema.parse(taskId));
  }

  async claimNext(raw: { owner: string; leaseMs: number }) {
    const { owner, leaseMs } = leaseSchema.parse(raw);
    return this.transaction(async (connection) => {
      const now = this.clock();
      let current: TaskSnapshot | null = null;
      for (const state of ['queued', 'waiting'] as const) {
        const [rows] = await connection.execute<RowDataPacket[]>(
          `SELECT ${taskFields} FROM durable_tasks
             WHERE relationship_id=? AND state=? AND available_at<=?
             ORDER BY available_at,created_at,id
             LIMIT 1 FOR UPDATE SKIP LOCKED`,
          [this.relationship, state, now],
        );
        if (rows[0]) {
          current = taskResult(toTask(rows[0]));
          break;
        }
      }
      if (!current) return null;
      const resumed = current.state === 'waiting' && current.attemptId !== null;
      const attemptId = resumed ? current.attemptId! : randomUUID();
      const attemptCount =
        current.state === 'queued' ? current.attemptCount + 1 : current.attemptCount;
      const leaseExpiresAt = new Date(now.getTime() + leaseMs);
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE durable_tasks
           SET state='claimed',attempt_id=?,attempt_count=?,lease_owner=?,lease_expires_at=?,
               updated_at=?,version=version+1
           WHERE relationship_id=? AND id=? AND version=?`,
        [
          attemptId,
          attemptCount,
          owner,
          leaseExpiresAt,
          now,
          this.relationship,
          current.id,
          current.version,
        ],
      );
      if (!result.affectedRows) throw new TaskError('REQUEST_CONFLICT', '任务状态已变化。');
      const task = await this.taskOn(connection, current.id);
      await this.appendEvent(
        connection,
        task.id,
        attemptId,
        resumed ? 'task.resumed' : 'task.claimed',
        { owner, attemptNo: attemptCount, leaseExpiresAt: leaseExpiresAt.toISOString() },
      );
      return task;
    }, 'READ COMMITTED');
  }

  async markRunning(taskId: string, attemptId: string, leaseMs: number) {
    idSchema.parse(taskId);
    idSchema.parse(attemptId);
    const duration = z.number().int().min(100).max(86_400_000).parse(leaseMs);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (current.state === 'running' && current.attemptId === attemptId)
        return { task: current, duplicate: true };
      if (current.state !== 'claimed' || current.attemptId !== attemptId)
        throw new TaskError('STALE_ATTEMPT', '任务尝试已失效。');
      const now = this.clock();
      const leaseExpiresAt = new Date(now.getTime() + duration);
      await connection.execute(
        `UPDATE durable_tasks
         SET state='running',lease_expires_at=?,updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [leaseExpiresAt, now, this.relationship, taskId, current.version],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(connection, taskId, attemptId, 'task.running', {
        leaseExpiresAt: leaseExpiresAt.toISOString(),
      });
      return { task, duplicate: false };
    });
  }

  async defer(
    taskId: string,
    attemptId: string,
    raw: { nextEligibleAt: string; reasonCode?: string },
  ) {
    idSchema.parse(taskId);
    idSchema.parse(attemptId);
    const input = deferSchema.parse(raw);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (!['claimed', 'running'].includes(current.state) || current.attemptId !== attemptId)
        throw new TaskError('STALE_ATTEMPT', '任务尝试已失效。');
      const now = this.clock();
      await connection.execute(
        `UPDATE durable_tasks
         SET state='waiting',available_at=?,lease_owner=NULL,lease_expires_at=NULL,
             last_error_code=?,updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [
          new Date(input.nextEligibleAt),
          input.reasonCode ?? null,
          now,
          this.relationship,
          taskId,
          current.version,
        ],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(connection, taskId, attemptId, 'task.waiting', {
        nextEligibleAt: input.nextEligibleAt,
        ...(input.reasonCode ? { reasonCode: input.reasonCode } : {}),
      });
      return { task, duplicate: false };
    });
  }

  async complete(
    taskId: string,
    attemptId: string,
    resultId: string,
    applyResult?: TaskResultApplier,
  ) {
    idSchema.parse(taskId);
    idSchema.parse(attemptId);
    idSchema.parse(resultId);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (current.state === 'succeeded') {
        if (current.resultId === resultId) return { task: current, duplicate: true };
        throw new TaskError('RESULT_CONFLICT', '任务已经提交了其他结果。');
      }
      if (
        current.attemptId !== attemptId ||
        !['claimed', 'running', 'unknown'].includes(current.state)
      )
        throw new TaskError('STALE_ATTEMPT', '任务尝试已失效，不能提交结果。');
      const now = this.clock();
      await connection.execute(
        `UPDATE durable_tasks
         SET state='succeeded',result_id=?,lease_owner=NULL,lease_expires_at=NULL,
             last_error_code=NULL,finished_at=?,updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [resultId, now, now, this.relationship, taskId, current.version],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(connection, taskId, attemptId, 'task.succeeded', { resultId });
      if (applyResult) await applyResult(connection, task);
      return { task, duplicate: false };
    });
  }

  async fail(
    taskId: string,
    attemptId: string,
    raw: { errorCode: string; retryable: boolean; retryDelayMs?: number },
  ) {
    idSchema.parse(taskId);
    idSchema.parse(attemptId);
    const input = failureSchema.parse(raw);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (current.state === 'failed' && current.lastErrorCode === input.errorCode)
        return { task: current, duplicate: true };
      if (
        current.attemptId !== attemptId ||
        !['claimed', 'running', 'unknown'].includes(current.state)
      )
        throw new TaskError('STALE_ATTEMPT', '任务尝试已失效，不能记录失败。');
      const now = this.clock();
      const retry =
        input.retryable && current.attemptCount < current.maxAttempts
          ? new Date(now.getTime() + input.retryDelayMs)
          : null;
      await connection.execute(
        `UPDATE durable_tasks
         SET state=?,available_at=?,result_id=NULL,lease_owner=NULL,lease_expires_at=NULL,
             last_error_code=?,finished_at=?,updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [
          retry ? 'queued' : 'failed',
          retry ?? new Date(current.availableAt),
          input.errorCode,
          retry ? null : now,
          now,
          this.relationship,
          taskId,
          current.version,
        ],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(
        connection,
        taskId,
        attemptId,
        retry ? 'task.requeued' : 'task.failed',
        {
          errorCode: input.errorCode,
          ...(retry ? { nextAvailableAt: retry.toISOString() } : {}),
        },
      );
      return { task, duplicate: false };
    });
  }

  async markUnknown(taskId: string, attemptId: string, reasonCode: string) {
    idSchema.parse(taskId);
    idSchema.parse(attemptId);
    const reason = codeSchema.parse(reasonCode);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (
        current.state === 'unknown' &&
        current.attemptId === attemptId &&
        current.lastErrorCode === reason
      )
        return { task: current, duplicate: true };
      if (!['claimed', 'running'].includes(current.state) || current.attemptId !== attemptId)
        throw new TaskError('STALE_ATTEMPT', '任务尝试已失效。');
      const now = this.clock();
      await connection.execute(
        `UPDATE durable_tasks
         SET state='unknown',lease_owner=NULL,lease_expires_at=NULL,last_error_code=?,
             updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [reason, now, this.relationship, taskId, current.version],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(connection, taskId, attemptId, 'task.outcome_unknown', {
        reasonCode: reason,
      });
      return { task, duplicate: false };
    });
  }

  async invalidate(taskId: string, reasonCode: string) {
    idSchema.parse(taskId);
    const reason = codeSchema.parse(reasonCode);
    return this.transaction(async (connection) => {
      const current = await this.lockedTask(connection, taskId);
      if (current.state === 'invalidated') return { task: current, duplicate: true };
      const now = this.clock();
      await connection.execute(
        `UPDATE durable_tasks
         SET state='invalidated',lease_owner=NULL,lease_expires_at=NULL,last_error_code=?,
             finished_at=?,updated_at=?,version=version+1
         WHERE relationship_id=? AND id=? AND version=?`,
        [reason, now, now, this.relationship, taskId, current.version],
      );
      const task = await this.taskOn(connection, taskId);
      await this.appendEvent(connection, taskId, current.attemptId, 'task.invalidated', {
        reasonCode: reason,
      });
      return { task, duplicate: false };
    });
  }

  async recoverExpiredLeases(at?: Date) {
    const now = at ?? this.clock();
    return this.transaction(async (connection) => {
      const [rows] = await connection.execute<RowDataPacket[]>(
        `SELECT ${taskFields} FROM durable_tasks
         WHERE relationship_id=? AND state IN ('claimed','running')
           AND lease_expires_at IS NOT NULL AND lease_expires_at<=?
         ORDER BY lease_expires_at,id
         LIMIT 100 FOR UPDATE`,
        [this.relationship, now],
      );
      const tasks: TaskSnapshot[] = [];
      for (const row of rows) {
        const current = taskResult(toTask(row));
        const [result] = await connection.execute<ResultSetHeader>(
          `UPDATE durable_tasks
           SET state='unknown',lease_owner=NULL,lease_expires_at=NULL,last_error_code='LEASE_EXPIRED',
               updated_at=?,version=version+1
           WHERE relationship_id=? AND id=? AND version=?`,
          [now, this.relationship, current.id, current.version],
        );
        if (!result.affectedRows) throw new TaskError('REQUEST_CONFLICT', '任务状态已变化。');
        const task = await this.taskOn(connection, current.id);
        await this.appendEvent(connection, task.id, current.attemptId, 'task.lease_expired', {
          previousState: current.state,
          previousOwner: current.leaseOwner,
        });
        tasks.push(task);
      }
      return tasks;
    });
  }

  async eventsAfter(rawCursor: string, rawLimit = 50): Promise<TaskEventPage> {
    const cursor = eventCursorSchema.parse(rawCursor);
    const limit = eventLimitSchema.parse(rawLimit);
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT ${eventFields} FROM durable_task_events AS e
       WHERE relationship_id=? AND sequence>CAST(? AS UNSIGNED)
       ORDER BY e.sequence
       LIMIT ?`,
      [this.relationship, cursor, limit + 1],
    );
    const hasMore = rows.length > limit;
    const events = rows.slice(0, limit).map((row) => ({
      sequence: row.sequence,
      eventId: row.event_id,
      taskId: row.task_id,
      attemptId: row.attempt_id,
      type: row.type,
      payload: typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload,
      createdAt: iso(row.created_at),
    }));
    return TaskEventPageSchema.parse({
      events,
      nextCursor: events.at(-1)?.sequence ?? cursor,
      hasMore,
    });
  }
}

export interface DurableTaskAdapter {
  execute(input: { task: TaskSnapshot; attemptId: string }): Promise<TaskAdapterOutcome>;
}

export async function executeClaimedTask(
  store: MysqlTaskStore,
  adapter: DurableTaskAdapter,
  task: TaskSnapshot,
  applyResult?: TaskResultApplier,
  leaseMs = 60_000,
) {
  const attemptId = idSchema.parse(task.attemptId);
  const running = await store.markRunning(task.id, attemptId, leaseMs);
  if (running.duplicate) return running;
  let raw: unknown;
  try {
    raw = await adapter.execute({ task: running.task, attemptId });
  } catch {
    return store.markUnknown(task.id, attemptId, 'ADAPTER_OUTCOME_UNKNOWN');
  }
  const parsed = TaskAdapterOutcomeSchema.safeParse(raw);
  if (!parsed.success) return store.markUnknown(task.id, attemptId, 'INVALID_ADAPTER_RESULT');
  const outcome = parsed.data;
  switch (outcome.type) {
    case 'succeeded':
      return store.complete(task.id, attemptId, outcome.resultId, applyResult);
    case 'failed':
      return store.fail(task.id, attemptId, {
        errorCode: outcome.errorCode,
        retryable: outcome.retryable,
      });
    case 'waiting':
      return store.defer(task.id, attemptId, {
        nextEligibleAt: outcome.nextEligibleAt,
        ...(outcome.reasonCode ? { reasonCode: outcome.reasonCode } : {}),
      });
    case 'unknown':
      return store.markUnknown(task.id, attemptId, outcome.reasonCode);
  }
}
