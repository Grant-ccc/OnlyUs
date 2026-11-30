// Fixture-only interaction checks. Run against Vite; no API or database is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const base = process.env.REFERENCE_FLOW_URL || 'http://127.0.0.1:17410/reference-flow.html';
const output = '.local/screenshots';

async function main() {
  await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    const apiRequests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (/^\/(api(?:\/|$)|health(?:\/|$))/.test(url.pathname)) {
        apiRequests.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(base);
    await page.locator('.rf-phone').waitFor();
    await page.locator('.rf-avatar img').first().waitFor({ state: 'attached' });
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    const back = () => click('返回');
    const shot = (name) =>
      page.locator('.rf-phone').screenshot({ path: `${output}/reference-${name}.png` });
    assert.equal(
      await page.getByLabel('返回日常首页', { exact: true }).count(),
      0,
      'no redundant home button',
    );
    assert.equal(
      await page.locator('.rf-home-tabs [data-sticker^="navigation-"]').count(),
      3,
      'bottom menu contains three drawn icons',
    );
    assert.equal(
      (await page.locator('.rf-home-tabs').innerText()).trim(),
      '',
      'icon-only visual menu keeps accessible names',
    );
    const footer = page.locator('.rf-home-tabs');
    const footerY = (await footer.boundingBox()).y;
    await page.locator('.rf-main').evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    assert.equal(
      (await footer.boundingBox()).y,
      footerY,
      'bottom navigation stays in place when content scrolls',
    );
    await page.locator('.rf-main').evaluate((e) => {
      e.scrollTop = 0;
    });
    assert.equal(await page.locator('.rf-couple').count(), 1);
    await shot('home');

    // Theme selection owns both faces across every preview surface.
    const pairs = [
      ['forest', '动物园日常'],
      ['break', '休息时光'],
      ['winter', '冬日同行'],
      ['summer', '夏日游玩'],
      ['ears', '兔耳与猫耳'],
    ];
    for (const [id, label] of pairs) {
      await click('换一对头像');
      assert.equal(await page.locator('.rf-pair-options > button').count(), 5);
      if (id === 'forest')
        await page
          .getByRole('dialog')
          .screenshot({ path: `${output}/reference-avatar-picker.png` });
      await click(`使用${label}头像`);
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.rf-avatar img')].every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
      );
      for (const avatar of await page.locator('[data-avatar-pair]').all()) {
        assert.equal(await avatar.getAttribute('data-avatar-pair'), id);
        const owner = await avatar.getAttribute('data-avatar-owner');
        assert((await avatar.locator('img').getAttribute('src')).endsWith(`${id}-${owner}.webp`));
      }
      await click('打开此时此刻');
      assert.deepEqual(
        await page
          .locator('[data-avatar-pair]')
          .evaluateAll((els) => [...new Set(els.map((e) => e.dataset.avatarPair))]),
        [id],
        'all thread avatars use the selected pair',
      );
      await back();
    }
    await click('换一对头像');
    await click('使用动物园日常头像');
    await shot('paired-home');

    // Both item entry points use staged selection. Cancel must not commit.
    await click('选择下次外出物品');
    assert.equal(
      await page.getByRole('button', { name: '确认携带', exact: true }).isDisabled(),
      true,
    );
    assert.equal(
      await page.locator('.rf-item-grid [data-sticker]').count(),
      8,
      'all packing items are illustrated',
    );
    await click('相机');
    assert.match(await page.locator('.rf-item-description').innerText(), /沿途/);
    await shot('items');
    await click('关闭弹窗');
    assert.match(
      await page.getByRole('button', { name: '选择下次外出物品' }).innerText(),
      /选择物品/,
    );
    await click('打开最新动态');
    assert.equal(await page.locator('.rf-activity-list li').count(), 10);
    assert(
      (await page.locator('.rf-activity-list > li').first().boundingBox()).height <= 58,
      'compact status rows',
    );
    await click('选择下次外出物品');
    await click('湿巾');
    await click('确认携带');
    assert.match(await page.getByRole('button', { name: '选择下次外出物品' }).innerText(), /湿巾/);
    assert.equal(await page.getByLabel('本次携带折叠伞').count(), 1);
    await back();
    assert.match(await page.getByRole('button', { name: '选择下次外出物品' }).innerText(), /湿巾/);
    await click('选择下次外出物品');
    await click('钢笔');
    await page.keyboard.press('Escape');
    assert.match(await page.getByRole('button', { name: '选择下次外出物品' }).innerText(), /湿巾/);

    // A single popup belongs to the clicked status row, including first/last rows.
    await click('打开最新动态');
    for (const index of [9, 0]) {
      const row = page.locator('.rf-activity-list > li').nth(index);
      await row.getByRole('button').click();
      assert.equal(await page.locator('.rf-reaction-picker').count(), 1);
      const picker = page.locator('.rf-reaction-picker');
      assert.equal(
        await picker.locator('[data-sticker]').count(),
        7,
        'all reaction choices are drawn stickers',
      );
      const bounds = await picker.boundingBox();
      const viewport = await page.locator('.rf-main').boundingBox();
      assert(
        bounds.y >= viewport.y && bounds.y + bounds.height <= viewport.y + viewport.height,
        'reaction popup is visible',
      );
      await picker.getByRole('button', { name: '抱抱', exact: true }).click();
      assert.equal(await row.locator('.rf-respond [data-sticker="reaction-抱抱"]').count(), 1);
      assert.equal(
        await row.getByRole('button').innerText(),
        '',
        'selected reaction is the sticker, not text',
      );
    }
    await page.locator('.rf-activity-list > li').last().getByRole('button').click();
    await shot('activity');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.rf-reaction-picker').count(), 0);
    await back();

    // Content comments remain attached to their source; the user never impersonates him.
    await click('打开此时此刻');
    assert.equal(await page.locator('.rf-activity-list').count(), 0);
    await page.locator('.rf-comment-button').first().click();
    await page.getByLabel('回复内容', { exact: true }).fill('预览回复：给我留一份。');
    await page
      .getByRole('region', { name: '回复此时此刻' })
      .getByRole('button', { name: '发送', exact: true })
      .click();
    assert.match(await page.locator('.rf-moment').first().innerText(), /预览回复/);
    assert.equal(
      await page.getByRole('region', { name: '回复此时此刻' }).count(),
      0,
      'reply sheet closes after sending',
    );
    assert.equal(
      await page.locator('.rf-moment').first().locator('.rf-comment-button').count(),
      0,
      'replied post cannot be replied to again',
    );
    assert.equal(
      await page.locator('.rf-moment').nth(2).locator('.rf-comment-button').count(),
      0,
      'existing user reply also hides the entry',
    );
    assert.equal(await page.locator('.rf-moment').first().getByLabel('你的头像').count(), 1);
    assert.equal(
      await page.locator('.rf-moment').nth(1).locator('.rf-comment-button').count(),
      0,
      'own posts have no reply entry',
    );
    const beforeMenu = await page.locator('.rf-date-divider').first().boundingBox();
    await click('发布此时此刻');
    const afterMenu = await page.locator('.rf-date-divider').first().boundingBox();
    assert.equal(afterMenu.y, beforeMenu.y, 'floating menu does not move the timeline');
    assert.equal(
      await page.locator('.rf-writing-menu').evaluate((e) => getComputedStyle(e).position),
      'absolute',
    );
    await shot('publish-menu');
    await page.locator('.rf-section-title').click();
    assert.equal(
      await page.locator('.rf-writing-menu').count(),
      0,
      'outside tap dismisses the menu',
    );

    await click('筛选此时此刻');
    await click('他发布的');
    assert.equal(await page.locator('.rf-moment').count(), 2);
    await click('发布此时此刻');
    await click('记录心情');
    assert.equal(await page.locator('.rf-mood-grid > button').count(), 12);
    await click('想你');
    await shot('mood');
    await click('发布心情');
    assert.match(await page.locator('.rf-moment').first().innerText(), /有点想你/);
    assert.equal(await page.locator('.rf-moment').count(), 4, 'posting resets the author filter');
    assert.equal(
      await page.locator('.rf-moment').first().locator('.rf-thread-reply').count(),
      0,
      'no invented AI reply',
    );
    await click('发布此时此刻');
    assert.equal(await page.getByRole('button', { name: '今天已记录心情' }).isDisabled(), true);
    await click('分享见闻');
    await page.getByLabel('今天的小事').fill('预览见闻：沿途看到了落叶。');
    await click('发布见闻');
    assert.match(await page.locator('.rf-moment').first().innerText(), /预览见闻/);
    await shot('moments');

    // Album detail is nested under the content timeline and restores scroll on return.
    await page.locator('.rf-main').evaluate((e) => {
      e.scrollTop = 200;
    });
    await click('共享相册');
    assert.equal(await page.locator('.rf-photo-card').count(), 6);
    await shot('album');
    await page.locator('.rf-photo-card').first().click();
    assert.equal(await page.locator('.rf-photo-detail').count(), 1);
    await back();
    assert.equal(await page.locator('.rf-photo-card').count(), 6);
    await back();
    assert.equal(await page.locator('.rf-moment').count(), 5);
    assert(
      (await page.locator('.rf-main').evaluate((e) => e.scrollTop)) > 0,
      'timeline scroll restored',
    );
    await back();
    assert.match(await page.getByRole('button', { name: '打开此时此刻' }).innerText(), /预览见闻/);

    // Habits use their own tab and produce exactly one status entry.
    await page.getByRole('tab', { name: '习惯打卡' }).click();
    assert.equal(
      await page.locator('.rf-couple').count(),
      0,
      'polaroids only appear on the home journal',
    );
    assert.equal(await page.locator('.rf-home-tabs').count(), 1);
    await page.getByRole('tab', { name: '备忘录' }).click();
    assert.equal(await page.locator('.rf-couple').count(), 0);
    await page.locator('.rf-toast').waitFor({ state: 'hidden' });
    await shot('memo');
    await click('查看约定：一起试试新菜谱');
    await click('记为已完成');
    assert.equal(await page.locator('.rf-note-done').count(), 1);
    await click('查看约定：一起试试新菜谱');
    await click('设为待完成');
    await page.getByRole('tab', { name: '习惯打卡' }).click();
    await page.locator('.rf-habit').filter({ hasText: '喝水' }).click();
    await page.locator('.rf-habit').filter({ hasText: '喝水' }).click();
    assert.equal(await page.locator('.rf-habit.done svg').count(), 1);
    assert.match(await page.locator('.rf-habit-summary').innerText(), /1/);
    await page.locator('.rf-toast').waitFor({ state: 'hidden' });
    await shot('habits');
    await page.getByRole('tab', { name: '日常记录' }).click();
    await click('打开最新动态');
    assert.equal(await page.locator('.rf-activity-list li').count(), 11);
    assert.equal(
      await page.locator('.rf-activity-list li').filter({ hasText: '我的喝水打卡已完成' }).count(),
      1,
    );
    await back();
    await click('进入聊天');
    assert.equal(await page.locator('.rf-chat-preview').count(), 1);
    await back();

    // Dialogs remain inside the preview device on desktop and narrow phones.
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const button of await page.locator('.rf-icon-button').all()) {
        const b = await button.boundingBox();
        const icon = await button.locator('svg').boundingBox();
        assert(
          Math.abs(b.x + b.width / 2 - (icon.x + icon.width / 2)) < 1 &&
            Math.abs(b.y + b.height / 2 - (icon.y + icon.height / 2)) < 1,
          'toolbar icons centered',
        );
      }
      for (const section of ['习惯打卡', '备忘录']) {
        await page.getByRole('tab', { name: section }).click();
        assert.equal(
          await page.locator('.rf-main').evaluate((e) => e.scrollWidth <= e.clientWidth),
          true,
          `notebook fits at ${width}`,
        );
      }
      await page.getByRole('tab', { name: '日常记录' }).click();
      await click('选择下次外出物品');
      const box = await page.getByRole('dialog').boundingBox();
      const phone = await page.locator('.rf-phone').boundingBox();
      assert(
        box.x >= phone.x - 1 && box.x + box.width <= phone.x + phone.width + 1,
        `dialog within phone at ${width}`,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        true,
        `no horizontal overflow at ${width}`,
      );
      await page.keyboard.press('Escape');
      assert.equal(
        await page
          .getByRole('button', { name: '选择下次外出物品' })
          .evaluate((e) => e === document.activeElement),
        true,
        'dialog focus restored',
      );
    }
    assert.deepEqual(apiRequests, [], 'the preview must not call a backend');
    assert.deepEqual(errors, [], 'no browser runtime errors');
    console.log(
      'Reference flow passed: separate routes, staged packing, row reactions, threaded replies, mood/share, album return, habits, layout and no API calls.',
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
