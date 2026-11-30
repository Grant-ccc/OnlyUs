import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DAILY_SCHEDULE,
  DailyScheduleSchema,
  DailySettingsInputSchema,
  type DailySnapshot,
} from '@bys/shared';
import { atTime, currentDailyState, makeDailyPlan, shanghaiDay } from '../src/daily-plan.js';
import { context } from '../src/ai-provider.js';
import { buildApp } from '../src/app.js';
import type { ChatStore } from '../src/store.js';

const settings = { version: 1, nextItem: 'umbrella' as const, schedule: DEFAULT_DAILY_SCHEDULE };
const now = new Date('2026-11-29T04:20:00Z');
test('daily plan follows Shanghai boundaries; future events are not present state', () => {
  assert.equal(shanghaiDay(new Date('2026-11-28T16:00:00Z')), '2026-11-29');
  const plan = makeDailyPlan('2026-11-29', settings);
  assert.equal(currentDailyState(plan, '2026-11-29', now).kind, 'lunch');
  assert.equal(
    currentDailyState(plan, '2026-11-29', new Date('2026-11-29T23:59:00+08:00')).nextAt,
    atTime('2026-11-30', '07:30'),
  );
  assert.equal(
    currentDailyState(plan, '2026-11-29', new Date('2026-11-29T06:00:00+08:00')).kind,
    'sleep',
  );
  assert.equal(
    DailyScheduleSchema.safeParse({ ...DEFAULT_DAILY_SCHEDULE, lunch: '08:00' }).success,
    false,
  );
  assert.equal(
    DailyScheduleSchema.safeParse({ ...DEFAULT_DAILY_SCHEDULE, sleep: '25:00' }).success,
    false,
  );
  assert.equal(
    DailySettingsInputSchema.safeParse({ ...settings, nextItem: 'unknown' }).success,
    false,
  );
});
test('chat receives saved daily facts and reactions but excludes future events', () => {
  const plan = makeDailyPlan('2026-11-29', settings);
  const daily: DailySnapshot = {
    today: '2026-11-29',
    day: '2026-11-29',
    serverTime: now.toISOString(),
    settings,
    current: currentDailyState(plan, '2026-11-29', now),
    events: plan.events,
    days: ['2026-11-29'],
    nextOutingDay: '2026-11-29',
  };
  const lunch = plan.events.find((e) => e.kind === 'lunch' && !e.detail)!;
  const outing = plan.events.find((e) => e.kind === 'outing' && !e.detail)!;
  lunch.reaction = 'heart';
  const prompt = context([{ role: 'user', content: '午饭吃了什么' }], now, daily)[0]!.content;
  assert.ok(prompt.includes(lunch.text));
  assert.ok(prompt.includes('heart'));
  assert.ok(!prompt.includes(outing.text));
  assert.ok(!prompt.includes('本次可引用的角色日程与外出事件：无'));
});
test('daily endpoints reject invalid dates, items and reactions before touching the service', async () => {
  let reads = 0,
    writes = 0,
    bootstraps = 0;
  const store = {
    async bootstrap() {
      bootstraps++;
    },
    async close() {},
  } as unknown as ChatStore;
  const plan = makeDailyPlan('2026-11-29', settings);
  const snapshot: DailySnapshot = {
    serverTime: now.toISOString(),
    today: '2026-11-29',
    day: '2026-11-29',
    current: currentDailyState(plan, '2026-11-29', now),
    events: [],
    days: ['2026-11-29'],
    settings,
    nextOutingDay: '2026-11-29',
  };
  const app = buildApp(store, {
    dailyTimer: false,
    daily: {
      async advance() {},
      async read() {
        reads++;
        return snapshot;
      },
      async react() {
        writes++;
        return snapshot;
      },
      async configure() {
        writes++;
        return snapshot;
      },
    },
  });
  const headers = { host: '127.0.0.1:17401' };
  try {
    for (const day of ['2026-02-30', '2026-13-01', '2999-01-01', '../secret'])
      assert.equal(
        (await app.inject({ url: `/api/daily?day=${encodeURIComponent(day)}`, headers }))
          .statusCode,
        400,
      );
    assert.equal(
      (await app.inject({ url: '/api/daily', headers: { host: 'evil.test' } })).statusCode,
      403,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: '/api/daily/settings',
          headers,
          payload: { ...settings, nextItem: 'unknown' },
        })
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/api/daily/events/${plan.events[0]!.id}/reaction`,
          headers,
          payload: { reaction: 'bad' },
        })
      ).statusCode,
      400,
    );
    assert.equal(reads + writes + bootstraps, 0);
    assert.equal((await app.inject({ url: '/api/daily', headers })).statusCode, 200);
    assert.equal(reads, 1);
    assert.equal(
      (
        await app.inject({
          method: 'POST',
          url: `/api/daily/events/${plan.events[0]!.id}/reaction`,
          headers,
          payload: { reaction: 'heart' },
        })
      ).statusCode,
      200,
    );
    assert.equal(writes, 1);
  } finally {
    await app.close();
  }
});

test('fine daily route is ordered, bounded by the next slot and varies without rewriting a saved plan', () => {
  const plans = Array.from({ length: 12 }, () => makeDailyPlan('2026-11-30', settings));
  assert(plans.every((p) => p.events.filter((e) => !e.detail).length === 8));
  assert(plans.every((p) => p.events.filter((e) => e.detail).length >= 12));
  for (const p of plans) {
    assert.deepEqual(
      p.events.map((e) => e.occurredAt),
      [...p.events.map((e) => e.occurredAt)].sort(),
    );
    const trip = p.events.filter((e) => e.kind === 'outing' && e.detail);
    assert.match(trip[0]!.title, /走进/);
    assert.match(trip.at(-2)!.title, /离开/);
    assert.equal(trip.at(-1)!.title, '回到家');
    assert(
      trip.every(
        (e) =>
          e.occurredAt > atTime('2026-11-30', settings.schedule.outing) &&
          e.occurredAt < atTime('2026-11-30', settings.schedule.dinner),
      ),
    );
    assert.equal(trip[0]!.title.slice(2), trip.at(-2)!.title.slice(2));
    assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
  }
  assert(new Set(plans.map((p) => p.events.find((e) => e.detail)!.occurredAt)).size > 1);
});
