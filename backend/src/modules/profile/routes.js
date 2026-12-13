import { createHash } from 'node:crypto';
import { Router } from 'express';
import { respond } from '../../utils/response.js';
import { toPublic } from '../../models/index.js';

const sections = { education: 'Education', experience: 'WorkExperience', skills: 'Skill', certifications: 'Certification' };
const reserved = new Set(['job-preferences', 'ethnicity-preference', 'photo']);
const allowed = {
  UserProfile: 'fullName firstName middleName lastName email phone currentLocation address dateOfBirth professionalHeadline currentRole yearsOfExperience employmentStatus professionalSummary educationSummary skillSummary githubUrl linkedinUrl portfolioUrl otherLinks projects',
  Education: 'institution qualificationLevel degree specialization board location startDate endDate graduationYear grade isCurrent coursework',
  WorkExperience: 'company jobTitle employmentType location startDate endDate isCurrent responsibilities achievements technologies',
  Skill: 'name category proficiency yearsOfExperience',
  Certification: 'name issuer issueDate expiryDate credentialId credentialUrl',
  address: 'line1 line2 city region postalCode country',
  otherLinks: 'label url',
  projects: 'id name description technologies githubUrl liveUrl',
};
const fieldSets = Object.fromEntries(Object.entries(allowed).map(([name, keys]) => [name, new Set(keys.split(' '))]));

export function fail(status, message) {
  throw Object.assign(new Error(message), { profileStatus: status });
}

function validateKeys(object, kind) {
  for (const [key, value] of Object.entries(object)) {
    if (!fieldSets[kind].has(key)) fail(400, 'Request contains an unknown or protected field.');
    if (kind === 'projects' && key === 'id' && (!Number.isSafeInteger(value) || value < 1)) {
      fail(400, 'Invalid project ID.');
    }
    if (kind !== 'UserProfile' || !['address', 'otherLinks', 'projects'].includes(key)) continue;
    for (const nested of Array.isArray(value) ? value : [value]) {
      if (nested && Object.getPrototypeOf(nested) === Object.prototype) validateKeys(nested, key);
    }
  }
}

function body(req, kind) {
  if (!req.is('application/json')) fail(415, 'Content type must be application/json.');
  if (!req.body || Object.getPrototypeOf(req.body) !== Object.prototype) fail(400, 'Expected a JSON object.');
  validateKeys(req.body, kind);
  const { projects } = req.body;
  if (projects !== undefined && (!Array.isArray(projects) || projects.length > 50 ||
      projects.some(item => !item || Object.getPrototypeOf(item) !== Object.prototype))) {
    fail(422, 'Expected at most 50 project objects.');
  }
  return req.body;
}

export function id(req) {
  const value = req.params.id;
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) fail(400, 'Invalid public ID.');
  return Number(value);
}

export function revision(req) {
  const value = req.get('If-Match');
  if (value === undefined) fail(428, 'If-Match is required.');
  if (!/^"(0|[1-9]\d*)"$/.test(value) || !Number.isSafeInteger(Number(value.slice(1, -1)))) {
    fail(400, 'If-Match must contain a quoted revision.');
  }
  return Number(value.slice(1, -1));
}

export function send(res, status, message, data, version) {
  res.set('ETag', `"${version}"`);
  return respond(res, status, message, data);
}

export function wrongMethod(allow) {
  return (_req, res) => {
    res.set('Allow', allow);
    return respond(res, 405, 'Method not allowed.');
  };
}

