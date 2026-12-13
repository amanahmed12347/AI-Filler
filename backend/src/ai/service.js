import { readAiConfig } from './config.js';
import { AiError } from './errors.js';
import { openRouter } from './openrouter.js';
import { gemini } from './gemini.js';
import { createPriorityAi } from './priority.js';
import { withDeadline } from './transport.js';

const providers = { openrouter: openRouter, gemini };
const forbiddenKeys = new Set(['__proto__', 'prototype', 'constructor']);
const isObject = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

function validateRequest(config, request) {
  if (!isObject(request)) throw new AiError('AI_REQUEST_INVALID');
  const {
    systemInstructions = '', taskContent, mode = request.responseSchema ? 'json' : config.outputMode,
    responseSchema, signal, timeoutMs = config.timeoutMs, maxOutputTokens = config.maxOutputTokens,
  } = request;
  if (typeof systemInstructions !== 'string' || typeof taskContent !== 'string' || !taskContent.trim() ||
      Buffer.byteLength(systemInstructions) + Buffer.byteLength(taskContent) > 131072 ||
      !['json', 'text'].includes(mode) || (signal !== undefined && !(signal instanceof AbortSignal)) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > config.timeoutMs ||
      !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > config.maxOutputTokens) {
    throw new AiError('AI_REQUEST_INVALID');
  }
  let schema;
  if (responseSchema !== undefined) {
    if (!isObject(responseSchema) || responseSchema.type !== 'object' || mode !== 'json') {
      throw new AiError('AI_REQUEST_INVALID');
    }
    try {
      const encoded = JSON.stringify(responseSchema);
      if (Buffer.byteLength(encoded) > 32768) throw new Error();
      schema = JSON.parse(encoded);
    } catch {
      throw new AiError('AI_REQUEST_INVALID');
    }
  }
  const instructions = mode === 'json'
    ? [systemInstructions, 'Return exactly one JSON object.'].filter(Boolean).join('\n')
    : systemInstructions;
  return { systemInstructions: instructions, taskContent, mode, responseSchema: schema, signal, timeoutMs, maxOutputTokens };
}

function jsonObject(content) {
  let parsed;
  try {
    parsed = JSON.parse(content, (key, value) => {
      if (forbiddenKeys.has(key)) throw new Error();
      return value;
    });
  } catch {
    throw new AiError('AI_STRUCTURED_OUTPUT');
  }
  if (!isObject(parsed)) throw new AiError('AI_STRUCTURED_OUTPUT');
  return parsed;
}

export function createAiService({ env = process.env, transport, catalog } = {}) {
  if (env.AI_PROVIDER === 'priority') return createPriorityAi({ env, transport, catalog, createSingle });
  return createSingle(env, transport ?? globalThis.fetch);
}

function createSingle(env, transport) {
  const config = readAiConfig(env);
  return {
    readiness() {
      const { state, provider, model, issue } = config;
      return { state, ...(provider ? { provider } : {}), ...(model ? { model } : {}), ...(issue ? { issue } : {}) };
    },
    async generate(input) {
      if (config.state !== 'configured') throw new AiError('AI_CONFIGURATION');
      const request = validateRequest(config, input);
      try {
        const response = await withDeadline(request.timeoutMs, request.signal,
          signal => providers[config.provider](config, request, transport, signal));
        if (response.content != null && typeof response.content !== 'string') throw new AiError('AI_RESPONSE_INVALID');
        if (!response.content?.trim()) throw new AiError('AI_EMPTY');
        if (response.content.includes(config.apiKey)) throw new AiError('AI_RESPONSE_INVALID');
        const result = { provider: config.provider, model: config.model, content: response.content, status: 'COMPLETED' };
        if (request.mode === 'json') result.json = jsonObject(response.content);
        const usage = Object.fromEntries(Object.entries(response.usage)
          .filter(([, value]) => Number.isSafeInteger(value) && value >= 0));
        if (Object.keys(usage).length) result.usage = usage;
        if (typeof response.requestId === 'string' && /^[a-zA-Z0-9._:-]{1,160}$/.test(response.requestId) &&
            !response.requestId.includes(config.apiKey)) result.requestId = response.requestId;
        return result;
      } catch (error) {
        if (error instanceof AiError) throw error;
        throw new AiError('AI_INTERNAL');
      }
    },
  };
}
