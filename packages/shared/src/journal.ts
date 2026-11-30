import { z } from 'zod';
import { DailySnapshotSchema } from './daily.js';

export const AvatarThemeSchema = z.enum(['forest', 'break', 'winter', 'summer', 'ears']);
const text = z.string().trim().min(1).max(300);
export const JournalCommandSchema = z
  .object({
    requestId: z.uuid(),
    version: z.number().int().positive(),
    action: z.discriminatedUnion('type', [
      z.object({ type: z.literal('avatar'), theme: AvatarThemeSchema }).strict(),
      z
        .object({ type: z.literal('post'), text, mood: z.number().int().min(0).max(11).optional() })
        .strict(),
      z.object({ type: z.literal('reply'), eventId: z.uuid(), text }).strict(),
      z.object({ type: z.literal('habit-add'), name: z.string().trim().min(1).max(12) }).strict(),
      z.object({ type: z.literal('habit-remove'), id: z.uuid() }).strict(),
      z.object({ type: z.literal('habit-check'), id: z.uuid() }).strict(),
      z.object({ type: z.literal('memo-add'), text }).strict(),
      z.object({ type: z.literal('memo-check'), id: z.uuid(), done: z.boolean() }).strict(),
    ]),
  })
  .strict();
export type JournalCommand = z.infer<typeof JournalCommandSchema>;
export type JournalAction = JournalCommand['action'];
export const JournalStateSchema = z.object({
  avatar: AvatarThemeSchema,
  posts: z.array(
    z.object({
      id: z.uuid(),
      text,
      mood: z.number().int().min(0).max(11).optional(),
      createdAt: z.iso.datetime(),
      day: z.iso.date(),
    }),
  ),
  replies: z.record(z.uuid(), z.object({ text, createdAt: z.iso.datetime() })),
  habits: z.array(z.object({ id: z.uuid(), name: z.string().min(1).max(12) })),
  checks: z.array(
    z.object({
      id: z.uuid(),
      habitId: z.uuid(),
      name: z.string(),
      day: z.iso.date(),
      createdAt: z.iso.datetime(),
    }),
  ),
  memos: z.array(z.object({ id: z.uuid(), text, done: z.boolean(), createdAt: z.iso.datetime() })),
});
export type JournalState = z.infer<typeof JournalStateSchema>;
export const JournalSnapshotSchema = z.object({
  version: z.number().int().positive(),
  state: JournalStateSchema,
  daily: DailySnapshotSchema,
  published: z.array(
    z.object({ id: z.uuid(), day: z.iso.date(), text: z.string(), createdAt: z.iso.datetime() }),
  ),
});
export type JournalSnapshot = z.infer<typeof JournalSnapshotSchema>;
