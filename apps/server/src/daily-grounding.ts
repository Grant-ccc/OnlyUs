import type { DailyEvent, DailySnapshot } from '@bys/shared';
import { replyAvailability } from './chat-timing.js';

export function activityLabel(event: DailyEvent | undefined, fallback: string): string {
  if (!event?.detail) return fallback;
  if (event.title === '结束一场会议') return '整理会议记录';
  if (event.title.startsWith('走进')) return `在${event.title.slice(2)}`;
  if (event.title.startsWith('离开')) return '回家路上';
  if (event.title === '回到家') return '在家';
  return event.title;
}

export function currentFacts(daily: DailySnapshot, now = new Date()) {
  const asOf = Math.min(now.getTime(), Date.parse(daily.serverTime) || now.getTime());
  const events =
    daily.day === daily.today || daily.day === undefined
      ? daily.events
          .filter((e) => e.day === daily.today && Date.parse(e.occurredAt) <= asOf)
          .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
      : [];
  let location: string | null = null;
  for (const e of events) {
    if (e.title.startsWith('在家')) {
      location = '家里';
      continue;
    }
    if (e.kind !== 'outing') location = e.kind === 'wake' || e.kind === 'dinner' ? '厨房' : null;
    else if (e.title.startsWith('走进')) location = e.title.slice(2);
    else if (e.title.startsWith('离开') || e.title === '出门走走') location = null;
    else if (e.title === '回到家') location = '家里';
  }
  const latest = events.at(-1);
  return {
    activity: daily.current.label,
    kind: daily.current.kind,
    since: daily.current.since,
    location,
    latestEvent: latest
      ? { id: latest.id, time: latest.occurredAt, title: latest.title, text: latest.text }
      : null,
    asOf: new Date(asOf).toISOString(),
  };
}

// A narrow last check for explicit present-state questions. Normal conversation,
// memories, plans and subjective remarks remain the model's wording.
export function groundCurrentReply(question: string, text: string, daily?: DailySnapshot): string {
  if (
    !daily ||
    /假设|假如|如果|昨天|上次|以前|刚才/.test(question) ||
    !/在干[嘛吗]|在做什么|忙什么|忙啥|干什么|在哪|在哪里|什么地方|开完会|还在.*会|在开会|喝咖啡/.test(
      question,
    )
  )
    return text;
  const facts = currentFacts(daily);
  const evidence = facts.activity + ' ' + (facts.latestEvent?.title ?? '');
  const meeting = /开会|会议中|参加会议/.test(evidence) && !/结束|核对|安排|会后/.test(evidence);
  const work = meeting || replyAvailability(daily.current.kind, facts.activity) === 'busy';
  const clauses = text
    .split(/[，。！？\n]/)
    .filter(
      (s) =>
        !/刚才|之前|上次|昨天|明天|待会|等会|一会儿再|结束后|会后|打算|准备去|想去|不是|没在|不在|不去|没有在|等.*结束/.test(
          s,
        ),
    );
  const coffee = clauses.some((s) =>
    /(?:在|坐在|到了).{0,16}(?:咖啡店|咖啡馆)|(?:咖啡店|咖啡馆).{0,8}(?:喝|坐)/.test(s),
  );
  const claimedMeeting = clauses.some((s) => /在开会|会议还没结束|会议中|开着会/.test(s));
  const place = clauses
    .map(
      (s) => s.match(/(?:在|坐在|到了)([^，。！？\n]{0,16}(?:咖啡馆|咖啡店|书店|花店|小铺))/)?.[1],
    )
    .find(Boolean);
  const conflict =
    (coffee && (work || !/咖啡/.test(facts.location ?? ''))) ||
    (claimedMeeting && !meeting) ||
    (place && !facts.location?.includes(place));
  if (!conflict) return text;
  if (meeting) return '在开会。';
  if (work)
    return facts.activity === '整理会议记录' ? '刚结束会议，在整理记录。' : '在处理手边的工作。';
  if (facts.location) return `在${facts.location}。`;
  if (facts.activity === '回家路上') return '在回家的路上。';
  if (daily.current.kind === 'sleep' || daily.current.kind === 'rest') return '在休息。';
  return `${facts.activity}。`;
}
