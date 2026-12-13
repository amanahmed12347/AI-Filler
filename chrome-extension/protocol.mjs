const actions = ['GET_CONNECTION_STATUS', 'GET_TAB_STATE', 'TEST_CONTENT_CONNECTION', 'OPEN_WORKSPACE',
  'DIRECT_STATUS', 'DIRECT_ACTIVATE', 'DIRECT_START', 'DIRECT_STOP', 'DIRECT_RETRY', 'DIRECT_CLEAR', 'DIRECT_AI_INFO'];

export function websiteOrigin(raw) {
  try {
    const url = new URL(raw);
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' || (url.origin === 'http://127.0.0.1:5173' &&
        url.pathname === '/extension-fixtures/recruitment.html')) return url.origin;
  } catch {}
  return null;
}

export function authorizedAutofillPage(raw) {
  try {
    const url = new URL(raw);
    return url.origin === 'http://127.0.0.1:5173' &&
      ['/extension-fixtures/autofill.html', '/extension-fixtures/react.html', '/extension-fixtures/advanced.html'].includes(url.pathname);
  } catch { return false; }
}

export function validRequest(message, sender, runtime) {
  if (sender.id !== runtime.id || sender.url !== runtime.getURL('popup.html') ||
      !message || typeof message !== 'object') return false;
  const keys = Object.keys(message);
  if (actions.includes(message.type)) return keys.length === 1;
  if (message.type === 'DIRECT_AUTHORIZE') return keys.length === 2 && typeof message.target === 'string';
  if (message.type === 'DIRECT_DECIDE') return (keys.length === 5 ||
    (keys.length === 6 && message.decision === 'apply' && typeof message.edited === 'string' && message.edited.length <= 1000)) &&
    typeof message.run === 'string' && typeof message.review === 'string' &&
    /^field-\d+$/.test(message.fieldId) && ['apply', 'reject'].includes(message.decision);
  if (message.type !== 'DIRECT_AI') return false;
  const fallback = message.fallback;
  const fallbackOk = keys.length === 8 && !Object.hasOwn(message, 'fallback') ||
    keys.length === 9 && message.provider === 'gemini' && fallback && Object.keys(fallback).length === 3 &&
      fallback.consent === true && fallback.provider === 'openrouter' && typeof fallback.model === 'string' &&
      /^[a-zA-Z0-9._/-]{1,153}:free$/.test(fallback.model);
  return fallbackOk && ['autofill', 'assistant'].includes(message.kind) &&
    typeof message.run === 'string' && message.consent === true &&
    ['openrouter', 'gemini'].includes(message.provider) && typeof message.model === 'string' && message.model.length <= 200 &&
    typeof message.instruction === 'string' && message.instruction.length <= 1000 &&
    typeof message.jobDescription === 'string' && message.jobDescription.length <= 3000;
}

export function authorizedPage(raw) {
  try {
    const url = new URL(raw);
    return url.origin === 'http://127.0.0.1:5173' &&
      ['/extension-fixtures/connection.html', '/extension-fixtures/second.html'].includes(url.pathname);
  } catch { return false; }
}
