import { z } from 'zod';
import { ConversationSchema, MessageSchema } from '@bys/shared';

// Web origin / Android app-private WebView storage. Never bundled or sent to GitHub.
const prefix = 'bys:cache:v1:';
export function cached<T>(name: string, schema: z.ZodType<T>): T | null {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(prefix + name) || 'null'));
  } catch {
    return null;
  }
}
export function cache(name: string, value: unknown) {
  try {
    localStorage.setItem(prefix + name, JSON.stringify(value));
  } catch {
    /* Cache is optional. */
  }
}
export function clearPrivateCache() {
  for (const key of Object.keys(localStorage))
    if (
      key.startsWith(prefix) ||
      key.startsWith('bys:outbox:') ||
      key === 'bys:journal-pending' ||
      key === 'bys:avatar-pair'
    )
      localStorage.removeItem(key);
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith('bys:outbox:')) sessionStorage.removeItem(key);
  window.dispatchEvent(new Event('bys:cache-cleared'));
}
export const ChatCacheSchema = z.object({
  conversations: z.array(ConversationSchema),
  conversationId: z.uuid(),
  messages: z.array(MessageSchema).max(10),
  receipts: z.record(z.string(), z.string()),
  hasMore: z.boolean(),
});
