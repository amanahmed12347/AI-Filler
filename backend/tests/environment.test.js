import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { test } from 'node:test';
import { connectDatabase } from '../src/config/database.js';
import { readConfig } from '../src/config/environment.js';
import { startServer } from '../src/server.js';

test('default configuration is local and targets a replica set', () => {
  const config = readConfig({});
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.port, 8082);
  assert.match(config.mongoUri, /127\.0\.0\.1:27018\/ai_filler_dev\?replicaSet=/);
  assert.match(config.storageDir, /\.private$/);
});

test('configuration rejects unsafe or malformed values without echoing them', () => {
  const invalid = {
    HOST: '0.0.0.0',
    PORT: '65536',
    FRONTEND_ORIGIN: 'http://localhost:5173',
    NODE_ENV: 'invalid',
    MONGODB_URI: 'mongodb://exposed.example/db',
    PRIVATE_STORAGE_DIR: '',
  };
  for (const [key, value] of Object.entries(invalid)) {
    assert.throws(() => readConfig({ [key]: value }), new RegExp(key));
  }
});

test('database connection fails safely and startup does not proceed', async t => {
  const hold = createServer(socket => socket.destroy());
  hold.listen(0, '127.0.0.1');
  await once(hold, 'listening');
  t.after(() => new Promise(resolve => hold.close(resolve)));
  const uri = `mongodb://127.0.0.1:${hold.address().port}/test?replicaSet=test`;
  await assert.rejects(startServer({ ...readConfig({}), mongoUri: uri }, {
    connect: uri => connectDatabase(uri, { timeout: 250 }),
  }), { message: 'Unable to connect to the local MongoDB replica set.' });
});

test('port conflict closes the database connection', async t => {
  const hold = createServer();
  hold.listen(0, '127.0.0.1');
  await once(hold, 'listening');
  t.after(() => new Promise(resolve => hold.close(resolve)));
  let closed = false;
  await assert.rejects(startServer({ ...readConfig({}), port: hold.address().port }, {
    connect: async () => ({ close: async () => { closed = true; } }),
    initialize: async () => undefined,
  }), /Unable to listen/);
  assert.equal(closed, true);
});

test('Atlas requires explicit opt-in and a dedicated database outside test mode', () => {
  const MONGODB_URI = 'mongodb+srv://test-user:test-password@example.mongodb.net/ai_filler?retryWrites=true&w=majority';
  assert.throws(() => readConfig({ MONGODB_URI }), /MONGODB_URI/);
  const environment = { MONGODB_URI, MONGODB_ALLOW_ATLAS: 'true' };
  assert.equal(readConfig(environment).mongoUri, MONGODB_URI);
  assert.throws(() => readConfig({ ...environment, NODE_ENV: 'test' }), /MONGODB_URI/);
  assert.throws(() => readConfig({
    ...environment, MONGODB_URI: MONGODB_URI.replace('/ai_filler?', '/quickbite?'),
  }), /MONGODB_URI/);
  for (const name of ['quickbite', 'ai_filler_dev', '']) {
    assert.throws(() => readConfig({ ...environment, MONGODB_URI: MONGODB_URI.replace('/ai_filler?', '/' + name + '?') }), /MONGODB_URI/);
  }
  assert.throws(() => readConfig({ ...environment, MONGODB_URI: MONGODB_URI + '&tls=false' }), /MONGODB_URI/);
});

test('Atlas connector rejects QuickBite before reaching the database driver', async () => {
  await assert.rejects(connectDatabase('mongodb+srv://test-user:test-password@example.invalid/quickbite'),
    /requires the dedicated ai_filler database/);
});
