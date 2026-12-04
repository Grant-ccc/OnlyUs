const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdir } = require('node:fs/promises');
const native = process.argv.includes('--native');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const now = new Date().toISOString(),
      today = '2026-12-04',
      cid = randomUUID(),
      eventId = randomUUID();
    const journal = {
      version: 1,
      readIds: [],
      replyReadIds: [],
      published: [],
      state: {
        avatar: 'forest',
        posts: [],
        replies: {},
        habits: [],
        checks: [],
        memos: [{ id: randomUUID(), text: '合成约定：一起看电影', done: false, createdAt: now }],
      },
      daily: {
        today,
        day: today,
        serverTime: now,
        events: [],
        days: [today],
        nextOutingDay: '2026-12-05',
        settings: {
          version: 1,
          nextItem: null,
          schedule: {
            wake: '07:30',
            work: '09:00',
            lunch: '12:15',
            afternoon: '13:30',
            outing: '17:30',
            dinner: '19:00',
            rest: '20:30',
            sleep: '23:30',
          },
        },
        current: { kind: 'rest', label: '休息', since: now, nextAt: null },
      },
    };

    journal.state.posts = [
      {
        id: randomUUID(),
        text: '合成见闻',
        day: today,
        createdAt: now,
        characterReply: { text: '合成回复提醒', createdAt: now },
        replyStatus: 'succeeded',
      },
    ];
    journal.daily.events = [
      {
        id: eventId,
        day: today,
        kind: 'afternoon',
        title: '合成动态',
        text: '合成活动',
        occurredAt: now,
        item: null,
        reaction: null,
      },
    ];
    const original = structuredClone(journal);
    let stale = false,
      reactionWrites = 0,
      loseReaction = false,
      messageWrites = 0,
      activeWrites = 0,
      maxWrites = 0,
      loseMessage = false,
      failBeforeSave = false;
    const messages = [],
      requestIds = [];
    await page.route('**/health', (r) =>
      r.fulfill({
        json: { status: 'ok', database: 'connected', ai: 'configured', mode: 'local-development' },
      }),
    );
    await page.route('**/api/**', async (r) => {
      const req = r.request(),
        path = new URL(req.url()).pathname;
      if (path === '/api/journal') {
        const data = stale ? original : journal;
        stale = false;
        return r.fulfill({ json: structuredClone(data) });
      }
      if (path === '/api/journal/read') return r.fulfill({ json: { ok: true } });
      if (path.includes('/reaction')) {
        reactionWrites++;
        const value = req.postDataJSON().reaction;
        await pause(1800);
        journal.daily.events[0].reaction = value;
        journal.daily.serverTime = new Date().toISOString();
        if (loseReaction) {
          loseReaction = false;
          return r.abort();
        }
        return r.fulfill({ json: structuredClone(journal.daily) });
      }
      if (path === '/api/bootstrap')
        return r.fulfill({
          json: { conversations: [{ id: cid, title: '合成会话', createdAt: now }] },
        });
      if (path === '/api/ai')
        return r.fulfill({ json: { configured: true, model: 'fixture', budget: null } });
      if (path === '/api/chat/overview')
        return r.fulfill({
          json: {
            conversationId: cid,
            unread: 1,
            unreadIds: ['old-other-id'],
            notifications: [{ id: 'old-other-id', conversationId: randomUUID(), sequence: 100 }],
            receipts: {},
          },
        });
      if (path.endsWith('/messages')) {
        if (req.method() === 'POST') {
          messageWrites++;
          activeWrites++;
          maxWrites = Math.max(maxWrites, activeWrites);
          const input = req.postDataJSON();
          requestIds.push(input.clientRequestId);
          await pause(1800);
          activeWrites--;
          if (failBeforeSave) {
            failBeforeSave = false;
            return r.abort();
          }
          let message = messages.find((m) => m.clientRequestId === input.clientRequestId);
          if (!message) {
            message = {
              ...input,
              id: randomUUID(),
              conversationId: cid,
              sequence: messages.length + 1,
              role: 'user',
              status: 'saved',
              createdAt: new Date().toISOString(),
            };
            messages.push(message);
          }
          if (loseMessage) {
            loseMessage = false;
            return r.abort();
          }
          return r.fulfill({ status: 201, json: { message, duplicate: false, ai: 'configured' } });
        }
        const q = new URL(req.url()).searchParams,
          after = Number(q.get('after') || 0);
        return r.fulfill({
          json: {
            messages: messages.filter((m) => m.sequence > after),
            nextCursor: messages.at(-1)?.sequence || 0,
            hasMore: false,
          },
        });
      }
      if (path.endsWith('/reply')) return r.fulfill({ json: { state: 'running' } });
      if (path.endsWith('/read')) return r.fulfill({ json: { ok: true } });
      throw Error('Unexpected fixture path ' + path);
    });
    if (native) {
      await page.addInitScript(() => {
        window.androidBridge = {};
        let listener;
        let savedExport;
        window.__keyboard = (visible) => listener?.({ visible });
        window.__savedExport = () => savedExport;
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
            { name: 'ChatExport', methods: [{ name: 'save', rtype: 'promise' }] },
          ],
          nativeCallback(plugin, method, options, callback) {
            listener = callback;
            callback({ visible: false });
            return 'keyboard';
          },
          async nativePromise(plugin, method, options) {
            if (plugin === 'ChatExport') {
              savedExport = options;
              return { saved: true };
            }
            if (plugin === 'KeyboardState') return;
            if (method === 'connection')
              return { configured: true, server: 'https://192.168.50.10:17402' };
            if (method === 'request') {
              const res = await fetch(options.path, {
                method: options.method,
                headers: { 'Content-Type': 'application/json' },
                ...(options.method === 'POST' ? { body: options.body } : {}),
              });
              return { status: res.status, data: await res.json() };
            }
            return { configured: true, server: 'https://192.168.50.10:17402' };
          },
        };
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.style.setProperty('--safe-area-inset-top', '32px');
          document.documentElement.style.setProperty('--safe-area-inset-bottom', '18px');
        });
      });
    }
    await page.goto((process.env.WEB_URL || 'http://127.0.0.1:17411') + '/');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.getByLabel('有未读的新动态').count(), 0);
    await page.getByText('李泽言回复了你').waitFor();
    await page.getByRole('button', { name: '打开最新动态', exact: true }).click();
    await page.locator('.rf-respond').first().click();
    await page.getByRole('button', { name: '比心', exact: true }).click();
    await page.locator('.rf-reaction-picker').waitFor({ state: 'hidden', timeout: 600 });
    assert.equal(await page.locator('.rf-respond.responded').count(), 1);
    assert.equal(reactionWrites, 1);
    await page.locator('.rf-respond').first().click();
    await page.getByRole('button', { name: '赞', exact: true }).click();
    await page.locator('.rf-reaction-picker').waitFor({ state: 'hidden', timeout: 600 });
    await page.waitForFunction(
      () =>
        !localStorage.getItem('bys:cache:v1:reaction-pending') ||
        localStorage.getItem('bys:cache:v1:reaction-pending') === '{}',
    );
    assert.equal(journal.daily.events[0].reaction, 'like');
    assert.equal(reactionWrites, 2);
    stale = true;
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await pause(300);
    assert(
      (await page.locator('.rf-respond.responded').getAttribute('aria-label')).includes('已回应赞'),
    );
    loseReaction = true;
    await page.locator('.rf-respond').first().click();
    await page.getByRole('button', { name: '抱抱', exact: true }).click();
    await page.getByText('回应待同步', { exact: true }).waitFor();
    await page.reload();
    await page.waitForFunction(
      () => localStorage.getItem('bys:cache:v1:reaction-pending') === '{}',
    );
    assert.equal(journal.daily.events[0].reaction, 'hug');
    await page
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '聊天', exact: true })
      .click();
    await page.getByLabel('聊天消息').waitFor();
    await pause(800);
    assert.equal(
      await page.locator('.journal-nav .journal-unread').count(),
      0,
      'other conversations cannot light the chat badge',
    );
    const input = page.getByLabel('聊天消息');
    await input.fill('第一条合成消息');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    assert.equal(await input.inputValue(), '');
    assert(await input.isEnabled());
    await input.fill('第二条合成消息');
    assert(await page.getByRole('button', { name: '发送', exact: true }).isEnabled());
    await page.getByRole('button', { name: '发送', exact: true }).click();
    assert.equal(await input.inputValue(), '');
    assert.equal(maxWrites, 1, 'messages are sent serially even when the device is busy');
    await input.fill('继续输入的草稿');
    await page.waitForFunction((id) => !localStorage.getItem('bys:outbox:' + id), cid);
    assert.equal(
      await input.inputValue(),
      '继续输入的草稿',
      'a delayed receipt must not erase a newer draft',
    );
    loseMessage = true;
    await input.fill('丢失回执的第三条');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await page.getByRole('button', { name: '重试保存', exact: true }).waitFor();
    await input.fill('排队的第四条');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await page.getByRole('button', { name: '重试保存', exact: true }).click();
    await page.waitForFunction((id) => !localStorage.getItem('bys:outbox:' + id), cid);
    assert.equal(messages.length, 4);
    assert.equal(messageWrites, 5);
    assert.equal(requestIds[2], requestIds[3], 'uncertain messages retain the same request ID');
    assert.deepEqual(
      messages.map((m) => m.text),
      ['第一条合成消息', '第二条合成消息', '丢失回执的第三条', '排队的第四条'],
    );
    failBeforeSave = true;
    await input.fill('重开后保留的待发消息');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await page.getByRole('button', { name: '重试保存', exact: true }).waitFor();
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await page.getByRole('button', { name: '重试保存', exact: true }).waitFor();
    await page.getByText('重开后保留的待发消息', { exact: true }).waitFor();
    await page.getByRole('button', { name: '重试保存', exact: true }).click();
    await page.waitForFunction((id) => !localStorage.getItem('bys:outbox:' + id), cid);
    assert.equal(messages.length, 5);
    assert.equal(requestIds.at(-1), requestIds.at(-2));
    assert.equal(await page.locator('.journal-nav .journal-unread').count(), 0);
    assert.deepEqual(errors, []);
    await mkdir('.local/screenshots', { recursive: true });
    await page.screenshot({
      path: '.local/screenshots/mobile-feedback-v2' + (native ? '-native' : '') + '.png',
    });
    console.log(
      'PASS ' +
        (native ? 'simulated Android' : 'web') +
        ': immediate reactions, latest choice wins, stale reads, lost receipts, nonblocking FIFO messages, draft retention, request dedupe, scoped badge, reply-only preview reminder. Synthetic only.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
