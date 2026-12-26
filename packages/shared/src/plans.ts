import { z } from 'zod';

export const PlanFieldsSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000),
    dueDate: z.iso.date().nullable(),
  })
  .strict();
export const PlanCreateSchema = PlanFieldsSchema.extend({ id: z.uuid() });
export const PlanEditSchema = PlanFieldsSchema.extend({ version: z.number().int().positive() });
export const PlanDeleteSchema = z.object({ version: z.number().int().positive() }).strict();
export const PlanSchema = PlanFieldsSchema.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
  completed: z.boolean(),
  completedAt: z.iso.datetime().nullable(),
  reflection: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export const PlanListSchema = z.object({ plans: z.array(PlanSchema) });
export type Plan = z.infer<typeof PlanSchema>;
export type PlanCreate = z.infer<typeof PlanCreateSchema>;
export type PlanEdit = z.infer<typeof PlanEditSchema>;
export const PlanCompletionSchema = PlanDeleteSchema.extend({ completed: z.boolean() });
export const PlanReflectionSchema = PlanDeleteSchema.extend({
  reflection: z.string().trim().min(1).max(300),
});
export type PlanCompletion = z.infer<typeof PlanCompletionSchema>;
export type PlanReflection = z.infer<typeof PlanReflectionSchema>;
