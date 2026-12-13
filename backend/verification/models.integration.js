import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { connectDatabase } from '../src/config/database.js';
import { defaultMongoUri } from '../src/config/environment.js';
import { createPersistence } from '../src/db/persistence.js';
import { allocatePublicId } from '../src/db/public-ids.js';
import { registerModels, toPrivatePreference, toPublic } from '../src/models/index.js';
import { profileFixture, relatedFixtures } from './fixtures/phase-2.js';

async function setup(t) {
  const uri = new URL(defaultMongoUri);
  if (process.env.MONGODB_LOCAL_PORT) uri.port = process.env.MONGODB_LOCAL_PORT;
  uri.pathname = '/ai_filler_phase2_test_' + randomUUID().replaceAll('-', '');
  const connection = await connectDatabase(uri.href);
  t.after(async () => {
    try {
      await connection.dropDatabase();
    } finally {
      await connection.close();
    }
  });
  return { connection, uri: uri.href, persistence: await createPersistence(connection) };
}

async function seed(persistence) {
  const profile = await persistence.createProfile(profileFixture);
  await persistence.withProfileWrite(profile.publicId, async write => {
    for (const [name, items] of Object.entries(relatedFixtures)) {
      for (const item of items) await write.create(name, item);
    }
  });
  return profile.publicId;
}

test('all eight logical models persist and reconnect with ordering and public shapes', async t => {
  const { persistence, uri } = await setup(t);
  const profileId = await seed(persistence);
  const second = await connectDatabase(uri);
  t.after(() => second.close());
  const models = registerModels(second);
  const profile = await models.UserProfile.findOne({ publicId: profileId });
  const dto = toPublic(profile);
  assert.equal(dto.fullName, 'Zoë Example');
  assert.equal(dto.phone, '00123456789');
  assert.equal(dto.address.postalCode, '00072');
  assert.equal(dto.educationSummary, '');
  assert.equal(dto.dateOfBirth, '2000-02-29');
  assert.equal(dto.yearsOfExperience, 0);
  assert.deepEqual(dto.projects.map(item => item.name), ['Étude', 'Atlas']);
  assert.ok(dto.projects.every(item => Number.isSafeInteger(item.id)));
  assert.match(dto.createdAt, /^\d{4}-.*Z$/);
  assert.match(dto.updatedAt, /^\d{4}-.*Z$/);
  assert.equal(dto.revision, 1);
  assert.equal(profile.photo.storageKey, undefined);
  assert.equal(dto.photo.contentType, 'image/png');

  for (const [name, items] of Object.entries(relatedFixtures)) {
    const persisted = await persistence.listOwned(name, profileId);
    assert.equal(persisted.length, items.length);
    assert.ok(persisted.every(record => record.profileId.equals(profile._id)));
    const ids = persisted.map(record => record.publicId);
    assert.deepEqual(ids, [...ids].sort((a, b) => name === 'Resume' ? b - a : a - b));
  }
  const [prefs] = await persistence.listOwned('JobPreferences', profileId);
  assert.deepEqual(prefs.preferredLocations.map(row => row.priority), [1, 3]);
  assert.equal(toPublic(prefs).willingToRelocate, false);
  assert.equal(toPublic(prefs).willingToTravel, null);
  assert.equal(toPublic(prefs).noticePeriodDays, 0);
  const certificates = (await persistence.listOwned('Certification', profileId)).map(toPublic);
  assert.equal(Object.hasOwn(certificates[0], 'expiryDate'), false);
  assert.equal(certificates[1].expiryDate, null);
  assert.equal(certificates[0].credentialId, '0012');
});

test('all standalone children support validated update, retrieval and removal', async t => {
  const { persistence } = await setup(t);
  const profileId = await seed(persistence);
  for (const [name, patch] of [
    ['Education', { degree: 'Example degree' }], ['WorkExperience', { jobTitle: 'Developer II' }],
    ['Skill', { yearsOfExperience: 2 }], ['Certification', { expiryDate: '2029-01-01' }],
    ['JobPreferences', { notes: 'Example note' }], ['Resume', { originalFilename: 'renamed.docx' }],
  ]) {
    const [before] = await persistence.listOwned(name, profileId);
    const key = Object.keys(patch)[0];
    const after = await persistence.withProfileWrite(profileId, write => write.update(name, before.publicId, patch));
    assert.equal(after[key], patch[key]);
    assert.equal((await persistence.listOwned(name, profileId))[0][key], patch[key]);
    await persistence.withProfileWrite(profileId, write => write.remove(name, before.publicId));
    const remaining = await persistence.listOwned(name, profileId);
    assert.equal(remaining.some(doc => doc.publicId === before.publicId), false);
  }
});

