// Run only against the dedicated synthetic database with AI disabled.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { mkdir } = require('node:fs/promises');
if (process.env.JOURNAL_UI_TEST !== '1')
  throw Error('Use JOURNAL_UI_TEST=1 with an isolated synthetic database.');
const base = 'http://127.0.0.1:17420';
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    const health = await (await page.request.get(base + '/health')).json();
    assert.equal(health.ai, 'not-configured');
    assert.equal(health.database, 'connected');
    const read = async () => {
      const r = await page.request.get(base + '/api/journal');
      assert.equal(r.status(), 200);
      return r.json();
    };
    let initial = await read();
    assert.equal(initial.state.posts.length, 0, 'test requires clean synthetic journal');
    assert(initial.published.length > 0);
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    await page.goto(base);
    await page.getByRole('button', { name: '打开此时此刻' }).waitFor();
    await page.waitForFunction(
      () => !document.querySelector('.rf-preview-ribbon')?.textContent.includes('正在'),
    );
    await click('换一对头像');
    await click('使用兔耳与猫耳头像');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.reload();
    await page.locator('[data-avatar-pair=ears]').first().waitFor();
    await click('打开此时此刻');
    await page.locator('.rf-comment-button').first().click();
    await page.getByLabel('回复内容', { exact: true }).fill('合成回复：收到啦。');
    await page
      .getByRole('region', { name: '回复此时此刻' })
      .getByRole('button', { name: '发送', exact: true })
      .click();
    await page.getByRole('region', { name: '回复此时此刻' }).waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.rf-moment').first().locator('.rf-comment-button').count(), 0);
    await click('发布此时此刻');
    await click('记录心情');
    await click('想你');
    await click('发布心情');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await click('发布此时此刻');
    assert.equal(await page.getByRole('button', { name: '今天已记录心情' }).isDisabled(), true);
    await click('分享见闻');
    await page.getByLabel('今天的小事').fill('合成界面见闻');
    await click('发布见闻');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await click('共享相册');
    assert.match(await page.locator('.rf-main').innerText(), /还没有共同照片/);
    assert.equal(await page.locator('.rf-photo-card').count(), 0);
    await click('返回');
    await click('返回');
    await page.getByRole('tab', { name: '习惯打卡' }).click();
    await page.locator('.rf-habit').filter({ hasText: '喝水' }).click();
    await page.locator('.rf-habit.done').waitFor();
    await page.locator('.rf-habit').filter({ hasText: '喝水' }).click();
    await page.waitForTimeout(100);
    assert.equal((await read()).state.checks.length, 1);
    await page.getByRole('tab', { name: '备忘录' }).click();
    await click('添加备忘录');
    await page.getByLabel('事件', { exact: true }).fill('合成共同约定');
    await page.getByLabel('有截止日期').check();
    await page.getByLabel('截止日期', { exact: true }).fill('2026-12-10');
    await click('记下来');
    await page.getByText('合成共同约定', { exact: true }).waitFor();
    await click('完成：合成共同约定');
    await page.locator('.rf-memo-note.done').waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
    await click('写下心得 ↗');
    await page.getByLabel('完成后的心得').fill('合成心得：很开心');
    await click('保存心得');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    // Lose the response after the database commits; retry the same persisted request ID.
    let dropped = false;
    await page.route('**/api/journal', async (route) => {
      if (route.request().method() === 'POST' && !dropped) {
        dropped = true;
        await route.fetch();
        await route.abort('failed');
      } else await route.continue();
    });
    await click('添加备忘录');
    await page.getByLabel('事件', { exact: true }).fill('合成响应丢失约定');
    await click('记下来');
    await page.getByRole('dialog').getByRole('button', { name: '重试上次保存' }).waitFor();
    assert.equal((await read()).state.memos.filter((m) => m.text === '合成响应丢失约定').length, 1);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: '重试上次保存', exact: true })
      .click();
    await page.getByRole('button', { name: '重试上次保存' }).waitFor({ state: 'hidden' });
    assert.equal((await read()).state.memos.filter((m) => m.text === '合成响应丢失约定').length, 1);
    await page.unroute('**/api/journal');
    await page.getByRole('tab', { name: '日常记录' }).click();
    await click('选择下次外出物品');
    await click('钢笔');
    await click('确认携带');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal((await read()).daily.settings.nextItem, 'pen');
    await click('打开最新动态');
    await page.locator('.rf-respond:not(:disabled)').first().click();
    await page
      .locator('.rf-reaction-picker')
      .getByRole('button', { name: '抱抱', exact: true })
      .click();
    await page.locator('.rf-reaction-picker').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.rf-respond [data-sticker="reaction-抱抱"]').count(), 1);
    await click('返回');
    await page.locator('.rf-daily-button').click();
    await page.getByLabel('上午工作', { exact: true }).fill('09:15');
    await click('保存作息');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal((await read()).daily.settings.schedule.work, '09:15');
    await page.reload();
    await page.locator('[data-avatar-pair=ears]').first().waitFor();
    const persisted = await read();
    assert.equal(persisted.state.posts.length, 2);
    assert.equal(persisted.state.checks.length, 1);
    assert(persisted.state.memos.some((m) => m.text === '合成共同约定' && m.done));
    assert.equal(Object.keys(persisted.state.replies).length, 1);
    await mkdir('.local/screenshots', { recursive: true });
    await page.screenshot({ path: '.local/screenshots/live-journal-home.png' });
    await click('进入聊天');
    await page.waitForURL('**/legacy.html#chat');
    await page.locator('.composer textarea').fill('合成 APK 回归消息');
    await page.getByRole('button', { name: '保存消息', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('.composer textarea')?.value === '');
    await page.locator('.bubble').filter({ hasText: '合成 APK 回归消息' }).first().waitFor();
    await page.reload();
    await page.locator('.bubble').filter({ hasText: '合成 APK 回归消息' }).first().waitFor();
    assert.deepEqual(errors, []);
    console.log(
      'Live journal UI passed: MySQL persistence, paired avatars, one reply, mood quota, habits, memos, uncertain retry, item/schedule/reactions, empty album and chat reload.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
