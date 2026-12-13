import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import request from 'supertest';
import { defaultMongoUri, readConfig } from '../src/config/environment.js';
import { connectDatabase } from '../src/config/database.js';
import { createPersistence } from '../src/db/persistence.js';
import { startServer } from '../src/server.js';

const root = '/api/profile';
const config = { ...readConfig({}), port: 0 };

async function setup(t) {
  const uri = new URL(defaultMongoUri);
  if (process.env.MONGODB_LOCAL_PORT) uri.port = process.env.MONGODB_LOCAL_PORT;
  uri.pathname = '/ai_filler_phase3_test_' + randomUUID().replaceAll('-', '');
  const conn = await connectDatabase(uri.href);
  let runtime;
  t.after(async () => {
    try { await conn.dropDatabase(); }
    finally {
      if (runtime) await runtime.shutdown();
      else await conn.close();
    }
  });
  const store = await createPersistence(conn);
  runtime = await startServer({ ...config, mongoUri: uri.href }, {
    connect: async () => conn, initialize: async () => store,
  });
  const api = request(runtime.server);
  const mutate = (method, path, data, version) => {
    const req = api[method](path).set('Origin', config.frontendOrigin);
    if (data !== undefined) req.send(data);
    if (version !== undefined) req.set('If-Match', version);
    return req;
  };
  const create = (data = { fullName: 'Fictional Example' }) => mutate('post', root, data).expect(201);
  return { api, mutate, create, store };
}

function envelope(response, success) {
  assert.equal(response.body.success, success);
  assert.equal(typeof response.body.message, 'string');
  assert.equal(new Date(response.body.timestamp).toISOString(), response.body.timestamp);
  assert.doesNotMatch(response.text, /"_id"|"profileId"|"publicId"|"__v"|"storageKey"|"ethnicityPreference"/);
}

test('profile creation, singleton race, retrieval and value-preserving project update', async t => {
  const { api, mutate, store } = await setup(t);
  await api.get(root).expect(404);
  const availability = root + '?projection=availability';
  assert.deepEqual((await api.get(availability).expect(200)).body.data, { available: false });
  await api.get(availability).set('Origin', 'http://127.0.0.1:9999').expect(403);
  await api.get(availability + '&extra=true').expect(400);
  const data = {
    firstName: 'Éva', lastName: 'Example', phone: '001', educationSummary: '',
    yearsOfExperience: 0, currentRole: null, address: { postalCode: '00002' },
    projects: [{ name: 'Étude' }, { name: 'Atlas' }],
  };
  const attempts = await Promise.all([mutate('post', root, data), mutate('post', root, data)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409]);
  const created = attempts.find(r => r.status === 201);
  assert.deepEqual((await api.get(availability).expect(200)).body.data, { available: true });
  envelope(created, true);
  assert.equal(created.headers.etag, '"0"');
  const saved = await api.get(root).expect(200);
  assert.deepEqual(saved.body.data, created.body.data);
  const original = saved.body.data;
  assert.equal(original.fullName, 'Éva Example');
  assert.equal(original.phone, '001');
  assert.equal(original.address.postalCode, '00002');
  assert.equal(original.yearsOfExperience, 0);
  assert.equal(original.currentRole, null);
  const path = root + '/' + original.id;
  await mutate('put', path, { fullName: 'Changed' }).expect(428);
  await mutate('put', path, { fullName: 'Changed' }, 'W/"0"').expect(400);
  const result = await mutate('put', path, {
    educationSummary: '', projects: [{ id: original.projects[1].id, name: 'Revised' }, { name: 'New' }],
  }, saved.headers.etag).expect(200);
  assert.equal(result.body.data.projects[0].id, original.projects[1].id);
  assert.ok(result.body.data.projects[1].id > original.projects[1].id);
  assert.equal(result.body.data.createdAt, original.createdAt);
  assert.equal(result.headers.etag, '"1"');
  await mutate('put', path, { projects: [{ id: original.projects[0].id, name: 'Retired' }] },
    result.headers.etag).expect(422);
  await mutate('put', path, { projects: [{ name: 'Unused' }, { name: '' }] },
    result.headers.etag).expect(422);
  await mutate('put', path, { currentRole: 'Stale' }, saved.headers.etag).expect(412);
  const persisted = await store.models.UserProfile.findOne();
  assert.equal(persisted.revision, 1);
  assert.deepEqual(persisted.projects.map(row => row.name), ['Revised', 'New']);
  assert.equal(persisted.educationSummary, '');
  const cleared = await mutate('put', path, { projects: [] }, result.headers.etag).expect(200);
  assert.deepEqual(cleared.body.data.projects, []);
});