export function profileRoutes(store, origin, photos, resumes) {
  const router = Router();
  function write(handler) {
    return (req, res, next) => {
      if (req.get('Origin') !== origin) fail(403, 'Request origin is not allowed.');
      return handler(req, res, next);
    };
  }

  async function owner() {
    const profile = await store.models.UserProfile.findOne();
    if (!profile) fail(404, 'Profile not found.');
    return profile;
  }

  router.route('/')
    .get(async (req, res) => {
      if (req.query.projection === 'availability' && Object.keys(req.query).length === 1) {
        const owner = await store.models.UserProfile.findOne().select('publicId revision').lean();
        if (owner) {
          const stamp = createHash('sha256').update(owner._id.toString() + ':' + owner.revision).digest('hex');
          res.set('ETag', '"' + stamp + '"');
        }
        return respond(res, 200, 'Profile availability checked.', { available: Boolean(owner) });
      }
      if (req.query.projection === 'extension') fail(403, 'Projection is not allowed.');
      if (Object.keys(req.query).length) fail(400, 'Unexpected query parameter.');
      const profile = await owner();
      return send(res, 200, 'Profile retrieved.', toPublic(profile), profile.revision);
    })
    .post(write(async (req, res) => {
      const profile = await store.createProfile(body(req, 'UserProfile'));
      return send(res, 201, 'Profile created.', toPublic(profile), profile.revision);
    }))
    .all(wrongMethod('GET, HEAD, POST, OPTIONS'));

  for (const [path, kind] of Object.entries(sections)) {
    router.route('/' + path)
      .get(async (_req, res) => {
        const profile = await owner();
        const records = await store.listOwned(kind, profile.publicId);
        return send(res, 200, 'Records retrieved.', records.map(toPublic), profile.revision);
      })
      .post(write(async (req, res) => {
        const fields = body(req, kind);
        const profile = await owner();
        const result = await store.withProfileWrite(profile.publicId, async (ops, version) =>
          ({ record: await ops.create(kind, fields), version }));
        return send(res, 201, 'Record created.', toPublic(result.record), result.version);
      }))
      .all(wrongMethod('GET, HEAD, POST, OPTIONS'));

    router.route('/' + path + '/:id')
      .put(write(async (req, res) => {
        const recordId = id(req);
        const expected = revision(req);
        const fields = body(req, kind);
        const profile = await owner();
        const result = await store.withProfileWrite(profile.publicId, async (ops, version) =>
          ({ record: await ops.update(kind, recordId, fields), version }), { revision: expected });
        return send(res, 200, 'Record updated.', toPublic(result.record), result.version);
      }))
      .delete(write(async (req, res) => {
        const recordId = id(req);
        const expected = revision(req);
        const profile = await owner();
        const version = await store.withProfileWrite(profile.publicId, async (ops, nextRevision) => {
          await ops.remove(kind, recordId);
          return nextRevision;
        }, { revision: expected });
        return send(res, 200, 'Record deleted.', { id: recordId }, version);
      }))
      .all(wrongMethod('PUT, DELETE, OPTIONS'));
  }

  router.route('/:id')
    .put((req, res, next) => reserved.has(req.params.id) ? next() : write(async () => {
      const profileId = id(req);
      const expected = revision(req);
      const fields = body(req, 'UserProfile');
      const profile = await store.withProfileWrite(profileId, ops => ops.updateProfile(fields), { revision: expected });
      return send(res, 200, 'Profile updated.', toPublic(profile), profile.revision);
    })(req, res, next))
    .delete((req, res, next) => reserved.has(req.params.id) ? next() : write(async () => {
      const profileId = id(req);
      const expected = revision(req);
      const result = await store.withProfileWrite(profileId, async (ops, version) => {
        const photoKey = ops.photoKey();
        const resumeKeys = resumes ? (await ops.listResumes()).map(row => row.storageKey) : [];
        await ops.deleteProfileMetadata();
        return { version, photoKey, resumeKeys };
      }, { revision: expected });
      const cleanup = await Promise.all([
        photos?.cleanup(result.photoKey),
        ...result.resumeKeys.map(key => resumes.cleanup(key)),
      ]);
      const cleaned = !cleanup.includes(false);
      const message = cleaned ? 'Profile and related database records deleted.'
        : 'Profile and related database records deleted. Private file cleanup is pending.';
      return send(res, 200, message, { id: profileId }, result.version);
    })(req, res, next))
    .all((req, res, next) => /^\d+$/.test(req.params.id)
      ? wrongMethod('PUT, DELETE, OPTIONS')(req, res) : next());
  return router;
}

export function profileError(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error.profileStatus) return respond(res, error.profileStatus, error.message);
  if (error.code === 'RECORD_NOT_FOUND') return respond(res, 404, 'Record not found.');
  if (error.code === 'REVISION_CONFLICT') return respond(res, 412, 'Profile revision is stale.');
  if (error.code === 11000) return respond(res, 409, 'Record already exists or conflicts with saved data.');
  if (error.name === 'ValidationError' || error.name === 'StrictModeError') {
    const fields = Object.keys(error.errors ?? {}).map(path => ({ path, code: 'INVALID_VALUE' }));
    return respond(res, 422, 'Record validation failed.', { fields });
  }
  if (error instanceof TypeError && error.message === 'Invalid or repeated project ID.') {
    return respond(res, 422, 'Invalid or repeated project ID.', {
      fields: [{ path: 'projects', code: 'INVALID_PROJECT_ID' }],
    });
  }
  return next(error);
}
