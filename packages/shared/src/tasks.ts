import { z } from 'zod';

export const TaskStateSchema = z.enum([
  'queued',
  'claimed',
  'waiting',
  'running',
  'succeeded',
  'failed',
  'unknown',
  'invalidated',
]);

const TaskCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9._:-]+$/);

export const TaskSourceSchema = z
  .object({
    type: TaskCodeSchema,
    id: z.uuid(),
    version: z.number().int().positive().max(4294967295),
  })
  .strict();

export const TaskEnqueueSchema = z
  .object({
    id: z.uuid(),
    kind: TaskCodeSchema,
    source: TaskSourceSchema,
    availableAt: z.iso.datetime().optional(),
    maxAttempts: z.number().int().min(1).max(4).default(2),
  })
  .strict();

export const TaskSnapshotSchema = z.object({
  relationshipId: z.uuid(),
  id: z.uuid(),
  kind: z.string(),
  source: TaskSourceSchema,
  state: TaskStateSchema,
  availableAt: z.iso.datetime(),
  maxAttempts: z.number().int().min(1).max(4),
  attemptCount: z.number().int().min(0).max(4),
  leaseOwner: z.string().nullable(),
  leaseExpiresAt: z.iso.datetime().nullable(),
  attemptId: z.uuid().nullable(),
  resultId: z.uuid().nullable(),
  lastErrorCode: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
});

export const TaskAdapterOutcomeSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('succeeded'), resultId: z.uuid() }).strict(),
  z
    .object({
      type: z.literal('failed'),
      errorCode: TaskCodeSchema,
      retryable: z.boolean(),
    })
    .strict(),
  z
    .object({
      type: z.literal('waiting'),
      nextEligibleAt: z.iso.datetime(),
      reasonCode: TaskCodeSchema.optional(),
    })
    .strict(),
  z.object({ type: z.literal('unknown'), reasonCode: TaskCodeSchema }).strict(),
]);

export const TaskEventSchema = z.object({
  sequence: z.string().regex(/^\d{1,20}$/),
  eventId: z.uuid(),
  taskId: z.uuid(),
  attemptId: z.uuid().nullable(),
  type: z.string(),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
});

export const TaskEventPageSchema = z.object({
  events: z.array(TaskEventSchema),
  nextCursor: z.string().regex(/^\d{1,20}$/),
  hasMore: z.boolean(),
});

export type TaskState = z.infer<typeof TaskStateSchema>;
export type TaskEnqueueInput = z.input<typeof TaskEnqueueSchema>;
export type TaskSnapshot = z.infer<typeof TaskSnapshotSchema>;
export type TaskAdapterOutcome = z.infer<typeof TaskAdapterOutcomeSchema>;
export type TaskEvent = z.infer<typeof TaskEventSchema>;
export type TaskEventPage = z.infer<typeof TaskEventPageSchema>;
