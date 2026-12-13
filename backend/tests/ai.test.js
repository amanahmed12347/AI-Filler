import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAiService } from '../src/ai/service.js';

const routerEnv = {
  AI_PROVIDER: 'openrouter', OPENROUTER_API_KEY: 'synthetic-router-key',
  OPENROUTER_MODEL: 'synthetic/model', AI_TIMEOUT_MS: '500',
};
const geminiEnv = {
  AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'synthetic-gemini-key',
  GEMINI_MODEL: 'models/gemini-synthetic-model', AI_TIMEOUT_MS: '500',
};
const task = { taskContent: 'Describe a fictional triangle.', systemInstructions: 'Use a short answer.' };
const schema = { type: 'object', properties: { shape: { type: 'string' } }, required: ['shape'], additionalProperties: false };
const payload = '{"shape":"triangle"}';
const openResult = (content = payload, finish_reason = 'stop') => ({
  id: 'mock-request-1', choices: [{ finish_reason, message: { content } }],
  usage: { prompt_tokens: 2, completion_tokens: 5, total_tokens: 7 },
});
const gemResult = (parts = [{ text: payload }], finishReason = 'STOP') => ({
  responseId: 'mock-request-2', candidates: [{ finishReason, content: { parts } }],
  usageMetadata: { promptTokenCount: 2, candidatesTokenCount: 5, totalTokenCount: 7 },
});

function fake(env, ...answers) {
  const calls = [];
  const service = createAiService({
    env,
    transport: async (url, init) => {
      assert.ok(answers.length, 'Unexpected mock transport call.');
      calls.push({ url, ...init, body: JSON.parse(init.body) });
      const next = answers.shift();
      if (typeof next === 'function') return next(init);
      if (next instanceof Response) return next;
      return Response.json(next.data ?? next, { status: next.status ?? 200 });
    },
  });
  return { service, calls };
}

function safeError(code, status, ...secrets) {
  return error => {
    assert.equal(error.name, 'AiError');
    assert.equal(error.code, code);
    if (status) assert.equal(error.suggestedHttpStatus, status);
    for (const secret of secrets) {
      assert.equal(error.stack.includes(secret), false);
      assert.equal(JSON.stringify(error).includes(secret), false);
    }
    assert.equal(error.cause, undefined);
    return true;
  };
}

test('OpenRouter text request uses the fixed endpoint and only the selected provider', async () => {
  const { service, calls } = fake({ ...routerEnv, ...{
    GEMINI_API_KEY: geminiEnv.GEMINI_API_KEY, GEMINI_MODEL: geminiEnv.GEMINI_MODEL, AI_TEMPERATURE: '0',
  } }, openResult('A triangle has three sides.'));
  assert.deepEqual(service.readiness(), { state: 'configured', provider: 'openrouter', model: 'synthetic/model' });
  const result = await service.generate({ ...task, mode: 'text', maxOutputTokens: 80 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].redirect, 'error');
  assert.equal(calls[0].headers.Authorization, 'Bearer ' + routerEnv.OPENROUTER_API_KEY);
  assert.deepEqual(calls[0].body, {
    model: 'synthetic/model', stream: false, max_completion_tokens: 80, temperature: 0,
    messages: [{ role: 'system', content: task.systemInstructions }, { role: 'user', content: task.taskContent }],
    provider: { require_parameters: true, allow_fallbacks: false },
  });
  assert.deepEqual(result, {
    provider: 'openrouter', model: 'synthetic/model', content: 'A triangle has three sides.',
    status: 'COMPLETED', requestId: 'mock-request-1',
    usage: { inputTokens: 2, outputTokens: 5, totalTokens: 7 },
  });
});

test('OpenRouter JSON schema and object modes use documented formats', async () => {
  const { service, calls } = fake(routerEnv, openResult(), openResult());
  const result = await service.generate({ ...task, responseSchema: schema });
  assert.deepEqual(result.json, { shape: 'triangle' });
  assert.deepEqual(calls[0].body.response_format,
    { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } });
  assert.match(calls[0].body.messages[0].content, /Return exactly one JSON object/);
  await service.generate(task);
  assert.deepEqual(calls[1].body.response_format, { type: 'json_object' });
});

