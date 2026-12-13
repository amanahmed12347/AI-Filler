const errors = {
  AI_CONFIGURATION: [503, 'AI provider configuration is unavailable.'],
  AI_REQUEST_INVALID: [500, 'AI request configuration is invalid.'],
  AI_AUTHENTICATION: [502, 'AI provider authentication failed.'],
  AI_MODEL_UNAVAILABLE: [502, 'Configured AI model is unavailable.'],
  AI_RATE_LIMITED: [429, 'AI provider rate limit reached.'],
  AI_QUOTA_EXHAUSTED: [429, 'AI provider quota is unavailable.'],
  AI_PROVIDER_REQUEST: [502, 'AI provider rejected the request.'],
  AI_PROVIDER_FAILURE: [502, 'AI provider request failed.'],
  AI_NETWORK: [502, 'Could not reach the AI provider.'],
  AI_TIMEOUT: [504, 'AI provider request timed out.'],
  AI_CANCELLED: [499, 'AI provider request was cancelled.'],
  AI_RESPONSE_TOO_LARGE: [502, 'AI provider response is too large.'],
  AI_RESPONSE_INVALID: [502, 'AI provider returned an invalid response.'],
  AI_BLOCKED: [502, 'AI provider blocked the response.'],
  AI_TRUNCATED: [502, 'AI provider output was truncated.'],
  AI_EMPTY: [502, 'AI provider returned no generated text.'],
  AI_STRUCTURED_OUTPUT: [502, 'AI provider did not return a valid JSON object.'],
  AI_INTERNAL: [500, 'AI request could not be completed.'],
};

export class AiError extends Error {
  constructor(code) {
    const [status, message] = errors[code];
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.suggestedHttpStatus = status;
  }
}

export function upstreamError(status, body) {
  const error = body?.error;
  const reasons = [error?.code, error?.status];
  if (Array.isArray(error?.details)) {
    reasons.push(...error.details.map(detail => detail?.reason));
  }
  if ([401, 403].includes(status) || reasons.some(reason =>
    ['UNAUTHENTICATED', 'PERMISSION_DENIED', 'API_KEY_INVALID', 'API_KEY_SERVICE_BLOCKED'].includes(reason))) {
    return new AiError('AI_AUTHENTICATION');
  }
  if (status === 404 || reasons.some(reason => ['model_not_found', 'MODEL_NOT_FOUND'].includes(reason))) {
    return new AiError('AI_MODEL_UNAVAILABLE');
  }
  if (status === 402 || reasons.some(reason => ['QUOTA_EXCEEDED', 'BILLING_DISABLED'].includes(reason)) ||
      (status === 429 && Array.isArray(error?.details) &&
      error.details.some(detail => detail?.['@type'] === 'type.googleapis.com/google.rpc.QuotaFailure'))) {
    return new AiError('AI_QUOTA_EXHAUSTED');
  }
  if (status === 429) return new AiError('AI_RATE_LIMITED');
  if (status === 408 || status === 504) return new AiError('AI_TIMEOUT');
  return new AiError(status >= 400 && status < 500 ? 'AI_PROVIDER_REQUEST' : 'AI_PROVIDER_FAILURE');
}
