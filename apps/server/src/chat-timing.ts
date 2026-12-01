export function replyDelay(kind: string, random = Math.random): number {
  const [min, max] =
    kind === 'sleep'
      ? [180, 300]
      : ['work', 'afternoon'].includes(kind)
        ? [60, 150]
        : kind === 'outing'
          ? [30, 90]
          : [12, 35];
  return Math.round((min! + random() * (max! - min!)) * 1000);
}
export function sessionEnded(createdAt: Date, readAt: Date | null, now = new Date()): boolean {
  return !!readAt && now.getTime() - Math.max(createdAt.getTime(), readAt.getTime()) >= 600000;
}