const groups = {
  education: ['Education', { institution: 'Example College', isCurrent: false, startDate: '2024-02', endDate: '2024-02-29' }, { grade: '' }, { endDate: '2024-02-30' }],
  experience: ['WorkExperience', { company: 'Example Lab', jobTitle: 'Analyst', isCurrent: false }, { location: null }, { isCurrent: true, endDate: '2025-01' }],
  skills: ['Skill', { name: 'CaféScript', yearsOfExperience: 0 }, { proficiency: '' }, { yearsOfExperience: '1' }],
  certifications: ['Certification', { name: 'Example Certificate', issuer: 'Example Guild', credentialId: '0001' }, { expiryDate: null }, { credentialUrl: 'https://guest@example.test' }],
};
for (const [path, [name, fixture, patch, invalid]] of Object.entries(groups)) {
  test(path + ' CRUD verifies persistence, ordering, revisions and validation', async t => {
    const { api, mutate, create, store } = await setup(t);
    const collection = root + '/' + path;
    await api.get(collection).expect(404);
    await mutate('post', collection, fixture).expect(404);
    await create();
    assert.deepEqual((await api.get(collection).expect(200)).body.data, []);
    await mutate('post', collection, {}).expect(422);
    const [first, second] = await Promise.all([
      mutate('post', collection, fixture).expect(201), mutate('post', collection, fixture).expect(201),
    ]);
    envelope(first, true);
    envelope(second, true);
    assert.ok(Math.min(first.body.data.id, second.body.data.id) > 1);
    const list = await api.get(collection).expect(200);
    assert.deepEqual(list.body.data.map(row => row.id), [first.body.data.id, second.body.data.id].sort((a,b) => a-b));
    const record = collection + '/' + first.body.data.id;
    await mutate('put', collection + '/9007199254740993', patch, list.headers.etag).expect(400);
    await mutate('put', collection + '/999', patch, list.headers.etag).expect(404);
    await mutate('put', record, invalid, list.headers.etag).expect(422);
    await mutate('put', record, { profileId: 'foreign' }, list.headers.etag).expect(400);
    const updated = await mutate('put', record, patch, list.headers.etag).expect(200);
    assert.equal(updated.body.data.id, first.body.data.id);
    const key = Object.keys(patch)[0];
    assert.equal(updated.body.data[key], patch[key]);
    const hydrated = await store.models[name].findOne({ publicId: first.body.data.id });
    assert.equal(hydrated[key], patch[key]);
    assert.ok(hydrated.profileId.equals((await store.models.UserProfile.findOne())._id));
    await mutate('delete', record, undefined, list.headers.etag).expect(412);
    await mutate('delete', record, undefined, updated.headers.etag).expect(200);
    assert.equal(await store.models[name].exists({ publicId: first.body.data.id }), null);
    const next = await mutate('post', collection, fixture).expect(201);
    assert.ok(next.body.data.id > Math.max(first.body.data.id, second.body.data.id));
  });
}

test('profile deletion cascades transactional metadata while racing with a child request', async t => {
  const { api, mutate, create, store } = await setup(t);
  const created = await create();
  const profileId = created.body.data.id;
  for (const [path, [, payload]] of Object.entries(groups)) await mutate('post', root + '/' + path, payload).expect(201);
  await store.withProfileWrite(profileId, async ops => {
    await ops.setPrivatePreference({ optIn: true, value: 'synthetic' });
    await ops.create('Resume', { originalFilename: 'example.pdf', storageKey: 'fiction.pdf',
      contentType: 'application/pdf', sizeBytes: 11 });
    await ops.updateProfile({ photo: { storageKey: 'fiction.png', contentType: 'image/png', size: 42 } });
  });
  const before = await api.get(root).expect(200);
  envelope(before, true);
  assert.doesNotMatch(before.text, /fiction\.png|synthetic/);
  const path = root + '/' + profileId;
  await mutate('delete', path, undefined, created.headers.etag).expect(412);
  assert.equal(await store.models.Resume.countDocuments(), 1);
  const [deleted, child] = await Promise.all([
    mutate('delete', path, undefined, before.headers.etag),
    mutate('post', root + '/skills', { name: 'Concurrent' }),
  ]);
  assert.ok([200, 412].includes(deleted.status));
  assert.ok([201, 404].includes(child.status));
  if (deleted.status === 412) {
    const current = await api.get(root).expect(200);
    await mutate('delete', path, undefined, current.headers.etag).expect(200);
  }
  await api.get(root).expect(404);
  for (const model of Object.values(store.models)) assert.equal(await model.countDocuments(), 0);
  assert.ok((await create()).body.data.id > profileId);
});

test('HTTP protections and error envelopes reject unsafe or out-of-scope requests', async t => {
  const { api, mutate } = await setup(t);
  await api.post(root).send({ fullName: 'No origin' }).expect(403);
  await api.get(root).set('Host', 'example.test:8082').expect(403);
  await api.get(root).set('Origin', 'https://example.test').expect(403);
  await api.get(root + '?projection=extension').expect(403);
  await api.options(root + '/1').set('Origin', config.frontendOrigin)
    .set('Access-Control-Request-Method', 'PUT').set('Access-Control-Request-Headers', 'if-match')
    .expect('Access-Control-Allow-Headers', /If-Match/).expect(204);
  await api.post(root).set('Origin', config.frontendOrigin).type('text').send('test').expect(415);
  await api.post(root).set('Origin', config.frontendOrigin).type('json').send('{"private"').expect(400);
  await mutate('post', root, { fullName: 'Example', photo: {} }).expect(400);
  await mutate('post', root, { fullName: 'Example', address: { '$set': {} } }).expect(400);
  await mutate('post', root, { fullName: 'Example', projects: [{ publicId: 1 }] }).expect(400);
  const missing = await mutate('put', root + '/photo', {}, '"0"').expect(405);
  envelope(missing, false);
  await api.patch(root).expect(405);
  await api.get(root + '/projects').expect(404);
});

test('unexpected persistence errors are returned without diagnostic details', async t => {
  const { api, store } = await setup(t);
  store.models.UserProfile.findOne = async () => { throw new Error('secret driver diagnostic'); };
  const response = await api.get(root).expect(500);
  envelope(response, false);
  assert.doesNotMatch(response.text, /secret|driver|stack/);
});
