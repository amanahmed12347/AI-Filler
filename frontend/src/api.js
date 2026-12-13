const messages = {
  412: 'This record changed since you opened it. Reload the saved version before trying again.',
  429: 'The service is busy or rate limited. Try again shortly.',
  502: 'The provider returned an unusable response. No changes were applied.',
  504: 'The request timed out. Try again.',
};

export async function api(path, { method = 'GET', body, revision, signal, binary, privateRead } = {}) {
  const headers = {};
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json';
  if (revision != null) headers['If-Match'] = '"' + revision + '"';
  let response;
  try {
    response = await fetch('/api' + path, {
      method, signal, cache: 'no-store', headers,
      body: body === undefined || multipart ? body : JSON.stringify(body),
      ...(privateRead ? { referrerPolicy: 'same-origin' } : {}),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('The local backend could not be reached. Check that it is running.');
  }
  if (binary && response.ok) return { data: await response.blob() };
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) {
    const message = messages[response.status] ??
      (response.status >= 500 && response.status !== 503 ? 'The local service could not complete the request.'
        : payload?.message ?? 'The backend returned an unexpected response.');
    throw Object.assign(new Error(message), { status: response.status, fields: payload?.data?.fields ?? [] });
  }
  const tag = response.headers.get('ETag');
  const current = /^"\d+"$/.test(tag ?? '') ? Number(tag.slice(1, -1)) : payload.data?.revision;
  return { data: payload.data, message: payload.message, revision: current };
}

export function uploadBody(field, file) {
  const body = new FormData();
  body.append(field, file);
  return body;
}
