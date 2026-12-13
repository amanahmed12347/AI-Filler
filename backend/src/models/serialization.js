const internalKeys = new Set([
  '_id', '__v', 'profileId', 'singletonKey', 'storageKey', 'ethnicityPreference',
]);

function projectValue(value) {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(projectValue);
  if (value && typeof value === 'object') {
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (!internalKeys.has(key) && item !== undefined) {
        result[key === 'publicId' ? 'id' : key] = projectValue(item);
      }
    }
    return result;
  }
  return value;
}

export function serializeDocument(_document, value) {
  return projectValue(value);
}

export function toPublic(document) {
  return document?.toObject() ?? null;
}

// Call only after the application authorizes access to the private preference.
export function toPrivatePreference(preferences) {
  const preference = preferences?.ethnicityPreference;
  const result = { optIn: preference?.optIn === true };
  if (result.optIn && preference.value !== undefined) result.value = preference.value;
  if (preference?.updatedAt) result.updatedAt = preference.updatedAt.toISOString();
  return result;
}
