import mysql from 'mysql2/promise';
import { MysqlPlanStore } from './plan-store.js';
import { MysqlFeedStore } from './feed-store.js';
import { getConfig, projectRoot } from './config.js';
import { MysqlDeviceIdentity } from './device-identity.js';
import { buildIdentityApp } from './identity-app.js';
import { MysqlChatStore } from './store.js';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { z } from 'zod';
import { IdSchema } from '@bys/shared';

const database = getConfig().database;
if (
  !/_(test|dev)$/.test(database.database) &&
  process.env.ONLY_US_IDENTITY_APPROVED_DATABASE !== database.database
)
  throw new Error(
    'Use an explicit *_test or *_dev database; existing data requires separately approved migration.',
  );
const pool = mysql.createPool(database);
try {
  const identity = new MysqlDeviceIdentity(pool);
  const issueAt = process.argv.indexOf('--issue');
  const revokeAt = process.argv.indexOf('--revoke-relationship');
  if (revokeAt >= 0) {
    const relationship = IdSchema.parse(process.argv[revokeAt + 1]);
    await pool.execute(
      'UPDATE device_sessions SET revoked_at=UTC_TIMESTAMP(3) WHERE relationship_id=?',
      [relationship],
    );
    console.log('Selected relationship device sessions revoked.');
    await pool.end();
  } else if (issueAt >= 0 || process.argv.includes('--provision')) {
    let relationship: string;
    if (issueAt >= 0) relationship = IdSchema.parse(process.argv[issueAt + 1]);
    else {
      const { randomUUID } = await import('node:crypto');
      const user = randomUUID(),
        character = randomUUID();
      relationship = randomUUID();
      const c = await pool.getConnection();
      try {
        await c.beginTransaction();
        await c.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [
          user,
          'Only Us 所有者',
        ]);
        await c.execute('INSERT INTO characters(id,name) VALUES (?,?)', [character, '李泽言']);
        await c.execute(
          'INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,?)',
          [relationship, user, character, '{}'],
        );
        await c.execute('INSERT INTO conversations(id,relationship_id,title) VALUES (?,?,?)', [
          randomUUID(),
          relationship,
          '我们的日常',
        ]);
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      } finally {
        c.release();
      }
    }
    const activation = await identity.issue(relationship);
    const directory = resolve(projectRoot, '.local/identity');
    await mkdir(directory, { recursive: true });
    let enrollment = activation;
    if (process.argv.includes('--easytier')) {
      const { DeviceEnrollmentSchema } = await import('@bys/shared');
      const pairing = JSON.parse(
        await readFile(resolve(projectRoot, '.local/easytier/手机连接配置.txt'), 'utf8'),
      );
      enrollment = JSON.stringify(DeviceEnrollmentSchema.parse({ activation, pairing }));
    }
    await writeFile(resolve(directory, 'activation.txt'), enrollment, { mode: 0o600 });
    await writeFile(resolve(directory, 'relationship.txt'), relationship, { mode: 0o600 });
    console.log('Activation saved privately to .local/identity/activation.txt (10 minutes).');
    await pool.end();
  } else {
    let lan;
    if (process.argv.includes('--easytier')) {
      const dir = resolve(projectRoot, '.local/easytier');
      const c = z
        .object({ host: z.string(), port: z.number().int(), token: z.string() })
        .parse(JSON.parse(await readFile(resolve(dir, 'server.json'), 'utf8')));
      lan = {
        ...c,
        cert: await readFile(resolve(dir, 'cert.pem')),
        key: await readFile(resolve(dir, 'key.pem')),
      };
    }
    const port = lan?.port ?? 17411;
    const app = buildIdentityApp(
      identity,
      (relationship) => new MysqlChatStore(pool, relationship, false),
      {
        lan,
        port,
        webPort: getConfig().webPort,
        planStoreFor: (relationship) => new MysqlPlanStore(pool, relationship),
        feedStoreFor: (relationship) => new MysqlFeedStore(pool, relationship),
      },
    );
    app.addHook('onClose', () => pool.end());
    for (const signal of ['SIGINT', 'SIGTERM'] as const)
      process.once(signal, () => {
        void app.close();
      });
    await app.listen({ host: '127.0.0.1', port });
    console.log(
      'Only Us identity API ready; no AI worker, legacy routes or automatic provisioning.',
    );
  }
} catch {
  await pool.end();
  console.error(
    'Identity API failed. Check isolated database migrations, selected profile and port. No secrets printed.',
  );
  process.exitCode = 1;
}
