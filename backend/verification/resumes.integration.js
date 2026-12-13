import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, unlink, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import request from 'supertest';
import sharp from 'sharp';
import { defaultMongoUri, readConfig } from '../src/config/environment.js';
import { connectDatabase } from '../src/config/database.js';
import { startServer } from '../src/server.js';
import { createPersistence } from '../src/db/persistence.js';
import { docxMime, maxResumeBytes, pdfMime } from '../src/modules/resumes/format.js';
import { officeParts, pdfFixture, zipFixture } from './fixtures/resumes.js';

const route = '/api/resumes';
const profileRoute = '/api/profile';
const pdf = pdfFixture();
const docx = zipFixture(officeParts, { compressed: true });
const hash = data => createHash('sha256').update(data).digest('hex');

function binary(res, done) {
  const chunks = [];
  res.on('data', chunk => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
  res.on('error', done);
}

async function setup(t) {
  const storageDir = await mkdtemp(path.join(os.tmpdir(), 'ai-filler-phase5-'));
  const uri = new URL(defaultMongoUri);
  if (process.env.MONGODB_LOCAL_PORT) uri.port = process.env.MONGODB_LOCAL_PORT;
  uri.pathname = '/ai_filler_phase5_test_' + randomUUID().replaceAll('-', '');
  const config = { ...readConfig({}), port: 0, mongoUri: uri.href, storageDir };
  let conn;
  let store;
  let runtime;
  let api;
  t.after(async () => {
    try {
      if (conn?.readyState === 1) await conn.dropDatabase();
    } finally {
      try {
        if (runtime) await runtime.shutdown();
        else await conn?.close();
      } finally {
        await rm(storageDir, { recursive: true, force: true });
      }
    }
  });

  async function start() {
    conn = await connectDatabase(config.mongoUri);
    store = await createPersistence(conn);
    runtime = await startServer(config, { connect: async () => conn, initialize: async () => store });
    api = request(runtime.server);
  }
  await start();

  const write = (method, url) => api[method](url).set('Origin', config.frontendOrigin);
  async function files(kind = 'resumes') {
    const [scope] = await readdir(storageDir);
    const dir = path.join(storageDir, scope, kind);
    return { dir, names: await readdir(dir) };
  }
  return {
    get api() { return api; },
    get store() { return store; },
    write, files,
    profile: () => write('post', profileRoute).send({ fullName: 'Synthetic Resume Owner' }).expect(201),
    upload: (bytes = pdf, filename = 'example.pdf', contentType = pdfMime) =>
      write('post', route).attach('resume', bytes, { filename, contentType }),
    download: id => api.get(route + '/' + id + '/download').buffer(true).parse(binary),
    async restart() {
      await runtime.shutdown();
      runtime = undefined;
      await start();
    },
  };
}

test('PDF and DOCX upload, duplicate filenames, listing and exact attachment bytes', async t => {
  const x = await setup(t);
  await x.api.get(route).expect(404);
  await x.upload().expect(404);
  await x.profile();
  assert.deepEqual((await x.api.get(route).expect(200)).body.data, []);
  const [first, second, third] = [
    await x.upload(pdf, 'Résumé Ω example.pdf').expect(201),
    await x.upload(docx, 'Fictional résumé Ω.docx', docxMime).expect(201),
    await x.upload(pdf, 'Résumé Ω example.pdf').expect(201),
  ].map(response => response.body.data);
  assert.equal(first.originalFilename, 'Résumé Ω example.pdf');
  assert.equal(first.isPrimary, true);
  assert.equal(second.isPrimary, false);
  assert.equal(third.isPrimary, false);
  assert.ok(first.id < second.id && second.id < third.id);
  const listing = await x.api.get(route).expect(200).expect('Cache-Control', 'no-store');
  assert.deepEqual(listing.body.data.map(document => document.id), [third.id, second.id, first.id]);
  assert.doesNotMatch(listing.text, /storageKey|profileId|"_id"|__v/);
  const record = await x.store.models.Resume.findOne({ publicId: first.id }).select('+storageKey');
  assert.equal(record.sizeBytes, pdf.length);
  assert.equal(record.contentType, pdfMime);
  assert.match(record.storageKey, /^[0-9a-f]{32}$/);
  const { dir } = await x.files();
  assert.equal(hash(await readFile(path.join(dir, record.storageKey))), hash(pdf));

  for (const [document, bytes] of [[first, pdf], [second, docx]]) {
    const response = await x.download(document.id).expect(200).expect('Content-Type', document.contentType)
      .expect('Content-Length', String(bytes.length)).expect('Cache-Control', 'no-store');
    assert.match(response.headers['content-disposition'], /^attachment;.*filename\*=UTF-8''/i);
    assert.equal(hash(response.body), hash(bytes));
  }
  await x.api.head(route + '/' + first.id + '/download').expect(200).expect('Content-Length', String(pdf.length));
});

test('resume validation rejects malformed and unsupported uploads with no file side effects', async t => {
  const x = await setup(t);
  await x.profile();
  await x.write('post', route).send({}).expect(415);
  await x.write('post', route).set('Content-Type', 'multipart/form-data').send('malformed').expect(400);
  await x.write('post', route).attach('other', pdf, 'example.pdf').expect(400);
  await x.upload(Buffer.alloc(0)).expect(400);
  await x.upload(pdf, 'renamed.exe', 'application/octet-stream').expect(415);
  await x.upload(docx).expect(422);
  await x.upload(Buffer.from('%PDF-1.7\nnot a PDF\n%%EOF'), 'malformed.pdf').expect(422);
  for (const bytes of [
    zipFixture({ 'fake.txt': 'not Office' }),
    zipFixture({ ...officeParts, '../unsafe-test': 'fictional' }),
    zipFixture({ ...officeParts, '[content_types].xml': '<notOffice/>' }),
    zipFixture({ ...officeParts, 'word/document.xml': '<!DOCTYPE doc><doc/>' }),
    zipFixture(officeParts, { corrupt: true }),
    zipFixture(officeParts, { unsupportedSize: true }),
    docx.subarray(0, -3),
  ]) await x.upload(bytes, 'invalid.docx', docxMime).expect(422);
  await x.upload(Buffer.alloc(maxResumeBytes + 1)).expect(413);
  assert.equal(await x.store.models.Resume.countDocuments(), 0);
  assert.deepEqual((await x.files()).names, []);
  const atLimit = pdfFixture(maxResumeBytes);
  assert.equal(atLimit.length, maxResumeBytes);
  const success = await x.upload(atLimit, '../../boundary.pdf').expect(201);
  assert.equal(success.body.data.originalFilename, 'boundary.pdf');
  assert.equal(success.body.data.sizeBytes, maxResumeBytes);
});

test('primary assignment serializes concurrent uploads and switches, with rollback', async t => {
  const x = await setup(t);
  await x.profile();
  const uploaded = await Promise.all([x.upload(), x.upload(), x.upload()]);
  assert.ok(uploaded.every(response => response.status === 201));
  assert.equal(uploaded.filter(response => response.body.data.isPrimary).length, 1);
  const ids = uploaded.map(response => response.body.data.id);
  for (const id of [ids[1], ids[1]]) {
    const response = await x.write('put', route + '/' + id + '/primary').expect(200);
    assert.equal(response.body.data.isPrimary, true);
    assert.equal(response.body.data.id, id);
  }
  const update = x.store.withProfileWrite;
  x.store.withProfileWrite = (id, work, options) => update(id, (ops, version) => work({
    ...ops,
    async update(name, recordId, patch) {
      if (patch.isPrimary) throw new Error('synthetic failure after demotion');
      return ops.update(name, recordId, patch);
    },
  }, version), options);
  await x.write('put', route + '/' + ids[0] + '/primary').expect(500);
  assert.equal((await x.store.models.Resume.findOne({ isPrimary: true })).publicId, ids[1]);
  x.store.withProfileWrite = update;
  const switched = await Promise.all([ids[0], ids[2]].map(id => x.write('put', route + '/' + id + '/primary')));
  assert.ok(switched.every(response => response.status === 200));
  assert.equal(await x.store.models.Resume.countDocuments({ isPrimary: true }), 1);
  await x.write('put', route + '/999/primary').expect(404);
});

test('deleting a primary promotes newest, clears missing files, and retires IDs', async t => {
  const x = await setup(t);
  await x.profile();
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await x.upload().expect(201)).body.data.id);
  const record = await x.store.models.Resume.findOne({ publicId: ids[0] }).select('+storageKey');
  const { dir } = await x.files();
  await x.write('delete', route + '/' + ids[0]).expect(200);
  assert.equal((await x.files()).names.includes(record.storageKey), false);
  assert.equal((await x.store.models.Resume.findOne({ isPrimary: true })).publicId, ids[2]);
  const last = await x.store.models.Resume.findOne({ publicId: ids[2] }).select('+storageKey');
  await unlink(path.join(dir, last.storageKey));
  await x.api.get(route + '/' + ids[2] + '/download').expect(404);
  assert.equal((await x.api.get(route)).body.data.length, 2);
  const outcomes = await Promise.all([x.write('delete', route + '/' + ids[2]), x.write('delete', route + '/' + ids[2])]);
  assert.deepEqual(outcomes.map(res => res.status).sort(), [200, 404]);
  assert.equal((await x.store.models.Resume.findOne({ isPrimary: true })).publicId, ids[1]);
  await x.write('delete', route + '/' + ids[1]).expect(200);
  assert.deepEqual((await x.files()).names, []);
  const reuploaded = await x.upload().expect(201);
  assert.ok(reuploaded.body.data.id > ids[2]);
  assert.equal(reuploaded.body.data.isPrimary, true);
});

