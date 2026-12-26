import { test } from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import { getConfig } from '../src/config.js';
import { MysqlDeviceIdentity } from '../src/device-identity.js';
import { buildIdentityApp } from '../src/identity-app.js';
import { MysqlChatStore } from '../src/store.js';
import { MysqlPlanStore } from '../src/plan-store.js';

test(
  'device identity: one-time activation, expiry, rotation replay, revoke and two-relationship API isolation',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const pool = mysql.createPool(getConfig().database);
    let now = new Date();
    const auth = new MysqlDeviceIdentity(pool, () => now);
    const app = buildIdentityApp(
      auth,
      (relationship) => new MysqlChatStore(pool, relationship, false),
      { planStoreFor: (relationship) => new MysqlPlanStore(pool, relationship) },
    );
    const owners: string[] = [],
      relations: string[] = [],
      characters: string[] = [];
    const headers = { 'x-only-us-client': '1' };
    const jar = (r: { headers: Record<string, unknown> }) =>
      (r.headers['set-cookie'] as string[]).map((c) => c.split(';')[0]).join('; ');
    const request = (method: 'GET' | 'POST', url: string, cookie = '', payload?: object) =>
      app.inject({ method, url, headers: { ...headers, cookie }, ...(payload ? { payload } : {}) });
    try {
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/v1/auth/activate',
            headers: { ...headers, 'content-type': 'application/json' },
            payload: '{',
          })
        ).statusCode,
        400,
      );
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/v1/auth/activate',
            headers: { ...headers, 'content-type': 'application/json' },
            payload: JSON.stringify({ activation: 'x'.repeat(17000) }),
          })
        ).statusCode,
        413,
      );
      for (let n = 0; n < 2; n++) {
        const user = randomUUID(),
          character = randomUUID(),
          relationship = randomUUID();
        owners.push(user);
        characters.push(character);
        relations.push(relationship);
        await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [user, '合成身份']);
        await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [character, '合成角色']);
        await pool.execute(
          'INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,?)',
          [relationship, user, character, '{}'],
        );
      }
      const first = await auth.issue(relations[0]!);
      const concurrent = await Promise.all(
        [first, first].map((activation) =>
          request('POST', '/api/v1/auth/activate', '', { activation }),
        ),
      );
      assert.deepEqual(concurrent.map((r) => r.statusCode).sort(), [200, 401]);
      const a = jar(concurrent.find((r) => r.statusCode === 200)!);
      assert.equal(
        JSON.stringify(concurrent.find((r) => r.statusCode === 200)!.json()).includes('refresh'),
        false,
      );
      const b = jar(
        await request('POST', '/api/v1/auth/activate', '', {
          activation: await auth.issue(relations[1]!),
        }),
      );
      const planId = randomUUID();
      const plan = { id: planId, title: '合成计划', description: '测试', dueDate: '2027-01-01' };
      assert.equal((await request('GET', '/api/v1/plans')).statusCode, 401);
      assert.equal((await request('POST', '/api/v1/plans', a, plan)).statusCode, 200);
      assert.equal((await request('POST', '/api/v1/plans', a, plan)).statusCode, 200);
      assert.equal((await request('GET', '/api/v1/plans', b)).json().plans.length, 0);
      assert.equal(
        (await request('POST', `/api/v1/plans/${planId}/delete`, b, { version: 1 })).statusCode,
        404,
      );
      const edit = { title: '编辑后的合成计划', description: '', dueDate: null, version: 1 };
      assert.equal(
        (await request('POST', `/api/v1/plans/${planId}/edit`, a, edit)).json().plan.version,
        2,
      );
      assert.equal(
        (await request('POST', `/api/v1/plans/${planId}/edit`, a, { ...edit, title: '冲突' }))
          .statusCode,
        409,
      );
      assert.equal((await request('GET', '/api/v1/plans', a)).json().plans[0].dueDate, null);
      const completePath = `/api/v1/plans/${planId}/complete`;
      const reflectionPath = `/api/v1/plans/${planId}/reflection`;
      assert.equal(
        (await request('POST', completePath, b, { version: 2, completed: true })).statusCode,
        404,
      );
      assert.equal(
        (await request('POST', reflectionPath, b, { version: 2, reflection: '合成心得' }))
          .statusCode,
        404,
      );
      const completed = (
        await request('POST', completePath, a, { version: 2, completed: true })
      ).json().plan;
      assert.equal(completed.completed, true);
      assert.ok(completed.completedAt);
      assert.equal(completed.version, 3);
      assert.equal(
        (await request('POST', completePath, a, { version: 2, completed: true })).json().plan
          .completedAt,
        completed.completedAt,
      );
      assert.equal(
        (await request('POST', reflectionPath, a, { version: 2, reflection: '冲突' })).statusCode,
        409,
      );
      const reflected = (
        await request('POST', reflectionPath, a, { version: 3, reflection: '合成心得' })
      ).json().plan;
      assert.equal(reflected.reflection, '合成心得');
      assert.equal(reflected.completed, true);
      assert.equal(reflected.version, 4);
      assert.equal(
        (await request('POST', reflectionPath, a, { version: 4, reflection: ' ' })).statusCode,
        400,
      );
      const reopened = (
        await request('POST', completePath, a, { version: 4, completed: false })
      ).json().plan;
      assert.equal(reopened.completed, false);
      assert.equal(reopened.completedAt, null);
      assert.equal(reopened.reflection, '合成心得');
      assert.equal(reopened.title, edit.title);
      assert.equal(reopened.version, 5);
      assert.equal(
        (await request('POST', `/api/v1/plans/${planId}/delete`, a, { version: 5 })).statusCode,
        200,
      );
      assert.equal(
        (await request('POST', `/api/v1/plans/${planId}/delete`, a, { version: 5 })).statusCode,
        200,
      );
      assert.equal((await request('GET', '/api/v1/plans', a)).json().plans.length, 0);
      assert.equal((await request('POST', '/api/v1/plans', a, plan)).statusCode, 404);
      assert.equal((await request('GET', '/api/v1/session', a)).json().principal.userId, owners[0]);
      const created = await request('POST', '/api/v1/conversations', a, { title: '授权会话' });
      assert.equal(created.statusCode, 200);
      const id = created.json().conversation.id;
      assert.equal(
        (await request('GET', '/api/v1/conversations', b)).json().conversations.length,
        0,
      );
      const path = `/api/v1/conversations/${id}/messages`;
      assert.equal((await request('GET', path, b)).statusCode, 404);
      assert.equal(
        (await request('POST', path, b, { clientRequestId: randomUUID(), text: '越权' }))
          .statusCode,
        404,
      );
      assert.equal(
        (
          await request('POST', path, a, {
            clientRequestId: randomUUID(),
            text: '自己的消息',
            userId: owners[1],
          })
        ).statusCode,
        400,
      );
      const clientRequestId = randomUUID();
      const sent = await request('POST', path, a, { clientRequestId, text: '自己的消息' });
      assert.equal(sent.statusCode, 200);
      assert.equal(
        (await request('POST', path, a, { clientRequestId, text: '自己的消息' })).json().duplicate,
        true,
      );
      assert.equal((await request('GET', path + '?after=0', a)).json().messages.length, 1);
      assert.equal((await request('GET', path + '?after=0', b)).statusCode, 404);
      assert.equal((await request('GET', '/api/journal', a)).statusCode, 404);
      assert.equal((await request('GET', '/api/v1/avatars/' + randomUUID(), b)).statusCode, 404);
      assert.equal(
        (await app.inject({ method: 'GET', url: '/api/v1/session', headers: { cookie: a } }))
          .statusCode,
        403,
      );
      assert.equal(
        (
          await app.inject({
            method: 'POST',
            url: '/api/v1/auth/refresh',
            headers: { ...headers, cookie: a, origin: 'https://evil.example' },
            payload: {},
          })
        ).statusCode,
        403,
      );
      now = new Date(now.getTime() + 16 * 60000);
      const expired = await request('GET', '/api/v1/session', a);
      assert.equal(expired.statusCode, 401);
      assert.equal(
        expired.headers['set-cookie'],
        undefined,
        'expired access must retain refresh credential',
      );
      const rotated = await request('POST', '/api/v1/auth/refresh', a, {});
      assert.equal(rotated.statusCode, 200);
      const a2 = jar(rotated);
      assert.equal((await request('GET', '/api/v1/session', a2)).statusCode, 200);
      assert.equal(
        (await request('POST', '/api/v1/auth/refresh', a, {})).json().error.code,
        'REFRESH_REPLAYED',
      );
      assert.equal((await request('GET', '/api/v1/session', a2)).statusCode, 401);
      const b2 = await request('POST', '/api/v1/auth/refresh', b, {});
      assert.equal(b2.statusCode, 200, 'replay revokes only the affected device session');
      assert.equal(
        (await request('GET', '/api/v1/session', jar(b2))).json().principal.userId,
        owners[1],
      );
      const a3 = jar(
        await request('POST', '/api/v1/auth/activate', '', {
          activation: await auth.issue(relations[0]!),
        }),
      );
      assert.equal((await request('POST', '/api/v1/logout', a3, {})).statusCode, 200);
      assert.equal((await request('POST', '/api/v1/auth/refresh', a3, {})).statusCode, 401);
      const unused = await auth.issue(relations[0]!);
      now = new Date(now.getTime() + 11 * 60000);
      assert.equal(
        (await request('POST', '/api/v1/auth/activate', '', { activation: unused })).statusCode,
        401,
      );
      now = new Date(now.getTime() + 31 * 86400000);
      assert.equal((await request('POST', '/api/v1/auth/refresh', jar(b2), {})).statusCode, 401);
    } finally {
      await app.close();
      for (const relationship of relations) {
        await pool.execute(
          'DELETE t FROM device_refresh_tokens t JOIN device_sessions s ON s.id=t.session_id WHERE s.relationship_id=?',
          [relationship],
        );
        await pool.execute('DELETE FROM device_sessions WHERE relationship_id=?', [relationship]);
        await pool.execute('DELETE FROM device_activations WHERE relationship_id=?', [
          relationship,
        ]);
        await pool.execute('DELETE FROM shared_plans WHERE relationship_id=?', [relationship]);
        await pool.execute('DELETE FROM conversations WHERE relationship_id=?', [relationship]);
        await pool.execute('DELETE FROM relationships WHERE id=?', [relationship]);
      }
      for (const id of owners) await pool.execute('DELETE FROM users WHERE id=?', [id]);
      for (const id of characters) await pool.execute('DELETE FROM characters WHERE id=?', [id]);
      await pool.end();
    }
  },
);
