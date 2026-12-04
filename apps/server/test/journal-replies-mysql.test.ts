import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { MysqlChatStore } from '../src/store.js';
import { MysqlDailyCompanion } from '../src/daily.js';
import { MysqlJournal } from '../src/journal.js';
import { MysqlJournalReplies } from '../src/journal-replies.js';
import { AiError, type AiProvider } from '../src/ai-provider.js';
import { CHARACTER_PROMPT } from '../src/character.js';
import { MysqlMemories } from '../src/memories.js';

test(
  'journal AI: durable 30–90s queue, one contextual response across workers, budget and uncertain-call protection',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore(),
      user = randomUUID(),
      character = randomUUID(),
      relationship = randomUUID();
    let instant = new Date('2026-11-30T20:30:00+08:00'),
      calls = 0,
      reject = false;
    const config = {
      key: 'synthetic-not-a-key',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-flash',
      monthlyLimit: 20,
    };
    const provider: AiProvider = {
      async complete(turns) {
        calls++;
        assert(turns[0]!.content.startsWith(CHARACTER_PROMPT));
        assert(turns[0]!.content.includes('合成偏好记忆：不喜欢太甜'));
        assert(!turns[0]!.content.includes('Synthetic chat behavior fixture'));
        assert(turns.at(-1)!.content.includes('手账'));
        await new Promise((r) => setTimeout(r, 20));
        if (reject) throw new AiError('AI_UNCERTAIN', 'synthetic');
        return {
          text: '甜的吃多了，先喝点温水。下次给你少放一点糖。',
          promptTokens: 100,
          completionTokens: 30,
        };
      },
    };
    try {
      await store.pool.execute('INSERT INTO users (id,display_name) VALUES (?,?)', [
        user,
        '合成动态用户',
      ]);
      await store.pool.execute('INSERT INTO characters (id,name) VALUES (?,?)', [
        character,
        '合成角色',
      ]);
      await store.pool.execute(
        "INSERT INTO relationships (id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
        [relationship, user, character],
      );
      const daily = new MysqlDailyCompanion(store.pool, relationship, () => instant),
        journal = new MysqlJournal(store.pool, daily, relationship, () => instant);
      await new MysqlMemories(store.pool, relationship, () => instant).create({
        kind: 'preference',
        text: '合成偏好记忆：不喜欢太甜',
        expiresAt: null,
        sourceLabel: '手动记录',
      });
      const worker = () =>
        new MysqlJournalReplies(
          store.pool,
          daily,
          config,
          provider,
          relationship,
          user,
          () => instant,
        );
      const post = async () => {
        const d = await journal.read();
        await journal.act({
          version: d.version,
          requestId: randomUUID(),
          action: { type: 'post', text: '今天吃了蛋糕，有点腻。' },
        });
        return (await journal.read()).state.posts[0]!;
      };
      const first = await post();
      await journal.markRead([], [first.id]);
      assert(
        !(await journal.read()).replyReadIds.includes(first.id),
        'viewing the original post cannot pre-read a future reply',
      );
      const [jobs] = await store.pool.execute<RowDataPacket[]>(
        'SELECT due_at FROM journal_reply_jobs WHERE post_id=?',
        [first.id],
      );
      const delay = new Date(jobs[0]!.due_at).getTime() - instant.getTime();
      assert(delay >= 30000 && delay <= 90000);
      instant = new Date(instant.getTime() + 29000);
      await worker().advance();
      assert.equal(calls, 0);
      instant = new Date(instant.getTime() + 62000);
      await Promise.all([worker().advance(), worker().advance()]);
      assert.equal(calls, 1);
      const restarted = await new MysqlJournal(
        store.pool,
        daily,
        relationship,
        () => instant,
      ).read();
      assert.equal(
        restarted.state.posts[0]!.characterReply!.text,
        '甜的吃多了，先喝点温水。下次给你少放一点糖。',
      );
      assert.equal(restarted.state.posts[0]!.replyStatus, 'succeeded');
      assert(!restarted.replyReadIds.includes(first.id));
      const replyVersion = restarted.version;
      await journal.markRead([], [first.id, randomUUID()]);
      const replySeen = await new MysqlJournal(
        store.pool,
        daily,
        relationship,
        () => instant,
      ).read();
      assert(replySeen.replyReadIds.includes(first.id));
      assert.equal(replySeen.replyReadIds.length, 1);
      assert.equal(
        replySeen.version,
        replyVersion,
        'notification reads do not conflict with journal writes',
      );
      await worker().advance();
      assert.equal(calls, 1);
      reject = true;
      const second = await post();
      instant = new Date(instant.getTime() + 91000);
      await worker().advance();
      await worker().advance();
      assert.equal(calls, 2);
      assert.equal(
        (await journal.read()).state.posts.find((p) => p.id === second.id)!.replyStatus,
        'uncertain',
      );
      const third = await post();
      instant = new Date(instant.getTime() + 91000);
      await new MysqlJournalReplies(
        store.pool,
        daily,
        { ...config, monthlyLimit: 0.000001 },
        provider,
        relationship,
        user,
        () => instant,
      ).advance();
      assert.equal(calls, 2);
      assert.equal(
        (await journal.read()).state.posts.find((p) => p.id === third.id)!.replyStatus,
        'failed',
      );
      const fourth = await post();
      await store.pool.execute("UPDATE journal_reply_jobs SET state='running' WHERE post_id=?", [
        fourth.id,
      ]);
      instant = new Date(instant.getTime() + 91000);
      await worker().advance();
      assert.equal(calls, 2);
      assert.equal(
        (await journal.read()).state.posts.find((p) => p.id === fourth.id)!.replyStatus,
        'uncertain',
      );
      const [budget] = await store.pool.execute<RowDataPacket[]>(
        'SELECT spent_amount,reserved_amount FROM budget_periods WHERE user_id=?',
        [user],
      );
      assert(Number(budget[0]!.spent_amount) > 0);
      assert.equal(Number(budget[0]!.reserved_amount), 0);
    } finally {
      for (const table of [
        'journal_reply_jobs',
        'journal_requests',
        'journal_states',
        'daily_events',
        'daily_days',
        'daily_settings',
      ])
        await store.pool.execute(`DELETE FROM ${table} WHERE relationship_id=?`, [relationship]);
      await store.pool.execute('DELETE FROM budget_periods WHERE user_id=?', [user]);
      await store.pool.execute('DELETE FROM relationships WHERE id=?', [relationship]);
      await store.pool.execute('DELETE FROM characters WHERE id=?', [character]);
      await store.pool.execute('DELETE FROM users WHERE id=?', [user]);
      await store.close();
    }
  },
);
