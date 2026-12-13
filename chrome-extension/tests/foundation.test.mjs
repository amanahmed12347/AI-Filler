import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readStatus } from '../api.mjs';
import { authorizedPage, validRequest } from '../protocol.mjs';

test('manifest requests only active-tab fixture access and loopback fetch', async () => {
  const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage']);
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1/*']);
  assert.equal(manifest.content_scripts, undefined);
});

test('messages admit only the popup and bounded actions', () => {
  const runtime = { id: 'fixture', getURL: path => 'chrome-extension://fixture/' + path };
  const popup = { id: 'fixture', url: runtime.getURL('popup.html') };
  assert.equal(validRequest({ type: 'GET_CONNECTION_STATUS' }, popup, runtime), true);
  assert.equal(validRequest({ type: 'GET_CONNECTION_STATUS', path: '/profile' }, popup, runtime), false);
  assert.equal(validRequest({ type: 'UNKNOWN' }, popup, runtime), false);
  assert.equal(validRequest({ type: 'GET_TAB_STATE' }, { ...popup, url: 'http://127.0.0.1:5173/' }, runtime), false);
  assert.equal(authorizedPage('http://127.0.0.1:5173/extension-fixtures/connection.html'), true);
  assert.equal(authorizedPage('http://127.0.0.1:5173/extension-fixtures/inactive.html'), false);
});

test('API accepts readiness and profile states and rejects malformed output', async () => {
  const mock = (data, status = 200) => async url => {
    assert.match(url, /^http:\/\/127\.0\.0\.1:8082\/api\//);
    return Response.json({ success: status === 200, data }, { status });
  };
  assert.equal(await readStatus('database', mock({ database: 'ready' })), 'Ready');
  assert.equal(await readStatus('database', mock({ database: 'unavailable' }, 503)), 'Unavailable');
  assert.equal(await readStatus('profile', mock({ available: false })), 'Missing');
  assert.equal(await readStatus('profile', mock({ available: true })), 'Available');
  await assert.rejects(readStatus('profile', mock({ fullName: 'Synthetic' })), /Unexpected/);
  await assert.rejects(readStatus('database', async () => { throw new Error(); }), /unavailable/);
  await assert.rejects(readStatus('database', (_url, { signal }) => new Promise((_, reject) => {
    const hold = setTimeout(() => reject(new Error()), 1000);
    signal.addEventListener('abort', () => { clearTimeout(hold); reject(signal.reason); }, { once: true });
  }), 10), /timed out/);
});
