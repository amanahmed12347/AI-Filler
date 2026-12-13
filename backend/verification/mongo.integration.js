import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { connectDatabase, databaseReady } from '../src/config/database.js';
import { defaultMongoUri, readConfig } from '../src/config/environment.js';
import { startServer } from '../src/server.js';

const url = new URL(defaultMongoUri);

if (process.env.MONGODB_LOCAL_PORT) url.port = process.env.MONGODB_LOCAL_PORT;
url.pathname = '/ai_filler_test_' + randomUUID().replaceAll('-', '');
const uri = url.href;

test('local replica set permits a committed synthetic transaction', async () => {
  const connection = await connectDatabase(uri);
  try {
    assert.equal(await databaseReady(connection), true);
    const records = await connection.db.createCollection('smoke');
    const session = await connection.startSession();
    try {
      await session.withTransaction(() => records.insertOne({ sample: true }, { session }));
      assert.equal(await records.countDocuments({ sample: true }), 1);
    } finally {
      await session.endSession();
    }
  } finally {
    try {
      await connection.dropDatabase();
    } finally {
      await connection.close();
    }
  }
  assert.equal(connection.readyState, 0);
});

test('server readiness reacts to a closed Mongo connection and shutdown releases HTTP', async t => {
  const config = { ...readConfig({}), port: 0, mongoUri: uri };
  const connection = await connectDatabase(uri);
  const { server, shutdown } = await startServer(config, { connect: async () => connection });
  t.after(shutdown);
  const address = server.address();
  assert.equal(address.address, '127.0.0.1');
  const root = `http://127.0.0.1:${address.port}/api`;
  assert.equal((await fetch(root + '/ready')).status, 200);
  await connection.close();
  assert.equal((await fetch(root + '/ready')).status, 503);
  assert.equal((await fetch(root + '/health')).status, 200);
  await Promise.all([shutdown(), shutdown()]);
  assert.equal(server.listening, false);
});
