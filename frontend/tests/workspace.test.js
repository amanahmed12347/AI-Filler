import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../../backend/package.json', import.meta.url))('sharp');
import { createAiService } from '../../backend/src/ai/service.js';
import { connectDatabase } from '../../backend/src/config/database.js';
import { startServer } from '../../backend/src/server.js';
import { docxResume, pdfResume, fullDraft, lines } from '../../backend/verification/fixtures/extraction.js';

const port = Number(process.env.AI_FILLER_WORKSPACE_TEST_PORT ?? 5174);
const origin = 'http://127.0.0.1:' + port;
const evidence = '../.local/evidence/phase-10';

async function setup(t) {
  const storageDir = await mkdtemp(join(tmpdir(), 'ai-filler-phase10-'));
  const mongoUri = 'mongodb://127.0.0.1:' + (process.env.MONGODB_LOCAL_PORT ?? 27018) +
    '/ai_filler_phase10_' + randomUUID().replaceAll('-', '') + '?replicaSet=aiFiller';
  let database, runtime, vite, browser;
  t.after(async () => {
    try {
      await browser?.close();
      await vite?.close();
      await database?.dropDatabase();
    } finally {
      if (runtime) await runtime.shutdown();
      else await database?.close();
      await rm(storageDir, { recursive: true, force: true });
    }
  });
  database = await connectDatabase(mongoUri);
  const calls = [];
  const ai = createAiService({
    env: { AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'fixture-test-only', OPENROUTER_MODEL: 'fixture/model' },
    transport: async (_url, init) => {
      const body = JSON.parse(init.body);
      const input = JSON.parse(body.messages.at(-1).content);
      calls.push(input);
      const row = field => ({ fieldId: field.fieldId, existingValue: null, proposedValue: field.permittedFacts[0].value,
        sourceRef: field.permittedFacts[0].ref, optionLabel: null, reason: 'Mock reason', status: 'PENDING_APPROVAL' });
      const output = input.untrustedResumeText != null ? fullDraft : !input.userInstruction ? {
        mappings: input.untrustedFormFields.filter(field => field.generatedTopic && field.permittedFacts.length).map(field => ({
          fieldId: field.fieldId, fieldLabel: field.label, suggestedValue: null, source: 'GENERATED',
          sourceRefs: [field.permittedFacts[0].ref], confidence: 0.95, status: 'GENERATED', optionLabel: null,
        })),
      } : {
        intent: 'PROPOSE_CHANGES', message: 'Mock proposals', warnings: [], answerRef: null,
        proposedChanges: input.untrustedFormFields.filter(field => ['first', 'last', 'phone'].includes(field.fieldId) && field.permittedFacts.length).map(row),
      };
      return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(output) } }] });
    },
  });
  runtime = await startServer({ host: '127.0.0.1', port: 0, mongoUri, storageDir, frontendOrigin: origin }, { connect: async () => database, ai });
  const previous = process.env.PORT;
  process.env.PORT = String(runtime.server.address().port);
  try { vite = await createServer({ server: { port, strictPort: true }, logLevel: 'error' }); }
  finally { if (previous === undefined) delete process.env.PORT; else process.env.PORT = previous; }
  await vite.listen();
  browser = await chromium.launch({ channel: 'msedge' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page.setDefaultTimeout(10000);
  const errors = [];
  const failures = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !/404 \(Not Found\)/.test(message.text())) errors.push(message.text()); });
  page.on('requestfailed', request => { if (!request.failure()?.errorText.includes('ERR_ABORTED')) failures.push(request.url()); });
  page.on('request', request => { if (request.url().startsWith(origin + '/api/')) requests.push([request.method(), new URL(request.url()).pathname]); });
  await mkdir(evidence, { recursive: true });
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(evidence, name + '.png'), fullPage: true });
  };
  return { page, shot, storageDir, database, calls, errors, failures, requests };
}

