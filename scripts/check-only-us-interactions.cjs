// Start the isolated prototype server described in prototypes/only-us-v1/README.md first.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const base = process.env.ONLY_US_PREVIEW_URL || 'http://127.0.0.1:4176';

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (new URL(r.url()).origin !== new URL(base).origin && !r.url().startsWith('blob:')) external.push(r.url()); });
  const action = (name, root = page) => root.locator(`[data-action="${name}"]`);
  const click = (name, root) => action(name, root).click(name === 'reactions' ? { delay: 560 } : {});
  const dialog = () => page.getByRole('dialog');
  const closed = () => page.getByRole('dialog').waitFor({ state: 'hidden' });
  const save = async () => { await page.locator('#modal-form [type="submit"]').click(); await closed(); };
  const route = async name => { await page.goto(`${base}/play.html?scenario=${Date.now()}#${name}`); await page.waitForLoadState('networkidle'); };
  const demo = async name => { await page.locator('#demo-tools').evaluate(el => el.open = true); await page.locator(`[data-demo="${name}"]`).click(); };
  const nav = async name => { await page.locator(`.live-nav [data-route="${name}"]`).click(); };
  const send = async text => { await page.locator('#chat-input').fill(text); await page.getByRole('button', { name: '发送消息', exact: true }).click(); };
  try {
    // Draft protection, whitespace validation, a failed save, and literal untrusted text.
    await route('feed');
    await click('compose');
    assert.equal(await page.locator('#modal-form [type="submit"]').isDisabled(), true);
    await page.locator('#modal-form textarea').fill('<img src=x onerror=alert(1)> 我的新动态');
    await page.goBack();
    await page.getByRole('heading', { name: '放弃未保存内容？' }).waitFor();
    await click('discard-cancel');
    assert.match(await page.locator('#modal-form textarea').inputValue(), /我的新动态/);
    await page.locator('#demo-tools').evaluate(el => el.open = true);
    await page.locator('#demo-save-fail').check();
    await page.locator('#modal-form [type="submit"]').click();
    assert.equal(await page.getByRole('alert').textContent(), '未能保存，请重试');
    await save();
    assert.equal(await page.locator('.post-body').filter({ hasText: '我的新动态' }).count(), 1);
    assert.equal(await page.locator('.post-body img').count(), 0);
    await click('compose'); await page.locator('#modal-form textarea').fill('放弃草稿');
    await page.keyboard.press('Escape'); await click('discard-confirm'); await closed();
    assert.equal(await page.locator('.post-body').filter({ hasText: '放弃草稿' }).count(), 0);

    // Reaction selection/removal; two-round quota survives deletion of a comment.
    const book = page.locator('[data-post-id="bookstore"]');
    await click('reactions', book);
    assert.equal(await dialog().count(), 0);
    const heartBox = await action('reactions', book).boundingBox(), pickerBox = await page.locator('.reaction-popover').boundingBox();
    assert.ok(pickerBox.y >= heartBox.y + heartBox.height && pickerBox.y < heartBox.y + heartBox.height + 12);
    await page.getByRole('button', { name: '回应 😊', exact: true }).click();
    assert.equal(await action('reactions', book).textContent(), '😊');
    await click('reactions', book); await page.getByRole('button', { name: '取消回应', exact: true }).click();
    await click('comments', book); await click('comment-add', book);
    assert.equal(await dialog().count(), 0);
    await book.locator('.inline-response textarea').fill('第二轮回应');
    await nav('plan'); await nav('feed');
    assert.equal(await book.locator('.inline-response textarea').inputValue(), '第二轮回应');
    await page.locator('#demo-save-fail').check();
    await book.locator('.inline-response [type="submit"]').click();
    assert.equal(await book.getByRole('alert').textContent(), '未能保存，请重试');
    assert.equal(await book.locator('.inline-response textarea').inputValue(), '第二轮回应');
    await book.locator('.inline-response [type="submit"]').click();
    await book.locator('.inline-comment').filter({ hasText: '第二轮回应' }).getByRole('button').click();
    await click('comment-edit'); await closed();
    assert.equal(await dialog().count(), 0);
    assert.equal(await book.locator('.inline-response textarea').inputValue(), '第二轮回应');
    await book.locator('.inline-response textarea').fill('第二轮回应（已修订）');
    await book.locator('.inline-response [type="submit"]').click();
    await demo('post-reply');
    assert.equal(await action('comment-add', book).count(), 0);
    assert.equal(await book.getByRole('button', { name: '去 Chat 继续聊' }).count(), 1);
    await book.locator('.inline-comment').filter({ hasText: '第二轮回应' }).getByRole('button').click();
    await click('comment-delete', dialog());
    assert.equal(await dialog().locator('p,small').count(), 0);
    await click('confirm-action'); await closed();
    assert.equal(await action('comment-add', book).count(), 0);

    // Feed context snapshot survives deleting its source and related memory.
    const dinner = page.locator('[data-post-id="dinner"]');
    await click('share-post', dinner); await send('留在聊天里');
    await nav('feed'); await click('post-menu', dinner); await click('post-delete'); await click('confirm-action'); await closed();
    await nav('settings'); await page.locator('[data-route="memory"]').click();
    assert.equal(await page.locator('.memory-card').count(), 2);
    await page.getByRole('button', { name: '返回', exact: true }).click(); await nav('chat');
    assert.equal(await page.locator('.live-feed-quote').count(), 1);
    assert.match(await page.locator('.live-feed-quote').textContent(), /盐放多/);

    // Recommendations need confirmation; original stays on the main timeline.
    await route('featured');
    assert.equal(await page.locator('.live-main .timeline-post').count(), 1);
    await click('recommend'); await click('recommend-accept'); await closed();
    assert.equal(await page.locator('.live-main .timeline-post').count(), 2);
    await page.getByRole('button', { name: '返回', exact: true }).click();
    assert.equal(await page.locator('.timeline-post').count(), 3);

    // Plan optional date, month rollover, date cancellation, completion and thoughts.
    await route('plan'); await click('plan-add');
    await page.locator('#modal-form input').fill('交互核对计划');
    await page.locator('#modal-form textarea').fill('测试说明');
    await click('form-date'); await dialog().getByRole('button', { name: '下个月', exact: true }).click();
    const chosen = await action('calendar-day').first().getAttribute('data-date');
    await action('calendar-day').first().click(); await click('calendar-apply');
    assert.match(await action('form-date').textContent(), new RegExp(chosen));
    await click('form-date'); await dialog().getByRole('button', { name: '下个月', exact: true }).click();
    await action('calendar-day').first().click(); await page.keyboard.press('Escape');
    assert.match(await action('form-date').textContent(), new RegExp(chosen));
    await save();
    const plan = page.locator('.plan-card').filter({ hasText: '交互核对计划' });
    await click('plan-complete', plan); await click('plan-detail', plan); await click('thought-edit');
    await page.locator('#modal-form textarea').fill('一起完成的心得'); await save();
    assert.match(await plan.textContent(), /一起完成的心得/);
    await page.locator('[data-filter="open"]').click(); assert.equal(await plan.count(), 0);
    await page.locator('[data-filter="done"]').click(); assert.equal(await plan.count(), 1);

    // Editing preserves completion and thoughts; deletion requires confirmation.
    await click('plan-detail', plan); await click('plan-edit');
    await page.locator('#modal-form input').fill('修改后的共同计划');
    await page.locator('#modal-form textarea').fill('修改说明'); await save();
    const editedPlan = page.locator('.plan-card').filter({ hasText: '修改后的共同计划' });
    assert.equal(await editedPlan.count(), 1);
    assert.equal(await editedPlan.evaluate(el => el.classList.contains('is-done')), true);
    assert.match(await editedPlan.textContent(), /一起完成的心得/);
    await click('plan-detail', editedPlan); await click('plan-reopen');
    assert.equal(await dialog().getByRole('heading', { name: '未完成', exact: true }).count(), 1);
    await click('plan-complete', dialog());
    assert.equal(await dialog().getByRole('heading', { name: '已完成', exact: true }).count(), 1);
    assert.match(await dialog().textContent(), /一起完成的心得/);
    await dialog().getByRole('button', { name: '关闭浮窗', exact: true }).click(); await closed();
    await click('plan-detail', editedPlan); await click('plan-delete');
    await dialog().getByRole('button', { name: '取消', exact: true }).click();
    assert.equal(await action('plan-edit').count(), 1);
    await click('plan-delete'); await click('confirm-action'); await closed();
    assert.equal(await editedPlan.count(), 0);

    // Explicit stream demo appends text without replacing a typed draft or interrupting on send.
    await route('chat'); await demo('streaming');
    await page.waitForFunction(() => (document.querySelector('.is-streaming p')?.textContent.length || 0) > 2);
    const streamId = await page.locator('.is-streaming').getAttribute('data-message');
    await send('流式过程中补充一句');
    await page.locator('#chat-input').fill('未发送草稿');
    await page.waitForFunction(id => document.querySelector(`[data-message="${id}"]`)?.getAttribute('aria-busy') === 'false', streamId);
    await page.waitForFunction(() => document.querySelectorAll('[data-message^="stream-"]').length === 2 && !document.querySelector('.is-streaming'), null, { timeout: 12000 });
    assert.equal(await page.locator('#chat-input').inputValue(), '未发送草稿');
    assert.equal(await page.locator('#chat-input').evaluate(el => el === document.activeElement), true);

    // Chat quotes, outgoing read state, ordered offline queue edits/cancel/reconnect.
    await route('chat');
    await page.locator('[data-message="msg3"]').click({ button: 'right' }); await click('quote-message'); await closed();
    await send('带着引用的回答'); assert.equal(await page.locator('.sent-quote').count(), 2);
    assert.equal(await page.locator('.outgoing').last().locator('.outgoing-read').textContent(), '未读');
    await demo('read'); assert.equal(await page.locator('.outgoing').last().locator('.outgoing-read').textContent(), '已读');
    await page.locator('#demo-offline').check(); await send('离线一'); await send('离线二');
    const queued = page.locator('.live-message').filter({ has: page.locator('[data-action="queue-edit"]') });
    const ids = await queued.evaluateAll(ns => ns.map(n => n.dataset.messageId));
    assert.equal(ids.length, 2);
    await click('queue-edit', queued.first()); await page.locator('#modal-form textarea').fill('离线一已编辑'); await save();
    await click('queue-cancel', queued.last());
    await page.locator('#demo-offline').uncheck();
    assert.equal(await action('queue-edit').count(), 0);
    assert.equal(await page.locator(`[data-message-id="${ids[0]}"]`).count(), 1);
    assert.equal(await page.locator(`[data-message-id="${ids[1]}"]`).count(), 0);
    assert.match(await page.locator('.outgoing').last().textContent(), /离线一已编辑/);
    await demo('reply-fail'); await action('reply-retry').waitFor(); await click('reply-retry');
    assert.match(await page.locator('.incoming').last().textContent(), /重试成功/);
    // Keep scroll at the top when a new incoming message arrives.
    for (let i = 0; i < 12; i++) await send(`分页消息 ${i}`);
    await page.locator('.live-main').evaluate(el => el.scrollTop = 0);
    await page.waitForTimeout(80); await demo('incoming');
    assert.equal(await page.locator('.live-main').evaluate(el => el.scrollTop), 0);
    await click('older');
    assert.equal(await page.locator('[data-message-id="msg1"]').count(), 1);
    await page.getByRole('button', { name: '聊天记录', exact: true }).click();
    await click('history-date');
    await dialog().locator('[data-date="2026-12-03"]').click(); await click('calendar-apply'); await closed();
    await click('history-message');
    await page.waitForURL(url => url.hash === '#chat');
    assert.equal(await page.locator('[data-message-id="old"]').count(), 1);
    await page.getByRole('button', { name: '聊天记录', exact: true }).click();
    await click('history-reset');
    const downloadEvent = page.waitForEvent('download'); await click('export');
    const download = await downloadEvent;
    assert.match(await fs.readFile(await download.path(), 'utf8'), /带着引用的回答/);
    await click('clear-chat'); await click('confirm-action'); await closed();
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.waitForURL(url => url.hash === '#chat');
    await nav('settings');
    await page.locator('[data-route="memory"]').click();
    assert.equal(await page.locator('.memory-card').count(), 3);

    // Memory correction, temporary preference ranges and model-list recovery.
    await demo('conflict'); await click('temporary-edit'); await click('temporary-date');
    await page.locator('[data-date="2026-12-07"]').click(); await page.locator('[data-date="2026-12-12"]').click();
    await click('calendar-apply'); await save();
    assert.match(await page.locator('.memory-card').first().textContent(), /2026-12-07 — 2026-12-12/);
    await page.locator('.memory-card').first().click(); await click('memory-edit');
    await page.locator('#modal-form textarea').fill('修正后的记忆正文'); await save();
    assert.match(await page.locator('.memory-card').first().textContent(), /修正后的记忆正文/);
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await demo('model-fail'); await page.locator('[data-route="model"]').click();
    await click('model-picker'); await page.getByText('暂时无法获取模型列表', { exact: true }).waitFor();
    await click('model-retry'); await page.getByRole('button', { name: '模型 B', exact: true }).click(); await closed();
    assert.match(await page.locator('.live-model-content').textContent(), /模型 B/);

    // User-designated memory is confirmed explicitly; notice opens its own message.
    await route('memory'); await click('memory-add');
    await action('memory-from-message').first().click();
    await page.locator('#modal-form [name="title"]').fill('需要记住的重要事项');
    await save();
    assert.equal(await page.locator('.memory-card').count(), 4);
    assert.match(await page.locator('.memory-card').first().textContent(), /用户指定 · 优先保留/);
    await click('memory-add'); assert.equal(await action('memory-from-message').first().isDisabled(), true);
    await dialog().getByRole('button', { name: '关闭浮窗', exact: true }).click(); await closed();
    await route('settings'); await demo('notification-proactive');
    const notificationId = await action('notification-open').getAttribute('data-id');
    await click('notification-open'); await page.waitForURL(url => url.hash === '#chat');
    assert.equal(await page.locator(`[data-message-id="${notificationId}"].located-message`).count(), 1);
    assert.equal(await page.locator('.live-notification').count(), 0);

    // Responsive main routes, modal bounds/focus trap and viewport resizing.
    await fs.mkdir('.local/screenshots/only-us-v1', { recursive: true });
    for (const width of [1440, 375, 320]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 1000 });
      for (const name of ['feed', 'plan', 'chat', 'settings', 'memory', 'growth', 'model', 'about']) {
        await route(name);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} overflows at ${width}`);
        if (name === 'settings') {
          assert.equal(await page.locator('.settings-row').first().evaluate(el => getComputedStyle(el).paddingLeft), '16px');
          assert.equal(await page.locator('.live-nav .nav-item').first().evaluate(el => getComputedStyle(el).fontSize), '12px');
        }
        if (name === 'plan') {
          assert.equal(await page.locator('.completion-circle').first().evaluate(el => getComputedStyle(el).borderTopStyle), 'solid');
          assert.equal(await page.locator('.is-done .completion-circle').evaluate(el => getComputedStyle(el).opacity), '1');
        }
        if (name === 'chat') {
          for (const message of await page.locator('.outgoing').all()) {
            const bubble = await message.locator('.live-bubble').boundingBox(), receipt = await message.locator('.outgoing-read').boundingBox();
            assert.ok(receipt.x + receipt.width <= bubble.x, 'read receipt overlaps outgoing bubble');
          }
        }
        if (name === 'feed') {
          const postBox = await page.locator('[data-post-id="dinner"]').boundingBox();
          const ribbon = await page.locator('.page-bookmark').boundingBox();
          assert.equal(ribbon.y, postBox.y);
          await click('reactions');
          const pop = await page.locator('.reaction-popover').boundingBox();
          assert.ok(pop.x >= 0 && pop.x + pop.width <= width);
          assert.equal(await dialog().count(), 0);
          await page.screenshot({ path: `.local/screenshots/only-us-v1/live-reactions-${width}.png`, fullPage: true });
          await page.keyboard.press('Escape');
          await page.locator('[data-post-id="reading"] .post-actions [data-action="comments"]').click();
          await page.locator('[data-post-id="reading"] [data-action="comment-add"]').click();
          await page.getByRole('textbox', { name: '写下回应', exact: true }).fill('就在这条动态下面回应。');
          await page.screenshot({ path: `.local/screenshots/only-us-v1/live-inline-response-${width}.png`, fullPage: true });
          assert.equal(await dialog().count(), 0);
        }
        await page.screenshot({ path: `.local/screenshots/only-us-v1/live-${name}-${width}.png`, fullPage: true });
      }
      await route('feed'); await click('compose'); await page.locator('#modal-form textarea').fill('手机浮窗核对');
      const bounds = await dialog().boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
      for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
      assert.equal(await dialog().evaluate(el => el.contains(document.activeElement)), true);
      await page.screenshot({ path: `.local/screenshots/only-us-v1/live-compose-${width}.png`, fullPage: true });
    }
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log('PASS: drafts, failures, comments/quota, deletion links, featured, plans/dates, chat/quotes/queue/read/retry/history/export, memory, model, responsive/focus, no external requests.');
  } catch (error) {
    console.error(JSON.stringify({ url: page.url(), pageErrors: errors, external }));
    await fs.mkdir('.local/screenshots/only-us-v1', { recursive: true });
    await page.screenshot({ path: '.local/screenshots/only-us-v1/interaction-failure.png', fullPage: true }).catch(() => {});
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
