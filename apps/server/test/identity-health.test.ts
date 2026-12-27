import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'mysql2/promise';
import { MysqlDeviceIdentity } from '../src/device-identity.js';
import { buildIdentityApp } from '../src/identity-app.js';

test('identity health checks MySQL on each request and redacts failures', async (t) => {
  let online = false;
  const pool = {
    async query({ sql }: { sql: string }) {
      assert.equal(sql, 'SELECT 1');
      if (!online) throw new Error('private database details');
    },
  } as unknown as Pool;
  const app = buildIdentityApp(new MysqlDeviceIdentity(pool), () => assert.fail());
  t.after(() => app.close());
  const probe = () => app.inject({ url: '/health', headers: { host: 'localhost' } });
  const failed = await probe();
  assert.equal(failed.statusCode, 503);
  assert.deepEqual(failed.json(), {
    status: 'degraded', database: 'unavailable', mode: 'only-us-identity', ai: 'not-connected',
  });
  online = true;
  const recovered = await probe();
  assert.equal(recovered.statusCode, 200);
  assert.equal(recovered.json().database, 'connected');
});