test('OpenRouter optional format retry is once, same deadline, and object-mode only', async () => {
  const unsupported = { status: 400, data: { error: { code: 'response_format_not_supported' } } };
  const configured = { ...routerEnv, OPENROUTER_JSON_FALLBACK: 'true' };
  const { service, calls } = fake(configured, unsupported, openResult());
  assert.deepEqual((await service.generate(task)).json, { shape: 'triangle' });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].signal, calls[0].signal);
  assert.equal(calls[1].url, calls[0].url);
  const { response_format, ...remainder } = calls[0].body;
  assert.equal(response_format.type, 'json_object');
  assert.deepEqual(calls[1].body, remainder);

  for (const [env, input, reply, attempts] of [
    [routerEnv, task, unsupported, 1],
    [configured, { ...task, responseSchema: schema }, unsupported, 1],
    [configured, task, { status: 400, data: { error: { message: 'Invalid token limit' } } }, 1],
    [configured, task, unsupported, 2],
  ]) {
    const example = fake(env, ...Array(attempts).fill(reply));
    await assert.rejects(example.service.generate(input), safeError('AI_PROVIDER_REQUEST', 502));
    assert.equal(example.calls.length, attempts);
  }
});

test('Gemini generateContent uses header credentials, system prompt, schema and visible parts', async () => {
  const { service, calls } = fake({ ...geminiEnv, AI_TEMPERATURE: '0.5' },
    gemResult([{ text: '{"shape":' }, { thought: true, text: 'unreturned reasoning' }, { text: '"triangle"}' }]),
    gemResult([{ text: 'A triangle.' }]));
  const result = await service.generate({ ...task, responseSchema: schema, maxOutputTokens: 90 });
  assert.deepEqual(result.json, { shape: 'triangle' });
  assert.equal(result.content, payload);
  assert.equal(result.provider, 'gemini');
  assert.equal(result.model, 'gemini-synthetic-model');
  assert.equal(result.requestId, 'mock-request-2');
  assert.deepEqual(result.usage, { inputTokens: 2, outputTokens: 5, totalTokens: 7 });
  assert.equal(calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-synthetic-model:generateContent');
  assert.deepEqual(calls[0].headers, { 'Content-Type': 'application/json', 'x-goog-api-key': geminiEnv.GEMINI_API_KEY });
  assert.deepEqual(calls[0].body, {
    contents: [{ role: 'user', parts: [{ text: task.taskContent }] }],
    systemInstruction: { parts: [{ text: task.systemInstructions + '\nReturn exactly one JSON object.' }] },
    generationConfig: { maxOutputTokens: 90, responseMimeType: 'application/json', responseJsonSchema: schema, temperature: 0.5 },
  });
  const text = await service.generate({ taskContent: task.taskContent, mode: 'text' });
  assert.equal(text.content, 'A triangle.');
  assert.equal(Object.hasOwn(calls[1].body, 'systemInstruction'), false);
  assert.equal(Object.hasOwn(calls[1].body.generationConfig, 'responseMimeType'), false);
});

test('readiness distinguishes missing and invalid values without a transport call or secrets', async () => {
  for (const [env, state, issue] of [
    [{}, 'missing', 'PROVIDER_MISSING'],
    [{ AI_PROVIDER: 'other' }, 'invalid', 'PROVIDER_UNSUPPORTED'],
    [{ ...routerEnv, OPENROUTER_API_KEY: '' }, 'missing', 'KEY_MISSING'],
    [{ ...routerEnv, OPENROUTER_MODEL: '' }, 'missing', 'MODEL_MISSING'],
    [{ ...geminiEnv, GEMINI_API_KEY: '' }, 'missing', 'KEY_MISSING'],
    [{ ...geminiEnv, GEMINI_MODEL: '' }, 'missing', 'MODEL_MISSING'],
    [{ ...geminiEnv, GEMINI_MODEL: '../gemini-model' }, 'invalid', 'MODEL_INVALID'],
    [{ ...routerEnv, OPENROUTER_MODEL: 'openrouter/auto' }, 'invalid', 'MODEL_INVALID'],
    [{ ...routerEnv, OPENROUTER_ENDPOINT: 'https://unapproved.test/' }, 'invalid', 'OPTIONS_INVALID'],
    [{ ...routerEnv, AI_TIMEOUT_MS: 'Infinity' }, 'invalid', 'OPTIONS_INVALID'],
  ]) {
    let calls = 0;
    const service = createAiService({ env, transport: () => { calls++; } });
    assert.equal(service.readiness().state, state);
    assert.equal(service.readiness().issue, issue);
    await assert.rejects(service.generate(task), safeError('AI_CONFIGURATION', 503,
      routerEnv.OPENROUTER_API_KEY, geminiEnv.GEMINI_API_KEY));
    assert.equal(calls, 0);
  }
  const { service, calls } = fake(routerEnv);
  assert.doesNotMatch(JSON.stringify(service.readiness()), /synthetic-router-key/);
  assert.equal(calls.length, 0);
});

for (const [name, env] of Object.entries({ OpenRouter: routerEnv, Gemini: geminiEnv })) {
  test(name + ' maps upstream errors without retrying or switching providers', async () => {
    const secret = env.OPENROUTER_API_KEY ?? env.GEMINI_API_KEY;
    for (const [status, code, mapped] of [
      [401, 'AI_AUTHENTICATION', 502], [403, 'AI_AUTHENTICATION', 502],
      [404, 'AI_MODEL_UNAVAILABLE', 502], [429, 'AI_RATE_LIMITED', 429],
      [402, 'AI_QUOTA_EXHAUSTED', 429], [500, 'AI_PROVIDER_FAILURE', 502],
      [503, 'AI_PROVIDER_FAILURE', 502], [504, 'AI_TIMEOUT', 504],
    ]) {
      const { service, calls } = fake(env, { status, data: { error: { message: secret + task.taskContent } } });
      await assert.rejects(service.generate(task), safeError(code, mapped, secret, task.taskContent));
      assert.equal(calls.length, 1);
    }
  });

  test(name + ' bounds network time, cleans aborted work and sanitizes transport failures', async () => {
    const offline = fake(env, () => { throw new Error('untrusted internal URL, prompt and credential'); });
    await assert.rejects(offline.service.generate(task), safeError('AI_NETWORK', 502, 'untrusted internal URL'));
    const never = fake(env, () => new Promise(() => {}));
    await assert.rejects(never.service.generate({ ...task, timeoutMs: 12 }), safeError('AI_TIMEOUT', 504));
    assert.equal(never.calls[0].signal.aborted, true);

    let cancelled = false;
    const stalled = fake(env, () => new Response(new ReadableStream({ cancel() { cancelled = true; } })));
    await assert.rejects(stalled.service.generate({ ...task, timeoutMs: 12 }), safeError('AI_TIMEOUT', 504));
    assert.equal(cancelled, true);
  });
}

test('Gemini detects explicit authentication and quota reasons without retaining details', async () => {
  const invalid = fake(geminiEnv, { status: 400,
    data: { error: { details: [{ reason: 'API_KEY_INVALID', metadata: { key: geminiEnv.GEMINI_API_KEY } }] } } });
  await assert.rejects(invalid.service.generate(task), safeError('AI_AUTHENTICATION', 502, geminiEnv.GEMINI_API_KEY));
  const quota = fake(geminiEnv, { status: 429,
    data: { error: { details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure' }] } } });
  await assert.rejects(quota.service.generate(task), safeError('AI_QUOTA_EXHAUSTED', 429));
});

test('OpenRouter rejects empty, malformed, blocked and truncated completions', async () => {
  for (const [response, code] of [
    [openResult(' '), 'AI_EMPTY'], [openResult({ text: 'triangle' }), 'AI_RESPONSE_INVALID'],
    [{ choices: [] }, 'AI_RESPONSE_INVALID'], [openResult(payload, 'length'), 'AI_TRUNCATED'],
    [openResult(payload, 'content_filter'), 'AI_BLOCKED'], [openResult(payload, 'tool_calls'), 'AI_RESPONSE_INVALID'],
  ]) {
    const { service } = fake(routerEnv, response);
    await assert.rejects(service.generate(task), safeError(code, 502));
  }
});

test('Gemini rejects missing candidates, blocked prompts and candidates, truncated and malformed parts', async () => {
  for (const [response, code] of [
    [{ candidates: [] }, 'AI_RESPONSE_INVALID'],
    [{ promptFeedback: { blockReason: 'SAFETY' } }, 'AI_BLOCKED'],
    [gemResult([], 'SAFETY'), 'AI_BLOCKED'], [gemResult([], 'MAX_TOKENS'), 'AI_TRUNCATED'],
    [gemResult([{ thought: true, text: 'hidden' }]), 'AI_EMPTY'], [gemResult([]), 'AI_EMPTY'],
    [gemResult({ text: payload }), 'AI_RESPONSE_INVALID'],
  ]) {
    const { service } = fake(geminiEnv, response);
    await assert.rejects(service.generate(task), safeError(code, 502));
  }
});

test('common service rejects invalid input and cannot accept nested prototype keys or invalid JSON', async () => {
  for (const content of ['unstructured', '[]', 'null', '{} {}', '\u0060\u0060\u0060json\n{}\n\u0060\u0060\u0060',
    '{"nested":{"__proto__":{"polluted":true}}}']) {
    const { service } = fake(routerEnv, openResult(content));
    await assert.rejects(service.generate(task), safeError('AI_STRUCTURED_OUTPUT', 502));
  }
  const { service, calls } = fake(routerEnv);
  for (const input of [
    { taskContent: '' }, { taskContent: 'x'.repeat(131073) },
    { ...task, timeoutMs: 501 }, { ...task, maxOutputTokens: 5000 },
    { ...task, responseSchema: { type: 'array' } },
  ]) await assert.rejects(service.generate(input), safeError('AI_REQUEST_INVALID', 500));
  assert.equal(calls.length, 0);
  assert.equal({}.polluted, undefined);
});

test('bounded response reading rejects invalid transport JSON and streamed oversize', async () => {
  const malformed = fake(routerEnv, new Response('{unfinished'));
  await assert.rejects(malformed.service.generate(task), safeError('AI_RESPONSE_INVALID', 502));

  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(800));
      controller.enqueue(new Uint8Array(800));
    },
    cancel() { cancelled = true; },
  });
  const big = fake({ ...routerEnv, AI_MAX_RESPONSE_BYTES: '1024' }, new Response(body));
  await assert.rejects(big.service.generate(task), safeError('AI_RESPONSE_TOO_LARGE', 502));
  assert.equal(cancelled, true);
});

test('caller cancellation stops generation and pre-aborted calls never reach the transport', async () => {
  const controller = new AbortController();
  const mock = fake(routerEnv, () => {
    controller.abort('sensitive reason never returned');
    return new Promise(() => {});
  });
  await assert.rejects(mock.service.generate({ ...task, signal: controller.signal }),
    safeError('AI_CANCELLED', 499, 'sensitive reason'));
  assert.equal(mock.calls[0].signal.aborted, true);
  await assert.rejects(mock.service.generate({ ...task, signal: controller.signal }), safeError('AI_CANCELLED', 499));
  assert.equal(mock.calls.length, 1);
});

test('response metadata is optional and no configured key is returned or logged', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  const error = t.mock.method(console, 'error', () => {});
  const { service } = fake(routerEnv, { ...openResult(), id: routerEnv.OPENROUTER_API_KEY,
    usage: { prompt_tokens: -1, completion_tokens: '3' } });
  const result = await service.generate(task);
  assert.equal(Object.hasOwn(result, 'requestId'), false);
  assert.equal(Object.hasOwn(result, 'usage'), false);
  const echoed = fake(routerEnv, openResult(routerEnv.OPENROUTER_API_KEY));
  await assert.rejects(echoed.service.generate({ ...task, mode: 'text' }),
    safeError('AI_RESPONSE_INVALID', 502, routerEnv.OPENROUTER_API_KEY));
  assert.deepEqual([log.mock.callCount(), warn.mock.callCount(), error.mock.callCount()], [0, 0, 0]);
});
