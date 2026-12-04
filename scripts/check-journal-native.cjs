const { chromium } = require('playwright');
const assert = require('node:assert/strict');
if (process.env.JOURNAL_UI_TEST !== '1') throw Error('Use the isolated AI-disabled test service.');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(() => {
      window.androidBridge = {};
      let listener;
      let savedExport;
      window.__keyboard = (visible) => listener?.({ visible });
      window.__savedExport = () => savedExport;
      window.Capacitor = {
        getPlatform: () => 'android',
        isNativePlatform: () => true,
        PluginHeaders: [
          {
            name: 'LanApi',
            methods: ['connection', 'configure', 'forget', 'request'].map((name) => ({
              name,
              rtype: 'promise',
            })),
          },
          {
            name: 'KeyboardState',
            methods: [
              { name: 'addListener', rtype: 'callback' },
              { name: 'removeListener', rtype: 'promise' },
            ],
          },
          { name: 'ChatExport', methods: [{ name: 'save', rtype: 'promise' }] },
        ],
        nativeCallback(plugin, method, options, callback) {
          listener = callback;
          callback({ visible: false });
          return 'keyboard';
        },
        async nativePromise(plugin, method, options) {
          if (plugin === 'ChatExport') {
            savedExport = options;
            return { saved: true };
          }
          if (plugin === 'KeyboardState') return;
          if (method === 'connection')
            return { configured: true, server: 'https://192.168.50.10:17402' };
          if (method === 'request') {
            const res = await fetch(options.path, {
              method: options.method,
              headers: { 'Content-Type': 'application/json' },
              ...(options.method === 'POST' ? { body: options.body } : {}),
            });
            return { status: res.status, data: await res.json() };
          }
          return { configured: true, server: 'https://192.168.50.10:17402' };
        },
      };
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.setProperty('--safe-area-inset-top', '32px');
        document.documentElement.style.setProperty('--safe-area-inset-bottom', '18px');
      });
    });
    await page.goto('http://127.0.0.1:17420');
    await page.locator('.rf-native').waitFor();
    await page.getByRole('tab', { name: '备忘录' }).click();
    await page.getByRole('button', { name: '添加备忘录' }).click();
    await page.getByLabel('事件', { exact: true }).focus();
    const before = (await page.locator('.rf-home-tabs').boundingBox()).y;
    await page.evaluate(() => window.__keyboard(true));
    assert.equal(await page.locator('.rf-home-tabs').count(), 0);
    await page.evaluate(() => window.__keyboard(false));
    assert.equal(await page.locator('.rf-home-tabs').isVisible(), true);
    assert.equal((await page.locator('.rf-home-tabs').boundingBox()).y, before);
    await page.getByRole('button', { name: '关闭弹窗' }).click();
    const bounds = await page.locator('.rf-toolbar').boundingBox();
    assert(bounds.y >= 32, 'system status bar is reserved');
    await page.getByRole('button', { name: '进入聊天', exact: true }).click();
    await page.waitForURL('**/legacy.html#chat');
    await page.getByText('合成 APK 回归消息', { exact: true }).first().waitFor();
    // Existing native export behavior remains available; no model calls are made.
    await page.getByRole('button', { name: '设置', exact: true }).click();
    await page.getByRole('button', { name: '聊天记录', exact: true }).click();
    const exportButton = page.getByRole('button', { name: /导出聊天/ }).first();
    await exportButton.click();
    await page.waitForFunction(() => !!window.__savedExport());
    assert((await page.evaluate(() => window.__savedExport())).text.includes('合成 APK 回归消息'));
    await page.getByRole('button', { name: '返回日常', exact: true }).click();
    await page.waitForURL('http://127.0.0.1:17420/');
    console.log(
      'Simulated Android passed: safe area, keyboard navigation restore, real history, native TXT export and return to journal.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
