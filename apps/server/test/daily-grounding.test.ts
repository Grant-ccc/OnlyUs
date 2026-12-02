import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DEFAULT_DAILY_SCHEDULE, type DailyEvent, type DailySnapshot } from '@bys/shared';
import { currentFacts, groundCurrentReply } from '../src/daily-grounding.js';
import { currentDailyState, makeDailyPlan, refreshMomentStyle } from '../src/daily-plan.js';
import { context } from '../src/ai-provider.js';
const now = new Date('2026-12-01T10:30:00+08:00');
const settings = { version: 1, nextItem: null, schedule: DEFAULT_DAILY_SCHEDULE };
function event(title: string, time: string, kind: DailyEvent['kind'] = 'outing'): DailyEvent {
  return {
    id: randomUUID(),
    day: '2026-12-01',
    kind,
    title,
    text: '一瞬间的合成感受。',
    occurredAt: new Date(`2026-12-01T${time}:00+08:00`).toISOString(),
    item: null,
    reaction: null,
    detail: true,
  };
}
function snapshot(events: DailyEvent[], at = now): DailySnapshot {
  return {
    serverTime: at.toISOString(),
    today: '2026-12-01',
    day: '2026-12-01',
    settings,
    events,
    days: ['2026-12-01'],
    nextOutingDay: '2026-12-02',
    current: currentDailyState(
      { events, schedule: settings.schedule, item: null },
      '2026-12-01',
      at,
    ),
  };
}
test('latest detailed activity outranks an old cafe visit, chat history and future events', () => {
  const cafe = event('走进木窗咖啡馆', '09:00'),
    meeting = event('开会', '10:00', 'work'),
    future = event('走进青禾书店', '11:00');
  const daily = snapshot([cafe, meeting, future]);
  assert.equal(daily.current.label, '开会');
  const facts = currentFacts(daily, now);
  assert.equal(facts.activity, '开会');
  assert.equal(facts.location, null);
  assert.equal(facts.latestEvent?.id, meeting.id);
  const prompt = context(
    [
      { role: 'assistant', content: '我在咖啡店喝咖啡。' },
      { role: 'user', content: '你现在在干嘛？' },
    ],
    now,
    daily,
  )[0]!.content;
  assert(prompt.includes('"activity":"开会"'));
  assert(prompt.includes('"title":"开会"'));
  assert(!prompt.includes(future.title));
  assert.equal(groundCurrentReply('你在干嘛？', '在咖啡店喝咖啡。', daily), '在开会。');
  assert.equal(groundCurrentReply('你在哪里？', '我在木窗咖啡馆。', daily), '在开会。');
  assert.equal(
    groundCurrentReply('你在干嘛？', '在开会，等结束后再去咖啡馆。', daily),
    '在开会，等结束后再去咖啡馆。',
  );
});
test('leaving a shop and returning home clear its current location; historical day is not today', () => {
  const cafe = event('走进木窗咖啡馆', '09:00'),
    leave = event('离开木窗咖啡馆', '09:30'),
    home = event('回到家', '10:00');
  assert.equal(currentFacts(snapshot([cafe, leave]), now).location, null);
  const daily = snapshot([cafe, leave, home]);
  assert.equal(daily.current.label, '在家');
  assert.equal(currentFacts(daily, now).location, '家里');
  assert.equal(groundCurrentReply('你在哪里？', '在咖啡馆坐着。', daily), '在家里。');
  assert.equal(groundCurrentReply('你刚才在哪里？', '刚才在咖啡馆。', daily), '刚才在咖啡馆。');
  const historical = { ...daily, day: '2026-11-30' };
  assert.equal(currentFacts(historical, now).latestEvent, null);
});
test('an actual current cafe visit stays valid and harmless conversation is not replaced', () => {
  const daily = snapshot([event('走进木窗咖啡馆', '10:00')]);
  assert.equal(
    groundCurrentReply('你在哪？', '在木窗咖啡馆，喝口咖啡。', daily),
    '在木窗咖啡馆，喝口咖啡。',
  );
  assert.equal(groundCurrentReply('你在干嘛？', '在开会。', daily), '在木窗咖啡馆。');
  assert.equal(groundCurrentReply('明天想喝什么？', '明天去咖啡馆。', daily), '明天去咖啡馆。');
});
test('new moments are short observations; upgrading a saved plan only changes unpublished text', () => {
  const plan = makeDailyPlan('2026-12-01', settings);
  assert.equal(plan.momentVersion, 1);
  assert(
    plan.events.every(
      (e) => e.text.length <= 30 && !/[?？]|下次可以做给你|今晚没有别的安排|明天见/.test(e.text),
    ),
  );
  const before = structuredClone(plan),
    cut = Date.parse(plan.events[3]!.occurredAt);
  for (const e of plan.events) e.text = '旧版已经存下的正文。';
  const old = structuredClone(plan);
  refreshMomentStyle(plan, cut);
  assert.deepEqual(
    plan.events.filter((e) => Date.parse(e.occurredAt) <= cut),
    old.events.filter((e) => Date.parse(e.occurredAt) <= cut),
  );
  assert.deepEqual(
    plan.events.map((e) => [e.id, e.title, e.occurredAt, e.item]),
    before.events.map((e) => [e.id, e.title, e.occurredAt, e.item]),
  );
  assert(
    plan.events
      .filter((e) => Date.parse(e.occurredAt) > cut)
      .every((e) => e.text !== '旧版已经存下的正文。'),
  );
});
