import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createConnection, Types } from 'mongoose';
import { registerModels } from '../src/models/index.js';
import { assertPublicId } from '../src/db/public-ids.js';

const connection = createConnection();
const models = registerModels(connection);
const profileId = new Types.ObjectId();

test('numeric public IDs reject null, decimals, zero and unsafe or coerced values', () => {
  for (const id of [null, 0, -1, 1.1, '1', Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => assertPublicId(id), /safe integer/);
  }
  assert.doesNotThrow(() => assertPublicId(Number.MAX_SAFE_INTEGER));
});

test('profile validation rejects required, unknown, incorrectly typed and invalid values', async () => {
  await assert.rejects(new models.UserProfile({ publicId: 1 }).validate(), /fullName/);
  for (const fields of [
    { phone: 123 }, { currentRole: false }, { yearsOfExperience: '0' },
    { dateOfBirth: '2023-02-29' }, { dateOfBirth: '2999-01-01' },
    { email: 'bad@example' }, { githubUrl: 'https://user@example.test' },
    { githubUrl: 'javascript:alert(1)' }, { professionalSummary: 'x'.repeat(4001) },
    { otherLinks: { label: 'Site', url: 'https://example.test' } }, { projects: null },
    { otherLinks: [null] }, { address: ['invalid'] },
  ]) {
    await assert.rejects(new models.UserProfile({ publicId: 1, fullName: 'Example', ...fields }).validate());
  }
  assert.throws(() => new models.UserProfile({ unexpected: true }), /strict mode/);
  const profile = new models.UserProfile({
    publicId: 1, firstName: ' Éva ', middleName: ' A ', lastName: 'Example', phone: '00123', currentRole: '',
  });
  await profile.validate();
  assert.equal(profile.fullName, 'Éva A Example');
  assert.equal(profile.phone, '00123');
  assert.equal(profile.currentRole, '');
});

test('periods preserve mixed precision and reject invalid ordering and current end dates', async () => {
  const fields = { publicId: 1, profileId, institution: 'Example', startDate: '2024-02-29' };
  const sameMonth = new models.Education({ ...fields, endDate: '2024-02' });
  await sameMonth.validate();
  assert.equal(sameMonth.endDate, '2024-02');
  await assert.rejects(new models.Education({ ...fields, endDate: '2024-01' }).validate(), /endDate/);
  await assert.rejects(new models.Education({ ...fields, startDate: '2024-02-30' }).validate(), /startDate/);
  await assert.rejects(new models.WorkExperience({
    publicId: 1, profileId, company: 'Example', jobTitle: 'Developer', isCurrent: true, endDate: '2024-09',
  }).validate(), /endDate/);
  await assert.rejects(new models.Certification({
    publicId: 1, profileId, name: 'Example', issuer: 'Example', issueDate: '2025-03-01', expiryDate: '2025-02-28',
  }).validate(), /expiryDate/);
});

test('preferences validate location ranks, uniqueness, scalar types and compensation', async () => {
  const base = { publicId: 1, profileId };
  for (const fields of [
    { preferredLocations: [{ location: 'Élan', priority: 1 }, { location: 'E\u0301LAN', priority: 2 }] },
    { preferredLocations: [{ location: 'A', priority: 1 }, { location: 'B', priority: 1 }] },
    { preferredLocations: [1, 2, 3, 4].map(priority => ({ location: String(priority), priority })) },
    { salary: { min: 0 } }, { salary: { max: 0, min: 10, currency: 'USD' } },
    { salary: { max: 0, currency: 'usd' } }, { willingToRelocate: 'false' }, { noticePeriodDays: -1 },
    { workModes: ['contract'] }, { preferredLocations: [{ location: 'A', priority: '1' }] },
  ]) {
    await assert.rejects(new models.JobPreferences({ ...base, ...fields }).validate());
  }
  const document = new models.JobPreferences({
    ...base, willingToRelocate: false, willingToTravel: null,
    salary: { min: 0, max: 0, currency: 'USD' },
  });
  await document.validate();
  assert.equal(document.toJSON().willingToRelocate, false);
  assert.equal(document.toJSON().willingToTravel, null);
  assert.equal(document.toJSON().salary.min, 0);
  assert.equal(Object.hasOwn(document.toJSON(), 'requiresSponsorship'), false);
});

test('required coverage and resume metadata bounds apply without persisting files', async () => {
  for (const [name, field] of [
    ['Education', 'institution'], ['WorkExperience', 'jobTitle'], ['Skill', 'name'],
    ['Certification', 'issuer'], ['Resume', 'storageKey'],
  ]) {
    await assert.rejects(new models[name]({ publicId: 1, profileId }).validate(), new RegExp(field));
  }
  await assert.rejects(new models.UserProfile({
    publicId: 1, fullName: 'Example', projects: [{ publicId: 1 }],
  }).validate(), /projects.0.name/);
  const base = { publicId: 1, profileId, originalFilename: 'cv.pdf', contentType: 'application/pdf', storageKey: 'key.pdf' };
  for (const patch of [
    { sizeBytes: 10 * 1024 * 1024 + 1 }, { sizeBytes: 0 }, { sizeBytes: 1.5 },
    { contentType: 'text/plain' }, { storageKey: '../key.pdf' }, { originalFilename: '../cv.pdf' },
    { uploadedAt: '2025-01-01T00:00:00.000Z' }, { isPrimary: null },
  ]) {
    await assert.rejects(new models.Resume({ ...base, sizeBytes: 1, ...patch }).validate());
  }
});
