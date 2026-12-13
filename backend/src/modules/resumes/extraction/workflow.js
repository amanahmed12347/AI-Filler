import { createHash, randomBytes } from 'node:crypto';
import { AiError } from '../../../ai/errors.js';
import { toPublic } from '../../../models/index.js';
import { fail } from '../../profile/routes.js';
import { docxMime, pdfMime } from '../format.js';
import { approvedChanges, extractionPrompt, modelsBySection, parseDraft, snapshotRecords, validateKeys } from './draft.js';
import { extractDocument, textLimit } from './text.js';

const tokenPattern = /^[a-f0-9]{48}$/;
const tenMinutes = 10 * 60 * 1000;

function createCache() {
  const entries = new Map();
  function remove(token) {
    clearTimeout(entries.get(token)?.timer);
    entries.delete(token);
  }
  return {
    create(value, ttl) {
      if (entries.size >= 64) fail(429, 'Too many pending resume processing requests.');
      const token = randomBytes(24).toString('hex');
      const expiresAt = Date.now() + ttl;
      const timer = setTimeout(() => remove(token), ttl);
      timer.unref();
      entries.set(token, { ...value, expiresAt, timer });
      return { token, expiresAt: new Date(expiresAt).toISOString() };
    },
    get(token, type, context) {
      if (typeof token !== 'string' || !tokenPattern.test(token)) fail(400, 'Invalid resume processing token.');
      const entry = entries.get(token);
      if (!entry || entry.expiresAt <= Date.now() || entry.type !== type ||
          entry.resumeId !== context.resume.publicId || entry.storageKey !== context.resume.storageKey ||
          entry.profileId !== context.profile.publicId) {
        fail(409, 'Resume processing token is expired, used or unrelated.');
      }
      return entry;
    },
    remove,
  };
}

function permittedText(preview, edited) {
  if (edited === undefined) return preview;
  if (typeof edited !== 'string' || !edited.trim() || edited.length > textLimit * 2) {
    fail(422, 'Permitted text must contain a nonempty subset of the preview.');
  }
  const characters = [...edited];
  if (characters.length > textLimit) fail(422, 'Permitted text exceeds the preview limit.');
  let index = 0;
  for (const char of preview) {
    if (char === characters[index]) index++;
    if (index === characters.length) return edited;
  }
  fail(422, 'Permitted text may remove characters from the preview but may not add or reorder them.');
}

function fingerprint(input, revision) {
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
    }
    return value;
  }
  return createHash('sha256').update(JSON.stringify(canonical({ input, revision }))).digest('hex');
}

