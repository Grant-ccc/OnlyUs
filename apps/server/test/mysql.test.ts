import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MysqlChatStore } from '../src/store.js';

test(
  'MySQL real roundtrip: concurrency dedupe, cursor, isolation and persistence after reconnect',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore();
    let conversationId = '';
    try {
      await store.ready();
      await store.bootstrap();
      const conversation = await store.createConversation(`integration-${randomUUID()}`);
      conversationId = conversation.id;
      const clientRequestId = randomUUID();
      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          store.saveMessage(conversation.id, { clientRequestId, text: '数据库往返测试 🧸' }),
        ),
      );
      assert.equal(new Set(results.map((r) => r.message.id)).size, 1);
      assert.equal(results.filter((r) => !r.duplicate).length, 1);
      await assert.rejects(
        () =>
          store.saveMessage(conversation.id, {
            clientRequestId,
            text: 'same key different content',
          }),
        { code: 'REQUEST_CONFLICT' },
      );
      await store.saveMessage(conversation.id, { clientRequestId: randomUUID(), text: '第二条' });
      const first = await store.history(conversation.id, 0, 1);
      assert.equal(first.messages.length, 1);
      assert.equal(first.hasMore, true);
      const second = await store.history(conversation.id, first.nextCursor, 1);
      assert.equal(second.messages[0]?.text, '第二条');
      assert.equal(second.hasMore, false);
      const latestPage = await store.recent(conversation.id, undefined, 1);
      assert.equal(latestPage.messages[0]?.text, '第二条');
      assert.equal(latestPage.hasMore, true);
      const older = await store.recent(conversation.id, latestPage.nextCursor, 1);
      assert.equal(older.messages[0]?.id, first.messages[0]?.id);
      assert.equal(older.hasMore, false);
      await assert.rejects(() => store.recent(randomUUID(), undefined, 10), { code: 'NOT_FOUND' });
      await assert.rejects(() => store.history(randomUUID(), 0, 10), { code: 'NOT_FOUND' });
      const reconnected = new MysqlChatStore();
      try {
        const persisted = await reconnected.history(conversation.id, 0, 50);
        assert.equal(persisted.messages.length, 2);
        assert.equal(persisted.messages[0]?.text, '数据库往返测试 🧸');
      } finally {
        await reconnected.close();
      }
      const latest = second.messages[0]!;
      await store.pool.execute(
        'UPDATE messages SET created_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 12 MINUTE) WHERE id=?',
        [latest.id],
      );
      await store.pool.execute(
        "INSERT INTO chat_deliveries(message_id,conversation_id,read_at,state) VALUES (?,?,DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 11 MINUTE),'completed')",
        [latest.id, conversationId],
      );
      await store.saveMessage(conversationId, {
        clientRequestId: randomUUID(),
        text: '新一段对话',
      });
      const [sessions] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT context_since FROM conversations WHERE id=?',
        [conversationId],
      );
      assert(sessions[0]!.context_since, 'read + ten minutes starts a fresh context');
      assert.equal(
        (await store.history(conversationId, 0, 50)).messages.length,
        3,
        'archiving preserves all history',
      );
    } finally {
      // Delete only this run's freshly-created conversation and its cascade-owned messages.
      if (conversationId)
        await store.pool.execute('DELETE FROM conversations WHERE id=?', [conversationId]);
      await store.close();
    }
  },
);
