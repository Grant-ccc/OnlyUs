// Start the isolated 4176 preview service described in prototypes/only-us-v1/README.md.
// Compare shared design geometry, not pixels from screens with different example content.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.env.ONLY_US_PREVIEW_URL || 'http://127.0.0.1:4176';
const output = path.resolve('.local/screenshots/only-us-v1/feed-comparison');

async function metrics(page, frameSelector, postSelector) {
  return page.evaluate(({ frameSelector, postSelector }) => {
    const frame = document.querySelector(frameSelector), post = document.querySelector(postSelector);
    const bounds = frame.getBoundingClientRect(), scale = bounds.width / 390;
    const body = post.querySelector('.post-body'), avatar = post.querySelector('.avatar');
    const actions = post.querySelector('.post-actions');
    const rect = el => {
      const r = el.getBoundingClientRect();
      return { x: (r.x - bounds.x) / scale, y: (r.y - bounds.y) / scale, width: r.width / scale, height: r.height / scale };
    };
    const styles = el => {
      const s = getComputedStyle(el);
      return { fontSize: s.fontSize, lineHeight: s.lineHeight, fontWeight: s.fontWeight, color: s.color, fontFamily: s.fontFamily };
    };
    const nav = frame.querySelector('.nav-item');
    const publish = frame.querySelector('.round-plus, [data-action="compose"]');
    const ownPost = frame.querySelector('.own-post');
    // The source example has no comments; the interactive example has a count.
    // Normalize only that text width when comparing the following share icon.
    const count = actions.querySelector(':scope > small, :scope > span');
    const countWidth = count ? rect(count).width : 0;
    return {
      paper: getComputedStyle(frame).backgroundColor,
      body: { ...styles(body), x: rect(body).x, y: rect(body).y, height: rect(body).height },
      author: styles(post.querySelector('header strong')),
      date: styles(post.querySelector('header time')),
      avatar: { width: rect(avatar).width, height: rect(avatar).height, x: rect(avatar).x },
      brand: { width: rect(frame.querySelector('.brand-mark')).width, height: rect(frame.querySelector('.brand-mark')).height },
      publish: { width: rect(publish).width, height: rect(publish).height, x: rect(publish).x },
      ownAvatarPaper: getComputedStyle(ownPost.querySelector('.avatar')).backgroundColor,
      replyPreview: styles(ownPost.querySelector('.comment-preview')),
      actionIcons: [...actions.querySelectorAll('.icon')].map((el, index) => ({ x: rect(el).x - (index === 2 ? countWidth : 0), width: rect(el).width, height: rect(el).height })),
      actionGapAfterBody: rect(actions).y - rect(body).y - rect(body).height,
      nav: { ...styles(nav), iconWidth: rect(nav.querySelector('.icon')).width },
    };
  }, { frameSelector, postSelector });
}

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const source = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const interactive = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], external = [];
  for (const page of [source, interactive]) {
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (new URL(request.url()).origin !== new URL(base).origin) external.push(request.url()); });
  }
  try {
    await fs.mkdir(output, { recursive: true });
    await source.goto(`${base}/#feed-home`);
    await interactive.goto(`${base}/play.html#feed`);
    await Promise.all([source.waitForLoadState('networkidle'), interactive.waitForLoadState('networkidle')]);
    await Promise.all([source.evaluate(() => document.fonts.ready), interactive.evaluate(() => document.fonts.ready)]);
    const original = await metrics(source, '#feed-home .phone', '#feed-home .timeline-post');
    const rendered = await metrics(interactive, '#live-app', '[data-post-id="bookstore"]');
    const differences = [];
    function compare(a, b, key = '') {
      for (const field of Object.keys(a)) {
        const label = key ? `${key}.${field}` : field;
        if (typeof a[field] === 'object') compare(a[field], b[field], label);
        else if (typeof a[field] === 'number' ? Math.abs(a[field] - b[field]) > 0.5 : a[field] !== b[field]) differences.push({ property: label, source: a[field], interactive: b[field] });
      }
    }
    compare(original, rendered);
    await source.locator('#feed-home .device').screenshot({ path: path.join(output, 'feed-source.png') });
    await interactive.locator('#live-app').screenshot({ path: path.join(output, 'feed-interactive.png') });
    const approvedDifferences = [
      '示例正文与动态数量不同，内容高度随文字变化；不对两幅不同内容的整屏图声称像素一致。',
      '最新用户修订：表情栏在爱心下方，无整页遮罩；回应与评论编辑使用行内输入。',
      '最新用户修订：精选动态使用页边书签；旧静态稿中的浮窗和小图标不作为当前目标。',
      '时间来自示例记录；交互版正常滚动，静态页是固定状态画板。',
      '交互示例多了评论数量文字，分享图标随计数占宽后移；比较时只扣除该文字宽度。',
    ];
    for (const width of [390, 375, 320]) {
      await interactive.setViewportSize({ width, height: 884 });
      await interactive.reload({ waitUntil: 'networkidle' });
      await interactive.locator('[data-action="reactions"]').click({ delay: 560 });
      const anchor = await interactive.locator('[data-action="reactions"]').boundingBox();
      const picker = await interactive.locator('.reaction-popover').boundingBox();
      assert.ok(picker.y > anchor.y + anchor.height && picker.y < anchor.y + anchor.height + 12);
      assert.ok(picker.x >= 0 && picker.x + picker.width <= width);
      assert.equal(await interactive.getByRole('dialog').count(), 0);
      await interactive.locator('#live-app').screenshot({ path: path.join(output, `feed-reactions-${width}.png`) });
      await interactive.keyboard.press('Escape');
      await interactive.locator('[data-post-id="reading"] .post-actions [data-action="comments"]').click();
      await interactive.locator('[data-post-id="reading"] [data-action="comment-add"]').click();
      await interactive.getByRole('textbox', { name: '写下回应', exact: true }).fill('行内回应检查');
      assert.equal(await interactive.getByRole('dialog').count(), 0);
      const response = await interactive.locator('.inline-response').boundingBox();
      const post = await interactive.locator('[data-post-id="reading"]').boundingBox();
      assert.ok(response.x >= post.x && response.x + response.width <= post.x + post.width + 1);
      await interactive.locator('#live-app').screenshot({ path: path.join(output, `feed-inline-${width}.png`) });
    }
    const result = { original, rendered, differences, approvedDifferences, errors, external };
    await fs.writeFile(path.join(output, 'metrics.json'), JSON.stringify(result, null, 2));
    await fs.writeFile(path.join(output, 'comparison.html'), `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Feed 对照检查</title><style>body{background:#ece8e2;color:#34302e;font:14px/1.7 sans-serif;margin:24px}main{display:flex;gap:24px;flex-wrap:wrap}figure{margin:0}img{width:390px;max-width:100%;height:auto}figcaption{margin:8px 0}p{max-width:900px}</style><h1>Feed：静态稿与交互版对照</h1><p>左侧为历史静态 Feed 首页，右侧为当前交互版。比较共用视觉参数；已确认的行内交互与示例内容差异单独记录。</p><main><figure><figcaption>静态稿 · 390 × 884</figcaption><img src="feed-source.png" alt="静态 Feed 首页"></figure><figure><figcaption>交互版 · 390 × 884</figcaption><img src="feed-interactive.png" alt="交互 Feed 首页"></figure></main><h2>差异说明</h2><ul>${approvedDifferences.map(note => `<li>${note}</li>`).join('')}</ul><p>共用视觉参数偏差：${differences.length} 项。详细记录见 metrics.json。</p></html>`);
    assert.deepEqual(differences, [], 'Shared Feed design drift; inspect metrics.json and screenshots');
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log(JSON.stringify({ status: 'PASS', sharedDesignDifferences: differences.length, widths: [390, 375, 320], output }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
