import Fastify from 'fastify';
import type { MysqlPlanStore } from './plan-store.js';
import type { MysqlFeedStore } from './feed-store.js';
import {
  PlanCreateSchema,
  PlanEditSchema,
  PlanDeleteSchema,
  PlanCompletionSchema,
  PlanReflectionSchema,
  FeedPostCreateSchema,
  FeedListQuerySchema,
} from '@bys/shared';
import { z } from 'zod';
import type { DeviceIdentity } from './device-identity.js';
import { IdentityError } from './device-identity.js';
import type { ChatStore } from './store.js';
import { StoreError } from './store.js';
import { authorized, deviceIpv4, validDeviceToken } from './lan-policy.js';
import { SendMessageSchema, IdSchema, DeviceActivationSchema } from '@bys/shared';

const cookie = (header: string | undefined, name: string) =>
  (header || '')
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(name + '='))
    ?.slice(name.length + 1) || '';
export function buildIdentityApp(
  identity: DeviceIdentity,
  storeFor: (relationship: string) => ChatStore,
  options: {
    planStoreFor?: (relationship: string) => MysqlPlanStore;
    feedStoreFor?: (relationship: string) => MysqlFeedStore;
    webPort?: number;
    port?: number;
    lan?: { host: string; token: string; cert: Buffer; key: Buffer };
  } = {},
) {
  if (options.lan && (!deviceIpv4(options.lan.host) || !validDeviceToken(options.lan.token)))
    throw new Error('Invalid private transport configuration');
  const app = Fastify({
    bodyLimit: 16384,
    logger: false,
    ...(options.lan
      ? { https: { cert: options.lan.cert, key: options.lan.key, minVersion: 'TLSv1.2' as const } }
      : {}),
  });
  const secure = options.lan ? '; Secure' : '';
  const cookies = (access: string, refresh: string) => [
    `ou_access=${access}; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age=${access ? 900 : 0}${secure}`,
    `ou_refresh=${refresh}; HttpOnly; SameSite=Strict; Path=/api/v1; Max-Age=${refresh ? 2592000 : 0}${secure}`,
  ];
  const attempts = new Map<string, { until: number; count: number }>();
  app.addHook('onRequest', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    if (
      !['localhost', '127.0.0.1', ...(options.lan ? [options.lan.host] : [])].includes(req.hostname)
    )
      return reply.code(403).send({ error: { code: 'HOST_REJECTED' } });
    const origin = req.headers.origin;
    if (
      (origin &&
        ![
          `http://127.0.0.1:${options.webPort ?? 17400}`,
          `http://localhost:${options.webPort ?? 17400}`,
        ].includes(origin)) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return reply.code(403).send({ error: { code: 'ORIGIN_REJECTED' } });
    if (options.lan && !authorized(req.headers.authorization, options.lan.token))
      return reply.code(401).send({ error: { code: 'DEVICE_UNAUTHORIZED' } });
    if (req.url === '/health') return;
    if (req.headers['x-only-us-client'] !== '1')
      return reply.code(403).send({ error: { code: 'CLIENT_REQUIRED' } });
    if (req.url.startsWith('/api/v1/auth/')) {
      const now = Date.now();
      for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
      const rate = attempts.get(req.ip) ?? { until: now + 60000, count: 0 };
      if (++rate.count > 30 || (attempts.size >= 1000 && !attempts.has(req.ip)))
        return reply.code(429).send({ error: { code: 'RATE_LIMITED' } });
      attempts.set(req.ip, rate);
    }
  });
  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof IdentityError) {
      if (_req.url === '/api/v1/auth/refresh') reply.header('Set-Cookie', cookies('', ''));
      return reply
        .code(401)
        .send({ error: { code: error.message, message: '设备授权已失效，请重新激活。' } });
    }
    if (error instanceof z.ZodError)
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '输入格式不正确。' } });
    if (error instanceof StoreError)
      return reply
        .code(error.code === 'NOT_FOUND' ? 404 : error.code === 'INVALID_REQUEST' ? 400 : 409)
        .send({ error: { code: error.code, message: error.message } });
    if (
      error instanceof Error &&
      'statusCode' in error &&
      typeof error.statusCode === 'number' &&
      error.statusCode >= 400 &&
      error.statusCode < 500
    )
      return reply
        .code(error.statusCode)
        .send({ error: { code: 'INVALID_REQUEST', message: '输入格式不正确。' } });
    return reply
      .code(503)
      .send({ error: { code: 'SERVICE_UNAVAILABLE', message: '服务暂不可用，请稍后重试。' } });
  });
  const principal = (headers: { cookie?: string }) =>
    identity.authenticate(cookie(headers.cookie, 'ou_access'));
  app.get('/health', async (_request, reply) => {
    const info = { mode: 'only-us-identity', ai: 'not-connected' };
    try {
      await identity.ready();
      return { ...info, status: 'ok', database: 'connected' };
    } catch {
      reply.code(503);
      return { ...info, status: 'degraded', database: 'unavailable' };
    }
  });
  app.post('/api/v1/auth/activate', async (req, reply) => {
    const input = DeviceActivationSchema.parse(req.body);
    const result = await identity.activate(input.activation);
    reply.header('Set-Cookie', cookies(result.access, result.refresh));
    return { activated: true };
  });
  app.post('/api/v1/auth/refresh', async (req, reply) => {
    z.object({}).strict().parse(req.body);
    const result = await identity.refresh(cookie(req.headers.cookie, 'ou_refresh'));
    reply.header('Set-Cookie', cookies(result.access, result.refresh));
    return { refreshed: true };
  });
  app.get('/api/v1/session', async (req) => ({ principal: await principal(req.headers) }));
  app.post('/api/v1/logout', async (req, reply) => {
    z.object({}).strict().parse(req.body);
    const p = await principal(req.headers);
    await identity.revoke(p.sessionId);
    reply.header('Set-Cookie', cookies('', ''));
    return { loggedOut: true };
  });
  app.get('/api/v1/conversations', async (req) => {
    const p = await principal(req.headers);
    return { conversations: await storeFor(p.relationshipId).conversations() };
  });
  app.post('/api/v1/conversations', async (req) => {
    const p = await principal(req.headers);
    const input = z
      .object({ title: z.string().trim().min(1).max(80) })
      .strict()
      .parse(req.body);
    return { conversation: await storeFor(p.relationshipId).createConversation(input.title) };
  });
  app.get('/api/v1/conversations/:id/messages', async (req) => {
    const p = await principal(req.headers);
    const { id } = z.object({ id: IdSchema }).parse(req.params);
    const query = z
      .object({
        after: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      })
      .strict()
      .parse(req.query);
    return storeFor(p.relationshipId).history(id, query.after, query.limit);
  });
  app.post('/api/v1/conversations/:id/messages', async (req) => {
    const p = await principal(req.headers);
    const { id } = z.object({ id: IdSchema }).parse(req.params);
    return storeFor(p.relationshipId).saveMessage(id, SendMessageSchema.parse(req.body));
  });
  if (options.planStoreFor) {
    const planStoreFor = options.planStoreFor;
    app.get('/api/v1/plans', async (req) => ({
      plans: await planStoreFor((await principal(req.headers)).relationshipId).list(),
    }));
    app.post('/api/v1/plans', async (req) => ({
      plan: await planStoreFor((await principal(req.headers)).relationshipId).create(
        PlanCreateSchema.parse(req.body),
      ),
    }));
    app.post('/api/v1/plans/:id/edit', async (req) => {
      const store = planStoreFor((await principal(req.headers)).relationshipId);
      return {
        plan: await store.edit(
          z.object({ id: IdSchema }).parse(req.params).id,
          PlanEditSchema.parse(req.body),
        ),
      };
    });
    app.post('/api/v1/plans/:id/complete', async (req) => {
      const store = planStoreFor((await principal(req.headers)).relationshipId);
      return {
        plan: await store.complete(
          z.object({ id: IdSchema }).parse(req.params).id,
          PlanCompletionSchema.parse(req.body),
        ),
      };
    });
    app.post('/api/v1/plans/:id/reflection', async (req) => {
      const store = planStoreFor((await principal(req.headers)).relationshipId);
      return {
        plan: await store.reflect(
          z.object({ id: IdSchema }).parse(req.params).id,
          PlanReflectionSchema.parse(req.body),
        ),
      };
    });
    app.post('/api/v1/plans/:id/delete', async (req) => {
      const store = planStoreFor((await principal(req.headers)).relationshipId);
      await store.delete(
        z.object({ id: IdSchema }).parse(req.params).id,
        PlanDeleteSchema.parse(req.body).version,
      );
      return { deleted: true };
    });
  }
  if (options.feedStoreFor) {
    const feedStoreFor = options.feedStoreFor;
    app.get('/api/v1/feed', async (req) => {
      const query = FeedListQuerySchema.parse(req.query);
      return feedStoreFor((await principal(req.headers)).relationshipId).list(query);
    });
    app.post('/api/v1/feed', async (req) => {
      const input = FeedPostCreateSchema.parse(req.body);
      return feedStoreFor((await principal(req.headers)).relationshipId).publishUser(input);
    });
  }
  return app;
}
