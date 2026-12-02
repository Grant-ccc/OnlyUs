export type ReplyAvailability = 'free' | 'busy' | 'away' | 'sleep';
export type ReplyPace = ReplyAvailability | 'chatting';
export function liveExchange(lastReply: Date | undefined, sentAt: Date): boolean {
  if (!lastReply) return false;
  const elapsed = sentAt.getTime() - lastReply.getTime();
  return elapsed >= 0 && elapsed <= 2 * 60 * 1000;
}
export function replyAvailability(kind: string, label = ''): ReplyAvailability {
  if (kind === 'sleep') return 'sleep';
  if (/空闲|有空|间隙|休息|在家|店里停留|咖啡馆|咖啡店|书店|晚餐之后/.test(label)) return 'free';
  if (['work', 'afternoon'].includes(kind) || /忙碌|忙着|开会|会议|文件|资料/.test(label))
    return 'busy';
  return kind === 'outing' ? 'away' : 'free';
}
export function replyPace(kind: string, label = '', live = false): ReplyPace {
  const availability = replyAvailability(kind, label);
  return live && availability !== 'sleep' ? 'chatting' : availability;
}
export function replyDelay(kind: string, random = Math.random, label = '', live = false): number {
  const pace = replyPace(kind, label, live);
  const sample = random();
  // Most idle first contacts are quick; a small tail keeps the occasional longer pause.
  if (pace === 'free')
    return Math.round(
      (sample < 0.85 ? 2 + (sample / 0.85) * 8 : 10 + ((sample - 0.85) / 0.15) * 50) * 1000,
    );
  const [min, max] =
    pace === 'sleep'
      ? [180, 300]
      : pace === 'chatting'
        ? [2, 10]
        : pace === 'busy'
          ? [8 * 60, 30 * 60]
          : [8, 25];
  return Math.round((min! + sample * (max! - min!)) * 1000);
}
export function readBatchGap(kind: string, random = Math.random, label = '', live = false): number {
  if (replyPace(kind, label, live) === 'chatting') return replyDelay(kind, random, label, true);
  const availability = replyAvailability(kind, label);
  const [min, max] =
    availability === 'busy'
      ? [8, 18]
      : availability === 'sleep'
        ? [30, 60]
        : availability === 'away'
          ? [3, 7]
          : [1.2, 2.5];
  return Math.round((min! + random() * (max! - min!)) * 1000);
}
export function sessionEnded(createdAt: Date, readAt: Date | null, now = new Date()): boolean {
  return !!readAt && now.getTime() - Math.max(createdAt.getTime(), readAt.getTime()) >= 600000;
}
