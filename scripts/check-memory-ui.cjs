const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { mkdir } = require('node:fs/promises');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let memories = [
      {
        id: randomUUID(),
        kind: 'preference',
        text: '合成偏好：不吃香菜',
        state: 'pending',
        sourceLabel: '聊天中请记住',
        expiresAt: null,
        version: 1,
        createdAt: new Date().toISOString(),
      },
    ];
    const today = '2026-12-04',
      now = new Date().toISOString();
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
        memos: [
          { id: randomUUID(), text: '合成约定：一起看电影', done: false, createdAt: now },
          {
            id: randomUUID(),
            text: '合成已完成约定',
            done: true,
            createdAt: now,
            completedAt: now,
            reflection: '合成心得：一起完成很开心',
          },
        ],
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
    await page.route('**/api/**', async (route) => {
      const request = route.request(),
        path = new URL(request.url()).pathname;
      let data = {};
      if (path === '/api/memories') {
        if (request.method() === 'POST') {
          const body = request.postDataJSON();
          memories.unshift({
            ...body,
            id: body.requestId || randomUUID(),
            state: 'active',
            version: 1,
            createdAt: now,
          });
        }
        data = { memories };
      } else if (path.startsWith('/api/memories/')) {
        const parts = path.split('/'),
          id = parts[3];
        if (parts[4] === 'delete') memories = memories.filter((m) => m.id !== id);
        else {
          const item = memories.find((m) => m.id === id);
          Object.assign(item, request.postDataJSON(), { version: item.version + 1 });
        }
        data = { ok: true };
      } else if (path === '/api/bootstrap')
        data = { conversations: [], capabilities: { ai: false } };
      else if (path === '/api/ai') data = { configured: false, model: 'synthetic', budget: null };
      else if (path === '/api/chat/overview') data = { unread: 0, unreadIds: [], receipts: {} };
      else if (path === '/api/journal') data = journal;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    });
    await page.route('**/health', (r) =>
      r.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'ok',
          database: 'connected',
          ai: 'not-configured',
          mode: 'local-development',
        }),
      }),
    );
    await page.goto((process.env.WEB_URL || 'http://127.0.0.1:17400') + '/legacy.html#settings');
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('.settings-row').count(), 5);
    assert.equal(await page.getByRole('textbox').count(), 0);
    await mkdir('.local/screenshots', { recursive: true });
    await page.screenshot({ path: '.local/screenshots/settings-rows.png' });
    await page.getByRole('button', { name: '文字模型', exact: false }).click();
    await page.getByRole('heading', { name: '文字模型', exact: true }).first().waitFor();
    await page.goBack();
    await page.getByRole('heading', { name: '我们的设置', exact: true }).waitFor();
    await page.getByRole('button', { name: '聊天记录', exact: true }).click();
    await page.getByRole('button', { name: '导出聊天记录（TXT）', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: '导出聊天记录（TXT）', exact: true }).waitFor();
    await page.getByRole('button', { name: '返回设置', exact: true }).click();
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const nav = await page.locator('.journal-nav').boundingBox();
      const last = await page.locator('.settings-row').last().boundingBox();
      assert(last.y + last.height < nav.y);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: '关于你的记忆', exact: true }).click();
    await page.getByRole('heading', { name: '关于你的记忆', exact: true }).waitFor();
    await page.getByRole('button', { name: '核对并确认', exact: true }).click();
    await page.getByLabel('记忆内容', { exact: true }).fill('合成偏好：不吃香菜');
    await page.getByRole('button', { name: '确认记住', exact: true }).click();
    await page.getByRole('heading', { name: '已经记下', exact: true }).waitFor();
    assert.equal(memories[0].state, 'active');
    await page.getByLabel('记忆分类', { exact: true }).selectOption('ongoing');
    assert(await page.getByLabel('记忆到期日期', { exact: true }).inputValue());
    await page.getByLabel('记忆内容', { exact: true }).fill('合成近期事项');
    await page.getByRole('button', { name: '保存记忆', exact: true }).click();
    await page.getByRole('button', { name: '这件事已结束', exact: true }).click();
    await page.getByRole('heading', { name: '已完成', exact: true }).waitFor();
    await page.getByRole('button', { name: '从手账选一件事 ↗', exact: true }).click();
    await page
      .locator('.memory-sources button')
      .filter({ hasText: '合成心得：一起完成很开心' })
      .click();
    assert(
      (await page.getByLabel('记忆内容', { exact: true }).inputValue()).includes('已完成约定'),
    );
    assert.equal(await page.getByLabel('记忆分类', { exact: true }).inputValue(), 'ongoing');
    await page.getByRole('button', { name: '从手账选一件事 ↗', exact: true }).click();
    await page
      .locator('.memory-sources button')
      .filter({ hasText: '合成约定：一起看电影' })
      .click();
    assert.equal(
      await page.getByLabel('记忆内容', { exact: true }).inputValue(),
      '合成约定：一起看电影',
    );
    await page.getByRole('button', { name: '保存记忆', exact: true }).click();
    const note = page.locator('article').filter({ hasText: '合成约定：一起看电影' });
    await note.getByRole('button', { name: '修改', exact: true }).click();
    await page.getByLabel('记忆内容', { exact: true }).fill('合成约定：改天一起看电影');
    await page.getByRole('button', { name: '保存记忆', exact: true }).click();
    const changed = page.locator('article').filter({ hasText: '合成约定：改天一起看电影' });
    await changed.getByRole('button', { name: '删除', exact: true }).click();
    await changed.getByRole('button', { name: '确认删除', exact: true }).click();
    await changed.waitFor({ state: 'detached' });
    assert.equal(memories.length, 2);
    assert(await page.locator('.journal-nav').isVisible());
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await mkdir('.local/screenshots', { recursive: true });
    await page.getByRole('heading', { name: '关于你的记忆', exact: true }).scrollIntoViewIfNeeded();
    const saveStyle = await page
      .getByRole('button', { name: '保存记忆', exact: true })
      .evaluate((e) => ({ color: getComputedStyle(e).color, font: getComputedStyle(e).fontSize }));
    assert.equal(saveStyle.color, 'rgb(255, 255, 255)');
    assert.equal(saveStyle.font, '14px');
    await page.screenshot({ path: '.local/screenshots/minimal-memory-phone.png', fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      'PASS: phone memory confirmation, add/edit/finish/delete, journal source, navigation and no horizontal overflow. Synthetic data only.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