test('staging and database failures leave metadata and prior files intact', async t => {
  const x = await setup(t);
  await x.profile();
  const first = (await x.upload().expect(201)).body.data;
  const initial = await x.files();
  const perform = x.store.withProfileWrite;
  x.store.withProfileWrite = async () => { throw new Error('synthetic MongoDB diagnostic'); };
  const response = await x.upload().expect(500);
  assert.doesNotMatch(response.text, /diagnostic|storageKey/);
  assert.deepEqual((await x.files()).names, initial.names);
  await x.write('delete', route + '/' + first.id).expect(500);
  assert.equal(await x.store.models.Resume.countDocuments(), 1);
  assert.equal(hash((await x.download(first.id)).body), hash(pdf));
  x.store.withProfileWrite = perform;
  await rm(initial.dir, { recursive: true });
  await writeFile(initial.dir, 'synthetic filesystem fault');
  await x.upload().expect(500);
  assert.equal(await x.store.models.Resume.countDocuments(), 1);
});

test('backend restart preserves files, primary metadata, and sequence continuity while cleaning orphans', async t => {
  const x = await setup(t);
  await x.profile();
  const first = (await x.upload().expect(201)).body.data;
  const second = (await x.upload(docx, 'sample.docx', docxMime).expect(201)).body.data;
  const third = (await x.upload().expect(201)).body.data;
  await x.write('put', route + '/' + second.id + '/primary').expect(200);
  const download = await x.store.models.Resume.findOne({ publicId: third.id }).select('+storageKey');
  const { dir } = await x.files();
  const oldPath = path.join(dir, download.storageKey);
  await unlink(oldPath);
  await mkdir(oldPath);
  const pending = await x.write('delete', route + '/' + third.id).expect(200);
  assert.match(pending.body.message, /cleanup is pending/);
  await rm(oldPath, { recursive: true });
  await writeFile(oldPath, pdf);
  const old = new Date(Date.now() - 7_200_000);
  await utimes(oldPath, old, old);
  const live = await x.store.models.Resume.findOne({ publicId: first.id }).select('+storageKey');
  await utimes(path.join(dir, live.storageKey), old, old);
  const stage = path.join(dir, download.storageKey + '.tmp');
  await writeFile(stage, Buffer.from('synthetic'));
  await utimes(stage, old, old);
  await x.restart();
  assert.deepEqual((await x.api.get(route)).body.data.map(row => [row.id, row.isPrimary]), [[second.id, true], [first.id, false]]);
  assert.equal(hash((await x.download(first.id).expect(200)).body), hash(pdf));
  assert.equal(hash((await x.download(second.id).expect(200)).body), hash(docx));
  assert.equal((await x.files()).names.length, 2);
  assert.ok((await x.upload().expect(201)).body.data.id > third.id);
});

