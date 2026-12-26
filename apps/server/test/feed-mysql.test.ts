import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { getConfig } from '../src/config.js';
import { MysqlDeviceIdentity } from '../src/device-identity.js';
import { buildIdentityApp } from '../src/identity-app.js';
import { MysqlFeedStore } from '../src/feed-store.js';
import { MysqlPlanStore } from '../src/plan-store.js';
import { MysqlChatStore } from '../src/store.js';

test(
  'feed: atomic pending response, idempotent publish, relationship isolation and stable keyset pagination',
  { skip: process.env.TEST_MYSQL !== '1' },
  async () => {
    const pool = mysql.createPool(getConfig().database);
    const now = new Date();
    const auth = new MysqlDeviceIdentity(pool, () => now);
    const app = buildIdentityApp(
      auth,
      (relationship) => new MysqlChatStore(pool, relationship, false),
      {
        planStoreFor: (relationship) => new MysqlPlanStore(pool, relationship),
        feedStoreFor: (relationship) => new MysqlFeedStore(pool, relationship),
      },
    );
    const owners: string[] = [];
    const characters: string[] = [];
    const relationships: string[] = [];
    const headers = { 'x-only-us-client': '1' };
    const jar = (response: { headers: Record<string, unknown> }) =>
      (response.headers['set-cookie'] as string[]).map((cookie) => cookie.split(';')[0]).join('; ');
    const request = (method: 'GET' | 'POST', url: string, cookie = '', payload?: object) =>
      app.inject({ method, url, headers: { ...headers, cookie }, ...(payload ? { payload } : {}) });
    let triggerName: string | null = null;
    try {
      for (let index = 0; index < 2; index++) {
        const userId = randomUUID();
        const characterId = randomUUID();
        const relationshipId = randomUUID();
        owners.push(userId);
        characters.push(characterId);
        relationships.push(relationshipId);
        await pool.execute('INSERT INTO users(id,display_name) VALUES (?,?)', [
          userId,
          `合成用户${index + 1}`,
        ]);
        await pool.execute('INSERT INTO characters(id,name) VALUES (?,?)', [
          characterId,
          `合成角色${index + 1}`,
        ]);
        await pool.execute(
          'INSERT INTO relationships(id,user_id,character_id,settings) VALUES (?,?,?,?)',
          [relationshipId, userId, characterId, '{}'],
        );
      }
      const cookieA = jar(
        await request('POST', '/api/v1/auth/activate', '', {
          activation: await auth.issue(relationships[0]!),
        }),
      );
      const cookieB = jar(
        await request('POST', '/api/v1/auth/activate', '', {
          activation: await auth.issue(relationships[1]!),
        }),
      );
      const storeA = new MysqlFeedStore(pool, relationships[0]!);
      const storeB = new MysqlFeedStore(pool, relationships[1]!);

      assert.equal((await request('GET', '/api/v1/feed')).statusCode, 401);
      assert.equal(
        (await request('POST', '/api/v1/feed', cookieA, { id: randomUUID(), text: '   ' }))
          .statusCode,
        400,
      );
      assert.equal(
        (
          await request('POST', '/api/v1/feed', cookieA, {
            id: randomUUID(),
            text: '带额外字段',
            visibility: 'private',
          })
        ).statusCode,
        400,
      );
      assert.equal((await request('GET', '/api/v1/feed?cursor=bad', cookieA)).statusCode, 400);

      const firstId = randomUUID();
      const firstInput = { id: firstId, text: '  第一段生活。\n第二行。  ' };
      const first = await request('POST', '/api/v1/feed', cookieA, firstInput);
      assert.equal(first.statusCode, 200);
      assert.equal(first.json().duplicate, false);
      assert.equal(first.json().post.text, '第一段生活。\n第二行。');
      assert.equal(first.json().post.author, 'user');
      assert.equal(first.json().post.responseState, 'queued');
      const duplicate = await request('POST', '/api/v1/feed', cookieA, firstInput);
      assert.equal(duplicate.statusCode, 200);
      assert.equal(duplicate.json().duplicate, true);
      assert.equal(duplicate.json().post.createdAt, first.json().post.createdAt);
      assert.equal(
        (await request('POST', '/api/v1/feed', cookieA, { id: firstId, text: '相同标识不同正文' }))
          .statusCode,
        409,
      );
      const firstTask = await storeA.responseTask(firstId);
      assert.equal(firstTask?.state, 'queued');
      assert.equal(firstTask?.kind, 'feed.respond');
      assert.equal(firstTask?.postId, firstId);
      assert.equal(firstTask?.postVersion, 1);

      const characterId = randomUUID();
      const character = await storeA.publishCharacter({
        id: characterId,
        text: '合成角色发布的动态。',
      });
      assert.equal(character.post.author, 'character');
      assert.equal(character.post.responseState, null);
      assert.equal(await storeA.responseTask(characterId), null);
      assert.equal((await request('GET', '/api/v1/feed', cookieB)).json().posts.length, 0);

      const failId = randomUUID();
      triggerName = `test_feed_fail_${Date.now()}`;
      await pool.query(
        `CREATE TRIGGER ${triggerName} BEFORE INSERT ON feed_response_jobs
         FOR EACH ROW BEGIN
           IF NEW.post_id = '${failId}' THEN
             SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic response job failure';
           END IF;
         END`,
      );
      await assert.rejects(() => storeA.publishUser({ id: failId, text: '任务失败时整体回滚' }));
      await pool.query(`DROP TRIGGER ${triggerName}`);
      triggerName = null;
      const [rolledBack] = await pool.execute<RowDataPacket[]>(
        'SELECT id FROM feed_posts WHERE relationship_id=? AND id=?',
        [relationships[0]!, failId],
      );
      assert.equal(rolledBack.length, 0);

      const publishedIds = new Set<string>([firstId, characterId]);
      for (let index = 0; index < 44; index++) {
        const id = randomUUID();
        const published = await request('POST', '/api/v1/feed', cookieA, {
          id,
          text: `合成时间线动态 ${String(index + 1).padStart(2, '0')}`,
        });
        assert.equal(published.statusCode, 200);
        publishedIds.add(id);
      }
      assert.equal(publishedIds.size, 46);

      const pageOne = await request('GET', '/api/v1/feed?limit=20', cookieA);
      assert.equal(pageOne.statusCode, 200);
      assert.equal(pageOne.json().posts.length, 20);
      assert.equal(pageOne.json().hasMore, true);
      assert.ok(pageOne.json().nextCursor);

      const insertedId = randomUUID();
      const inserted = await request('POST', '/api/v1/feed', cookieA, {
        id: insertedId,
        text: '翻页期间新发布的动态',
      });
      assert.equal(inserted.statusCode, 200);

      const pageTwo = await request(
        'GET',
        `/api/v1/feed?limit=20&cursor=${encodeURIComponent(pageOne.json().nextCursor)}`,
        cookieA,
      );
      assert.equal(pageTwo.statusCode, 200);
      assert.equal(pageTwo.json().posts.length, 20);
      assert.ok(pageTwo.json().nextCursor);
      const pageThree = await request(
        'GET',
        `/api/v1/feed?limit=20&cursor=${encodeURIComponent(pageTwo.json().nextCursor)}`,
        cookieA,
      );
      assert.equal(pageThree.statusCode, 200);
      assert.equal(pageThree.json().posts.length, 6);
      assert.equal(pageThree.json().hasMore, false);
      assert.equal(pageThree.json().nextCursor, null);

      const olderPages = [
        ...pageOne.json().posts,
        ...pageTwo.json().posts,
        ...pageThree.json().posts,
      ];
      const olderIds = olderPages.map((post: { id: string }) => post.id);
      assert.equal(new Set(olderIds).size, olderIds.length);
      assert.deepEqual(new Set(olderIds), publishedIds);
      assert.equal(olderIds.includes(insertedId), false);
      for (let index = 1; index < olderPages.length; index++) {
        const previous = olderPages[index - 1]!;
        const current = olderPages[index]!;
        const previousTime = Date.parse(previous.createdAt);
        const currentTime = Date.parse(current.createdAt);
        assert.ok(previousTime >= currentTime);
        if (previousTime === currentTime) assert.ok(previous.id > current.id);
      }

      const refreshed = await request('GET', '/api/v1/feed?limit=20', cookieA);
      assert.ok(refreshed.json().posts.some((post: { id: string }) => post.id === insertedId));
      const [jobCounts] = await pool.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM feed_response_jobs WHERE relationship_id=?`,
        [relationships[0]!],
      );
      assert.equal(jobCounts[0]?.total, 46);
      assert.equal((await request('GET', '/api/v1/feed', cookieB)).json().posts.length, 0);
      await storeB.publishUser({ id: randomUUID(), text: '另一个关系的动态' });
      assert.equal((await request('GET', '/api/v1/feed', cookieB)).json().posts.length, 1);
      assert.equal((await request('GET', '/api/v1/feed', cookieA)).json().posts.length, 20);
    } finally {
      if (triggerName)
        await pool.query(`DROP TRIGGER IF EXISTS ${triggerName}`).catch(() => undefined);
      await app.close();
      for (const relationship of relationships) {
        await pool.execute('DELETE FROM feed_response_jobs WHERE relationship_id=?', [
          relationship,
        ]);
        await pool.execute('DELETE FROM feed_posts WHERE relationship_id=?', [relationship]);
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
      for (const owner of owners) await pool.execute('DELETE FROM users WHERE id=?', [owner]);
      for (const character of characters)
        await pool.execute('DELETE FROM characters WHERE id=?', [character]);
      await pool.end();
    }
  },
);
