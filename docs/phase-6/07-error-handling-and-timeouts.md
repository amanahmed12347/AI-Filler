# Errors, timeouts and cancellation

AiError returns a stable code, message and suggested future HTTP status. Provider bodies, headers, credentials and raw network exceptions are excluded. No new HTTP middleware or endpoints are needed. Later controllers map these errors into the established JSON envelope.

| Category | Suggested status |
|---|---|
| Missing or invalid local AI configuration | 503 |
| Rate limiting or quota exhaustion | 429 |
| Authentication, model unavailable, upstream rejection, network or malformed/blocked/truncated/empty output | 502 |
| Invalid provider-generated JSON | 502; later application-level validation can map to 422 separately |
| Request budget or upstream deadline exceeded | 504 |
| Caller cancellation | 499 internal hint; disconnected clients may receive no response |
| Invalid internal request or unexpected error | 500 |

The deadline is one wall-clock budget covering fetch, bounded response consumption and any permitted OpenRouter format retry. Caller cancellation and timeout abort transport and pending body reading. Timers and caller listeners are removed on exit. There are no automated rate-limit, server-error or cross-provider retries. [OpenRouter error reference](https://openrouter.ai/docs/api_reference/errors-and-debugging) · [Gemini error reference](https://aistudio.google.com/docs/troubleshooting)
