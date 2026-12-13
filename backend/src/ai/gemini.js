import { AiError, upstreamError } from './errors.js';
import { postJson } from './transport.js';

const blockedReasons = new Set([
  'SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'LANGUAGE',
  'IMAGE_SAFETY', 'MODEL_ARMOR', 'IMAGE_PROHIBITED_CONTENT', 'IMAGE_RECITATION',
]);

export async function gemini(config, request, transport, signal) {
  const generationConfig = { maxOutputTokens: request.maxOutputTokens };
  if (request.mode === 'json') generationConfig.responseMimeType = 'application/json';
  if (request.responseSchema) generationConfig.responseJsonSchema = request.responseSchema;
  if (config.temperature !== undefined) generationConfig.temperature = config.temperature;
  const body = {
    contents: [{ role: 'user', parts: [{ text: request.taskContent }] }],
    ...(request.systemInstructions ? { systemInstruction: { parts: [{ text: request.systemInstructions }] } } : {}),
    generationConfig,
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
  const result = await postJson(transport, url, { 'x-goog-api-key': config.apiKey },
    body, signal, config.maxResponseBytes);
  const { data, headers } = result;
  if (!result.ok) throw upstreamError(result.status, data);
  if (data.error) throw upstreamError(Number(data.error.code) || 502, data);
  if (data.promptFeedback?.blockReason && data.promptFeedback.blockReason !== 'BLOCK_REASON_UNSPECIFIED') {
    throw new AiError('AI_BLOCKED');
  }
  const candidate = Array.isArray(data.candidates) ? data.candidates[0] : undefined;
  if (!candidate) throw new AiError('AI_RESPONSE_INVALID');
  if (candidate.finishReason === 'MAX_TOKENS') throw new AiError('AI_TRUNCATED');
  if (blockedReasons.has(candidate.finishReason)) throw new AiError('AI_BLOCKED');
  if (candidate.finishReason !== 'STOP') throw new AiError('AI_RESPONSE_INVALID');
  const parts = candidate.content?.parts;
  if (parts !== undefined && !Array.isArray(parts)) throw new AiError('AI_RESPONSE_INVALID');
  const content = (parts ?? []).filter(part => part && part.thought !== true && typeof part.text === 'string')
    .map(part => part.text).join('');
  return {
    content, requestId: data.responseId ?? headers.get('x-request-id'),
    usage: { inputTokens: data.usageMetadata?.promptTokenCount, outputTokens: data.usageMetadata?.candidatesTokenCount,
      totalTokens: data.usageMetadata?.totalTokenCount },
  };
}
