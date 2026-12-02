const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdir } = require('node:fs/promises');
const base = process.env.WEB_URL || 'http://127.0.0.1:17430';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } }),
      errors = [];
    if (process.env.BYS_NATIVE_TEST === '1')
      await p.addInitScript(() => {
        window.androidBridge = {};
        let listener;
        window.__keyboard = (visible) => listener?.({ visible });
        window.Capacitor = {
          getPlatform: () => 'android',
          isNativePlatform: () => true,
          PluginHeaders: [
            {
              name: 'LanApi',
              methods: ['connection', 'configure', 'forget', 'request'].map((name) => ({
                name,
                rtype: 'promise',
              })),
            },
            {
              name: 'KeyboardState',
              methods: [
                { name: 'addListener', rtype: 'callback' },
                { name: 'removeListener', rtype: 'promise' },
              ],
            },
          ],
          nativeCallback(plugin, method, options, callback) {
            listener = callback;
            callback({ visible: false });
            return 'keyboard';
          },
          async nativePromise(plugin, method, options) {
            if (plugin === 'KeyboardState') return;
            if (method === 'request') {
              const r = await fetch(options.path, {
                method: options.method,
                headers: { 'Content-Type': 'application/json' },
                ...(options.method === 'POST' ? { body: options.body } : {}),
              });
              return { status: r.status, data: await r.json() };
            }
            return { configured: true, server: 'https://192.168.50.10:17402' };
          },
        };
      });
    p.on('pageerror', (e) => errors.push(e.message));
    const data = await (await p.request.get(base + '/api/journal')).json();
    data.state.posts = [];
    data.state.replies = {};
    data.readIds = [];
    data.published = Array.from({ length: 3 }, (_, i) => ({
      id: randomUUID(),
      day: data.daily.today,
      text: `合成动态 ${i}`,
      createdAt: new Date(Date.now() - i * 60000).toISOString(),
    }));
    let delayReads = 0,
      writes = 0,
      loseNextResponse = false;
    let staleJournalOnce = null;
    const accepted = new Set();
    await p.route('**/api/journal', async (r) => {
      if (r.request().method() === 'GET' && staleJournalOnce) {
        const stale = staleJournalOnce;
        staleJournalOnce = null;
        await r.fulfill({ json: stale });
        return;
      }
      if (r.request().method() === 'POST') {
        const c = r.request().postDataJSON();
        writes++;
        await sleep(1800);
        if (!accepted.has(c.requestId)) {
          accepted.add(c.requestId);
          data.state.replies[c.action.eventId] = {
            text: c.action.text,
            createdAt: new Date().toISOString(),
          };
          data.version++;
        }
        if (loseNextResponse) {
          loseNextResponse = false;
          await r.abort();
          return;
        }
      } else if (delayReads) await sleep(delayReads);
      await r.fulfill({ json: data });
    });
    await p.route('**/api/journal/read', async (r) => {
      data.readIds = [...new Set([...data.readIds, ...(r.request().postDataJSON().ids || [])])];
      data.replyReadIds = [
        ...new Set([...(data.replyReadIds || []), ...(r.request().postDataJSON().replyIds || [])]),
      ];
      await r.fulfill({ json: { ok: true } });
    });
    const cid = randomUUID(),
      all = Array.from({ length: 26 }, (_, i) => ({
        id: randomUUID(),
        sequence: i + 1,
        conversationId: cid,
        clientRequestId: null,
        role: i % 2 ? 'assistant' : 'user',
        text: `合成聊天 ${i + 1}`,
        status: 'saved',
        createdAt: new Date(Date.now() - 1800000 + i * 1000).toISOString(),
        version: 1,
      }));
    for (let i = 1; i < all.length; i += 2) all[i].replyToMessageId = all[i - 1].id;
    const receipts = {},
      queries = [],
      readBatches = [];
    let notificationSequence = 0;
    await p.route('**/health', (r) =>
      r.fulfill({
        json: { status: 'ok', database: 'connected', ai: 'configured', mode: 'local-development' },
      }),
    );
    await p.route('**/api/bootstrap', (r) =>
      r.fulfill({
        json: { conversations: [{ id: cid, title: '合成会话', createdAt: all[0].createdAt }] },
      }),
    );
    await p.route('**/api/ai', (r) =>
      r.fulfill({ json: { configured: true, model: 'fixture', budget: null } }),
    );
    await p.route('**/api/chat/overview', (r) => {
      const incoming = all.filter(
        (m) => m.role === 'assistant' && !receipts[m.id] && m.sequence > notificationSequence,
      );
      const ids = incoming.map((m) => m.id);
      return r.fulfill({
        json: {
          unread: ids.length,
          unreadIds: ids,
          notifications: incoming.map((m) => ({
            id: m.id,
            conversationId: cid,
            sequence: m.sequence,
          })),
          receipts,
        },
      });
    });
    await p.route('**/api/conversations/*/read', async (r) => {
      readBatches.push({ ids: r.request().postDataJSON().ids || [], at: Date.now() });
      for (const id of r.request().postDataJSON().ids || []) {
        receipts[id] = new Date().toISOString();
        notificationSequence = Math.max(
          notificationSequence,
          all.find((m) => m.id === id)?.sequence || 0,
        );
      }
      await r.fulfill({ json: { ok: true } });
    });
    await p.route('**/api/conversations/*/messages?*', async (r) => {
      const q = new URL(r.request().url()).searchParams;
      queries.push(Object.fromEntries(q));
      if (delayReads) await sleep(delayReads);
      const limit = Number(q.get('limit')),
        before = q.get('before'),
        after = q.get('after');
      let rows = before
        ? all.filter((m) => m.sequence < Number(before))
        : after !== null
          ? all.filter((m) => m.sequence > Number(after))
          : all;
      const reverse = before !== null || q.get('latest') === '1',
        hasMore = rows.length > limit;
      rows = reverse ? rows.slice(-limit) : rows.slice(0, limit);
      await r.fulfill({
        json: {
          messages: rows,
          hasMore,
          nextCursor: (reverse ? rows[0]?.sequence : rows.at(-1)?.sequence) || 0,
        },
      });
    });
    await p.route('**/api/conversations/*/messages/*/reply*', (r) =>
      r.fulfill({ json: { state: 'succeeded', message: all.at(-1) } }),
    );
    await p.goto(base);
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).click();
    await p.locator('.rf-moment').first().waitFor();
    await p.waitForTimeout(700);
    await p.locator('.rf-comment-button').first().click();
    await p.getByLabel('回复内容', { exact: true }).fill('即时显示的合成回复');
    if (process.env.BYS_NATIVE_TEST === '1') {
      await p.evaluate(() => window.__keyboard(true));
      assert.equal(await p.locator('.journal-nav').count(), 0);
      assert.equal(
        await p.locator('.rf-reply-sheet').evaluate((e) => getComputedStyle(e).bottom),
        '0px',
      );
    }
    await p.locator('.rf-reply-sheet').getByRole('button', { name: '发送', exact: true }).click();
    await p.getByText('即时显示的合成回复', { exact: true }).waitFor({ timeout: 800 });
    assert.equal(await p.locator('.rf-reply-sheet').count(), 0);
    if (process.env.BYS_NATIVE_TEST === '1') await p.evaluate(() => window.__keyboard(false));
    assert.equal(await p.getByText('上次保存结果尚未确认。', { exact: true }).count(), 0);
    await p.waitForTimeout(2200);
    assert.equal(writes, 1);
    assert.equal(accepted.size, 1);
    loseNextResponse = true;
    await p.locator('.rf-comment-button').first().click();
    await p.getByLabel('回复内容', { exact: true }).fill('丢失响应后的合成回复');
    await p.locator('.rf-reply-sheet').getByRole('button', { name: '发送', exact: true }).click();
    await p.getByText('丢失响应后的合成回复', { exact: true }).waitFor({ timeout: 800 });
    await p.waitForTimeout(2200);
    assert(await p.evaluate(() => !!localStorage.getItem('bys:journal-pending')));
    await p.reload();
    await p.waitForFunction(() => !localStorage.getItem('bys:journal-pending'));
    assert.equal(accepted.size, 2);
    assert.equal(Object.keys(data.state.replies).length, 2);
    assert.equal(writes, 3);
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).click();
    await p.locator('.rf-main').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await p.waitForTimeout(600);
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '日常记录', exact: true })
      .click();
    await p.waitForTimeout(500);
    assert.equal(await p.getByLabel('有未读的新动态').count(), 0);
    delayReads = 2500;
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.getByText('合成动态 0', { exact: true }).waitFor({ timeout: 1200 });
    assert.equal(await p.getByText('待连接', { exact: true }).count(), 0);
    delayReads = 0;
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '聊天', exact: true })
      .click();
    await p.getByText('合成聊天 26', { exact: true }).waitFor();
    assert.equal(await p.locator('.message').count(), 10);
    assert.equal(
      await p.locator('.message.him .message-state').filter({ hasText: '未读' }).count(),
      5,
    );
    assert.equal(
      readBatches.length,
      0,
      'opening chat does not instantly mark visible messages read',
    );
    await p.waitForFunction(
      () =>
        document.querySelectorAll('.message.him .message-state').length &&
        [...document.querySelectorAll('.message.him .message-state')].some((e) =>
          e.textContent.includes('已读'),
        ),
    );
    assert(readBatches[0].ids.length <= 2);
    const firstSequences = readBatches[0].ids.map((id) => all.find((m) => m.id === id).sequence);
    assert.deepEqual(
      firstSequences,
      [...firstSequences].sort((a, b) => a - b),
    );
    const firstReadIds = new Set(readBatches[0].ids);
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('.message.him .message-state')].filter((e) =>
          e.textContent.includes('已读'),
        ).length > 2,
    );
    assert(readBatches.length >= 2);
    const newRead = readBatches.find((b) => b.ids.some((id) => !firstReadIds.has(id)));
    assert(
      newRead.at - readBatches[0].at >= 900,
      'visible messages are read in separate timed batches',
    );
    assert.equal(
      await p.locator('.topbar').getByRole('button', { name: '设置', exact: true }).count(),
      0,
    );
    assert.equal(await p.getByText('消息已送达', { exact: true }).count(), 0);
    assert.equal(await p.getByText('这一段对话已收好，下次聊点新的。', { exact: true }).count(), 0);
    await p.locator('.chat-history').evaluate((e) => (e.scrollTop = 0));
    await p.getByText('合成聊天 7', { exact: true }).waitFor();
    assert.equal(await p.locator('.message').count(), 20);
    assert(queries.some((q) => q.latest === '1' && q.limit === '10'));
    assert(queries.some((q) => q.before === '17' && q.limit === '10'));
    assert(queries.filter((q) => q.after !== undefined).every((q) => Number(q.after) >= 26));
    await p.waitForTimeout(600);
    delayReads = 2500;
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.getByText('合成聊天 26', { exact: true }).waitFor({ timeout: 1200 });
    assert.equal(await p.getByText('正在读取聊天…', { exact: true }).count(), 0);
    delayReads = 0;
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '日常记录', exact: true })
      .click();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    assert.equal(await p.getByLabel('有未查看的新聊天消息').count(), 0);
    assert(!receipts[all[1].id], 'old unviewed history keeps its actual unread status');
    await p.reload();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    assert.equal(
      await p.getByLabel('有未查看的新聊天消息').count(),
      0,
      'badge remains cleared outside chat after reload',
    );
    const fresh = {
      ...all.at(-1),
      id: randomUUID(),
      sequence: 27,
      text: '新收到的合成聊天',
      createdAt: new Date().toISOString(),
    };
    all.push(fresh);
    await p.reload();
    await p.getByLabel('有未查看的新聊天消息').waitFor();
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '聊天', exact: true })
      .click();
    await p.getByText(fresh.text, { exact: true }).waitFor();
    assert.equal(
      await p.getByLabel('有未查看的新聊天消息').count(),
      1,
      'clicking the chat tab does not pretend the message was read',
    );
    const freshBubble = p.locator('.message.him').filter({ hasText: fresh.text });
    assert(await freshBubble.locator('.message-receipt').isVisible());
    assert.equal(
      await freshBubble.locator('.message-receipt').evaluate((e) => getComputedStyle(e).fontSize),
      '11px',
    );
    await freshBubble.getByLabel('李泽言消息已读', { exact: true }).waitFor();
    assert.equal(await p.getByLabel('有未查看的新聊天消息').count(), 0);
    await mkdir('.local/screenshots', { recursive: true });
    await p.screenshot({ path: '.local/screenshots/notifications-chat-state.png' });
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '日常记录', exact: true })
      .click();
    const ownId = randomUUID();
    data.state.posts.unshift({
      id: ownId,
      text: '合成旧留言',
      day: data.daily.today,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    });
    data.version++;
    await p.reload();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    assert.equal(await p.getByLabel('有未读的新动态').count(), 0);
    data.state.posts[0].characterReply = {
      text: '给你的合成新回复',
      createdAt: new Date().toISOString(),
    };
    data.state.posts[0].replyStatus = 'succeeded';
    data.version++;
    await p.reload();
    await p.getByText('李泽言回复了你', { exact: false }).waitFor();
    assert.equal(await p.getByLabel('有未读的新动态').count(), 1);
    await p.waitForTimeout(600);
    assert(
      !data.replyReadIds.includes(ownId),
      'the home preview notice does not pre-read the reply',
    );
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).click();
    await p.getByText('给你的合成新回复', { exact: true }).waitFor();
    const staleReplySnapshot = structuredClone(data);
    await p.waitForFunction(
      (id) => JSON.parse(localStorage.getItem('bys:cache:v1:journal')).replyReadIds.includes(id),
      ownId,
    );
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '日常记录', exact: true })
      .click();
    assert.equal(await p.getByLabel('有未读的新动态').count(), 0);
    await p.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem('bys:cache:v1:journal-reply-read-queue') || '[]').length ===
        0,
    );
    staleJournalOnce = staleReplySnapshot;
    const staleResponse = p.waitForResponse(
      (r) => r.url().endsWith('/api/journal') && r.request().method() === 'GET',
    );
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await staleResponse;
    await p.waitForTimeout(100);
    assert.equal(
      await p.getByLabel('有未读的新动态').count(),
      0,
      'an older snapshot must not undo an acknowledged reply read',
    );
    await p.reload();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    assert.equal(
      await p.getByLabel('有未读的新动态').count(),
      0,
      'read reply badge stays cleared across exit and reload',
    );
    assert.equal(await p.getByLabel('有未查看的新聊天消息').count(), 0);
    await mkdir('.local/screenshots', { recursive: true });
    await p.screenshot({ path: '.local/screenshots/notifications-home.png' });
    assert.deepEqual(errors, []);
    console.log(
      'PASS: optimistic reply without save popup, viewport read badges, cached home/chat before delayed network, 10-message cursor pages, incremental polling, silent archive/delivery and no redundant chat gear.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
