import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { directAction, invalidateDirect, revokeWebsite } from '../direct.mjs';

test('Stop during an in-flight write records it and blocks subsequent writes', async t => {
  const storage = {};
  const writes = [];
  const matched = [];
  const tab = { id: 5, active: true, url: 'http://127.0.0.1:5173/extension-fixtures/autofill.html' };
  const fields = ['First name', 'Last name'].map((label, index) => ({ fieldId: 'field-' + index, label, type: 'text' }));
  let release;
  const firstWrite = new Promise(resolve => { release = resolve; });
  const original = { chrome: globalThis.chrome, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, original));
  globalThis.fetch = async (url, options) => url.includes('projection=availability')
    ? Response.json({ success: true, data: { available: true } }, { headers: { ETag: '"fixture"' } })
    : Response.json({ success: true, data: { provider: null, mappings:
      JSON.parse(options.body).fields.map(field => {
        matched.push(field.fieldId);
        return { fieldId: field.fieldId, status: 'MATCHED', source: 'PROFILE', suggestedValue: 'Fixture' };
      }) } });
  globalThis.chrome = {
    scripting: { executeScript: async () => [{ documentId: 'fixture-document' }] },
    storage: { session: { set: async delta => Object.assign(storage, structuredClone(delta)), get: async key => ({ [key]: storage[key] }),
      remove: async key => { delete storage[key]; } } },
    tabs: { get: async () => tab, sendMessage: async (_tab, message) => {
      if (message.type === 'SCAN_DIRECT') return { fields, rows: fields.map(field => ({ ...field, status: 'ELIGIBLE' })) };
      if (message.type === 'WRITE_DIRECT') { writes.push(message.mapping.fieldId); return firstWrite; }
      return { changed: false };
    } },
  };
  async function until(predicate) {
    for (let attempt = 0; attempt < 100; attempt++) { if (await predicate()) return; await delay(5); }
    assert.fail('Operation did not reach expected state.');
  }
  await Promise.all([directAction('DIRECT_ACTIVATE', tab), directAction('DIRECT_ACTIVATE', tab)]);
  await until(() => writes.length === 1);
  assert.deepEqual(matched, ['field-0']);
  await directAction('DIRECT_STOP', tab);
  release('VERIFIED');
  await until(async () => (await directAction('DIRECT_STATUS', tab)).state === 'STOPPED');
  await directAction('DIRECT_ACTIVATE', tab);
  const { rows, state } = await directAction('DIRECT_STATUS', tab);
  assert.equal(state, 'STOPPED');
  assert.deepEqual(writes, ['field-0']);
  assert.equal(rows[0].status, 'VERIFIED');
  assert.equal(rows[1].attempted, undefined);
  assert.equal(rows[1].status, 'CANCELED');
  await invalidateDirect(tab.id);
});

test('HTTPS authorization binds the displayed offer to live tab and document identity', async t => {
  const original = globalThis.chrome;
  t.after(() => { revokeWebsite(24); revokeWebsite(25); globalThis.chrome = original; });
  const tab = { id: 24, url: 'https://jobs.example.test/application', active: true };
  let probeCount = 0;
  globalThis.chrome = {
    scripting: { executeScript: async () => {
      probeCount++;
      return [{ documentId: 'document-1', result: tab.url }];
    } },
    tabs: { get: async () => tab },
    storage: { session: { get: async () => ({ 'direct:24': { state: 'STOPPED', rows: [] } }),
      set: async () => {}, remove: async () => {} } },
  };
  const offer = await directAction('DIRECT_STATUS', tab);
  assert.equal(offer.state, 'UNAUTHORIZED');
  assert.equal(probeCount, 0);
  await directAction('DIRECT_ACTIVATE', { id: 25, active: true });
  assert.equal(probeCount, 0);
  await assert.rejects(directAction('DIRECT_START', tab), /Authorize/);
  await assert.rejects(directAction('DIRECT_AUTHORIZE', { ...tab, id: 25 }, { target: offer.target }), /Authorize/);
  assert.equal(probeCount, 0);
  await directAction('DIRECT_AUTHORIZE', tab, { target: offer.target });
  assert.equal((await directAction('DIRECT_STATUS', tab)).authorized, true);
  assert.equal((await directAction('DIRECT_STATUS', { ...tab, url: tab.url + '?next' })).state, 'UNAUTHORIZED');
  revokeWebsite(tab.id);
  assert.equal((await directAction('DIRECT_STATUS', tab)).state, 'UNAUTHORIZED');
  assert.equal((await directAction('DIRECT_STATUS', { ...tab, url: 'chrome://settings/' })).state, 'UNSUPPORTED');
});