const button = (page, name) => page.getByRole('button', { name, exact: true });
const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const text = (page, value) => page.getByText(value, { exact: true });
const fill = (page, label, value) => page.getByLabel(label, { exact: true }).fill(value);
async function nav(page, label) {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: label, exact: true }).click();
}
async function save(page, label, path, method, status = 200) {
  const response = page.waitForResponse(response => new URL(response.url()).pathname === '/api' + path && response.request().method() === method);
  await button(page, label).click();
  const result = await response;
  assert.equal(result.status(), status, await result.text());
}
async function createProfile(page, shot) {
  await page.goto(origin);
  await heading(page, 'Create your profile').waitFor();
  await shot('01-empty-profile');
  await button(page, 'Create profile').click();
  await heading(page, 'New profile').waitFor();
  await shot('02-create-profile');
  await fill(page, 'Full name *', 'Taylor Fixture');
  await fill(page, 'First name', 'Taylor');
  await fill(page, 'Last name', 'Fixture');
  await fill(page, 'Phone number', '+1 555 010 0200');
  await fill(page, 'Email address', 'taylor@example.test');
  await save(page, 'Create profile', '/profile', 'POST', 201);
  await heading(page, 'Taylor Fixture').waitFor();
}

test('browser exercises the local profile, vault, resume review and demo end to end', { timeout: 180000 }, async t => {
  const x = await setup(t);
  const { page, shot } = x;
  await createProfile(page, shot);
  await button(page, 'Edit profile').click();
  await fill(page, 'Email address', 'nonsense');
  await button(page, 'Save profile').click();
  assert.equal(await page.getByLabel('Email address', { exact: true }).evaluate(node => node.validity.typeMismatch), true);
  await fill(page, 'Email address', 'updated@example.test');
  await fill(page, 'Professional headline', 'Interface engineer');
  await fill(page, 'Professional summary', 'Builds accessible interface prototypes.');
  await nav(page, 'Résumé vault');
  await heading(page, 'Discard unsaved changes?').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.getByLabel('Professional headline', { exact: true }).inputValue(), 'Interface engineer');
  await save(page, 'Save profile', '/profile/1', 'PUT');
  await text(page, 'Interface engineer').waitFor();
  await shot('03-profile-workspace');

  const examples = [
    ['education', 'Education', 'Institution *', 'Example College', null],
    ['experience', 'Work experience', 'Job title *', 'Researcher', ['Company *', 'Fictional Lab']],
    ['skills', 'Skills', 'Skill name *', 'Design systems', null],
    ['projects', 'Projects', 'Project name *', 'Paper Plane', null],
    ['certifications', 'Certifications', 'Certification name *', 'Sample Certificate', ['Issuer *', 'Sample Academy']],
  ];
  for (const [index, [key, title, label, value, secondary]] of examples.entries()) {
    await page.getByRole('navigation', { name: 'Profile sections' }).getByRole('link', { name: title, exact: true }).click();
    await button(page, 'Add record').click();
    await fill(page, label, value);
    if (secondary) await fill(page, ...secondary);
    const base = '/profile/' + key;
    const embedded = key === 'projects';
    await save(page, 'Save changes', embedded ? '/profile/1' : base, embedded ? 'PUT' : 'POST', embedded ? 200 : 201);
    await heading(page, value).waitFor();
    await shot('0' + (index + 4) + '-' + key);
    await button(page, 'Edit ' + value).click();
    await fill(page, label, value + ' II');
    await save(page, 'Save changes', embedded ? '/profile/1' : base + '/1', 'PUT');
    await heading(page, value + ' II').waitFor();
    await button(page, 'Delete ' + value + ' II').click();
    await save(page, 'Delete record', embedded ? '/profile/1' : base + '/1', embedded ? 'PUT' : 'DELETE');
    await text(page, 'No records yet.').waitFor();
  }

  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  const photo = page.getByRole('region', { name: 'Profile photo' });
  for (const color of ['#224466', '#806030']) {
    const png = await sharp({ create: { width: 32, height: 32, channels: 3, background: color } }).png().toBuffer();
    await photo.locator('input[type=file]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: png });
    await save(page, 'Upload', '/profile/photo', 'POST');
    await photo.getByRole('img', { name: 'Saved profile photo' }).waitFor();
    await page.waitForFunction(() => document.querySelector('img.portrait')?.naturalWidth > 0);
  }
  await shot('09-profile-photo');
  await button(page, 'Remove photo').click();
  const photoRemoved = page.waitForResponse(response => response.request().method() === 'DELETE' && response.url().includes('/api/profile/photo'));
  await button(page.getByRole('dialog'), 'Remove photo').click();
  assert.equal((await photoRemoved).status(), 200);

  await nav(page, 'Job preferences');
  await fill(page, 'Desired job titles (one per line)', 'Interface Engineer');
  await fill(page, 'Priority 1', 'Example City');
  await fill(page, 'Notice period in days', '14');
  await page.getByLabel('Remote', { exact: true }).check();
  await save(page, 'Save preferences', '/profile/job-preferences', 'PUT');
  await fill(page, 'Notice period in days', '');
  await save(page, 'Save preferences', '/profile/job-preferences', 'PUT');
  await shot('10-job-preferences');
  await page.getByLabel('I want to store an optional ethnicity preference').check();
  await fill(page, 'Ethnicity preference', 'Synthetic selection');
  await save(page, 'Save private preference', '/profile/ethnicity-preference', 'PUT');
  await shot('11-private-preference');
  await page.getByLabel('I want to store an optional ethnicity preference').uncheck();
  await save(page, 'Save private preference', '/profile/ethnicity-preference', 'PUT');
  await text(page, 'Private preference cleared.').waitFor();
  assert.equal(await page.getByLabel('Ethnicity preference', { exact: true }).count(), 0);

  await nav(page, 'Résumé vault');
  const uploads = [
    ['fixture.pdf', 'application/pdf', pdfResume([lines])],
    ['fixture.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', docxResume(lines)],
  ];
  for (const [name, mimeType, buffer] of uploads) {
    await page.getByLabel('Choose résumé').setInputFiles({ name, mimeType, buffer });
    if (name === 'fixture.pdf') await shot('12-resume-upload');
    await save(page, 'Upload', '/resumes', 'POST', 201);
    await heading(page, name).waitFor();
  }
  await shot('13-resume-vault');
  for (const [name] of uploads) {
    const row = page.getByRole('listitem').filter({ has: heading(page, name) });
    const downloaded = page.waitForEvent('download');
    await button(row, 'Download').click();
    assert.equal((await downloaded).suggestedFilename(), name);
  }
  const docx = page.getByRole('listitem').filter({ has: heading(page, 'fixture.docx') });
  await button(docx, 'Make primary').click();
  await text(docx, 'Primary résumé').waitFor();
  await button(docx, 'Preview text').click();
  await page.locator('.preview').waitFor();
  assert.equal(x.calls.length, 0);
  assert.equal(await button(page, 'Process with AI').isDisabled(), true);
  await shot('14-resume-preview-consent');
  await page.getByLabel('I authorize sending the displayed text to this provider and model').check();
  await save(page, 'Process with AI', '/resumes/2/parse', 'POST');
  await heading(page, 'Review extracted data').waitFor();
  await shot('15-extracted-data-review');
  await page.getByLabel('Select CaféScript', { exact: true }).check();
  await save(page, 'Import approved information', '/resumes/2/apply-extracted-data', 'POST');
  await heading(page, 'Import complete').waitFor();
  await shot('16-import-result');
  await button(page, 'Close review').click();
  const pdf = page.getByRole('listitem').filter({ has: heading(page, 'fixture.pdf') });
  await button(pdf, 'Delete').click();
  const deletion = page.waitForResponse(response => response.request().method() === 'DELETE' && response.url().endsWith('/api/resumes/1'));
  await button(page.getByRole('dialog'), 'Delete résumé').click();
  assert.equal((await deletion).status(), 200);
  await heading(page, 'fixture.pdf').waitFor({ state: 'hidden' });
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('21-mobile-resume');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await nav(page, 'Profile');
  await page.getByRole('navigation', { name: 'Profile sections' }).getByRole('link', { name: 'Skills', exact: true }).click();
  await heading(page, 'CaféScript').waitFor();
  await nav(page, 'Demo form');
  await heading(page, 'Application details').waitFor();
  await shot('17-demo-form');
  await save(page, 'Analyze locally', '/autofill/analyze', 'POST');
  const first = page.locator('.review-card').filter({ has: heading(page, 'First name') });
  await heading(first, 'First name').waitFor();
  await shot('18-autofill-analysis');
  await button(first, 'Approve').click();
  assert.equal(await page.getByLabel('First name', { exact: true }).inputValue(), 'Taylor');
  assert.equal(x.calls.length, 1);
  assert.equal(await button(page, 'Analyze with AI').isDisabled(), true);
  await page.getByLabel('Authorize the selected model to analyze unmatched fields using relevant saved details').check();
  await save(page, 'Analyze with AI', '/autofill/analyze', 'POST');
  const generated = page.locator('.review-card').filter({ has: heading(page, 'Describe your professional background') });
  await text(generated, 'GENERATED').waitFor();
  assert.equal(await page.getByLabel('Describe your professional background', { exact: true }).inputValue(), '');
  await button(generated, 'Approve').click();
  assert.match(await page.getByLabel('Describe your professional background', { exact: true }).inputValue(), /accessible interface prototypes/);
  assert.equal(x.calls.length, 2);
  await fill(page, 'What would you like to change? *', 'Suggest my last name and phone number.');
  await page.getByLabel('I authorize the selected provider and model to process this request and relevant saved details').check();
  await save(page, 'Request suggestions', '/agent/chat', 'POST');
  const assistant = page.getByRole('region', { name: 'AI assistant' });
  await heading(assistant, 'Last name').waitFor();
  await shot('19-assistant-proposals');
  const last = assistant.locator('.review-card').filter({ has: heading(page, 'Last name') });
  const phone = assistant.locator('.review-card').filter({ has: heading(page, 'Phone number') });
  await fill(page, 'Last name', 'Manual');
  await button(last, 'Approve').click();
  await text(last, 'This field changed. Request a fresh review.').waitFor();
  assert.equal(await page.getByLabel('Last name', { exact: true }).inputValue(), 'Manual');
  await button(phone, 'Reject').click();
  assert.equal(await page.getByLabel('Phone number', { exact: true }).inputValue(), '');
  await fill(page, 'Last name', '');
  await button(last, 'Approve').click();
  assert.equal(await page.getByLabel('Last name', { exact: true }).inputValue(), 'Fixture');
  assert.equal(await page.locator('button[type=submit]').count(), 0);
  assert.equal(page.url(), origin + '/#demo');

  await nav(page, 'Profile');
  await heading(page, 'Taylor Fixture').waitFor();
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('20-mobile-profile');
  await button(page, 'Delete profile').click();
  await heading(page, 'Delete the profile?').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cancel');
  await page.keyboard.press('Escape');
  assert.equal(await button(page, 'Delete profile').evaluate(node => node === document.activeElement), true);
  await button(page, 'Delete profile').click();
  const removed = page.waitForResponse(response => response.request().method() === 'DELETE' && response.url().endsWith('/api/profile/1'));
  await button(page.getByRole('dialog'), 'Delete profile').click();
  assert.equal((await removed).status(), 200);
  await heading(page, 'Create your profile').waitFor();
  assert.equal(await x.database.db.collection('userprofiles').countDocuments(), 0);
  assert.equal((await readdir(x.storageDir, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).length, 0);
  assert.deepEqual(x.errors, []);
  assert.deepEqual(x.failures, []);
});
