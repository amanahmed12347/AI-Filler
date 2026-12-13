import { schemas } from './schemas.js';

export { projectSchema } from './schemas.js';
export { toPublic, toPrivatePreference } from './serialization.js';

export function registerModels(connection) {
  return Object.fromEntries(Object.entries(schemas).map(([name, schema]) => [
    name, connection.models[name] ?? connection.model(name, schema),
  ]));
}

export async function initializeModels(models) {
  await Promise.all(Object.values(models).map(async model => {
    await model.createCollection();
    await model.createIndexes();
  }));
}
