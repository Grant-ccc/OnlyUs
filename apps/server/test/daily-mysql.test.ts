import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { MysqlChatStore } from '../src/store.js';
import { MysqlDailyCompanion } from '../src/daily.js';

test(
  'MySQL daily life: concurrent ticks, pending item choice, reactions, restart and next-day settings',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const store = new MysqlChatStore();
    const user = randomUUID(),
      character = randomUUID(),
      relationship = randomUUID();
    const otherCharacter = randomUUID(),
      otherRelationship = randomUUID();
    let instant = new Date('2026-11-29T16:00:00+08:00');
    try {
      await store.pool.execute('INSERT INTO users (id,display_name) VALUES (?,?)', [
        user,
        '合成日常用户',
      ]);
      await store.pool.execute('INSERT INTO characters (id,name) VALUES (?,?)', [
        character,
        '合成角色',
      ]);
      await store.pool.execute(
        "INSERT INTO relationships (id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
        [relationship, user, character],
      );
      const daily = new MysqlDailyCompanion(store.pool, relationship, () => instant);
      const concurrent = await Promise.all(Array.from({ length: 4 }, () => daily.read()));
      assert.equal(concurrent[0]!.events.filter((e) => !e.detail).length, 4);
      assert.equal(new Set(concurrent.map((r) => r.events[0]!.id)).size, 1);
      assert.equal(concurrent[0]!.current.kind, 'afternoon');
      const before = concurrent[0]!;
      // Upgrade an old saved plan without rewriting its already published moments.
      await store.pool.execute(
        "UPDATE daily_days SET plan=JSON_REMOVE(plan,'$.momentVersion','$.lifeVersion') WHERE relationship_id=?",
        [relationship],
      );
      const upgraded = await daily.read();
      assert.deepEqual(upgraded.events, before.events);
      const [savedPlans] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=?',
        [relationship],
      );
      const savedPlan =
        typeof savedPlans[0]!.plan === 'string'
          ? JSON.parse(savedPlans[0]!.plan)
          : savedPlans[0]!.plan;
      assert.equal(savedPlan.momentVersion, 1);
      assert.equal(savedPlan.lifeVersion, 1);
      // Existing v1 plans upgrade only future sharing choices, once under the same lock.
      await store.pool.execute(
        "UPDATE daily_days SET plan=JSON_REMOVE(plan,'$.daytimeShareVersion') WHERE relationship_id=?",
        [relationship],
      );
      await Promise.all([daily.read(), daily.read()]);
      const [sharingPlans] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=?',
        [relationship],
      );
      const sharingPlan =
        typeof sharingPlans[0]!.plan === 'string'
          ? JSON.parse(sharingPlans[0]!.plan)
          : sharingPlans[0]!.plan;
      assert.equal(sharingPlan.daytimeShareVersion, 1);
      assert.deepEqual(
        sharingPlan.events.filter(
          (e: { occurredAt: string }) => Date.parse(e.occurredAt) <= instant.getTime(),
        ),
        savedPlan.events.filter(
          (e: { occurredAt: string }) => Date.parse(e.occurredAt) <= instant.getTime(),
        ),
      );
      await daily.read();
      const [stablePlans] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=?',
        [relationship],
      );
      assert.deepEqual(
        typeof stablePlans[0]!.plan === 'string'
          ? JSON.parse(stablePlans[0]!.plan)
          : stablePlans[0]!.plan,
        sharingPlan,
      );
      const selected = await daily.configure({ ...before.settings, nextItem: 'book' });
      await assert.rejects(() => daily.configure({ ...before.settings, nextItem: 'camera' }), {
        code: 'REQUEST_CONFLICT',
      });
      assert(selected.events.some((e) => e.detail));
      assert.equal(selected.events.filter((e) => !e.detail).length, 4);
      instant = new Date('2026-11-29T17:30:00+08:00');
      await Promise.all([daily.advance(), daily.advance(), daily.read()]);
      const out = await daily.read();
      const outing = out.events.find((e) => e.kind === 'outing')!;
      assert.equal(out.events.filter((e) => !e.detail).length, 5);
      assert.equal(outing.item, 'book');
      assert.match(outing.text, /书/);
      assert.equal(out.nextOutingDay, '2026-11-30');
      assert.equal(out.settings.nextItem, null, 'carried item is consumed exactly once');
      const routeBefore = out.events.map((e) => e.id);
      assert.deepEqual(
        (await daily.read()).events.map((e) => e.id),
        routeBefore,
      );
      const changed = await daily.configure({
        ...out.settings,
        nextItem: 'camera',
        schedule: { ...out.settings.schedule, work: '09:30' },
      });
      assert.deepEqual(changed.events, out.events);
      await daily.react(outing.id, 'heart');
      await daily.react(outing.id, 'heart');
      const reconnected = new MysqlDailyCompanion(store.pool, relationship, () => instant);
      assert.equal(
        (await reconnected.read()).events.find((e) => e.id === outing.id)!.reaction,
        'heart',
      );
      await reconnected.react(outing.id, null);
      assert.equal(
        (await reconnected.read()).events.find((e) => e.id === outing.id)!.reaction,
        null,
      );
      await store.pool.execute('INSERT INTO characters (id,name) VALUES (?,?)', [
        otherCharacter,
        '另一合成角色',
      ]);
      await store.pool.execute(
        "INSERT INTO relationships (id,user_id,character_id,settings) VALUES (?,?,?,'{}')",
        [otherRelationship, user, otherCharacter],
      );
      const foreign = new MysqlDailyCompanion(store.pool, otherRelationship, () => instant);
      await assert.rejects(() => foreign.react(outing.id, 'hug'), { code: 'NOT_FOUND' });
      await assert.rejects(() => daily.react(randomUUID(), 'hug'), { code: 'NOT_FOUND' });
      const [readingPlans] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=? AND day_key=?',
        [relationship, '2026-11-29'],
      );
      const readingPlan =
        typeof readingPlans[0]!.plan === 'string'
          ? JSON.parse(readingPlans[0]!.plan)
          : readingPlans[0]!.plan;
      // A saved late event becomes due during downtime before the next day is built.
      const late = readingPlan.events.at(-1);
      late.reading = { book: '合成延续书籍', page: 48 };
      await store.pool.execute(
        'UPDATE daily_days SET plan=? WHERE relationship_id=? AND day_key=?',
        [JSON.stringify(readingPlan), relationship, '2026-11-29'],
      );
      instant = new Date('2026-11-30T09:05:00+08:00');
      const tomorrow = await daily.read();
      assert.equal(tomorrow.current.kind, 'wake');
      assert.equal(tomorrow.settings.schedule.work, '09:30');
      assert.equal(tomorrow.settings.nextItem, 'camera');
      const [continued] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=? AND day_key=?',
        [relationship, '2026-11-30'],
      );
      const continuedPlan =
        typeof continued[0]!.plan === 'string'
          ? JSON.parse(continued[0]!.plan)
          : continued[0]!.plan;
      assert(
        continuedPlan.events
          .filter((e: { reading?: unknown }) => e.reading)
          .every(
            (e: { reading: { book: string; page: number } }) =>
              e.reading.book === '合成延续书籍' && e.reading.page > 48,
          ),
      );
      const yesterday = await daily.read('2026-11-29');
      assert.equal(yesterday.events.filter((e) => !e.detail).length, 8);
      assert.equal(yesterday.events.find((e) => e.kind === 'outing')!.item, 'book');
      assert.equal(
        yesterday.events.find((e) => e.kind === 'work')!.occurredAt,
        '2026-11-29T01:00:00.000Z',
      );
      assert.ok(!tomorrow.events.some((e) => Date.parse(e.occurredAt) > instant.getTime()));
      instant = new Date('2026-12-03T19:30:00+08:00');
      const afterDowntime = await daily.read();
      assert.deepEqual(afterDowntime.days, ['2026-12-03', '2026-11-30', '2026-11-29']);
      assert.equal(
        afterDowntime.events.find((e) => e.kind === 'outing')!.item,
        null,
        'the item used by a recovered older outing is not carried again',
      );
      assert.equal((await daily.read('2026-11-30')).events.filter((e) => !e.detail).length, 8);
      assert.equal(
        (await daily.read('2026-11-30')).events.find((e) => e.kind === 'outing')!.item,
        'camera',
      );
      instant = new Date('2026-12-05T10:00:00+08:00');
      await daily.read();
      const [weekends] = await store.pool.query<import('mysql2/promise').RowDataPacket[]>(
        'SELECT plan FROM daily_days WHERE relationship_id=? AND day_key=?',
        [relationship, '2026-12-05'],
      );
      const weekendPlan =
        typeof weekends[0]!.plan === 'string' ? JSON.parse(weekends[0]!.plan) : weekends[0]!.plan;
      assert(
        weekendPlan.events.some(
          (e: { reading?: { book: string; page: number } }) =>
            e.reading?.book === '合成延续书籍' && e.reading.page > 48,
        ),
      );
    } finally {
      for (const table of ['daily_events', 'daily_days', 'daily_settings'])
        await store.pool.execute(`DELETE FROM ${table} WHERE relationship_id IN (?,?)`, [
          relationship,
          otherRelationship,
        ]);
      await store.pool.execute('DELETE FROM relationships WHERE id IN (?,?)', [
        relationship,
        otherRelationship,
      ]);
      await store.pool.execute('DELETE FROM characters WHERE id IN (?,?)', [
        character,
        otherCharacter,
      ]);
      await store.pool.execute('DELETE FROM users WHERE id=?', [user]);
      await store.close();
    }
  },
);
