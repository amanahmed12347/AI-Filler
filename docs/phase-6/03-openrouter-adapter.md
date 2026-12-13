# OpenRouter adapter

The adapter sends a non-streaming POST to https://openrouter.ai/api/v1/chat/completions with Bearer authentication in the header. It sends the explicit model, optional system message, user task, max_completion_tokens, and temperature if provided. It requests OpenRouter parameter enforcement and disables routing fallbacks. Text mode omits response_format. JSON mode uses json_object, or strict json_schema when a schema is supplied.

If OPENROUTER_JSON_FALLBACK is enabled, only JSON-object mode may retry once, after HTTP 400 explicitly identifying unsupported response_format. The retry removes response_format and keeps the same model, instructions, and deadline. Schema requests and other errors never use it. This compatibility path depends on recognized upstream wording or code and is verified only with mocks.

The adapter normalizes optional usage and request IDs, requires a completed stop, and discards blocked, missing, malformed, or truncated output. [Chat Completions](https://openrouter.ai/docs/api/api-reference/chat/create-a-chat-completion) · [Structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs) · [Provider routing](https://openrouter.ai/docs/guides/routing/provider-selection) · [Limits](https://openrouter.ai/docs/api_reference/limits)
