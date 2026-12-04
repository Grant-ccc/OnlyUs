const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdir } = require('node:fs/promises');
const native = process.argv.includes('--native');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [],
      mutations = [];
    let messageReads = 0,
      offline = false,
      unread = 0;
    page.on('pageerror', (e) => errors.push(e.message));
    const id = randomUUID(),
      now = new Date().toISOString();
    const message = {
      id: randomUUID(),
      conversationId: id,
      clientRequestId: null,
      sequence: 1,
      role: 'assistant',
      text: '合成设置与导出检查',
      status: 'saved',
      createdAt: now,
    };
    await page.route('**/health', (r) =>
      r.fulfill({
        json: {
          status: offline ? 'degraded' : 'ok',
          database: offline ? 'unavailable' : 'connected',
          ai: 'configured',
          mode: 'local-development',
        },
      }),
    );
    await page.route('**/api/**', async (r) => {
      const req = r.request(),
        path = new URL(req.url()).pathname;
      if (req.method() !== 'GET') mutations.push(path);
      let data = {};
      if (path === '/api/bootstrap')
        data = { conversations: [{ id, title: '合成设置会话', createdAt: now }] };
      else if (path.endsWith('/messages')) {
        messageReads++;
        const after = Number(new URL(req.url()).searchParams.get('after') || 0);
        data = { messages: after ? [] : [message], nextCursor: 1, hasMore: false };
      } else if (path === '/api/ai')
        data = {
          configured: true,
          model: 'synthetic',
          budget: { spent: 1.2345, limit: 20, reserved: 0.05, currency: 'CNY' },
        };
      else if (path === '/api/chat/overview')
        data = { unread, unreadIds: unread ? [message.id] : [], receipts: {} };
      else if (path === '/api/memories') data = { memories: [] };
      await r.fulfill({ json: data });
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
    await page.goto((process.env.WEB_URL || 'http://127.0.0.1:17411') + '/legacy.html#settings');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.settings-row').count(), 5);
    assert.equal(await page.locator('.settings-row-value[data-tone="ready"]').count(), 2);
    assert(!(await page.locator('#screen').innerText()).includes('MySQL'));
    const bodyFont = await page
      .locator('.settings-row-label')
      .first()
      .evaluate((e) => getComputedStyle(e).fontFamily);
    assert(bodyFont.includes('sans-serif'));
    const reads = messageReads;
    await page.waitForTimeout(3300);
    assert.equal(messageReads, reads, 'settings must not poll full chat history');
    unread = 1;
    await page.locator('.journal-unread').waitFor({ timeout: 12000 });
    assert.equal(messageReads, reads, 'badge updates must not fetch full history');
    await mkdir('.local/screenshots', { recursive: true });
    await page.screenshot({
      path: '.local/screenshots/settings-refined' + (native ? '-native' : '') + '.png',
    });
    await page.getByRole('button', { name: /文字模型/ }).click();
    const budget = page.locator('.settings-budget');
    assert.equal(await budget.getAttribute('open'), null);
    assert((await budget.locator('summary').innerText()).includes('1.23 /'));
    await budget.locator('summary').click();
    await page.getByText(/进行中的回复预留/).waitFor();
    await page.screenshot({
      path: '.local/screenshots/settings-refined-model' + (native ? '-native' : '') + '.png',
    });
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    if (native) {
      await page.getByRole('button', { name: /电脑连接/ }).click();
      await page.locator('.settings-pairing > summary').click();
      const input = page.getByLabel('电脑连接配置');
      await input.fill('合成连接草稿');
      assert.equal(await input.evaluate((e) => getComputedStyle(e).fontSize), '16px');
      const save = await page
        .getByRole('button', { name: '保存并连接', exact: true })
        .boundingBox();
      const disconnect = await page
        .getByRole('button', { name: '解除本机连接', exact: true })
        .boundingBox();
      assert(disconnect.y > save.y + save.height + 24);
      await page.screenshot({ path: '.local/screenshots/settings-refined-pairing.png' });
      await page.getByRole('button', { name: '返回设置', exact: true }).click();
      await page.evaluate(() => {
        location.hash = 'settings/pairing';
      });
      await page.getByRole('heading', { name: '电脑连接', exact: true }).waitFor();
      assert.equal(await page.getByLabel('电脑连接配置').inputValue(), '合成连接草稿');
      await page.getByRole('button', { name: '返回设置', exact: true }).click();
    }
    // A short viewport makes both the index and expanded detail scrollable.
    await page.setViewportSize({ width: 390, height: 360 });
    await page.locator('.settings-index').evaluate((e) => {
      e.scrollTop = 60;
    });
    await page.waitForTimeout(80);
    const indexTop = await page.locator('.settings-index').evaluate((e) => e.scrollTop);
    await page.getByRole('button', { name: /文字模型/ }).click();
    assert(
      await page.locator('.settings-budget').evaluate((e) => e.open),
      'expanded budget survives navigation',
    );
    await page.locator('[data-reading-key="model-info"] summary').click();
    await page.locator('.settings-detail').evaluate((e) => {
      e.scrollTop = 80;
    });
    await page.waitForTimeout(80);
    const detailTop = await page.locator('.settings-detail').evaluate((e) => e.scrollTop);
    assert(detailTop > 0);
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    assert(
      Math.abs((await page.locator('.settings-index').evaluate((e) => e.scrollTop)) - indexTop) < 2,
    );
    await page.getByRole('button', { name: /文字模型/ }).click();
    assert(
      Math.abs((await page.locator('.settings-detail').evaluate((e) => e.scrollTop)) - detailTop) <
        2,
    );
    await page.reload();
    await page.waitForFunction(
      (top) => Math.abs(document.querySelector('.settings-detail').scrollTop - top) < 2,
      detailTop,
    );
    assert(
      await page.locator('.settings-budget').evaluate((e) => e.open),
      'expanded async budget survives reload',
    );
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      await page.getByRole('button', { name: /文字模型/ }).click();
      await page.locator('.settings-budget summary').click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole('button', { name: '返回设置', exact: true }).click();
    }
    const timings = await page.evaluate(async () => {
      const frames = [];
      for (let i = 0; i < 8; i++) {
        let start = performance.now();
        [...document.querySelectorAll('.settings-row')]
          .find((e) => e.textContent.includes('关于应用'))
          .click();
        await new Promise(requestAnimationFrame);
        frames.push(performance.now() - start);
        start = performance.now();
        document.querySelector('.settings-back').click();
        await new Promise(requestAnimationFrame);
        frames.push(performance.now() - start);
      }
      return frames;
    });
    await page.getByRole('button', { name: /电脑连接/ }).click();
    offline = true;
    await page.getByRole('button', { name: '重新连接与读取历史', exact: true }).click();
    await page.getByRole('heading', { name: '连接需要检查', exact: true }).waitFor();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    assert.equal(await page.locator('.settings-row-value[data-tone="error"]').count(), 1);
    await page.getByRole('button', { name: /电脑连接/ }).click();
    offline = false;
    await page.getByRole('button', { name: '重新连接与读取历史', exact: true }).click();
    await page.getByRole('heading', { name: '电脑已连接', exact: true }).waitFor();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    await page.getByRole('button', { name: '聊天记录', exact: true }).click();
    if (native) {
      await page.getByRole('button', { name: '导出聊天记录（TXT）', exact: true }).click();
      await page.waitForFunction(() => !!window.__savedExport());
      assert((await page.evaluate(() => window.__savedExport())).text.includes(message.text));
    } else {
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: '导出聊天记录（TXT）', exact: true }).click();
      assert((await pending).suggestedFilename().endsWith('.txt'));
    }
    const resumed = page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('/messages'));
    await page
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '聊天', exact: true })
      .click();
    await resumed;
    assert.deepEqual(
      mutations,
      [],
      'UI navigation/export must never invoke a paid generation or mutate data',
    );
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        mode: native ? 'simulated-android' : 'web',
        checks:
          'merged connection/legacy link, rounded budget, scroll/disclosure return/reload, narrow screen, status recovery, live badge, chat resume, export',
        switchToFrameMs: { median: timings.sort((a, b) => a - b)[8], max: Math.max(...timings) },
        note: 'Desktop headless measurements; real phone performance not verified.',
      }),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
