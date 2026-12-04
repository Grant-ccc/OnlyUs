import { MysqlMemories } from './memories.js';
import { MysqlJournalReplies } from './journal-replies.js';
import { MysqlJournal } from './journal.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { buildApp } from './app.js';
import { getConfig, projectRoot } from './config.js';
import { MysqlChatStore } from './store.js';
import { aiConfig, DeepSeekProvider } from './ai-provider.js';
import { MysqlChatAi } from './ai-chat.js';
import { deviceIpv4, privateIpv4, tailscaleIpv4, validDeviceToken } from './lan-policy.js';
import { MysqlDailyCompanion } from './daily.js';
const settings = z.object({
  host: z.string().refine(deviceIpv4),
  port: z.number().int().min(1024).max(65535),
  token: z.string().refine(validDeviceToken),
});
if (process.argv.includes('--tailscale') && process.argv.includes('--easytier'))
  throw new Error('Choose one network profile');
const profile = process.argv.includes('--easytier')
  ? 'easytier'
  : process.argv.includes('--tailscale')
    ? 'tailscale'
    : 'lan';
try {
  const local = settings.parse(
    JSON.parse(await readFile(resolve(projectRoot, `.local/${profile}/server.json`), 'utf8')),
  );
  if (profile === 'tailscale' && !tailscaleIpv4(local.host))
    throw new Error('Tailscale address required');
  if (profile === 'easytier' && !privateIpv4(local.host))
    throw new Error('EasyTier private address required');
  const [cert, key] = await Promise.all(
    ['cert.pem', 'key.pem'].map((name) =>
      readFile(resolve(projectRoot, `.local/${profile}`, name)),
    ),
  );
  const store = new MysqlChatStore();
  const model = aiConfig();
  const daily = new MysqlDailyCompanion(store.pool);
  const app = buildApp(store, {
    port: local.port,
    webPort: getConfig().webPort,
    logger: true,
    daily,
    memories: new MysqlMemories(store.pool),
    journal: new MysqlJournal(store.pool, daily),
    journalReplies: new MysqlJournalReplies(store.pool, daily, model, new DeepSeekProvider(model)),
    ai: new MysqlChatAi(store.pool, model, new DeepSeekProvider(model), undefined, () =>
      daily.read(),
    ),
    lan: { host: local.host, token: local.token, cert: cert!, key: key! },
  });
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => {
      void app.close();
    });
  // EasyTier no-TUN maps packets for its virtual IP to loopback. Keep this API
  // off physical interfaces; Host, TLS pin and device authentication still apply.
  await app.listen({ host: profile === 'easytier' ? '127.0.0.1' : local.host, port: local.port });
  console.log(
    `Phone HTTPS API ready at https://${local.host}:${local.port}; pairing configuration stays in .local/${profile}/手机连接配置.txt`,
  );
} catch {
  console.error(
    'Phone API could not start. Run the matching network setup and check the address, port, certificate and MySQL. No secret values were printed.',
  );
  process.exitCode = 1;
}
