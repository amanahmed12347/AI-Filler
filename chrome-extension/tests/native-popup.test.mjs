import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../frontend/node_modules/playwright-core/index.mjs';

for (const auto of [false, true]) test(auto ? 'opening the native toolbar popup starts the authorized fixture' :
  'native Chromium toolbar popup renders at 480 CSS pixels and loads Inter', { timeout: 45000 }, async t => {
  const extension = fileURLToPath(new URL('../', import.meta.url));
  const browser = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: false, viewport: null,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  t.after(() => browser.close());
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker');
  const [page] = browser.pages();
  await page.goto('http://127.0.0.1:5173/extension-fixtures/' + (auto ? 'autofill.html' : 'recruitment.html'));
  if (auto) await page.locator('form').evaluate(form => form.remove());
  await page.bringToFront();
  await worker.evaluate(() => chrome.action.openPopup());
  const [popup] = await worker.evaluate(() => chrome.runtime.getContexts({ contextTypes: ['POPUP'] }));
  assert.ok(popup?.documentUrl.endsWith('/popup.html'));
  const cdp = await browser.newCDPSession(page);
  const { targetInfos } = await cdp.send('Target.getTargets');
  assert.equal(targetInfos.filter(target => target.url === popup.documentUrl).length, 1);
  const { targetId } = targetInfos.find(target => target.url === popup.documentUrl);
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: false });
  let sequence = 0;
  const pending = new Map();
  const errors = [];
  cdp.on('Target.receivedMessageFromTarget', event => {
    if (event.sessionId !== sessionId) return;
    const message = JSON.parse(event.message);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request?.reject(new Error(message.error.message));
      else request?.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(message.params.type)) {
      errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
    }
    if (message.method === 'Log.entryAdded' && ['warning', 'error'].includes(message.params.entry.level)) {
      errors.push(message.params.entry.text);
    }
  });
  async function send(method, params = {}) {
    const id = ++sequence;
    const response = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    const timer = setTimeout(() => {
      pending.get(id)?.reject(new Error('No response from native popup for ' + method));
      pending.delete(id);
    }, 5000);
    try {
      await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) });
      return await response;
    } finally { clearTimeout(timer); pending.delete(id); }
  }
  await send('Log.enable');
  await send('Runtime.enable');
  const { result, exceptionDetails } = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true,
    expression: `(async () => {
      const fonts = await document.fonts.load('600 16px Inter');
      await document.fonts.ready;
      const reply = await chrome.runtime.sendMessage({type: 'GET_CONNECTION_STATUS'});
      let direct = await chrome.runtime.sendMessage({type: 'DIRECT_STATUS'});
      if (${auto}) for (let attempt = 0; direct.data?.state !== 'COMPLETED' && attempt < 40; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 100));
        direct = await chrome.runtime.sendMessage({type: 'DIRECT_STATUS'});
      }
      const action = document.querySelector(${auto} ? '#direct-start' : '#website-authorize');
      for (let attempt = 0; attempt < 30 && (action.hidden || action.disabled); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      const labels = [...document.querySelectorAll('h1, .connection dt, .connection dd, .counts dt')];
      const singleLine = labels.every(label => {
        const range = document.createRange();
        const text = [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        range.selectNodeContents(text);
        return [...range.getClientRects()].filter(rect => rect.width && rect.height).length === 1;
      });
      const authorize = action.getBoundingClientRect();
      return {
        singleLine, authorizeVisible: authorize.width > 0 && authorize.bottom <= innerHeight,
        viewport: innerWidth, body: document.body.getBoundingClientRect().width,
        root: document.documentElement.scrollWidth, font: getComputedStyle(document.body).fontFamily,
        loaded: fonts.map(font => font.status), service: reply.ok, database: reply.data?.database,
        authorization: direct.ok && direct.data.state,
      };
    })()`,
  });
  assert.equal(exceptionDetails, undefined);
  const metrics = result.value;
  assert.deepEqual(metrics.loaded, ['loaded']);
  assert.match(metrics.font, /^Inter/);
  assert.deepEqual([metrics.viewport, metrics.body, metrics.root], [480, 480, 480]);
  assert.equal(metrics.singleLine, true);
  assert.equal(metrics.authorizeVisible, true);
  assert.equal(metrics.service, true);
  assert.equal(metrics.database, 'Ready');
  assert.equal(metrics.authorization, auto ? 'COMPLETED' : 'UNAUTHORIZED');
  assert.deepEqual(errors, []);
  const directory = fileURLToPath(new URL('../../.local/evidence/popup-fix/', import.meta.url));
  await mkdir(directory, { recursive: true });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(directory + (auto ? 'native-toolbar-auto-start.png' : 'native-toolbar-480.png'), Buffer.from(data, 'base64'));
  t.diagnostic(JSON.stringify(metrics));
});
