import { readStatus } from './api.mjs';

export async function readiness(kind) {
  return readStatus(kind, fetch, 4000, true);
}

const primitive = value => (typeof value === 'string' || Number.isFinite(value)) &&
  String(value).trim() && String(value).length <= 1000 &&
  !/[\u0000-\u001f\u007f]|<\/?[a-z]|^(?:javascript|vbscript|data):/i.test(String(value));

export async function requestReview(message, fields, signal) {
  const { kind, provider, model, instruction, jobDescription, fallback } = message;
  const configured = await readiness(kind);
  signal.throwIfAborted();
  if (configured.configuration !== 'configured' || configured.provider !== provider || configured.model !== model) {
    throw new Error('Local AI configuration changed. Review the provider and authorize again.');
  }
  if (fallback && (configured.priority?.fallback?.availability !== 'mock-ready' ||
      configured.priority.fallback.model !== fallback.model)) throw new Error('Local fallback configuration changed. Review consent again.');
  const authorization = { consent: true, provider, model, ...(fallback ? { fallback } : {}) };
  const assistant = kind === 'assistant';
  const payload = assistant ? { message: instruction.trim(), formContext: fields, jobDescription, history: [], authorization }
    : { fields, authorization };
  const body = JSON.stringify(payload);
  if (fields.length > 20 || new TextEncoder().encode(body).length > 32 * 1024) {
    throw new Error('Local AI context exceeds the request limit.');
  }
  const path = assistant ? 'agent/chat' : 'autofill/analyze';
  const response = await fetch('http://127.0.0.1:8082/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body, credentials: 'omit',
    redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
  });
  const envelope = await response.json();
  if (!response.ok || envelope?.success !== true) {
    const safe = /^(?:AI provider (?:authentication failed|configuration is unavailable|rate limit reached|quota is unavailable|request failed|request timed out)|Configured AI model is unavailable|Could not reach the AI provider)\.$/;
    const reason = safe.test(envelope?.message) ? envelope.message : 'Refresh readiness and try again.';
    throw new Error('Local AI processing failed. ' + reason);
  }
  const result = envelope.data;
  const rows = assistant ? result?.proposedChanges : result?.mappings;
  if (!Array.isArray(rows) || rows.length > fields.length ||
      (result.provider !== provider && !(fallback && result.provider === fallback.provider) && !(result.provider === null && (!assistant || rows.length === 0)))) {
    throw new Error('Unexpected local AI response.');
  }
  const outcomes = new Map();
  const proposals = new Map();
  const context = new Map(fields.map(field => [field.fieldId, field]));
  for (const row of rows) {
    const field = context.get(row?.fieldId);
    if (!field || outcomes.has(row.fieldId)) throw new Error('Unexpected local AI field identifier.');
    const status = row.status;
    if (!(assistant ? ['PENDING_APPROVAL'] : ['MATCHED', 'GENERATED', 'NOT_AVAILABLE', 'NEEDS_REVIEW']).includes(status)) {
      throw new Error('Unexpected local AI mapping status.');
    }
    outcomes.set(row.fieldId, status);
    if (status === 'NOT_AVAILABLE' || status === 'NEEDS_REVIEW') continue;
    const value = assistant ? row.proposedValue : row.suggestedValue;
    if (!primitive(value) || (!assistant && row.source !== (status === 'GENERATED' ? 'GENERATED' : 'PROFILE')) ||
        (assistant && row.existingValue != null && row.existingValue !== '') ||
        (field.options && !field.options.some(option => option.value === value && option.label === row.optionLabel))) continue;
    proposals.set(row.fieldId, { fieldId: row.fieldId, status, suggestedValue: value,
      optionLabel: row.optionLabel, source: assistant ? 'ASSISTANT' : row.source,
      reason: assistant && typeof row.reason === 'string' ? row.reason.slice(0, 400) : null,
      channel: kind, review: crypto.randomUUID() });
  }
  return { proposals, outcomes, provider: result.provider, providerError: result.providerError, summary: assistant ? [result.message, ...Array.isArray(result.warnings) ? result.warnings : []]
    .filter(value => typeof value === 'string').join(' ').slice(0, 1000) : '' };
}
