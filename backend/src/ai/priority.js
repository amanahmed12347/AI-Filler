import { AiError } from './errors.js';
import { readAiConfig } from './config.js';
import { withDeadline } from './transport.js';

const recoverable = new Set([
  'AI_CONFIGURATION', 'AI_NETWORK', 'AI_PROVIDER_FAILURE', 'AI_MODEL_UNAVAILABLE',
  'AI_RATE_LIMITED', 'AI_QUOTA_EXHAUSTED', 'AI_TIMEOUT',
]);
const providers = ['gemini', 'openrouter'];
const day = 86400000;
const zero = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') &&
  Number(value) === 0 && /^0+(?:\.0+)?$/.test(String(value));

export function selectFreeModels(records, provider, now = Date.now()) {
  const counts = new Map();
  for (const row of records) if (row?.provider === provider) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  return records.filter(row => row?.provider === provider && counts.get(row.id) === 1 &&
    typeof row.id === 'string' && (provider === 'gemini' ? /^gemini-[\w.-]+$/i.test(row.id) :
      /^[\w.-]+\/[\w.-]+:free$/i.test(row.id)) &&
    Number.isFinite(row.checkedAt) && row.checkedAt <= now && now - row.checkedAt <= day &&
    row.available === true && row.freeTierEligible === true &&
    zero(row.inputPrice) && zero(row.outputPrice) &&
    [row.requestPrice, row.reasoningPrice].every(price => price === undefined || zero(price)) && row.structuredOutput === true &&
    Number.isSafeInteger(row.contextTokens) && row.contextTokens >= 32768 &&
    Number.isFinite(row.evaluation?.accuracy) && row.evaluation.accuracy >= 0 && row.evaluation.accuracy <= 1 &&
    Number.isFinite(row.evaluation?.latencyMs) && row.evaluation.latencyMs >= 0)
    .sort((a, b) => b.evaluation.accuracy - a.evaluation.accuracy ||
      a.evaluation.latencyMs - b.evaluation.latencyMs || b.contextTokens - a.contextTokens || a.id.localeCompare(b.id));
}

// Priority mode can only use an explicitly injected test transport and reviewed mock catalog.
export function createPriorityAi({ env, transport, catalog, createSingle }) {
  const mockEnabled = typeof transport === 'function' && transport !== globalThis.fetch && Array.isArray(catalog);
  const entries = providers.map(provider => {
    const config = readAiConfig({ ...env, AI_PROVIDER: provider });
    const model = String(env[provider.toUpperCase() + '_MODEL'] ?? '').trim().replace(/^models\//, '');
    const service = mockEnabled && config.state === 'configured'
      ? createSingle({ ...env, AI_PROVIDER: provider, OPENROUTER_JSON_FALLBACK: 'false' }, transport) : null;
    return { provider, model: model || null, config, service };
  });
  const [primary, fallback] = entries;
  const describe = entry => {
    const compatible = mockEnabled && selectFreeModels(catalog, entry.provider).some(model => model.id === entry.model);
    return {
      provider: entry.provider, model: entry.model, configuration: entry.config.state,
      issue: entry.config.issue ?? (compatible ? null : mockEnabled ? 'MODEL_NOT_VERIFIED_FREE' : 'LIVE_DISABLED'),
      availability: entry.service && compatible ? 'mock-ready' : 'unverified',
    };
  };
  const ready = entry => describe(entry).availability === 'mock-ready';
  function fits(entry, input, bytes) {
    if (!ready(entry)) return false;
    const model = selectFreeModels(catalog, entry.provider).find(candidate => candidate.id === entry.model);
    return model && bytes + (input.maxOutputTokens ?? entry.config.maxOutputTokens) <= model.contextTokens;
  }
  return {
    readiness() {
      const configured = mockEnabled && primary.model && (ready(primary) || ready(fallback));
      return { state: configured ? 'configured' : 'missing', provider: primary.provider, model: primary.model,
        priority: { primary: describe(primary), fallback: describe(fallback), liveEnabled: false } };
    },
    async generate(input) {
      if (!input || typeof input.taskContent !== 'string' ||
          input.systemInstructions !== undefined && typeof input.systemInstructions !== 'string') throw new AiError('AI_REQUEST_INVALID');
      const auth = input.authorization;
      if (!mockEnabled || !primary.model || auth?.consent !== true ||
          auth.provider !== primary.provider || auth.model !== primary.model) throw new AiError('AI_CONFIGURATION');
      const configuredDeadline = primary.config.timeoutMs ?? fallback.config.timeoutMs ?? 30000;
      const timeout = input.timeoutMs ?? configuredDeadline;
      if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > configuredDeadline) throw new AiError('AI_REQUEST_INVALID');
      let bytes;
      try {
        bytes = Buffer.byteLength(input.taskContent) + Buffer.byteLength(input.systemInstructions ?? '') +
          Buffer.byteLength(JSON.stringify(input.responseSchema ?? {}));
      } catch { throw new AiError('AI_REQUEST_INVALID'); }
      const fallbackAllowed = auth.fallback?.consent === true && auth.fallback.provider === fallback.provider &&
        auth.fallback.model === fallback.model && fits(fallback, input, bytes);
      return withDeadline(timeout, input.signal, async signal => {
        const deadline = Date.now() + timeout;
        let primaryError;
        try {
          if (!ready(primary)) throw new AiError('AI_CONFIGURATION');
          if (!fits(primary, input, bytes)) throw new AiError('AI_MODEL_UNAVAILABLE');
          const budget = fallbackAllowed ? Math.max(1, Math.floor(timeout * 2 / 3)) : timeout;
          return await primary.service.generate({ ...input, signal, timeoutMs: budget });
        } catch (error) {
          if (signal.aborted || !fallbackAllowed || !recoverable.has(error.code)) throw error;
          primaryError = error.code;
        }
        const remaining = Math.min(fallback.config.timeoutMs, deadline - Date.now());
        if (remaining < 1) throw new AiError('AI_TIMEOUT');
        const result = await fallback.service.generate({ ...input, signal, timeoutMs: remaining });
        return { ...result, primaryError };
      });
    },
  };
}
