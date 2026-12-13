import { Router } from 'express';
import { toPrivatePreference, toPublic } from '../../models/index.js';
import { parsePhoto } from './photos.js';
import { fail, revision, send, wrongMethod } from './routes.js';

const preferences = new Set([
  'desiredJobTitles', 'employmentTypes', 'workModes', 'preferredLocations',
  'salary', 'noticePeriodDays', 'availabilityDate', 'willingToRelocate',
  'willingToTravel', 'workAuthorization', 'requiresSponsorship', 'notes',
]);
const privateFields = new Set(['optIn', 'value']);
const salaryFields = new Set(['min', 'max', 'currency']);
const locationFields = new Set(['location', 'priority']);

function validateKeys(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) fail(422, 'Expected an object.');
  if (Object.keys(value).some(key => !keys.has(key))) fail(400, 'Request contains an unknown or protected field.');
}

function preferencesBody(req, keys) {
  if (!req.is('application/json')) fail(415, 'Content type must be application/json.');
  validateKeys(req.body, keys);
  return req.body;
}

export function preferenceRoutes(store, origin, photos) {
  const router = Router();

  function local(req) {
    if (req.get('Origin') !== origin) fail(403, 'Request origin is not allowed.');
  }

  async function owner(select) {
    const query = store.models.UserProfile.findOne();
    if (select) query.select(select);
    const profile = await query;
    if (!profile) fail(404, 'Profile not found.');
    return profile;
  }

  router.route('/job-preferences')
    .get(async (_req, res) => {
      const profile = await owner();
      const document = await store.models.JobPreferences.findOne({ profileId: profile._id });
      const data = document ? toPublic(document)
        : { desiredJobTitles: [], employmentTypes: [], workModes: [], preferredLocations: [] };
      return send(res, 200, 'Job preferences retrieved.', data, profile.revision);
    })
    .put(async (req, res) => {
      local(req);
      const expected = revision(req);
      const fields = preferencesBody(req, preferences);
      if (fields.salary != null) validateKeys(fields.salary, salaryFields);
      if (Array.isArray(fields.preferredLocations)) {
        for (const row of fields.preferredLocations) validateKeys(row, locationFields);
      }
      const profile = await owner();
      const result = await store.withProfileWrite(profile.publicId, async (ops, version) =>
        ({ document: await ops.updateJobPreferences(fields), version }), { revision: expected });
      return send(res, 200, 'Job preferences saved.', toPublic(result.document), result.version);
    })
    .all(wrongMethod('GET, HEAD, PUT, OPTIONS'));

  router.route('/ethnicity-preference')
    .get(async (req, res) => {
      const referer = req.get('Referer') ?? '';
      if (req.get('Origin') !== origin &&
          !(req.get('Sec-Fetch-Site') === 'same-origin' && referer.startsWith(origin + '/'))) local(req);
      const profile = await owner();
      const document = await store.models.JobPreferences.findOne({ profileId: profile._id })
        .select('+ethnicityPreference');
      return send(res, 200, 'Private preference retrieved.', toPrivatePreference(document), profile.revision);
    })
    .put(async (req, res) => {
      local(req);
      const expected = revision(req);
      const fields = preferencesBody(req, privateFields);
      if (typeof fields.optIn !== 'boolean' || (!fields.optIn && Object.hasOwn(fields, 'value'))) {
        fail(422, 'Explicit opt-in is required to store a private value.');
      }
      const profile = await owner();
      const result = await store.withProfileWrite(profile.publicId, async (ops, version) =>
        ({ document: await ops.setPrivatePreference(fields), version }), { revision: expected });
      return send(res, 200, 'Private preference saved.', toPrivatePreference(result.document), result.version);
    })
    .all(wrongMethod('GET, HEAD, PUT, OPTIONS'));

  if (!photos) return router;

  router.route('/photo')
    .post(async (req, res) => {
      local(req);
      const expected = revision(req);
      const profile = await owner();
      const { bytes, ...metadata } = await parsePhoto(req, res);
      const key = await photos.store(bytes);
      let result;
      try {
        result = await store.withProfileWrite(profile.publicId, async (ops, version) => {
          const previous = ops.photoKey();
          const document = await ops.updateProfile({ photo: { ...metadata, storageKey: key } });
          return { previous, document, version };
        }, { revision: expected });
      } catch (error) {
        if (!error.hasErrorLabel?.('UnknownTransactionCommitResult')) await photos.cleanup(key);
        throw error;
      }
      const removed = await photos.cleanup(result.previous);
      return send(res, 200, removed ? 'Photo saved.' : 'Photo saved. Previous file cleanup is pending.',
        toPublic(result.document).photo, result.version);
    })
    .get(async (_req, res) => {
      const profile = await owner('+photo.storageKey');
      if (!profile.photo?.storageKey) fail(404, 'Photo not found.');
      let bytes;
      try {
        bytes = await photos.read(profile.photo.storageKey);
      } catch (error) {
        if (error.code === 'ENOENT') fail(404, 'Photo file not found.');
        throw error;
      }
      if (bytes.length !== profile.photo.size) fail(500, 'Stored photo is invalid.');
      res.set('ETag', `"${profile.revision}"`);
      res.set('Content-Disposition', 'inline');
      res.set('Content-Type', profile.photo.contentType);
      return res.status(200).send(bytes);
    })
    .delete(async (req, res) => {
      local(req);
      const expected = revision(req);
      const profile = await owner();
      const result = await store.withProfileWrite(profile.publicId, async (ops, version) => {
        const key = ops.photoKey();
        if (!key) fail(404, 'Photo not found.');
        await ops.updateProfile({ photo: null });
        return { key, version };
      }, { revision: expected });
      const removed = await photos.cleanup(result.key);
      return send(res, 200, removed ? 'Photo deleted.' : 'Photo metadata cleared. File cleanup is pending.',
        undefined, result.version);
    })
    .all(wrongMethod('GET, HEAD, POST, DELETE, OPTIONS'));
  return router;
}
