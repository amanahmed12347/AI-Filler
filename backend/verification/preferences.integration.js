import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, unlink, writeFile, readFile, mkdir, symlink, utimes } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import request from 'supertest';
import sharp from 'sharp';
import { defaultMongoUri, readConfig } from '../src/config/environment.js';
import { connectDatabase } from '../src/config/database.js';
import { createPersistence } from '../src/db/persistence.js';
import { startServer } from '../src/server.js';
import { createPrivateFiles } from '../src/storage/private-files.js';
import { maxPhotoBytes } from '../src/modules/profile/photos.js';

const base = '/api/profile';
const job = base + '/job-preferences';
const privateRoute = base + '/ethnicity-preference';
const photo = base + '/photo';
const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#224466' } }).png().toBuffer();
const jpeg = await sharp({ create: { width: 3, height: 2, channels: 3, background: '#446622' } }).jpeg().toBuffer();

async function setup(t) {
  const storageDir = await mkdtemp(path.join(os.tmpdir(), 'ai-filler-phase4-'));
  t.after(() => rm(storageDir, { force: true, recursive: true }));
  const url = new URL(defaultMongoUri);
  if (process.env.MONGODB_LOCAL_PORT) url.port = process.env.MONGODB_LOCAL_PORT;
  url.pathname = '/ai_filler_phase4_test_' + randomUUID().replaceAll('-', '');
  const config = { ...readConfig({}), port: 0, mongoUri: url.href, storageDir };
  const connection = await connectDatabase(url.href);
  let runtime;
  t.after(async () => {
    try { await connection.dropDatabase(); }
    finally { if (runtime) await runtime.shutdown(); else await connection.close(); }
  });
  const store = await createPersistence(connection);
  runtime = await startServer(config, { connect: async () => connection, initialize: async () => store });
  const api = request(runtime.server);
  const origin = config.frontendOrigin;
  function write(method, url, etag) {
    const req = api[method](url).set('Origin', origin);
    if (etag !== undefined) req.set('If-Match', etag);
    return req;
  }
  async function filenames() {
    const [scope] = await readdir(storageDir);
    const dir = path.join(storageDir, scope, 'photos');
    return { dir, keys: await readdir(dir) };
  }
  const create = () => write('post', base).send({ fullName: 'Synthetic Example' }).expect(201);
  const upload = (etag, file = png, type = 'image/png', filename = 'synthetic.png') =>
    write('post', photo, etag).attach('photo', file, { filename, contentType: type });
  return { api, create, write, upload, origin, store, filenames };
}

test('job preferences default, create, merge, clear and preserve public values', async t => {
  const { api, create, write, store } = await setup(t);
  await api.get(job).expect(404);
  const profile = await create();
  const empty = await api.get(job).expect(200);
  assert.deepEqual(empty.body.data, { desiredJobTitles: [], employmentTypes: [], workModes: [], preferredLocations: [] });
  const request = {
    noticePeriodDays: 0, willingToRelocate: false, willingToTravel: null, notes: '',
    desiredJobTitles: ['Ingénieur'], employmentTypes: ['contract'], workModes: ['hybrid'],
    preferredLocations: [{ priority: 3, location: 'North' }, { priority: 1, location: 'South' }],
    salary: { min: 0, max: 100, currency: 'USD' },
  };
  const saved = await write('put', job, profile.headers.etag).send(request).expect(200);
  assert.deepEqual(saved.body.data.preferredLocations.map(row => row.priority), [1, 3]);
  assert.equal(saved.body.data.willingToRelocate, false);
  assert.equal(saved.body.data.willingToTravel, null);
  assert.equal(saved.body.data.noticePeriodDays, 0);
  assert.equal(saved.body.data.notes, '');
  assert.equal(saved.body.data.requiresSponsorship, undefined);
  const merged = await write('put', job, saved.headers.etag).send({ preferredLocations: [], salary: { max: 200 } }).expect(200);
  assert.equal(merged.body.data.id, saved.body.data.id);
  assert.deepEqual(merged.body.data.preferredLocations, []);
  assert.deepEqual(merged.body.data.salary, { min: 0, max: 200, currency: 'USD' });
  assert.deepEqual(merged.body.data.desiredJobTitles, ['Ingénieur']);
  const document = await store.models.JobPreferences.findOne();
  assert.ok(document.profileId.equals((await store.models.UserProfile.findOne())._id));
  assert.deepEqual((await api.get(job)).body.data, merged.body.data);
});

