const base = 'http://127.0.0.1:8082/api';
const paths = { database: '/ready', profile: '/profile?projection=availability', autofill: '/autofill/health', assistant: '/agent/health' };

export async function readStatus(kind, transport = fetch, timeout = 4000, details = false) {
  if (!Object.hasOwn(paths, kind)) throw new Error('Unsupported status request.');
  const signal = AbortSignal.timeout(timeout);
  let response;
  try {
    response = await transport(base + paths[kind], { signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
  } catch {
    throw new Error(signal.aborted ? 'Local request timed out.' : 'Local backend unavailable. Start AI Filler and retry.');
  }
  const payload = await response.json().catch(() => null);
  const data = payload?.data;
  if (kind === 'database' && response.status === 503 && data?.database === 'unavailable') return 'Unavailable';
  if (response.ok && payload?.success === true) {
    if (kind === 'database' && data?.database === 'ready') return 'Ready';
    if (kind === 'profile' && typeof data?.available === 'boolean') {
      if (details) return data.available ? response.headers.get('ETag') : null;
      return data.available ? 'Available' : 'Missing';
    }
    const configuration = { configured: 'Configured locally', missing: 'Not configured', invalid: 'Invalid configuration' };
    if (['autofill', 'assistant'].includes(kind) && Object.hasOwn(configuration, data?.configuration)) {
      if (details) return { configuration: data.configuration, provider: data.provider ?? null, model: data.model ?? null, ...(data.priority ? { priority: data.priority } : {}) };
      return configuration[data.configuration];
    }
  }
  throw new Error('Unexpected local backend response. Check the backend version.');
}

export async function connection() {
  const database = await readStatus('database');
  if (database !== 'Ready') return { database };
  const [profile, autofill, assistant] = await Promise.all(['profile', 'autofill', 'assistant'].map(kind => readStatus(kind)));
  return { database, profile, autofill, assistant };
}
