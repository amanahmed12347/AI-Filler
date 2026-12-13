import { AiError, upstreamError } from './errors.js';
import { postJson } from './transport.js';

function unsupportedObjectMode(error) {
  if (error?.code === 'response_format_not_supported') return true;
  if (typeof error?.message !== 'string') return false;
  return /^(?:unsupported response_format(?: type)?\b|response_format(?: .{1,48})? (?:is not supported|is unsupported)\b)/i
    .test(error.message.trim());
}

export async function openRouter(config, request, transport, signal) {
  const body = {
    model: config.model, stream: false, max_completion_tokens: request.maxOutputTokens,
    messages: [
      ...(request.systemInstructions ? [{ role: 'system', content: request.systemInstructions }] : []),
      { role: 'user', content: request.taskContent },
    ],
    provider: { require_parameters: true, allow_fallbacks: false },
  };
  if (config.temperature !== undefined) body.temperature = config.temperature;
  if (request.responseSchema) {
    body.response_format = {
      type: 'json_schema', json_schema: { name: 'result', strict: true, schema: request.responseSchema },
    };
  } else if (request.mode === 'json') {
    body.response_format = { type: 'json_object' };
  }

  const send = payload => postJson(transport, config.endpoint, { Authorization: 'Bearer ' + config.apiKey },
    payload, signal, config.maxResponseBytes);
  let result = await send(body);
  if (config.jsonFallback && body.response_format?.type === 'json_object' && result.status === 400 &&
      unsupportedObjectMode(result.data?.error)) {
    const { response_format, ...compatibilityBody } = body;
    result = await send(compatibilityBody);
  }
  const { data, headers } = result;
  if (!result.ok) throw upstreamError(result.status, data);
  if (data.error) throw upstreamError(Number(data.error.code) || 502, data);
  const choice = Array.isArray(data.choices) ? data.choices[0] : undefined;
  if (choice?.error) throw upstreamError(Number(choice.error.code) || 502, { error: choice.error });
  if (!choice) throw new AiError('AI_RESPONSE_INVALID');
  if (choice.finish_reason === 'length') throw new AiError('AI_TRUNCATED');
  if (choice.finish_reason === 'content_filter' || choice.message?.refusal) throw new AiError('AI_BLOCKED');
  if (choice.finish_reason !== 'stop') throw new AiError('AI_RESPONSE_INVALID');
  return {
    content: choice.message?.content,
    requestId: data.id ?? headers.get('x-request-id'),
    usage: { inputTokens: data.usage?.prompt_tokens, outputTokens: data.usage?.completion_tokens,
      totalTokens: data.usage?.total_tokens },
  };
}