test('AI confidence cannot authorize a write without an independent local match', async t => {
  const storage = {};
  const writes = [];
  const tab = { id: 9, active: true, url: 'http://127.0.0.1:5173/extension-fixtures/autofill.html' };
  const fields = [
    { fieldId: 'field-1', label: 'First name', type: 'text' },
    { fieldId: 'field-2', label: 'Contact mail for updates', type: 'email' },
  ];
  const approvedValue = { fieldId: 'field-1', status: 'MATCHED', source: 'PROFILE', suggestedValue: 'Fixture' };
  const uncertain = { fieldId: 'field-2', status: 'MATCHED', source: 'PROFILE', suggestedValue: 'fixture@example.test' };
  let independentChecks = 0;
  const original = { chrome: globalThis.chrome, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, original));
  globalThis.fetch = async (url, options) => {
    if (url.includes('projection=availability')) {
      return Response.json({ success: true, data: { available: true } }, { headers: { ETag: '"fixture"' } });
    }
    if (url.endsWith('/health')) {
      return Response.json({ success: true, data: { configuration: 'configured', provider: 'openrouter', model: 'fixture/model' } });
    }
    if (JSON.parse(options.body).authorization) {
      return Response.json({ success: true, data: { provider: 'openrouter', mappings: [approvedValue, uncertain].filter(mapping =>
        JSON.parse(options.body).fields.some(field => field.fieldId === mapping.fieldId)) } });
    }
    independentChecks++;
    return Response.json({ success: true, data: { provider: null,
      mappings: independentChecks <= 2 || !JSON.parse(options.body).fields.some(field => field.fieldId === approvedValue.fieldId)
        ? [] : independentChecks === 3 ? [] : [approvedValue] } });
  };
  globalThis.chrome = {
    scripting: { executeScript: async () => [{ documentId: 'fixture-document' }] },
    storage: { session: { set: async values => Object.assign(storage, structuredClone(values)),
      get: async key => ({ [key]: storage[key] }), remove: async key => { delete storage[key]; } } },
    tabs: { get: async () => tab, sendMessage: async (_tab, message) => {
      if (message.type === 'SCAN_DIRECT') return { fields, rows: fields.map(field => ({ ...field, status: 'ELIGIBLE' })) };
      if (message.type === 'WRITE_DIRECT') {
        writes.push(message.mapping.fieldId);
        return 'VERIFIED';
      }
      return {};
    } },
  };
  async function statusWhen(state) {
    for (let attempt = 0; attempt < 250; attempt++) {
      const status = await directAction('DIRECT_STATUS', tab);
      if (status.state === state) return status;
      await delay(10);
    }
    assert.fail('Operation did not reach ' + state);
  }
  await directAction('DIRECT_START', tab);
  const { run } = await statusWhen('COMPLETED');
  assert.deepEqual(writes, []);
  await directAction('DIRECT_AI', tab, { run, kind: 'autofill', consent: true,
    model: 'fixture/model', provider: 'openrouter' });
  const { rows } = await statusWhen('AWAITING_REVIEW');
  assert.deepEqual(writes, ['field-1']);
  assert.equal(rows[0].status, 'VERIFIED');
  assert.equal(rows[0].review, undefined);
  assert.equal(rows[1].status, 'AI_MATCHED');
  assert.ok(rows[1].review);
  await invalidateDirect(tab.id);
});
