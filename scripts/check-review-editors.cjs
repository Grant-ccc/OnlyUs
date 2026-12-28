const { chromium } = require('playwright');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { resolve, sep } = require('node:path');
const principal = { userId: randomUUID(), relationshipId: randomUUID(), sessionId: randomUUID() };
const post = (text, day) => ({
  id: randomUUID(),
  text,
  author: 'user',
  version: 1,
  createdAt: new Date(Date.UTC(2026, 11, day)).toISOString(),
  responseState: null,
});
const origin = 'http://localhost/only-us.html';
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(3500);
    page.on('pageerror', (e) => console.error(e));
    let plans = [],
      writes = 0,
      readFail = false,
      failWrite = false,
      failPost = false;
    let release,
      initial,
      failFirst = false;
    const ids = [];
    const old = post('旧动态', 2),
      older = post('更早一条', 1);
    await page.route('http://localhost/**', async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname;
      if (!path.startsWith('/api/')) {
        const root = resolve('apps/web/dist'),
          file = resolve(root, path.slice(1));
        assert.ok(file.startsWith(root + sep));
        return route.fulfill({ path: file });
      }
      const ok = (json) => route.fulfill({ json });
      const fail = () => route.fulfill({ status: 503, json: {} });
      if (path.endsWith('/session')) return ok({ principal });
      if (path.endsWith('/plans') && req.method() === 'GET')
        return readFail ? fail() : ok({ plans });
      if (path.includes('/plans')) {
        writes++;
        if (failWrite) return fail();
        const body = req.postDataJSON();
        if (path.endsWith('/delete')) {
          plans = [];
          return ok({ deleted: true });
        }
        const plan = {
          completed: false,
          completedAt: null,
          reflection: null,
          createdAt: new Date().toISOString(),
          ...plans[0],
          ...body,
          version: writes,
        };
        plans = [plan];
        return ok({ plan });
      }
      if (req.method() === 'POST') {
        const body = req.postDataJSON();
        ids.push(body.id);
        if (failPost) return fail();
        return ok({ post: { ...post(body.text, 3), id: body.id }, duplicate: false });
      }
      if (url.searchParams.has('cursor'))
        return ok({ posts: [old, older], nextCursor: null, hasMore: false });
      if (initial) await initial;
      if (failFirst) {
        failFirst = false;
        return fail();
      }
      return ok({ posts: [old], nextCursor: 'next', hasMore: true });
    });
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    const tab = (target) => page.locator('nav a[href="#' + target + '"]').click();
    const wait = (text) => page.getByText(text, { exact: true }).first().waitFor();
    const dialog = page.getByRole('dialog');
    const keep = async (field, value) => {
      await page.goBack();
      await click('继续编辑');
      assert.equal(await field.inputValue(), value);
    };
    const leave = async (hash) => {
      await page.goBack();
      await click('放弃');
      await page.waitForURL('**#' + hash);
    };
    const retry = async (count) => {
      await page.getByRole('alert').waitFor();
      assert.equal(writes, count);
      readFail = false;
      await click('重新加载列表');
      await page.getByRole('alert').waitFor({ state: 'hidden' });
      assert.equal(writes, count);
    };
    await page.goto(origin + '#chat');
    await tab('plan');
    await click('添加计划');
    const title = dialog.locator('input').first();
    await title.fill('计划一');
    await keep(title, '计划一');
    readFail = true;
    await click('保存');
    await wait('计划一');
    await retry(1);
    const detail = () => page.locator('.ou-plan-card footer button').first().click();
    await detail();
    await click('编辑计划');
    await title.fill('修改计划');
    await keep(title, '修改计划');
    readFail = true;
    await click('保存');
    await wait('修改计划');
    await retry(2);
    await detail();
    await click('记录心得');
    const field = dialog.locator('textarea');
    await field.fill('首次心得');
    await keep(field, '首次心得');
    failWrite = true;
    await click('保存');
    await page.getByRole('alert').waitFor();
    await keep(field, '首次心得');
    failWrite = false;
    await click('保存');
    await wait('心得「首次心得」');
    await detail();
    await click('编辑');
    await field.fill('保留全文 123');
    await keep(field, '保留全文 123');
    await leave('chat');
    await tab('plan');
    await wait('心得「首次心得」');
    await detail();
    await click('删除计划');
    readFail = true;
    await click('确认删除');
    await wait('这里还没有计划');
    await retry(5);
    assert.equal(await page.locator('.ou-plan-card').count(), 0);
    console.log('PASS Plan back, reflection failure, discard, create/edit/delete refresh retry');
    initial = new Promise((resolve) => {
      release = resolve;
    });
    await tab('feed');
    await click('发布动态');
    await field.fill('动态草稿');
    await keep(field, '动态草稿');
    failPost = true;
    await click('发布');
    await page.getByRole('alert').waitFor();
    await keep(field, '动态草稿');
    failPost = false;
    await click('发布');
    await wait('动态草稿');
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1]);
    release();
    initial = null;
    await click('加载更早动态');
    await wait('更早一条');
    assert.deepEqual(await page.locator('[data-post-id] .ou-feed-body').allTextContents(), [
      '动态草稿',
      '旧动态',
      '更早一条',
    ]);
    console.log('PASS Feed retry id, delayed first page, pagination');
    await tab('chat');
    failFirst = true;
    await tab('feed');
    await page.getByRole('alert').waitFor();
    await click('发布动态');
    await field.fill('恢复发布');
    await click('发布');
    await wait('恢复发布');
    await wait('旧动态');
    await click('发布动态');
    await field.fill('放弃这一条');
    await leave('chat');
    await tab('settings');
    await page.locator('a[href="#memory"]').click();
    await page.goBack();
    await page.waitForURL('**#settings');
    await page.goForward();
    await page.waitForURL('**#memory');
    console.log('PASS Feed recovery, discard and ordinary route navigation');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
