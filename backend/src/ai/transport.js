import { AiError } from './errors.js';

async function readJson(response, limit, signal) {
  if (!response.body) return undefined;
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  const decoder = new TextDecoder('utf-8', { fatal: true });
  signal.addEventListener('abort', cancel, { once: true });
  let bytes = 0;
  let output = '';
  let finished = false;
  try {
    if (signal.aborted) throw signal.reason;
    if (Number(response.headers.get('content-length')) > limit) throw new AiError('AI_RESPONSE_TOO_LARGE');
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        finished = true;
        return JSON.parse(output + decoder.decode());
      }
      bytes += value.byteLength;
      if (bytes > limit) throw new AiError('AI_RESPONSE_TOO_LARGE');
      output += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    if (!finished) cancel();
    reader.releaseLock();
  }
}

export async function postJson(transport, url, headers, body, signal, limit) {
  if (signal.aborted) throw signal.reason;
  let response;
  try {
    response = await transport(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body), signal, redirect: 'error',
    });
  } catch {
    throw new AiError('AI_NETWORK');
  }
  if (!response || typeof response.ok !== 'boolean' || !Number.isInteger(response.status)) {
    throw new AiError('AI_RESPONSE_INVALID');
  }
  let data;
  try {
    data = await readJson(response, limit, signal);
  } catch (error) {
    if (response.ok) throw error instanceof AiError ? error : new AiError('AI_RESPONSE_INVALID');
    // Preserve the safe HTTP status when upstream error details are unreadable.
  }
  if (response.ok && (!data || typeof data !== 'object' || Array.isArray(data))) {
    throw new AiError('AI_RESPONSE_INVALID');
  }
  return { status: response.status, ok: response.ok, data, headers: response.headers };
}

export async function withDeadline(timeoutMs, signal, task) {
  if (signal?.aborted) throw new AiError('AI_CANCELLED');
  const controller = new AbortController();
  const operation = new Promise((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
  });
  const cancel = () => controller.abort(new AiError('AI_CANCELLED'));
  const timeout = setTimeout(() => controller.abort(new AiError('AI_TIMEOUT')), timeoutMs);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    return await Promise.race([operation, Promise.resolve().then(() => task(controller.signal))]);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
