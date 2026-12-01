const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdir } = require('node:fs/promises');
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const base = 'http://127.0.0.1:17430';
    assert.equal((await (await p.request.get(base + '/health')).json()).ai, 'not-configured');
    const data = await (await p.request.get(base + '/api/journal')).json();
    const now = Date.now();
    data.state.posts = Array.from({ length: 3 }, (_, i) => ({
      id: randomUUID(),
      text: '合成主页内容 ' + i,
      day: data.daily.today,
      createdAt: new Date(now - i * 1000).toISOString(),
    }));
    data.daily.events = Array.from({ length: 25 }, (_, i) => ({
      id: randomUUID(),
      day: data.daily.today,
      kind: 'afternoon',
      title: '合成日程 ' + i,
      text: '合成日程内容 ' + i,
      occurredAt: new Date(now - (25 - i) * 60000).toISOString(),
      item: null,
      reaction: null,
    }));
    await p.route('**/api/journal', (r) => r.fulfill({ json: data }));
    await p.route('**/api/chat/overview', (r) => r.fulfill({ json: { unread: 1, receipts: {} } }));
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base);
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).waitFor();
    await p.waitForTimeout(250);
    assert.equal(await p.locator('.journal-nav button').count(), 5);
    assert.equal(await p.locator('.rf-moment-summary').count(), 2);
    const identity = await p.locator('.rf-home-identity').boundingBox();
    await p.locator('.rf-home-sheet').evaluate((e) => (e.scrollTop = e.scrollHeight));
    assert.deepEqual(await p.locator('.rf-home-identity').boundingBox(), identity);
    await mkdir('.local/screenshots', { recursive: true });
    await p.screenshot({ path: '.local/screenshots/mobile-feedback-home.png' });
    await p.getByRole('button', { name: '打开最新动态', exact: true }).click();
    await p.waitForTimeout(100);
    const atBottom = await p
      .locator('.rf-activity-scroll')
      .evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
    assert(atBottom < 2);
    await p.screenshot({ path: '.local/screenshots/mobile-feedback-activity.png' });
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '设置', exact: true })
      .click();
    await p.waitForURL('**/legacy.html#settings');
    await p.getByRole('heading', { name: '我们的设置', exact: true }).waitFor();
    assert(await p.locator('.journal-nav').isVisible());
    assert.equal(await p.getByRole('button', { name: '返回日常', exact: true }).isVisible(), false);
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '聊天', exact: true })
      .click();
    await p.getByLabel('聊天消息').waitFor();
    assert((await p.getByLabel('聊天消息').boundingBox()).height <= 42);
    await p.screenshot({ path: '.local/screenshots/mobile-feedback-chat.png' });
    assert.deepEqual(errors, []);
    console.log(
      'PASS: five destinations, compact two-post preview, fixed portraits, latest schedule, settings navigation, slim composer, no browser errors.',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