test('job preference rejection and revision races never overwrite valid data', async t => {
  const { create, write, api } = await setup(t);
  await write('put', job, '"0"').send({}).expect(404);
  const profile = await create();
  for (const patch of [
    { preferredLocations: [1, 2, 3, 4].map(priority => ({ priority, location: String(priority) })) },
    { preferredLocations: [{ priority: 1, location: 'Paris' }, { priority: 2, location: ' PARIS ' }] },
    { preferredLocations: [{ priority: 1, location: 'A' }, { priority: 1, location: 'B' }] },
    { noticePeriodDays: '0' }, { salary: { min: 10, max: 0, currency: 'USD' } },
    { workModes: ['unknown'] }, { availabilityDate: '2025-02-29' },
  ]) await write('put', job, profile.headers.etag).send(patch).expect(422);
  await write('put', job, profile.headers.etag).send({ ethnicityPreference: { optIn: true } }).expect(400);
  await write('put', job, profile.headers.etag).send({ salary: { $set: {} } }).expect(400);
  const responses = await Promise.all(['A', 'B'].map(notes =>
    write('put', job, profile.headers.etag).send({ notes })));
  assert.deepEqual(responses.map(result => result.status).sort(), [200, 412]);
  assert.equal((await api.get(job)).body.data.notes, responses.find(row => row.status === 200).body.data.notes);
});

test('private preference is restricted, optional, redacted and cleared on withdrawal', async t => {
  const { api, create, write, store, origin } = await setup(t);
  await api.get(privateRoute).set('Origin', origin).expect(404);
  const profile = await create();
  await api.get(privateRoute).expect(403);
  await api.get(privateRoute).set('Origin', 'https://untrusted.test').expect(403);
  await api.get(privateRoute).set('Origin', origin).set('Host', 'untrusted.test:8082').expect(403);
  const defaultResponse = await api.get(privateRoute).set('Sec-Fetch-Site', 'same-origin')
    .set('Referer', origin + '/').expect(200).expect('Cache-Control', 'no-store');
  assert.deepEqual(defaultResponse.body.data, { optIn: false });
  for (const fields of [{ value: 'synthetic' }, { optIn: 'true' }, { optIn: false, value: 'synthetic' }]) {
    await write('put', privateRoute, profile.headers.etag).send(fields).expect(422);
  }
  const saved = await write('put', privateRoute, profile.headers.etag).send({ optIn: true, value: 'synthetic' }).expect(200);
  assert.equal(saved.body.data.value, 'synthetic');
  assert.equal((await api.get(privateRoute).set('Origin', origin)).body.data.value, 'synthetic');
  for (const endpoint of [base, job]) {
    assert.doesNotMatch((await api.get(endpoint)).text, /synthetic|ethnicityPreference/);
  }
  await write('put', base + '/' + profile.body.data.id, saved.headers.etag)
    .send({ ethnicityPreference: { optIn: false } }).expect(400);
  const withdrawn = await write('put', privateRoute, saved.headers.etag).send({ optIn: false }).expect(200);
  assert.equal(withdrawn.body.data.optIn, false);
  assert.equal(withdrawn.body.data.value, undefined);
  const document = await store.models.JobPreferences.findOne().select('+ethnicityPreference');
  assert.equal(document.ethnicityPreference.value, undefined);
});

test('photo stores exact bytes, replaces atomically, and deletes without deleting profile', async t => {
  const { api, create, write, upload, filenames, store } = await setup(t);
  await api.get(photo).expect(404);
  await upload('"0"').expect(404);
  const profile = await create();
  await api.get(photo).expect(404);
  const saved = await upload(profile.headers.etag, png, 'image/png', '../../untrusted.png').expect(200);
  assert.deepEqual(Object.keys(saved.body.data).sort(), ['contentType','size','updatedAt']);
  const before = await filenames();
  assert.equal(before.keys.length, 1);
  assert.match(before.keys[0], /^[a-f0-9]{32}$/);
  assert.deepEqual(await readFile(path.join(before.dir, before.keys[0])), png);
  const downloaded = await api.get(photo).expect(200).expect('Content-Type', 'image/png')
    .expect('Cache-Control', 'no-store').expect('X-Content-Type-Options', 'nosniff');
  assert.deepEqual(downloaded.body, png);
  const replaced = await upload(saved.headers.etag, jpeg, 'image/jpeg').expect(200);
  assert.deepEqual((await api.get(photo)).body, jpeg);
  assert.equal((await filenames()).keys.includes(before.keys[0]), false);
  await write('delete', photo, replaced.headers.etag).expect(200);
  assert.deepEqual((await filenames()).keys, []);
  assert.equal(await store.models.UserProfile.countDocuments(), 1);
  await api.get(photo).expect(404);
  await write('delete', photo, (await api.get(base)).headers.etag).expect(404);
});

