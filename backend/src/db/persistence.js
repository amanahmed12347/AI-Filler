import { initializeModels, registerModels } from '../models/index.js';
import { comparisonKey } from '../models/fields.js';
import { allocatePublicId, assertPublicId, initializeSequences } from './public-ids.js';
import { inTransaction } from './transactions.js';

const ownedKinds = ['Education', 'WorkExperience', 'Skill', 'Certification', 'JobPreferences', 'Resume'];
const managedFields = new Set([
  '_id', '__v', 'id', 'publicId', 'profileId', 'singletonKey', 'revision', 'createdAt', 'updatedAt',
]);

function inputFields(input, extra = []) {
  if (!input || Object.getPrototypeOf(input) !== Object.prototype) {
    throw new TypeError('Expected a plain object.');
  }
  for (const key of Object.keys(input)) {
    if (managedFields.has(key) || extra.includes(key) || /[.$]/.test(key) ||
        ['__proto__', 'constructor', 'prototype'].includes(key) || input[key] === undefined) {
      throw new TypeError('Invalid or managed field.');
    }
  }
  return input;
}

function missingRecord() {
  return Object.assign(new Error('Record does not exist.'), { code: 'RECORD_NOT_FOUND' });
}

function ownedModel(models, name) {
  if (!ownedKinds.includes(name)) throw new TypeError('Unknown related model.');
  return models[name];
}

async function replaceProjects(connection, current, replacements) {
  if (!Array.isArray(replacements) || replacements.length > 50) {
    throw new TypeError('Projects must be an array with at most 50 entries.');
  }
  const existingIds = new Set(current.map(project => project.publicId));
  const used = new Set();
  const result = [];
  for (const item of replacements) {
    if (!item || Object.getPrototypeOf(item) !== Object.prototype) {
      throw new TypeError('Expected a project object.');
    }
    const { id, ...fields } = item;
    inputFields(fields);
    if (Object.hasOwn(item, 'id')) {
      assertPublicId(id);
      if (!existingIds.has(id) || used.has(id)) throw new TypeError('Invalid or repeated project ID.');
      used.add(id);
    }
    const publicId = id ?? await allocatePublicId(connection, 'Project');
    result.push({ ...fields, publicId });
  }
  return result;
}

