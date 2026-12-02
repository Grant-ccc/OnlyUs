import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { DEFAULT_DAILY_SCHEDULE, type DailySnapshot } from '@bys/shared';
import { MysqlChatStore } from '../src/store.js';
import { MysqlChatAi } from '../src/ai-chat.js';
import type { AiProvider, ChatTurn } from '../src/ai-provider.js';

test(
  'durable read batches are chronological and capped; read+reply commit together, free time accelerates backlog',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore(),
      pool = store.pool,
      userId = randomUUID(),
      characterId = randomUUID(),
      relationshipId = randomUUID();
    const conversations: string[] = [],
      messageIds: string[] = [];
    const config = {
      key: 'fixture-not-real',
      model: 'deepseek-flash',
      baseUrl: 'https://api.deepseek.com',
      monthlyLimit: 5,
    };
    let kind: 'work' | 'rest' = 'work',
      calls = 0;
    const contexts: ChatTurn[][] = [];
    let signalStart!: () => void, release!: () => void;
    const started = new Promise<void>((resolve) => {
      signalStart = resolve;
    });
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const provider: AiProvider = {
      async complete(turns) {
        calls++;
        contexts.push(turns);
        assert(turns[0]!.content.includes('Synthetic chat behavior fixture'));
        assert(
          turns[0]!.content.includes(
            kind === 'work' ? 'Synthetic busy entry' : 'Synthetic free entry',
          ),
        );
        if (calls === 1) {
          signalStart();
          await gate;
        }
        return { text: `收到第${calls}批。`, promptTokens: 100, completionTokens: 10 };
      },
    };
    const snapshot = async (): Promise<DailySnapshot> => ({
      today: '2026-12-02',
      day: '2026-12-02',
      serverTime: new Date().toISOString(),
      events: [],
      days: ['2026-12-02'],
      nextOutingDay: '2026-12-02',
      settings: { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE },
      current: {
        kind,
        label: kind === 'work' ? '在工作' : '休息一会儿',
        since: new Date().toISOString(),
        nextAt: null,
      },
    });
    const worker = (limit = 5) =>
      new MysqlChatAi(
        pool,
        { ...config, monthlyLimit: limit },
        provider,
        { userId, relationshipId },
        snapshot,
      );
    const due = async (id: string) =>
      pool.execute(
        "UPDATE chat_deliveries SET due_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 1 SECOND) WHERE conversation_id=? AND state='queued'",
        [id],
      );
    const create = async () => {
      const id = randomUUID();
      conversations.push(id);
      await pool.execute('INSERT INTO conversations(id,relationship_id,title) VALUES (?,?,?)', [
        id,
        relationshipId,
        '合成分批已读',
      ]);
      return id;
    };
    const send = async (ai: MysqlChatAi, id: string, text: string) => {
      const mid = randomUUID();
      await pool.execute(
        "INSERT INTO messages(id,conversation_id,role,text) VALUES (?,?,'user',?)",
        [mid, id, text],
      );
      await ai.queue(id, mid);
      return mid;
    };
    try {
      await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [userId, 'synthetic']);
      await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [
        characterId,
        'synthetic',
      ]);
      await pool.execute(
        "INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
        [relationshipId, userId, characterId],
      );
      const id = await create(),
        ai = worker();
      for (let i = 1; i <= 5; i++) messageIds.push(await send(ai, id, `批次消息 ${i}`));
      const [waiting] = await pool.execute<RowDataPacket[]>(
        'SELECT due_at FROM chat_deliveries WHERE conversation_id=?',
        [id],
      );
      for (const delivery of waiting) {
        const delay = new Date(delivery.due_at).getTime() - Date.now();
        assert(delay >= 478000 && delay <= 1800000, 'busy messages wait 8–30 minutes');
      }
      await due(id);
      const first = ai.advance();
      await started;
      const before = await ai.overview();
      assert(
        messageIds.every((mid) => !before.receipts[mid]),
        'provider generation does not prematurely mark a backlog read',
      );
      await worker().advance();
      assert.equal(calls, 1, 'a competing worker cannot claim the same conversation');
      release();
      await first;
      const read1 = await ai.overview();
      assert(messageIds.slice(0, 2).every((mid) => read1.receipts[mid]));
      assert(messageIds.slice(2).every((mid) => !read1.receipts[mid]));
      const [answers] = await pool.execute<RowDataPacket[]>(
        "SELECT id,reply_to_message_id FROM messages WHERE conversation_id=? AND role='assistant'",
        [id],
      );
      assert.equal(answers.length, 1);
      assert.equal(answers[0]!.reply_to_message_id, messageIds[1]);
      assert.equal((await ai.status(id, messageIds[0]!)).message?.id, answers[0]!.id);
      const firstInput = contexts[0]!
        .filter((t) => t.role === 'user')
        .map((t) => t.content)
        .join('|');
      assert(firstInput.includes('批次消息 1') && firstInput.includes('批次消息 2'));
      assert(!firstInput.includes('批次消息 3'));
      await pool.execute(
        "UPDATE chat_deliveries SET state='dispatched',claimed_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 5 MINUTE) WHERE batch_source_id=?",
        [messageIds[1]],
      );
      await worker().advance();
      const [recovered] = await pool.execute<RowDataPacket[]>(
        'SELECT state FROM chat_deliveries WHERE message_id=?',
        [messageIds[0]],
      );
      assert.equal(recovered[0]!.state, 'completed');
      assert.equal(calls, 1);
      await ai.advance();
      assert.equal(calls, 1, 'there is a gap before reading the next batch');
      await due(id);
      await worker().advance();
      const read2 = await ai.overview();
      assert(messageIds.slice(0, 4).every((mid) => read2.receipts[mid]));
      assert(!read2.receipts[messageIds[4]!]);
      assert.equal(calls, 2);
      assert.equal(contexts[1]!.at(-1)!.content, '批次消息 4');
      assert(contexts[1]!.some((t) => t.role === 'assistant' && t.content === '收到第1批。'));
      assert(!contexts[1]!.some((t) => t.role === 'user' && t.content.includes('批次消息 5')));
      kind = 'rest';
      const free = worker();
      await free.advance();
      const [remaining] = await pool.execute<RowDataPacket[]>(
        'SELECT due_at,availability FROM chat_deliveries WHERE message_id=?',
        [messageIds[4]],
      );
      assert.equal(remaining[0]!.availability, 'free');
      assert(new Date(remaining[0]!.due_at).getTime() - Date.now() <= 61000);
      await due(id);
      await free.advance();
      assert((await free.overview()).receipts[messageIds[4]!]);
      assert.equal(calls, 3);
      // No reply can be prepared under a rejected budget, so there is no fake read receipt.
      const blockedId = await create(),
        blocked = worker(0.000001),
        blockedMessage = await send(blocked, blockedId, '预算拒绝合成消息');
      await due(blockedId);
      await blocked.advance();
      assert.equal(calls, 3);
      assert(!(await blocked.overview()).receipts[blockedMessage]);
      assert.equal(
        (await blocked.status(blockedId, blockedMessage)).error?.code,
        'AI_BUDGET_EXCEEDED',
      );
      // Crash before generation was settled: claimed_at, not read_at, detects uncertainty.
      const stalledId = await create(),
        stalledMessage = await send(worker(), stalledId, '中断合成消息');
      await pool.execute(
        "UPDATE chat_deliveries SET state='dispatched',claimed_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 5 MINUTE),batch_source_id=message_id WHERE message_id=?",
        [stalledMessage],
      );
      await worker().advance();
      assert.equal(calls, 3);
      assert.equal((await worker().status(stalledId, stalledMessage)).error?.code, 'AI_UNCERTAIN');
    } finally {
      release();
      try {
        for (const id of conversations)
          await pool.execute('DELETE FROM conversations WHERE id=?', [id]);
        await pool.execute('DELETE FROM budget_periods WHERE user_id=?', [userId]);
        await pool.execute('DELETE FROM relationships WHERE id=?', [relationshipId]);
        await pool.execute('DELETE FROM characters WHERE id=?', [characterId]);
        await pool.execute('DELETE FROM users WHERE id=?', [userId]);
      } finally {
        await store.close();
      }
    }
  },
);
