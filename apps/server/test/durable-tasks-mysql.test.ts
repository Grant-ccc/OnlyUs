import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { getConfig } from '../src/config.js';
import {
  MysqlTaskStore,
  TaskError,
  executeClaimedTask,
  type DurableTaskAdapter,
} from '../src/task-store.js';

async function fixture() {
  const pool = mysql.createPool(getConfig().database);
  const userId = randomUUID();
  const characterId = randomUUID();
  const relationshipId = randomUUID();
  const clock = { now: new Date('2026-12-26T10:00:00.000Z') };
  await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [userId, '合成任务用户']);
  await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [characterId, '合成任务角色']);
  await pool.execute(
    'INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,?)',
    [relationshipId, userId, characterId, '{}'],
  );
  const store = new MysqlTaskStore(pool, relationshipId, () => clock.now);
  return { pool, userId, characterId, relationshipId, clock, store };
}

async function addRelationship(pool: mysql.Pool) {
  const userId = randomUUID();
  const characterId = randomUUID();
  const relationshipId = randomUUID();
  await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [userId, '隔离任务用户']);
  await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [characterId, '隔离任务角色']);
  await pool.execute(
    'INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,?)',
    [relationshipId, userId, characterId, '{}'],
  );
  return { userId, characterId, relationshipId };
}

async function cleanup(
  pool: mysql.Pool,
  relationships: Array<{ relationshipId: string; userId: string; characterId: string }>,
) {
  for (const item of relationships) {
    await pool.execute('DELETE FROM durable_tasks WHERE relationship_id=?', [item.relationshipId]);
    await pool.execute('DELETE FROM feed_response_jobs WHERE relationship_id=?', [
      item.relationshipId,
    ]);
    await pool.execute('DELETE FROM feed_posts WHERE relationship_id=?', [item.relationshipId]);
    await pool.execute('DELETE FROM relationships WHERE id=?', [item.relationshipId]);
    await pool.execute('DELETE FROM users WHERE id=?', [item.userId]);
    await pool.execute('DELETE FROM characters WHERE id=?', [item.characterId]);
  }
  await pool.end();
}

function isTaskError(code: TaskError['code']) {
  return (error: unknown) => error instanceof TaskError && error.code === code;
}

