import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { MysqlChatStore } from '../src/store.js';
import { MysqlMemories } from '../src/memories.js';
import { MysqlChatAi } from '../src/ai-chat.js';
import { buildApp } from '../src/app.js';
import type { Message } from '@bys/shared';
test(
  'MySQL memories: confirm, expire, isolate, edit, resolve, erase, replay and cancel stale paid output',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore(),
      pool = store.pool,
      user = randomUUID(),
      character = randomUUID(),
      relationship = randomUUID(),
      foreign = randomUUID(),
      foreignCharacter = randomUUID();
    const mem = new MysqlMemories(pool, relationship),
      other = new MysqlMemories(pool, foreign);
    const app = buildApp(store, { memories: mem, dailyTimer: false });
    let release!: () => void, started!: () => void;
    const gate = new Promise<void>((r) => (release = r)),
      entering = new Promise<void>((r) => (started = r));
    try {
      await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [user, 'synthetic']);
      await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [character, 'synthetic']);
      await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [
        foreignCharacter,
        'foreign synthetic',
      ]);
      for (const id of [relationship, foreign])
        await pool.execute(
          "INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
          [id, user, id === foreign ? foreignCharacter : character],
        );
      const message = { id: randomUUID(), role: 'user', text: '记住：合成偏好' } as Message;
      await mem.suggest(message);
      await mem.suggest(message);
      assert.equal((await mem.list()).memories.length, 1);
      assert.equal((await mem.snapshot()).memories.length, 0, 'pending cannot reach model');
      const pending = (await mem.list()).memories[0]!;
      await mem.edit(pending.id, {
        version: pending.version,
        kind: 'preference',
        text: pending.text,
        expiresAt: null,
        state: 'active',
      });
      assert.equal((await mem.snapshot()).memories[0]!.text, '合成偏好');
      await assert.rejects(
        () =>
          other.edit(pending.id, {
            version: 2,
            kind: 'preference',
            text: 'foreign',
            expiresAt: null,
            state: 'active',
          }),
        { code: 'NOT_FOUND' },
      );
      await assert.rejects(
        () =>
          mem.edit(pending.id, {
            version: 1,
            kind: 'preference',
            text: 'stale',
            expiresAt: null,
            state: 'active',
          }),
        { code: 'REQUEST_CONFLICT' },
      );
      await mem.create({
        kind: 'ongoing',
        text: 'expired synthetic',
        expiresAt: '2000-01-01T00:00:00.000Z',
        sourceLabel: '手动记录',
      });
      assert(!(await mem.snapshot()).memories.some((m) => m.text === 'expired synthetic'));
      const req = randomUUID();
      const a = await mem.create({
        requestId: req,
        kind: 'promise',
        text: '合成手账约定',
        expiresAt: null,
        sourceLabel: '共同约定',
      });
      const b = await mem.create({
        requestId: req,
        kind: 'promise',
        text: '合成手账约定',
        expiresAt: null,
        sourceLabel: '共同约定',
      });
      assert.equal(a.id, b.id);
      await mem.edit(a.id, {
        version: 1,
        kind: 'promise',
        text: '合成手账约定',
        expiresAt: null,
        state: 'resolved',
      });
      assert(!(await mem.snapshot()).memories.some((m) => m.id === a.id));
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/memories',
            payload: { kind: 'bad', text: 'x', expiresAt: null },
          })
        ).statusCode,
        400,
      );
      assert.equal((await app.inject({ method: 'GET', url: '/api/memories' })).statusCode, 200);
      const conversation = randomUUID(),
        source = randomUUID();
      await pool.execute('INSERT INTO conversations(id,relationship_id,title) VALUES (?,?,?)', [
        conversation,
        relationship,
        'synthetic',
      ]);
      await pool.execute(
        "INSERT INTO messages(id,conversation_id,role,text) VALUES (?,?,'user','合成问题')",
        [source, conversation],
      );
      let calls = 0;
      const ai = new MysqlChatAi(
        pool,
        {
          key: 'synthetic',
          model: 'deepseek-flash',
          baseUrl: 'https://api.deepseek.com',
          monthlyLimit: 5,
        },
        {
          async complete(turns) {
            calls++;
            assert(turns[0]!.content.includes('合成偏好'));
            assert(!turns[0]!.content.includes('expired synthetic'));
            started();
            await gate;
            return { text: '合成回复', promptTokens: 100, completionTokens: 10 };
          },
        },
        { userId: user, relationshipId: relationship },
      );
      const running = ai.reply(conversation, source, false);
      await entering;
      await mem.remove(pending.id, 2);
      release();
      assert.equal((await running).error?.code, 'AI_MEMORY_CHANGED');
      assert.equal(calls, 1);
      assert.equal((await ai.budget()).reserved, 0);
      const [answers] = await pool.execute<RowDataPacket[]>(
        "SELECT id FROM messages WHERE conversation_id=? AND role='assistant'",
        [conversation],
      );
      assert.equal(answers.length, 0);
      assert(!(await ai.overview()).receipts[source]);
      await mem.suggest(message);
      assert(
        !(await mem.list()).memories.some((m) => m.id === pending.id),
        'replaying a source must not resurrect deletion',
      );
      const [deleted] = await pool.execute<RowDataPacket[]>(
        'SELECT text FROM memories WHERE id=?',
        [pending.id],
      );
      assert.equal(deleted[0]!.text, '');
      const d = await pool.getConnection();
      try {
        await d.beginTransaction();
        assert(
          !(await mem.current(d, (await mem.snapshot()).revision, [
            { expiresAt: '2000-01-01T00:00:00.000Z' } as never,
          ])),
        );
        await d.rollback();
      } finally {
        d.release();
      }
    } finally {
      release?.();
      await pool.execute('DELETE FROM conversations WHERE relationship_id IN (?,?)', [
        relationship,
        foreign,
      ]);
      await pool.execute('DELETE FROM budget_periods WHERE user_id=?', [user]);
      await pool.execute('DELETE FROM relationships WHERE id IN (?,?)', [relationship, foreign]);
      await pool.execute('DELETE FROM characters WHERE id IN (?,?)', [character, foreignCharacter]);
      await pool.execute('DELETE FROM users WHERE id=?', [user]);
      await app.close();
    }
  },
);
