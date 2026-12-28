const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { resolve, sep } = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    for (const failure of [429, 503, 401]) {
      const page = await browser.newPage();
      page.setDefaultTimeout(4000);
      let active = true;
      let expired = false;
      let status = failure;
      const calls = [];
      const principal = {
        userId: randomUUID(),
        relationshipId: randomUUID(),
        sessionId: randomUUID(),
      };
      await page.route('http://localhost/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (!path.startsWith('/api/')) {
          const root = resolve('apps/web/dist');
          const file = resolve(root, path.slice(1));
          assert.ok(file.startsWith(root + sep));
          return route.fulfill({ path: file });
        }
        calls.push(path);
        if (path.endsWith('/session'))
          return route.fulfill({ status: active && !expired ? 200 : 401, json: { principal } });
        if (path.endsWith('/refresh')) {
          if (status === 200) expired = false;
          return route.fulfill({ status: active ? status : 401, json: {} });
        }
        assert.equal(path, '/api/v1/logout');
        active = false;
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/only-us.html#settings');
      const logout = page.getByRole('button', { name: '退出此设备' });
      await logout.waitFor();
      expired = true;
      await logout.click();
      if (failure !== 401) {
        await page.getByText(/退出尚未确认/).waitFor();
        assert.ok(await logout.isVisible());
        assert.equal(calls.length, 3);
        status = 200;
        await logout.click();
      }
      await page.getByLabel('一次性激活码').waitFor();
      assert.equal(calls.filter((x) => x.endsWith('/logout')).length, failure === 401 ? 0 : 1);
      if (failure !== 401) {
        await page.reload();
        await page.getByLabel('一次性激活码').waitFor();
      }
      await page.close();
      console.log('PASS refresh', failure);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