test('malformed uploads and stale or failed writes preserve current bytes', async t => {
  const { api, create, write, upload, filenames, store } = await setup(t);
  const profile = await create();
  const saved = await upload(profile.headers.etag).expect(200);
  await write('post', photo, saved.headers.etag).send({}).expect(415);
  await write('post', photo, saved.headers.etag).set('Content-Type', 'multipart/form-data').send('broken').expect(400);
  await write('post', photo, saved.headers.etag).attach('other', png, 'bad.png').expect(400);
  await upload(saved.headers.etag, Buffer.alloc(maxPhotoBytes + 1)).expect(413);
  await upload(saved.headers.etag, Buffer.from('fake'), 'image/svg+xml').expect(415);
  await upload(saved.headers.etag, Buffer.from('fake')).expect(422);
  await upload(saved.headers.etag, png, 'image/jpeg').expect(422);
  await upload(saved.headers.etag, png.subarray(0, 32)).expect(422);
  await upload(profile.headers.etag, jpeg, 'image/jpeg').expect(412);
  assert.equal((await filenames()).keys.length, 1);
  const original = store.withProfileWrite;
  store.withProfileWrite = async () => { throw new Error('private driver details'); };
  const failed = await upload(saved.headers.etag, jpeg, 'image/jpeg').expect(500);
  assert.doesNotMatch(failed.text, /private driver/);
  store.withProfileWrite = original;
  assert.equal((await filenames()).keys.length, 1);
  assert.deepEqual((await api.get(photo).expect(200)).body, png);
});

test('concurrent replacements, missing files and profile cascade leave consistent metadata', async t => {
  const { api, create, upload, write, filenames, store } = await setup(t);
  const profile = await create();
  const result = await Promise.all([upload(profile.headers.etag), upload(profile.headers.etag, jpeg, 'image/jpeg')]);
  assert.deepEqual(result.map(row => row.status).sort(), [200, 412]);
  const first = await filenames();
  assert.equal(first.keys.length, 1);
  await unlink(path.join(first.dir, first.keys[0]));
  await api.get(photo).expect(404);
  const winner = result.find(row => row.status === 200);
  const cleared = await write('delete', photo, winner.headers.etag).expect(200);
  const saved = await upload(cleared.headers.etag).expect(200);
  await write('delete', base + '/' + profile.body.data.id, saved.headers.etag).expect(200);
  assert.deepEqual((await filenames()).keys, []);
  assert.equal(await store.models.UserProfile.countDocuments(), 0);
});

test('private storage contains paths and reconciles stale stage and orphan files', async t => {
  const temp = await mkdtemp(path.join(os.tmpdir(), 'ai-filler-storage-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const root = path.join(temp, 'private');
  const storage = await createPrivateFiles(root);
  const key = await storage.create(png);
  assert.equal(await storage.exists(key), true);
  assert.deepEqual(await storage.read(key, maxPhotoBytes), png);
  await assert.rejects(storage.read('../outside', maxPhotoBytes), /identifier/);
  await assert.rejects(storage.remove('..'), /identifier/);
  const outside = path.join(temp, 'outside');
  await mkdir(outside);
  await symlink(outside, path.join(root, 'junction'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(createPrivateFiles(path.join(root, 'junction', 'photos')), /unsafe/i);
  const orphan = await storage.create(jpeg);
  const stage = path.join(root, orphan + '.tmp');
  await writeFile(stage, png);
  const old = new Date(Date.now() - 7_200_000);
  for (const file of [path.join(root, key), path.join(root, orphan), stage]) await utimes(file, old, old);
  await storage.reconcile(candidate => candidate === key);
  assert.equal(await storage.exists(key), true);
  assert.equal(await storage.exists(orphan), false);
  assert.equal((await readdir(root)).includes(orphan + '.tmp'), false);
  await storage.remove(key);
  assert.equal(await storage.exists(key), false);
});

test('file cleanup failure is reported while the new photo remains readable', async t => {
  const { api, create, upload, filenames } = await setup(t);
  const profile = await create();
  const saved = await upload(profile.headers.etag).expect(200);
  const { dir, keys } = await filenames();
  const oldPath = path.join(dir, keys[0]);
  await unlink(oldPath);
  await mkdir(oldPath);
  const replaced = await upload(saved.headers.etag, jpeg, 'image/jpeg').expect(200);
  assert.match(replaced.body.message, /cleanup is pending/);
  assert.doesNotMatch(replaced.text, /[a-f0-9]{32}/);
  assert.deepEqual((await api.get(photo).expect(200)).body, jpeg);
});