test('project replacement preserves valid IDs and order with revision guards', async t => {
  const { persistence } = await setup(t);
  const profileId = await seed(persistence);
  const current = toPublic(await persistence.models.UserProfile.findOne({ publicId: profileId }));
  const saved = await persistence.withProfileWrite(profileId, write => write.updateProfile({
    projects: [{ id: current.projects[1].id, name: 'Revised' }, { name: 'New' }],
  }), { revision: current.revision });
  assert.equal(saved.projects[0].publicId, current.projects[1].id);
  assert.ok(saved.projects[1].publicId > Math.max(...current.projects.map(row => row.id)));
  await assert.rejects(persistence.withProfileWrite(profileId, write => write.updateProfile({
    projects: [{ id: current.projects[0].id, name: 'Removed' }],
  })), /project ID/);
  await assert.rejects(persistence.withProfileWrite(profileId, write => write.updateProfile({
    projects: [{ id: saved.projects[0].publicId, name: 'A' }, { id: saved.projects[0].publicId, name: 'B' }],
  })), /project ID/);
  await assert.rejects(persistence.withProfileWrite(profileId, write => write.updateProfile({ currentRole: 'Stale' }),
    { revision: current.revision }), { code: 'REVISION_CONFLICT' });
  const stored = await persistence.withProfileWrite(profileId, write => write.updateProfile({ currentRole: 'Editor' }));
  assert.deepEqual(stored.projects.map(row => row.name), ['Revised', 'New']);
});

test('public and private projections redact metadata from explicitly selected documents', async t => {
  const { persistence } = await setup(t);
  const id = await seed(persistence);
  const authorized = await persistence.withProfileWrite(id, write => write.setPrivatePreference({
    optIn: true, value: 'synthetic preference',
  }));
  assert.equal(toPrivatePreference(authorized).value, 'synthetic preference');
  const [ordinary] = await persistence.listOwned('JobPreferences', id);
  assert.equal(ordinary.ethnicityPreference, undefined);
  const profile = await persistence.models.UserProfile.findOne({ publicId: id })
    .select('+singletonKey +photo.storageKey');
  const resume = await persistence.models.Resume.findOne().select('+storageKey');
  assert.equal(profile.photo.storageKey, 'synthetic-photo.png');
  assert.ok(resume.storageKey);
  for (const document of [authorized, profile, resume]) {
    for (const result of [document.toJSON(), document.toObject(), JSON.parse(JSON.stringify(document))]) {
      assert.ok(Number.isSafeInteger(result.id));
      assert.doesNotMatch(JSON.stringify(result), /"_id"|"__v"|"publicId"|"profileId"|"singletonKey"|"storageKey"|"ethnicityPreference"|synthetic preference/);
    }
  }
  await assert.rejects(persistence.withProfileWrite(id, write => write.setPrivatePreference({
    optIn: false, value: 'disallowed',
  })), /opt-in/i);
  await persistence.withProfileWrite(id, write => write.setPrivatePreference({ optIn: false }));
  const raw = await persistence.models.JobPreferences.findOne().select('+ethnicityPreference');
  assert.equal(raw.ethnicityPreference.value, undefined);
  assert.equal(toPrivatePreference(raw).optIn, false);
  assert.match(toPrivatePreference(raw).updatedAt, /Z$/);
});

test('skill matching identifies normalized candidates while preserving both records', async t => {
  const { persistence } = await setup(t);
  const id = await seed(persistence);
  const matches = await persistence.skillCandidates(id, ' caféSCRIPT ');
  assert.deepEqual(matches.map(row => row.name), ['CaféScript', 'CAFE\u0301SCRIPT']);
  assert.equal(await persistence.models.Skill.countDocuments(), 2);
});

test('unique indexes enforce singleton, preferences, per-entity IDs and one primary', async t => {
  const { persistence } = await setup(t);
  const attempts = await Promise.allSettled([
    persistence.createProfile({ fullName: 'One' }),
    persistence.createProfile({ fullName: 'Two' }),
  ]);
  const [winner] = attempts.filter(result => result.status === 'fulfilled');
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal(attempts.find(result => result.status === 'rejected').reason.code, 11000);
  const id = winner.value.publicId;
  const { models } = persistence;
  await persistence.withProfileWrite(id, async write => {
    await write.create('JobPreferences', {});
    await write.create('Resume', relatedFixtures.Resume[0]);
    await write.create('Skill', { name: 'First' });
  });
  await assert.rejects(persistence.withProfileWrite(id, write => write.create('JobPreferences', {})), { code: 11000 });
  await assert.rejects(persistence.withProfileWrite(id, write => write.create('Resume', {
    ...relatedFixtures.Resume[1], isPrimary: true,
  })), { code: 11000 });
  await assert.rejects(models.Skill.create({
    publicId: 1, profileId: winner.value._id, name: 'Duplicate ID',
  }), { code: 11000 });
  const indexes = await models.Resume.collection.indexes();
  assert.ok(indexes.some(index => index.unique && index.partialFilterExpression?.isPrimary === true));
});

