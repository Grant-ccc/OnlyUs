import { z } from 'zod';
export const MemoryKindSchema = z.enum(['preference', 'ongoing', 'promise']);
export const MemoryInputSchema = z
  .object({
    requestId: z.uuid().optional(),
    kind: MemoryKindSchema,
    text: z.string().trim().min(1).max(300),
    expiresAt: z.iso.datetime().nullable(),
    sourceLabel: z
      .enum(['手动记录', '手账留言', '共同约定', '约定心得', '我的打卡'])
      .default('手动记录'),
  })
  .strict();
export const MemoryEditSchema = z
  .object({
    version: z.number().int().positive(),
    kind: MemoryKindSchema,
    text: z.string().trim().min(1).max(300),
    expiresAt: z.iso.datetime().nullable(),
    state: z.enum(['active', 'resolved']),
  })
  .strict();
export const MemorySchema = z.object({
  id: z.uuid(),
  kind: MemoryKindSchema,
  state: z.enum(['pending', 'active', 'resolved']),
  text: z.string(),
  sourceLabel: z.string(),
  expiresAt: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime().optional(),
});
export const MemoryListSchema = z.object({ memories: z.array(MemorySchema) });
export type Memory = z.infer<typeof MemorySchema>;
export type MemoryInput = z.infer<typeof MemoryInputSchema>;
