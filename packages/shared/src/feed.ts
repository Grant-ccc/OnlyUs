import { z } from 'zod';

export const FEED_TEXT_MAX = 2000;

export const FeedTextSchema = z.string().trim().min(1).max(FEED_TEXT_MAX);
export const FeedPostCreateSchema = z
  .object({
    id: z.uuid(),
    text: FeedTextSchema,
  })
  .strict();

export const FeedAuthorSchema = z.enum(['user', 'character']);
export const FeedResponseStateSchema = z.enum([
  'queued',
  'claimed',
  'waiting',
  'running',
  'succeeded',
  'failed',
  'unknown',
  'invalidated',
]);

export const FeedPostSchema = z.object({
  id: z.uuid(),
  author: FeedAuthorSchema,
  text: z.string(),
  createdAt: z.iso.datetime(),
  version: z.number().int().positive(),
  responseState: FeedResponseStateSchema.nullable(),
});

export const FeedPageSchema = z.object({
  posts: z.array(FeedPostSchema),
  nextCursor: z.string().min(1).nullable(),
  hasMore: z.boolean(),
});

export const FeedPublishResultSchema = z.object({
  post: FeedPostSchema,
  duplicate: z.boolean(),
});

export const FeedListQuerySchema = z
  .object({
    cursor: z.string().min(1).max(512).optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export type FeedPostCreate = z.infer<typeof FeedPostCreateSchema>;
export type FeedPost = z.infer<typeof FeedPostSchema>;
export type FeedPage = z.infer<typeof FeedPageSchema>;
export type FeedPublishResult = z.infer<typeof FeedPublishResultSchema>;