export async function createPersistence(connection) {
  const models = registerModels(connection);
  await initializeModels(models);
  await initializeSequences(connection);

  async function createProfile(input) {
    const { projects, ...fields } = inputFields(input);
    const publicId = await allocatePublicId(connection, 'UserProfile');
    const initialProjects = projects === undefined ? [] : await replaceProjects(connection, [], projects);
    return new models.UserProfile({ ...fields, publicId, projects: initialProjects }).save();
  }

  async function listOwned(name, profilePublicId) {
    assertPublicId(profilePublicId);
    const Model = ownedModel(models, name);
    const owner = await models.UserProfile.findOne({ publicId: profilePublicId }).select('_id');
    if (!owner) throw missingRecord();
    const order = name === 'Resume' ? { uploadedAt: -1, publicId: -1 } : { publicId: 1 };
    return Model.find({ profileId: owner._id }).sort(order);
  }

  async function skillCandidates(profilePublicId, name) {
    if (typeof name !== 'string' || !name.trim()) throw new TypeError('Expected a skill name.');
    const key = comparisonKey(name);
    return (await listOwned('Skill', profilePublicId)).filter(skill => comparisonKey(skill.name) === key);
  }

  async function withProfileWrite(profilePublicId, work, { revision } = {}) {
    assertPublicId(profilePublicId);
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) {
      throw new TypeError('Invalid revision.');
    }
    return inTransaction(connection, async session => {
      const revisionFilter = { $lt: Number.MAX_SAFE_INTEGER };
      if (revision !== undefined) revisionFilter.$eq = revision;
      const profile = await models.UserProfile.findOneAndUpdate(
        { publicId: profilePublicId, revision: revisionFilter },
        { $inc: { revision: 1 }, $currentDate: { updatedAt: true } },
        { returnDocument: 'after', session, timestamps: false },
      ).select('+photo.storageKey');
      if (!profile) {
        if (!(await models.UserProfile.exists({ publicId: profilePublicId }).session(session))) {
          throw missingRecord();
        }
        throw Object.assign(new Error('Profile revision is stale or exhausted.'), { code: 'REVISION_CONFLICT' });
      }

      let active = true;
      function requireActive() {
        if (!active) throw new Error('Profile write is closed.');
      }

      async function findOwned(name, id, privateSelection) {
        requireActive();
        assertPublicId(id);
        const query = ownedModel(models, name).findOne({ profileId: profile._id, publicId: id }).session(session);
        if (privateSelection) query.select(privateSelection);
        const document = await query;
        if (!document) throw missingRecord();
        return document;
      }

      try {
        return await work({
          async updateProfile(input) {
            requireActive();
            const { projects, ...fields } = inputFields(input);
            profile.set(fields);
            if (projects !== undefined) {
              profile.projects = await replaceProjects(connection, profile.projects, projects);
            }
            return profile.save({ session });
          },
          async create(name, input) {
            requireActive();
            const Model = ownedModel(models, name);
            const fields = inputFields(input, ['ethnicityPreference']);
            const publicId = await allocatePublicId(connection, name);
            return new Model({ ...fields, profileId: profile._id, publicId }).save({ session });
          },
          async update(name, id, input) {
            const immutable = name === 'Resume' ? ['uploadedAt', 'storageKey'] : [];
            const fields = inputFields(input, ['ethnicityPreference', ...immutable]);
            const selection = name === 'Resume' ? '+storageKey' : undefined;
            const document = await findOwned(name, id, selection);
            document.set(fields);
            return document.save({ session });
          },
          async listResumes() {
            requireActive();
            return models.Resume.find({ profileId: profile._id })
              .select('+storageKey').sort({ uploadedAt: -1, publicId: -1 }).session(session);
          },
          photoKey() {
            requireActive();
            return profile.photo?.storageKey;
          },
          async updateJobPreferences(input) {
            requireActive();
            const fields = inputFields(input, ['ethnicityPreference']);
            let document = await models.JobPreferences.findOne({ profileId: profile._id }).session(session);
            if (!document) {
              const publicId = await allocatePublicId(connection, 'JobPreferences');
              document = new models.JobPreferences({ profileId: profile._id, publicId });
            }
            const { salary, ...rest } = fields;
            document.set(rest);
            if (Object.hasOwn(fields, 'salary')) {
              document.salary = salary === null ? null : { ...document.salary?.toObject(), ...salary };
            }
            return document.save({ session });
          },
          async setPrivatePreference(input) {
            requireActive();
            const fields = inputFields(input);
            if (typeof fields.optIn !== 'boolean' || Object.keys(fields).some(key => !['optIn', 'value'].includes(key))) {
              throw new TypeError('Explicit private preference consent is required.');
            }
            if (!fields.optIn && Object.hasOwn(fields, 'value')) {
              throw new TypeError('Opt-in is required to set a private preference value.');
            }
            let document = await models.JobPreferences.findOne({ profileId: profile._id }).session(session)
              .select('+ethnicityPreference');
            if (!document) {
              const publicId = await allocatePublicId(connection, 'JobPreferences');
              document = new models.JobPreferences({ profileId: profile._id, publicId });
            }
            const value = fields.optIn
              ? Object.hasOwn(fields, 'value') ? fields.value : document.ethnicityPreference?.value
              : undefined;
            document.ethnicityPreference = { optIn: fields.optIn, value, updatedAt: new Date() };
            return document.save({ session });
          },
          async remove(name, id) {
            const document = await findOwned(name, id);
            await document.deleteOne({ session });
          },
          async deleteProfileMetadata() {
            requireActive();
            for (const name of ownedKinds) {
              await models[name].deleteMany({ profileId: profile._id }, { session });
            }
            await profile.deleteOne({ session });
            active = false;
          },
        }, profile.revision);
      } finally {
        active = false;
      }
    });
  }

  return { models, createProfile, listOwned, skillCandidates, withProfileWrite };
}
