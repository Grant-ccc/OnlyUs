const assert = require('node:assert/strict'),
  { chromium } = require('playwright');
if (process.env.JOURNAL_UI_TEST !== '1') throw Error('Isolated synthetic service only');
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    const base = 'http://127.0.0.1:17420';
    assert.equal((await (await p.request.get(base + '/health')).json()).ai, 'not-configured');
    const data = await (await p.request.get(base + '/api/journal')).json();
    data.state.posts = [
      {
        id: require('crypto').randomUUID(),
        text: '合成动态：今天的小事。',
        day: data.daily.today,
        createdAt: data.daily.serverTime,
        characterReply: { text: '合成角色回复，用于检查布局。', createdAt: data.daily.serverTime },
        replyStatus: 'succeeded',
      },
    ];
    if (data.published[0])
      data.state.replies[data.published[0].id] = {
        text: '合成玩家回复',
        createdAt: data.daily.serverTime,
      };
    await p.route('**/api/journal', (r) =>
      r.request().method() === 'GET' ? r.fulfill({ json: data }) : r.abort(),
    );
    await p.goto(base);
    await p.waitForLoadState('networkidle');
    assert.equal(await p.locator('.rf-home-tabs button').count(), 4);
    assert.equal(await p.locator('.rf-home-tabs svg').count(), 4);
    assert((await p.locator('.rf-home-tabs').boundingBox()).height <= 54);
    assert((await p.locator('.rf-toolbar').boundingBox()).height <= 54);
    for (const item of await p.locator('.rf-home-tabs button').all()) {
      assert((await item.boundingBox()).height >= 44);
    }
    await p.getByRole('tab', { name: '备忘录', exact: true }).click();
    await p.screenshot({ path: '.local/screenshots/slim-navigation.png' });
    await p.getByRole('tab', { name: '日常记录', exact: true }).click();
    await p.getByRole('button', { name: '打开此时此刻', exact: true }).click();
    await p.locator('.rf-character-reply').waitFor();
    for (const row of await p.locator('.rf-thread-reply').all()) {
      const avatar = await row.locator('.rf-avatar').boundingBox(),
        bubble = await row.locator('p').boundingBox();
      assert(
        avatar.x >= bubble.x + bubble.width,
        'all thread avatars follow their reply bubble on the right',
      );
    }
    await p.screenshot({ path: '.local/screenshots/reply-right.png' });
    await p.getByRole('button', { name: '返回', exact: true }).click();
    await p
      .getByRole('navigation', { name: '底部导航' })
      .getByRole('button', { name: '设置', exact: true })
      .click();
    await p.waitForURL('**/legacy.html#settings');
    console.log(
      'Passed: right-aligned character/player reply avatars, 52px line navigation, four icons, separate settings and retained touch targets.',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
