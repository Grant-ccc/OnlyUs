import { z } from 'zod';
export const DeviceActivationSchema = z
  .object({ activation: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();
export const DeviceSessionSchema = z
  .object({
    principal: z
      .object({ userId: z.uuid(), relationshipId: z.uuid(), sessionId: z.uuid() })
      .strict(),
  })
  .strict();
export type DevicePrincipal = z.infer<typeof DeviceSessionSchema>['principal'];
export const DeviceEnrollmentSchema = z
  .object({
    activation: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    pairing: z
      .object({
        version: z.literal(1),
        server: z.string().url(),
        token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
        certificateSha256: z.string(),
      })
      .strict(),
  })
  .strict();
