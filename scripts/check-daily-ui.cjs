// Run only against an isolated test database, with real models disabled.
const { chromium } = require('playwright');
const { mkdir } = require('node:fs/promises');
const assert = require('node:assert/strict');
if (process.env.DAILY_UI_TEST !== '1')
  throw new Error('Use DAILY_UI_TEST=1 with an isolated database only.');
(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: 'msedge' }),
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [],
      base = `http://127.0.0.1:${process.env.WEB_PORT || 17400}`;
    let generations = 0;
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/api/conversations/**/reply', (route) => {
      generations++;
      return route.abort();
    });
    const health = await (await page.request.get(`${base}/health`)).json();
    assert.equal(health.ai, 'not-configured', 'Real model must be disabled for this check');
    await page.goto(base);
    await page.waitForLoadState('networkidle');
    await page.getByRole('region', { name: '此时此刻' }).waitFor();
    const initial = await (await page.request.get(`${base}/api/daily`)).json();
    assert.ok(initial.events.length, 'Use a daytime fixture to exercise reactions');
    const entry = page.locator('.daily-entry').first();
    if (
      (await entry.getByRole('button', { name: '收到啦' }).getAttribute('aria-pressed')) === 'true'
    ) {
      await entry.getByRole('button', { name: '收到啦' }).click();
      await page.getByRole('status').filter({ hasText: '回应已收回' }).waitFor();
    }
    await entry.getByRole('button', { name: '收到啦' }).click();
    await page.getByRole('status').filter({ hasText: '这份回应留在这条日常旁边了' }).waitFor();
    await page.reload();
    await page.getByRole('region', { name: '此时此刻' }).waitFor();
    assert.equal(
      await page
        .locator('.daily-entry')
        .first()
        .getByRole('button', { name: '收到啦' })
        .getAttribute('aria-pressed'),
      'true',
    );
    const itemName = initial.settings.nextItem === 'book' ? '相机' : '一本书';
    await page
      .getByRole('group', { name: '选择随身物品' })
      .getByRole('button', { name: new RegExp(itemName) })
      .click();
    await page
      .getByRole('status')
      .filter({ hasText: `已选好${itemName}` })
      .waitFor();
    await page.reload();
    await page.getByRole('region', { name: '此时此刻' }).waitFor();
    assert.equal(
      await page
        .getByRole('group', { name: '选择随身物品' })
        .getByRole('button', { name: new RegExp(itemName) })
        .getAttribute('aria-pressed'),
      'true',
    );
    const afterItem = await (await page.request.get(`${base}/api/daily`)).json();
    assert.deepEqual(
      afterItem.events.map((e) => e.text),
      initial.events.map((e) => e.text),
    );
    await page.getByText('看看他的作息', { exact: false }).click();
    await page.getByLabel('上午工作', { exact: true }).fill('23:59');
    await page.getByRole('button', { name: '保存明天的作息', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: '先后顺序' }).waitFor();
    await page.getByLabel('上午工作', { exact: true }).fill('09:10');
    await page.getByRole('button', { name: '保存明天的作息', exact: true }).click();
    await page.getByRole('status').filter({ hasText: '明天起，按新的作息安排' }).waitFor();
    const afterSchedule = await (await page.request.get(`${base}/api/daily`)).json();
    assert.equal(afterSchedule.settings.schedule.work, '09:10');
    assert.deepEqual(
      afterSchedule.events.map((e) => e.occurredAt),
      initial.events.map((e) => e.occurredAt),
    );
    await page.getByText('看看他的作息', { exact: false }).click();
    await page.locator('.page-scroll').evaluate((element) => {
      element.scrollTop = 0;
    });
    await mkdir('.local/screenshots', { recursive: true });
    await page.screenshot({ path: '.local/screenshots/daily-life-live.png' });
    await page.getByRole('region', { name: '出门带什么' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: '.local/screenshots/daily-life-items.png' });
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const overflow = await page
        .locator('.phone')
        .evaluate((el) => el.scrollWidth > el.clientWidth);
      assert.equal(overflow, false, `No horizontal overflow at ${width}px`);
    }
    await page.route('**/api/daily*', (route) =>
      route.fulfill({
        status: 503,
        json: { error: { code: 'DAILY_UNAVAILABLE', message: '合成故障' } },
      }),
    );
    await page.reload();
    await page.getByRole('alert').filter({ hasText: '暂时没连上' }).waitFor();
    assert.equal(await page.getByRole('region', { name: '此时此刻' }).count(), 0);
    assert.equal(generations, 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS: live daily feed, persisted reactions/item, next-day schedule, immutable history, small screens and explicit failure; no model calls. Not an Android device test.',
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
