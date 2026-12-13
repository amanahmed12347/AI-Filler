import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../frontend/node_modules/playwright-core/index.mjs';
import { connectDatabase } from '../../backend/src/config/database.js';
import { createPersistence } from '../../backend/src/db/persistence.js';
import { startServer } from '../../backend/src/server.js';

async function toolbar(browser, page, worker) {
  await page.bringToFront();
  await worker.evaluate(() => chrome.action.openPopup());
  const [context] = await worker.evaluate(() => chrome.runtime.getContexts({ contextTypes: ['POPUP'] }));
  assert.ok(context?.documentUrl.endsWith('/popup.html'));
  const cdp = await browser.newCDPSession(page);
  const { targetInfos } = await cdp.send('Target.getTargets');
  const { targetId } = targetInfos.find(target => target.url === context.documentUrl);
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: false });
  let sequence = 0;
  const pending = new Map();
  cdp.on('Target.receivedMessageFromTarget', event => {
    if (event.sessionId !== sessionId) return;
    const message = JSON.parse(event.message);
    pending.get(message.id)?.(message);
  });
  return async (method, params = {}) => {
    const id = ++sequence;
    let timer;
    const response = new Promise((resolve, reject) => {
      pending.set(id, resolve);
      timer = setTimeout(() => reject(new Error('Toolbar command timed out: ' + method)), 8000);
    });
    try {
      await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) });
      const result = await response;
      assert.equal(result.error, undefined);
      return result.result;
    } finally { clearTimeout(timer); pending.delete(id); }
  };
}

const dropdowns = process.env.AI_FILLER_DROPDOWNS === '1';
const mode = process.env.AI_FILLER_LEVER_FIXTURE === 'screenshot' ? 'screenshot' :
  process.env.AI_FILLER_LEVER_FIXTURE === '1' ? 'lever' : 'standard';
const lever = mode !== 'standard';

