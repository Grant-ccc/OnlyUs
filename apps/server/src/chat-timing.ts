export type ReplyAvailability = 'free' | 'busy' | 'away' | 'sleep';
export function replyAvailability(kind: string, label = ''): ReplyAvailability {
  if (kind === 'sleep') return 'sleep';
  if (/空闲|有空|间隙|休息|在家|店里停留|咖啡馆|咖啡店|书店|晚餐之后/.test(label)) return 'free';
  if (['work', 'afternoon'].includes(kind) || /忙碌|忙着|开会|会议|文件|资料/.test(label))
    return 'busy';
  return kind === 'outing' ? 'away' : 'free';
}
export function replyDelay(kind: string, random = Math.random, label = ''): number {
  const availability = replyAvailability(kind, label);
  const [min, max] =
    availability === 'sleep'
      ? [180, 300]
      : availability === 'busy'
        ? [8 * 60, 30 * 60]
        : availability === 'away'
          ? [8, 25]
          : [0, 60];
  return Math.round((min! + random() * (max! - min!)) * 1000);
}
export function readBatchGap(kind: string, random = Math.random, label = ''): number {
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