test('profile cascade cleans multiple documents and photo without touching unrelated files', async t => {
  const x = await setup(t);
  const profile = await x.profile();
  await x.upload().expect(201);
  await x.upload(docx, 'fixture.docx', docxMime).expect(201);
  const { dir } = await x.files();
  await writeFile(path.join(dir, 'unmanaged.txt'), 'do not delete');
  const revision = (await x.api.get(profileRoute)).headers.etag;
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } }).png().toBuffer();
  const photo = await x.write('post', profileRoute + '/photo').set('If-Match', revision)
    .attach('photo', png, { filename: 'sample.png', contentType: 'image/png' }).expect(200);
  await x.write('delete', profileRoute + '/' + profile.body.data.id)
    .set('If-Match', photo.headers.etag).expect(200);
  assert.equal(await x.store.models.Resume.countDocuments(), 0);
  assert.deepEqual((await x.files()).names, ['unmanaged.txt']);
  assert.deepEqual((await x.files('photos')).names, []);
});

test('resume routes enforce local origin, safe IDs and the five-operation contract', async t => {
  const x = await setup(t);
  await x.profile();
  await x.api.post(route).attach('resume', pdf, 'sample.pdf').expect(403);
  await x.api.get(route).set('Host', 'not-local.test:8082').expect(403);
  await x.api.get(route).set('Origin', 'https://not-local.test').expect(403);
  await x.api.get(route + '/9007199254740992/download').expect(400);
  await x.api.get(route + '/999/download').expect(404);
  await x.write('delete', route + '/-1').expect(400);
  await x.write('delete', route + '/999').expect(404);
  await x.write('post', route + '/1/parse').send({ mode: 'unsupported' }).expect(400);
  await x.write('post', route + '/1/apply-extracted-data').send({}).expect(428);
});
