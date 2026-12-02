import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MysqlChatStore } from '../src/store.js';
import { MysqlDailyCompanion } from '../src/daily.js';
import { MysqlJournal } from '../src/journal.js';
import { buildApp } from '../src/app.js';
import type { JournalAction, JournalSnapshot } from '@bys/shared';

test(
  'journal survives restart, isolates owners, rejects duplicate replies and stale writes, and deduplicates uncertain retries',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore(),
      user = randomUUID(),
      character = randomUUID(),
      relationship = randomUUID();
    const now = new Date('2026-11-30T20:30:00+08:00');
    const daily = new MysqlDailyCompanion(store.pool, relationship, () => now);
    const journal = new MysqlJournal(store.pool, daily, relationship, () => now);
    try {
      await store.pool.execute('INSERT INTO users (id,display_name) VALUES (?,?)', [
        user,
        '合成手账测试',
      ]);
      await store.pool.execute('INSERT INTO characters (id,name) VALUES (?,?)', [
        character,
        '测试角色',
      ]);
      await store.pool.execute(
        "INSERT INTO relationships (id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
        [relationship, user, character],
      );
      let data = await journal.read();
      // Explicit synthetic sharing choices keep this interaction test deterministic.
      const [plans] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=?',
        [relationship],
      );
      const plan = typeof plans[0]!.plan === 'string' ? JSON.parse(plans[0]!.plan) : plans[0]!.plan;
      const sharedId = data.daily.events[0]!.id;
      for (const event of plan.events)
        event.moment = event.id === sharedId ? '合成的随手分享。' : null;
      await store.pool.execute('UPDATE daily_days SET plan=? WHERE relationship_id=?', [
        JSON.stringify(plan),
        relationship,
      ]);
      data = await journal.read();
      assert.equal(data.published.length, 1);
      assert.equal(data.published[0]!.text, '合成的随手分享。');
      assert(
        data.daily.events.length > data.published.length,
        'unshared facts remain in the activity stream',
      );
      assert.equal(data.state.posts.length, 0);
      assert.equal(data.state.memos.length, 0);
      assert.equal(data.state.habits.length, 3);
      const act = async (action: JournalAction) => {
        data = await journal.act({ version: data.version, requestId: randomUUID(), action });
        return data;
      };
      const request = {
        version: data.version,
        requestId: randomUUID(),
        action: { type: 'post' as const, text: '合成见闻' },
      };
      const repeated = await Promise.all(Array.from({ length: 6 }, () => journal.act(request)));
      data = await journal.read();
      assert.equal(data.state.posts.length, 1);
      assert.equal(repeated.length, 6);
      await assert.rejects(
        () => journal.act({ ...request, action: { type: 'post', text: '不同正文' } }),
        { code: 'REQUEST_CONFLICT' },
      );
      await assert.rejects(() => journal.act({ ...request, requestId: randomUUID() }), {
        code: 'REQUEST_CONFLICT',
      });
      await act({ type: 'post', text: '合成心情', mood: 0 });
      await assert.rejects(() => act({ type: 'post', text: '同日第二次', mood: 1 }), {
        code: 'REQUEST_CONFLICT',
      });
      await act({ type: 'habit-check', id: data.state.habits[0]!.id });
      await act({ type: 'habit-check', id: data.state.habits[0]!.id });
      assert.equal(data.state.checks.length, 1);
      await act({ type: 'habit-add', name: '阅读', icon: 'book' });
      assert.equal(data.state.habits.length, 4);
      await act({ type: 'memo-add', text: '合成约定', dueDate: '2026-12-10' });
      await act({ type: 'memo-check', id: data.state.memos[0]!.id, done: true });
      await act({ type: 'memo-reflection', id: data.state.memos[0]!.id, reflection: '合成心得' });
      await act({ type: 'avatar', theme: 'ears' });
      const event = data.published[0]!;
      const versionBeforeRead = data.version;
      await journal.markRead([event.id, randomUUID()]);
      const readSnapshot = await journal.read();
      assert(readSnapshot.readIds.includes(event.id));
      assert.equal(readSnapshot.version, versionBeforeRead);
      assert.equal(readSnapshot.readIds.length, 1);
      await act({ type: 'reply', eventId: event.id, text: '一次回复' });
      await assert.rejects(() => act({ type: 'reply', eventId: event.id, text: '第二次回复' }), {
        code: 'REQUEST_CONFLICT',
      });
      await assert.rejects(
        () => act({ type: 'reply', eventId: randomUUID(), text: '他人或未来内容' }),
        { code: 'NOT_FOUND' },
      );
      await daily.react(event.id, 'wow');
      await daily.configure({ ...data.daily.settings, nextItem: 'scarf' });
      const restarted = await new MysqlJournal(store.pool, daily, relationship, () => now).read();
      assert.equal(restarted.state.avatar, 'ears');
      assert.equal(restarted.state.memos[0]!.done, true);
      assert.equal(restarted.state.memos[0]!.dueDate, '2026-12-10');
      assert.equal(restarted.state.memos[0]!.reflection, '合成心得');
      assert.equal(restarted.state.memos[0]!.completedAt, now.toISOString());
      assert.equal(restarted.state.habits.find((h) => h.name === '阅读')!.icon, 'book');
      assert.equal(restarted.state.replies[event.id]!.text, '一次回复');
      assert(restarted.readIds.includes(event.id));
      assert.equal(restarted.daily.settings.nextItem, 'scarf');
      assert(restarted.published.every((p) => Date.parse(p.createdAt) <= now.getTime()));
      assert.equal(restarted.daily.events.find((e) => e.id === event.id)!.reaction, 'wow');
      const app = buildApp(Object.assign(Object.create(store), { close: async () => {} }), {
        daily,
        journal,
        dailyTimer: false,
      });
      const invalid = await app.inject({
        method: 'POST',
        url: '/api/journal',
        headers: { host: '127.0.0.1' },
        payload: {
          version: 1,
          requestId: randomUUID(),
          action: { type: 'post', text: 'x'.repeat(301) },
        },
      });
      assert.equal(invalid.statusCode, 400);
      const loaded = await app.inject({ url: '/api/journal', headers: { host: '127.0.0.1' } });
      assert.equal(loaded.statusCode, 200);
      assert.equal((loaded.json() as JournalSnapshot).state.avatar, 'ears');
      await app.close();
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
      await store.pool.execute('DELETE FROM relationships WHERE id=?', [relationship]);
      await store.pool.execute('DELETE FROM characters WHERE id=?', [character]);
      await store.pool.execute('DELETE FROM users WHERE id=?', [user]);
      await store.close();
    }
  },
);
