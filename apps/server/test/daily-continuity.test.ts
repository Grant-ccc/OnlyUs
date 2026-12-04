import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DAILY_SCHEDULE } from '@bys/shared';
import { makeDailyPlan } from '../src/daily-plan.js';
import { continueSmallThings, smallThingsFromHistory } from '../src/daily-continuity.js';
test('cross-day small things need a published source, run once and preserve existing events', () => {
  const plan = makeDailyPlan('2026-12-06', {
    version: 1,
    nextItem: null,
    schedule: DEFAULT_DAILY_SCHEDULE,
  });
  for (const event of plan.events) event.moment = null;
  const before = structuredClone(plan.events);
  const source = {
    sourceId: 'source-flower',
    sourceDay: '2026-12-05',
    kind: 'flowers' as const,
    finished: false,
  };
  continueSmallThings(plan, -Infinity, [source], () => 0);
  assert.equal(plan.events.length, before.length + 1);
  for (const event of before)
    assert.deepEqual(
      plan.events.find((e) => e.id === event.id),
      event,
    );
  const follow = plan.events.find((e) => e.followup)!;
  assert.equal(follow.followup!.sourceId, source.sourceId);
  assert(follow.text.includes('换了水'));
  const saved = JSON.stringify(plan);
  assert.equal(
    continueSmallThings(plan, -Infinity, [source], () => {
      throw Error('reroll');
    }),
    false,
  );
  assert.equal(JSON.stringify(plan), saved);
  const original = {
    ...before[0]!,
    id: source.sourceId,
    day: source.sourceDay,
    title: '把带回来的花插好',
  };
  assert.equal(smallThingsFromHistory([original, follow])[0]!.finished, true);
  for (const things of [
    [],
    [{ ...source, finished: true }],
    [{ ...source, sourceDay: '2026-11-01' }],
  ]) {
    const quiet = makeDailyPlan('2026-12-06', {
      version: 1,
      nextItem: null,
      schedule: DEFAULT_DAILY_SCHEDULE,
    });
    continueSmallThings(quiet, -Infinity, things, () => 0);
    assert(!quiet.events.some((e) => e.followup));
  }
});
test('late upgrades never insert a follow-up in the past or force a share', () => {
  const settings = { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE };
  const plan = makeDailyPlan('2026-12-06', settings);
  const before = structuredClone(plan.events);
  continueSmallThings(
    plan,
    Infinity,
    [{ sourceId: 'fruit', sourceDay: '2026-12-05', kind: 'fruit', finished: false }],
    () => 0,
  );
  assert.deepEqual(plan.events, before);
});
