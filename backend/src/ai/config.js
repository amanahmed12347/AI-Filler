export const openRouterEndpoint = 'https://openrouter.ai/api/v1/chat/completions';

function variable(env, name) {
  return typeof env[name] === 'string' ? env[name].trim() : '';
}

function integer(env, name, fallback, min, max) {
  const raw = variable(env, name);
  const value = raw ? Number(raw) : fallback;
  return (!raw || /^\d+$/.test(raw)) && Number.isSafeInteger(value) && value >= min && value <= max
    ? value : undefined;
}

export function readAiConfig(env = process.env) {
  const provider = variable(env, 'AI_PROVIDER');
  if (!provider) return { state: 'missing', issue: 'PROVIDER_MISSING' };
  if (provider !== 'openrouter' && provider !== 'gemini') {
    return { state: 'invalid', issue: 'PROVIDER_UNSUPPORTED' };
  }

  const prefix = provider === 'openrouter' ? 'OPENROUTER' : 'GEMINI';
  const apiKey = variable(env, prefix + '_API_KEY');
  const configuredModel = variable(env, prefix + '_MODEL');
  const model = provider === 'gemini' ? configuredModel.replace(/^models\//, '') : configuredModel;
  if (!apiKey || !model) return {
    state: 'missing', provider, issue: !apiKey ? 'KEY_MISSING' : 'MODEL_MISSING',
  };
  const validModel = provider === 'openrouter'
    ? /^[a-z0-9._-]+\/[a-z0-9._-]+(?::[a-z0-9._-]+)?$/i.test(model) && !/^openrouter\/(?:auto|free)(?::|$)/i.test(model)
    : /^gemini-[a-z0-9][a-z0-9.-]*$/i.test(model);
  if (!validModel || model.length > 160) return { state: 'invalid', provider, issue: 'MODEL_INVALID' };
  if (!/^[\x21-\x7e]+$/.test(apiKey) || apiKey.length > 512 || /^replace[_-]/i.test(apiKey)) {
    return { state: 'invalid', provider, issue: 'KEY_INVALID' };
  }

  const timeoutMs = integer(env, 'AI_TIMEOUT_MS', 30000, 1, 120000);
  const maxOutputTokens = integer(env, 'AI_MAX_OUTPUT_TOKENS', 4096, 1, 65536);
  const maxResponseBytes = integer(env, 'AI_MAX_RESPONSE_BYTES', 1048576, 1024, 4194304);
  const rawTemperature = variable(env, 'AI_TEMPERATURE');
  const temperature = rawTemperature ? Number(rawTemperature) : undefined;
  const outputMode = variable(env, 'AI_STRUCTURED_OUTPUT') || 'json';
  const fallback = variable(env, 'OPENROUTER_JSON_FALLBACK');
  const endpoint = variable(env, 'OPENROUTER_ENDPOINT') || openRouterEndpoint;

  if (!timeoutMs || !maxOutputTokens || !maxResponseBytes ||
      (rawTemperature && (!/^\d+(?:\.\d+)?$/.test(rawTemperature) || temperature > 2)) ||
      !['json', 'text'].includes(outputMode) ||
      (provider === 'openrouter' && (endpoint !== openRouterEndpoint ||
        (fallback && !['true', 'false'].includes(fallback))))) {
    return { state: 'invalid', provider, issue: 'OPTIONS_INVALID' };
  }
  return {
    state: 'configured', provider, model, apiKey, timeoutMs, maxOutputTokens, maxResponseBytes,
    temperature, outputMode, endpoint, jsonFallback: provider === 'openrouter' && fallback === 'true',
  };
}
