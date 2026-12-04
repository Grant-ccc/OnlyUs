import { z } from 'zod';
import { cache, cached, ChatCacheSchema } from './local-cache';
export const ChatOverviewSchema = z.object({
  conversationId: z.string().optional(),
  unread: z.number(),
  unreadIds: z.array(z.string()).optional(),
  notifications: z
    .array(z.object({ id: z.string(), conversationId: z.string(), sequence: z.number() }))
    .optional(),
  receipts: z.record(z.string(), z.string()),
});
const CursorSchema = z.record(z.string(), z.number());
export function acknowledgeChatMessages(
  messages: { id: string; conversationId: string; sequence: number }[],
) {
  const cursors = cached('chat-notification-cursors', CursorSchema) ?? {};
  for (const m of messages)
    cursors[m.conversationId] = Math.max(cursors[m.conversationId] ?? 0, m.sequence);
  cache('chat-notification-cursors', cursors);
  window.dispatchEvent(new Event('bys:chat-read'));
}
export function chatHasNotification(overview: z.infer<typeof ChatOverviewSchema> | null): boolean {
  if (!overview) return false;
  const reads = new Set(cached('chat-read-ids', z.array(z.string())) ?? []);
  const cursors = cached('chat-notification-cursors', CursorSchema) ?? {};
  const active = overview.conversationId ?? cached('chat', ChatCacheSchema)?.conversationId;
  if (overview.notifications)
    return overview.notifications.some(
      (m) =>
        (!active || m.conversationId === active) &&
        !overview.receipts[m.id] &&
        !reads.has(m.id) &&
        m.sequence > (cursors[m.conversationId] ?? 0),
    );
  return overview.unreadIds
    ? overview.unreadIds.some((id) => !overview.receipts[id] && !reads.has(id))
    : overview.unread > 0;
}