export function createResumeWorkflow(store, files, ai) {
  const previews = createCache();
  const drafts = createCache();
  let runningProviders = 0;

  async function context(resumeId) {
    const profile = await store.models.UserProfile.findOne();
    if (!profile) fail(404, 'Profile not found.');
    const resume = await store.models.Resume.findOne({ publicId: resumeId, profileId: profile._id }).select('+storageKey');
    if (!resume) fail(404, 'Resume not found.');
    return { profile, resume };
  }

  function ownedEntry(type, current) {
    return {
      type, profileId: current.profile.publicId, resumeId: current.resume.publicId,
      storageKey: current.resume.storageKey, revision: current.profile.revision,
    };
  }

  async function preview(current, signal) {
    const { resume, profile } = current;
    if (![pdfMime, docxMime].includes(resume.contentType)) fail(415, 'Unsupported resume format.');
    let bytes;
    try {
      bytes = await files.read(resume.storageKey);
    } catch (error) {
      if (error.code === 'ENOENT') fail(404, 'Resume file not found.');
      throw error;
    }
    if (bytes.length !== resume.sizeBytes) fail(422, 'Stored resume is invalid.');
    const { text, warnings } = await extractDocument(bytes, resume.contentType, signal);
    const { provider = null, model = null, state } = ai.readiness();
    const { token, expiresAt } = previews.create({
      ...ownedEntry('preview', current), provider, model, text, warnings,
    }, tenMinutes);
    return {
      resumeId: resume.publicId, revision: profile.revision,
      mode: 'preview', previewToken: token, expiresAt, provider, model, configuration: state,
      text, warnings, consentRequired: true, textLimit,
    };
  }

  async function generate(current, input, signal) {
    if (input.consent !== true) fail(403, 'Explicit processing consent is required.');
    const readiness = ai.readiness();
    if (readiness.state !== 'configured') throw new AiError('AI_CONFIGURATION');
    const approved = previews.get(input.previewToken, 'preview', current);
    if (current.profile.revision !== approved.revision) fail(412, 'Profile revision is stale.');
    if (readiness.provider !== approved.provider || readiness.model !== approved.model) {
      fail(409, 'Provider configuration changed. Preview the resume again.');
    }
    const text = permittedText(approved.text, input.permittedText);
    if (runningProviders >= 2) fail(429, 'Resume extraction is busy.');
    const { handle } = await files.openRead(current.resume.storageKey).catch(error => {
      if (error.code === 'ENOENT') fail(404, 'Resume file not found.');
      throw error;
    });
    await handle.close();
    // Recheck after asynchronous file validation so two requests cannot consume one preview.
    previews.get(input.previewToken, 'preview', current);
    if (runningProviders >= 2) fail(429, 'Resume extraction is busy.');
    if (signal?.aborted) throw new AiError('AI_CANCELLED');
    previews.remove(input.previewToken);
    runningProviders++;
    let generated;
    try {
      generated = await ai.generate({ ...extractionPrompt(text), signal,
        authorization: { consent: true, provider: approved.provider, model: approved.model } });
    } finally {
      runningProviders--;
    }
    const refreshed = await context(current.resume.publicId);
    if (refreshed.profile.publicId !== approved.profileId ||
        refreshed.resume.storageKey !== approved.storageKey || refreshed.profile.revision !== approved.revision) {
      fail(412, 'Profile revision changed during extraction.');
    }
    const records = await snapshotRecords(store, refreshed.profile);
    const { extracted, warnings } = await parseDraft(generated.json, text, store, refreshed.profile, records);
    const { token, expiresAt } = drafts.create({ ...ownedEntry('draft', refreshed), extracted }, 3 * tenMinutes);
    return {
      resumeId: refreshed.resume.publicId, revision: refreshed.profile.revision,
      draftToken: token, expiresAt, extracted, warnings: [...new Set([...approved.warnings, ...warnings])],
    };
  }

  return {
    async parse(resumeId, input, signal) {
      const mode = input?.mode;
      if (mode === 'preview') {
        validateKeys(input, ['mode'], 400);
        return preview(await context(resumeId), signal);
      }
      if (mode !== 'generate') fail(400, 'Choose preview or generate mode.');
      validateKeys(input, ['mode', 'previewToken', 'consent', 'permittedText'], 400);
      return generate(await context(resumeId), input, signal);
    },
    async apply(resumeId, input, revision) {
      validateKeys(input, ['draftToken', 'approve', 'approvals', 'autoFillEmptyBasics', 'rejectedIds'], 400);
      if (input.approve !== true) fail(403, 'Explicit import approval is required.');
      const { approvals = [], autoFillEmptyBasics = false, rejectedIds = [] } = input;
      if (!Array.isArray(approvals) || approvals.length > 120 || !Array.isArray(rejectedIds) ||
          rejectedIds.length > 120 || typeof autoFillEmptyBasics !== 'boolean' ||
          (!approvals.length && !autoFillEmptyBasics)) fail(422, 'Select resume data to import.');
      const current = await context(resumeId);
      const draft = drafts.get(input.draftToken, 'draft', current);
      const receiptKey = fingerprint(input, revision);
      if (draft.receipt) {
        if (draft.receiptKey !== receiptKey) fail(409, 'Draft was already applied with another selection.');
        return draft.receipt;
      }
      if (draft.busy) fail(409, 'Draft import is already in progress.');
      if (current.profile.revision !== revision || draft.revision !== revision) fail(412, 'Profile revision is stale.');
      const candidateIds = new Set(Object.values(draft.extracted).flatMap(rows => rows.map(row => row.id)));
      if (new Set(rejectedIds).size !== rejectedIds.length || rejectedIds.some(id => !candidateIds.has(id)) ||
          approvals.some(row => rejectedIds.includes(row?.id))) fail(400, 'Invalid rejected candidate selection.');
      const ignored = new Set(rejectedIds);
      draft.busy = true;
      try {
        const records = await snapshotRecords(store, current.profile);
        const selected = {
          extracted: Object.fromEntries(Object.entries(draft.extracted)
            .map(([section, rows]) => [section, rows.filter(row => !ignored.has(row.id))])),
        };
        const { basics, grouped, duplicatesSkipped } = await approvedChanges(
          store, current.profile, selected, approvals, autoFillEmptyBasics, records,
        );
        if (grouped.projects.length) {
          const existing = toPublic(current.profile).projects;
          if (existing.length + grouped.projects.length > 50) fail(422, 'Approved projects exceed the profile limit.');
          basics.projects = [...existing, ...grouped.projects];
        }
        const counts = {
          basic: Object.keys(basics).filter(key => key !== 'projects').length,
          ...Object.fromEntries(Object.entries(grouped).map(([section, rows]) => [section, rows.length])),
        };
        let version = revision;
        if (Object.values(counts).some(Boolean)) {
          version = await store.withProfileWrite(current.profile.publicId, async (ops, nextRevision) => {
            if (!(await ops.listResumes()).some(row => row.publicId === resumeId &&
                row.storageKey === current.resume.storageKey)) fail(404, 'Resume not found.');
            if (Object.keys(basics).length) await ops.updateProfile(basics);
            for (const [section, model] of Object.entries(modelsBySection)) {
              for (const record of grouped[section]) await ops.create(model, record);
            }
            return nextRevision;
          }, { revision });
        }
        const receipt = { resumeId, revision: version, imported: counts, duplicatesSkipped };
        draft.receipt = receipt;
        draft.receiptKey = receiptKey;
        delete draft.extracted;
        return receipt;
      } finally {
        draft.busy = false;
      }
    },
  };
}
