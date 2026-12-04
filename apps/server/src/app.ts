import type { MysqlMemories } from './memories.js';
import { MemoryInputSchema, MemoryEditSchema } from '@bys/shared';
import type { MysqlJournalReplies } from './journal-replies.js';
import type { MysqlJournal } from './journal.js';
import Fastify from 'fastify';
import {
  CreateConversationSchema,
  JournalCommandSchema,
  IdSchema,
  ReplaceReplySchema,
  SendMessageSchema,
  DailySettingsInputSchema,
  DailyReactionSchema,
  type ServiceHealth,
} from '@bys/shared';
import { StoreError, type ChatStore } from './store.js';
import { z } from 'zod';
import { AiError } from './ai-provider.js';
import type { ChatAi } from './ai-chat.js';
import { authorized, deviceIpv4, validDeviceToken } from './lan-policy.js';
import type { DailyCompanion } from './daily.js';
import { shanghaiDay } from './daily-plan.js';

export function buildApp(
  store: ChatStore,
  options: {
    port?: number;
    webPort?: number;
    logger?: boolean;
    ai?: ChatAi;
    daily?: DailyCompanion;
    journal?: MysqlJournal;
    journalReplies?: MysqlJournalReplies;
    dailyTimer?: boolean;
    memories?: MysqlMemories;
    lan?: { host: string; token: string; cert: Buffer; key: Buffer };
  } = {},
) {
  if (options.lan && (!deviceIpv4(options.lan.host) || !validDeviceToken(options.lan.token)))
    throw new Error(
      'Phone API requires a private or Tailscale IPv4 host and a generated device token',
    );
  const app = Fastify({
    logger: options.logger ? { redact: ['req.headers.authorization'] } : false,
    bodyLimit: 16 * 1024,
    ...(options.lan
      ? { https: { cert: options.lan.cert, key: options.lan.key, minVersion: 'TLSv1.2' as const } }
      : {}),
  });
  let dailyTimer: ReturnType<typeof setInterval> | undefined;
  let dailyProgress: Promise<void> | undefined;
  let partsProgress: Promise<void> | undefined;
  let chatProgress: Promise<void> | undefined;
  const chatTimer =
    options.ai?.advance && options.dailyTimer !== false
      ? setInterval(() => {
          if (!chatProgress)
            chatProgress = options.ai!.advance!()
              .catch(() => {
                app.log.warn({ code: 'CHAT_DEFERRED' }, 'Chat progression deferred');
              })
              .finally(() => {
                chatProgress = undefined;
              });
        }, 500)
      : undefined;
  chatTimer?.unref();
  const partsTimer =
    options.ai?.deliverParts && options.dailyTimer !== false
      ? setInterval(() => {
          if (!partsProgress)
            partsProgress = options.ai!.deliverParts!()
              .catch(() => {
                app.log.warn({ code: 'PARTS_DEFERRED' }, 'Reply delivery deferred');
              })
              .finally(() => {
                partsProgress = undefined;
              });
        }, 1000)
      : undefined;
  partsTimer?.unref();
  if (options.daily && options.dailyTimer !== false) {
    const progress = () => {
      if (dailyProgress) return;
      dailyProgress = (async () => {
        try {
          await store.bootstrap();
          await options.daily!.advance();
          await options.journalReplies?.advance();
        } catch {
          app.log.warn(
            { code: 'DAILY_DEFERRED' },
            'Daily progression deferred; check database migrations',
          );
        } finally {
          dailyProgress = undefined;
        }
      })();
    };
    app.addHook('onReady', async () => {
      progress();
      dailyTimer = setInterval(progress, options.journalReplies ? 10000 : 60000);
      dailyTimer.unref();
    });
    app.addHook('onClose', async () => {
      clearInterval(dailyTimer);
      await dailyProgress;
    });
  }
  const origins = new Set([
    `http://127.0.0.1:${options.webPort ?? 17400}`,
    `http://localhost:${options.webPort ?? 17400}`,
    `http://127.0.0.1:${options.port ?? 17401}`,
  ]);
  app.addHook('onRequest', async (request, reply) => {
    const host = request.headers.host?.split(':')[0];
    if (
      !host ||
      !['127.0.0.1', 'localhost', ...(options.lan ? [options.lan.host] : [])].includes(host)
    )
      return reply
        .code(403)
        .send({ error: { code: 'LOCAL_ONLY', message: '当前仅支持本机开发访问' } });
    if (options.lan && !authorized(request.headers.authorization, options.lan.token))
      return reply.code(401).send({
        error: {
          code: 'DEVICE_UNAUTHORIZED',
          message: '连接凭据不正确，请重新粘贴电脑上的连接配置。',
        },
      });
    const origin = request.headers.origin;
    if (origin && !origins.has(origin))
      return reply
        .code(403)
        .send({ error: { code: 'ORIGIN_NOT_ALLOWED', message: '请求来源不受支持' } });
    if (request.headers['sec-fetch-site'] === 'cross-site')
      return reply
        .code(403)
        .send({ error: { code: 'ORIGIN_NOT_ALLOWED', message: '不接受跨站请求' } });
  });
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof z.ZodError)
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '请求格式不正确' } });
    if (error instanceof AiError)
      return reply.code(error.status).send({ error: { code: error.code, message: error.message } });
    if (error instanceof StoreError)
      return reply
        .code(error.code === 'NOT_FOUND' ? 404 : 409)
        .send({ error: { code: error.code, message: error.message } });
    const statusCode =
      error instanceof Error && 'statusCode' in error && typeof error.statusCode === 'number'
        ? error.statusCode
        : 0;
    if (statusCode >= 400 && statusCode < 500)
      return reply
        .code(statusCode)
        .send({ error: { code: 'INVALID_REQUEST', message: '请求格式不正确' } });
    request.log.warn({ code: 'DATABASE_UNAVAILABLE' }, 'Local database request failed');
    if (request.url.startsWith('/api/daily'))
      return reply.code(503).send({
        error: {
          code: 'DAILY_UNAVAILABLE',
          message: '日常暂时没能取回来，请稍后重试。电脑更新后需要执行数据库迁移。',
        },
      });
    return reply.code(503).send({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: '数据库尚未就绪，请启动 MySQL 并执行迁移。消息没有伪装成已保存。',
      },
    });
  });
  app.get('/health', async (_request, reply): Promise<ServiceHealth> => {
    try {
      await store.ready();
      return {
        status: 'ok',
        database: 'connected',
        ai: options.ai?.configured ? 'configured' : 'not-configured',
        mode: 'local-development',
      };
    } catch {
      reply.code(503);
      return {
        status: 'degraded',
        database: 'unavailable',
        ai: options.ai?.configured ? 'configured' : 'not-configured',
        mode: 'local-development',
      };
    }
  });
  if (options.memories) {
    const memories = options.memories;
    app.get('/api/memories', () => memories.list());
    app.post('/api/memories', async (request) =>
      memories.create(MemoryInputSchema.parse(request.body)),
    );
    app.post('/api/memories/:id/update', async (request) => {
      const { id } = z.object({ id: IdSchema }).parse(request.params);
      return memories.edit(id, MemoryEditSchema.parse(request.body));
    });
    app.post('/api/memories/:id/delete', async (request) => {
      const { id } = z.object({ id: IdSchema }).parse(request.params);
      const { version } = z
        .object({ version: z.number().int().positive() })
        .strict()
        .parse(request.body);
      return memories.remove(id, version);
    });
  }
  app.get('/api/bootstrap', async () => {
    await store.bootstrap();
    return {
      conversations: await store.conversations(),
      capabilities: {
        ai: options.ai?.configured ?? false,
        storage: 'mysql' as const,
        authentication: options.lan ? ('device-token' as const) : ('local-only' as const),
      },
    };
  });
  app.get('/api/conversations', async () => ({ conversations: await store.conversations() }));
  app.get('/api/chat/overview', async () => {
    // The UI opens the first conversation; historical evaluation/other sessions
    // must not light the badge of a conversation the user cannot see here.
    const active = (await store.conversations())[0]?.id;
    if (!active || !options.ai?.overview)
      return { unread: 0, unreadIds: [], notifications: [], receipts: {} };
    return { ...(await options.ai.overview(active)), conversationId: active };
  });
  app.post<{ Params: { id: string } }>('/api/conversations/:id/read', async (request, reply) => {
    if (!IdSchema.safeParse(request.params.id).success)
      return reply.code(400).send({ error: { code: 'INVALID_REQUEST', message: '无效会话' } });
    const body = z
      .object({ ids: z.array(IdSchema).max(100).optional() })
      .strict()
      .safeParse(request.body ?? {});
    if (!body.success)
      return reply.code(400).send({ error: { code: 'INVALID_REQUEST', message: '无效消息' } });
    await options.ai?.markRead?.(request.params.id, body.data.ids);
    return { ok: true };
  });
  app.get('/api/ai', async () => ({
    configured: options.ai?.configured ?? false,
    model: 'deepseek-flash',
    budget: options.ai ? await options.ai.budget() : null,
  }));
  const daily = async () => {
    if (!options.daily) throw new Error('Daily service unavailable');
    await store.bootstrap();
    return options.daily;
  };
  app.get('/api/journal', async () => {
    await store.bootstrap();
    if (!options.journal) throw new Error('Journal unavailable');
    return options.journal.read();
  });
  app.post('/api/journal', async (request, reply) => {
    const input = JournalCommandSchema.safeParse(request.body);
    if (!input.success)
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '手账内容格式不正确。' } });
    await store.bootstrap();
    if (!options.journal) throw new Error('Journal unavailable');
    return options.journal.act(input.data);
  });
  app.post('/api/journal/read', async (request, reply) => {
    const input = z
      .object({
        ids: z.array(IdSchema).max(200).default([]),
        replyIds: z.array(IdSchema).max(200).default([]),
      })
      .strict()
      .safeParse(request.body);
    if (!input.success)
      return reply.code(400).send({ error: { code: 'INVALID_REQUEST', message: '无效动态' } });
    if (!options.journal) throw new Error('Journal unavailable');
    return options.journal.markRead(input.data.ids, input.data.replyIds);
  });
  app.get<{ Querystring: { day?: string } }>('/api/daily', async (request, reply) => {
    const day = request.query.day;
    if (
      day !== undefined &&
      (!z.iso.date().safeParse(day).success || day > shanghaiDay(new Date()))
    )
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '请选择今天或之前的日期。' } });
    return (await daily()).read(day);
  });
  app.post<{ Params: { id: string } }>('/api/daily/events/:id/reaction', async (request, reply) => {
    const id = IdSchema.safeParse(request.params.id);
    const input = z.object({ reaction: DailyReactionSchema }).strict().safeParse(request.body);
    if (!id.success || !input.success)
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '动态回应格式不正确。' } });
    return (await daily()).react(id.data, input.data.reaction);
  });
  app.post('/api/daily/settings', async (request, reply) => {
    const input = DailySettingsInputSchema.safeParse(request.body);
    if (!input.success)
      return reply.code(400).send({
        error: { code: 'INVALID_REQUEST', message: '请按先后顺序填写有效作息，并刷新后重试。' },
      });
    return (await daily()).configure(input.data);
  });
  for (const method of ['GET', 'POST'] as const) {
    app.route<{ Params: { id: string; messageId: string }; Querystring: { replacement?: string } }>(
      {
        method,
        url: '/api/conversations/:id/messages/:messageId/reply',
        handler: async (request, reply) => {
          const id = IdSchema.safeParse(request.params.id),
            source = IdSchema.safeParse(request.params.messageId);
          const invalid = { error: { code: 'INVALID_REQUEST', message: '回复请求格式不正确' } };
          if (!id.success || !source.success) return reply.code(400).send(invalid);
          if (method === 'GET') {
            if (!options.ai) throw new AiError('AI_NOT_CONFIGURED', '尚未配置模型，消息可以保存。');
            return options.ai.status(id.data, source.data, request.query.replacement === '1');
          }
          const body = z
            .object({
              retry: z.boolean().default(false),
              replacement: ReplaceReplySchema.optional(),
            })
            .strict()
            .safeParse(request.body ?? {});
          if (!body.success || (body.data.retry && body.data.replacement))
            return reply.code(400).send(invalid);
          if (!options.ai) throw new AiError('AI_NOT_CONFIGURED', '尚未配置模型，消息可以保存。');
          return options.ai.reply(id.data, source.data, body.data.retry, body.data.replacement);
        },
      },
    );
  }
  app.post('/api/conversations', async (request, reply) => {
    const input = CreateConversationSchema.safeParse(request.body);
    if (!input.success)
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '会话标题格式不正确' } });
    const conversation = await store.createConversation(input.data.title);
    return reply.code(201).send({ conversation });
  });
  app.get<{
    Params: { id: string };
    Querystring: { after?: string; before?: string; latest?: string; limit?: string };
  }>('/api/conversations/:id/messages', async (request, reply) => {
    const id = IdSchema.safeParse(request.params.id);
    const after = Number(request.query.after ?? 0),
      limit = Number(request.query.limit ?? 50),
      before = request.query.before === undefined ? undefined : Number(request.query.before),
      descending = request.query.latest === '1' || before !== undefined;
    if (
      !id.success ||
      !Number.isSafeInteger(after) ||
      after < 0 ||
      (before !== undefined && (!Number.isSafeInteger(before) || before <= 0)) ||
      (descending && request.query.after !== undefined) ||
      (request.query.latest !== undefined && request.query.latest !== '1') ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100
    )
      return reply
        .code(400)
        .send({ error: { code: 'INVALID_REQUEST', message: '消息游标或会话格式不正确' } });
    if (descending) {
      if (!store.recent) throw new Error('Recent history unavailable');
      return store.recent(id.data, before, limit);
    }
    return store.history(id.data, after, limit);
  });
  app.post<{ Params: { id: string } }>(
    '/api/conversations/:id/messages',
    async (request, reply) => {
      const id = IdSchema.safeParse(request.params.id),
        input = SendMessageSchema.safeParse(request.body);
      if (!id.success || !input.success)
        return reply.code(400).send({
          error: {
            code: 'INVALID_REQUEST',
            message: '请输入 1—2000 字的消息，并使用有效请求标识',
          },
        });
      const result = await store.saveMessage(id.data, input.data);
      await options.memories?.suggest(result.message);
      await options.ai?.queue?.(id.data, result.message.id);
      return reply
        .code(result.duplicate ? 200 : 201)
        .send({ ...result, ai: options.ai?.configured ? 'configured' : 'not-configured' });
    },
  );
  app.addHook('onClose', async () => {
    clearInterval(chatTimer);
    await chatProgress;
    clearInterval(partsTimer);
    await partsProgress;
    await store.close();
  });
  return app;
}
