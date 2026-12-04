import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DAILY_SCHEDULE } from '@bys/shared';
import { makeDailyPlan } from '../src/daily-plan.js';
import { refineShares } from '../src/daily-shares.js';
const settings = { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE };
test('share upgrades preserve history and facts, reject report fragments, and retain stable selections', () => {
  const plan = makeDailyPlan('2026-12-05', settings);
  for (const event of plan.events) event.moment = null;
  const lunch = plan.events.find((e) => e.kind === 'lunch')!;
  lunch.text = '给自己做了一份番茄意面。';
  lunch.moment = '番茄酱有点酸。';
  const dinner = plan.events.find((e) => e.kind === 'dinner')!;
  dinner.text = '煮了汤，准备吃晚餐。';
  dinner.moment = '锅里的汤还在冒热气。';
  const outing = plan.events.find((e) => e.kind === 'outing')!;
  outing.moment = '推门时，铃铛响了一下。';
  const past = structuredClone(plan.events.filter((e) => e.occurredAt <= lunch.occurredAt));
  const facts = plan.events.map(({ moment, shareTopic, ...fact }) => fact);
  refineShares(plan, Date.parse(lunch.occurredAt), [], () => 0);
  assert.deepEqual(
    plan.events.filter((e) => e.occurredAt <= lunch.occurredAt),
    past,
  );
  assert.deepEqual(
    plan.events.map(({ moment, shareTopic, ...fact }) => fact),
    facts,
  );
  assert.equal(outing.moment, null);
  assert(dinner.moment!.includes('晚饭煮了汤'));
  const saved = JSON.stringify(plan);
  assert.equal(
    refineShares(plan, -Infinity, [], () => {
      throw Error('must not reroll');
    }),
    false,
  );
  assert.equal(JSON.stringify(plan), saved);
});
test('recent topics suppress repeated subjects and exact captions, without inventing a replacement post', () => {
  const plan = makeDailyPlan('2026-12-05', settings);
  for (const event of plan.events) event.moment = null;
  const lunch = plan.events.find((e) => e.kind === 'lunch')!;
  lunch.text = '给自己做了一份番茄意面。';
  lunch.moment = '番茄酱有点酸。';
  refineShares(plan, -Infinity, [{ day: '2026-12-04', topic: 'pasta', text: '旧分享' }], () => 0);
  assert.equal(lunch.moment, null);
  assert(plan.events.every((e) => e.moment === null));
});
