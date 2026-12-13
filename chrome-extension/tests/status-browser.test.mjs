import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../frontend/node_modules/playwright-core/index.mjs';
import { startServer } from '../../backend/src/server.js';
import { connectDatabase } from '../../backend/src/config/database.js';
import { createAiService } from '../../backend/src/ai/service.js';
import { fullDraft } from '../../backend/verification/fixtures/extraction.js';
import { createPersistence } from '../../backend/src/db/persistence.js';
import { seedThroughWorkspace, workspaceActions } from './system-workspace.mjs';

const autofillOnly = process.env.AI_FILLER_AUTOFILL_ONLY === '1';
test(autofillOnly ? 'MongoDB-backed Chromium autofill, review, authorization, restart and deletion' :
  'full system creates and imports in React, autofills across the extension, restarts and deletes', { timeout: 240000 }, async t => {
  const extension = fileURLToPath(new URL('../', import.meta.url));
  const storageDir = await mkdtemp(join(tmpdir(), 'ai-filler-extension-'));
  const mongoUri = 'mongodb://127.0.0.1:' + (process.env.MONGODB_LOCAL_PORT ?? '27018') +
    '/ai_filler_phase14_' + randomUUID().replaceAll('-', '') + '?replicaSet=aiFiller';
  let browser, runtime, database;
  t.after(async () => {
    try {
      await browser?.close();
      await database?.dropDatabase();
    } finally {
      if (runtime) await runtime.shutdown();
      else await database?.close();
      await rm(storageDir, { recursive: true, force: true });
    }
  });
  const offline = await fetch('http://127.0.0.1:8082/api/ready', { signal: AbortSignal.timeout(2000) }).catch(() => null);
  assert.equal(offline, null, 'Port 8082 must be free for this isolated verification.');
  browser = await chromium.launchPersistentContext('', {
    channel: 'chromium', viewport: { width: 480, height: 430 },
    args: ['--disable-gpu', '--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  const worker = browser.serviceWorkers()[0] ?? await browser.waitForEvent('serviceworker', { timeout: 12000 });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(worker.url().replace(/worker\.js$/, 'popup.html'));
  await page.locator('#status').filter({ hasText: 'Local backend unavailable' }).waitFor();
  await mkdir('.local/evidence/phase-11', { recursive: true });
  const shot = name => page.screenshot({ path: '.local/evidence/phase-11/' + name + '.png' });
  await shot('backend-offline');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus-visible').count(), 1);

  database = await connectDatabase(mongoUri);
  const frontendOrigin = 'http://127.0.0.1:5173';
  const calls = [];
  let configured = false;
  const Gemini = 'gemini-fixture';
  const openRouter = 'fixture/model:free';
  const providerCalls = [];
  const mocked = createAiService({
    env: { AI_PROVIDER: 'priority', OPENROUTER_API_KEY: 'phase13-fixture-only', OPENROUTER_MODEL: openRouter,
      GEMINI_API_KEY: 'gemini-fixture-only', GEMINI_MODEL: Gemini },
    catalog: [{ provider: 'gemini', id: Gemini }, { provider: 'openrouter', id: openRouter }].map(model => ({
      ...model, checkedAt: Date.now(), available: true, freeTierEligible: true, inputPrice: '0', outputPrice: '0',
      structuredOutput: true, contextTokens: 65536, evaluation: { accuracy: 1, latencyMs: 5 },
    })),
    transport: async (providerUrl, init) => {
      const request = JSON.parse(init.body);
      const gemini = providerUrl.includes('googleapis');
      const prompt = JSON.parse(gemini ? request.contents[0].parts[0].text : request.messages.at(-1).content);
      const resume = Object.hasOwn(prompt, 'untrustedResumeText');
      const assistantRequest = Object.hasOwn(prompt, 'userInstruction');
      providerCalls.push(gemini ? 'gemini' : 'openrouter');
      if (gemini && !resume && !assistantRequest) return Response.json({}, { status: 503 });
      const reply = value => Response.json(gemini
        ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(value) }] } }] }
        : { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }] });
      if (!resume && !assistantRequest && !prompt.untrustedFormFields.some(field => field.label === 'Describe your professional background')) {
        return reply({ mappings: [] });
      }
      calls.push(prompt);
      if (Object.hasOwn(prompt, 'untrustedResumeText')) {
        assert.match(request.systemInstruction.parts[0].text, /untrusted evidence/);
        return reply(fullDraft);
      }
      const assistant = Object.hasOwn(prompt, 'userInstruction');
      const target = prompt.untrustedFormFields.find(field => field.label === (assistant
        ? 'Explain your professional experience' : 'Describe your professional background'));
      assert.ok(target?.permittedFacts.length);
      const sourceRef = target.permittedFacts[0].ref;
      const assistantTargets = assistant ? [target, prompt.untrustedFormFields.find(field => field.label === 'Summarize your professional background')] : [];
      const json = assistant ? { intent: 'PROPOSE_CHANGES', message: 'Review these proposals.', warnings: [], answerRef: null,
        proposedChanges: assistantTargets.map(field => ({ fieldId: field.fieldId, existingValue: null, proposedValue: null,
          sourceRef: field.permittedFacts[0].ref, optionLabel: null, reason: 'Fixture fact.', status: 'PENDING_APPROVAL' })) } :
        { mappings: [{ fieldId: target.fieldId, fieldLabel: target.label, suggestedValue: null, source: 'GENERATED',
          sourceRefs: [sourceRef], confidence: 0.98, status: 'GENERATED', optionLabel: null }] };
      return reply(json);
    },
  });
  const ai = { readiness: () => configured ? mocked.readiness() : { state: 'missing' }, generate: mocked.generate };
  const config = { host: '127.0.0.1', port: 8082, frontendOrigin, mongoUri, storageDir };
  const start = () => startServer(config, { connect: async () => database, ai });
  runtime = await start();
  const timings = {};
  async function measure(name, action) {
    const start = performance.now();
    const result = await action();
    timings[name] = Math.round(performance.now() - start);
    return result;
  }
  const url = path => frontendOrigin + '/api/' + path;
  assert.equal((await measure('Readiness via Vite', () => fetch(url('ready')))).status, 200);
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.locator('#profile').filter({ hasText: 'Missing' }).waitFor();
  assert.equal(await page.locator('#autofill').textContent(), 'Not configured');
  await shot('profile-missing');
  configured = true;
  await mkdir('.local/evidence/phase-14', { recursive: true });
  const workspacePage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const workspaceShot = name => workspacePage.screenshot({ path: '.local/evidence/phase-14/' + name + '.png', fullPage: true });
  let workspace;
  if (autofillOnly) {
    const store = await createPersistence(database);
    const saved = await store.createProfile({
      fullName: 'Synthetic Extension Fixture', firstName: 'Synthetic', lastName: 'Fixture',
      email: 'fixture@example.test', phone: '+1 555 010 0200',
      professionalSummary: 'Builds accessible interface prototypes.',
      address: { city: 'Fixture City' }, yearsOfExperience: 4,
      projects: [{ name: 'Synthetic Interface', description: 'An interactive prototype.' }],
      otherLinks: [{ label: 'Mastodon', url: 'https://social.example.test/fixture' }],
    });
    await store.withProfileWrite(saved.publicId, async ops => {
      await ops.create('Education', { institution: 'Fixture Academy' });
      await ops.create('WorkExperience', { company: 'Fixture Lab', jobTitle: 'Engineer', isCurrent: true });
      await ops.create('Skill', { name: 'CaféScript' });
      await ops.create('Certification', { name: 'Fixture Certificate', issuer: 'Fixture Guild' });
    });
    workspace = workspaceActions(workspacePage, frontendOrigin);
  } else {
    workspace = await seedThroughWorkspace(workspacePage, frontendOrigin, database, calls, measure, workspaceShot);
  }
  calls.length = 0;
  providerCalls.length = 0;
  configured = false;
  const profile = await measure('Profile retrieval via Vite', () => fetch(url('profile')));
  const preferences = await fetch('http://127.0.0.1:8082/api/profile/job-preferences', {
    method: 'PUT', headers: { Origin: frontendOrigin, 'Content-Type': 'application/json', 'If-Match': profile.headers.get('ETag') },
    body: JSON.stringify({ workModes: ['remote'], employmentTypes: ['Full-time'], availabilityDate: '2032-01-15' }),
  });
  assert.equal(preferences.status, 200);
  await measure('Popup refresh to profile status', async () => {
    await page.getByRole('button', { name: 'Refresh' }).click();
    await page.locator('#profile').filter({ hasText: 'Available' }).waitFor();
  });
  assert.equal(await page.getByText('Synthetic Extension Fixture').count(), 0);
  await shot('profile-available');
  const fixture = await browser.newPage();
  const fixtureErrors = [];
  fixture.on('pageerror', error => fixtureErrors.push(error.message));
  await fixture.goto(frontendOrigin + '/extension-fixtures/autofill.html');
  await fixture.bringToFront();
  await fixture.locator('form').evaluate(form => form.addEventListener('submit', event => {
    event.preventDefault();
    form.dataset.submitted = 'yes';
  }));
  const status = value => page.locator('#direct-status').filter({ hasText: value }).waitFor();
  const click = id => page.locator('#direct-' + id).click();
  const request = type => page.evaluate(type => chrome.runtime.sendMessage({ type }), type);
  const authOrigin = worker.url().replace(/\/worker\.js$/, '');
  const testAnalysis = (origin, body) => fetch('http://127.0.0.1:8082/api/autofill/analyze', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const fields = [{ fieldId: 'first', type: 'text', label: 'First name' }];
  assert.equal((await testAnalysis(authOrigin, { fields, authorization: { consent: false } })).status, 403);
  assert.equal((await testAnalysis('chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', { fields })).status, 403);
  await workspace.changePhone('+1 555 010 0300');
  await fixture.bringToFront();
  // Hold only the first real content-script acknowledgement at the browser-test boundary.
  await worker.evaluate(() => {
    const original = chrome.tabs.sendMessage;
    const send = original.bind(chrome.tabs);
    let held = false;
    chrome.tabs.sendMessage = async (tab, message, options) => {
      const result = await send(tab, message, options);
      if (message.type === 'WRITE_DIRECT' && !held) {
        held = true;
        chrome.tabs.sendMessage = original;
        await new Promise(resolve => { globalThis.releaseFixtureWrite = resolve; });
      }
      return result;
    };
  });
  await fixture.locator('[name=email]').fill('manual@example.test');
  await click('start');
  await fixture.waitForFunction(() => document.querySelector('[name="given-name"]').value === 'Synthetic');
  await page.locator('#current-field').filter({ hasText: 'First name' }).waitFor();
  assert.equal(await fixture.locator('[name=phone]').inputValue(), '');
  await page.screenshot({ path: '.local/evidence/phase-14/sequential-write-pending.png', fullPage: true });
  await click('stop');
  await worker.evaluate(() => globalThis.releaseFixtureWrite());
  await status('Stopped.');
  assert.equal(await page.locator('#count-filled').textContent(), '1');
  assert.equal(await fixture.locator('[name=phone]').inputValue(), '');
  assert.equal(await fixture.locator('[name=email]').inputValue(), 'manual@example.test');
  await page.screenshot({ path: '.local/evidence/phase-14/mid-write-stop.png', fullPage: true });
  await fixture.reload();
  await fixture.bringToFront();
  await mkdir('.local/evidence/phase-12', { recursive: true });
  if (autofillOnly) await fixture.locator('form').evaluate(form => {
    form.style.display = 'flex';
    form.style.flexDirection = 'column';
    const first = form.querySelector('[name="given-name"]').parentElement;
    const phone = form.querySelector('[name="phone"]').parentElement;
    phone.style.order = '-3';
    const failed = document.createElement('label');
    failed.style.order = '-2';
    const constraint = document.createElement('input');
    constraint.name = 'constrained-first';
    constraint.maxLength = 1;
    failed.append('First name ', constraint);
    form.append(failed);
    const reverting = document.createElement('label');
    reverting.style.order = '-2';
    const reverted = document.createElement('input');
    reverted.name = 'reverting-first';
    reverted.addEventListener('change', () => { reverted.value = ''; });
    reverting.append('First name ', reverted);
    form.append(reverting);
    const missing = document.createElement('label');
    missing.style.order = '-1';
    const unknown = document.createElement('input');
    unknown.name = 'unknown-field';
    missing.append('Favorite instrument ', unknown);
    form.append(missing);
    for (let index = 0; index < 24; index++) {
      const label = document.createElement('label');
      label.append('Additional application question ' + index + ' ', document.createElement('input'));
      form.append(label);
    }
    const events = [];
    form.addEventListener('input', event => { events.push(event.target.name); });
    window.fixtureFieldOrder = events;
    first.style.order = '0';
  });
  await fixture.locator('[name=email]').fill('manual@example.test');
  if (autofillOnly) await fixture.locator('form').evaluate(form => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'email';
    input.name = 'secondary-test-email';
    label.append('Email address ', input);
    form.append(label);
  });
  await fixture.locator('[name=mode]').evaluate(select => {
    for (let index = 0; index < 160; index++) select.add(new Option('Other region ' + index, 'region-' + index));
    select.form.querySelector('[name="given-name"]').addEventListener('change', () => {
      select.querySelector('option[value=remote]').replaceWith(new Option('Remote', 'remote-after-name'));
    }, { once: true });
  });
  await measure('Popup open to verified result', async () => {
    await page.reload();
    await fixture.bringToFront();
    await status('Finished processing.');
  });
  assert.equal(await fixture.locator('[name="given-name"]').inputValue(), 'Synthetic');
  assert.equal(await fixture.locator('[name=surname]').inputValue(), 'Keep this');
  assert.equal(await fixture.locator('[name=email]').inputValue(), 'manual@example.test');
  assert.equal(await fixture.locator('[name=phone]').inputValue(), '+1 555 010 0300');
  assert.equal(await fixture.locator('[name=authorization]').inputValue(), '');
  assert.equal(await fixture.locator('[name=terms]').isChecked(), false);
  assert.equal(await fixture.locator('[name=mode]').inputValue(), 'remote-after-name');
  assert.equal(await fixture.locator('[name=availability]').inputValue(), '2032-01-15');
  if (autofillOnly) {
    const order = await fixture.evaluate(() => window.fixtureFieldOrder.filter(name => name !== 'email'));
    assert.deepEqual(order.slice(0, 3), ['phone', 'reverting-first', 'given-name']);
    assert.equal(await fixture.locator('[name=reverting-first]').inputValue(), '');
    await page.getByText('First name — Verification failed', { exact: true }).waitFor();
    assert.equal(await fixture.locator('[name=constrained-first]').inputValue(), '');
    assert.equal(await fixture.locator('[name=unknown-field]').inputValue(), '');
  }
  const diagnostic = async name => {
    const { data } = await request('DIRECT_STATUS');
    await writeFile('.local/evidence/phase-14/' + name + '.json', JSON.stringify(data.rows.map(row => ({
      label: row.label, type: row.type ?? 'unsupported', status: row.status, order: null,
      direct: 'Not attempted', ai: 'Not requested', validation: 'Not attempted', write: 'Not attempted',
      verification: 'Not attempted', reason: row.review ? 'User review required' : row.reason ?? row.status, ...row.diagnostic,
    })), null, 2));
  };
  await diagnostic(autofillOnly ? 'sequential-long-form-diagnostics' : 'sequential-form-diagnostics');
  if (autofillOnly) {
    assert.equal(await fixture.locator('[name=years]').inputValue(), '4');
    assert.equal(await fixture.locator('[name=secondary-test-email]').inputValue(), 'fixture@example.test');
  }
  assert.equal(await fixture.locator('[name=ambiguous-mode]').inputValue(), '');
  assert.equal(await fixture.locator('form').getAttribute('data-submitted'), null);
  await page.getByText('Email address — Existing value preserved', { exact: true }).waitFor();
  await page.screenshot({ path: '.local/evidence/phase-12/results.png', fullPage: true });
  await fixture.screenshot({ path: '.local/evidence/phase-12/filled-fixture.png' });
  await click('retry');
  await status('Finished processing.');
  assert.equal(await fixture.locator('[name="given-name"]').inputValue(), 'Synthetic');
  assert.equal(await fixture.locator('[name=email]').inputValue(), 'manual@example.test');
  await click('clear');
  await status('Ready to scan');
  assert.equal(await fixture.locator('[name="given-name"]').inputValue(), 'Synthetic');
  await fixture.goto(frontendOrigin + '/extension-fixtures/react.html');
  await fixture.bringToFront();
  await click('start');
  await status('Finished processing.');
  assert.equal(await fixture.locator('#react-value').textContent(), 'Synthetic');
  assert.equal(await fixture.locator('select').inputValue(), 'r');
  assert.equal(await fixture.locator('#react-mode').textContent(), 'r');
  await diagnostic('sequential-react-diagnostics');
  await fixture.goto(frontendOrigin + '/extension-fixtures/recruitment.html');
  await fixture.bringToFront();
  await page.setViewportSize({ width: 480, height: 600 });
  await mkdir('.local/evidence/post-release', { recursive: true });
  const popupShot = name => page.screenshot({ path: '.local/evidence/post-release/' + name + '.png', fullPage: true });
  if (autofillOnly) {
    await fixture.locator('form').evaluate(form => {
      for (const [legendText, type, options] of [
        ['Preferred work mode', 'radio', ['Remote', 'Onsite']],
        ['Preferred employment type', 'checkbox', ['Full-time', 'Contract']],
      ]) {
        const group = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = legendText;
        group.append(legend);
        for (const value of options) {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.type = type;
          input.name = 'preferred-' + type;
          input.value = value;
          label.append(input, value);
          group.append(label);
        }
        form.append(group);
      }
      for (const [labelText, name, type] of [
        ['City', 'city', 'text'], ['University', 'school', 'text'], ['Current employer', 'employer', 'text'],
        ['Technical skills', 'skills', 'text'], ['Project name', 'project', 'text'],
        ['Project description', 'project_description', 'textarea'], ['Certification name', 'certification', 'text'],
        ['Mastodon URL', 'mastodon', 'url'], ['Professional summary', 'summary', 'textarea'],
      ]) {
        const label = document.createElement('label');
        label.textContent = labelText + ' ';
        const field = document.createElement(type === 'textarea' ? 'textarea' : 'input');
        if (type !== 'textarea') field.type = type;
        field.name = name;
        label.append(field);
        form.append(label);
      }
    });
  }
  const authorize = page.getByRole('button', { name: 'Authorize this page', exact: true });
  await authorize.waitFor();
  assert.equal((await request('DIRECT_START')).ok, false);
  assert.equal(await fixture.locator('[name=first]').inputValue(), '');
  assert.equal(await page.locator('#count-detected').textContent(), '0');
  await popupShot('authorization');
  await authorize.click();
  await page.getByText('127.0.0.1:5173 · Authorized for this page').waitFor();
  await status('Finished processing.');
  assert.equal(await page.locator('#count-pending').textContent(), '0');
  assert.equal(await page.getByRole('button', { name: /^Approve/ }).count(), 0);
  assert.equal(await fixture.locator('[name=first]').inputValue(), 'Synthetic');
  assert.equal(await fixture.locator('[name=phone]').inputValue(), '+1 555 010 0300');
  assert.equal(await fixture.locator('[name=email]').inputValue(), 'keep@example.test');
  for (const name of ['age', 'card', 'password', 'workAuthorization', 'resume']) {
    assert.equal(await fixture.locator('[name=' + name + ']').inputValue(), '');
  }
  assert.equal(await fixture.locator('[name=terms]').isChecked(), false);
  assert.equal(await page.locator('#count-filled').textContent(), autofillOnly ? '13' : '2');
  if (autofillOnly) {
    assert.equal(await fixture.locator('[name=preferred-radio][value=Remote]').isChecked(), true);
    assert.equal(await fixture.locator('[name=preferred-checkbox][value="Full-time"]').isChecked(), true);
    for (const [name, value] of Object.entries({
      city: 'Fixture City', school: 'Fixture Academy', employer: 'Fixture Lab', skills: 'CaféScript',
      project: 'Synthetic Interface', project_description: 'An interactive prototype.',
      certification: 'Fixture Certificate', mastodon: 'https://social.example.test/fixture',
      summary: 'Builds accessible interface prototypes.',
    })) assert.equal(await fixture.locator('[name=' + name + ']').inputValue(), value, name);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 480);
  await popupShot('compact-results');
  await diagnostic('sequential-recruitment-diagnostics');
  await fixture.reload();
  await fixture.bringToFront();
  await authorize.waitFor();
  assert.equal((await request('DIRECT_START')).ok, false);
  assert.equal(await fixture.locator('[name=first]').inputValue(), '');
  await page.setViewportSize({ width: 480, height: 430 });
  await fixture.goto(frontendOrigin + '/extension-fixtures/inactive.html');
  assert.equal((await request('DIRECT_START')).ok, false);
  assert.deepEqual(fixtureErrors, []);

  configured = true;
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.locator('#autofill').filter({ hasText: 'Configured locally' }).waitFor({ state: 'attached' });
  await fixture.goto(frontendOrigin + '/extension-fixtures/advanced.html');
  await fixture.bringToFront();
  await mkdir('.local/evidence/phase-13', { recursive: true });
  const evidence = name => page.screenshot({ path: '.local/evidence/phase-13/' + name + '.png', fullPage: true });
  const approve = label => page.getByRole('button', { name: 'Approve ' + label, exact: true }).click();
  await fixture.locator('[name=mode][value=r]').evaluate(radio => radio.addEventListener('change', () => {
    document.querySelector('#replace-email').click();
    document.querySelector('#add-location').click();
    const label = document.createElement('label');
    label.textContent = 'First name ';
    const input = document.createElement('input');
    input.id = 'dynamic-first';
    label.append(input);
    document.querySelector('form').append(label);
  }, { once: true }));
  await click('start');
  await status('Finished processing.');
  await page.getByText('Email address — Changed since scanning', { exact: true }).first().waitFor();
  assert.equal(await fixture.locator('#email').inputValue(), '');
  assert.equal(await fixture.locator('#dynamic-first').inputValue(), 'Synthetic');
  assert.equal(await fixture.locator('[name=mode][value=r]').isChecked(), true);
  assert.equal(await fixture.locator('[name=employment][value=perm]').isChecked(), true);
  assert.equal(await fixture.locator('[name=legal]').isChecked(), false);
  assert.equal(await fixture.getByRole('combobox').textContent(), 'Remote');
  assert.equal(await fixture.locator('#nested input').inputValue(), 'Synthetic');
  await evidence('automatic-choices-and-dynamic');
  assert.equal(calls.length, 0);
  await page.locator('#ai-review summary').click();
  await page.locator('#ai-model').filter({ hasText: 'Primary · gemini · gemini-fixture' }).waitFor();
  assert.equal(await page.locator('#ai-fallback-consent').isChecked(), false);
  assert.equal(await page.locator('#ai-request').isDisabled(), true);
  await page.locator('#ai-consent').check();
  await page.locator('#ai-fallback-consent').check();
  await measure('Gemini outage and consented OpenRouter mapping', async () => {
    await page.locator('#ai-request').click();
    await page.getByRole('button', { name: 'Approve Describe your professional background', exact: true }).waitFor();
  });
  assert.equal(await fixture.locator('#professional').inputValue(), '');
  assert.equal(calls.length, 1);
  assert.deepEqual(providerCalls.slice(0, 2), ['gemini', 'openrouter']);
  await page.locator('#ai-summary').filter({ hasText: 'openrouter used after AI_PROVIDER_FAILURE' }).waitFor();
  assert.ok(calls[0].untrustedFormFields.every(field => field.generatedTopic));
  await evidence('generated-review');
  await approve('Describe your professional background');
  await status('Finished processing.');
  assert.match(await fixture.locator('#professional').inputValue(), /accessible interface prototypes/);
  await page.locator('#ai-kind').selectOption('assistant');
  await page.locator('#ai-instruction').fill('Explain my professional experience.');
  assert.equal(await page.locator('#ai-request').isDisabled(), true);
  await page.locator('#ai-consent').check();
  await evidence('assistant-consent');
  await page.locator('#ai-request').click();
  await page.getByRole('button', { name: 'Reject Explain your professional experience', exact: true }).waitFor();
  await evidence('assistant-proposal');
  await page.getByRole('button', { name: 'Reject Explain your professional experience', exact: true }).click();
  await page.getByText('Explain your professional experience — Rejected', { exact: true }).waitFor();
  assert.equal(await fixture.locator('#assistant-answer').inputValue(), '');
  const approvedCard = page.locator('#direct-review li').filter({ hasText: 'Summarize your professional background' });
  await approvedCard.getByLabel('Edit proposed text').fill('I build accessible interface prototypes.');
  await approve('Summarize your professional background');
  await status('Finished processing.');
  assert.equal(await fixture.locator('#assistant-approved').inputValue(), 'I build accessible interface prototypes.');
  assert.equal(calls.length, 2);
  assert.equal(await fixture.locator('form').getAttribute('data-submitted'), null);
  await diagnostic('sequential-advanced-diagnostics');
  await fixture.screenshot({ path: '.local/evidence/phase-13/advanced-filled.png', fullPage: true });
  await click('clear');
  await status('Ready to scan');
  assert.equal(await fixture.getByRole('combobox').textContent(), 'Remote');
  assert.equal(await fixture.locator('[name=mode][value=r]').isChecked(), true);
  assert.equal(await fixture.locator('[name=employment][value=perm]').isChecked(), true);
  await evidence('cleared-results');
  assert.deepEqual(fixtureErrors, []);
  await page.screenshot({ path: '.local/evidence/phase-14/integrated-results.png', fullPage: true });
  async function persistenceSnapshot() {
    const get = async path => {
      const response = await fetch(url(path));
      assert.equal(response.status, 200);
      return response;
    };
    const getData = async path => (await (await get(path)).json()).data;
    const hash = async path => createHash('sha256').update(Buffer.from(await (await get(path)).arrayBuffer())).digest('hex');
    const snapshot = await getData('profile');
    const resumes = await getData('resumes');
    return { snapshot, resumes, preferences: await getData('profile/job-preferences'),
      education: await getData('profile/education'), skills: await getData('profile/skills'),
      photoHash: autofillOnly ? null : await hash('profile/photo'), resumeHashes: await Promise.all(resumes.map(resume => hash('resumes/' + resume.id + '/download'))) };
  }
  const beforeRestart = await persistenceSnapshot();
  await runtime.shutdown();
  runtime = null;
  database = await connectDatabase(mongoUri);
  runtime = await start();
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.locator('#profile').filter({ hasText: 'Available' }).waitFor();
  assert.equal(await database.db.collection('skills').countDocuments({ name: 'CaféScript' }), 1);
  assert.equal((await (await fetch(url('resumes'))).json()).data.length, autofillOnly ? 0 : 2);
  assert.deepEqual(await persistenceSnapshot(), beforeRestart);
  await fixture.goto(frontendOrigin + '/extension-fixtures/autofill.html');
  await fixture.bringToFront();
  await worker.evaluate(() => {
    const original = globalThis.fetch;
    globalThis.fetch = async (...args) => {
      const response = await original(...args);
      if (String(args[0]).endsWith('/autofill/analyze')) {
        globalThis.fetch = original;
        await new Promise(resolve => { globalThis.resumeFixtureAnalysis = resolve; });
      }
      return response;
    };
  });
  await click('start');
  await status('Checking local matches');
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await worker.evaluate(() => Boolean(globalThis.resumeFixtureAnalysis))) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  await workspace.deleteProfile();
  await worker.evaluate(() => globalThis.resumeFixtureAnalysis());
  await status('Local profile changed or was removed.');
  assert.equal(await fixture.locator('[name="given-name"]').inputValue(), '');
  assert.equal(await fixture.locator('[name=surname]').inputValue(), 'Keep this');
  for (const collection of ['userprofiles', 'educations', 'skills', 'resumes', 'jobpreferences']) {
    assert.equal(await database.db.collection(collection).countDocuments(), 0, collection);
  }
  assert.equal((await readdir(storageDir, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).length, 0);
  await page.getByRole('button', { name: 'Refresh' }).click();
  await page.locator('#profile').filter({ hasText: 'Missing' }).waitFor();
  t.diagnostic('Phase 14 timings in milliseconds: ' + JSON.stringify(timings));
});
