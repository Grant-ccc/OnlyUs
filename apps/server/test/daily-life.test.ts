import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DAILY_SCHEDULE } from '@bys/shared';
import {
  makeLivingPlan,
  evolveDailyLife,
  updateLivingItem,
  publishedLifeMoment,
  improveDaytimeSharing,
} from '../src/daily-life.js';
import { makeDailyPlan, currentDailyState } from '../src/daily-plan.js';
import { replyAvailability } from '../src/chat-timing.js';
import { groundCurrentReply } from '../src/daily-grounding.js';
const settings = { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE };
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('daytime sharing gains opportunities once, preserves facts and past shares, and keeps spacing without a quota', () => {
  const plan = makeLivingPlan('2026-12-04', settings, {}, seeded(42));
  delete plan.daytimeShareVersion;
  for (const event of plan.events) event.moment = null;
  const cutoff = Date.parse('2026-12-04T10:00:00+08:00');
  const before = structuredClone(plan);
  assert.equal(
    improveDaytimeSharing(plan, cutoff, () => 0),
    true,
  );
  assert(plan.events.some((e) => e.moment && Date.parse(e.occurredAt) > cutoff));
  for (let i = 0; i < plan.events.length; i++) {
    const event = plan.events[i]!,
      old = before.events[i]!;
    assert.deepEqual({ ...event, moment: old.moment }, old, 'only the share choice may change');
    const hour = (new Date(event.occurredAt).getUTCHours() + 8) % 24;
    if (Date.parse(event.occurredAt) <= cutoff || hour >= 18 || hour < 7)
      assert.deepEqual(event, old, 'past and evening records are retained');
  }
  const selected = plan.events.filter((e) => e.moment);
  assert(
    selected.every(
      (e, i) =>
        !i || Date.parse(e.occurredAt) - Date.parse(selected[i - 1]!.occurredAt) >= 45 * 60000,
    ),
  );
  const saved = JSON.stringify(plan);
  assert.equal(
    improveDaytimeSharing(plan, cutoff, () => {
      throw new Error('must not reroll');
    }),
    false,
  );
  assert.equal(JSON.stringify(plan), saved);
  const quiet = structuredClone(before);
  improveDaytimeSharing(quiet, cutoff, () => 0.999);
  assert(
    quiet.events.every((e) => e.moment === null),
    'no compulsory post is added',
  );
});

test('living plans vary without quotas, keep anchors and realistic routes, and retain their saved choices', () => {
  const plans = Array.from({ length: 16 }, (_, i) =>
    makeLivingPlan('2026-12-02', settings, {}, seeded(i * 100003 + 1)),
  );
  assert(new Set(plans.map((p) => p.lifeRoute)).size >= 3);
  assert(new Set(plans.map((p) => p.events.map((e) => e.title).join('|'))).size >= 4);
  for (const plan of plans) {
    assert.equal(plan.events.filter((e) => !e.detail).length, 8);
    assert.deepEqual(
      plan.events.map((e) => e.occurredAt),
      plan.events.map((e) => e.occurredAt).sort(),
    );
    for (const e of plan.events.filter((e) => e.detail)) {
      const anchor = plan.events.find((p) => !p.detail && p.kind === e.kind)!;
      const next = plan.events.find((p) => !p.detail && p.occurredAt > anchor.occurredAt)!;
      assert(e.occurredAt > anchor.occurredAt && e.occurredAt < next.occurredAt);
    }
    const trip = plan.events.filter((e) => e.kind === 'outing' && e.detail);
    assert.equal(trip[0]!.title.slice(2), trip.at(-2)!.title.slice(2));
    assert.equal(trip.at(-1)!.title, '回到家');
    const selected = plan.events.filter((e) => e.moment);
    assert(selected.length < plan.events.length);
    assert(selected.every((e) => e.moment!.length <= 120));
    assert(
      selected.every(
        (e, i) =>
          !i || Date.parse(e.occurredAt) - Date.parse(selected[i - 1]!.occurredAt) >= 45 * 60000,
      ),
    );
    const saved = JSON.stringify(plan);
    evolveDailyLife(plan, -Infinity, {}, () => {
      throw new Error('Saved choices must not be redrawn');
    });
    assert.equal(JSON.stringify(plan), saved);
  }
  const quiet = makeLivingPlan('2026-12-02', settings, {}, () => 0.999);
  assert(
    quiet.events.every((e) => e.moment === null),
    'a day need not produce a share',
  );
});

