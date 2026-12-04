import { MysqlMemories } from './memories.js';
import { MysqlJournalReplies } from './journal-replies.js';
import { MysqlJournal } from './journal.js';
import { buildApp } from './app.js';
import { getConfig } from './config.js';
import { MysqlChatStore } from './store.js';
import { aiConfig, DeepSeekProvider } from './ai-provider.js';
import { MysqlChatAi } from './ai-chat.js';
import { MysqlDailyCompanion } from './daily.js';
const config = getConfig();
const store = new MysqlChatStore();
const modelConfig = aiConfig();
const daily = new MysqlDailyCompanion(store.pool);
const app = buildApp(store, {
  daily,
  memories: new MysqlMemories(store.pool),
  journal: new MysqlJournal(store.pool, daily),
  journalReplies: new MysqlJournalReplies(
    store.pool,
    daily,
    modelConfig,
    new DeepSeekProvider(modelConfig),
  ),
  ai: new MysqlChatAi(store.pool, modelConfig, new DeepSeekProvider(modelConfig), undefined, () =>
    daily.read(),
  ),
  port: config.port,
  webPort: config.webPort,
  logger: true,
});
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    void app.close().then(() => {
      process.exitCode = 0;
    });
  });
try {
  await app.listen({ host: config.host, port: config.port });
} catch {
  console.error('API could not start. Check whether its local port is already in use.');
  await app.close();
  process.exitCode = 1;
}
