import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/environment.js';

const config = readConfig({});
let ready = false;
const server = createServer(createApp({
  config,
  isDatabaseReady: () => {
    if (ready instanceof Error) throw ready;
    return ready;
  },
}));
before(async () => {
  server.listen(0, config.host);
  await once(server, 'listening');
});
after(async () => new Promise(resolve => server.close(resolve)));
const api = request(server);

function checkEnvelope(body, success, message) {
  assert.deepEqual({ success: body.success, message: body.message }, { success, message });
  assert.equal(new Date(body.timestamp).toISOString(), body.timestamp);
}

test('liveness response and baseline security headers', async () => {
  const { body } = await api.get('/api/health').expect(200)
    .expect('X-Content-Type-Options', 'nosniff').expect('Cache-Control', 'no-store');
  checkEnvelope(body, true, 'Backend is running.');
  assert.equal(Object.hasOwn(body, 'data'), false);
});

test('readiness distinguishes connected and unavailable states', async () => {
  const down = await api.get('/api/ready').expect(503);
  checkEnvelope(down.body, false, 'Database is unavailable.');
  assert.deepEqual(down.body.data, { database: 'unavailable' });
  ready = true;
  const up = await api.get('/api/ready').expect(200);
  assert.deepEqual(up.body.data, { database: 'ready' });
});

test('unknown business route returns the standard error envelope', async () => {
  const response = await api.get('/api/profile').expect(404);
  checkEnvelope(response.body, false, 'Route not found.');
});

test('malformed JSON is rejected without echoing the content', async () => {
  const response = await api.post('/api/health').type('json').send('{"private"').expect(400);
  checkEnvelope(response.body, false, 'Malformed JSON.');
  assert.doesNotMatch(response.text, /private/);
});

test('oversized request body is rejected', async () => {
  await api.post('/api/health').send({ value: 'x'.repeat(33000) }).expect(413);
});

test('HTTP origin and Host are independently checked', async () => {
  await api.get('/api/health').set('Origin', config.frontendOrigin)
    .expect('Access-Control-Allow-Origin', config.frontendOrigin).expect(200);
  await api.get('/api/health').set('Origin', 'https://example.com').expect(403);
  await api.get('/api/health').set('Origin', 'null').expect(403);
  await api.get('/api/health').set('Host', 'example.com:8082').expect(403);
  await api.options('/api/ready').set('Origin', config.frontendOrigin)
    .set('Access-Control-Request-Method', 'GET').expect(204);
});

test('internal errors are sanitized', async () => {
  ready = new Error('private path');
  const response = await api.get('/api/ready').expect(500);
  checkEnvelope(response.body, false, 'Internal server error.');
  assert.doesNotMatch(response.text, /private path|stack/);
});
