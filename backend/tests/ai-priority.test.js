import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAiService } from '../src/ai/service.js';
import { selectFreeModels } from '../src/ai/priority.js';

const env = {
  AI_PROVIDER: 'priority', GEMINI_API_KEY: 'test-gemini', GEMINI_MODEL: 'gemini-fixture',
  OPENROUTER_API_KEY: 'test-router', OPENROUTER_MODEL: 'fixture/model:free',
};
const fallback = { consent: true, provider: 'openrouter', model: env.OPENROUTER_MODEL };
const authorization = { consent: true, provider: 'gemini', model: env.GEMINI_MODEL };
const questions = [{ label: 'First name', expected: 'firstName' }, { label: 'Postal code', expected: 'postalCode' }];
const catalog = [
  { provider: 'gemini', id: env.GEMINI_MODEL },
  { provider: 'openrouter', id: env.OPENROUTER_MODEL },
].map(row => ({ ...row, checkedAt: Date.now(), available: true, freeTierEligible: true,
  inputPrice: '0', outputPrice: '0.0', structuredOutput: true, contextTokens: 65536,
  evaluation: { accuracy: questions.filter(q => ({ 'First name': 'firstName', 'Postal code': 'postalCode' })[q.label] === q.expected).length /
    questions.length, latencyMs: 12 } }));
const request = { taskContent: JSON.stringify(questions.map(q => q.label)), responseSchema: { type: 'object' }, authorization };
const down = () => Response.json({ error: { message: 'Synthetic upstream outage' } }, { status: 503 });
function success(provider, content = JSON.stringify({ keys: questions.map(question => question.expected) })) {
  return Response.json(provider === 'gemini'
    ? { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: content }] } }] }
    : { choices: [{ finish_reason: 'stop', message: { content } }] });
}
function setup(replies, extra = {}) {
  const calls = [];
  const ai = createAiService({ env, catalog, transport: async (url, init) => {
    calls.push({ provider: url.includes('googleapis') ? 'gemini' : 'openrouter', signal: init.signal,
      body: JSON.parse(init.body) });
    assert.ok(replies.length);
    return replies.shift()(init);
  }, ...extra });
  return { ai, calls };
}

test('priority mode defaults to offline and reports distinct configuration and mock availability', async () => {
  const ai = createAiService({ env });
  assert.equal(ai.readiness().priority.liveEnabled, false);
  assert.equal(ai.readiness().priority.primary.configuration, 'configured');
  assert.equal(ai.readiness().priority.fallback.availability, 'unverified');
  await assert.rejects(ai.generate(request), { code: 'AI_CONFIGURATION' });
});

test('Gemini handles structured synthetic questions before an authorized fallback', async () => {
  const { ai, calls } = setup([() => success('gemini')]);
  const result = await ai.generate({ ...request, authorization: { ...authorization, fallback } });
  assert.deepEqual(result.json.keys, questions.map(question => question.expected));
  assert.deepEqual(calls.map(call => call.provider), ['gemini']);
  assert.equal(calls[0].body.generationConfig.responseMimeType, 'application/json');
});

test('a transient failure falls back once with exact, separate consent and no provider rerouting', async () => {
  const { ai, calls } = setup([down, () => success('openrouter')]);
  const result = await ai.generate({ ...request, authorization: { ...authorization, fallback } });
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.primaryError, 'AI_PROVIDER_FAILURE');
  assert.deepEqual(calls.map(call => call.provider), ['gemini', 'openrouter']);
  assert.equal(calls[1].body.provider.allow_fallbacks, false);
});

test('missing, mismatched, or paid fallback authorization never transmits to OpenRouter', async () => {
  for (const [grant, modelCatalog] of [[undefined, catalog], [{ ...fallback, consent: false }, catalog],
    [{ ...fallback, model: 'different/model:free' }, catalog], [fallback, [catalog[0], { ...catalog[1], outputPrice: '0.01' }]]]) {
    const { ai, calls } = setup([down], { catalog: modelCatalog });
    await assert.rejects(ai.generate({ ...request, authorization: { ...authorization, fallback: grant } }), { code: 'AI_PROVIDER_FAILURE' });
    assert.deepEqual(calls.map(call => call.provider), ['gemini']);
  }
});

test('two outages stop after two calls and invalid JSON never triggers fallback', async () => {
  const authorized = { ...request, authorization: { ...authorization, fallback } };
  const outage = setup([down, down]);
  await assert.rejects(outage.ai.generate(authorized), { code: 'AI_PROVIDER_FAILURE' });
  assert.equal(outage.calls.length, 2);
  const invalid = setup([() => success('gemini', 'invalid JSON')]);
  await assert.rejects(invalid.ai.generate(authorized), { code: 'AI_STRUCTURED_OUTPUT' });
  assert.equal(invalid.calls.length, 1);
});

test('cancellation reaches the primary transport and blocks a fallback', async () => {
  const controller = new AbortController();
  const { ai, calls } = setup([async () => {
    controller.abort();
    return down();
  }]);
  await assert.rejects(ai.generate({ ...request, signal: controller.signal,
    authorization: { ...authorization, fallback } }), { code: 'AI_CANCELLED' });
  assert.deepEqual(calls.map(call => [call.provider, call.signal.aborted]), [['gemini', true]]);
});

test('free selection excludes paid, stale, conflicting, incompatible and untested candidates', () => {
  const candidate = catalog[1];
  const candidates = [candidate,
    { ...candidate, id: 'test/paid:free', inputPrice: '0.005' },
    { ...candidate, id: 'test/not-free' },
    { ...candidate, id: 'test/stale:free', checkedAt: Date.now() - 90000000 },
    { ...candidate, id: 'test/no-schema:free', structuredOutput: false },
    { ...candidate, id: 'test/duplicate:free' }, { ...candidate, id: 'test/duplicate:free' },
    { ...candidate, id: 'test/no-evidence:free', evaluation: null },
  ];
  assert.deepEqual(selectFreeModels(candidates, 'openrouter').map(model => model.id), [candidate.id]);
});

test('one operation deadline covers a timed-out primary and a stalled fallback', async () => {
  const stall = ({ signal }) => new Promise(resolve => {
    signal.addEventListener('abort', () => resolve(down()), { once: true });
  });
  const { ai, calls } = setup([stall, stall]);
  await assert.rejects(ai.generate({ ...request, timeoutMs: 300,
    authorization: { ...authorization, fallback } }), { code: 'AI_TIMEOUT' });
  assert.deepEqual(calls.map(call => [call.provider, call.signal.aborted]), [['gemini', true], ['openrouter', true]]);
});
