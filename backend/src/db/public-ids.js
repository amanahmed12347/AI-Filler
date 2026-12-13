import { schemas } from '../models/schemas.js';

const names = new Set([...Object.keys(schemas), 'Project']);
const maximum = Number.MAX_SAFE_INTEGER;

export function assertPublicId(id) {
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new TypeError('Public ID must be a positive safe integer.');
  }
}

export async function initializeSequences(connection) {
  const collection = connection.db.collection('public_id_sequences');
  await Promise.all([...names].map(async name => {
    try {
      await collection.updateOne({ _id: name }, { $setOnInsert: { value: 0 } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000 || !(await collection.findOne({ _id: name }))) throw error;
    }
  }));
}

export async function allocatePublicId(connection, name) {
  if (!names.has(name)) throw new TypeError('Unknown public ID sequence.');
  const counter = await connection.db.collection('public_id_sequences').findOneAndUpdate(
    { _id: name, value: { $gte: 0, $lt: maximum } },
    { $inc: { value: 1 } },
    { returnDocument: 'after' },
  );
  if (!counter) throw new RangeError('Public ID sequence is unavailable or exhausted.');
  assertPublicId(counter.value);
  return counter.value;
}
