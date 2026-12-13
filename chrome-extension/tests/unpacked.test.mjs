import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../frontend/node_modules/playwright-core/index.mjs';

test('loaded MV3 extension renders the popup and restricts fixture messages', { timeout: 120000 }, async t => {
  const extension = fileURLToPath(new URL('../', import.meta.url));
  const browser = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: ['--disable-gpu', '--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  t.after(() => browser.close());
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker', { timeout: 10000 });
  const prefix = worker.url().replace(/\/worker\.js$/, '');
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(prefix + '/popup.html');
  await page.locator('#backend').filter({ hasText: 'Connected' }).waitFor({ timeout: 8000 });
  assert.equal(await page.locator('#database').textContent(), 'Ready');
  assert.ok(['Missing', 'Available'].includes(await page.locator('#profile').textContent()));
  assert.equal(await page.locator('img').evaluate(img => img.naturalWidth), 32);
  assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(245, 244, 223)');
  await mkdir('.local/evidence/phase-11', { recursive: true });
  await page.setViewportSize({ width: 480, height: 430 });
  await page.screenshot({ path: '.local/evidence/phase-11/popup.png' });
  const request = type => page.evaluate(type => chrome.runtime.sendMessage({ type }), type);
  assert.equal((await request('UNSUPPORTED')).ok, false);
  console.log('Popup rendered and worker rejected unsupported message.');
  const fixture = await browser.newPage();
  await fixture.goto('http://127.0.0.1:5173/extension-fixtures/connection.html');
  await fixture.bringToFront();
  const before = await fixture.content();
  assert.deepEqual(await request('GET_TAB_STATE'), { ok: true, data: { connected: false } });
  const result = await request('TEST_CONTENT_CONNECTION');
  assert.deepEqual(result, { ok: true, data: { connected: true } });
  console.log('Fixture acknowledged.');
  assert.equal(await fixture.content(), before);
  const cdp = await browser.newCDPSession(page);
  await cdp.send('ServiceWorker.enable');
  const stopped = new Promise(resolve => {
    const listener = ({ versions }) => {
      if (!versions.some(version => version.scriptURL === worker.url() && version.runningStatus === 'stopped')) return;
      cdp.off('ServiceWorker.workerVersionUpdated', listener);
      resolve(true);
    };
    cdp.on('ServiceWorker.workerVersionUpdated', listener);
    setTimeout(() => { cdp.off('ServiceWorker.workerVersionUpdated', listener); resolve(false); }, 2500).unref();
  });
  await cdp.send('ServiceWorker.stopAllWorkers');
  t.diagnostic('Worker stop reported by Chromium: ' + await stopped);
  assert.deepEqual(await request('GET_TAB_STATE'), { ok: true, data: { connected: true } });
  const second = await browser.newPage();
  await second.goto('http://127.0.0.1:5173/extension-fixtures/second.html');
  await second.bringToFront();
  assert.deepEqual(await request('GET_TAB_STATE'), { ok: true, data: { connected: false } });
  assert.deepEqual(await request('TEST_CONTENT_CONNECTION'), { ok: true, data: { connected: true } });
  const secondId = await page.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
  await second.close();
  await page.waitForFunction(async id => !(('tab:' + id) in
    await chrome.storage.session.get('tab:' + id)), secondId);
  await fixture.bringToFront();
  assert.deepEqual(await request('GET_TAB_STATE'), { ok: true, data: { connected: true } });
  await fixture.goto('http://127.0.0.1:5173/extension-fixtures/second.html');
  assert.deepEqual(await request('GET_TAB_STATE'), { ok: true, data: { connected: false } });
  await fixture.goto('http://127.0.0.1:5173/extension-fixtures/inactive.html');
  assert.equal((await request('TEST_CONTENT_CONNECTION')).ok, false);
  const workspaceOpened = browser.waitForEvent('page', { timeout: 10000 });
  assert.equal((await request('OPEN_WORKSPACE')).ok, true);
  const workspace = await workspaceOpened;
  await workspace.waitForURL('http://127.0.0.1:5173/');
  const tabId = await page.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:5173/' }))[0].id);
  await page.evaluate(id => chrome.tabs.setZoom(id, 2), tabId);
  assert.equal(await page.evaluate(id => chrome.tabs.getZoom(id), tabId), 2);
  for (const fragment of ['#profile', '#demo']) {
    await workspace.goto('http://127.0.0.1:5173/' + fragment);
    await workspace.locator('main h1').waitFor();
    assert.equal(await workspace.evaluate(() => document.documentElement.scrollWidth === document.documentElement.clientWidth), true);
  }
  await page.evaluate(id => chrome.tabs.setZoom(id, 1), tabId);
  assert.deepEqual(errors, []);
  const { product } = await cdp.send('Browser.getVersion');
  t.diagnostic(product);
});