test('old publications and an outing underway survive upgrades; changing carried items keeps the route', () => {
  const old = makeDailyPlan('2026-12-02', settings);
  const trip = old.events.filter((e) => e.kind === 'outing');
  const cut = Date.parse(trip[2]!.occurredAt);
  const past = structuredClone(old.events.filter((e) => Date.parse(e.occurredAt) <= cut));
  evolveDailyLife(old, cut, {}, seeded(9));
  assert.deepEqual(
    old.events.filter((e) => Date.parse(e.occurredAt) <= cut),
    past,
  );
  assert.deepEqual(
    old.events.filter((e) => e.kind === 'outing'),
    trip,
  );
  const plan = makeLivingPlan('2026-12-02', settings, {}, seeded(8));
  const snapshot = plan.events.map((e) => [e.id, e.title, e.occurredAt, e.moment]);
  plan.item = 'camera';
  updateLivingItem(plan, Date.parse('2026-12-02T12:00:00+08:00'));
  assert.deepEqual(
    plan.events.map((e) => [e.id, e.title, e.occurredAt]),
    snapshot.map((e) => e.slice(0, 3)),
  );
  assert(plan.events.filter((e) => e.kind === 'outing').every((e) => e.item === 'camera'));
  assert.match(plan.events.find((e) => e.kind === 'outing' && !e.detail)!.text, /相机/);
});

test('purchases precede their consequences, short outings do not invent shopping, and reading can continue', () => {
  const groceries = makeLivingPlan('2026-12-02', settings, {}, () => 0.7);
  const bought = groceries.events.find((e) => e.title === '买好晚餐用的蘑菇')!;
  const dinner = groceries.events.find((e) => e.kind === 'dinner' && !e.detail)!;
  assert(bought.occurredAt < dinner.occurredAt);
  assert.match(dinner.text, /买回来的蘑菇/);
  const short = makeLivingPlan(
    '2026-12-02',
    { ...settings, schedule: { ...settings.schedule, outing: '18:50' } },
    {},
    () => 0.7,
  );
  assert.equal(short.events.filter((e) => e.kind === 'outing' && e.detail).length, 0);
  assert(!short.events.find((e) => e.kind === 'dinner')!.text.includes('买回来的'));
  const weekend = makeLivingPlan(
    '2026-12-05',
    settings,
    { reading: { book: '合成随笔集', page: 24 } },
    seeded(4),
  );
  const readings = weekend.events.filter((e) => e.reading);
  assert(readings.length > 0);
  assert(readings.every((e) => e.reading!.book === '合成随笔集' && e.reading!.page > 24));
  const state = currentDailyState(weekend, '2026-12-05', new Date('2026-12-05T10:00:00+08:00'));
  assert.equal(replyAvailability(state.kind, state.label), 'free');
  assert.match(
    groundCurrentReply('你现在在干嘛', '在开会。', {
      today: '2026-12-05',
      day: '2026-12-05',
      serverTime: new Date('2026-12-05T10:00:00+08:00').toISOString(),
      current: state,
      settings,
      events: weekend.events,
      days: ['2026-12-05'],
      nextOutingDay: '2026-12-05',
    }),
    /^在家/,
  );
});

test('only selected moments publish while all events remain facts; legacy text stays readable', () => {
  const plan = makeLivingPlan('2026-12-02', settings, {}, seeded(1));
  for (const e of plan.events) assert.equal(publishedLifeMoment(plan, e), e.moment);
  const hidden = plan.events.find((e) => e.moment === null)!;
  assert.equal(publishedLifeMoment(plan, hidden), null);
  assert(plan.events.some((e) => e.id === hidden.id && e.text));
  assert.equal(publishedLifeMoment(undefined, hidden), hidden.text);
  const legacy = makeDailyPlan('2026-12-02', settings);
  assert.equal(publishedLifeMoment(legacy, legacy.events[0]!), legacy.events[0]!.text);
});