test(
  'durable tasks: atomic enqueue, concurrent claims, cursor events and relationship isolation',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const f = await fixture();
    const other = await addRelationship(f.pool);
    const identities = [
      f,
      {
        relationshipId: other.relationshipId,
        userId: other.userId,
        characterId: other.characterId,
      },
    ];
    try {
      const firstId = randomUUID();
      const first = await f.store.enqueue({
        id: firstId,
        kind: 'synthetic.echo',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      assert.equal(first.duplicate, false);
      assert.equal(first.task.state, 'queued');
      assert.equal(first.task.attemptCount, 0);

      const duplicate = await f.store.enqueue({
        id: firstId,
        kind: 'synthetic.echo',
        source: first.task.source,
      });
      assert.equal(duplicate.duplicate, true);
      assert.equal(duplicate.task.id, firstId);

      const secondId = randomUUID();
      const second = await f.store.enqueue({
        id: secondId,
        kind: 'synthetic.echo',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      assert.equal(second.task.state, 'queued');

      const [claimA, claimB] = await Promise.all([
        f.store.claimNext({ owner: 'worker-a', leaseMs: 5_000 }),
        f.store.claimNext({ owner: 'worker-b', leaseMs: 5_000 }),
      ]);
      assert.ok(claimA);
      assert.ok(claimB);
      assert.notEqual(claimA.id, claimB.id);
      assert.deepEqual(new Set([claimA.id, claimB.id]), new Set([firstId, secondId]));
      assert.equal(new Set([claimA.attemptId, claimB.attemptId]).size, 2);
      assert.deepEqual(
        new Set([claimA.leaseOwner, claimB.leaseOwner]),
        new Set(['worker-a', 'worker-b']),
      );
      assert.ok(claimA.attemptId);
      assert.ok(claimB.attemptId);
      assert.equal(claimA.attemptCount, 1);
      assert.equal(claimB.attemptCount, 1);
      assert.equal(await f.store.claimNext({ owner: 'worker-c', leaseMs: 5_000 }), null);

      const allEvents = await f.store.eventsAfter('0', 100);
      assert.equal(allEvents.events.length, 4);
      assert.deepEqual(
        allEvents.events.map((event) => event.type),
        ['task.queued', 'task.queued', 'task.claimed', 'task.claimed'],
      );
      assert.equal(allEvents.hasMore, false);
      const firstCursor = allEvents.events[0]!.sequence;
      assert.ok(firstCursor);
      const olderEvents = await f.store.eventsAfter(firstCursor, 1);
      assert.equal(olderEvents.events.length, 1);
      assert.equal(olderEvents.hasMore, true);
      assert.equal(olderEvents.events[0]!.sequence, allEvents.events[1]!.sequence);
      const repeated = await f.store.eventsAfter(firstCursor, 1);
      assert.equal(repeated.events[0]!.eventId, olderEvents.events[0]!.eventId);

      const isolatedStore = new MysqlTaskStore(f.pool, other.relationshipId, () => f.clock.now);
      await assert.rejects(() => isolatedStore.get(firstId), isTaskError('NOT_FOUND'));
      assert.deepEqual((await isolatedStore.eventsAfter('0', 100)).events, []);
      assert.equal(await isolatedStore.claimNext({ owner: 'other-worker', leaseMs: 5_000 }), null);

      const rollbackBusinessId = randomUUID();
      const rollbackTaskId = randomUUID();
      const connection = await f.pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.execute(
          `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
           VALUES (?,?,?,?,?,?)`,
          [
            f.relationshipId,
            rollbackBusinessId,
            'user',
            '与任务一起回滚的数据',
            f.clock.now,
            f.clock.now,
          ],
        );
        await f.store.enqueueWith(connection, {
          id: rollbackTaskId,
          kind: 'synthetic.source',
          source: { type: 'feed_post', id: rollbackBusinessId, version: 1 },
        });
        await connection.rollback();
      } finally {
        connection.release();
      }
      await assert.rejects(() => f.store.get(rollbackTaskId), isTaskError('NOT_FOUND'));
      const [rolledBackPosts] = await f.pool.execute<RowDataPacket[]>(
        'SELECT id FROM feed_posts WHERE relationship_id=? AND id=?',
        [f.relationshipId, rollbackBusinessId],
      );
      assert.equal(rolledBackPosts.length, 0);
      assert.equal(
        (await f.store.eventsAfter(allEvents.nextCursor, 100)).events.some(
          (event) => event.taskId === rollbackTaskId,
        ),
        false,
      );
    } finally {
      await cleanup(f.pool, identities);
    }
  },
);

test(
  'durable tasks: expired lease recovery, idempotent results, stale rejection and atomic callback',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const f = await fixture();
    try {
      const taskId = randomUUID();
      const queued = await f.store.enqueue({
        id: taskId,
        kind: 'synthetic.result',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const claimed = await f.store.claimNext({ owner: 'worker-lease', leaseMs: 1_000 });
      assert.ok(claimed?.attemptId);
      const attemptId = claimed.attemptId;
      await f.store.markRunning(taskId, attemptId, 1_000);
      f.clock.now = new Date(f.clock.now.getTime() + 2_000);
      const recovered = await f.store.recoverExpiredLeases();
      assert.equal(recovered.length, 1);
      assert.equal(recovered[0]!.id, queued.task.id);
      assert.equal(recovered[0]!.state, 'unknown');
      assert.equal(recovered[0]!.lastErrorCode, 'LEASE_EXPIRED');
      assert.equal(recovered[0]!.leaseOwner, null);
      assert.equal(await f.store.claimNext({ owner: 'duplicate-worker', leaseMs: 1_000 }), null);
      assert.deepEqual(await f.store.recoverExpiredLeases(), []);

      let applied = 0;
      const resultId = randomUUID();
      const businessId = randomUUID();
      const complete = () =>
        f.store.complete(taskId, attemptId, resultId, async (connection) => {
          applied++;
          await connection.execute(
            `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
             VALUES (?,?,?,?,?,?)`,
            [
              f.relationshipId,
              businessId,
              'user',
              '一次性提交的业务结果',
              f.clock.now,
              f.clock.now,
            ],
          );
        });
      const finished = await complete();
      assert.equal(finished.duplicate, false);
      assert.equal(finished.task.state, 'succeeded');
      assert.equal(finished.task.resultId, resultId);
      assert.equal(applied, 1);
      const duplicate = await complete();
      assert.equal(duplicate.duplicate, true);
      assert.equal(applied, 1);
      const [businessRows] = await f.pool.execute<RowDataPacket[]>(
        'SELECT id FROM feed_posts WHERE relationship_id=? AND id=?',
        [f.relationshipId, businessId],
      );
      assert.equal(businessRows.length, 1);
      await assert.rejects(
        () => f.store.complete(taskId, attemptId, randomUUID()),
        isTaskError('RESULT_CONFLICT'),
      );
      const succeededEvents = (await f.store.eventsAfter('0', 100)).events.filter(
        (event) => event.taskId === taskId && event.type === 'task.succeeded',
      );
      assert.equal(succeededEvents.length, 1);

      const staleId = randomUUID();
      await f.store.enqueue({
        id: staleId,
        kind: 'synthetic.invalidate',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const staleClaim = await f.store.claimNext({ owner: 'worker-invalidate', leaseMs: 5_000 });
      assert.equal(staleClaim?.id, staleId);
      await f.store.invalidate(staleId, 'SOURCE_DELETED');
      let staleApplied = false;
      await assert.rejects(
        () =>
          f.store.complete(staleId, staleClaim!.attemptId!, randomUUID(), async () => {
            staleApplied = true;
          }),
        isTaskError('STALE_ATTEMPT'),
      );
      assert.equal(staleApplied, false);

      const atomicId = randomUUID();
      await f.store.enqueue({
        id: atomicId,
        kind: 'synthetic.atomic',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const atomicClaim = await f.store.claimNext({ owner: 'worker-atomic', leaseMs: 5_000 });
      assert.equal(atomicClaim?.id, atomicId);
      await f.store.markRunning(atomicId, atomicClaim!.attemptId!, 5_000);
      const atomicResult = randomUUID();
      const atomicBusiness = randomUUID();
      let atomicCalls = 0;
      await assert.rejects(
        () =>
          f.store.complete(atomicId, atomicClaim!.attemptId!, atomicResult, async (connection) => {
            atomicCalls++;
            await connection.execute(
              `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
               VALUES (?,?,?,?,?,?)`,
              [
                f.relationshipId,
                atomicBusiness,
                'user',
                '回调失败时回滚',
                f.clock.now,
                f.clock.now,
              ],
            );
            throw new Error('synthetic apply failure');
          }),
        /synthetic apply failure/,
      );
      const stillRunning = await f.store.get(atomicId);
      assert.equal(stillRunning.state, 'running');
      assert.equal(stillRunning.resultId, null);
      const [failedBusiness] = await f.pool.execute<RowDataPacket[]>(
        'SELECT id FROM feed_posts WHERE relationship_id=? AND id=?',
        [f.relationshipId, atomicBusiness],
      );
      assert.equal(failedBusiness.length, 0);
      assert.equal(
        (await f.store.eventsAfter('0', 100)).events.some(
          (event) => event.taskId === atomicId && event.type === 'task.succeeded',
        ),
        false,
      );
      const retried = await f.store.complete(
        atomicId,
        atomicClaim!.attemptId!,
        atomicResult,
        async (connection) => {
          atomicCalls++;
          await connection.execute(
            `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
             VALUES (?,?,?,?,?,?)`,
            [f.relationshipId, atomicBusiness, 'user', '重试后一次提交', f.clock.now, f.clock.now],
          );
        },
      );
      assert.equal(retried.task.state, 'succeeded');
      assert.equal(atomicCalls, 2);
      const duplicateAtomic = await f.store.complete(
        atomicId,
        atomicClaim!.attemptId!,
        atomicResult,
        async () => {
          atomicCalls++;
        },
      );
      assert.equal(duplicateAtomic.duplicate, true);
      assert.equal(atomicCalls, 2);
      const [committedBusiness] = await f.pool.execute<RowDataPacket[]>(
        'SELECT id FROM feed_posts WHERE relationship_id=? AND id=?',
        [f.relationshipId, atomicBusiness],
      );
      assert.equal(committedBusiness.length, 1);
    } finally {
      await cleanup(f.pool, [f]);
    }
  },
);

test(
  'durable tasks: synthetic adapter waiting, retry bound, unknown outcomes and success contract',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const f = await fixture();
    try {
      const taskId = randomUUID();
      await f.store.enqueue({
        id: taskId,
        kind: 'synthetic.adapter',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
        maxAttempts: 2,
      });
      const future = new Date(f.clock.now.getTime() + 30_000);
      const responses: Array<Record<string, unknown>> = [
        { type: 'waiting', nextEligibleAt: future.toISOString(), reasonCode: 'PROVIDER_BUSY' },
        { type: 'failed', errorCode: 'PROVIDER_RETRYABLE', retryable: true },
        { type: 'failed', errorCode: 'PROVIDER_RETRYABLE', retryable: true },
      ];
      const observed: string[] = [];
      const adapter: DurableTaskAdapter = {
        async execute({ task }) {
          observed.push(task.state);
          return responses.shift() as never;
        },
      };
      const claimed = await f.store.claimNext({ owner: 'adapter-worker', leaseMs: 5_000 });
      assert.ok(claimed?.attemptId);
      const firstAttempt = claimed.attemptId;
      const waiting = await executeClaimedTask(f.store, adapter, claimed, undefined, 5_000);
      assert.equal(waiting.task.state, 'waiting');
      assert.equal(waiting.task.leaseOwner, null);
      assert.equal(waiting.task.availableAt, future.toISOString());
      assert.equal(await f.store.claimNext({ owner: 'early-worker', leaseMs: 5_000 }), null);

      f.clock.now = future;
      const resumed = await f.store.claimNext({ owner: 'resume-worker', leaseMs: 5_000 });
      assert.equal(resumed?.attemptId, firstAttempt);
      assert.equal(resumed?.attemptCount, 1);
      const firstFailure = await executeClaimedTask(f.store, adapter, resumed!, undefined, 5_000);
      assert.equal(firstFailure.task.state, 'queued');
      assert.equal(firstFailure.task.attemptCount, 1);
      const retried = await f.store.claimNext({ owner: 'retry-worker', leaseMs: 5_000 });
      assert.ok(retried?.attemptId);
      assert.notEqual(retried.attemptId, firstAttempt);
      assert.equal(retried.attemptCount, 2);
      const terminalFailure = await executeClaimedTask(f.store, adapter, retried, undefined, 5_000);
      assert.equal(terminalFailure.task.state, 'failed');
      assert.equal(terminalFailure.task.lastErrorCode, 'PROVIDER_RETRYABLE');
      assert.ok(terminalFailure.task.finishedAt);
      assert.equal(await f.store.claimNext({ owner: 'no-more', leaseMs: 5_000 }), null);
      assert.deepEqual(observed, ['running', 'running', 'running']);

      const throwingId = randomUUID();
      await f.store.enqueue({
        id: throwingId,
        kind: 'synthetic.throw',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const throwingClaim = await f.store.claimNext({ owner: 'throw-worker', leaseMs: 5_000 });
      const throwingAdapter: DurableTaskAdapter = {
        async execute() {
          throw new Error('private adapter detail must not enter task events');
        },
      };
      const unknown = await executeClaimedTask(f.store, throwingAdapter, throwingClaim!);
      assert.equal(unknown.task.state, 'unknown');
      assert.equal(unknown.task.lastErrorCode, 'ADAPTER_OUTCOME_UNKNOWN');

      const invalidId = randomUUID();
      await f.store.enqueue({
        id: invalidId,
        kind: 'synthetic.invalid',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const invalidClaim = await f.store.claimNext({ owner: 'invalid-worker', leaseMs: 5_000 });
      const invalidAdapter: DurableTaskAdapter = {
        async execute() {
          return { type: 'succeeded', resultId: 'not-a-uuid' } as never;
        },
      };
      const invalid = await executeClaimedTask(f.store, invalidAdapter, invalidClaim!);
      assert.equal(invalid.task.state, 'unknown');
      assert.equal(invalid.task.lastErrorCode, 'INVALID_ADAPTER_RESULT');

      const successId = randomUUID();
      await f.store.enqueue({
        id: successId,
        kind: 'synthetic.success',
        source: { type: 'synthetic', id: randomUUID(), version: 1 },
      });
      const successClaim = await f.store.claimNext({ owner: 'success-worker', leaseMs: 5_000 });
      const resultId = randomUUID();
      const businessId = randomUUID();
      const successAdapter: DurableTaskAdapter = {
        async execute() {
          return { type: 'succeeded', resultId };
        },
      };
      const succeeded = await executeClaimedTask(
        f.store,
        successAdapter,
        successClaim!,
        async (connection) => {
          await connection.execute(
            `INSERT INTO feed_posts(relationship_id,id,author_type,text,created_at,updated_at)
             VALUES (?,?,?,?,?,?)`,
            [
              f.relationshipId,
              businessId,
              'character',
              '合成适配器提交结果',
              f.clock.now,
              f.clock.now,
            ],
          );
        },
      );
      assert.equal(succeeded.task.state, 'succeeded');
      assert.equal(succeeded.task.resultId, resultId);

      const events = await f.store.eventsAfter('0', 100);
      const serialized = JSON.stringify(events.events);
      assert.equal(serialized.includes('private adapter detail'), false);
      assert.ok(events.events.some((event) => event.type === 'task.waiting'));
      assert.ok(events.events.some((event) => event.type === 'task.resumed'));
      assert.ok(events.events.some((event) => event.type === 'task.requeued'));
      assert.ok(events.events.some((event) => event.type === 'task.failed'));
      assert.ok(events.events.some((event) => event.type === 'task.outcome_unknown'));
      assert.ok(events.events.some((event) => event.type === 'task.succeeded'));
    } finally {
      await cleanup(f.pool, [f]);
    }
  },
);

const syntheticTask = () => ({
  id: randomUUID(),
  kind: 'synthetic.echo',
  source: { type: 'synthetic', id: randomUUID(), version: 1 },
});

test(
  'R02: numeric pages and concurrent commit/rollback',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const f = await fixture();
    try {
      const expected = [];
      for (let i = 0; i < 105; i++) {
        const input = syntheticTask();
        await f.store.enqueue(input);
        expected.push(input.id);
      }
      let cursor = '0';
      const ids: string[] = [];
      while (true) {
        const page = await f.store.eventsAfter(cursor, 3);
        for (const event of page.events) {
          assert.ok(BigInt(event.sequence) > BigInt(cursor));
          cursor = event.sequence;
          ids.push(event.taskId);
        }
        assert.equal(page.nextCursor, cursor);
        if (!page.hasMore) break;
      }
      assert.deepEqual(ids, expected);
      for (const rollback of [false, true]) {
        const a = await f.pool.getConnection();
        const first = syntheticTask();
        const second = syntheticTask();
        try {
          await a.beginTransaction();
          await f.store.enqueueWith(a, first);
          const later = f.store.enqueue(second);
          try {
            const visible = await Promise.race([
              later.then(() => true),
              new Promise((resolve) => setTimeout(() => resolve(false), 100)),
            ]);
            assert.equal(visible, false);
            assert.deepEqual((await f.store.eventsAfter(cursor)).events, []);
          } finally {
            if (rollback) await a.rollback();
            else await a.commit();
            await later;
          }
          const page = await f.store.eventsAfter(cursor);
          assert.deepEqual(
            page.events.map((e) => e.taskId),
            rollback ? [second.id] : [first.id, second.id],
          );
          cursor = page.nextCursor;
        } finally {
          await a.rollback();
          a.release();
        }
      }
    } finally {
      await cleanup(f.pool, [f]);
    }
  },
);

test(
  'R03: one adapter and result application per concurrent claim',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const f = await fixture();
    try {
      await f.store.enqueue(syntheticTask());
      const task = await f.store.claimNext({ owner: 'worker', leaseMs: 5000 });
      assert.ok(task);
      let calls = 0;
      let applied = 0;
      let started!: () => void;
      let release!: () => void;
      const entered = new Promise<void>((resolve) => {
        started = resolve;
      });
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const run = () =>
        executeClaimedTask(
          f.store,
          {
            async execute() {
              calls++;
              started();
              if (calls === 1) await gate;
              return { type: 'succeeded', resultId: randomUUID() };
            },
          },
          task,
          async () => {
            applied++;
          },
        );
      const first = run();
      const results = [];
      try {
        await Promise.race([entered, first]);
        results.push(await run());
      } finally {
        release();
        results.push(await first);
      }
      assert.equal(calls, 1);
      assert.equal(applied, 1);
      assert.equal(results.filter((item) => item.duplicate).length, 1);
      assert.ok(results.some((item) => item.task.state === 'succeeded'));
    } finally {
      await cleanup(f.pool, [f]);
    }
  },
);
