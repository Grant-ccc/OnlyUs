// Run against an isolated, provisioned identity API. Activation file must contain synthetic test credentials.
const { chromium } = require('playwright');
const { readFileSync, mkdirSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  if (!process.env.ONLY_US_TEST_ACTIVATION_FILE)
    throw Error('Supply an explicit synthetic activation file');
  const activation = readFileSync(process.env.ONLY_US_TEST_ACTIVATION_FILE, 'utf8').trim();
  const out = resolve('.local/screenshots/identity');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(process.env.ONLY_US_TEST_URL || 'http://127.0.0.1:17400/only-us.html');
    await page.getByLabel('一次性激活码').waitFor();
    await page.getByLabel('一次性激活码').fill('a'.repeat(43));
    await page.getByRole('button', { name: '激活设备', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: '激活码无效' }).waitFor();
    assert.equal(await page.getByLabel('一次性激活码').inputValue(), 'a'.repeat(43));
    const bundled = JSON.stringify({
      activation,
      pairing: {
        version: 1,
        server: 'https://10.42.0.1:17404',
        token: 't'.repeat(43),
        certificateSha256: '0'.repeat(64),
      },
    });
    await page.getByLabel('一次性激活码').fill(bundled);
    await context.setOffline(true);
    await page.getByRole('button', { name: '激活设备', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: '输入已保留' }).waitFor();
    assert.equal(await page.getByLabel('一次性激活码').inputValue(), bundled);
    await context.setOffline(false);
    await page.getByRole('button', { name: '激活设备', exact: true }).click();
    await page.getByRole('navigation', { name: '主导航' }).waitFor();
    const cookies = await context.cookies();
    assert(
      cookies
        .filter((c) => c.name.startsWith('ou_'))
        .every((c) => c.httpOnly && c.sameSite === 'Strict'),
    );
    assert.equal(cookies.filter((c) => c.name.startsWith('ou_')).length, 2);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
    await context.clearCookies({ name: 'ou_access' });
    await page.reload();
    await page.getByRole('navigation', { name: '主导航' }).waitFor();
    await page.screenshot({ path: resolve(out, 'activated.png'), fullPage: true });
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: width === 320 ? 520 : 844 });
      for (const tab of ['Feed', 'Plan', 'Chat', 'Settings']) {
        await page.getByRole('link', { name: tab, exact: true }).click();
        assert.equal(await page.getByRole('link', { name: tab, exact: true }).getAttribute('aria-current'), 'page');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      for (const name of ['个性化', '记忆管理中心', '文字模型', '关于应用']) {
        await page.getByRole('link', { name: new RegExp(name) }).click();
        await page.getByRole('heading', { name, exact: true }).waitFor();
        await page.getByRole('link', { name: '返回', exact: true }).click();
        await page.getByRole('link', { name: 'Settings', exact: true }).waitFor();
      }
    }
    await page.getByRole('link', { name: /记忆管理中心/ }).click();
    await page.getByRole('link', { name: '成长记录' }).click();
    await page.getByRole('heading', { name: '成长记录', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: '成长记录', exact: true }).waitFor();
    await page.goBack();
    await page.getByRole('heading', { name: '记忆管理中心', exact: true }).waitFor();
    await page.getByRole('link', { name: '返回' }).click();
    await page.screenshot({ path: resolve(out, 'settings-430.png'), fullPage: true });
    await page.getByRole('button', { name: '退出此设备' }).click();
    await page.getByRole('heading', { name: '开启我们的日常' }).waitFor();
    await page.reload();
    await page.getByLabel('一次性激活码').waitFor();
    await page.setViewportSize({ width: 320, height: 520 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: resolve(out, 'activation-320.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log(
      'PASS: invalid/offline input retained, activate, HttpOnly session, refresh restore, logout, reload, narrow layout; no page errors',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
