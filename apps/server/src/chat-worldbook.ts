import { readFileSync, statSync } from 'node:fs';
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { z } from 'zod';
import { projectRoot } from './config.js';
import type { ReplyAvailability } from './chat-timing.js';

const Match = z
  .object({
    keywords: z.array(z.string().trim().min(1).max(40)).min(1).max(24).optional(),
    availability: z.enum(['free', 'busy', 'away', 'sleep']).optional(),
  })
  .strict()
  .refine((match) => match.keywords || match.availability);
const Worldbook = z
  .object({
    version: z.literal(1),
    core: z.string().trim().min(1).max(1200),
    entries: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
            match: Match,
            content: z.string().trim().min(1).max(700),
          })
          .strict(),
      )
      .max(16),
  })
  .strict()
  .refine((book) => new Set(book.entries.map((entry) => entry.id)).size === book.entries.length);
export type ChatWorldbook = z.infer<typeof Worldbook>;

export class ChatWorldbookError extends Error {
  constructor(public code: 'MISSING' | 'INVALID') {
    super(
      code === 'MISSING'
        ? 'Private chat worldbook is missing.'
        : 'Private chat worldbook is invalid.',
    );
  }
}

// Owner-supplied material stays local. Errors never include its contents.
export function loadChatWorldbook(path: string): ChatWorldbook {
  try {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size > 32 * 1024) throw new ChatWorldbookError('INVALID');
    const bytes = readFileSync(path);
    if (!isUtf8(bytes)) throw new ChatWorldbookError('INVALID');
    const parsed = Worldbook.safeParse(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')));
    if (!parsed.success) throw new ChatWorldbookError('INVALID');
    return parsed.data;
  } catch (error) {
    if (error instanceof ChatWorldbookError) throw error;
    throw new ChatWorldbookError(
      (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'MISSING' : 'INVALID',
    );
  }
}

let book: ChatWorldbook | undefined;
try {
  book = loadChatWorldbook(
    resolve(projectRoot, process.env.CHAT_WORLDBOOK_PATH || '.local/character/chat-worldbook.json'),
  );
} catch (error) {
  // A checkout without private rules retains the existing chat behavior.
  if (!(error instanceof ChatWorldbookError) || error.code !== 'MISSING') throw error;
}
export const CHAT_WORLDBOOK = book;
export const CHAT_WORLDBOOK_VERSION = book
  ? `chat-worldbook-${createHash('sha256').update(JSON.stringify(book)).digest('hex').slice(0, 12)}`
  : 'not-configured';

export function selectChatWorldbook(
  source: ChatWorldbook | undefined,
  activeUserTexts: readonly string[],
  availability?: ReplyAvailability,
): { ids: string[]; text: string } {
  if (!source) return { ids: [], text: '' };
  // Only this read batch can activate topic entries, never old turns or recursive entries.
  const input = activeUserTexts.slice(-2).join('\n').slice(-4000).normalize('NFKC').toLowerCase();
  const selected = source.entries
    .filter((entry) => {
      const match = entry.match;
      return (
        (!match.availability || match.availability === availability) &&
        (!match.keywords ||
          match.keywords.some((key) => input.includes(key.normalize('NFKC').toLowerCase())))
      );
    })
    .slice(0, 2);
  return {
    ids: selected.map((entry) => entry.id),
    text: [source.core, ...selected.map((entry) => entry.content)].join('\n'),
  };
}
