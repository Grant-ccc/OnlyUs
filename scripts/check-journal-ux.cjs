const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
if (process.env.JOURNAL_UI_TEST !== '1') throw Error('Isolated synthetic database only');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const base = 'http://127.0.0.1:17420';
    assert.equal((await (await page.request.get(base + '/health')).json()).ai, 'not-configured');
    await page.goto(base);
    await page.waitForLoadState('networkidle');
    const click = (name) => page.getByRole('button', { name, exact: true }).click(),
      tab = (name) => page.getByRole('tab', { name, exact: true }).click();
    await tab('备忘录');
    for (const text of ['合成位置 A', '合成位置 B']) {
      await click('添加备忘录');
      await page.getByLabel('事件', { exact: true }).fill(text);
      await click('记下来');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    const title = () => page.locator('.rf-memo-note > strong').allTextContents();
    const before = await title();
    assert.equal(before[0], '合成位置 B');
    await click('完成：合成位置 B');
    await page.locator('.rf-memo-note.done').filter({ hasText: '合成位置 B' }).waitFor();
    assert.deepEqual(await title(), before);
    await page
      .getByRole('article')
      .filter({ hasText: '合成位置 B' })
      .getByRole('button', { name: '写下心得 ↗' })
      .click();
    await page.getByLabel('完成后的心得').fill('合成心得：今天一起完成了小事。');
    await click('保存心得');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.locator('.rf-note-reflection').filter({ hasText: '合成心得' }).waitFor();
    assert.deepEqual(await title(), before);
    await page.waitForTimeout(11000);
    assert.deepEqual(await title(), before);
    const add = await page.getByRole('button', { name: '添加备忘录' }).boundingBox();
    const svg = await page.getByRole('button', { name: '添加备忘录' }).locator('svg').boundingBox();
    assert(Math.abs(add.x + add.width / 2 - svg.x - svg.width / 2) < 1);
    assert(Math.abs(add.y + add.height / 2 - svg.y - svg.height / 2) < 1);
    await page.screenshot({ path: '.local/screenshots/revision-memos.png' });
    await tab('习惯打卡');
    assert.equal(await page.locator('.rf-habit-content .rf-manage').count(), 0);
    assert.equal(
      await page.locator('.rf-page-heading').getByRole('button', { name: '编辑习惯' }).count(),
      1,
    );
    await click('编辑习惯');
    await page.getByRole('dialog').waitFor();
    await click('关闭弹窗');
    await page.screenshot({ path: '.local/screenshots/revision-habits.png' });
    await tab('备忘录');
    assert.equal((await title())[0], '合成位置 A');
    await tab('日常记录');
    await click('打开最新动态');
    const frame = page.locator('.rf-activity-fixed > .rf-panel'),
      heading = frame.locator('.rf-panel-heading');
    const beforeFrame = await frame.boundingBox(),
      beforeHeading = await heading.boundingBox(),
      dock = await page.locator('.rf-trip-dock').boundingBox();
    await page.locator('.rf-activity-scroll').evaluate((e) => (e.scrollTop = e.scrollHeight));
    assert.deepEqual(await frame.boundingBox(), beforeFrame);
    assert.deepEqual(await heading.boundingBox(), beforeHeading);
    assert.deepEqual(await page.locator('.rf-trip-dock').boundingBox(), dock);
    assert.equal(await page.locator('.rf-trip-dock .rf-panel').count(), 0);
    assert.equal(await page.locator('.rf-trip-dock .rf-trip').count(), 2);
    await page.screenshot({ path: '.local/screenshots/revision-activity.png' });
    await page.setViewportSize({ width: 360, height: 700 });
    await page.screenshot({ path: '.local/screenshots/revision-activity-small.png' });
    assert.equal(
      await page.locator('.rf-main').evaluate((e) => e.scrollHeight > e.clientHeight + 1),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      'UX passed: deferred memo ordering, visible reflection, centered add icon, header edit, stable frame and dock.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