test('atomic sequences initialize once, allocate concurrently, and fail at the numeric boundary', async t => {
  const { connection } = await setup(t);
  await createPersistence(connection);
  const ids = await Promise.all(Array.from({ length: 40 }, () => allocatePublicId(connection, 'Skill')));
  assert.deepEqual(ids.sort((a, b) => a - b), Array.from({ length: 40 }, (_, index) => index + 1));
  await createPersistence(connection);
  assert.equal(await allocatePublicId(connection, 'Skill'), 41);
  assert.equal(await allocatePublicId(connection, 'Education'), 1);
  await connection.db.collection('public_id_sequences').updateOne(
    { _id: 'Skill' }, { $set: { value: Number.MAX_SAFE_INTEGER - 1 } },
  );
  assert.equal(await allocatePublicId(connection, 'Skill'), Number.MAX_SAFE_INTEGER);
  await assert.rejects(allocatePublicId(connection, 'Skill'), /exhausted/);
  await assert.rejects(allocatePublicId(connection, 'Unknown'), /Unknown/);
});

test('rollback removes related writes and revision changes while consumed IDs remain retired', async t => {
  const { persistence } = await setup(t);
  const owner = await persistence.createProfile({ fullName: 'Rollback Example' });
  let retiredId;
  await assert.rejects(persistence.withProfileWrite(owner.publicId, async write => {
    retiredId = (await write.create('Education', { institution: 'Temporary' })).publicId;
    await write.create('Skill', { name: 'Temporary' });
    await write.create('Certification', { name: 'Missing issuer' });
  }), /issuer/);
  assert.equal(await persistence.models.Education.countDocuments(), 0);
  assert.equal(await persistence.models.Skill.countDocuments(), 0);
  assert.equal((await persistence.models.UserProfile.findOne()).revision, 0);
  const next = await persistence.withProfileWrite(owner.publicId, write =>
    write.create('Education', { institution: 'Committed' }));
  assert.ok(next.publicId > retiredId);
  await persistence.withProfileWrite(owner.publicId, write => write.remove('Education', next.publicId));
  const afterDelete = await persistence.withProfileWrite(owner.publicId, write =>
    write.create('Education', { institution: 'Later' }));
  assert.ok(afterDelete.publicId > next.publicId);
});

test('parent guards and cascade prevent orphans and preserve aggregate rollback', async t => {
  const { persistence } = await setup(t);
  const id = await seed(persistence);
  await assert.rejects(persistence.withProfileWrite(id + 100, write => write.create('Skill', { name: 'Orphan' })),
    { code: 'RECORD_NOT_FOUND' });
  await assert.rejects(persistence.withProfileWrite(id, write => write.create('Skill', {
    profileId: 'untrusted', name: 'Orphan',
  })), /managed field/);
  await assert.rejects(persistence.withProfileWrite(id, async write => {
    await write.deleteProfileMetadata();
    throw new Error('Rollback cascade');
  }), /Rollback cascade/);
  assert.equal(await persistence.models.Resume.countDocuments(), 2);
  const outcomes = await Promise.allSettled([
    persistence.withProfileWrite(id, write => write.deleteProfileMetadata()),
    persistence.withProfileWrite(id, write => write.create('Education', { institution: 'Concurrent' })),
  ]);
  assert.equal(outcomes[0].status, 'fulfilled');
  if (outcomes[1].status === 'rejected') assert.equal(outcomes[1].reason.code, 'RECORD_NOT_FOUND');
  for (const model of Object.values(persistence.models)) assert.equal(await model.countDocuments(), 0);
  const replacement = await persistence.createProfile({ fullName: 'Later' });
  assert.ok(replacement.publicId > id);
});

test('complete-document updates reject invalid changes and leave prior fields intact', async t => {
  const { persistence } = await setup(t);
  const id = await seed(persistence);
  const [education] = await persistence.listOwned('Education', id);
  await assert.rejects(persistence.withProfileWrite(id, write => write.update(
    'Education', education.publicId, { isCurrent: true },
  )), /endDate/);
  await assert.rejects(persistence.withProfileWrite(id, write => write.update(
    'Education', education.publicId, { unknown: true },
  )), /strict mode/);
  const [saved] = await persistence.listOwned('Education', id);
  assert.equal(saved.isCurrent, false);
  assert.equal(saved.endDate, '2023-05-10');
  assert.equal((await persistence.models.UserProfile.findOne()).revision, 1);
});

test('metadata transaction can switch the primary resume without exposing file data', async t => {
  const { persistence } = await setup(t);
  const id = await seed(persistence);
  const [target, primary] = await persistence.listOwned('Resume', id);
  const updated = await persistence.withProfileWrite(id, async write => {
    await write.update('Resume', primary.publicId, { isPrimary: false });
    return write.update('Resume', target.publicId, { isPrimary: true });
  });
  assert.equal(updated.isPrimary, true);
  assert.equal(toPublic(updated).storageKey, undefined);
  const primaryRows = await persistence.models.Resume.find({ isPrimary: true });
  assert.deepEqual(primaryRows.map(row => row.publicId), [target.publicId]);
});
