import { randomUUID } from 'node:crypto';
import type { DailyPlan } from './daily-plan.js';
type Event = DailyPlan['events'][number];
export type SmallThing = {
  sourceId: string;
  sourceDay: string;
  kind: 'flowers' | 'fruit';
  finished: boolean;
};

// Input contains only events that actually reached daily_events. Planned or
// missed-day purchases cannot silently become owned objects.
export function smallThingsFromHistory(events: Event[]): SmallThing[] {
  const finished = new Set(events.flatMap((e) => (e.followup ? [e.followup.sourceId] : [])));
  return events.flatMap((e) => {
    const kind =
      e.title === '把带回来的花插好'
        ? 'flowers'
        : e.title === '把带回来的橘子洗好'
          ? 'fruit'
          : undefined;
    return kind ? [{ sourceId: e.id, sourceDay: e.day, kind, finished: finished.has(e.id) }] : [];
  });
}
export function continueSmallThings(
  plan: DailyPlan,
  after: number,
  things: SmallThing[],
  random = Math.random,
) {
  if (plan.continuityVersion) return false;
  const day = plan.events[0]!.day;
  const candidates = things
    .filter((t) => {
      const age = (Date.parse(day) - Date.parse(t.sourceDay)) / 86400000;
      return (
        !t.finished &&
        age >= 1 &&
        age <= 3 &&
        !plan.events.some((e) => e.followup?.sourceId === t.sourceId)
      );
    })
    .sort((a, b) => b.sourceDay.localeCompare(a.sourceDay) || a.sourceId.localeCompare(b.sourceId));
  // A bounded, optional follow-up; no obligations, new outing or extra model call.
  const source = candidates[0];
  const rest = plan.events.find((e) => !e.detail && e.kind === 'rest');
  const sleep = plan.events.find((e) => !e.detail && e.kind === 'sleep');
  if (source && rest && sleep && random() < 0.65) {
    const time = Date.parse(rest.occurredAt) + 10 * 60000;
    if (
      time > after &&
      time < Date.parse(sleep.occurredAt) &&
      !plan.events.some((e) => Math.abs(Date.parse(e.occurredAt) - time) < 60000)
    ) {
      const flowers = source.kind === 'flowers';
      const moment = flowers
        ? '给前些天带回来的花换了水。留在桌边看着，还是觉得选得不错。'
        : '前些天买回来的橘子，今天把剩下的吃完了。甜度合适，下次还可以挑这一种。';
      plan.events.push({
        id: randomUUID(),
        day,
        kind: 'rest',
        title: flowers ? '给带回来的花换水' : '吃完带回来的橘子',
        text: flowers ? '给此前带回并插好的花换了水。' : '吃完此前买回、洗好后留下的橘子。',
        occurredAt: new Date(time).toISOString(),
        item: null,
        reaction: null,
        detail: true,
        followup: { sourceId: source.sourceId, sourceDay: source.sourceDay, kind: source.kind },
        moment: plan.events.some(
          (e) => e.moment && Math.abs(Date.parse(e.occurredAt) - time) < 45 * 60000,
        )
          ? null
          : moment,
      });
      plan.events.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    }
  }
  plan.continuityVersion = 1;
  return true;
}