test('native toolbar authorizes and sequentially fills a recruitment form with AI disabled', { timeout: 90000 }, async t => {
  const origin = 'http://127.0.0.1:5173';
  const fixture = origin + '/extension-fixtures/recruitment.html';
  const source = dropdowns ? '../../test-pages/dropdowns-runtime.html' : mode === 'screenshot' ? '../../test-pages/lever-screenshot-runtime.html' :
    mode === 'lever' ? '../../test-pages/lever-mapping-runtime.html' : '../../test-pages/recruitment-runtime.html';
  const file = await readFile(new URL(source, import.meta.url), 'utf8');
  const storageDir = await mkdtemp(join(tmpdir(), 'filler-runtime-'));
  const mongoUri = 'mongodb://127.0.0.1:' + (process.env.MONGODB_LOCAL_PORT ?? '27018') +
    '/ai_filler_runtime_' + randomUUID().replaceAll('-', '') + '?replicaSet=aiFiller';
  const db = await connectDatabase(mongoUri);
  let runtime, browser;
  t.after(async () => {
    try { await browser?.close(); await db.dropDatabase(); }
    finally {
      if (runtime) await runtime.shutdown();
      else await db.close();
      await rm(storageDir, { recursive: true, force: true });
    }
  });
  const store = await createPersistence(db);
  const saved = await store.createProfile({
    fullName: 'Taylor Example', firstName: 'Taylor', email: 'synthetic@example.test', phone: '+1 555 010 2300',
    address: dropdowns ? {country:'India', region:'Karnataka', city:'Bangalore'} : { country: 'Canada', city: 'Ottawa' }, ...(dropdowns ? {currentLocation:'Bangalore'} : {}), ...(lever ? { currentLocation: 'Ottawa',
      linkedinUrl: 'https://example.test/network', githubUrl: 'https://example.test/code', portfolioUrl: 'https://example.test/work' } : {}), professionalSummary: 'Builds accessible web tools.',
  });
  await store.withProfileWrite(saved.publicId, async ops => {
    await ops.create('Education', { institution: 'Example College', degree: 'BSc' });
    await ops.create('WorkExperience', { company: 'Example Studio', jobTitle: 'Developer', isCurrent: true });
    await ops.create('Skill', { name: 'TypeScript' });
    if (lever) await ops.create('WorkExperience', { company: 'Past Internship', jobTitle: 'Intern', isCurrent: false });
    await ops.updateJobPreferences({ workModes: ['remote'], ...(dropdowns ? {preferredLocations:[{location:'Bombay', priority:1}]} : {}), ...(lever ? { preferredLocations: [{ location: 'Toronto', priority: 1 }] } : {}) });
  });
  runtime = await startServer({ host: '127.0.0.1', port: 8082, mongoUri, frontendOrigin: origin, storageDir },
    { connect: async () => db, initialize: async () => store, ai: { readiness: () => ({ state: 'missing' }),
      generate: async () => assert.fail('Synthetic direct run must never invoke AI') } });
  for (const endpoint of ['/api/autofill/health', '/api/agent/health']) {
    const { data } = await (await fetch(origin + endpoint)).json();
    assert.equal(data.configuration, 'missing');
  }
  const extension = fileURLToPath(new URL('../', import.meta.url));
  browser = await chromium.launchPersistentContext('', { channel: 'chromium', headless: false, viewport: null,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension] });
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker');
  await worker.evaluate(() => {
    globalThis.runtimeTrace = [];
    const trace = globalThis.runtimeTrace;
    const getTab = chrome.tabs.get.bind(chrome.tabs);
    chrome.tabs.get = async (...args) => {
      const tab = await getTab(...args);
      if (!trace.some(row => row.stage === 'active-tab')) trace.push({ stage: 'active-tab', active: tab.active, url: tab.url });
      return tab;
    };
    const execute = chrome.scripting.executeScript.bind(chrome.scripting);
    chrome.scripting.executeScript = async options => {
      const results = await execute(options);
      trace.push({ stage: options.files ? 'injection' : 'authorization-probe', documentBound: Boolean(results[0]?.documentId) });
      return results;
    };
    const send = chrome.tabs.sendMessage.bind(chrome.tabs);
    let first = true;
    chrome.tabs.sendMessage = async (tab, message, options) => {
      if (message.type === 'WRITE_DIRECT') trace.push({ stage: 'write', id: message.mapping.fieldId });
      const result = await send(tab, message, options);
      if (message.type === 'SCAN_DIRECT') trace.push({ stage: 'scan', order: result.order, rows: result.rows });
      if (message.type === 'WRITE_DIRECT') {
        if (first && !globalThis.isLeverFixture) {
          first = false;
          await new Promise(resolve => { globalThis.releaseRuntimeVerification = resolve; });
        }
        trace.push({ stage: 'verification', id: message.mapping.fieldId, outcome: result });
      }
      return result;
    };
    const request = fetch.bind(globalThis);
    globalThis.fetch = async (url, options) => {
      if (String(url).endsWith('/api/autofill/analyze')) {
        const input = JSON.parse(options.body);
        trace.push({ stage: 'match', fields: input.fields.map(field => field.fieldId), ai: Boolean(input.authorization) });
      }
      const response = await request(url, options);
      if (String(url).includes('projection=availability') && !trace.some(row => row.stage === 'profile')) {
        trace.push({ stage: 'profile', ok: response.ok, revisionPresent: response.headers.has('ETag') });
      }
      return response;
    };
  });
  const [page] = browser.pages();
  const errors = [];
  if (dropdowns) {
    const diagnostics = await browser.newCDPSession(page);
    await diagnostics.send('Runtime.enable');
    await diagnostics.send('Log.enable');
    diagnostics.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) =>
      errors.push(e.exception?.description || e.text));
    diagnostics.on('Log.entryAdded', ({ entry }) => {
      if (/pattern attribute|invalid regular expression/i.test(entry.text)) errors.push(entry.text);
    });
  }
  await page.route(fixture, route => route.fulfill({ contentType: 'text/html', body: file }));
  await page.goto(fixture);
  const popup = await toolbar(browser, page, worker);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await popup('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.equal(exceptionDetails, undefined);
    return result.value;
  };
  const wait = async predicate => {
    for (let i = 0; i < 155; i++) {
      const result = await predicate();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.fail('Expected runtime state was not reached');
  };
  await wait(() => evaluate("!document.querySelector('#website-authorize').hidden && !document.querySelector('#website-authorize').disabled"));
  await page.evaluate(() => {
    window.__aiFillerActive = [];
    new MutationObserver(records => {
      for (const record of records) {
        if (record.attributeName === 'data-ai-filler-active') {
          window.__aiFillerActive.push(record.target.getAttribute('data-ai-filler-active'));
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-ai-filler-active'] });
  });
  assert.equal(await page.locator(lever ? '[name=name]' : '[name=first]').inputValue(), '');
  await evaluate("document.querySelector('#website-authorize').click()");
  if (!lever) {
    await wait(() => worker.evaluate(() => Boolean(globalThis.releaseRuntimeVerification)));
    assert.equal(await page.locator('[name=first]').inputValue(), 'Taylor');
    assert.equal(await page.locator('[name=phone]').inputValue(), '');
  } else {
    await worker.evaluate(() => { globalThis.isLeverFixture = true; globalThis.releaseRuntimeVerification?.(); });
  }
  const pending = await worker.evaluate(() => globalThis.runtimeTrace);
  if (!lever) {
    assert.equal(pending.filter(item => item.stage === 'match').length, 1);
    assert.equal(pending.filter(item => item.stage === 'verification').length, 0);
    await worker.evaluate(() => globalThis.releaseRuntimeVerification());
  }
  const ended = await wait(async () => {
    const reply = await evaluate("chrome.runtime.sendMessage({type:'DIRECT_STATUS'})");
    if (reply.data?.state === 'FAILED') assert.fail(JSON.stringify(reply.data));
    return reply.data?.state === 'COMPLETED' && reply.data;
  });
  const trace = await worker.evaluate(() => globalThis.runtimeTrace);
  const output = fileURLToPath(new URL('../../.local/evidence/' + (dropdowns ? 'dropdowns' : mode === 'screenshot' ? 'lever-screenshot-runtime' :
    mode === 'lever' ? 'lever-mapping-runtime' : 'recruitment-runtime') + '/', import.meta.url));
  await mkdir(output, { recursive: true });
  await writeFile(join(output, 'runtime-trace.json'), JSON.stringify({ trace, rows: ended.rows }, null, 2));
  await page.screenshot({ path: join(output, 'filled-form.png'), fullPage: true });
  const screenshot = await popup('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(output, 'native-results.png'), Buffer.from(screenshot.data, 'base64'));
  assert.ok(trace.find(item => item.stage === 'active-tab' && item.active && item.url === fixture));
  for (const stage of ['authorization-probe', 'injection']) assert.ok(trace.find(item => item.stage === stage && item.documentBound));
  assert.ok(trace.find(item => item.stage === 'profile' && item.ok && item.revisionPresent));
  assert.ok((await page.evaluate(() => window.__aiFillerActive)).includes('true'));
  assert.equal(await page.locator('[data-ai-filler-active]').count(), 0);
  assert.equal(await page.locator(lever ? '[name=name]' : '[name=first]').evaluate(element => element.style.outline), '');
  assert.equal(trace.filter(item => item.stage === 'match').every(item => item.fields.length === 1 && !item.ai), true);
  const scan = trace.find(item => item.stage === 'scan');
  const revealed = new Set(scan.rows.filter(row => row.skipReason === 'Control hidden during scan').map(row => row.fieldId));
  const writes = trace.filter(item => item.stage === 'write').map(item => item.id);
  const staticWrites = writes.filter(fieldId => !revealed.has(fieldId));
  assert.deepEqual(staticWrites, scan.order.filter(fieldId => staticWrites.includes(fieldId)));
  if (dropdowns) {
    const events = await page.evaluate(() => window.eventsLog);
    await writeFile(join(output, 'events.json'), JSON.stringify(events));
    const values = await page.locator('input[type=email]').evaluateAll(nodes => nodes.map(n => n.value));
    const validation = { errors, values, results: ended.rows.slice(1, 7).map(({status, reason}) => ({status, reason})) };
    await writeFile(join(output, 'validation.json'), JSON.stringify(validation, null, 2));
    assert.deepEqual(errors, []);
    const email = 'synthetic@example.test';
    assert.deepEqual(values, ['', '', '', email, '', email]);
    assert.deepEqual(validation.results.map(row => row.status), ['REVIEW', 'REVIEW', 'REVIEW', 'VERIFIED', 'REVIEW', 'REVIEW']);
    for (const i of [0, 1]) assert.match(validation.results[i].reason, /Before filling: .*pattern is invalid/);
    assert.match(validation.results[2].reason, /does not match the website pattern/);
    assert.match(validation.results[5].reason, /After filling: .*pattern is invalid/);
    assert.equal(await page.locator('#legacy').getAttribute('pattern'), '[a-z.-]+@example[.]test');
    assert.equal(await page.locator('#valid').evaluate(n => n.validity.valid), true);
    assert.deepEqual(events, ['first', 'country', 'state', 'open:here', 'select:Bengaluru, Karnataka',
      'open:job', 'search:Bombay', 'select:Mumbai', 'open:school', 'search:Example College',
      'select:Example College', 'mode', 'degree', 'open:unmatched', 'close:unmatched', 'phone']);
    for (const [selector, value] of Object.entries({
      '#nation': '91', '#region': 'KA', '#school': 'Example College', '#shadow select': '8',
      '#missing': '', '#existing': 'Canada', '#manual': '', '[name=phone]': '+1 555 010 2300',
    })) assert.equal(await page.locator(selector).inputValue(), value);
    assert.equal(await page.locator('#unmatched').textContent(), 'Select...');
    assert.equal(ended.rows.filter(row => row.status === 'REVIEW' && row.label === 'City').length, 2);
    assert.equal(await page.locator('#here').textContent(), 'Bengaluru, Karnataka');
    assert.equal(await page.locator('#job').textContent(), 'Mumbai');
    assert.equal(await page.locator('#modes [aria-selected=true]').textContent(), 'Remote');
    assert.equal(ended.rows.filter(row => row.status === 'VERIFIED').length, 10);
    return;
  }
  if (lever) {
    const expected = {
      name: 'Taylor Example', email: 'synthetic@example.test', phone: '+1 555 010 2300',
      currentLocation: 'Ottawa', currentCompany: 'Example Studio', currentTitle: 'Developer',
      linkedIn: 'https://example.test/network', github: 'https://example.test/code',
      otherWebsite: 'https://example.test/work', preferredLocation: 'Toronto',
      opportunityLocationId: '', headline: '', prefilled: 'Already entered',
      disabledPhone: '', readOnlyLocation: '', age: '',
    };
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(await page.locator('[name=' + name + ']').inputValue(), value, name);
    }
    const verified = mode === 'screenshot' ? 7 : 10;
    assert.equal(ended.rows.filter(row => row.status === 'VERIFIED').length, verified);
    assert.equal(ended.rows.filter(row => row.status === 'FAILED').length, 0);
    assert.equal(scan.rows.length, 44);
    assert.equal(await page.locator('form').getAttribute('data-submitted'), null);
    assert.deepEqual(trace.filter(item => ['write', 'verification'].includes(item.stage)).map(item => item.stage),
      Array(verified).fill(['write', 'verification']).flat());
    const indexOf = (stage, label) => {
      const id = ended.rows.find(row => row.label.startsWith(label)).fieldId;
      return trace.findIndex(event => event.stage === stage && (event.id === id || event.fields?.includes(id)));
    };
    assert.ok(indexOf('verification', 'Current company') < indexOf('match', 'Current job title'));
    if (mode === 'screenshot') {
      const byLabel = new Map(ended.rows.map(row => [row.label, row]));
      for (const label of ['LinkedIn URL', 'GitHub URL', 'Other website']) {
        assert.equal(byLabel.get(label).status, 'ALREADY_PRESENT', label);
        assert.equal(byLabel.get(label).skipReason, 'Existing value preserved', label);
      }
      assert.equal(byLabel.get('Opportunity Location Id').status, 'UNAVAILABLE');
      assert.match(byLabel.get('Professional headline').diagnostic.reason, /No saved professional headline/);
    }
    return;
  }
  assert.equal(trace.find(item => item.stage === 'scan').rows.length, 17);
  assert.deepEqual(trace.filter(item => ['write', 'verification'].includes(item.stage)).map(item => item.stage),
    Array(13).fill(['write', 'verification']).flat());
  for (const [name, expected] of Object.entries({ first: 'Taylor', phone: '+1 555 010 2300', country: 'CA', city: 'Ottawa',
    university: 'Example College', degree: 'BSc', employer: 'Example Studio', skills: 'TypeScript', summary: 'Builds accessible web tools.',
    email: 'existing@example.test', 'preset-mode': 'onsite', portfolio: '', age: '' })) {
    assert.equal(await page.locator('[name=' + name + ']').inputValue(), expected, name);
  }
  assert.equal(await page.getByRole('combobox', { name: 'Work arrangement', exact: true }).textContent(), 'Remote');
  assert.equal(await page.locator('#summary-editable').textContent(), 'Builds accessible web tools.');
  assert.equal(await page.locator('#shadow-host').evaluate(host => host.shadowRoot.querySelector('input').value), 'Example College');
  assert.equal(await page.frameLocator('#degree-frame').locator('input').inputValue(), 'BSc');
  assert.equal(ended.rows.filter(row => row.status === 'VERIFIED').length, 13);
  const byLabel = new Map(ended.rows.map(row => [row.label, row]));
  const eventIndex = (stage, label) => {
    const id = byLabel.get(label).fieldId;
    return trace.findIndex(event => event.stage === stage && (event.id === id || event.fields?.includes(id)));
  };
  assert.ok(eventIndex('verification', 'Country') < eventIndex('match', 'City'));
  assert.ok(eventIndex('verification', 'City') < eventIndex('match', 'University'));
  assert.equal(byLabel.get('Preferred work mode').skipReason, 'Existing value preserved');
  assert.equal(byLabel.get('Email address').skipReason, 'Existing value preserved');
  assert.equal(byLabel.get('Manual field').reason, 'Restricted field');
  assert.equal(byLabel.get('Portfolio URL').diagnostic.reason, 'No saved portfolio URL value is available for this field.');
  assert.equal(await page.locator('form').getAttribute('data-submitted'), null);
});
