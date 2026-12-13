import { Router } from 'express';
import { pipeline } from 'node:stream/promises';
import { mountExtractionRoutes } from './extraction/routes.js';
import { toPublic } from '../../models/index.js';
import { initializeManagedFiles } from '../../storage/managed-files.js';
import { fail, id, send, wrongMethod } from '../profile/routes.js';
import { maxResumeBytes, parseResume } from './format.js';

export function initializeResumes(config, store) {
  const isReferenced = async key => Boolean(await store.models.Resume.exists({ storageKey: key }));
  return initializeManagedFiles(config, 'resumes', isReferenced, maxResumeBytes);
}

export function resumeRoutes(store, origin, files, ai) {
  const router = Router();

  function mutate(req) {
    if (req.get('Origin') !== origin) fail(403, 'Request origin is not allowed.');
  }

  async function owner() {
    const profile = await store.models.UserProfile.findOne();
    if (!profile) fail(404, 'Profile not found.');
    return profile;
  }

  router.route('/')
    .get(async (_req, res) => {
      const profile = await owner();
      const resumes = await store.listOwned('Resume', profile.publicId);
      return send(res, 200, 'Resumes retrieved.', resumes.map(toPublic), profile.revision);
    })
    .post(async (req, res) => {
      mutate(req);
      const profile = await owner();
      const { bytes, ...metadata } = await parseResume(req, res);
      const key = await files.store(bytes);
      let result;
      try {
        result = await store.withProfileWrite(profile.publicId, async (ops, version) => {
          const existing = await ops.listResumes();
          const record = await ops.create('Resume', { ...metadata, storageKey: key, isPrimary: existing.length === 0 });
          return { record, version };
        });
      } catch (error) {
        if (!error.hasErrorLabel?.('UnknownTransactionCommitResult')) await files.cleanup(key);
        throw error;
      }
      return send(res, 201, 'Resume uploaded.', toPublic(result.record), result.version);
    })
    .all(wrongMethod('GET, HEAD, POST, OPTIONS'));

  router.route('/:id/download')
    .get(async (req, res) => {
      const publicId = id(req);
      const profile = await owner();
      const record = await store.models.Resume.findOne({ profileId: profile._id, publicId }).select('+storageKey');
      if (!record) fail(404, 'Resume not found.');
      let opened;
      try {
        opened = await files.openRead(record.storageKey);
      } catch (error) {
        if (error.code === 'ENOENT') fail(404, 'Resume file not found.');
        throw error;
      }
      const { handle, size } = opened;
      try {
        if (size !== record.sizeBytes) fail(500, 'Stored resume is invalid.');
        res.attachment(record.originalFilename);
        res.set('Content-Type', record.contentType);
        res.set('Content-Length', String(size));
        res.set('ETag', `"${profile.revision}"`);
        if (req.method === 'HEAD') return res.status(200).end();
        await pipeline(handle.createReadStream({ autoClose: false, end: size - 1 }), res);
      } finally {
        await handle.close();
      }
    })
    .all(wrongMethod('GET, HEAD, OPTIONS'));

  router.route('/:id/primary')
    .put(async (req, res) => {
      mutate(req);
      const publicId = id(req);
      const profile = await owner();
      const result = await store.withProfileWrite(profile.publicId, async (ops, version) => {
        const resumes = await ops.listResumes();
        const target = resumes.find(resume => resume.publicId === publicId);
        if (!target) fail(404, 'Resume not found.');
        if (target.isPrimary) return { record: target, version };
        const previous = resumes.find(resume => resume.isPrimary);
        if (previous) await ops.update('Resume', previous.publicId, { isPrimary: false });
        return { record: await ops.update('Resume', publicId, { isPrimary: true }), version };
      });
      return send(res, 200, 'Primary resume selected.', toPublic(result.record), result.version);
    })
    .all(wrongMethod('PUT, OPTIONS'));

  router.route('/:id')
    .delete(async (req, res) => {
      mutate(req);
      const publicId = id(req);
      const profile = await owner();
      const result = await store.withProfileWrite(profile.publicId, async (ops, version) => {
        const resumes = await ops.listResumes();
        const removed = resumes.find(resume => resume.publicId === publicId);
        if (!removed) fail(404, 'Resume not found.');
        await ops.remove('Resume', publicId);
        if (removed.isPrimary) {
          const next = resumes.find(resume => resume.publicId !== publicId);
          if (next) await ops.update('Resume', next.publicId, { isPrimary: true });
        }
        return { key: removed.storageKey, version };
      });
      const cleaned = await files.cleanup(result.key);
      return send(res, 200, cleaned ? 'Resume deleted.' : 'Resume metadata deleted. File cleanup is pending.',
        { id: publicId }, result.version);
    })
    .all(wrongMethod('DELETE, OPTIONS'));

  mountExtractionRoutes(router, store, origin, files, ai);
  return router;
}
